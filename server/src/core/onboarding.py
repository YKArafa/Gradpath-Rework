from typing import Any, Dict, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from server.shared.db.models import Student, Transcript, User, UserRole


def has_non_empty_transcript_records(records: Optional[Dict[str, Any]]) -> bool:
    """Returns True iff records contains at least one semester with at least one non-empty course code."""
    if not isinstance(records, dict):
        return False
    for sem_courses in records.values():
        if isinstance(sem_courses, dict):
            for code in sem_courses.keys():
                if code is not None and str(code).strip():
                    return True
    return False


def get_student_onboarding_status(db: Session, student_id: int) -> Dict[str, Any]:
    """Computes profile_complete, has_transcript, and onboarding_complete flags for a student."""
    student = db.query(Student).filter(Student.id == student_id).first()
    tr = db.query(Transcript).filter(Transcript.student_id == student_id).first()

    profile_complete = bool(
        student
        and student.name
        and student.name.strip()
        and student.institution_id is not None
        and student.degree_id is not None
        and student.semester_of_enrollment
        and student.semester_of_enrollment.strip()
    )
    has_transcript = bool(tr and has_non_empty_transcript_records(tr.records))
    onboarding_complete = profile_complete and has_transcript

    return {
        "profile_complete": profile_complete,
        "has_transcript": has_transcript,
        "onboarding_complete": onboarding_complete,
        "student": student,
    }


def ensure_student_profile_complete(
    db: Session,
    student_id: int,
    action: str = "This action",
) -> Student:
    """Raises 404 if student missing or 400 if the student's required profile fields are incomplete."""
    onboarding = get_student_onboarding_status(db, student_id)
    student = onboarding["student"]
    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student not found.",
        )
    if not onboarding["profile_complete"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"{action} requires completing your academic profile first "
                "(select your institution, degree, and enrollment semester)."
            ),
        )
    return student


def ensure_student_onboarding_complete(
    db: Session,
    current_user: User,
    student_id: int,
) -> None:
    """Blocks student-role access with 403 until both profile and non-empty transcript are set up."""
    if current_user.role != UserRole.STUDENT:
        return

    onboarding = get_student_onboarding_status(db, student_id)
    if not onboarding["profile_complete"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please complete your academic profile (select your degree) before accessing this feature.",
        )
    if not onboarding["has_transcript"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please upload or add at least one course to your transcript before accessing this feature.",
        )
