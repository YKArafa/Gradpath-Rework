from typing import Any, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import Institute, User
from server.src.core.deps import get_current_admin
from server.src.crud.institute import (
    create_institute,
    delete_institute,
    get_institute_by_id,
    get_institutes,
    set_institute_general_courses,
    update_institute,
)
from server.src.schemas.institute import InstituteCreate, InstituteResponse, InstituteUpdate

router = APIRouter(prefix="/institutes", tags=["Institutes"])


@router.get("", response_model=List[InstituteResponse])
def list_institutes(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db)
) -> Any:
    """Getter: retrieves list of institutes with pagination."""
    return get_institutes(db, skip=skip, limit=limit)


@router.get("/{institute_id}", response_model=InstituteResponse)
def get_institute(institute_id: int, db: Session = Depends(get_db)) -> Any:
    """Getter: retrieves institute by ID."""
    inst = get_institute_by_id(db, institute_id=institute_id)
    if not inst:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Institute not found.")
    return inst


@router.post("", response_model=InstituteResponse, status_code=status.HTTP_201_CREATED)
def add_institute(
    institute_in: InstituteCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin)
) -> Any:
    """Setter: creates a new institute (admin only)."""
    try:
        return create_institute(db, institute_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{institute_id}", response_model=InstituteResponse)
def edit_institute(
    institute_id: int,
    institute_in: InstituteUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin)
) -> Any:
    """Setter: updates institute details (admin only)."""
    inst = get_institute_by_id(db, institute_id=institute_id)
    if not inst:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Institute not found.")
    try:
        return update_institute(db, inst, institute_in)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.put("/{institute_id}/general-courses", response_model=InstituteResponse)
def update_institute_general_courses(
    institute_id: int,
    general_courses: List[str],
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin)
) -> Any:
    """Setter: sets the general_courses array for this institute (admin only)."""
    inst = get_institute_by_id(db, institute_id=institute_id)
    if not inst:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Institute not found.")
    try:
        return set_institute_general_courses(db, inst, general_courses)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


@router.delete("/{institute_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_institute(
    institute_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin)
):
    """Setter: deletes an institute (admin only)."""
    inst = get_institute_by_id(db, institute_id=institute_id)
    if not inst:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Institute not found.")
    try:
        delete_institute(db, inst)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete institute because related records still reference it."
        )
    return None
