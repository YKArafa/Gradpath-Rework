"""Shared enumerations used across models, schemas, and core logic."""
from enum import Enum, StrEnum


class SubjectType(StrEnum):
    MATHEMATICS_STATISTICS = 'Mathematics & Statistics'
    COMPUTER_SCIENCE_IT = 'Computer Science & IT'
    ENGINEERING_TECHNOLOGY = 'Engineering & Technology'
    BUSINESS_FINANCE = 'Business & Finance'
    NATURAL_SCIENCES = 'Natural Sciences'
    HUMANITIES_LITERATURE = 'Humanities & Literature'
    SOCIAL_SCIENCES = 'Social Sciences'
    LAW_LEGAL_STUDIES = 'Law & Legal Studies'
    MEDICINE_HEALTH_SCIENCES = 'Medicine & Health Sciences'
    ARTS_DESIGN = 'Arts & Design'
    COMMUNICATION_MEDIA = 'Communication & Media'
    ARCHITECTURE_DESIGN = 'Architecture & Design'
    INTERDISCIPLINARY_STUDIES = 'Interdisciplinary Studies'
    ENVIRONMENTAL_AGRICULTURAL = 'Environmental & Agricultural Sciences'


class GradeLetter(StrEnum):
    A_STAR = "A*"
    A = "A"
    A_MINUS = "A-"
    B_PLUS = "B+"
    B = "B"
    B_MINUS = "B-"
    C_PLUS = "C+"
    C = "C"
    C_MINUS = "C-"
    D_PLUS = "D+"
    D = "D"
    F = "F"
    ABS = "ABS"
    FF = "FF"


class GradeWeight(float, Enum):
    A_STAR = 0.7
    A = 1.0
    A_MINUS = 1.3
    B_PLUS = 1.7
    B = 2.0
    B_MINUS = 2.3
    C_PLUS = 2.7
    C = 3.0
    C_MINUS = 3.3
    D_PLUS = 3.7
    D = 4.0
    F = 5.0
    ABS = 5.0
    FF = 5.0


class NormalSemesterEligibility(StrEnum):
    WINTER = "winter"
    SPRING = "spring"
    BOTH = "both"
    NONE = "none"



