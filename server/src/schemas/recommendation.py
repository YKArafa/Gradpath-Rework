from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RecommendedCourseItem(BaseModel):
    code: str = Field(..., description="Course code, e.g. 'CSEN202'")
    title: str = Field(..., description="Course title")
    credit_hours: int = Field(..., description="Course credit hours")
    subject_type: Optional[str] = Field(None, description="Course subject type")
    prerequisites: List[str] = Field(default_factory=list, description="Course prerequisites")
    is_elective: bool = Field(False, description="Whether this course is an elective")
    bachelor: bool = Field(False, description="Whether this course is a bachelor course")
    summer_eligibility: bool = Field(True, description="Whether the course is eligible in summer semesters")
    normal_semester_eligibility: str = Field("both", description="Course eligibility in regular semesters (winter, spring, both, none)")
    unlocks_count: int = Field(0, description="Number of downstream remaining courses that depend on this course")
    preference_points: float = Field(0.0, description="Points awarded for student preferences (0.0, 0.75, or 1.5)")
    performance_points: float = Field(0.0, description="Points awarded based on performance in same subject type (0.0 to 3.5)")
    ai_points: float = Field(0.0, description="Points awarded by Gemini AI evaluation (0.0 to 5.0)")
    points: float = Field(0.0, description="Total points (sum of preference, performance, and AI points, max 10.0)")


class RecommendedSemester(BaseModel):
    semester: str = Field(..., description="Semester name, e.g. 'Winter 2027'")
    is_summer: bool = Field(..., description="Whether this is a summer semester")
    credit_hour_limit: int = Field(..., description="Applicable credit hour limit for this semester")
    total_credit_hours: int = Field(..., description="Sum of credit hours for recommended courses")
    courses: List[RecommendedCourseItem] = Field(default_factory=list, description="List of recommended courses")


class RecommendationResponse(BaseModel):
    student_id: int
    student_name: str
    recommendation_mode: str = Field("general", description="Recommendation mode used: 'personalized' or 'general'")
    degree_name: Optional[str] = None
    major_name: Optional[str] = None
    semester_of_enrollment: Optional[str] = None
    nominal_end_semester: str
    actual_end_semester: str
    finished_on_time: bool
    total_courses_required: int
    completed_courses_count: int
    remaining_courses_count: int
    required_electives: int = 4
    elective_count: Optional[int] = 4
    elective_credit_hours: Optional[int] = 12
    electives_completed: int = 0
    electives_completed_credit_hours: int = 0
    electives_satisfied: bool = False
    selected_electives: List[str] = Field(default_factory=list)
    semesters: List[RecommendedSemester]
    unscheduled_courses: List[str] = Field(default_factory=list)
    ai_context: Optional[Dict[str, Any]] = Field(
        None,
        description="Context snapshot passed to the recommendation/scoring engine"
    )


class RecommendationChatMessage(BaseModel):
    role: str = Field(..., pattern="^(user|model)$")
    content: str = Field(..., min_length=1, max_length=4000)


class RecommendationChatRequest(BaseModel):
    messages: List[RecommendationChatMessage] = Field(..., min_length=1, max_length=40)
    ai_context: Optional[Dict[str, Any]] = Field(
        None,
        description="Context snapshot provided to the scoring AI"
    )
    recommendation: Dict[str, Any] = Field(
        ...,
        description="Generated recommendation summary and semester-by-semester courses"
    )


class RecommendationChatResponse(BaseModel):
    reply: str

