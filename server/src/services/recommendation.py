"""Course Recommendation Engine.

Recommends courses semester-by-semester from the next academic semester until
the student finishes all degree & major requirements (targeting nominal graduation semester,
and extending if necessary).

Scoring system (max 10.0 points):
- Up to 1.5 points for student subject preferences:
    * 1.5 points if preferred
    * 0.75 points if neutral
    * 0.0 points if disliked
- Up to 3.5 points based on student performance in other courses of the same subject type:
    * Linear mapping from German grade scale [0.7 (best) to 5.0 (worst)] to [3.5 to 0.0]
    * Uses student's overall GPA or 1.75 if no prior courses of that type exist.
- Up to 5.0 points awarded by Gemini AI evaluation based on complete student transcript,
  major, degree, institute, preferences, and course catalog context.

Courses are arranged by score (out of 10.0) and scheduled semester by semester while strictly
respecting:
1. Course prerequisites (must be completed in a prior semester)
2. Semester credit hour limits (regular vs summer limits)
"""

import copy
import logging
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple

from sqlalchemy.orm import Session

from server.shared.db.models import Course, CurrentCourses, Degree, Institute, Major, Student, Transcript
from server.shared.enums import SubjectType
from server.src.core.grading import grade_to_weight
from server.src.crud.transcript import get_transcript_by_student_id, parse_semester_key
from server.src.services.ai import score_courses_with_ai
from server.src.services.riskanalysis import calculate_student_risk

logger = logging.getLogger(__name__)


def calculate_end_semester(semester_of_enrollment: Optional[str], year_count: int = 4) -> str:
    """
    Computes the nominal graduation (end) semester based on enrollment semester and degree duration.
    Examples:
      - Winter 2024, year_count=4 -> Spring 2028
      - Spring 2025, year_count=4 -> Spring 2028
      - Winter 2026, year_count=5 -> Spring 2031
    """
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
        # Spring Y is part of academic year (Y-1)/Y
        end_year = (year - 1) + year_count
    else:
        # Winter Y starts academic year Y/(Y+1)
        end_year = year + year_count

    return f"Spring {end_year}"


def calculate_year2_cutoff_semester(semester_of_enrollment: Optional[str], include_summer: bool = False) -> str:
    """
    Computes the final semester of the second academic year.
    Examples:
      - Winter 2026, include_summer=False -> Spring 2028
      - Winter 2026, include_summer=True  -> Summer round 2 2028
      - Spring 2025, include_summer=False -> Spring 2026
      - Spring 2025, include_summer=True  -> Summer round 2 2026
    """
    if not semester_of_enrollment:
        start_year = datetime.now().year
        return f"Summer round 2 {start_year + 2}" if include_summer else f"Spring {start_year + 2}"

    match = re.search(r"^(.*?)\s*(\d{4})$", semester_of_enrollment.strip(), re.IGNORECASE)
    if not match:
        start_year = datetime.now().year
        return f"Summer round 2 {start_year + 2}" if include_summer else f"Spring {start_year + 2}"

    sem_name = match.group(1).strip().lower()
    year = int(match.group(2))

    if "spring" in sem_name:
        # Spring Y is part of academic year (Y-1)/Y; Year 2 ends in (Y-1) + 2 = Y + 1
        end_year = (year - 1) + 2
    else:
        # Winter Y starts academic year Y/(Y+1); Year 2 ends in Y + 2
        end_year = year + 2

    if include_summer:
        return f"Summer round 2 {end_year}"
    return f"Spring {end_year}"


def get_next_semester(sem: str, include_summer: bool = True) -> str:
    """
    Computes the next chronological semester.
    When include_summer is False (default for standard degree pathway):
      - Winter Y -> Spring Y+1
      - Spring Y / Summer Y -> Winter Y
    When include_summer is True:
      - Winter Y -> Spring Y+1
      - Spring Y -> Summer round 1 Y
      - Summer round 1 Y -> Summer round 2 Y
      - Summer round 2 Y -> Winter Y
    """
    match = re.search(r"^(.*?)\s*(\d{4})$", sem.strip(), re.IGNORECASE)
    if not match:
        return f"Winter {datetime.now().year}"

    sem_name = match.group(1).strip().lower()
    year = int(match.group(2))

    if include_summer:
        if "summer round 1" in sem_name:
            return f"Summer round 2 {year}"
        elif "summer round 2" in sem_name:
            return f"Winter {year}"
        elif "spring" in sem_name or "summer" in sem_name:
            return f"Summer round 1 {year}"
        elif "winter" in sem_name:
            return f"Spring {year + 1}"
    else:
        if "winter" in sem_name:
            return f"Spring {year + 1}"
        elif "spring" in sem_name or "summer" in sem_name:
            return f"Winter {year}"

    return f"Winter {year}"


