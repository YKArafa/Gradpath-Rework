from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class DegreeBase(BaseModel):
    name: str = Field(..., max_length=255, description="Degree name")
    year_count: int = Field(default=4, gt=0, description="Total number of years the degree usually takes")
    courses: List[str] = Field(
        default_factory=list,
        description="Array of course codes included in this degree"
    )
    institute_id: int = Field(..., description="Institute ID (foreign key)")
    majors: List[int] = Field(
        default_factory=list,
        description="Array of major IDs belonging to this degree"
    )


class DegreeCreate(DegreeBase):
    has_internship: Optional[bool] = Field(
        None,
        description="When True, adds the degree institute's Internship course to degree courses; when False, removes it"
    )


class DegreeUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=255)
    year_count: Optional[int] = Field(None, gt=0)
    courses: Optional[List[str]] = None
    institute_id: Optional[int] = None
    majors: Optional[List[int]] = None
    has_internship: Optional[bool] = Field(
        None,
        description="When True, adds the degree institute's Internship course to degree courses; when False, removes it"
    )


class DegreeResponse(DegreeBase):
    model_config = ConfigDict(from_attributes=True)

    id: int

