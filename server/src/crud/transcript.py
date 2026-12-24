import copy
import re
from datetime import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from server.shared.db.models import Course, CurrentCourses, Degree, Institute, Major, Student, Transcript
from server.src.core.grading import grade_to_weight, normalize_grade
from server.src.schemas.transcript import TranscriptCreate, TranscriptUpdate


def _empty_student_current_courses(db: Session, student_id: int) -> None:
    """Empties the list of courses in current_courses for a student when their transcript is updated."""
    db_curr = db.query(CurrentCourses).filter(CurrentCourses.student_id == student_id).first()
    if db_curr and db_curr.courses:
        db_curr.courses = []
        flag_modified(db_curr, "courses")
        db.add(db_curr)
        db.commit()
        db.refresh(db_curr)


def parse_semester_key(sem: str) -> tuple[int, int]:
    """
    Parses a semester string into (year, order_in_year) for chronological sorting.
    Within calendar year YYYY:
      1: Spring / Summer (e.g. Spring 2027: Feb - June)
      2: Summer round 1 (e.g. Summer round 1 2027: July)
      3: Summer round 2 (e.g. Summer round 2 2027: August/September)
      4: Winter (e.g. Winter 2027: October - January)
    """
    match = re.search(r"^(.*?)\s*(\d{4})$", sem.strip(), re.IGNORECASE)
    if not match:
        return (0, 0)
    sem_name = match.group(1).strip().lower()
    year = int(match.group(2))

    if "summer round 1" in sem_name:
        return (year, 2)
    elif "summer round 2" in sem_name:
        return (year, 3)
    elif "spring" in sem_name or "summer" in sem_name:
        return (year, 1)
    elif "winter" in sem_name:
        return (year, 4)
    return (year, 0)


def compute_next_semester(
    last_semester: Optional[str],
    default_semester: Optional[str] = None,
    default_year: Optional[int] = None
) -> str:
    """
    Computes the next semester name based on the last semester:
    - Winter 2026 -> Spring 2027
    - Spring 2027 (or Summer 2027) -> Summer round 1 2027
    - Summer round 1 2027 -> Summer round 2 2027
    - Summer round 2 2027 -> Winter 2027

    If there is no prior semester, uses default_semester (e.g. student's
    semester_of_enrollment) if provided, otherwise defaults to Winter {default_year}.
    """
    if not last_semester:
        if default_semester:
            return default_semester.strip()
        year = default_year or datetime.now().year
        return f"Winter {year}"

    match = re.search(r"^(.*?)\s*(\d{4})$", last_semester.strip(), re.IGNORECASE)
    if not match:
        if default_semester:
            return default_semester.strip()
        year = default_year or datetime.now().year
        return f"Winter {year}"

    sem_name = match.group(1).strip().lower()
    year = int(match.group(2))

    if "summer round 1" in sem_name:
        return f"Summer round 2 {year}"
    elif "summer round 2" in sem_name:
        return f"Winter {year}"
    elif "spring" in sem_name or "summer" in sem_name:
        return f"Summer round 1 {year}"
    elif "winter" in sem_name:
        return f"Spring {year + 1}"
    else:
        return f"Winter {year}"


