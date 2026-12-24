from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field

from server.shared.enums import NormalSemesterEligibility, SubjectType


class CourseBase(BaseModel):
    institute_id: int = Field(..., description="Foreign key to institutes.id")
    code: str = Field(..., max_length=50, description='Course code, e.g. "AS101"')
    title: str = Field(..., max_length=255, description="Course title")
    credit_hours: int = Field(..., gt=0, description="Credit hours (int)")
    description: Optional[str] = Field(None, description="Course description")
    prerequisite_courses: List[str] = Field(
        default_factory=list,
        description="Array of course codes representing prerequisites"
    )
    subject_type: Optional[SubjectType] = Field(None, description="Subject category of the course")
    summer_eligibility: bool = Field(True, description="Whether the course is eligible to be taken in summer semesters")
    bachelor: bool = Field(
        False,
        description="Whether this is a bachelor course (only recommended when <= 4 courses remain in general + degree + major + electives)"
    )
    normal_semester_eligibility: NormalSemesterEligibility = Field(
        default=NormalSemesterEligibility.BOTH,
        description="Eligibility in regular semesters (winter, spring, both, none)"
    )


class CourseCreate(CourseBase):
    pass


class CourseUpdate(BaseModel):
    institute_id: Optional[int] = Field(None, description="Foreign key to institutes.id")
    code: Optional[str] = Field(None, max_length=50)
    title: Optional[str] = Field(None, max_length=255)
    credit_hours: Optional[int] = Field(None, gt=0)
    description: Optional[str] = None
    prerequisite_courses: Optional[List[str]] = None
    subject_type: Optional[SubjectType] = None
    summer_eligibility: Optional[bool] = None
    bachelor: Optional[bool] = None
    normal_semester_eligibility: Optional[NormalSemesterEligibility] = None


class CourseResponse(CourseBase):
    model_config = ConfigDict(from_attributes=True)

    id: int


