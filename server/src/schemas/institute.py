from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field

from server.shared.enums import NormalSemesterEligibility, SubjectType


class InternshipCourseInput(BaseModel):
    code: str = Field(..., max_length=50, description='Internship course code, e.g. "INT400"')
    credit_hours: int = Field(default=3, gt=0, description="Credit hours (int)")
    description: Optional[str] = Field(None, description="Internship course description")
    subject_type: Optional[SubjectType] = Field(None, description="Subject category of the internship course")
    summer_eligibility: bool = Field(True, description="Whether eligible in summer semesters")
    normal_semester_eligibility: NormalSemesterEligibility = Field(
        default=NormalSemesterEligibility.BOTH,
        description="Eligibility in regular semesters (winter, spring, both)"
    )
    bachelor: bool = Field(False, description="Whether this is a bachelor course")


class InternshipCourseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    title: str
    credit_hours: int
    description: Optional[str] = None
    subject_type: Optional[SubjectType] = None
    summer_eligibility: bool = True
    normal_semester_eligibility: NormalSemesterEligibility = NormalSemesterEligibility.BOTH
    bachelor: bool = False


class InstituteBase(BaseModel):
    name: str = Field(..., max_length=255, description="Name of the institute")
    semester_credit_hour_limit: int = Field(
        ...,
        gt=0,
        description="Maximum credit hours allowed per regular semester (Winter/Spring)"
    )
    summer_credit_hour_limit: int = Field(
        default=6,
        gt=0,
        description="Maximum credit hours allowed per summer semester (Summer round 1 / Summer round 2)"
    )
    elective_count: int = Field(
        default=4,
        ge=0,
        description="Number of electives required for students at this institute"
    )
    elective_credit_hours: int = Field(
        default=12,
        ge=0,
        description="Total credit hours of electives required for students at this institute"
    )
    general_courses: List[str] = Field(
        default_factory=list,
        description="Array of general course codes belonging to this institute"
    )


class InstituteCreate(BaseModel):
    name: str = Field(..., max_length=255, description="Name of the institute")
    semester_credit_hour_limit: Optional[int] = Field(None, gt=0, description="Max credit hours per regular semester")
    summer_credit_hour_limit: Optional[int] = Field(6, gt=0, description="Max credit hours per summer semester")
    elective_count: Optional[int] = Field(4, ge=0, description="Number of electives required")
    elective_credit_hours: Optional[int] = Field(12, ge=0, description="Total elective credit hours required")
    general_courses: Optional[List[str]] = Field(
        default_factory=list,
        description="Array of general course codes belonging to this institute"
    )
    has_internship: bool = Field(False, description="Whether the institute has an internship course")
    internship_course: Optional[InternshipCourseInput] = Field(
        None,
        description="Internship course details when has_internship is True"
    )
    # Backward-compat alias
    semester_limit: Optional[int] = Field(None, gt=0, description="Alias for semester_credit_hour_limit")

    def get_limit(self) -> int:
        return self.semester_credit_hour_limit or self.semester_limit or 18


class InstituteUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=255)
    semester_credit_hour_limit: Optional[int] = Field(None, gt=0)
    summer_credit_hour_limit: Optional[int] = Field(None, gt=0)
    elective_count: Optional[int] = Field(None, ge=0)
    elective_credit_hours: Optional[int] = Field(None, ge=0)
    general_courses: Optional[List[str]] = None
    has_internship: Optional[bool] = Field(
        None,
        description="True to create/update internship course, False to delete it, None to leave unchanged"
    )
    internship_course: Optional[InternshipCourseInput] = Field(
        None,
        description="Internship course details when has_internship is True"
    )
    semester_limit: Optional[int] = Field(None, gt=0)

    def get_limit(self) -> Optional[int]:
        return self.semester_credit_hour_limit or self.semester_limit


class InstituteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    semester_credit_hour_limit: int
    summer_credit_hour_limit: int
    elective_count: int = 4
    elective_credit_hours: int = 12
    general_courses: List[str] = Field(default_factory=list)
    has_internship: bool = False
    internship_course: Optional[InternshipCourseResponse] = None
