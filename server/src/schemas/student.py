from typing import List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class StudentPreferences(BaseModel):
    preferred_subject_types: List[str] = Field(default_factory=list)
    disliked_subject_types: List[str] = Field(default_factory=list)


class StudentBase(BaseModel):
    institution_id: int
    name: str = Field(..., max_length=255)
    email: EmailStr
    degree_id: Optional[int] = None
    major_id: Optional[int] = None
    semester_of_enrollment: Optional[str] = Field(
        None,
        description="Semester of enrollment, e.g. 'Spring 2028', 'Winter 2027'"
    )
    gpa: Optional[float] = Field(0.0, description="Student cumulative GPA")
    electives: Optional[bool] = Field(False, description="True if student has completed at least 4 electives")
    preferences: StudentPreferences = Field(default_factory=StudentPreferences)


class StudentCreate(StudentBase):
    id: Optional[int] = Field(
        None,
        description="User ID if linking to an existing user; if omitted, a new user can be created automatically"
    )


class StudentUpdate(BaseModel):
    institution_id: Optional[int] = None
    name: Optional[str] = Field(None, max_length=255)
    email: Optional[EmailStr] = None
    degree_id: Optional[int] = None
    major_id: Optional[int] = None
    semester_of_enrollment: Optional[str] = Field(
        None,
        description="Semester of enrollment, e.g. 'Spring 2028', 'Winter 2027'"
    )
    gpa: Optional[float] = None
    electives: Optional[bool] = None
    preferences: Optional[StudentPreferences] = None


class StudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    institution_id: int
    name: str
    email: str
    degree_id: Optional[int]
    major_id: Optional[int]
    semester_of_enrollment: Optional[str] = None
    gpa: Optional[float] = 0.0
    electives: bool = False
    preferences: StudentPreferences

