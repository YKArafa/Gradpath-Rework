from typing import Dict, List, Optional
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from server.shared.db.models import Course, CurrentCourses, Degree, Institute, Major, Student, Transcript, User
from server.shared.enums import NormalSemesterEligibility
from server.src.crud.course import validate_courses_belong_to_institute, validate_credit_hours_against_limits
from server.src.schemas.institute import InstituteCreate, InstituteUpdate


def _normalize_semester_eligibility(val) -> NormalSemesterEligibility:
    if val is None:
        return NormalSemesterEligibility.BOTH
    raw = str(val.value if hasattr(val, "value") else val).lower().strip()
    return NormalSemesterEligibility(raw)


def _find_institute_internship_course(db: Session, institute_id: int) -> Optional[Course]:
    """Returns the Internship course for an institute (title == 'Internship'), if one exists."""
    return (
        db.query(Course)
        .filter(
            Course.institute_id == institute_id,
            func.lower(func.trim(Course.title)) == "internship",
        )
        .first()
    )


def _attach_internship_info(db: Session, institutes: List[Institute]) -> None:
    """Batch-attaches `has_internship` and `internship_course` onto Institute model instances."""
    valid_insts = [i for i in institutes if i is not None]
    if not valid_insts:
        return

    inst_ids = [i.id for i in valid_insts]
    internship_courses = (
        db.query(Course)
        .filter(
            Course.institute_id.in_(inst_ids),
            func.lower(func.trim(Course.title)) == "internship",
        )
        .all()
    )
    by_inst: Dict[int, Course] = {}
    for c in internship_courses:
        if c.institute_id not in by_inst:
            by_inst[c.institute_id] = c

    for inst in valid_insts:
        matched = by_inst.get(inst.id)
        inst.internship_course = matched
        inst.has_internship = matched is not None


def _replace_code_in_institute_references(
    db: Session,
    institute_id: int,
    old_code: str,
    new_code: Optional[str],
) -> None:
    """
    Replaces `old_code` with `new_code` (or removes it when `new_code` is None)
    across degrees, majors, and course prerequisites belonging to `institute_id`.
    """
    old_norm = old_code.upper().strip()
    new_norm = new_code.upper().strip() if new_code else None

    inst_degrees = db.query(Degree).filter(Degree.institute_id == institute_id).all()
    deg_ids = [d.id for d in inst_degrees]

    for deg in inst_degrees:
        orig = list(deg.courses or [])
        updated = []
        changed = False
        for c in orig:
            c_up = c.upper().strip()
            if c_up == old_norm:
                changed = True
                if new_norm and new_norm not in updated:
                    updated.append(new_norm)
            else:
                if c_up not in updated:
                    updated.append(c_up)
        if changed:
            deg.courses = updated
            flag_modified(deg, "courses")
            db.add(deg)

    if deg_ids:
        inst_majors = db.query(Major).filter(Major.degree_id.in_(deg_ids)).all()
        for maj in inst_majors:
            orig = list(maj.courses or [])
            updated = []
            changed = False
            for c in orig:
                c_up = c.upper().strip()
                if c_up == old_norm:
                    changed = True
                    if new_norm and new_norm not in updated:
                        updated.append(new_norm)
                else:
                    if c_up not in updated:
                        updated.append(c_up)
            if changed:
                maj.courses = updated
                flag_modified(maj, "courses")
                db.add(maj)

    inst_courses = db.query(Course).filter(Course.institute_id == institute_id).all()
    for c_obj in inst_courses:
        prereqs = list(c_obj.prerequisite_courses or [])
        if not prereqs:
            continue
        updated_prereqs = []
        changed = False
        for p in prereqs:
            p_up = p.upper().strip()
            if p_up == old_norm:
                changed = True
                if new_norm and new_norm not in updated_prereqs:
                    updated_prereqs.append(new_norm)
            else:
                if p_up not in updated_prereqs:
                    updated_prereqs.append(p_up)
        if changed:
            c_obj.prerequisite_courses = updated_prereqs
            flag_modified(c_obj, "prerequisite_courses")
            db.add(c_obj)


def _is_code_assigned_to_degree_or_major(db: Session, institute_id: int, code: str) -> bool:
    code_up = code.upper().strip()
    inst_degrees = db.query(Degree).filter(Degree.institute_id == institute_id).all()
    for d in inst_degrees:
        if any(c.upper().strip() == code_up for c in (d.courses or [])):
            return True
    deg_ids = [d.id for d in inst_degrees]
    if deg_ids:
        inst_majors = db.query(Major).filter(Major.degree_id.in_(deg_ids)).all()
        for m in inst_majors:
            if any(c.upper().strip() == code_up for c in (m.courses or [])):
                return True
    return False