def _matches_subject_type(pref_name: str, course_subject: str) -> bool:
    """Helper to check if a student's preference item matches a course's subject type."""
    p = pref_name.lower().strip()
    s = course_subject.lower().strip()
    return p == s or p in s or s in p


def calculate_course_score(
    course: Course,
    student: Student,
    student_grades_by_subject: Dict[str, List[Tuple[float, int]]],
    overall_gpa: float
) -> Dict[str, float]:
    """
    Calculates the 5-point ranking score for a course for a given student.
    - 1.5 points: preference (1.5 preferred, 0.75 neutral, 0.0 disliked)
    - 3.5 points: performance in courses of the same subject type (German scale 0.7 best -> 5.0 worst)
    """
    pref_dict = student.preferences or {}
    preferred_types = pref_dict.get("preferred_subject_types", [])
    disliked_types = pref_dict.get("disliked_subject_types", [])

    course_st = course.subject_type
    subject_str = (
        course_st.value if hasattr(course_st, "value") else str(course_st or "")
    ).strip()

    # 1. Preference Points (max 1.5)
    if subject_str and any(_matches_subject_type(p, subject_str) for p in preferred_types):
        pref_points = 1.5
    elif subject_str and any(_matches_subject_type(d, subject_str) for d in disliked_types):
        pref_points = 0.0
    else:
        pref_points = 0.75

    # 2. Performance Points (max 3.5)
    # German grading scale: 0.7 is best (100% -> 3.5 pts), 5.0 is worst (0% -> 0.0 pts)
    # Formula: 3.5 * (5.0 - G) / (5.0 - 0.7) = 3.5 * (5.0 - G) / 4.3
    norm_subject = subject_str.lower().strip()
    subject_grades = student_grades_by_subject.get(norm_subject, [])

    if subject_grades:
        total_weighted_grade = sum(weight * cr for weight, cr in subject_grades)
        total_cr = sum(cr for _, cr in subject_grades)
        avg_grade = total_weighted_grade / total_cr if total_cr > 0 else 2.5
        perf_points = 3.5 * ((5.0 - avg_grade) / 4.3)
    elif overall_gpa > 0:
        perf_points = 3.5 * ((5.0 - overall_gpa) / 4.3)
    else:
        # Neutral performance midpoint: 50% of 3.5
        perf_points = 1.75

    # Clamp performance points to [0.0, 3.5]
    perf_points = max(0.0, min(3.5, perf_points))

    total_points = round(pref_points + perf_points, 2)
    return {
        "preference_points": round(pref_points, 2),
        "performance_points": round(perf_points, 2),
        "total_points": total_points
    }


def _compute_prerequisite_metrics(items: List[Dict[str, Any]]) -> Dict[str, Tuple[int, int]]:
    """
    Builds a prerequisite dependency graph across remaining candidate courses and returns
    {upper_code: (chain_depth, unlocks_count)} where:
      - chain_depth: longest downstream prerequisite chain starting at this course
      - unlocks_count: total unique downstream courses that directly or transitively require it
    """
    dependents: Dict[str, Set[str]] = {}
    all_codes: Set[str] = set()
    for item in items:
        code = item["code"].upper().strip()
        all_codes.add(code)
        dependents.setdefault(code, set())

    for item in items:
        code = item["code"].upper().strip()
        for prereq in item.get("prerequisites") or []:
            p_clean = prereq.upper().strip()
            if p_clean in all_codes and p_clean != code:
                dependents.setdefault(p_clean, set()).add(code)

    def get_downstream(start: str) -> Set[str]:
        visited: Set[str] = set()
        stack = list(dependents.get(start, ()))
        while stack:
            nxt = stack.pop()
            if nxt not in visited and nxt != start:
                visited.add(nxt)
                stack.extend(dependents.get(nxt, ()))
        return visited

    depth_memo: Dict[str, int] = {}

    def get_depth(node: str, visiting: Set[str]) -> int:
        if node in depth_memo:
            return depth_memo[node]
        next_nodes = dependents.get(node, set())
        if not next_nodes:
            depth_memo[node] = 0
            return 0
        best = 0
        visiting.add(node)
        for dep in next_nodes:
            if dep not in visiting:
                best = max(best, 1 + get_depth(dep, visiting))
        visiting.remove(node)
        depth_memo[node] = best
        return best

    metrics: Dict[str, Tuple[int, int]] = {}
    for code in all_codes:
        downstream = get_downstream(code)
        depth = get_depth(code, set())
        metrics[code] = (depth, len(downstream))
    return metrics


