from typing import Any, Dict, Optional, Union
from pydantic import BaseModel, ConfigDict, Field, field_validator

from server.src.core.grading import normalize_grade


# Type alias for semester courses: { "CSEN104": "A", "PHYS101": "A*" }
SemesterCourses = Dict[str, str]

# Type alias for transcript records: { "Winter 2026": { "CSEN104": "A" }, "Spring 2027": { "MATH103": "A" } }
TranscriptRecords = Dict[str, SemesterCourses]


def normalize_records_dict(records: Optional[Dict[str, Any]]) -> Dict[str, Dict[str, str]]:
    """Helper to ensure course grades within transcript records are valid letter grades."""
    if not records:
        return {}
    normalized: Dict[str, Dict[str, str]] = {}
    for sem, courses in records.items():
        normalized[sem] = {}
        if isinstance(courses, dict):
            for code, grade in courses.items():
                clean_code = code.upper().strip()
                normalized[sem][clean_code] = normalize_grade(grade)
    return normalized


class TranscriptBase(BaseModel):
    records: TranscriptRecords = Field(
        default_factory=dict,
        description="Semesters mapping to course codes and letter grade values from grading.py",
        example={
            "Winter 2026": {
                "CSEN104": "A",
                "CSEN103": "A-",
                "PHYS101": "A*"
            },
            "Spring 2027": {
                "MATH103": "A",
                "DE101": "A-",
                "AS101": "B+"
            }
        }
    )

    @field_validator("records", mode="before")
    @classmethod
    def validate_records(cls, v: Any) -> Any:
        if isinstance(v, dict):
            return normalize_records_dict(v)
        return v


class TranscriptCreate(TranscriptBase):
    student_id: int = Field(..., description="Student ID (foreign key referencing students.id)")


class TranscriptUpdate(BaseModel):
    records: Optional[TranscriptRecords] = None

    @field_validator("records", mode="before")
    @classmethod
    def validate_records(cls, v: Any) -> Any:
        if isinstance(v, dict):
            return normalize_records_dict(v)
        return v


class TranscriptResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    student_id: int
    records: TranscriptRecords

    @field_validator("records", mode="before")
    @classmethod
    def validate_records(cls, v: Any) -> Any:
        if isinstance(v, dict):
            return normalize_records_dict(v)
        return v


class AddSemesterRequest(BaseModel):
    courses: list[str] = Field(
        ...,
        description="Array of course codes to add to the new semester",
        example=["CSEN104", "MATH103"]
    )
    initial_grades: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Optional mapping of course code to letter grade value from grading.py (e.g. {'CSEN104': 'A', 'MATH103': 'A-'})",
        example={"CSEN104": "A", "MATH103": "A-"}
    )

    @field_validator("initial_grades", mode="before")
    @classmethod
    def validate_initial_grades(cls, v: Any) -> Any:
        if isinstance(v, dict):
            return {k.upper().strip(): normalize_grade(val) for k, val in v.items()}
        return v


class AddSemesterResponse(BaseModel):
    semester: str = Field(..., description="Name of the newly added semester", example="Summer round 1 2027")
    total_credit_hours: int = Field(..., description="Total credit hours of the added courses")
    semester_limit: int = Field(..., description="Student institute's maximum credit hours allowed per semester")
    transcript: TranscriptResponse



