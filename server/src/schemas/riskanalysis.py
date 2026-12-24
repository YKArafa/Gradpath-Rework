from typing import List, Optional
from pydantic import BaseModel, Field


class CourseProgressItem(BaseModel):
    code: str
    title: str
    credit_hours: int
    subject_type: Optional[str] = None
    status: str = Field(
        ...,
        description="Course status: 'completed', 'failed' (ABS, FF, F), 'prerequisites_undone', or 'undone'"
    )
    grade: Optional[str] = None
    semester: Optional[str] = None
    prerequisites: List[str] = Field(default_factory=list)
    missing_prerequisites: List[str] = Field(default_factory=list)
    prerequisites_met: bool = True


class SectionProgress(BaseModel):
    total_courses: int = 0
    completed_courses: int = 0
    failed_courses: int = 0
    prerequisites_undone_courses: int = 0
    undone_courses: int = 0
    total_credit_hours: int = 0
    completed_credit_hours: int = 0
    failed_credit_hours: int = 0
    completion_percentage: float = 0.0
    courses: List[CourseProgressItem] = Field(default_factory=list)


class ElectiveProgress(BaseModel):
    required_count: int = 0
    elective_credit_hours: int = 12
    total_required_credit_hours: int = 0
    taken_count: int = 0
    completed_count: int = 0
    failed_count: int = 0
    completed_credit_hours: int = 0
    failed_credit_hours: int = 0
    completion_percentage: float = 0.0
    courses: List[CourseProgressItem] = Field(default_factory=list)


class RiskAnalysisResponse(BaseModel):
    student_id: int
    student_name: str
    student_email: Optional[str] = None
    gpa: Optional[float] = 0.0
    semester_of_enrollment: Optional[str] = None
    nominal_end_semester: Optional[str] = None
    degree_id: Optional[int] = None
    degree_name: Optional[str] = None
    major_id: Optional[int] = None
    major_name: Optional[str] = None
    institution_id: Optional[int] = None
    institution_name: Optional[str] = None
    general_credit_hours: Optional[int] = Field(0, description="Credit hours from institute general courses")
    degree_major_credit_hours: int = Field(..., description="Credit hours from general, degree, and major requirements")
    elective_count: int = Field(..., description="Elective count required by institute")
    elective_credit_hours: int = Field(..., description="Elective credit hours setting on institute")
    elective_total_credit_hours: int = Field(..., description="elective_count * elective_credit_hours")
    total_required_credit_hours: int = Field(..., description="Total required credits (degree + major + electives)")
    transcript_credit_hours: int = Field(..., description="Total credit hours taken in student transcript")
    completed_credit_hours: int = Field(..., description="Total credit hours passed (excluding ABS, FF, F)")
    remaining_credit_hours: int = Field(..., description="Remaining credit hours to complete")
    difference: int = Field(..., description="total_required_credit_hours - completed_credit_hours")
    completion_percentage: float = Field(..., description="Percentage of required credit hours completed")
    normal_semester_credit_hours: Optional[int] = Field(None, description="Institute normal semester credit hours")
    winter_semesters_remaining: Optional[int] = Field(None, description="Count of remaining Winter semesters")
    spring_semesters_remaining: Optional[int] = Field(None, description="Count of remaining Spring semesters")
    regular_semesters_remaining: Optional[int] = Field(None, description="Sum of winter and spring semesters remaining")
    total_regular_capacity_credit_hours: Optional[int] = Field(None, description="Sum of winter/spring remaining * normal semester credit hours")
    risk_ratio: Optional[float] = Field(None, description="remaining_credits / total_regular_capacity_credit_hours")
    risk: str = Field(..., description="General risk evaluation: 'low', 'medium', or 'high'")
    risk_level: str = Field(..., description="Alias for risk: 'low', 'medium', or 'high'")
    general_progress: Optional[SectionProgress] = None
    core_progress: Optional[SectionProgress] = None
    major_progress: Optional[SectionProgress] = None
    elective_progress: Optional[ElectiveProgress] = None
    message: Optional[str] = None