def add_semester(
    db: Session,
    student_id: int,
    courses: List[str],
    initial_grades: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Setter: Adds a new semester for a student based on their last semester in transcript.
    - Calculates the sum credit hours of all courses in the array.
    - If total credit hours > student's institute semester_limit, raises ValueError.
    - Adds the semester with the courses to the transcript JSON.
    """
    # 1. Fetch Student and Institute
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise ValueError(f"Student with ID {student_id} not found.")

    institute = db.query(Institute).filter(Institute.id == student.institution_id).first()
    if not institute:
        raise ValueError(f"Institute not found for student {student_id}.")

    # 2. Look up courses and calculate total credit hours
    total_credit_hours = 0
    clean_course_codes: List[str] = []
    curriculum_codes = get_student_curriculum_course_codes(db, student_id)
    for c_code in courses:
        code_str = c_code.upper().strip()
        course = (
            db.query(Course)
            .filter(Course.code.ilike(code_str), Course.institute_id == student.institution_id)
            .first()
        ) if student.institution_id else (
            db.query(Course).filter(Course.code.ilike(code_str)).first()
        )
        if not course:
            raise ValueError(f"Course '{code_str}' not found in course catalog.")
        if curriculum_codes and course.code.upper().strip() not in curriculum_codes:
            raise ValueError(f"Course '{code_str}' does not match student's institute, degree, or majors curriculum.")
        total_credit_hours += course.credit_hours
        clean_course_codes.append(course.code)

    # 3. Determine the last semester to compute the next one early (needed for limit selection)
    db_tr_peek = get_transcript_by_student_id(db, student_id)
    existing_records = copy.deepcopy(db_tr_peek.records) if (db_tr_peek and db_tr_peek.records) else {}
    last_semester_peek = None
    if existing_records:
        last_semester_peek = sorted(existing_records.keys(), key=parse_semester_key)[-1]

    default_sem = student.semester_of_enrollment
    default_year = None
    if default_sem:
        m = re.search(r"\d{4}", default_sem)
        if m:
            default_year = int(m.group(0))

    next_sem_preview = compute_next_semester(
        last_semester_peek,
        default_semester=default_sem,
        default_year=default_year
    )

    # Determine applicable credit hour limit based on whether the next semester is a summer type
    is_summer = any(kw in next_sem_preview.lower() for kw in ("summer round 1", "summer round 2"))
    if is_summer:
        applicable_limit = institute.summer_credit_hour_limit
        limit_label = "summer semester limit"
    else:
        applicable_limit = institute.semester_credit_hour_limit
        limit_label = "semester credit hour limit"

    # 4. Check against the applicable institute limit
    if total_credit_hours > applicable_limit:
        raise ValueError(
            f"Total credit hours ({total_credit_hours}) exceeds the student institute's "
            f"{limit_label} of {applicable_limit} credit hours."
        )

    # 5. Fetch or initialize transcript
    db_tr = get_transcript_by_student_id(db, student_id)
    if not db_tr:
        db_tr = Transcript(student_id=student_id, records={})
        db.add(db_tr)

    records = copy.deepcopy(db_tr.records) if db_tr.records else {}

    # 6. Determine the last semester chronologically
    last_semester = None
    if records:
        sorted_semesters = sorted(records.keys(), key=parse_semester_key)
        last_semester = sorted_semesters[-1]

    # 7. Compute the next semester name
    next_sem = compute_next_semester(
        last_semester,
        default_semester=default_sem,
        default_year=default_year
    )

    # 7. Populate courses for this semester
    grades_map = initial_grades or {}
    semester_payload: Dict[str, str] = {}
    for code in clean_course_codes:
        raw_grade = grades_map.get(code)
        if raw_grade is not None:
            semester_payload[code] = normalize_grade(raw_grade)
        else:
            semester_payload[code] = ""

    records[next_sem] = semester_payload
    db_tr.records = records
    flag_modified(db_tr, "records")

    db.add(db_tr)
    db.commit()
    db.refresh(db_tr)

    # Recalculate student GPA and electives status after transcript update
    recalculate_student_gpa(db, student_id)
    update_student_electives_status(db, student_id)
    _empty_student_current_courses(db, student_id)

    return {
        "semester": next_sem,
        "total_credit_hours": total_credit_hours,
        "semester_limit": institute.semester_limit,
        "transcript": db_tr
    }


def recalculate_student_gpa(db: Session, student_id: int) -> float:
    """
    Calculates and updates a student's cumulative GPA based on the latest graded attempt
    for each course in their transcript (retaken courses replace older attempts).
    Formula: GPA = sum(grade_weight * credit_hours) / sum(credit_hours)
    """
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        return 0.0

    tr = get_transcript_by_student_id(db, student_id)
    if not tr or not tr.records:
        student.gpa = 0.0
        db.add(student)
        db.commit()
        db.refresh(student)
        return 0.0

    course_codes = set()
    for sem_courses in tr.records.values():
        if isinstance(sem_courses, dict):
            for c_code in sem_courses.keys():
                course_codes.add(c_code.upper().strip())

    courses = (
        db.query(Course)
        .filter(Course.code.in_(list(course_codes)), Course.institute_id == student.institution_id)
        .all()
    ) if course_codes and student.institution_id else (
        db.query(Course).filter(Course.code.in_(list(course_codes))).all() if course_codes else []
    )
    course_credits = {c.code.upper().strip(): c.credit_hours for c in courses}

    # Chronologically sort semesters so newer attempts overwrite older attempts
    sorted_sems = sorted(tr.records.keys(), key=parse_semester_key)
    latest_course_attempts: Dict[str, str] = {}

    for sem in sorted_sems:
        sem_courses = tr.records.get(sem)
        if not isinstance(sem_courses, dict):
            continue
        for c_code, grade in sem_courses.items():
            if not grade or not str(grade).strip():
                continue
            clean_code = c_code.upper().strip()
            latest_course_attempts[clean_code] = str(grade).strip()

    total_points = 0.0
    total_credits = 0

    for clean_code, grade in latest_course_attempts.items():
        cr = course_credits.get(clean_code, 3)
        if cr <= 0:
            continue
        try:
            weight = grade_to_weight(grade)
            total_points += weight * cr
            total_credits += cr
        except Exception:
            continue

    if total_credits > 0:
        student.gpa = round(total_points / total_credits, 2)
    else:
        student.gpa = 0.0

    db.add(student)
    db.commit()
    db.refresh(student)
    return student.gpa


def update_student_electives_status(db: Session, student_id: int) -> bool:
    """
    Checks if a student has completed at least 4 electives (courses that are not part
    of the student's major but are of the same degree), and updates student.electives.
    """
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student or not student.degree_id:
        return False

    if not student.major_id:
        # A student with no declared major cannot have major-differentiated electives yet
        if student.electives:
            student.electives = False
            db.add(student)
            db.commit()
            db.refresh(student)
        return False

    other_majors = db.query(Major).filter(
        Major.degree_id == student.degree_id,
        Major.id != student.major_id
    ).all()

    inst = student.institution or db.query(Institute).filter(Institute.id == student.institution_id).first()
    general_courses = (
        set(c.upper().strip() for c in (getattr(inst, "general_courses", None) or []) if c and c.strip())
        if inst
        else set()
    )
    elective_codes = set()
    major_courses = set(c.upper().strip() for c in (student.major.courses or [])) if student.major else set()
    degree_courses = set(c.upper().strip() for c in (student.degree.courses or [])) if student.degree else set()

    for m in other_majors:
        for c in (m.courses or []):
            clean_c = c.upper().strip()
            if clean_c not in major_courses and clean_c not in degree_courses and clean_c not in general_courses:
                elective_codes.add(clean_c)

    tr = get_transcript_by_student_id(db, student_id)
    passed_electives = set()
    if tr and tr.records:
        sorted_sems = sorted(tr.records.keys(), key=parse_semester_key)
        latest_elective_attempts: Dict[str, str] = {}
        for sem in sorted_sems:
            sem_courses = tr.records.get(sem)
            if not isinstance(sem_courses, dict):
                continue
            for code, grade in sem_courses.items():
                if not grade or not str(grade).strip():
                    continue
                clean_code = code.upper().strip()
                if clean_code in elective_codes:
                    latest_elective_attempts[clean_code] = str(grade).strip()

        for clean_code, grade in latest_elective_attempts.items():
            try:
                if grade_to_weight(grade) <= 4.0:
                    passed_electives.add(clean_code)
            except Exception:
                pass

    inst = student.institution or db.query(Institute).filter(Institute.id == student.institution_id).first()
    required_electives = inst.elective_count if (inst and inst.elective_count is not None) else 4
    required_elective_credits = inst.elective_credit_hours if (inst and getattr(inst, "elective_credit_hours", None) is not None) else 12

    passed_elective_credits = 0
    if passed_electives:
        c_objs = (
            db.query(Course)
            .filter(Course.code.in_(list(passed_electives)), Course.institute_id == student.institution_id)
            .all()
        ) if student.institution_id else (
            db.query(Course).filter(Course.code.in_(list(passed_electives))).all()
        )
        passed_elective_credits = sum(c.credit_hours for c in c_objs)

    is_complete = (len(passed_electives) >= required_electives) and (passed_elective_credits >= required_elective_credits)
    student.electives = is_complete
    db.add(student)
    db.commit()
    db.refresh(student)
    return is_complete


def get_transcript_by_student_id(db: Session, student_id: int) -> Optional[Transcript]:
    """Getter: retrieves transcript for a given student ID."""
    return db.query(Transcript).filter(Transcript.student_id == student_id).first()


def get_transcript_by_id(db: Session, transcript_id: int) -> Optional[Transcript]:
    """Getter: retrieves transcript by primary key ID."""
    return db.query(Transcript).filter(Transcript.id == transcript_id).first()


def get_student_curriculum_course_codes(db: Session, student_id: int) -> set[str]:
    """
    Returns the set of uppercase course codes belonging to the student's curriculum:
    - Institute general courses for the student's institute
    - Degree courses for the student's degree
    - Major courses for all majors belonging to the student's degree
    """
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        return set()

    curriculum_codes: set[str] = set()

    # 1. Institute general courses
    if student.institution_id:
        inst = db.query(Institute).filter(Institute.id == student.institution_id).first()
        if inst and inst.general_courses:
            for c in inst.general_courses:
                if c and str(c).strip():
                    curriculum_codes.add(str(c).upper().strip())

    # 2. Degree courses
    if student.degree_id:
        deg = db.query(Degree).filter(Degree.id == student.degree_id).first()
        if deg:
            if deg.courses:
                for c in deg.courses:
                    if c and str(c).strip():
                        curriculum_codes.add(str(c).upper().strip())

            # 3. Majors belonging to the student's degree
            majors = db.query(Major).filter(Major.degree_id == student.degree_id).all()
            for m in majors:
                if m.courses:
                    for c in m.courses:
                        if c and str(c).strip():
                            curriculum_codes.add(str(c).upper().strip())

    return curriculum_codes


def validate_transcript_catalog_courses(
    db: Session,
    records: Optional[Dict[str, Any]],
    student_id: Optional[int] = None,
) -> None:
    """
    Validates that every course code in records:
    1. Exists in the Course catalog (courses table).
    2. If student_id is provided, matches the student's institute (general courses),
       degree, or majors belonging to that degree.
    Raises ValueError with details if any course is missing or unauthorized.
    """
    if not records or not isinstance(records, dict):
        return

    all_codes: set[str] = set()
    for sem_courses in records.values():
        if isinstance(sem_courses, dict):
            for code in sem_courses.keys():
                if code and str(code).strip():
                    all_codes.add(str(code).upper().strip())

    if not all_codes:
        return

    from sqlalchemy import func
    found_rows = db.query(Course.code).filter(func.upper(Course.code).in_(list(all_codes))).all()
    existing_codes = {row[0].upper().strip() for row in found_rows if row and row[0]}

    missing = sorted(list(all_codes - existing_codes))
    if missing:
        missing_str = ", ".join(missing)
        raise ValueError(
            f"The following course(s) are not available in our catalog: {missing_str}. "
            "All transcript courses must be registered in the catalog."
        )

    if student_id is not None:
        student = db.query(Student).filter(Student.id == student_id).first()
        if not student:
            raise ValueError(f"Student with ID {student_id} not found.")

        if not student.institution_id or not student.degree_id:
            raise ValueError(
                "Student must be enrolled in an institute and degree before recording transcript courses."
            )

        curriculum_codes = get_student_curriculum_course_codes(db, student_id)
        unmatched_curriculum = sorted(list(all_codes - curriculum_codes))
        if unmatched_curriculum:
            unmatched_str = ", ".join(unmatched_curriculum)
            raise ValueError(
                f"The following course(s) do not match student's institute, degree, or majors curriculum: {unmatched_str}. "
                "All transcript courses must belong to the student's institute, degree, and majors curriculum."
            )


def create_or_update_transcript(db: Session, transcript_in: TranscriptCreate) -> Transcript:
    """Setter: creates a new transcript or updates existing transcript records for a student."""
    validate_transcript_catalog_courses(db, transcript_in.records, student_id=transcript_in.student_id)
    db_tr = get_transcript_by_student_id(db, transcript_in.student_id)
    if db_tr:
        db_tr.records = transcript_in.records
        flag_modified(db_tr, "records")
    else:
        db_tr = Transcript(
            student_id=transcript_in.student_id,
            records=transcript_in.records
        )
        db.add(db_tr)
    db.commit()
    db.refresh(db_tr)

    # Recalculate student GPA and electives status after transcript update
    recalculate_student_gpa(db, transcript_in.student_id)
    update_student_electives_status(db, transcript_in.student_id)
    _empty_student_current_courses(db, transcript_in.student_id)
    return db_tr


def update_transcript_records(db: Session, db_tr: Transcript, transcript_in: TranscriptUpdate) -> Transcript:
    """Setter: replaces transcript records."""
    if transcript_in.records is not None:
        validate_transcript_catalog_courses(db, transcript_in.records, student_id=db_tr.student_id)
        db_tr.records = copy.deepcopy(transcript_in.records)
        flag_modified(db_tr, "records")
    db.add(db_tr)
    db.commit()
    db.refresh(db_tr)

    # Recalculate student GPA and electives status after transcript update
    recalculate_student_gpa(db, db_tr.student_id)
    update_student_electives_status(db, db_tr.student_id)
    _empty_student_current_courses(db, db_tr.student_id)
    return db_tr


def set_course_grade(
    db: Session,
    student_id: int,
    semester: str,
    course_code: str,
    grade: Any
) -> Transcript:
    """
    Setter: updates or adds a course letter grade from grading.py within a semester.
    e.g. semester="Winter 2026", course_code="CSEN104", grade="A"
    """
    clean_code = course_code.upper().strip()
    student = db.query(Student).filter(Student.id == student_id).first()
    inst_id = student.institution_id if student else None
    course = (
        db.query(Course)
        .filter(Course.code.ilike(clean_code), Course.institute_id == inst_id)
        .first()
    ) if inst_id else (
        db.query(Course).filter(Course.code.ilike(clean_code)).first()
    )
    if not course:
        raise ValueError(f"Course '{clean_code}' is not available in our catalog.")

    curriculum_codes = get_student_curriculum_course_codes(db, student_id)
    if curriculum_codes and clean_code not in curriculum_codes:
        raise ValueError(
            f"Course '{clean_code}' does not match student's institute, degree, or majors curriculum."
        )

    db_tr = get_transcript_by_student_id(db, student_id)
    if not db_tr:
        db_tr = Transcript(student_id=student_id, records={})
        db.add(db_tr)

    records = copy.deepcopy(db_tr.records) if db_tr.records else {}
    if semester not in records:
        records[semester] = {}
    records[semester][clean_code] = normalize_grade(grade)
    db_tr.records = records
    flag_modified(db_tr, "records")

    db.add(db_tr)
    db.commit()
    db.refresh(db_tr)

    # Recalculate student GPA and electives status after transcript grade update
    recalculate_student_gpa(db, student_id)
    update_student_electives_status(db, student_id)
    _empty_student_current_courses(db, student_id)
    return db_tr


def delete_transcript(db: Session, db_tr: Transcript) -> bool:
    """Setter: deletes transcript."""
    student_id = db_tr.student_id
    db.delete(db_tr)
    db.commit()

    # Reset student GPA and electives status after deleting transcript
    student = db.query(Student).filter(Student.id == student_id).first()
    if student:
        student.gpa = 0.0
        student.electives = False
        db.add(student)
        db.commit()
        db.refresh(student)
    _empty_student_current_courses(db, student_id)
    return True