def recommend_courses(
    db: Session,
    student_id: int,
    include_summer: bool = True,
    mode: str = "general",
) -> Dict[str, Any]:
    """
    Recommends an optimal semester-by-semester course plan for a student from their
    next academic semester until graduation.

    - mode="personalized": ranks courses by student preferences, subject performance, and Gemini AI evaluation.
    - mode="general": ignores preferences, grades, and AI scoring; ranks courses strictly by prerequisite chains.
    """
    clean_mode = (mode or "general").strip().lower()
    if clean_mode not in ("personalized", "general"):
        raise ValueError("Invalid recommendation mode. Must be 'personalized' or 'general'.")

    # 1. Fetch Student & Relationships
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise ValueError(f"Student with ID {student_id} not found.")

    # If student has not yet declared a degree, return an empty pathway prompting degree selection
    if not student.degree_id or not student.degree:
        return {
            "student_id": student.id,
            "student_name": student.name,
            "recommendation_mode": clean_mode,
            "degree_name": None,
            "major_name": None,
            "semester_of_enrollment": student.semester_of_enrollment,
            "nominal_end_semester": "N/A",
            "actual_end_semester": "N/A",
            "finished_on_time": True,
            "total_courses_required": 0,
            "completed_courses_count": 0,
            "remaining_courses_count": 0,
            "electives_completed": 0,
            "electives_completed_credit_hours": 0,
            "elective_credit_hours": 12,
            "electives_satisfied": False,
            "selected_electives": [],
            "semesters": [],
            "unscheduled_courses": []
        }

    institute: Optional[Institute] = student.institution
    if not institute:
        institute = db.query(Institute).filter(Institute.id == student.institution_id).first()
    if not institute:
        raise ValueError(f"Institute not found for student {student_id}.")

    regular_limit = institute.semester_credit_hour_limit
    summer_limit = institute.summer_credit_hour_limit

    # 2. Compute Target Graduation Semester
    year_count = (student.degree.year_count if student.degree and student.degree.year_count else 4)
    target_graduation = calculate_end_semester(student.semester_of_enrollment, year_count=year_count)

    # 3. Gather All Required Course Codes for Institute General + Degree + Major
    general_courses = [
        c.upper().strip()
        for c in (getattr(institute, "general_courses", None) or [])
        if c and c.strip()
    ]
    degree_courses = [c.upper().strip() for c in (student.degree.courses or []) if c and c.strip()]
    
    major_courses: List[str] = []
    if student.major:
        # Validate that the major belongs to the student's degree
        if student.major.degree_id != student.degree_id:
            raise ValueError(
                f"Student's major '{student.major.name}' (degree_id={student.major.degree_id}) "
                f"does not belong to student's degree '{student.degree.name}' (id={student.degree_id})."
            )
        major_courses = [c.upper().strip() for c in (student.major.courses or []) if c and c.strip()]

    all_required_codes: List[str] = list(dict.fromkeys(general_courses + degree_courses + major_courses))
    if not all_required_codes:
        raise ValueError(f"No courses found in curriculum for degree '{student.degree.name}'.")

    # Fetch Course objects from catalog (scoped to student's institute)
    courses = (
        db.query(Course)
        .filter(Course.code.in_(all_required_codes), Course.institute_id == student.institution_id)
        .all()
        if student.institution_id
        else db.query(Course).filter(Course.code.in_(all_required_codes)).all()
    )
    course_map: Dict[str, Course] = {c.code.upper().strip(): c for c in courses}

    # 4. Analyze Completed Courses & Historical Performance from Transcript
    tr = get_transcript_by_student_id(db, student_id)
    completed_codes: Set[str] = set()
    student_grades_by_subject: Dict[str, List[Tuple[float, int]]] = {}
    last_completed_sem: Optional[str] = None

    if tr and tr.records:
        sorted_recorded_sems = sorted(tr.records.keys(), key=parse_semester_key)
        if sorted_recorded_sems:
            last_completed_sem = sorted_recorded_sems[-1]

        # For courses repeated across semesters, only take the latest attempt
        latest_course_attempts: Dict[str, str] = {}
        for sem in sorted_recorded_sems:
            sem_courses = tr.records.get(sem)
            if not isinstance(sem_courses, dict):
                continue
            for c_code, grade in sem_courses.items():
                if not grade or not str(grade).strip():
                    continue
                clean_c = c_code.upper().strip()
                latest_course_attempts[clean_c] = str(grade).strip()

        for clean_c, grade in latest_course_attempts.items():
            try:
                w = grade_to_weight(grade)
                # Passing grade in German system is <= 4.0
                if w <= 4.0:
                    completed_codes.add(clean_c)

                # Track performance by subject
                c_obj = course_map.get(clean_c) or db.query(Course).filter(Course.code == clean_c).first()
                if c_obj and c_obj.subject_type:
                    st_val = (
                        c_obj.subject_type.value
                        if hasattr(c_obj.subject_type, "value")
                        else str(c_obj.subject_type)
                    ).lower().strip()
                    if st_val not in student_grades_by_subject:
                        student_grades_by_subject[st_val] = []
                    student_grades_by_subject[st_val].append((w, c_obj.credit_hours))
            except Exception:
                continue

    overall_gpa = student.gpa or 0.0

    # 4b. Factor in Current Courses:
    # Courses in current_courses are NOT recommended again and are treated as passed
    # so that any courses requiring them as prerequisites can be recommended next.
    curr_rec = db.query(CurrentCourses).filter(CurrentCourses.student_id == student_id).first()
    current_taking_codes: Set[str] = set()
    current_taking_sem: Optional[str] = None
    if curr_rec and curr_rec.courses:
        current_taking_codes = {
            str(c).upper().strip() for c in curr_rec.courses if c and str(c).strip()
        }
        if curr_rec.semester and str(curr_rec.semester).strip():
            current_taking_sem = str(curr_rec.semester).strip()
        completed_codes.update(current_taking_codes)

    # 5. Determine Electives and Choose Best Electives Based on Points
    all_degree_majors = db.query(Major).filter(Major.degree_id == student.degree_id).all()
    available_elective_codes: Set[str] = set()
    general_set = set(general_courses)
    core_degree_set = set(degree_courses)
    major_set = set(major_courses)

    # Electives are defined as courses belonging to other majors under the student's degree.
    # General courses are direct mandatory institute requirements and are NEVER treated as electives.
    if student.major_id is not None:
        for m in all_degree_majors:
            if m.id != student.major_id:
                for c in (m.courses or []):
                    clean_c = c.upper().strip()
                    if clean_c not in major_set and clean_c not in core_degree_set and clean_c not in general_set:
                        available_elective_codes.add(clean_c)

    completed_electives = [c for c in completed_codes if c in available_elective_codes]
    electives_completed_count = len(completed_electives)
    required_electives = institute.elective_count if (institute and institute.elective_count is not None) else 4
    required_elective_credits = institute.elective_credit_hours if (institute and getattr(institute, "elective_credit_hours", None) is not None) else 12
    electives_satisfied = electives_completed_count >= required_electives
    electives_needed = max(0, required_electives - electives_completed_count) if student.major_id is not None else 0

    # 6. Build Candidate Courses (Mandatory + Top Needed Electives)
    # Fetch Course objects for all required, available elective, and completed codes in one query
    all_codes_to_query = list(set(all_required_codes) | available_elective_codes | completed_codes)
    catalog_courses = (
        db.query(Course)
        .filter(Course.code.in_(all_codes_to_query), Course.institute_id == student.institution_id)
        .all()
        if all_codes_to_query and student.institution_id
        else (db.query(Course).filter(Course.code.in_(all_codes_to_query)).all() if all_codes_to_query else [])
    )
    for c in catalog_courses:
        course_map[c.code.upper().strip()] = c

    # Compute total courses left in student's general + degree + major + electives
    # (taking current_courses into account since current_taking_codes are in completed_codes,
    #  and excluding any course titled "Internship" from the count)
    def _is_internship_course(code: str) -> bool:
        c_obj = course_map.get(code)
        if not c_obj or not c_obj.title:
            return code.strip().lower() == "internship"
        return c_obj.title.strip().lower() == "internship"

    remaining_mandatory_codes = [c for c in all_required_codes if c not in completed_codes]

    # A. Mandatory courses (general + degree + major) not yet completed
    candidate_courses: List[Dict[str, Any]] = []

    for code in remaining_mandatory_codes:
        c_obj = course_map.get(code)
        if not c_obj:
            c_obj = Course(code=code, title=code, credit_hours=3, prerequisite_courses=[])

        is_bachelor = bool(getattr(c_obj, "bachelor", False))

        if clean_mode == "personalized":
            score_info = calculate_course_score(
                course=c_obj,
                student=student,
                student_grades_by_subject=student_grades_by_subject,
                overall_gpa=overall_gpa
            )
        else:
            score_info = {"preference_points": 0.0, "performance_points": 0.0, "total_points": 0.0}

        candidate_courses.append({
            "code": c_obj.code,
            "title": c_obj.title,
            "credit_hours": c_obj.credit_hours,
            "subject_type": (
                c_obj.subject_type.value
                if hasattr(c_obj.subject_type, "value")
                else str(c_obj.subject_type or "")
            ),
            "prerequisites": [p.upper().strip() for p in (c_obj.prerequisite_courses or [])],
            "is_elective": False,
            "bachelor": is_bachelor,
            "summer_eligibility": c_obj.summer_eligibility if getattr(c_obj, "summer_eligibility", None) is not None else True,
            "normal_semester_eligibility": str(getattr(c_obj, "normal_semester_eligibility", "both") or "both").lower().strip(),
            "unlocks_count": 0,
            "preference_points": score_info["preference_points"],
            "performance_points": score_info["performance_points"],
            "ai_points": 0.0,
            "points": score_info["total_points"],
        })

    # B. Build eligible electives pool (whose prerequisites are completed or part of mandatory curriculum;
    #    the term-by-term scheduler still enforces prerequisites in strictly earlier semesters before scheduling)
    achievable_prereq_codes = completed_codes | set(all_required_codes)
    remaining_elective_pool: List[Dict[str, Any]] = []
    if electives_needed > 0:
        for code in available_elective_codes:
            if code in completed_codes:
                continue
            c_obj = course_map.get(code)
            if not c_obj:
                c_obj = Course(code=code, title=code, credit_hours=3, prerequisite_courses=[])

            is_bachelor = bool(getattr(c_obj, "bachelor", False))

            prereqs = [p.upper().strip() for p in (c_obj.prerequisite_courses or [])]
            if not all(p in achievable_prereq_codes for p in prereqs):
                continue

            if clean_mode == "personalized":
                score_info = calculate_course_score(
                    course=c_obj,
                    student=student,
                    student_grades_by_subject=student_grades_by_subject,
                    overall_gpa=overall_gpa
                )
            else:
                score_info = {"preference_points": 0.0, "performance_points": 0.0, "total_points": 0.0}

            remaining_elective_pool.append({
                "code": c_obj.code,
                "title": c_obj.title,
                "credit_hours": c_obj.credit_hours,
                "subject_type": (
                    c_obj.subject_type.value
                    if hasattr(c_obj.subject_type, "value")
                    else str(c_obj.subject_type or "")
                ),
                "prerequisites": prereqs,
                "is_elective": True,
                "bachelor": is_bachelor,
                "summer_eligibility": c_obj.summer_eligibility if getattr(c_obj, "summer_eligibility", None) is not None else True,
                "normal_semester_eligibility": str(getattr(c_obj, "normal_semester_eligibility", "both") or "both").lower().strip(),
                "unlocks_count": 0,
                "preference_points": score_info["preference_points"],
                "performance_points": score_info["performance_points"],
                "ai_points": 0.0,
                "points": score_info["total_points"],
            })

    # Compute prerequisite chain metrics for ordering (used directly in general mode, and exposed as metadata in both modes)
    all_candidate_items = candidate_courses + remaining_elective_pool
    prereq_metrics = _compute_prerequisite_metrics(all_candidate_items)
    for item in all_candidate_items:
        chain_depth, unlocks_count = prereq_metrics.get(item["code"].upper().strip(), (0, 0))
        item["unlocks_count"] = unlocks_count
        item["_prereq_chain_depth"] = chain_depth

    # C. Build complete context snapshot (used for Gemini AI scoring in personalized mode
    #    and returned to power the recommendation explanation chatbot in both modes).
    risk_info = calculate_student_risk(db, student.id)
    student_risk_level = str(risk_info.get("risk_level") or "low").lower().strip()
    is_high_risk = student_risk_level == "high"

    all_items_for_ai = all_candidate_items
    ai_context: Dict[str, Any] = {
        "recommendation_mode": clean_mode,
        "include_summer": include_summer,
        "student": {
            "id": student.id,
            "institution_id": student.institution_id,
            "name": student.name,
            "email": student.email,
            "degree_id": student.degree_id,
            "major_id": student.major_id,
            "semester_of_enrollment": student.semester_of_enrollment,
            "gpa": student.gpa,
            "electives_flag": student.electives,
            "risk_level": student_risk_level,
            "is_high_risk": is_high_risk,
            "preferences": student.preferences or {},
        },
        "institute": {
            "id": institute.id,
            "name": institute.name,
            "semester_credit_hour_limit": institute.semester_credit_hour_limit,
            "summer_credit_hour_limit": institute.summer_credit_hour_limit,
            "elective_count": institute.elective_count,
            "elective_credit_hours": institute.elective_credit_hours if getattr(institute, "elective_credit_hours", None) is not None else 12,
            "general_courses": getattr(institute, "general_courses", None) or [],
        },
        "degree": {
            "id": student.degree.id,
            "name": student.degree.name,
            "year_count": student.degree.year_count,
            "courses": student.degree.courses or [],
            "institute_id": student.degree.institute_id,
            "majors": student.degree.majors or [],
        },
        "major": {
            "declared_major": {
                "id": student.major.id,
                "name": student.major.name,
                "degree_id": student.major.degree_id,
                "courses": student.major.courses or [],
            } if student.major else None,
            "all_degree_majors": [
                {
                    "id": m.id,
                    "name": m.name,
                    "degree_id": m.degree_id,
                    "courses": m.courses or [],
                }
                for m in all_degree_majors
            ],
        },
        "transcript": {
            "id": tr.id if tr else None,
            "student_id": student.id,
            "records": tr.records if (tr and tr.records) else {},
            "completed_courses": sorted(list(completed_codes)),
            "last_completed_semester": last_completed_sem,
            "grades_by_subject": {
                subj: [{"grade_weight": w, "credit_hours": cr} for w, cr in entries]
                for subj, entries in student_grades_by_subject.items()
            },
        },
        "current_courses": {
            "semester": current_taking_sem,
            "courses": sorted(list(current_taking_codes)),
        },
        "courses_catalog": {
            c_code: {
                "id": c_obj.id,
                "code": c_obj.code,
                "title": c_obj.title,
                "credit_hours": c_obj.credit_hours,
                "description": c_obj.description,
                "prerequisite_courses": c_obj.prerequisite_courses or [],
                "subject_type": (
                    c_obj.subject_type.value
                    if hasattr(c_obj.subject_type, "value")
                    else str(c_obj.subject_type or "")
                ),
                "summer_eligibility": (
                    c_obj.summer_eligibility
                    if getattr(c_obj, "summer_eligibility", None) is not None
                    else True
                ),
                "bachelor": bool(getattr(c_obj, "bachelor", False)),
                "normal_semester_eligibility": str(
                    getattr(c_obj, "normal_semester_eligibility", "both") or "both"
                ).lower().strip(),
            }
            for c_code, c_obj in course_map.items()
        },
        "candidate_courses_to_score": [
            {
                "code": item["code"],
                "title": item["title"],
                "credit_hours": item["credit_hours"],
                "description": course_map[item["code"]].description if item["code"] in course_map else None,
                "subject_type": item["subject_type"],
                "prerequisites": item["prerequisites"],
                "is_elective": item["is_elective"],
                "bachelor": item["bachelor"],
                "summer_eligibility": item["summer_eligibility"],
                "normal_semester_eligibility": item["normal_semester_eligibility"],
                "unlocks_count": item.get("unlocks_count", 0),
                "prereq_chain_depth": item.get("_prereq_chain_depth", 0),
                "base_preference_points": item["preference_points"],
                "base_performance_points": item["performance_points"],
                "base_points_out_of_5": item["points"],
            }
            for item in all_items_for_ai
        ],
    }

    if clean_mode == "personalized" and all_items_for_ai:
        codes_to_score = [item["code"] for item in all_items_for_ai]
        try:
            ai_scores = score_courses_with_ai(
                context_data=ai_context,
                candidate_codes=codes_to_score,
            )
        except Exception as exc:
            logger.warning("Gemini AI scoring failed, using neutral fallback (2.5/5.0): %s", exc)
            ai_scores = {code: 2.5 for code in codes_to_score}

        for item in all_items_for_ai:
            c_code = item["code"].upper().strip()
            ai_pts = round(max(0.0, min(5.0, float(ai_scores.get(c_code, 2.5)))), 2)
            item["ai_points"] = ai_pts
            item["points"] = round(item["points"] + ai_pts, 2)

    item_by_code = {item["code"].upper().strip(): item for item in all_items_for_ai}
    for ctx_item in ai_context["candidate_courses_to_score"]:
        matched = item_by_code.get(ctx_item["code"].upper().strip())
        if matched:
            ctx_item["ai_points"] = matched.get("ai_points", 0.0)
            ctx_item["total_points"] = matched.get("points", 0.0)

    # D. Select top electives needed and sort candidate courses by active mode
    selected_elective_items: List[Dict[str, Any]] = []
    if electives_needed > 0 and remaining_elective_pool:
        if clean_mode == "general":
            remaining_elective_pool.sort(
                key=lambda x: (-x.get("_prereq_chain_depth", 0), -x.get("unlocks_count", 0), x["code"])
            )
        else:
            remaining_elective_pool.sort(key=lambda x: (x["points"], x["credit_hours"]), reverse=True)
        selected_elective_items = remaining_elective_pool[:electives_needed]
        candidate_courses.extend(selected_elective_items)

    if clean_mode == "general":
        # General mode: prioritize courses that unlock longer prerequisite chains and more downstream courses
        candidate_courses.sort(
            key=lambda x: (-x.get("_prereq_chain_depth", 0), -x.get("unlocks_count", 0), x["is_elective"], x["code"])
        )
    else:
        # Personalized mode: sort all candidate courses by total points descending (tie-breaker: credit hours)
        candidate_courses.sort(key=lambda x: (x["points"], x["credit_hours"]), reverse=True)

    for item in candidate_courses:
        item.pop("_prereq_chain_depth", None)

    # 6. Determine Starting Semester for Recommendation
    reference_sem = last_completed_sem
    if current_taking_codes and current_taking_sem and parse_semester_key(current_taking_sem) != (0, 0):
        if not reference_sem or parse_semester_key(current_taking_sem) >= parse_semester_key(reference_sem):
            reference_sem = current_taking_sem

    if reference_sem:
        current_semester = get_next_semester(reference_sem, include_summer=include_summer)
    else:
        current_semester = student.semester_of_enrollment or f"Winter {datetime.now().year}"

    # 7. Semester-by-Semester Recommendation Simulation Loop
    recommended_semesters: List[Dict[str, Any]] = []
    sim_completed = set(completed_codes)
    electives_scheduled_so_far = 0
    pool = list(candidate_courses)
    max_semesters = 60  # Safety threshold to prevent infinite loop
    loop_count = 0

    while pool and loop_count < max_semesters:
        loop_count += 1

        is_summer = any(kw in current_semester.lower() for kw in ("summer round 1", "summer round 2"))
        is_winter = "winter" in current_semester.lower()
        is_spring = "spring" in current_semester.lower() and not is_summer
        sem_limit = summer_limit if is_summer else regular_limit

        remaining_counted_mandatory_sim = [
            c for c in all_required_codes
            if c not in sim_completed and not _is_internship_course(c)
        ]
        rem_electives_needed_sim = max(0, electives_needed - electives_scheduled_so_far)
        total_courses_left_at_sem = len(remaining_counted_mandatory_sim) + rem_electives_needed_sim
        can_schedule_bachelor_now = total_courses_left_at_sem <= 4

        # 1. Check if ANY course in pool has its prerequisites met and meets bachelor milestone
        prereqs_met = [
            c for c in pool
            if all(prereq in sim_completed for prereq in c["prerequisites"])
            and (not c.get("bachelor", False) or can_schedule_bachelor_now)
        ]

        if not prereqs_met:
            # Deadlock / unscheduled courses due to missing prerequisite outside curriculum
            break

        # 2. Filter courses eligible for this specific semester:
        # - Summer: only when include_summer is enabled, course is summer-eligible, AND
        #   either the student is high risk OR the course cannot be taken in regular semesters
        #   (normal_semester_eligibility == 'none' or credit_hours > regular_limit).
        # - Winter: normal_semester_eligibility must be 'winter' or 'both' ('none' is ineligible)
        # - Spring: normal_semester_eligibility must be 'spring' or 'both' ('none' is ineligible)
        def _can_schedule_in_summer(course: Dict[str, Any]) -> bool:
            if not include_summer or not bool(course.get("summer_eligibility", True)):
                return False
            norm_elig = str(course.get("normal_semester_eligibility", "both") or "both").lower().strip()
            cannot_take_in_regular = (
                norm_elig == "none"
                or course["credit_hours"] > regular_limit
            )
            return is_high_risk or cannot_take_in_regular

        def is_course_eligible_for_sem(course: Dict[str, Any]) -> bool:
            if is_summer:
                return _can_schedule_in_summer(course)
            norm_elig = str(course.get("normal_semester_eligibility", "both") or "both").lower().strip()
            if is_winter:
                return norm_elig in ("winter", "both")
            if is_spring:
                return norm_elig in ("spring", "both")
            return True

        eligible_for_semester = [c for c in prereqs_met if is_course_eligible_for_sem(c)]

        if not eligible_for_semester:
            can_ever_be_eligible = any(
                _can_schedule_in_summer(c)
                or (
                    str(c.get("normal_semester_eligibility", "both") or "both").lower().strip()
                    in ("winter", "spring", "both")
                    and c["credit_hours"] <= regular_limit
                )
                for c in prereqs_met
            )
            if not can_ever_be_eligible:
                break
            # Courses have prerequisites satisfied, but are waiting for another semester
            # (e.g. spring courses during a winter term, or non-summer courses during summer).
            current_semester = get_next_semester(current_semester, include_summer=include_summer)
            continue

        # Select courses for this semester using greedy approach respecting limit
        sem_selected: List[Dict[str, Any]] = []
        sem_credits = 0

        for c in eligible_for_semester:
            if sem_credits + c["credit_hours"] <= sem_limit:
                sem_selected.append(c)
                sem_credits += c["credit_hours"]

        if not sem_selected:
            if is_summer:
                # If no eligible courses fit into the summer limit, advance to next semester
                current_semester = get_next_semester(current_semester, include_summer=include_summer)
                continue
            else:
                # Regular semester deadlock: smallest eligible course exceeds regular limit
                break

        # Mark selected courses as completed for subsequent semesters
        for c in sem_selected:
            sim_completed.add(c["code"].upper().strip())
            if c.get("is_elective", False):
                electives_scheduled_so_far += 1
            pool.remove(c)

        recommended_semesters.append({
            "semester": current_semester,
            "is_summer": is_summer,
            "credit_hour_limit": sem_limit,
            "total_credit_hours": sem_credits,
            "courses": sem_selected
        })

        # Advance to the next semester
        current_semester = get_next_semester(current_semester, include_summer=include_summer)

    actual_end_sem = recommended_semesters[-1]["semester"] if recommended_semesters else current_semester
    finished_on_time = (
        parse_semester_key(actual_end_sem) <= parse_semester_key(target_graduation)
        if recommended_semesters else True
    )

    return {
        "student_id": student.id,
        "student_name": student.name,
        "recommendation_mode": clean_mode,
        "degree_name": student.degree.name if student.degree else None,
        "major_name": student.major.name if student.major else None,
        "semester_of_enrollment": student.semester_of_enrollment,
        "nominal_end_semester": target_graduation,
        "actual_end_semester": actual_end_sem,
        "finished_on_time": finished_on_time,
        "total_courses_required": len(all_required_codes) + len(selected_elective_items),
        "completed_courses_count": len(completed_codes),
        "remaining_courses_count": sum(len(s["courses"]) for s in recommended_semesters),
        "required_electives": required_electives,
        "elective_count": required_electives,
        "elective_credit_hours": required_elective_credits,
        "electives_completed": electives_completed_count,
        "electives_completed_credit_hours": sum(course_map[c].credit_hours for c in completed_electives if c in course_map),
        "electives_satisfied": electives_satisfied,
        "selected_electives": [c["code"] for c in selected_elective_items],
        "semesters": recommended_semesters,
        "unscheduled_courses": [c["code"] for c in pool],
        "ai_context": ai_context,
    }


