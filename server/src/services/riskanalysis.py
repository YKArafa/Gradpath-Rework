"""Risk Analysis & Academic Progress Service.

Calculates the academic risk level and detailed academic progress for a student:
1. Degree Progress:
   - Total Required = Sum(Degree Courses Credits + Major Courses Credits)
                      + (Institute elective_count * Institute elective_credit_hours)
   - Completed Credits = Sum(Credits of courses completed/passed in transcript; failed ABS, FF, F do not count)
   - Degree Completion Percentage = (Completed Credits / Total Required) * 100
2. Academic Risk:
   - Remaining Credits = max(0, Total Required - Completed Credits)
   - Total Regular Capacity = (Winter Semesters Remaining + Spring Semesters Remaining) * Normal Semester Credit Hours
   - Risk Ratio = Remaining Credits / Total Regular Capacity
   - Risk Level = "low" (<= 0.70), "medium" (0.70 - 1.00), or "high" (> 1.00)
3. Section Breakdowns (Failed or undone courses do not affect completion bar progress):
   - Core Progress: Required degree courses (completed, failed [ABS, FF, F], prerequisites_undone, or undone)
   - Major Progress: Required major courses (completed, failed [ABS, FF, F], prerequisites_undone, or undone)
   - Elective Progress: Taken electives in transcript (completed or failed [ABS, FF, F])
"""

import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple
from sqlalchemy.orm import Session

from server.shared.db.models import Course, Degree, Institute, Major, Student, Transcript
from server.src.core.grading import grade_to_weight, normalize_grade
from server.src.crud.transcript import get_transcript_by_student_id, parse_semester_key

FAILED_GRADE_LETTERS = {"ABS", "FF", "F"}


def classify_grade(grade: Any) -> Tuple[str, str]:
    """
    Classifies a transcript grade into ('completed' | 'failed', display_grade).
    Failed grades are explicitly 'ABS', 'FF', and 'F' (weight 5.0).
    """
    raw = str(grade).strip().upper()
    if raw in FAILED_GRADE_LETTERS:
        return "failed", raw

    try:
        norm = normalize_grade(grade)
        if norm in FAILED_GRADE_LETTERS:
            return "failed", raw if raw in FAILED_GRADE_LETTERS else norm
        weight = grade_to_weight(norm)
        if weight > 4.0:
            return "failed", raw if raw in FAILED_GRADE_LETTERS else norm
        return "completed", norm
    except Exception:
        if raw in FAILED_GRADE_LETTERS:
            return "failed", raw
        return "completed", raw


def _calculate_nominal_end_semester(semester_of_enrollment: Optional[str], year_count: int = 4) -> str:
    """Computes nominal graduation semester from enrollment semester and degree duration."""
    if not semester_of_enrollment:
        start_year = datetime.now().year
        return f"Spring {start_year + year_count}"

    match = re.search(r"^(.*?)\s*(\d{4})$", semester_of_enrollment.strip(), re.IGNORECASE)
    if not match:
        start_year = datetime.now().year
        return f"Spring {start_year + year_count}"

    sem_name = match.group(1).strip().lower()
    year = int(match.group(2))
    if "spring" in sem_name:
        end_year = (year - 1) + year_count
    else:
        end_year = year + year_count
    return f"Spring {end_year}"


def determine_risk_level(
    remaining_credits: int,
    total_regular_capacity: int,
    risk_ratio: Optional[float] = None
) -> str:
    """
    Categorizes the risk level based on:
      risk_ratio = remaining_credits / (sum_of_winter_and_spring_remaining * normal_semester_credit_hours)

    - "low": risk_ratio <= 0.70 (or 0 remaining credits)
    - "medium": 0.70 < risk_ratio <= 1.00 (within normal semester capacity, requiring sustained full-time pace)
    - "high": risk_ratio > 1.00 (exceeds regular semester capacity)
              or remaining_credits > 0 with 0 regular semesters remaining.
    """
    if remaining_credits <= 0:
        return "low"

    if total_regular_capacity <= 0:
        return "high"

    if risk_ratio is None:
        risk_ratio = remaining_credits / total_regular_capacity

    if risk_ratio <= 0.70:
        return "low"
    elif risk_ratio <= 1.00:
        return "medium"
    else:
        return "high"


