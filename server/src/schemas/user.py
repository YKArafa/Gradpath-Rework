from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from server.shared.db.models import UserRole


class UserBase(BaseModel):
    email: EmailStr = Field(..., description="User's unique email address")
    role: UserRole = Field(default=UserRole.STUDENT, description="admin, student or advisor")
    institution_id: Optional[int] = Field(None, description="Institute ID (foreign key)")


class UserCreate(UserBase):
    password: str = Field(..., min_length=6, description="Plaintext password to be hashed")
    name: Optional[str] = Field(None, description="User's display or full name")
    institution_name: Optional[str] = Field(None, description="Name of user's institution")
    degree_id: Optional[int] = Field(None, description="Enrolled degree ID (optional, never defaulted)")
    semester_of_enrollment: Optional[str] = Field(None, description="Semester of enrollment (e.g. 'Winter 2026', 'Spring 2026')")


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(None, min_length=6)
    role: Optional[UserRole] = None
    institution_id: Optional[int] = None


class UserResponse(UserBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    profile_complete: bool = True
    has_transcript: bool = True
    onboarding_complete: bool = True


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    role: Optional[str] = None
