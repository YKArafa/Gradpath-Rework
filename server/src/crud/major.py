from typing import List, Optional
from sqlalchemy.orm import Session

from server.shared.db.models import Degree, Major
from server.src.crud.course import validate_courses_belong_to_institute
from server.src.schemas.major import MajorCreate, MajorUpdate


def get_major_by_id(db: Session, major_id: int) -> Optional[Major]:
    """Getter: retrieves major by ID."""
    return db.query(Major).filter(Major.id == major_id).first()


def get_majors(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    degree_id: Optional[int] = None,
    institute_id: Optional[int] = None,
) -> List[Major]:
    """Getter: retrieves majors list with optional degree and institute filter."""
    query = db.query(Major)
    if institute_id:
        query = query.join(Degree, Major.degree_id == Degree.id).filter(Degree.institute_id == institute_id)
    if degree_id:
        query = query.filter(Major.degree_id == degree_id)
    return query.offset(skip).limit(limit).all()


def create_major(db: Session, major_in: MajorCreate) -> Major:
    """Setter: creates a new major."""
    parent_degree = db.query(Degree).filter(Degree.id == major_in.degree_id).first()
    if not parent_degree:
        raise ValueError(f"Parent degree with ID {major_in.degree_id} not found.")

    clean_courses = list(dict.fromkeys(c.upper().strip() for c in (major_in.courses or []) if c and c.strip()))
    if clean_courses:
        validate_courses_belong_to_institute(db, parent_degree.institute_id, clean_courses)

    db_major = Major(
        name=major_in.name.strip(),
        degree_id=major_in.degree_id,
        courses=clean_courses
    )
    db.add(db_major)
    db.commit()
    db.refresh(db_major)
    return db_major


def update_major(db: Session, db_major: Major, major_in: MajorUpdate) -> Major:
    """Setter: updates major fields."""
    target_degree_id = major_in.degree_id if major_in.degree_id is not None else db_major.degree_id
    parent_degree = db.query(Degree).filter(Degree.id == target_degree_id).first()
    if not parent_degree:
        raise ValueError(f"Parent degree with ID {target_degree_id} not found.")

    if major_in.courses is not None:
        clean_courses = list(dict.fromkeys(c.upper().strip() for c in major_in.courses if c and c.strip()))
        if clean_courses:
            validate_courses_belong_to_institute(db, parent_degree.institute_id, clean_courses)
        db_major.courses = clean_courses
    elif major_in.degree_id is not None and db_major.courses:
        validate_courses_belong_to_institute(db, parent_degree.institute_id, db_major.courses)

    if major_in.name is not None:
        db_major.name = major_in.name.strip()
    if major_in.degree_id is not None:
        db_major.degree_id = major_in.degree_id

    db.add(db_major)
    db.commit()
    db.refresh(db_major)
    return db_major


def set_major_courses(db: Session, db_major: Major, courses: List[str]) -> Major:
    """Setter: sets courses for this major."""
    parent_degree = db.query(Degree).filter(Degree.id == db_major.degree_id).first()
    if not parent_degree:
        raise ValueError(f"Parent degree with ID {db_major.degree_id} not found.")
    clean_courses = list(dict.fromkeys(c.upper().strip() for c in courses if c and c.strip()))
    if clean_courses:
        validate_courses_belong_to_institute(db, parent_degree.institute_id, clean_courses)
    db_major.courses = clean_courses
    db.add(db_major)
    db.commit()
    db.refresh(db_major)
    return db_major


def delete_major(db: Session, db_major: Major) -> bool:
    """Setter: deletes a major."""
    db.delete(db_major)
    db.commit()
    return True