def calculate_remaining_regular_semesters(
    degree: Optional[Degree],
    transcript: Optional[Transcript]
) -> Tuple[int, int, int]:
    """
    Computes:
      - winter_semesters_remaining: int
      - spring_semesters_remaining: int
      - total_regular_semesters_remaining: int (winter + spring)

    A degree of `year_count` years contains `year_count` Winter semesters
    and `year_count` Spring semesters (e.g. 4-year degree -> 4 Winter + 4 Spring = 8 regular semesters).
    Subtracts distinct recorded Winter and Spring semesters from the student's transcript
    (excluding summer semesters).
    """
    year_count = degree.year_count if (degree and degree.year_count) else 4
    total_winter = year_count
    total_spring = year_count

    completed_winter = 0
    completed_spring = 0

    if transcript and transcript.records:
        for sem_name in transcript.records.keys():
            s_clean = str(sem_name).lower().strip()
            # Summer semesters do not count as Winter or Spring
            if "summer" in s_clean:
                continue
            if "winter" in s_clean:
                completed_winter += 1
            elif "spring" in s_clean:
                completed_spring += 1

    winter_remaining = max(0, total_winter - completed_winter)
    spring_remaining = max(0, total_spring - completed_spring)
    total_remaining = winter_remaining + spring_remaining

    return winter_remaining, spring_remaining, total_remaining


def _build_section_progress(
    course_codes: List[str],
    course_map: Dict[str, Course],
    course_history: Dict[str, Dict[str, Any]],
    completed_codes: Set[str]
) -> Dict[str, Any]:
    """
    Builds detailed progress for a curriculum section (Core or Major).
    Failed (ABS, FF, F) or undone courses do not count towards completion bar progress.
    """
    items: List[Dict[str, Any]] = []
    total_courses = len(course_codes)
    completed_courses = 0
    failed_courses = 0
    prereqs_undone_courses = 0
    undone_courses = 0

    total_credits = 0
    completed_credits = 0
    failed_credits = 0

    for code in course_codes:
        c_obj = course_map.get(code)
        title = c_obj.title if c_obj else code
        credits = c_obj.credit_hours if c_obj else 3
        subject_type = (
            c_obj.subject_type.value
            if (c_obj and hasattr(c_obj.subject_type, "value"))
            else (str(c_obj.subject_type) if (c_obj and c_obj.subject_type) else None)
        )
        prereqs = [p.upper().strip() for p in (c_obj.prerequisite_courses or [])] if c_obj else []
        missing_prereqs = [p for p in prereqs if p not in completed_codes]
        prereqs_met = len(missing_prereqs) == 0

        total_credits += credits
        hist = course_history.get(code)

        if hist and hist["status"] == "completed":
            status = "completed"
            grade = hist["grade"]
            semester = hist["semester"]
            completed_courses += 1
            completed_credits += credits
        elif hist and hist["status"] == "failed":
            status = "failed"
            grade = hist["grade"]
            semester = hist["semester"]
            failed_courses += 1
            failed_credits += credits
        elif not prereqs_met:
            status = "prerequisites_undone"
            grade = None
            semester = None
            prereqs_undone_courses += 1
        else:
            status = "undone"
            grade = None
            semester = None
            undone_courses += 1

        items.append({
            "code": code,
            "title": title,
            "credit_hours": credits,
            "subject_type": subject_type,
            "status": status,
            "grade": grade,
            "semester": semester,
            "prerequisites": prereqs,
            "missing_prerequisites": missing_prereqs,
            "prerequisites_met": prereqs_met,
        })

    completion_pct = (
        min(100.0, round((completed_credits / total_credits) * 100, 1))
        if total_credits > 0
        else 0.0
    )

    return {
        "total_courses": total_courses,
        "completed_courses": completed_courses,
        "failed_courses": failed_courses,
        "prerequisites_undone_courses": prereqs_undone_courses,
        "undone_courses": undone_courses,
        "total_credit_hours": total_credits,
        "completed_credit_hours": completed_credits,
        "failed_credit_hours": failed_credits,
        "completion_percentage": completion_pct,
        "courses": items,
    }


