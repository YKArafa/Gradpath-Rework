from typing import List, Optional
from sqlalchemy.orm import Session

from server.shared.db.models import Course, Institute
from server.shared.enums import NormalSemesterEligibility
from server.src.schemas.course import CourseCreate, CourseUpdate


def get_course_by_id(db: Session, course_id: int) -> Optional[Course]:
    """Getter: retrieves course by ID."""
    return db.query(Course).filter(Course.id == course_id).first()


def get_course_by_code(db: Session, code: str, institute_id: Optional[int] = None) -> Optional[Course]:
    """Getter: retrieves course by code, optionally scoped to an institute."""
    query = db.query(Course).filter(Course.code == code.upper().strip())
    if institute_id is not None:
        query = query.filter(Course.institute_id == institute_id)
    return query.first()


def get_courses(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    search: Optional[str] = None,
    institute_id: Optional[int] = None,
) -> List[Course]:
    """Getter: retrieves courses with optional search on code or title and optional institute filter."""
    query = db.query(Course)
    if institute_id is not None:
        query = query.filter(Course.institute_id == institute_id)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter((Course.code.ilike(pattern)) | (Course.title.ilike(pattern)))
    return query.offset(skip).limit(limit).all()


def validate_courses_belong_to_institute(
    db: Session,
    institute_id: int,
    course_codes: List[str]
) -> None:
    """
    Validates that all specified course codes exist and belong to the given institute.
    Raises ValueError if any course code belongs to another institute or does not exist.
    """
    if not course_codes:
        return

    clean_codes = list(dict.fromkeys(c.upper().strip() for c in course_codes if c and c.strip()))
    if not clean_codes:
        return

    if not institute_id:
        raise ValueError("An institute ID is required to validate courses.")

    # Check courses belonging to this institute
    valid_courses = db.query(Course.code).filter(
        Course.institute_id == institute_id,
        Course.code.in_(clean_codes)
    ).all()
    valid_set = {vc[0].upper().strip() for vc in valid_courses}

    invalid_codes = [c for c in clean_codes if c not in valid_set]
    if invalid_codes:
        # Check if any belong to another institute
        other_inst_courses = db.query(Course.code, Course.institute_id).filter(
            Course.code.in_(invalid_codes)
        ).all()
        other_map = {oc[0].upper().strip(): oc[1] for oc in other_inst_courses}

        for inv_code in invalid_codes:
            if inv_code in other_map:
                raise ValueError(
                    f"Course '{inv_code}' belongs to another institute (institute ID {other_map[inv_code]}) and cannot be selected."
                )
            else:
                raise ValueError(
                    f"Course '{inv_code}' does not exist in the catalog for institute ID {institute_id}."
                )


def validate_credit_hours_against_limits(
    credit_hours: int,
    summer_eligibility: bool,
    semester_credit_hour_limit: Optional[int],
    summer_credit_hour_limit: Optional[int],
) -> None:
    """
    Validates course credit hours against the applicable institute limit:
    summer_credit_hour_limit when summer_eligibility is True, or
    semester_credit_hour_limit when summer_eligibility is False.
    """
    if summer_eligibility:
        limit = summer_credit_hour_limit
        if limit is not None and credit_hours > limit:
            raise ValueError(
                f"Course credit hours ({credit_hours}) must be less than or equal to the institute's "
                f"summer semester credit hour limit ({limit}) when summer eligibility is enabled."
            )
    else:
        limit = semester_credit_hour_limit
        if limit is not None and credit_hours > limit:
            raise ValueError(
                f"Course credit hours ({credit_hours}) must be less than or equal to the institute's "
                f"normal semester credit hour limit ({limit})."
            )


def validate_course_credit_hours_for_institute(
    db: Session,
    institute_id: int,
    credit_hours: int,
    summer_eligibility: bool,
) -> None:
    """Looks up the institute and validates course credit hours against its active semester limit."""
    if not institute_id:
        return
    inst = db.query(Institute).filter(Institute.id == institute_id).first()
    if not inst:
        return
    validate_credit_hours_against_limits(
        credit_hours=credit_hours,
        summer_eligibility=bool(summer_eligibility),
        semester_credit_hour_limit=inst.semester_credit_hour_limit,
        summer_credit_hour_limit=inst.summer_credit_hour_limit,
    )


