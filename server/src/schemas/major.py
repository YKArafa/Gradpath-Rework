from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class MajorBase(BaseModel):
    name: str = Field(..., max_length=255, description="Major name")
    degree_id: int = Field(..., description="Degree ID (foreign key)")
    courses: List[str] = Field(
        default_factory=list,
        description="Array of course codes associated with this major"
    )


class MajorCreate(MajorBase):
    pass


class MajorUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=255)
    degree_id: Optional[int] = None
    courses: Optional[List[str]] = None


class MajorResponse(MajorBase):
    model_config = ConfigDict(from_attributes=True)

    id: int

