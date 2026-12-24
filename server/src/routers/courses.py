import re
from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import User
from server.src.core.deps import get_current_advisor
from server.src.crud.course import (
    create_course,
    delete_course,
    get_course_by_code,
    get_course_by_id,
    get_courses,
    set_prerequisites,
    update_course,
)
from server.src.schemas.course import CourseCreate, CourseResponse, CourseUpdate

router = APIRouter(prefix="/courses", tags=["Courses"])

COURSE_CODE_PATTERN = re.compile(r"^[A-Z]{2,}[0-9]+[A-Z0-9]*$")


def _validate_course_code_format(code: str) -> str:
    clean_code = (code or "").strip().upper()
    if not clean_code or len(clean_code) > 50 or not COURSE_CODE_PATTERN.match(clean_code):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Invalid course code. Course codes must start with at least 2 letters "
                "followed by numbers with no spaces or special characters (e.g. CSEN501, MATH103)."
            ),
        )
    return clean_code


@router.get("", response_model=List[CourseResponse])
def list_courses(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    search: Optional[str] = Query(None, description="Search by course code or title"),
    institute_id: Optional[int] = Query(None, description="Filter by institute ID"),
    db: Session = Depends(get_db)
) -> Any:
    """Getter: retrieves courses list with optional keyword search and institute filter."""
    return get_courses(db, skip=skip, limit=limit, search=search, institute_id=institute_id)


@router.get("/{course_id}", response_model=CourseResponse)
def get_course(course_id: int, db: Session = Depends(get_db)) -> Any:
    """Getter: retrieves course by numeric ID."""
    course = get_course_by_id(db, course_id=course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    return course


@router.get("/code/{code}", response_model=CourseResponse)
def get_course_by_code_endpoint(
    code: str,
    institute_id: Optional[int] = Query(None, description="Institute ID to scope lookup"),
    db: Session = Depends(get_db)
) -> Any:
    """Getter: retrieves course by course code (e.g. 'AS101'), optionally scoped to an institute."""
    course = get_course_by_code(db, code=code, institute_id=institute_id)
    if not course:
        scope_msg = f" for institute {institute_id}" if institute_id else ""
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Course with code '{code}' not found{scope_msg}.")
    return course


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
def add_course(
    course_in: CourseCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: creates a new course (advisor/admin only)."""
    clean_code = _validate_course_code_format(course_in.code)
    if get_course_by_code(db, clean_code, institute_id=course_in.institute_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Course with code '{clean_code}' already exists for this institute."
        )
    try:
        return create_course(db, course_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{course_id}", response_model=CourseResponse)
def edit_course(
    course_id: int,
    course_in: CourseUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: updates course information (advisor/admin only)."""
    course = get_course_by_id(db, course_id=course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    target_inst_id = course_in.institute_id if course_in.institute_id is not None else course.institute_id
    target_code = _validate_course_code_format(course_in.code) if course_in.code is not None else course.code
    if target_code != course.code or target_inst_id != course.institute_id:
        existing = get_course_by_code(db, target_code, institute_id=target_inst_id)
        if existing and existing.id != course.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Course with code '{target_code}' already exists for this institute."
            )

    try:
        return update_course(db, course, course_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{course_id}/prerequisites", response_model=CourseResponse)
def update_prerequisites(
    course_id: int,
    prerequisite_courses: List[str],
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: sets the prerequisite courses array for a given course."""
    course = get_course_by_id(db, course_id=course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    try:
        return set_prerequisites(db, course, prerequisite_courses)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_course(
    course_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
):
    """Setter: deletes a course (advisor/admin only)."""
    course = get_course_by_id(db, course_id=course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    delete_course(db, course)
    return None

