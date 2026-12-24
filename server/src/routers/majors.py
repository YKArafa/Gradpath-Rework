from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import User
from server.src.core.deps import get_current_advisor
from server.src.crud.major import (
    create_major,
    delete_major,
    get_major_by_id,
    get_majors,
    set_major_courses,
    update_major,
)
from server.src.schemas.major import MajorCreate, MajorResponse, MajorUpdate

router = APIRouter(prefix="/majors", tags=["Majors"])


@router.get("", response_model=List[MajorResponse])
def list_majors(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    degree_id: Optional[int] = Query(None, description="Filter by degree ID"),
    institute_id: Optional[int] = Query(None, description="Filter by institute ID"),
    db: Session = Depends(get_db)
) -> Any:
    """Getter: retrieves list of majors."""
    return get_majors(db, skip=skip, limit=limit, degree_id=degree_id, institute_id=institute_id)


@router.get("/{major_id}", response_model=MajorResponse)
def get_major(major_id: int, db: Session = Depends(get_db)) -> Any:
    """Getter: retrieves major by ID."""
    major = get_major_by_id(db, major_id=major_id)
    if not major:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Major not found.")
    return major


@router.post("", response_model=MajorResponse, status_code=status.HTTP_201_CREATED)
def add_major(
    major_in: MajorCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: creates a new major (advisor/admin only)."""
    try:
        return create_major(db, major_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{major_id}", response_model=MajorResponse)
def edit_major(
    major_id: int,
    major_in: MajorUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: updates major information (advisor/admin only)."""
    major = get_major_by_id(db, major_id=major_id)
    if not major:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Major not found.")
    try:
        return update_major(db, major, major_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{major_id}/courses", response_model=MajorResponse)
def update_major_courses(
    major_id: int,
    courses: List[str],
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: sets the courses array for this major."""
    major = get_major_by_id(db, major_id=major_id)
    if not major:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Major not found.")
    try:
        return set_major_courses(db, major, courses)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.delete("/{major_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_major(
    major_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
):
    """Setter: deletes a major (advisor/admin only)."""
    major = get_major_by_id(db, major_id=major_id)
    if not major:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Major not found.")
    delete_major(db, major)
    return None

