from typing import List, Optional
from pydantic import BaseModel, Field


class SimulationCourseItem(BaseModel):
    code: str
    title: str
    credit_hours: int
    subject_type: Optional[str] = None
    category: str = Field(..., description="'General', 'Core', 'Major', or 'Elective'")
    prerequisites: List[str] = Field(default_factory=list)
    bachelor: bool = False
    summer_eligibility: bool = True
    normal_semester_eligibility: str = "both"
    is_internship: bool = False


class SimulationSetupResponse(BaseModel):
    student_id: int
    student_name: str
    institution_id: Optional[int] = None
    institution_name: Optional[str] = None
    degree_id: Optional[int] = None
    degree_name: Optional[str] = None
    major_id: Optional[int] = None
    major_name: Optional[str] = None
    semester_of_enrollment: Optional[str] = None
    semester_credit_hour_limit: int = 18
    summer_credit_hour_limit: int = 6
    starting_semester: str
    starting_semester_with_summer: str
    min_graduation_year: int
    default_graduation_year: int
    completed_courses: List[str] = Field(default_factory=list)
    current_courses: List[str] = Field(default_factory=list)
    remaining_mandatory_courses: List[SimulationCourseItem] = Field(default_factory=list)
    electives_needed: int = 0
    available_elective_courses: List[SimulationCourseItem] = Field(default_factory=list)
    gpa: float = 0.0
    has_transcript_history: bool = False


class SimulatedSemesterInput(BaseModel):
    semester: str = Field(..., example="Winter 2027")
    courses: List[str] = Field(default_factory=list)


class SimulationRunRequest(BaseModel):
    target_graduation_year: int = Field(..., ge=2020, le=2100)
    include_summer: bool = True
    semesters: List[SimulatedSemesterInput] = Field(default_factory=list)


class SimulatedSemesterResult(BaseModel):
    semester: str
    is_summer: bool
    credit_hour_limit: int
    total_credit_hours: int
    workload_ratio: float
    workload_percentage: float
    workload_level: str
    semester_subject_score: float
    semester_risk_ratio: float
    semester_risk_level: str
    courses: List[SimulationCourseItem] = Field(default_factory=list)


class SimulationPastPerformance(BaseModel):
    has_transcript_history: bool
    gpa: float
    gpa_score: float
    pass_rate: float
    passed_attempts: int
    total_attempts: int
    subject_fit_score: float
    past_avg_workload_ratio: float
    capability_score: float
    sustainable_workload_ratio: float
    sustainable_workload_percentage: float


class SimulationRunResponse(BaseModel):
    student_id: int
    student_name: str
    target_graduation_semester: str
    total_simulated_semesters: int
    total_scheduled_courses: int
    total_scheduled_credits: int
    average_workload_ratio: float
    average_workload_percentage: float
    average_workload_level: str
    peak_workload_ratio: float
    peak_workload_percentage: float
    effective_workload_ratio: float
    risk_ratio: float
    risk_level: str
    risk_summary: str
    past_performance: SimulationPastPerformance
    semesters: List[SimulatedSemesterResult]