def get_institute_by_id(db: Session, institute_id: int) -> Optional[Institute]:
    """Getter: retrieves institute by ID."""
    inst = db.query(Institute).filter(Institute.id == institute_id).first()
    if inst:
        _attach_internship_info(db, [inst])
    return inst


def get_institutes(db: Session, skip: int = 0, limit: int = 100) -> List[Institute]:
    """Getter: retrieves institutes list with pagination."""
    insts = db.query(Institute).offset(skip).limit(limit).all()
    _attach_internship_info(db, insts)
    return insts


def create_institute(db: Session, institute_in: InstituteCreate) -> Institute:
    """Setter: creates a new institute and optional Internship course."""
    clean_general_courses = list(dict.fromkeys(
        c.upper().strip() for c in (institute_in.general_courses or []) if c and c.strip()
    ))
    db_inst = Institute(
        name=institute_in.name,
        semester_credit_hour_limit=institute_in.get_limit(),
        summer_credit_hour_limit=institute_in.summer_credit_hour_limit or 6,
        elective_count=institute_in.elective_count if institute_in.elective_count is not None else 4,
        elective_credit_hours=institute_in.elective_credit_hours if institute_in.elective_credit_hours is not None else 12,
        general_courses=clean_general_courses,
    )
    db.add(db_inst)
    db.flush()

    if institute_in.has_internship:
        intern_in = institute_in.internship_course
        if not intern_in or not intern_in.code or not intern_in.code.strip():
            raise ValueError("Internship course code is required when internship is enabled.")
        validate_credit_hours_against_limits(
            credit_hours=intern_in.credit_hours,
            summer_eligibility=bool(intern_in.summer_eligibility),
            semester_credit_hour_limit=db_inst.semester_credit_hour_limit,
            summer_credit_hour_limit=db_inst.summer_credit_hour_limit,
        )
        clean_code = intern_in.code.upper().strip()
        db_intern = Course(
            institute_id=db_inst.id,
            code=clean_code,
            title="Internship",
            credit_hours=intern_in.credit_hours,
            description=intern_in.description.strip() if intern_in.description else None,
            prerequisite_courses=[],
            subject_type=intern_in.subject_type,
            summer_eligibility=bool(intern_in.summer_eligibility),
            normal_semester_eligibility=_normalize_semester_eligibility(intern_in.normal_semester_eligibility),
            bachelor=bool(intern_in.bachelor),
        )
        db.add(db_intern)
        db.flush()

    if clean_general_courses:
        validate_courses_belong_to_institute(db, db_inst.id, clean_general_courses)
    db.commit()
    db.refresh(db_inst)
    _attach_internship_info(db, [db_inst])
    return db_inst


