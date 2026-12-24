from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import User, UserRole
from server.src.core.deps import get_current_user
from server.src.core.onboarding import ensure_student_onboarding_complete
from server.src.crud.current_courses import (
    build_current_courses_response,
    clear_current_courses_for_student,
    set_current_courses,
)
from server.src.crud.student import get_student_by_id
from server.src.schemas.current_courses import CurrentCoursesResponse, CurrentCoursesUpdate

router = APIRouter(prefix="/current-courses", tags=["Current Courses"])


def _verify_access(current_user: User, student_id: int) -> None:
    """Allows a student to access/modify their own current courses, or an advisor/admin for any student."""
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Students can only access or update their own current courses.",
        )


@router.get("/student/{student_id}", response_model=CurrentCoursesResponse)
def get_student_current_courses(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Getter: retrieves the student's current courses, semester, and available curriculum options."""
    _verify_access(current_user, student_id)
    ensure_student_onboarding_complete(db, current_user, student_id)
    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    return build_current_courses_response(db, student_id)


@router.put("/student/{student_id}", response_model=CurrentCoursesResponse)
def update_student_current_courses(
    student_id: int,
    payload: CurrentCoursesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Setter: sets or updates the student's currently taken courses and semester."""
    _verify_access(current_user, student_id)
    ensure_student_onboarding_complete(db, current_user, student_id)
    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    try:
        set_current_courses(db, student_id=student_id, semester=payload.semester, courses=payload.courses)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))

    return build_current_courses_response(db, student_id)


@router.delete("/student/{student_id}", response_model=CurrentCoursesResponse)
def clear_student_current_courses(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Setter: clears the student's current courses list."""
    _verify_access(current_user, student_id)
    ensure_student_onboarding_complete(db, current_user, student_id)
    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    clear_current_courses_for_student(db, student_id=student_id)
    return build_current_courses_response(db, student_id)
