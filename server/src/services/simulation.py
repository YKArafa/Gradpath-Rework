"""Graduation Pathway Simulation Service.

Validates a student's custom semester-by-semester drag-and-drop plan up to their
target graduation Spring semester, enforces prerequisites, bachelor eligibility
(<= 4 counted courses remaining excluding Internship), and institute credit limits
(regular vs summer), and evaluates per-semester/average workload and risk based on
the student's past performance.
"""

from datetime import datetime
import re
from typing import Any, Dict, List, Optional, Set, Tuple

from sqlalchemy.orm import Session

from server.shared.db.models import Course, CurrentCourses, Degree, Institute, Major, Student
from server.src.core.grading import grade_to_weight
from server.src.crud.transcript import get_transcript_by_student_id, parse_semester_key
from server.src.schemas.simulation import SimulationRunRequest
from server.src.services.recommendation import calculate_end_semester, get_next_semester


def classify_workload(ratio: float) -> str:
    """Classifies semester workload ratio (credits / credit_limit) into low, medium, or high."""
    if ratio <= 0.55:
        return "low"
    if ratio <= 0.80:
        return "medium"
    return "high"


def classify_risk_from_ratio(risk_ratio: float, overloaded: bool = False) -> str:
    """Classifies simulation risk level based on effective workload vs sustainable capacity."""
    if overloaded:
        return "high"
    if risk_ratio <= 0.85:
        return "low"
    if risk_ratio <= 1.05:
        return "medium"
    return "high"


def _is_summer_semester(sem: str) -> bool:
    s = str(sem or "").lower()
    return "summer round 1" in s or "summer round 2" in s or ("summer" in s and "spring" not in s)


def _is_internship_course(code: str, course_map: Dict[str, Course]) -> bool:
    c_obj = course_map.get(code)
    if not c_obj or not c_obj.title:
        return code.strip().lower() == "internship"
    return c_obj.title.strip().lower() == "internship"


def _parse_sem_parts(sem: str) -> Tuple[str, int]:
    m = re.search(r"^(.*?)\s*(\d{4})$", str(sem or "").strip(), re.IGNORECASE)
    if not m:
        return ("winter", datetime.now().year)
    return (m.group(1).strip().lower(), int(m.group(2)))


def _compute_min_graduation_year(starting_semester: str) -> int:
    sem_name, year = _parse_sem_parts(starting_semester)
    if "spring" in sem_name and "summer" not in sem_name:
        return year
    return year + 1


def _generate_semester_timeline(start_sem: str, target_grad_year: int, include_summer: bool) -> List[str]:
    """Generates chronological semesters from `start_sem` through `Spring {target_grad_year}`."""
    target_sem = f"Spring {target_grad_year}"
    start_key = parse_semester_key(start_sem)
    target_key = parse_semester_key(target_sem)
    if start_key > target_key:
        raise ValueError(
            f"Target graduation semester '{target_sem}' cannot be earlier than starting semester '{start_sem}'."
        )

    timeline: List[str] = []
    cur = start_sem
    for _ in range(40):
        timeline.append(cur)
        if parse_semester_key(cur) >= target_key:
            break
        cur = get_next_semester(cur, include_summer=include_summer)
    return timeline


def _to_sim_course_item(
    code: str,
    category: str,
    course_map: Dict[str, Course],
) -> Dict[str, Any]:
    c_obj = course_map.get(code)
    if not c_obj:
        return {
            "code": code,
            "title": code,
            "credit_hours": 3,
            "subject_type": None,
            "category": category,
            "prerequisites": [],
            "bachelor": False,
            "summer_eligibility": True,
            "normal_semester_eligibility": "both",
            "is_internship": code.strip().lower() == "internship",
        }
    st_val = (
        c_obj.subject_type.value
        if hasattr(c_obj.subject_type, "value")
        else (str(c_obj.subject_type) if c_obj.subject_type else None)
    )
    norm_elig = str(getattr(c_obj, "normal_semester_eligibility", "both") or "both")
    if hasattr(getattr(c_obj, "normal_semester_eligibility", None), "value"):
        norm_elig = c_obj.normal_semester_eligibility.value
    norm_elig = str(norm_elig).lower().strip()
    if norm_elig not in ("winter", "spring", "both", "none"):
        norm_elig = "both"

    return {
        "code": c_obj.code.upper().strip(),
        "title": c_obj.title,
        "credit_hours": int(c_obj.credit_hours),
        "subject_type": st_val,
        "category": category,
        "prerequisites": [p.upper().strip() for p in (c_obj.prerequisite_courses or []) if p and p.strip()],
        "bachelor": bool(getattr(c_obj, "bachelor", False)),
        "summer_eligibility": (
            bool(c_obj.summer_eligibility)
            if getattr(c_obj, "summer_eligibility", None) is not None
            else True
        ),
        "normal_semester_eligibility": norm_elig,
        "is_internship": (c_obj.title or "").strip().lower() == "internship",
    }