def recommend_courses_general(
    db: Session,
    student_id: int,
    include_summer: bool = True,
) -> Dict[str, Any]:
    """Convenience wrapper calling recommend_courses in prerequisites-only general mode."""
    return recommend_courses(db=db, student_id=student_id, include_summer=include_summer, mode="general")


class RecommendationService:
    """Service wrapper for course recommendations."""

    @staticmethod
    def recommend_courses(
        db: Session,
        student_id: int,
        include_summer: bool = True,
        mode: str = "general",
    ) -> Dict[str, Any]:
        """Wrapper method calling recommend_courses."""
        return recommend_courses(db=db, student_id=student_id, include_summer=include_summer, mode=mode)

    @staticmethod
    def recommend_courses_general(
        db: Session,
        student_id: int,
        include_summer: bool = True,
    ) -> Dict[str, Any]:
        """Wrapper method calling recommend_courses in general prerequisites-only mode."""
        return recommend_courses(db=db, student_id=student_id, include_summer=include_summer, mode="general")

    @staticmethod
    def calculate_end_semester(semester_of_enrollment: Optional[str], year_count: int = 4) -> str:
        """Wrapper method calling calculate_end_semester."""
        return calculate_end_semester(semester_of_enrollment=semester_of_enrollment, year_count=year_count)

    @staticmethod
    def calculate_year2_cutoff_semester(semester_of_enrollment: Optional[str], include_summer: bool = False) -> str:
        """Wrapper method calling calculate_year2_cutoff_semester."""
        return calculate_year2_cutoff_semester(semester_of_enrollment=semester_of_enrollment, include_summer=include_summer)
