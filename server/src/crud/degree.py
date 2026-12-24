from typing import List, Optional
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from server.shared.db.models import Course, Degree
from server.src.crud.course import validate_courses_belong_to_institute
from server.src.schemas.degree import DegreeCreate, DegreeUpdate


def _find_institute_internship_course(db: Session, institute_id: int) -> Optional[Course]:
    """Returns the Internship course for an institute (title == 'Internship'), if one exists."""
    return (
        db.query(Course)
        .filter(
            Course.institute_id == institute_id,
            func.lower(func.trim(Course.title)) == "internship",
        )
        .first()
    )


def get_degree_by_id(db: Session, degree_id: int) -> Optional[Degree]:
    """Getter: retrieves degree by ID."""
    return db.query(Degree).filter(Degree.id == degree_id).first()


def get_degrees(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    institute_id: Optional[int] = None
) -> List[Degree]:
    """Getter: retrieves degrees with optional institute filtering."""
    query = db.query(Degree)
    if institute_id:
        query = query.filter(Degree.institute_id == institute_id)
    return query.offset(skip).limit(limit).all()


def create_degree(db: Session, degree_in: DegreeCreate) -> Degree:
    """Setter: creates a new degree."""
    clean_courses = list(dict.fromkeys(c.upper().strip() for c in (degree_in.courses or []) if c and c.strip()))
    if degree_in.has_internship is True:
        intern = _find_institute_internship_course(db, degree_in.institute_id)
        if not intern:
            raise ValueError("The selected institute does not have an Internship course configured.")
        intern_code = intern.code.upper().strip()
        if intern_code not in clean_courses:
            clean_courses.append(intern_code)
    elif degree_in.has_internship is False:
        intern = _find_institute_internship_course(db, degree_in.institute_id)
        if intern:
            intern_code = intern.code.upper().strip()
            clean_courses = [c for c in clean_courses if c != intern_code]

    if clean_courses:
        validate_courses_belong_to_institute(db, degree_in.institute_id, clean_courses)
    db_degree = Degree(
        name=degree_in.name.strip(),
        year_count=degree_in.year_count,
        courses=clean_courses,
        institute_id=degree_in.institute_id,
        majors=degree_in.majors
    )
    db.add(db_degree)
    db.commit()
    db.refresh(db_degree)
    return db_degree


def update_degree(db: Session, db_degree: Degree, degree_in: DegreeUpdate) -> Degree:
    """Setter: updates degree fields."""
    target_inst_id = degree_in.institute_id if degree_in.institute_id is not None else db_degree.institute_id
    working_courses = (
        list(dict.fromkeys(c.upper().strip() for c in degree_in.courses if c and c.strip()))
        if degree_in.courses is not None
        else list(dict.fromkeys(c.upper().strip() for c in (db_degree.courses or []) if c and c.strip()))
    )

    if degree_in.has_internship is True:
        intern = _find_institute_internship_course(db, target_inst_id)
        if not intern:
            raise ValueError("The selected institute does not have an Internship course configured.")
        intern_code = intern.code.upper().strip()
        if intern_code not in working_courses:
            working_courses.append(intern_code)
    elif degree_in.has_internship is False:
        intern = _find_institute_internship_course(db, target_inst_id)
        if intern:
            intern_code = intern.code.upper().strip()
            working_courses = [c for c in working_courses if c != intern_code]

    if degree_in.courses is not None or degree_in.has_internship is not None:
        clean_courses = list(dict.fromkeys(working_courses))
        if clean_courses:
            validate_courses_belong_to_institute(db, target_inst_id, clean_courses)
        db_degree.courses = clean_courses
        flag_modified(db_degree, "courses")
    elif degree_in.institute_id is not None and db_degree.courses:
        validate_courses_belong_to_institute(db, target_inst_id, db_degree.courses)

    if degree_in.name is not None:
        db_degree.name = degree_in.name.strip()
    if degree_in.year_count is not None:
        db_degree.year_count = degree_in.year_count
    if degree_in.institute_id is not None:
        db_degree.institute_id = degree_in.institute_id
    if degree_in.majors is not None:
        db_degree.majors = degree_in.majors

    db.add(db_degree)
    db.commit()
    db.refresh(db_degree)
    return db_degree


def set_degree_courses(db: Session, db_degree: Degree, courses: List[str]) -> Degree:
    """Setter: sets course codes for this degree."""
    clean_courses = list(dict.fromkeys(c.upper().strip() for c in courses if c and c.strip()))
    if clean_courses:
        validate_courses_belong_to_institute(db, db_degree.institute_id, clean_courses)
    db_degree.courses = clean_courses
    db.add(db_degree)
    db.commit()
    db.refresh(db_degree)
    return db_degree


def set_degree_majors(db: Session, db_degree: Degree, majors: List[int]) -> Degree:
    """Setter: sets major IDs for this degree."""
    db_degree.majors = majors
    db.add(db_degree)
    db.commit()
    db.refresh(db_degree)
    return db_degree


def delete_degree(db: Session, db_degree: Degree) -> bool:
    """Setter: deletes degree."""
    db.delete(db_degree)
    db.commit()
    return True