def update_institute(db: Session, db_inst: Institute, institute_in: InstituteUpdate) -> Institute:
    """Setter: updates institute fields and creates/edits/deletes its Internship course."""
    if institute_in.name is not None:
        db_inst.name = institute_in.name
    limit_val = institute_in.get_limit()
    if limit_val is not None:
        db_inst.semester_credit_hour_limit = limit_val
    if institute_in.summer_credit_hour_limit is not None:
        db_inst.summer_credit_hour_limit = institute_in.summer_credit_hour_limit
    if institute_in.elective_count is not None:
        db_inst.elective_count = institute_in.elective_count
    if institute_in.elective_credit_hours is not None:
        db_inst.elective_credit_hours = institute_in.elective_credit_hours

    working_general_courses = (
        list(dict.fromkeys(c.upper().strip() for c in institute_in.general_courses if c and c.strip()))
        if institute_in.general_courses is not None
        else list(dict.fromkeys(c.upper().strip() for c in (db_inst.general_courses or []) if c and c.strip()))
    )

    if institute_in.has_internship is True:
        intern_in = institute_in.internship_course
        if not intern_in or not intern_in.code or not intern_in.code.strip():
            raise ValueError("Internship course code is required when internship is enabled.")
        validate_credit_hours_against_limits(
            credit_hours=intern_in.credit_hours,
            summer_eligibility=bool(intern_in.summer_eligibility),
            semester_credit_hour_limit=db_inst.semester_credit_hour_limit,
            summer_credit_hour_limit=db_inst.summer_credit_hour_limit,
        )
        new_code = intern_in.code.upper().strip()

        existing_intern = _find_institute_internship_course(db, db_inst.id)
        collision = (
            db.query(Course)
            .filter(Course.institute_id == db_inst.id, func.upper(Course.code) == new_code)
            .first()
        )
        if collision and (not existing_intern or collision.id != existing_intern.id):
            raise ValueError(f"Course with code '{new_code}' already exists for this institute.")

        if existing_intern:
            old_code = existing_intern.code.upper().strip()
            existing_intern.code = new_code
            existing_intern.title = "Internship"
            existing_intern.credit_hours = intern_in.credit_hours
            existing_intern.description = intern_in.description.strip() if intern_in.description else None
            existing_intern.subject_type = intern_in.subject_type
            existing_intern.summer_eligibility = bool(intern_in.summer_eligibility)
            existing_intern.normal_semester_eligibility = _normalize_semester_eligibility(
                intern_in.normal_semester_eligibility
            )
            existing_intern.bachelor = bool(intern_in.bachelor)
            db.add(existing_intern)
            db.flush()

            if old_code != new_code:
                updated_gen = []
                for c in working_general_courses:
                    target = new_code if c == old_code else c
                    if target not in updated_gen:
                        updated_gen.append(target)
                working_general_courses = updated_gen
                _replace_code_in_institute_references(db, db_inst.id, old_code, new_code)
        else:
            new_intern = Course(
                institute_id=db_inst.id,
                code=new_code,
                title="Internship",
                credit_hours=intern_in.credit_hours,
                description=intern_in.description.strip() if intern_in.description else None,
                prerequisite_courses=[],
                subject_type=intern_in.subject_type,
                summer_eligibility=bool(intern_in.summer_eligibility),
                normal_semester_eligibility=_normalize_semester_eligibility(
                    intern_in.normal_semester_eligibility
                ),
                bachelor=bool(intern_in.bachelor),
            )
            db.add(new_intern)
            db.flush()

    elif institute_in.has_internship is False:
        existing_intern = _find_institute_internship_course(db, db_inst.id)
        if existing_intern:
            old_code = existing_intern.code.upper().strip()
            working_general_courses = [c for c in working_general_courses if c != old_code]
            _replace_code_in_institute_references(db, db_inst.id, old_code, None)
            db.delete(existing_intern)
            db.flush()

    if institute_in.general_courses is not None or institute_in.has_internship is not None:
        clean_general = list(dict.fromkeys(c.upper().strip() for c in working_general_courses if c and c.strip()))
        if clean_general:
            validate_courses_belong_to_institute(db, db_inst.id, clean_general)
        db_inst.general_courses = clean_general
        flag_modified(db_inst, "general_courses")

    db.add(db_inst)
    db.commit()
    db.refresh(db_inst)
    _attach_internship_info(db, [db_inst])
    return db_inst


def set_institute_general_courses(db: Session, db_inst: Institute, general_courses: List[str]) -> Institute:
    """Setter: sets the general_courses array for this institute."""
    clean_general_courses = list(dict.fromkeys(c.upper().strip() for c in general_courses if c and c.strip()))
    if clean_general_courses:
        validate_courses_belong_to_institute(db, db_inst.id, clean_general_courses)
    db_inst.general_courses = clean_general_courses
    db.add(db_inst)
    db.commit()
    db.refresh(db_inst)
    _attach_internship_info(db, [db_inst])
    return db_inst


def delete_institute(db: Session, db_inst: Institute) -> bool:
    """Setter: deletes an institute and its dependent records in FK-safe order."""
    inst_id = db_inst.id

    student_ids = [
        row[0]
        for row in db.query(Student.id).filter(Student.institution_id == inst_id).all()
    ]
    if student_ids:
        db.query(CurrentCourses).filter(CurrentCourses.student_id.in_(student_ids)).delete(
            synchronize_session=False
        )
        db.query(Transcript).filter(Transcript.student_id.in_(student_ids)).delete(
            synchronize_session=False
        )
        db.query(Student).filter(Student.institution_id == inst_id).delete(
            synchronize_session=False
        )
        db.query(User).filter(User.id.in_(student_ids)).delete(
            synchronize_session=False
        )

    # Unlink non-student users (e.g., advisors/admins) so they are preserved
    db.query(User).filter(User.institution_id == inst_id).update(
        {User.institution_id: None},
        synchronize_session=False,
    )

    degree_ids = [
        row[0]
        for row in db.query(Degree.id).filter(Degree.institute_id == inst_id).all()
    ]
    if degree_ids:
        db.query(Major).filter(Major.degree_id.in_(degree_ids)).delete(
            synchronize_session=False
        )

    db.query(Degree).filter(Degree.institute_id == inst_id).delete(
        synchronize_session=False
    )
    db.query(Course).filter(Course.institute_id == inst_id).delete(
        synchronize_session=False
    )
    db.query(Institute).filter(Institute.id == inst_id).delete(
        synchronize_session=False
    )
    db.commit()
    db.expire_all()
    return True
