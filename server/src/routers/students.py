from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import User, UserRole
from server.src.core.deps import get_current_advisor, get_current_user
from server.src.core.onboarding import ensure_student_onboarding_complete
from server.src.core.preferences import SubjectType
from server.src.crud.student import (
    create_student,
    delete_student,
    get_student_by_email,
    get_student_by_id,
    get_students,
    update_student,
)
from server.src.schemas.student import StudentCreate, StudentResponse, StudentUpdate
from server.src.schemas.recommendation import (
    RecommendationChatRequest,
    RecommendationChatResponse,
    RecommendationResponse,
)
from server.src.schemas.riskanalysis import RiskAnalysisResponse
from server.src.schemas.simulation import (
    SimulationRunRequest,
    SimulationRunResponse,
    SimulationSetupResponse,
)
from server.src.services.ai import GeminiAPIError, chat_about_recommendation
from server.src.services.recommendation import recommend_courses
from server.src.services.riskanalysis import calculate_student_risk
from server.src.services.simulation import get_simulation_setup, run_simulation

router = APIRouter(prefix="/students", tags=["Students"])


@router.get("/preferences/enums", response_model=List[str])
def list_preference_enums() -> Any:
    """Getter: returns the full list of SubjectType preference enum values from server."""
    return [subj.value for subj in SubjectType]


@router.get("", response_model=List[StudentResponse])
def list_students(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    institution_id: Optional[int] = None,
    degree_id: Optional[int] = None,
    major_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_advisor)
) -> Any:
    """
    Getter: retrieves list of students (advisors/admins only).
    If the advisor or admin has an institution_id, shows students of the same institute;
    if current_user.institution_id is None, shows all students (or filters by explicit institution_id).
    """
    effective_institution_id = (
        current_user.institution_id
        if current_user.institution_id is not None
        else institution_id
    )
    return get_students(
        db,
        skip=skip,
        limit=limit,
        institution_id=effective_institution_id,
        degree_id=degree_id,
        major_id=major_id
    )


@router.get("/{student_id}", response_model=StudentResponse)
def get_student(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Getter: retrieves student profile by student ID."""
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    return student


@router.post("", response_model=StudentResponse, status_code=status.HTTP_201_CREATED)
def add_student(
    student_in: StudentCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
) -> Any:
    """Setter: creates a student profile (advisors/admins only)."""
    if get_student_by_email(db, student_in.email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A student with this email address already exists."
        )
    try:
        return create_student(db, student_in)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.put("/{student_id}", response_model=StudentResponse)
def edit_student(
    student_id: int,
    student_in: StudentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Setter: updates student profile and preferences."""
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if current_user.role == UserRole.STUDENT:
        fields_set = student_in.model_fields_set if hasattr(student_in, "model_fields_set") else set(student_in.dict(exclude_unset=True).keys())
        if "degree_id" in fields_set and not student_in.degree_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Students must select a degree program in their profile.",
            )

    if student_in.email and student_in.email.lower() != student.email:
        if get_student_by_email(db, student_in.email):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email is already taken.")

    try:
        return update_student(db, student, student_in)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.delete("/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_student(
    student_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_advisor)
):
    """Setter: deletes student record (advisors/admins only)."""
    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    delete_student(db, student)
    return None


@router.get("/{student_id}/recommendations", response_model=RecommendationResponse)
def get_student_recommendations(
    student_id: int,
    include_summer: bool = Query(True, description="Whether to include summer semesters in the recommendation plan"),
    mode: str = Query(
        "general",
        pattern="^(personalized|general)$",
        description="Recommendation mode: 'personalized' (preferences + performance + AI) or 'general' (prerequisites-only)"
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """
    Getter: Generates an optimal semester-by-semester course pathway from the next
    semester until graduation.
    - mode="personalized": honors prerequisites, semester limits, preferences, performance, and Gemini AI scoring.
    - mode="general": honors prerequisites and semester limits only (no preferences, grades, or AI scoring).
    """
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    ensure_student_onboarding_complete(db, current_user, student_id)

    try:
        return recommend_courses(db=db, student_id=student_id, include_summer=include_summer, mode=mode)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{student_id}/recommendations/chat", response_model=RecommendationChatResponse)
def chat_student_recommendations(
    student_id: int,
    payload: RecommendationChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """
    Multi-turn AI advisor chat grounded in the exact AI scoring context (`ai_context`)
    and generated semester-by-semester `recommendation` pathway.
    """
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    ensure_student_onboarding_complete(db, current_user, student_id)

    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    try:
        reply = chat_about_recommendation(
            messages=[m.model_dump() for m in payload.messages],
            ai_context=payload.ai_context,
            recommendation=payload.recommendation,
        )
        return {"reply": reply}
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except GeminiAPIError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"AI advisor is temporarily unavailable: {str(e)}"
        )


@router.get("/{student_id}/risk", response_model=RiskAnalysisResponse)
@router.get("/{student_id}/progress", response_model=RiskAnalysisResponse)
def get_student_risk(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """
    Getter: Calculates the student's academic risk level ("low", "medium", "high")
    and full academic progress (degree, core, major, and elective progress).
    """
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    ensure_student_onboarding_complete(db, current_user, student_id)

    try:
        return calculate_student_risk(db=db, student_id=student_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.get("/{student_id}/simulation/setup", response_model=SimulationSetupResponse)
def get_student_simulation_setup(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Getter: returns remaining courses, limits, and timeline bounds for Graduation Simulation."""
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    ensure_student_onboarding_complete(db, current_user, student_id)

    try:
        return get_simulation_setup(db=db, student_id=student_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{student_id}/simulation/run", response_model=SimulationRunResponse)
def run_student_simulation(
    student_id: int,
    payload: SimulationRunRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """
    Validates a full custom semester plan up to Spring of target_graduation_year
    and computes workload and risk based on student's past performance.
    """
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    ensure_student_onboarding_complete(db, current_user, student_id)

    try:
        return run_simulation(db=db, student_id=student_id, request=payload)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

