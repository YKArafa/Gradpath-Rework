from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import User
from server.src.core.deps import get_current_advisor
from server.src.crud.degree import (
    create_degree,
    delete_degree,
    get_degree_by_id,
    get_degrees,
    set_degree_courses,
    set_degree_majors,
    update_degree,
)
from server.src.schemas.degree import DegreeCreate, DegreeResponse, DegreeUpdate

router = APIRouter(prefix="/degrees", tags=["Degrees"])


@router.get("", response_model=List[DegreeResponse])
def list_degrees(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    institute_id: Optional[int] = Query(None, description="Filter by institute ID"),
    db: Session = Depends(get_db)
) -> Any:
    """Getter: retrieves list of degrees."""
    return get_degrees(db, skip=skip, limit=limit, institute_id=institute_id)


@router.get("/{degree_id}", response_model=DegreeResponse)
def get_degree(degree_id: int, db: Session = Depends(get_db)) -> Any:
    """Getter: retrieves degree by ID."""
    degree = get_degree_by_id(db, degree_id=degree_id)
    if not degree:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Degree not found.")
    return degree


@router.post("", response_model=DegreeResponse, status_code=status.HTTP_201_CREATED)
def add_degree(
    degree_in: DegreeCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: creates a new degree (advisor/admin only)."""
    try:
        return create_degree(db, degree_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{degree_id}", response_model=DegreeResponse)
def edit_degree(
    degree_id: int,
    degree_in: DegreeUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: updates degree details (advisor/admin only)."""
    degree = get_degree_by_id(db, degree_id=degree_id)
    if not degree:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Degree not found.")
    try:
        return update_degree(db, degree, degree_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{degree_id}/courses", response_model=DegreeResponse)
def update_degree_courses(
    degree_id: int,
    courses: List[str],
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: sets the course codes array for this degree."""
    degree = get_degree_by_id(db, degree_id=degree_id)
    if not degree:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Degree not found.")
    try:
        return set_degree_courses(db, degree, courses)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{degree_id}/majors", response_model=DegreeResponse)
def update_degree_majors(
    degree_id: int,
    majors: List[int],
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: sets the major IDs array for this degree."""
    degree = get_degree_by_id(db, degree_id=degree_id)
    if not degree:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Degree not found.")
    return set_degree_majors(db, degree, majors)


@router.delete("/{degree_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_degree(
    degree_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
):
    """Setter: deletes a degree (advisor/admin only)."""
    degree = get_degree_by_id(db, degree_id=degree_id)
    if not degree:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Degree not found.")
    delete_degree(db, degree)
    return None

