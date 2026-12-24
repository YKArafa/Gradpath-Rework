from datetime import datetime
from typing import Any, Dict, List, Optional, Set
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from server.shared.db.models import Course, CurrentCourses, Degree, Institute, Major, Student, Transcript
from server.src.core.grading import grade_to_weight
from server.src.crud.course import validate_courses_belong_to_institute
from server.src.crud.transcript import (
    compute_next_semester,
    get_student_curriculum_course_codes,
    get_transcript_by_student_id,
    parse_semester_key,
)


def get_latest_transcript_semester(db: Session, student_id: int) -> Optional[str]:
    """Returns the chronologically latest semester recorded in the student's transcript, or None."""
    tr = get_transcript_by_student_id(db, student_id)
    if not tr or not tr.records or not isinstance(tr.records, dict):
        return None
    sem_keys = [
        sem for sem, courses_dict in tr.records.items()
        if sem and isinstance(courses_dict, dict) and len(courses_dict) > 0
    ]
    if not sem_keys:
        # Fallback if a semester dict exists without courses
        sem_keys = [sem for sem in tr.records.keys() if sem]
    if not sem_keys:
        return None
    return sorted(sem_keys, key=parse_semester_key)[-1]


def get_current_courses_by_student_id(db: Session, student_id: int) -> Optional[CurrentCourses]:
    """Getter: retrieves the CurrentCourses record for a given student ID."""
    return db.query(CurrentCourses).filter(CurrentCourses.student_id == student_id).first()


def set_current_courses(
    db: Session,
    student_id: int,
    semester: Optional[str],
    courses: List[str],
) -> CurrentCourses:
    """
    Setter: creates or updates the student's current_courses record.
    Validates:
    - Semester format (e.g. 'Winter 2026', 'Spring 2027', 'Summer round 1 2027', 'Summer round 2 2027')
    - Semester cannot be earlier than the latest semester in the student's transcript
    - Courses belong to the student's institute and match student curriculum
    """
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise ValueError(f"Student with ID {student_id} not found.")

    clean_codes = list(dict.fromkeys(
        str(c).upper().strip() for c in (courses or []) if c and str(c).strip()
    ))
    clean_sem = semester.strip() if (semester and str(semester).strip()) else None

    if clean_codes and not clean_sem:
        raise ValueError("Please specify the semester in which you are currently taking these courses.")

    if clean_sem:
        sem_key = parse_semester_key(clean_sem)
        if sem_key[0] == 0 or sem_key[1] == 0:
            raise ValueError(
                f"Invalid semester format '{clean_sem}'. Use format like 'Winter 2026', 'Spring 2027', 'Summer round 1 2027', or 'Summer round 2 2027'."
            )

        latest_sem = get_latest_transcript_semester(db, student_id)
        if latest_sem and sem_key < parse_semester_key(latest_sem):
            raise ValueError(
                f"The semester of current courses ('{clean_sem}') cannot be earlier than the latest semester in the transcript ('{latest_sem}')."
            )

    if clean_codes:
        validate_courses_belong_to_institute(db, student.institution_id, clean_codes)
        curriculum_codes = get_student_curriculum_course_codes(db, student_id)
        if curriculum_codes:
            for code in clean_codes:
                if code not in curriculum_codes:
                    raise ValueError(
                        f"Course '{code}' does not match student's institute, degree, or majors curriculum."
                    )

    db_curr = get_current_courses_by_student_id(db, student_id)
    if not db_curr:
        db_curr = CurrentCourses(
            student_id=student_id,
            semester=clean_sem if (clean_codes or clean_sem) else None,
            courses=clean_codes,
        )
        db.add(db_curr)
    else:
        if not clean_codes and clean_sem is None:
            db_curr.courses = []
            db_curr.semester = None
        else:
            db_curr.courses = clean_codes
            db_curr.semester = clean_sem
        flag_modified(db_curr, "courses")

    db.commit()
    db.refresh(db_curr)
    return db_curr


def clear_current_courses_for_student(db: Session, student_id: int) -> None:
    """Empties the courses array in current_courses for the given student."""
    db_curr = get_current_courses_by_student_id(db, student_id)
    if db_curr:
        db_curr.courses = []
        flag_modified(db_curr, "courses")
        db.add(db_curr)
        db.commit()
        db.refresh(db_curr)


