from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import User, UserRole, Institute, Student, Degree, Major
from server.src.core.deps import get_current_user
from server.src.core.onboarding import get_student_onboarding_status
from server.src.core.security import create_access_token
from server.src.crud.user import authenticate_user, create_user, get_user_by_email
from server.src.schemas.user import LoginRequest, Token, UserCreate, UserResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _serialize_user(db: Session, user: User) -> UserResponse:
    if user.role == UserRole.STUDENT:
        status_info = get_student_onboarding_status(db, user.id)
        return UserResponse(
            id=user.id,
            email=user.email,
            role=user.role,
            institution_id=user.institution_id,
            profile_complete=status_info["profile_complete"],
            has_transcript=status_info["has_transcript"],
            onboarding_complete=status_info["onboarding_complete"],
        )
    return UserResponse.model_validate(user)


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user_in: UserCreate, db: Session = Depends(get_db)) -> Any:
    """Setter: registers a new user account with hashed password and role."""
    existing_user = get_user_by_email(db, user_in.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists."
        )

    # Resolve institution if institution_name is provided
    if user_in.institution_name and not user_in.institution_id:
        inst = db.query(Institute).filter(Institute.name.ilike(user_in.institution_name.strip())).first()
        if not inst:
            inst = Institute(
                name=user_in.institution_name.strip(),
                semester_credit_hour_limit=18,
                summer_credit_hour_limit=6
            )
            db.add(inst)
            db.commit()
            db.refresh(inst)
        user_in.institution_id = inst.id

    db_user = create_user(db, user_in)

    # If registered role is student, initialize associated Student profile (without defaulting degree or major)
    if db_user.role == UserRole.STUDENT:
        existing_student = db.query(Student).filter(Student.id == db_user.id).first()
        if not existing_student:
            student_name = user_in.name.strip() if user_in.name else user_in.email.split("@")[0].replace(".", " ").title()
            chosen_degree_id = user_in.degree_id if user_in.degree_id else None
            student_profile = Student(
                id=db_user.id,
                name=student_name,
                email=db_user.email,
                institution_id=db_user.institution_id,
                degree_id=chosen_degree_id,  # Never defaulted; student can choose now or later
                major_id=None,               # Never defaulted; student can choose later
                semester_of_enrollment=user_in.semester_of_enrollment.strip() if user_in.semester_of_enrollment else "Winter 2026",
                gpa=0.0,
                electives=False
            )
            db.add(student_profile)
            db.commit()

    return _serialize_user(db, db_user)


@router.post("/login", response_model=Token)
def login_json(login_data: LoginRequest, db: Session = Depends(get_db)) -> Any:
    """Getter / Verifier: authenticates a user using JSON credentials and returns a JWT access token."""
    user = authenticate_user(db, email=login_data.email, password=login_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"}
        )
    access_token = create_access_token(subject=user.id, role=user.role.value if hasattr(user.role, "value") else str(user.role))
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": _serialize_user(db, user)
    }


@router.post("/token", response_model=Token, include_in_schema=False)
def login_form(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)) -> Any:
    """Swagger UI compatibility: OAuth2 password form authentication."""
    user = authenticate_user(db, email=form_data.username, password=form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password.",
            headers={"WWW-Authenticate": "Bearer"}
        )
    access_token = create_access_token(subject=user.id, role=user.role.value if hasattr(user.role, "value") else str(user.role))
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": _serialize_user(db, user)
    }


@router.get("/me", response_model=UserResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Any:
    """Getter: retrieves the currently authenticated user's profile."""
    return _serialize_user(db, current_user)

