from typing import List, Optional
from sqlalchemy.orm import Session

from server.shared.db.models import User, UserRole
from server.src.core.security import hash_password, verify_password
from server.src.schemas.user import UserCreate, UserUpdate


def get_user_by_id(db: Session, user_id: int) -> Optional[User]:
    """Getter: retrieves a single user by ID."""
    return db.query(User).filter(User.id == user_id).first()


def get_user_by_email(db: Session, email: str) -> Optional[User]:
    """Getter: retrieves a single user by email."""
    return db.query(User).filter(User.email == email.lower().strip()).first()


def get_users(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    role: Optional[UserRole] = None,
    institution_id: Optional[int] = None
) -> List[User]:
    """Getter: retrieves a list of users with optional filtering."""
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    if institution_id:
        query = query.filter(User.institution_id == institution_id)
    return query.offset(skip).limit(limit).all()


def create_user(db: Session, user_in: UserCreate) -> User:
    """Setter: creates a new user with hashed password."""
    db_user = User(
        email=user_in.email.lower().strip(),
        password_hash=hash_password(user_in.password),
        role=user_in.role,
        institution_id=user_in.institution_id
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


def authenticate_user(db: Session, email: str, password: str) -> Optional[User]:
    """Authenticates user by email and plain password."""
    user = get_user_by_email(db, email)
    if not user:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


def update_user(db: Session, db_user: User, user_in: UserUpdate) -> User:
    """Setter: updates an existing user."""
    if user_in.email is not None:
        db_user.email = user_in.email.lower().strip()
    if user_in.password is not None:
        db_user.password_hash = hash_password(user_in.password)
    if user_in.role is not None:
        db_user.role = user_in.role
    if user_in.institution_id is not None:
        db_user.institution_id = user_in.institution_id

    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


def delete_user(db: Session, db_user: User) -> bool:
    """Setter: deletes a user."""
    db.delete(db_user)
    db.commit()
    return True