def _get_completed_codes_from_transcript(db: Session, student_id: int) -> Set[str]:
    """Returns uppercase course codes that the student has passed in their transcript."""
    tr = get_transcript_by_student_id(db, student_id)
    completed: Set[str] = set()
    if not tr or not tr.records or not isinstance(tr.records, dict):
        return completed

    sorted_sems = sorted(tr.records.keys(), key=parse_semester_key)
    latest_attempts: Dict[str, str] = {}
    for sem in sorted_sems:
        sem_courses = tr.records.get(sem)
        if not isinstance(sem_courses, dict):
            continue
        for c_code, grade in sem_courses.items():
            if not grade or not str(grade).strip():
                continue
            latest_attempts[c_code.upper().strip()] = str(grade).strip()

    for code, grade in latest_attempts.items():
        try:
            if grade_to_weight(grade) <= 4.0:
                completed.add(code)
        except Exception:
            continue
    return completed


def build_current_courses_response(db: Session, student_id: int) -> Dict[str, Any]:
    """Builds the full CurrentCoursesResponse dictionary including course details and curriculum options."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise ValueError(f"Student with ID {student_id} not found.")

    curr_rec = get_current_courses_by_student_id(db, student_id)
    latest_sem = get_latest_transcript_semester(db, student_id)
    if latest_sem:
        suggested_sem = compute_next_semester(latest_sem, default_semester=student.semester_of_enrollment)
    else:
        suggested_sem = student.semester_of_enrollment or f"Winter {datetime.now().year}"

    completed_in_transcript = _get_completed_codes_from_transcript(db, student_id)

    # Gather curriculum courses with category tags
    category_map: Dict[str, str] = {}
    ordered_curriculum_codes: List[str] = []

    institute = student.institution or (
        db.query(Institute).filter(Institute.id == student.institution_id).first()
        if student.institution_id else None
    )
    if institute and institute.general_courses:
        for c in institute.general_courses:
            if c and str(c).strip():
                code = str(c).upper().strip()
                if code not in category_map:
                    category_map[code] = "General"
                    ordered_curriculum_codes.append(code)

    degree = student.degree or (
        db.query(Degree).filter(Degree.id == student.degree_id).first()
        if student.degree_id else None
    )
    if degree and degree.courses:
        for c in degree.courses:
            if c and str(c).strip():
                code = str(c).upper().strip()
                if code not in category_map:
                    category_map[code] = "Core"
                    ordered_curriculum_codes.append(code)

    major = student.major or (
        db.query(Major).filter(Major.id == student.major_id).first()
        if student.major_id else None
    )
    if major and major.courses:
        for c in major.courses:
            if c and str(c).strip():
                code = str(c).upper().strip()
                if code not in category_map:
                    category_map[code] = "Major"
                    ordered_curriculum_codes.append(code)

    if degree:
        all_majors = db.query(Major).filter(Major.degree_id == degree.id).all()
        for m in all_majors:
            if student.major_id and m.id == student.major_id:
                continue
            for c in (m.courses or []):
                if c and str(c).strip():
                    code = str(c).upper().strip()
                    if code not in category_map:
                        category_map[code] = "Elective"
                        ordered_curriculum_codes.append(code)

    current_codes = list(dict.fromkeys(
        str(c).upper().strip() for c in (curr_rec.courses if curr_rec and curr_rec.courses else []) if c and str(c).strip()
    ))
    all_needed_codes = list(set(ordered_curriculum_codes) | set(current_codes))

    course_objs = (
        db.query(Course)
        .filter(Course.code.in_(all_needed_codes), Course.institute_id == student.institution_id)
        .all()
        if all_needed_codes and student.institution_id
        else (
            db.query(Course).filter(Course.code.in_(all_needed_codes)).all()
            if all_needed_codes else []
        )
    )
    course_map = {c.code.upper().strip(): c for c in course_objs}

    def to_detail(code: str) -> Dict[str, Any]:
        c_obj = course_map.get(code)
        subject_type = None
        if c_obj and c_obj.subject_type:
            subject_type = (
                c_obj.subject_type.value
                if hasattr(c_obj.subject_type, "value")
                else str(c_obj.subject_type)
            )
        return {
            "code": code,
            "title": c_obj.title if c_obj else code,
            "credit_hours": c_obj.credit_hours if c_obj else 3,
            "subject_type": subject_type,
            "category": category_map.get(code, "Curriculum"),
            "is_completed_in_transcript": code in completed_in_transcript,
        }

    course_details = [to_detail(code) for code in current_codes]
    total_credit_hours = sum(item["credit_hours"] for item in course_details)
    available_curriculum_courses = [to_detail(code) for code in ordered_curriculum_codes]

    return {
        "id": curr_rec.id if curr_rec else None,
        "student_id": student_id,
        "semester": curr_rec.semester if curr_rec else None,
        "courses": current_codes,
        "total_credit_hours": total_credit_hours,
        "course_details": course_details,
        "latest_transcript_semester": latest_sem,
        "suggested_semester": suggested_sem,
        "available_curriculum_courses": available_curriculum_courses,
    }