def _load_student_simulation_context(db: Session, student_id: int) -> Dict[str, Any]:
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise ValueError(f"Student with ID {student_id} not found.")

    institute: Optional[Institute] = student.institution
    if not institute and student.institution_id:
        institute = db.query(Institute).filter(Institute.id == student.institution_id).first()

    regular_limit = institute.semester_credit_hour_limit if institute else 18
    summer_limit = institute.summer_credit_hour_limit if institute else 6
    required_electives = (
        institute.elective_count
        if (institute and institute.elective_count is not None)
        else 4
    )

    if not student.degree_id or not student.degree:
        cur_year = datetime.now().year
        default_start = student.semester_of_enrollment or f"Winter {cur_year}"
        return {
            "student": student,
            "institute": institute,
            "has_degree": False,
            "regular_limit": regular_limit,
            "summer_limit": summer_limit,
            "required_electives": required_electives,
            "starting_semester": default_start,
            "starting_semester_with_summer": default_start,
            "min_graduation_year": cur_year + 1,
            "default_graduation_year": cur_year + 4,
            "completed_codes": set(),
            "current_taking_codes": [],
            "remaining_mandatory_codes": [],
            "remaining_elective_codes": [],
            "electives_needed": 0,
            "electives_completed_count": 0,
            "category_map": {},
            "course_map": {},
            "has_transcript_history": False,
            "total_attempts": 0,
            "passed_attempts": 0,
            "pass_rate": 1.0,
            "computed_gpa": float(student.gpa or 0.0),
            "student_grades_by_subject": {},
            "past_avg_workload_ratio": 0.0,
        }

    if student.major and student.major.degree_id != student.degree_id:
        raise ValueError(
            f"Student's major '{student.major.name}' does not belong to degree '{student.degree.name}'."
        )

    general_courses = [
        c.upper().strip()
        for c in (getattr(institute, "general_courses", None) or [])
        if c and c.strip()
    ]
    degree_courses = [c.upper().strip() for c in (student.degree.courses or []) if c and c.strip()]
    major_courses = (
        [c.upper().strip() for c in (student.major.courses or []) if c and c.strip()]
        if student.major
        else []
    )

    category_map: Dict[str, str] = {}
    for c in general_courses:
        category_map.setdefault(c, "General")
    for c in degree_courses:
        category_map.setdefault(c, "Core")
    for c in major_courses:
        category_map.setdefault(c, "Major")

    all_required_codes = list(dict.fromkeys(general_courses + degree_courses + major_courses))

    # Electives come from other majors under the same degree
    all_degree_majors = db.query(Major).filter(Major.degree_id == student.degree_id).all()
    available_elective_codes_ordered: List[str] = []
    available_elective_set: Set[str] = set()
    mandatory_set = set(all_required_codes)
    if student.major_id is not None:
        for m in all_degree_majors:
            if m.id != student.major_id:
                for c in (m.courses or []):
                    clean_c = c.upper().strip()
                    if clean_c and clean_c not in mandatory_set and clean_c not in available_elective_set:
                        available_elective_set.add(clean_c)
                        available_elective_codes_ordered.append(clean_c)
                        category_map.setdefault(clean_c, "Elective")

    # Fetch transcript records
    tr = get_transcript_by_student_id(db, student_id)
    raw_transcript_codes: Set[str] = set()
    last_completed_sem: Optional[str] = None
    latest_course_attempts: Dict[str, str] = {}
    total_attempts = 0
    passed_attempts = 0

    if tr and tr.records:
        sorted_sems = sorted(tr.records.keys(), key=parse_semester_key)
        if sorted_sems:
            last_completed_sem = sorted_sems[-1]
        for sem in sorted_sems:
            sem_courses = tr.records.get(sem)
            if not isinstance(sem_courses, dict):
                continue
            for c_code, grade in sem_courses.items():
                if grade is None or not str(grade).strip():
                    continue
                clean_c = c_code.upper().strip()
                raw_transcript_codes.add(clean_c)
                latest_course_attempts[clean_c] = str(grade).strip()

    # Fetch CurrentCourses
    curr_rec = db.query(CurrentCourses).filter(CurrentCourses.student_id == student_id).first()
    current_taking_codes: List[str] = []
    current_taking_sem: Optional[str] = None
    if curr_rec and curr_rec.courses:
        current_taking_codes = list(dict.fromkeys(
            str(c).upper().strip() for c in curr_rec.courses if c and str(c).strip()
        ))
        if curr_rec.semester and str(curr_rec.semester).strip():
            current_taking_sem = str(curr_rec.semester).strip()

    all_codes_to_fetch = list(set(all_required_codes) | available_elective_set | raw_transcript_codes | set(current_taking_codes))
    catalog_courses = (
        db.query(Course)
        .filter(Course.code.in_(all_codes_to_fetch), Course.institute_id == student.institution_id)
        .all()
        if all_codes_to_fetch and student.institution_id
        else (db.query(Course).filter(Course.code.in_(all_codes_to_fetch)).all() if all_codes_to_fetch else [])
    )
    course_map: Dict[str, Course] = {c.code.upper().strip(): c for c in catalog_courses}

    # Evaluate transcript history (passes, fails, subject performance, past semester workloads)
    completed_codes: Set[str] = set()
    student_grades_by_subject: Dict[str, List[Tuple[float, int]]] = {}
    weighted_grade_points = 0.0
    weighted_grade_credits = 0

    if tr and tr.records:
        for sem in sorted(tr.records.keys(), key=parse_semester_key):
            sem_courses = tr.records.get(sem)
            if not isinstance(sem_courses, dict):
                continue
            for c_code, grade in sem_courses.items():
                if grade is None or not str(grade).strip():
                    continue
                try:
                    w = grade_to_weight(grade)
                except Exception:
                    continue
                total_attempts += 1
                if w <= 4.0:
                    passed_attempts += 1

        for clean_c, grade in latest_course_attempts.items():
            try:
                w = grade_to_weight(grade)
            except Exception:
                continue
            if w <= 4.0:
                completed_codes.add(clean_c)

            c_obj = course_map.get(clean_c)
            cr = c_obj.credit_hours if c_obj else 3
            if cr > 0:
                weighted_grade_points += w * cr
                weighted_grade_credits += cr
            if c_obj and c_obj.subject_type:
                st_val = (
                    c_obj.subject_type.value
                    if hasattr(c_obj.subject_type, "value")
                    else str(c_obj.subject_type)
                ).lower().strip()
                student_grades_by_subject.setdefault(st_val, []).append((w, cr))

    # Past semester average workload ratio
    past_workload_ratios: List[float] = []
    if tr and tr.records:
        for sem, sem_courses in tr.records.items():
            if not isinstance(sem_courses, dict) or not sem_courses:
                continue
            sem_credits = 0
            for c_code, grade in sem_courses.items():
                if grade is None or not str(grade).strip():
                    continue
                clean_c = c_code.upper().strip()
                c_obj = course_map.get(clean_c)
                sem_credits += c_obj.credit_hours if c_obj else 3
            if sem_credits <= 0:
                continue
            sem_limit = summer_limit if _is_summer_semester(sem) else regular_limit
            if sem_limit > 0:
                past_workload_ratios.append(min(1.25, sem_credits / sem_limit))

    past_avg_workload_ratio = (
        sum(past_workload_ratios) / len(past_workload_ratios)
        if past_workload_ratios
        else 0.0
    )

    has_transcript_history = total_attempts > 0
    pass_rate = (passed_attempts / total_attempts) if total_attempts > 0 else 1.0
    computed_gpa = (
        round(weighted_grade_points / weighted_grade_credits, 2)
        if weighted_grade_credits > 0
        else float(student.gpa or 0.0)
    )
    if student.gpa is not None and float(student.gpa) > 0:
        computed_gpa = float(student.gpa)

    # Current courses are treated as passed
    completed_codes.update(current_taking_codes)

    completed_electives = [c for c in available_elective_codes_ordered if c in completed_codes]
    electives_completed_count = len(completed_electives)
    electives_needed = (
        max(0, required_electives - electives_completed_count)
        if student.major_id is not None
        else 0
    )

    remaining_mandatory_codes = [c for c in all_required_codes if c not in completed_codes]
    remaining_elective_codes = (
        [c for c in available_elective_codes_ordered if c not in completed_codes]
        if electives_needed > 0
        else []
    )

    # Starting semester for simulation
    reference_sem = last_completed_sem
    if current_taking_codes and current_taking_sem and parse_semester_key(current_taking_sem) != (0, 0):
        if not reference_sem or parse_semester_key(current_taking_sem) >= parse_semester_key(reference_sem):
            reference_sem = current_taking_sem

    if reference_sem:
        starting_semester = get_next_semester(reference_sem, include_summer=False)
        starting_semester_with_summer = get_next_semester(reference_sem, include_summer=True)
    else:
        starting_semester = student.semester_of_enrollment or f"Winter {datetime.now().year}"
        starting_semester_with_summer = starting_semester

    min_grad_year = _compute_min_graduation_year(starting_semester)
    year_count = student.degree.year_count if student.degree and student.degree.year_count else 4
    nominal_end = calculate_end_semester(student.semester_of_enrollment, year_count=year_count)
    _, nominal_year = _parse_sem_parts(nominal_end)
    default_grad_year = max(min_grad_year, nominal_year)

    return {
        "student": student,
        "institute": institute,
        "has_degree": True,
        "regular_limit": regular_limit,
        "summer_limit": summer_limit,
        "required_electives": required_electives,
        "starting_semester": starting_semester,
        "starting_semester_with_summer": starting_semester_with_summer,
        "min_graduation_year": min_grad_year,
        "default_graduation_year": default_grad_year,
        "completed_codes": completed_codes,
        "current_taking_codes": current_taking_codes,
        "remaining_mandatory_codes": remaining_mandatory_codes,
        "remaining_elective_codes": remaining_elective_codes,
        "electives_needed": electives_needed,
        "electives_completed_count": electives_completed_count,
        "category_map": category_map,
        "course_map": course_map,
        "has_transcript_history": has_transcript_history,
        "total_attempts": total_attempts,
        "passed_attempts": passed_attempts,
        "pass_rate": pass_rate,
        "computed_gpa": computed_gpa,
        "student_grades_by_subject": student_grades_by_subject,
        "past_avg_workload_ratio": past_avg_workload_ratio,
    }


