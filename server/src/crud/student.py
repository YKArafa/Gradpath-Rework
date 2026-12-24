from typing import List, Optional
from sqlalchemy.orm import Session

from server.shared.db.models import Student, User, UserRole, Major, Degree
from server.src.core.security import hash_password
from server.src.schemas.student import StudentCreate, StudentUpdate


def get_student_by_id(db: Session, student_id: int) -> Optional[Student]:
    """Getter: retrieves student by ID."""
    return db.query(Student).filter(Student.id == student_id).first()


def get_student_by_email(db: Session, email: str) -> Optional[Student]:
    """Getter: retrieves student by email."""
    return db.query(Student).filter(Student.email == email.lower().strip()).first()


def get_students(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    institution_id: Optional[int] = None,
    degree_id: Optional[int] = None,
    major_id: Optional[int] = None
) -> List[Student]:
    """Getter: retrieves list of students with optional filters."""
    query = db.query(Student)
    if institution_id:
        query = query.filter(Student.institution_id == institution_id)
    if degree_id:
        query = query.filter(Student.degree_id == degree_id)
    if major_id:
        query = query.filter(Student.major_id == major_id)
    return query.offset(skip).limit(limit).all()


def create_student(db: Session, student_in: StudentCreate, initial_password: str = "Student123!") -> Student:
    """
    Setter: creates a student.
    If student_in.id is provided, links to that existing User.
    Otherwise, automatically creates a corresponding User record (with matching id).
    """
    email_clean = student_in.email.lower().strip()
    user_id = student_in.id

    if user_id:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise ValueError(f"User with ID {user_id} does not exist.")
    else:
        # Check if user with this email already exists
        user = db.query(User).filter(User.email == email_clean).first()
        if not user:
            user = User(
                email=email_clean,
                password_hash=hash_password(initial_password),
                role=UserRole.STUDENT,
                institution_id=student_in.institution_id
            )
            db.add(user)
            db.flush()
        user_id = user.id

    pref_dict = student_in.preferences.model_dump() if hasattr(student_in.preferences, "model_dump") else dict(student_in.preferences)

    db_student = Student(
        id=user_id,
        institution_id=student_in.institution_id,
        name=student_in.name,
        email=email_clean,
        degree_id=student_in.degree_id,
        major_id=student_in.major_id,
        semester_of_enrollment=student_in.semester_of_enrollment,
        gpa=student_in.gpa if student_in.gpa is not None else 0.0,
        electives=student_in.electives if student_in.electives is not None else False,
        preferences=pref_dict
    )
    db.add(db_student)
    db.commit()
    db.refresh(db_student)
    return db_student


def update_student(db: Session, db_student: Student, student_in: StudentUpdate) -> Student:
    """Setter: updates student attributes and ensures electives status is recalculated if major changes."""
    fields_set = student_in.model_fields_set if hasattr(student_in, "model_fields_set") else set(student_in.dict(exclude_unset=True).keys())
    major_changed = False

    if student_in.name is not None:
        db_student.name = student_in.name
    if student_in.email is not None:
        db_student.email = student_in.email.lower().strip()
    if student_in.institution_id is not None:
        db_student.institution_id = student_in.institution_id
    # Handle degree_id update (allows setting to an ID or setting to None)
    if "degree_id" in fields_set:
        target_degree_id = student_in.degree_id if student_in.degree_id else None
        if target_degree_id is not None:
            deg_obj = db.query(Degree).filter(Degree.id == target_degree_id).first()
            if not deg_obj:
                raise ValueError(f"Degree with ID {target_degree_id} not found.")
        if db_student.degree_id != target_degree_id:
            db_student.degree_id = target_degree_id
            # If degree changes, clear major unless major belongs to the new degree
            if db_student.major_id is not None:
                current_major = db.query(Major).filter(Major.id == db_student.major_id).first()
                if not current_major or current_major.degree_id != target_degree_id:
                    db_student.major_id = None
                    major_changed = True

    # Handle major_id update (allows setting to an ID or setting to None)
    if "major_id" in fields_set:
        target_major_id = student_in.major_id if student_in.major_id else None
        if target_major_id is not None:
            major_obj = db.query(Major).filter(Major.id == target_major_id).first()
            if not major_obj:
                raise ValueError(f"Major with ID {target_major_id} not found.")
            active_degree_id = db_student.degree_id
            if active_degree_id and major_obj.degree_id != active_degree_id:
                raise ValueError(f"Selected major '{major_obj.name}' does not belong to the student's degree.")
            if not active_degree_id:
                raise ValueError("Cannot select a major before choosing a degree.")
        if db_student.major_id != target_major_id:
            db_student.major_id = target_major_id
            major_changed = True

    if student_in.semester_of_enrollment is not None:
        db_student.semester_of_enrollment = student_in.semester_of_enrollment
    if student_in.gpa is not None:
        db_student.gpa = student_in.gpa
    if student_in.electives is not None:
        db_student.electives = student_in.electives
    if student_in.preferences is not None:
        db_student.preferences = (
            student_in.preferences.model_dump()
            if hasattr(student_in.preferences, "model_dump")
            else dict(student_in.preferences)
        )

    db.add(db_student)
    db.commit()
    db.refresh(db_student)

    # If the major was updated, recalculate the electives status
    if major_changed:
        from server.src.crud.transcript import update_student_electives_status
        update_student_electives_status(db, db_student.id)
        db.refresh(db_student)

    return db_student


def delete_student(db: Session, db_student: Student) -> bool:
    """Setter: deletes student record and automatically deletes transcript and user."""
    user = db.query(User).filter(User.id == db_student.id).first()
    if user:
        db.delete(user)
    else:
        db.delete(db_student)
    db.commit()
    return True

