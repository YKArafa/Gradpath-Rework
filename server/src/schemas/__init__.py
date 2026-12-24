from .institute import InstituteBase, InstituteCreate, InstituteUpdate, InstituteResponse
from .user import (
    UserBase,
    UserCreate,
    UserUpdate,
    UserResponse,
    LoginRequest,
    Token,
    TokenPayload,
)
from .student import (
    StudentPreferences,
    StudentBase,
    StudentCreate,
    StudentUpdate,
    StudentResponse,
)
from .transcript import (
    SemesterCourses,
    TranscriptRecords,
    TranscriptBase,
    TranscriptCreate,
    TranscriptUpdate,
    TranscriptResponse,
    AddSemesterRequest,
    AddSemesterResponse,
)
from .course import CourseBase, CourseCreate, CourseUpdate, CourseResponse
from .degree import DegreeBase, DegreeCreate, DegreeUpdate, DegreeResponse
from .major import MajorBase, MajorCreate, MajorUpdate, MajorResponse
from .recommendation import (
    RecommendedCourseItem,
    RecommendedSemester,
    RecommendationResponse,
)

__all__ = [
    "InstituteBase",
    "InstituteCreate",
    "InstituteUpdate",
    "InstituteResponse",
    "UserBase",
    "UserCreate",
    "UserUpdate",
    "UserResponse",
    "LoginRequest",
    "Token",
    "TokenPayload",
    "StudentPreferences",
    "StudentBase",
    "StudentCreate",
    "StudentUpdate",
    "StudentResponse",
    "SemesterCourses",
    "TranscriptRecords",
    "TranscriptBase",
    "TranscriptCreate",
    "TranscriptUpdate",
    "TranscriptResponse",
    "AddSemesterRequest",
    "AddSemesterResponse",
    "CourseBase",
    "CourseCreate",
    "CourseUpdate",
    "CourseResponse",
    "DegreeBase",
    "DegreeCreate",
    "DegreeUpdate",
    "DegreeResponse",
    "MajorBase",
    "MajorCreate",
    "MajorUpdate",
    "MajorResponse",
    "RecommendedCourseItem",
    "RecommendedSemester",
    "RecommendationResponse",
]