def get_simulation_setup(db: Session, student_id: int) -> Dict[str, Any]:
    """Returns initial setup data (remaining courses, limits, and timeline bounds) for Simulation."""
    ctx = _load_student_simulation_context(db, student_id)
    student: Student = ctx["student"]
    inst: Optional[Institute] = ctx["institute"]
    course_map: Dict[str, Course] = ctx["course_map"]
    category_map: Dict[str, str] = ctx["category_map"]

    remaining_mandatory_items = [
        _to_sim_course_item(c, category_map.get(c, "Core"), course_map)
        for c in ctx["remaining_mandatory_codes"]
    ]
    available_elective_items = [
        _to_sim_course_item(c, "Elective", course_map)
        for c in ctx["remaining_elective_codes"]
    ]

    return {
        "student_id": student.id,
        "student_name": student.name,
        "institution_id": inst.id if inst else student.institution_id,
        "institution_name": inst.name if inst else None,
        "degree_id": student.degree_id,
        "degree_name": student.degree.name if student.degree else None,
        "major_id": student.major_id,
        "major_name": student.major.name if student.major else None,
        "semester_of_enrollment": student.semester_of_enrollment,
        "semester_credit_hour_limit": ctx["regular_limit"],
        "summer_credit_hour_limit": ctx["summer_limit"],
        "starting_semester": ctx["starting_semester"],
        "starting_semester_with_summer": ctx["starting_semester_with_summer"],
        "min_graduation_year": ctx["min_graduation_year"],
        "default_graduation_year": ctx["default_graduation_year"],
        "completed_courses": sorted(list(ctx["completed_codes"])),
        "current_courses": ctx["current_taking_codes"],
        "remaining_mandatory_courses": remaining_mandatory_items,
        "electives_needed": ctx["electives_needed"],
        "available_elective_courses": available_elective_items,
        "gpa": round(ctx["computed_gpa"], 2),
        "has_transcript_history": ctx["has_transcript_history"],
    }