def create_course(db: Session, course_in: CourseCreate) -> Course:
    """Setter: creates a new course."""
    norm_elig = course_in.normal_semester_eligibility
    if norm_elig is not None:
        norm_elig = str(norm_elig.value if hasattr(norm_elig, "value") else norm_elig).lower().strip()
    else:
        norm_elig = "both"

    clean_prereqs = list(dict.fromkeys(p.upper().strip() for p in (course_in.prerequisite_courses or []) if p and p.strip()))
    clean_code = course_in.code.upper().strip()
    if clean_code in clean_prereqs:
        raise ValueError(f"Course '{clean_code}' cannot list itself as a prerequisite.")
    if clean_prereqs:
        validate_courses_belong_to_institute(db, course_in.institute_id, clean_prereqs)

    effective_summer = course_in.summer_eligibility if course_in.summer_eligibility is not None else True
    validate_course_credit_hours_for_institute(
        db=db,
        institute_id=course_in.institute_id,
        credit_hours=course_in.credit_hours,
        summer_eligibility=effective_summer,
    )

    db_course = Course(
        institute_id=course_in.institute_id,
        code=clean_code,
        title=course_in.title.strip(),
        credit_hours=course_in.credit_hours,
        description=course_in.description,
        prerequisite_courses=clean_prereqs,
        subject_type=course_in.subject_type,
        summer_eligibility=course_in.summer_eligibility if course_in.summer_eligibility is not None else True,
        bachelor=bool(course_in.bachelor) if course_in.bachelor is not None else False,
        normal_semester_eligibility=NormalSemesterEligibility(norm_elig),
    )
    db.add(db_course)
    db.commit()
    db.refresh(db_course)
    return db_course


def update_course(db: Session, db_course: Course, course_in: CourseUpdate) -> Course:
    """Setter: updates course fields."""
    fields_set = (
        course_in.model_fields_set
        if hasattr(course_in, "model_fields_set")
        else set(course_in.dict(exclude_unset=True).keys())
    )
    target_inst_id = course_in.institute_id if course_in.institute_id is not None else db_course.institute_id
    target_code = course_in.code.upper().strip() if course_in.code else db_course.code
    target_credits = course_in.credit_hours if course_in.credit_hours is not None else db_course.credit_hours
    target_summer = (
        course_in.summer_eligibility
        if course_in.summer_eligibility is not None
        else db_course.summer_eligibility
    )
    validate_course_credit_hours_for_institute(
        db=db,
        institute_id=target_inst_id,
        credit_hours=target_credits,
        summer_eligibility=target_summer,
    )

    if course_in.prerequisite_courses is not None:
        clean_prereqs = list(dict.fromkeys(p.upper().strip() for p in course_in.prerequisite_courses if p and p.strip()))
        if target_code in clean_prereqs:
            raise ValueError(f"Course '{target_code}' cannot list itself as a prerequisite.")
        if clean_prereqs:
            validate_courses_belong_to_institute(db, target_inst_id, clean_prereqs)
        db_course.prerequisite_courses = clean_prereqs
    elif course_in.institute_id is not None and db_course.prerequisite_courses:
        validate_courses_belong_to_institute(db, target_inst_id, db_course.prerequisite_courses)

    if course_in.institute_id is not None:
        db_course.institute_id = course_in.institute_id
    if course_in.code is not None:
        db_course.code = target_code
    if course_in.title is not None:
        db_course.title = course_in.title.strip()
    if course_in.credit_hours is not None:
        db_course.credit_hours = course_in.credit_hours
    if course_in.description is not None:
        db_course.description = course_in.description
    if "subject_type" in fields_set:
        db_course.subject_type = course_in.subject_type
    if course_in.summer_eligibility is not None:
        db_course.summer_eligibility = course_in.summer_eligibility
    if course_in.bachelor is not None:
        db_course.bachelor = bool(course_in.bachelor)
    if course_in.normal_semester_eligibility is not None:
        norm_elig = course_in.normal_semester_eligibility
        norm_val = str(norm_elig.value if hasattr(norm_elig, "value") else norm_elig).lower().strip()
        db_course.normal_semester_eligibility = NormalSemesterEligibility(norm_val)

    db.add(db_course)
    db.commit()
    db.refresh(db_course)
    return db_course


def set_prerequisites(db: Session, db_course: Course, prereqs: List[str]) -> Course:
    """Setter: explicitly sets the prerequisite course codes for a course."""
    clean_prereqs = list(dict.fromkeys(p.upper().strip() for p in prereqs if p and p.strip()))
    if db_course.code in clean_prereqs:
        raise ValueError(f"Course '{db_course.code}' cannot list itself as a prerequisite.")
    if clean_prereqs:
        validate_courses_belong_to_institute(db, db_course.institute_id, clean_prereqs)
    db_course.prerequisite_courses = clean_prereqs
    db.add(db_course)
    db.commit()
    db.refresh(db_course)
    return db_course


def delete_course(db: Session, db_course: Course) -> bool:
    """Setter: deletes a course."""
    db.delete(db_course)
    db.commit()
    return True