def calculate_student_risk(db: Session, student_id: int) -> Dict[str, Any]:
    """
    Calculates academic risk and full academic progress (Degree, Core, Major, Elective) for a student.
    """
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise ValueError(f"Student with ID {student_id} not found.")

    degree = student.degree
    major = student.major
    institution = student.institution
    if not institution and student.institution_id:
        institution = db.query(Institute).filter(Institute.id == student.institution_id).first()

    normal_semester_credit_hours = (
        getattr(institution, "semester_credit_hour_limit", None)
        or getattr(institution, "semester_limit", None)
        or 18
    )
    elective_count = institution.elective_count if (institution and institution.elective_count is not None) else 4
    elective_credit_hours = (
        institution.elective_credit_hours
        if (institution and getattr(institution, "elective_credit_hours", None) is not None)
        else 12
    )
    elective_total_credit_hours = elective_count * elective_credit_hours

    empty_section = {
        "total_courses": 0,
        "completed_courses": 0,
        "failed_courses": 0,
        "prerequisites_undone_courses": 0,
        "undone_courses": 0,
        "total_credit_hours": 0,
        "completed_credit_hours": 0,
        "failed_credit_hours": 0,
        "completion_percentage": 0.0,
        "courses": [],
    }
    empty_electives = {
        "required_count": elective_count,
        "elective_credit_hours": elective_credit_hours,
        "total_required_credit_hours": elective_total_credit_hours,
        "taken_count": 0,
        "completed_count": 0,
        "failed_count": 0,
        "completed_credit_hours": 0,
        "failed_credit_hours": 0,
        "completion_percentage": 0.0,
        "courses": [],
    }

    if not degree:
        return {
            "student_id": student.id,
            "student_name": student.name,
            "student_email": student.email,
            "gpa": student.gpa or 0.0,
            "semester_of_enrollment": student.semester_of_enrollment,
            "nominal_end_semester": None,
            "degree_id": None,
            "degree_name": None,
            "major_id": major.id if major else None,
            "major_name": major.name if major else None,
            "institution_id": institution.id if institution else None,
            "institution_name": institution.name if institution else None,
            "general_credit_hours": 0,
            "degree_major_credit_hours": 0,
            "elective_count": elective_count,
            "elective_credit_hours": elective_credit_hours,
            "elective_total_credit_hours": elective_total_credit_hours,
            "total_required_credit_hours": 0,
            "transcript_credit_hours": 0,
            "completed_credit_hours": 0,
            "remaining_credit_hours": 0,
            "difference": 0,
            "completion_percentage": 0.0,
            "normal_semester_credit_hours": normal_semester_credit_hours,
            "winter_semesters_remaining": 0,
            "spring_semesters_remaining": 0,
            "regular_semesters_remaining": 0,
            "total_regular_capacity_credit_hours": 0,
            "risk_ratio": 1.0,
            "risk": "high",
            "risk_level": "high",
            "general_progress": empty_section,
            "core_progress": empty_section,
            "major_progress": empty_section,
            "elective_progress": empty_electives,
            "message": "Student has not declared a degree program.",
        }

    year_count = degree.year_count if degree.year_count else 4
    nominal_end_semester = _calculate_nominal_end_semester(student.semester_of_enrollment, year_count=year_count)

    # 2. Gather curriculum courses (Institute General + Degree Core + Major)
    general_courses = list(
        dict.fromkeys(
            c.upper().strip()
            for c in (getattr(institution, "general_courses", None) or [])
            if c and c.strip()
        )
    )
    degree_courses = list(dict.fromkeys(c.upper().strip() for c in (degree.courses or []) if c and c.strip()))
    major_courses = list(dict.fromkeys(c.upper().strip() for c in (major.courses or []) if c and c.strip())) if major else []
    required_course_codes = list(dict.fromkeys(general_courses + degree_courses + major_courses))

    # 3. Parse Transcript chronologically
    transcript = get_transcript_by_student_id(db, student_id)
    course_history: Dict[str, Dict[str, Any]] = {}
    taken_codes: List[str] = []

    if transcript and transcript.records:
        sorted_sems = sorted(transcript.records.keys(), key=parse_semester_key)
        for sem_name in sorted_sems:
            sem_courses = transcript.records.get(sem_name)
            if not isinstance(sem_courses, dict):
                continue
            for c_code, grade in sem_courses.items():
                clean_code = c_code.upper().strip()
                if grade is None or not str(grade).strip():
                    continue
                taken_codes.append(clean_code)
                status, display_grade = classify_grade(grade)
                # Always take the newest attempt regardless of previous grade status
                course_history[clean_code] = {
                    "status": status,
                    "grade": display_grade,
                    "semester": sem_name,
                }

    unique_taken_codes = list(dict.fromkeys(taken_codes))
    completed_codes: Set[str] = {
        code for code, info in course_history.items() if info["status"] == "completed"
    }

    # 4. Fetch all relevant Course objects from catalog (degree, major, transcript, and prerequisites)
    all_codes_needed = set(required_course_codes) | set(unique_taken_codes)
    course_objs = db.query(Course).filter(Course.code.in_(list(all_codes_needed))).all() if all_codes_needed else []
    course_map: Dict[str, Course] = {c.code.upper().strip(): c for c in course_objs}

    general_credit_hours = sum(
        course_map[code].credit_hours if code in course_map else 3
        for code in general_courses
    )
    degree_major_credit_hours = sum(
        course_map[code].credit_hours if code in course_map else 3
        for code in required_course_codes
    )
    total_required_credit_hours = degree_major_credit_hours + elective_total_credit_hours

    transcript_credit_hours = sum(
        course_map[code].credit_hours if code in course_map else 3
        for code in unique_taken_codes
    )
    completed_credit_hours = sum(
        course_map[code].credit_hours if code in course_map else 3
        for code in completed_codes
    )

    # 5. Build General Progress, Core Progress & Major Progress
    general_progress = _build_section_progress(
        course_codes=general_courses,
        course_map=course_map,
        course_history=course_history,
        completed_codes=completed_codes,
    )
    core_progress = _build_section_progress(
        course_codes=degree_courses,
        course_map=course_map,
        course_history=course_history,
        completed_codes=completed_codes,
    )
    major_progress = _build_section_progress(
        course_codes=major_courses,
        course_map=course_map,
        course_history=course_history,
        completed_codes=completed_codes,
    )

    # 6. Build Elective Progress (courses taken in transcript that are NOT in general, degree core, or major)
    mandatory_set = set(required_course_codes)
    elective_taken_codes = [code for code in unique_taken_codes if code not in mandatory_set]

    elective_items: List[Dict[str, Any]] = []
    elective_completed_count = 0
    elective_failed_count = 0
    elective_completed_credits = 0
    elective_failed_credits = 0

    for code in elective_taken_codes:
        c_obj = course_map.get(code)
        title = c_obj.title if c_obj else code
        credits = c_obj.credit_hours if c_obj else 3
        subject_type = (
            c_obj.subject_type.value
            if (c_obj and hasattr(c_obj.subject_type, "value"))
            else (str(c_obj.subject_type) if (c_obj and c_obj.subject_type) else None)
        )
        prereqs = [p.upper().strip() for p in (c_obj.prerequisite_courses or [])] if c_obj else []
        missing_prereqs = [p for p in prereqs if p not in completed_codes]
        hist = course_history.get(code, {"status": "completed", "grade": "", "semester": None})

        if hist["status"] == "completed":
            elective_completed_count += 1
            elective_completed_credits += credits
        else:
            elective_failed_count += 1
            elective_failed_credits += credits

        elective_items.append({
            "code": code,
            "title": title,
            "credit_hours": credits,
            "subject_type": subject_type,
            "status": hist["status"],
            "grade": hist["grade"],
            "semester": hist["semester"],
            "prerequisites": prereqs,
            "missing_prerequisites": missing_prereqs,
            "prerequisites_met": len(missing_prereqs) == 0,
        })

    elective_completion_pct = (
        min(100.0, round((elective_completed_count / elective_count) * 100, 1))
        if elective_count > 0
        else 100.0
    )

    elective_progress = {
        "required_count": elective_count,
        "elective_credit_hours": elective_credit_hours,
        "total_required_credit_hours": elective_total_credit_hours,
        "taken_count": len(elective_items),
        "completed_count": elective_completed_count,
        "failed_count": elective_failed_count,
        "completed_credit_hours": elective_completed_credits,
        "failed_credit_hours": elective_failed_credits,
        "completion_percentage": elective_completion_pct,
        "courses": elective_items,
    }

    # 7. Overall Degree Progress & Remaining Credits
    # Failed (ABS, FF, F) or undone courses do not count towards completion progress
    difference = total_required_credit_hours - completed_credit_hours
    remaining_credit_hours = max(0, difference)

    completion_percentage = (
        min(100.0, round((completed_credit_hours / total_required_credit_hours) * 100, 1))
        if total_required_credit_hours > 0
        else 0.0
    )

    # 8. Compute Remaining Winter & Spring Semesters and Risk Ratio
    winter_semesters_remaining, spring_semesters_remaining, sum_remaining_regular_semesters = (
        calculate_remaining_regular_semesters(degree=degree, transcript=transcript)
    )
    total_regular_capacity = sum_remaining_regular_semesters * normal_semester_credit_hours

    if total_regular_capacity > 0:
        risk_ratio = remaining_credit_hours / total_regular_capacity
    else:
        risk_ratio = 0.0 if remaining_credit_hours == 0 else 999.0

    risk = determine_risk_level(
        remaining_credits=remaining_credit_hours,
        total_regular_capacity=total_regular_capacity,
        risk_ratio=risk_ratio,
    )

    return {
        "student_id": student.id,
        "student_name": student.name,
        "student_email": student.email,
        "gpa": student.gpa or 0.0,
        "semester_of_enrollment": student.semester_of_enrollment,
        "nominal_end_semester": nominal_end_semester,
        "degree_id": degree.id,
        "degree_name": degree.name,
        "major_id": major.id if major else None,
        "major_name": major.name if major else None,
        "institution_id": institution.id if institution else None,
        "institution_name": institution.name if institution else None,
        "general_credit_hours": general_credit_hours,
        "degree_major_credit_hours": degree_major_credit_hours,
        "elective_count": elective_count,
        "elective_credit_hours": elective_credit_hours,
        "elective_total_credit_hours": elective_total_credit_hours,
        "total_required_credit_hours": total_required_credit_hours,
        "transcript_credit_hours": transcript_credit_hours,
        "completed_credit_hours": completed_credit_hours,
        "remaining_credit_hours": remaining_credit_hours,
        "difference": difference,
        "completion_percentage": completion_percentage,
        "normal_semester_credit_hours": normal_semester_credit_hours,
        "winter_semesters_remaining": winter_semesters_remaining,
        "spring_semesters_remaining": spring_semesters_remaining,
        "regular_semesters_remaining": sum_remaining_regular_semesters,
        "total_regular_capacity_credit_hours": total_regular_capacity,
        "risk_ratio": round(risk_ratio, 4),
        "risk": risk,
        "risk_level": risk,
        "general_progress": general_progress,
        "core_progress": core_progress,
        "major_progress": major_progress,
        "elective_progress": elective_progress,
    }


# Convenience aliases
calculate_risk = calculate_student_risk
analyze_risk = calculate_student_risk


class RiskAnalysisService:
    """Service wrapper for student academic risk analysis."""

    @staticmethod
    def calculate_risk(db: Session, student_id: int) -> Dict[str, Any]:
        """Wrapper calling calculate_student_risk."""
        return calculate_student_risk(db=db, student_id=student_id)

    @staticmethod
    def analyze_risk(db: Session, student_id: int) -> Dict[str, Any]:
        """Wrapper calling calculate_student_risk."""
        return calculate_student_risk(db=db, student_id=student_id)