def _subject_score_for_course(
    c_obj: Optional[Course],
    student_grades_by_subject: Dict[str, List[Tuple[float, int]]],
    fallback_gpa_score: float,
) -> float:
    if not c_obj or not c_obj.subject_type:
        return fallback_gpa_score
    st_val = (
        c_obj.subject_type.value
        if hasattr(c_obj.subject_type, "value")
        else str(c_obj.subject_type)
    ).lower().strip()
    entries = student_grades_by_subject.get(st_val, [])
    if not entries:
        return fallback_gpa_score
    total_w = sum(w * cr for w, cr in entries)
    total_cr = sum(cr for _, cr in entries)
    if total_cr <= 0:
        return fallback_gpa_score
    avg_w = total_w / total_cr
    return max(0.0, min(1.0, (5.0 - avg_w) / 4.3))


def run_simulation(db: Session, student_id: int, request: SimulationRunRequest) -> Dict[str, Any]:
    """
    Validates a full student-constructed semester plan up to `Spring {target_graduation_year}`
    and computes per-semester workload, average workload, and academic risk based on past performance.
    """
    ctx = _load_student_simulation_context(db, student_id)
    student: Student = ctx["student"]
    if not ctx["has_degree"]:
        raise ValueError("Student must declare a degree before running a graduation simulation.")

    starting_sem = (
        ctx["starting_semester_with_summer"]
        if request.include_summer
        else ctx["starting_semester"]
    )
    target_grad_sem = f"Spring {request.target_graduation_year}"
    if parse_semester_key(starting_sem) > parse_semester_key(target_grad_sem):
        raise ValueError(
            f"Target graduation semester '{target_grad_sem}' cannot be earlier than starting semester '{starting_sem}'."
        )

    course_map: Dict[str, Course] = ctx["course_map"]
    category_map: Dict[str, str] = ctx["category_map"]
    regular_limit: int = ctx["regular_limit"]
    summer_limit: int = ctx["summer_limit"]
    remaining_mandatory_set: Set[str] = set(ctx["remaining_mandatory_codes"])
    remaining_elective_set: Set[str] = set(ctx["remaining_elective_codes"])
    required_electives: int = ctx["required_electives"] if student.major_id is not None else 0

    # Ensure unique, valid, chronologically ordered semesters within [starting_sem, target_grad_sem]
    seen_sems: Set[str] = set()
    sorted_input_sems = sorted(request.semesters, key=lambda s: parse_semester_key(s.semester))
    for sem_in in sorted_input_sems:
        sem_clean = sem_in.semester.strip()
        if not sem_clean or parse_semester_key(sem_clean) == (0, 0):
            raise ValueError(f"Invalid semester name '{sem_in.semester}'.")
        sem_norm_key = sem_clean.lower()
        if sem_norm_key in seen_sems:
            raise ValueError(f"Duplicate semester '{sem_clean}' in simulation payload.")
        seen_sems.add(sem_norm_key)

        sem_key = parse_semester_key(sem_clean)
        if sem_key < parse_semester_key(starting_sem) or sem_key > parse_semester_key(target_grad_sem):
            raise ValueError(
                f"Simulated semester '{sem_clean}' must be between '{starting_sem}' and '{target_grad_sem}'."
            )

    # Pre-compute past performance baseline
    has_history: bool = ctx["has_transcript_history"]
    gpa: float = ctx["computed_gpa"]
    pass_rate: float = ctx["pass_rate"]
    passed_attempts: int = ctx["passed_attempts"]
    total_attempts: int = ctx["total_attempts"]
    student_grades_by_subject: Dict[str, List[Tuple[float, int]]] = ctx["student_grades_by_subject"]
    past_avg_workload_ratio: float = ctx["past_avg_workload_ratio"]

    if has_history and gpa > 0:
        p_gpa = max(0.0, min(1.0, (5.0 - gpa) / 4.3))
    elif has_history:
        p_gpa = 0.60
    else:
        p_gpa = 0.60
    p_pass = pass_rate if has_history else 1.0

    # Strict validation pass across chronological semesters
    sim_completed: Set[str] = set(ctx["completed_codes"])
    scheduled_all: Set[str] = set()
    electives_scheduled_count = 0
    electives_completed_so_far: int = ctx["electives_completed_count"]

    validated_semesters_meta: List[Dict[str, Any]] = []

    for sem_in in sorted_input_sems:
        sem_label = sem_in.semester.strip()
        is_summer = _is_summer_semester(sem_label)
        sem_name_lower, _ = _parse_sem_parts(sem_label)
        is_winter = "winter" in sem_name_lower
        is_spring = "spring" in sem_name_lower and not is_summer
        sem_limit = summer_limit if is_summer else regular_limit

        clean_sem_courses = list(dict.fromkeys(
            c.upper().strip() for c in (sem_in.courses or []) if c and str(c).strip()
        ))

        # Verify no duplicate course across semesters and build items
        sem_items: List[Dict[str, Any]] = []
        sem_credits = 0
        sem_electives_here = 0

        for code in clean_sem_courses:
            if code in ctx["completed_codes"]:
                raise ValueError(f"Course '{code}' is already completed or currently in progress.")
            if code in scheduled_all:
                raise ValueError(f"Course '{code}' cannot be placed in multiple semesters.")

            if code in remaining_mandatory_set:
                cat = category_map.get(code, "Core")
                is_elective = False
            elif code in remaining_elective_set:
                cat = "Elective"
                is_elective = True
            else:
                raise ValueError(
                    f"Course '{code}' is not part of the student's remaining curriculum or available electives."
                )

            item = _to_sim_course_item(code, cat, course_map)
            sem_credits += item["credit_hours"]

            # 1. Prerequisite check (must be in prior semesters or completed)
            missing_prereqs = [p for p in item["prerequisites"] if p not in sim_completed]
            if missing_prereqs:
                raise ValueError(
                    f"Cannot place '{code}' in {sem_label}: prerequisite(s) {', '.join(missing_prereqs)} must be completed in an earlier semester."
                )

            # 2. Semester eligibility check
            if is_summer and not item["summer_eligibility"]:
                raise ValueError(f"Course '{code}' is not eligible for Summer semesters ({sem_label}).")
            if not is_summer:
                norm_elig = item["normal_semester_eligibility"]
                if norm_elig == "none":
                    raise ValueError(
                        f"Course '{code}' is not offered in regular Winter or Spring semesters, so it cannot be placed in {sem_label}."
                    )
                if is_winter and norm_elig not in ("winter", "both"):
                    raise ValueError(f"Course '{code}' is only offered in Spring semesters, not {sem_label}.")
                if is_spring and norm_elig not in ("spring", "both"):
                    raise ValueError(f"Course '{code}' is only offered in Winter semesters, not {sem_label}.")

            # 3. Bachelor condition: <= 4 counted courses left (excluding Internship) before/including this step
            if item["bachelor"]:
                remaining_counted_mandatory = [
                    mc for mc in remaining_mandatory_set
                    if mc not in sim_completed and not _is_internship_course(mc, course_map)
                ]
                rem_electives_needed = max(0, required_electives - electives_completed_so_far)
                total_left_at_step = len(remaining_counted_mandatory) + rem_electives_needed
                if total_left_at_step > 4:
                    raise ValueError(
                        f"Bachelor course '{code}' cannot be placed in {sem_label}: only 4 or fewer counted courses may remain (currently {total_left_at_step} courses left, excluding Internship)."
                    )

            if is_elective:
                sem_electives_here += 1

            sem_items.append(item)

        # Check elective cap
        if student.major_id is not None and (electives_scheduled_count + sem_electives_here) > ctx["electives_needed"]:
            raise ValueError(
                f"Too many elective courses scheduled: only {ctx['electives_needed']} elective(s) are needed."
            )

        # 4. Credit hour limit check
        if sem_credits > sem_limit:
            sem_type_label = "summer" if is_summer else "regular"
            raise ValueError(
                f"{sem_label} exceeds the institute {sem_type_label} limit ({sem_credits} Cr > {sem_limit} Cr max)."
            )

        # Commit this semester into simulated progress so subsequent semesters can unlock prerequisites & bachelor
        for code in clean_sem_courses:
            scheduled_all.add(code)
            sim_completed.add(code)
        electives_scheduled_count += sem_electives_here
        electives_completed_so_far += sem_electives_here

        # Per-semester workload & subject score
        w_ratio = (sem_credits / sem_limit) if sem_limit > 0 else 0.0
        w_pct = round(w_ratio * 100.0, 1)
        w_level = classify_workload(w_ratio)

        if sem_items:
            subj_scores = [
                _subject_score_for_course(course_map.get(it["code"]), student_grades_by_subject, p_gpa)
                for it in sem_items
            ]
            sem_subj_score = sum(subj_scores) / len(subj_scores)
            sem_capability = 0.45 * p_gpa + 0.30 * p_pass + 0.25 * sem_subj_score
            sem_safe = 0.45 + 0.50 * sem_capability
            sem_risk_ratio = w_ratio / sem_safe if sem_safe > 0 else 999.0
            sem_risk_level = classify_risk_from_ratio(sem_risk_ratio)
        else:
            sem_subj_score = p_gpa
            sem_risk_ratio = 0.0
            sem_risk_level = "low"

        validated_semesters_meta.append({
            "semester": sem_label,
            "is_summer": is_summer,
            "credit_hour_limit": sem_limit,
            "total_credit_hours": sem_credits,
            "workload_ratio": round(w_ratio, 4),
            "workload_percentage": w_pct,
            "workload_level": w_level,
            "semester_subject_score": round(sem_subj_score, 4),
            "semester_risk_ratio": round(sem_risk_ratio, 4),
            "semester_risk_level": sem_risk_level,
            "courses": sem_items,
            "_raw_w_ratio": w_ratio,
        })

    # Completeness check: cannot begin full simulation unless ALL remaining mandatory + electives are placed
    missing_mandatory = sorted(list(remaining_mandatory_set - scheduled_all))
    if missing_mandatory:
        preview = ", ".join(missing_mandatory[:5])
        suffix = f" (+{len(missing_mandatory) - 5} more)" if len(missing_mandatory) > 5 else ""
        raise ValueError(
            f"Cannot begin full simulation: {len(missing_mandatory)} required course(s) are not scheduled yet ({preview}{suffix})."
        )

    if electives_scheduled_count < ctx["electives_needed"]:
        short = ctx["electives_needed"] - electives_scheduled_count
        raise ValueError(
            f"Cannot begin full simulation: {short} more elective course(s) must be placed in semesters before running."
        )

    # Overall workload & risk computation across active (non-empty) semesters
    active_sems = [s for s in validated_semesters_meta if len(s["courses"]) > 0]
    all_scheduled_items = [it for s in active_sems for it in s["courses"]]

    if active_sems:
        active_ratios = [s["_raw_w_ratio"] for s in active_sems]
        avg_workload_ratio = sum(active_ratios) / len(active_ratios)
        peak_workload_ratio = max(active_ratios)
    else:
        active_ratios = []
        avg_workload_ratio = 0.0
        peak_workload_ratio = 0.0

    avg_workload_level = classify_workload(avg_workload_ratio)

    if all_scheduled_items and has_history:
        sched_subj_scores = [
            _subject_score_for_course(course_map.get(it["code"]), student_grades_by_subject, p_gpa)
            for it in all_scheduled_items
        ]
        p_subj = sum(sched_subj_scores) / len(sched_subj_scores)
    else:
        p_subj = p_gpa

    capability_score = (0.45 * p_gpa + 0.30 * p_pass + 0.25 * p_subj) if has_history else 0.60
    sustainable_workload_ratio = 0.45 + 0.50 * capability_score

    stretch_penalty = (
        0.15 * max(0.0, avg_workload_ratio - past_avg_workload_ratio)
        if (has_history and past_avg_workload_ratio > 0)
        else 0.0
    )
    effective_workload_ratio = (
        0.70 * avg_workload_ratio + 0.30 * peak_workload_ratio + stretch_penalty
        if active_sems
        else 0.0
    )

    risk_ratio = (
        effective_workload_ratio / sustainable_workload_ratio
        if sustainable_workload_ratio > 0
        else 999.0
    )
    any_sem_overload = any(w > sustainable_workload_ratio + 0.20 for w in active_ratios)
    risk_level = classify_risk_from_ratio(risk_ratio, overloaded=any_sem_overload)

    if not active_sems:
        risk_summary = "All curriculum courses are already completed or currently in progress."
    elif risk_level == "low":
        risk_summary = (
            f"Low Risk: Your effective simulated workload ({round(effective_workload_ratio * 100, 1)}%) fits "
            f"comfortably within your sustainable capacity ({round(sustainable_workload_ratio * 100, 1)}%) "
            f"based on your past academic performance."
        )
    elif risk_level == "medium":
        risk_summary = (
            f"Medium Risk: Your effective simulated workload ({round(effective_workload_ratio * 100, 1)}%) is close "
            f"to your sustainable capacity ({round(sustainable_workload_ratio * 100, 1)}%). Steady performance each semester is essential."
        )
    else:
        reason = (
            "at least one semester significantly spikes above your historical capacity"
            if any_sem_overload and risk_ratio <= 1.05
            else "your simulated workload exceeds your proven sustainable capacity"
        )
        risk_summary = (
            f"High Risk: Based on your past performance (sustainable capacity {round(sustainable_workload_ratio * 100, 1)}%), "
            f"{reason}. Consider spreading heavy courses across extra semesters or summer terms."
        )

    for s in validated_semesters_meta:
        s.pop("_raw_w_ratio", None)

    return {
        "student_id": student.id,
        "student_name": student.name,
        "target_graduation_semester": target_grad_sem,
        "total_simulated_semesters": len(active_sems),
        "total_scheduled_courses": len(all_scheduled_items),
        "total_scheduled_credits": sum(it["credit_hours"] for it in all_scheduled_items),
        "average_workload_ratio": round(avg_workload_ratio, 4),
        "average_workload_percentage": round(avg_workload_ratio * 100.0, 1),
        "average_workload_level": avg_workload_level,
        "peak_workload_ratio": round(peak_workload_ratio, 4),
        "peak_workload_percentage": round(peak_workload_ratio * 100.0, 1),
        "effective_workload_ratio": round(effective_workload_ratio, 4),
        "risk_ratio": round(risk_ratio, 4),
        "risk_level": risk_level,
        "risk_summary": risk_summary,
        "past_performance": {
            "has_transcript_history": has_history,
            "gpa": round(gpa, 2),
            "gpa_score": round(p_gpa, 4),
            "pass_rate": round(p_pass, 4),
            "passed_attempts": passed_attempts,
            "total_attempts": total_attempts,
            "subject_fit_score": round(p_subj, 4),
            "past_avg_workload_ratio": round(past_avg_workload_ratio, 4),
            "capability_score": round(capability_score, 4),
            "sustainable_workload_ratio": round(sustainable_workload_ratio, 4),
            "sustainable_workload_percentage": round(sustainable_workload_ratio * 100.0, 1),
        },
        "semesters": validated_semesters_meta,
    }
