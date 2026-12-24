"""Services package for GradPath business logic."""
from .recommendation import RecommendationService, recommend_courses
from .riskanalysis import (
    RiskAnalysisService,
    calculate_student_risk,
    calculate_risk,
    analyze_risk,
    determine_risk_level,
)
from .ai import (
    GeminiService,
    GeminiAPIError,
    send_request,
    send_request_async,
    generate_json,
    generate_json_async,
    score_courses_with_ai,
)

__all__ = [
    "RecommendationService",
    "recommend_courses",
    "RiskAnalysisService",
    "calculate_student_risk",
    "calculate_risk",
    "analyze_risk",
    "determine_risk_level",
    "GeminiService",
    "GeminiAPIError",
    "send_request",
    "send_request_async",
    "generate_json",
    "generate_json_async",
    "score_courses_with_ai",
]


