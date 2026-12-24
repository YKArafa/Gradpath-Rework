from typing import List, Optional
from pydantic import BaseModel, Field


class CurrentCourseDetail(BaseModel):
    code: str
    title: str
    credit_hours: int
    subject_type: Optional[str] = None
    category: Optional[str] = None
    is_completed_in_transcript: bool = False


class CurrentCoursesUpdate(BaseModel):
    semester: Optional[str] = Field(None, example="Spring 2027")
    courses: List[str] = Field(default_factory=list, example=["CSIS201", "MATH204"])


class CurrentCoursesResponse(BaseModel):
    id: Optional[int] = None
    student_id: int
    semester: Optional[str] = None
    courses: List[str] = Field(default_factory=list)
    total_credit_hours: int = 0
    course_details: List[CurrentCourseDetail] = Field(default_factory=list)
    latest_transcript_semester: Optional[str] = None
    suggested_semester: Optional[str] = None
    available_curriculum_courses: List[CurrentCourseDetail] = Field(default_factory=list)
