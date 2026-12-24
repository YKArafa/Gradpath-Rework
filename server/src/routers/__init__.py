from .auth import router as auth_router
from .users import router as users_router
from .institutes import router as institutes_router
from .students import router as students_router
from .transcripts import router as transcripts_router
from .current_courses import router as current_courses_router
from .courses import router as courses_router
from .degrees import router as degrees_router
from .majors import router as majors_router

__all__ = [
    "auth_router",
    "users_router",
    "institutes_router",
    "students_router",
    "transcripts_router",
    "current_courses_router",
    "courses_router",
    "degrees_router",
    "majors_router",
]

