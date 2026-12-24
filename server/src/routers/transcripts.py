import copy
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func
from sqlalchemy.orm import Session

from server.shared.db.database import get_db
from server.shared.db.models import Course, Student, User, UserRole
from server.src.core.deps import get_current_advisor, get_current_user
from server.src.core.grading import normalize_grade
from server.src.core.onboarding import (
    ensure_student_profile_complete,
    has_non_empty_transcript_records,
)
from server.src.crud.student import get_student_by_id
from server.src.crud.transcript import (
    add_semester,
    create_or_update_transcript,
    delete_transcript,
    get_student_curriculum_course_codes,
    get_transcript_by_id,
    get_transcript_by_student_id,
    parse_semester_key,
    set_course_grade,
    update_transcript_records,
)
from server.src.schemas.transcript import (
    AddSemesterRequest,
    AddSemesterResponse,
    TranscriptCreate,
    TranscriptRecords,
    TranscriptResponse,
    TranscriptUpdate,
)
from server.src.services.ai import GeminiAPIError, parse_transcript_pdf_async

router = APIRouter(prefix="/transcripts", tags=["Transcripts"])


def _verify_transcript_access(current_user: User, student_id: int) -> None:
    """Allows a student to access/modify their own transcript, or an advisor/admin to access any student's transcript."""
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Students can only access or update their own transcript.",
        )


def _validate_student_transcript_curriculum(
    db: Session,
    student_id: int,
    records: Optional[Dict[str, Any]],
    action: str = "Transcript upload",
) -> None:
    """
    Validates that every course code in the transcript records:
    1. Exists in the Course catalog (courses table).
    2. Matches the student's institute (general courses), degree, or majors belonging to that degree.
    If any course code fails either check, raises an HTTPException (400 Bad Request) to stop
    the upload or update and prevent invalid courses from entering the transcript.
    """
    if not records or not isinstance(records, dict):
        return

    all_codes: set[str] = set()
    for sem_courses in records.values():
        if isinstance(sem_courses, dict):
            for code in sem_courses.keys():
                if code and str(code).strip():
                    all_codes.add(str(code).upper().strip())

    if not all_codes:
        return

    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if not student.institution_id or not student.degree_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{action} stopped: Student must be assigned an institute and degree before uploading transcript records.",
        )

    # 1. Course catalog existence check for student's institute
    found_rows = (
        db.query(Course.code)
        .filter(
            func.upper(Course.code).in_(list(all_codes)),
            Course.institute_id == student.institution_id,
        )
        .all()
    )
    existing_catalog_codes = {row[0].upper().strip() for row in found_rows if row and row[0]}
    missing_catalog = sorted(list(all_codes - existing_catalog_codes))

    # 2. Student curriculum check (institute general courses + degree courses + degree majors)
    curriculum_codes = get_student_curriculum_course_codes(db, student_id)
    unmatched_curriculum = sorted(list((all_codes & existing_catalog_codes) - curriculum_codes))

    if missing_catalog or unmatched_curriculum:
        reasons: list[str] = []
        if missing_catalog:
            reasons.append(f"The following course(s) are not available in our catalog: {', '.join(missing_catalog)}")
        if unmatched_curriculum:
            reasons.append(
                f"The following course(s) do not match your institute, degree, or majors curriculum: {', '.join(unmatched_curriculum)}"
            )
        reasons_str = "; ".join(reasons)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"{action} stopped: {reasons_str}. "
                "All transcript courses must be registered in the catalog and match the student's institute, degree, and majors curriculum."
            ),
        )


def _validate_course_codes_exist(
    db: Session,
    records: Optional[Dict[str, Any]],
    action: str = "Transcript upload",
) -> None:
    """
    Validates that every course code in the transcript records exists in our catalog.
    If any course code is not found, raises an HTTPException (400 Bad Request) to stop
    the upload or update and prevent creating courses out of nothing.
    """
    if not records or not isinstance(records, dict):
        return

    all_codes: set[str] = set()
    for sem_courses in records.values():
        if isinstance(sem_courses, dict):
            for code in sem_courses.keys():
                if code and str(code).strip():
                    all_codes.add(str(code).upper().strip())

    if not all_codes:
        return

    found_rows = (
        db.query(Course.code)
        .filter(func.upper(Course.code).in_(list(all_codes)))
        .all()
    )
    existing_codes = {row[0].upper().strip() for row in found_rows if row and row[0]}

    missing = sorted(list(all_codes - existing_codes))
    if missing:
        missing_str = ", ".join(missing)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"{action} stopped: The following course(s) are not available in our catalog: {missing_str}. "
                "All transcript courses must be registered in the catalog before uploading."
            ),
        )


class TranscriptUploadResponse(BaseModel):
    id: int
    student_id: int
    records: TranscriptRecords
    extracted_records: TranscriptRecords
    mode: str
    gpa: float
    semesters_extracted: int
    courses_extracted: int


class GradeEntry(BaseModel):
    semester: str = Field(..., example="Winter 2026")
    course_code: str = Field(..., example="CSEN104")
    grade: Any = Field(
        ...,
        example="A",
        description="Letter grade from grading.py (e.g. 'A*', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F', 'ABS', 'FF')"
    )

    @field_validator("grade", mode="before")
    @classmethod
    def validate_grade(cls, v: Any) -> str:
        return normalize_grade(v)


@router.get("/student/{student_id}", response_model=TranscriptResponse)
def get_transcript_for_student(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Getter: retrieves the transcript for a given student ID."""
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    tr = get_transcript_by_student_id(db, student_id=student_id)
    if not tr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transcript not found for this student.")
    return tr


@router.get("/{transcript_id}", response_model=TranscriptResponse)
def get_transcript(
    transcript_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Getter: retrieves a transcript by transcript ID."""
    tr = get_transcript_by_id(db, transcript_id=transcript_id)
    if not tr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transcript not found.")
    if current_user.role == UserRole.STUDENT and current_user.id != tr.student_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    return tr


@router.post("", response_model=TranscriptResponse, status_code=status.HTTP_201_CREATED)
def set_transcript(
    transcript_in: TranscriptCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Setter: creates or completely overwrites a student's transcript."""
    _verify_transcript_access(current_user, transcript_in.student_id)
    ensure_student_profile_complete(db, transcript_in.student_id, action="Saving transcript")
    if not has_non_empty_transcript_records(transcript_in.records):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transcript cannot be empty. Please include at least one semester with at least one graded course.",
        )
    _validate_student_transcript_curriculum(db, transcript_in.student_id, transcript_in.records, action="Saving transcript")
    return create_or_update_transcript(db, transcript_in)


@router.post(
    "/student/{student_id}/upload-pdf",
    response_model=TranscriptUploadResponse,
    status_code=status.HTTP_200_OK,
)
async def upload_transcript_pdf(
    student_id: int,
    file: UploadFile = File(..., description="Student transcript PDF file"),
    mode: str = Query(
        "replace",
        pattern="^(replace|merge)$",
        description="'replace' to overwrite existing transcript records or 'merge' to merge extracted semesters into existing transcript",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """
    Uploads a PDF transcript for a student, extracts structured semester records using
    the Gemini AI service, and stores/updates the student's transcript and cumulative GPA.
    """
    _verify_transcript_access(current_user, student_id)

    student = get_student_by_id(db, student_id=student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if not student.institution_id or not student.degree_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student must be assigned an institute and degree before uploading transcript records.",
        )

    filename = (file.filename or "").lower()
    content_type = (file.content_type or "").lower()
    if not filename.endswith(".pdf") and "pdf" not in content_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files (.pdf) are supported for transcript upload.",
        )

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded PDF file is empty.",
        )
    if len(pdf_bytes) > 20 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded PDF exceeds the maximum allowed size of 20 MB.",
        )
    if not pdf_bytes.lstrip().startswith(b"%PDF"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF file format.",
        )

    # Fetch known course codes and titles matching the student's institute, degree, and majors curriculum
    curriculum_codes = get_student_curriculum_course_codes(db, student_id)
    if curriculum_codes:
        catalog_rows = (
            db.query(Course.code, Course.title)
            .filter(
                func.upper(Course.code).in_(list(curriculum_codes)),
                Course.institute_id == student.institution_id,
            )
            .all()
        )
    else:
        catalog_rows = (
            db.query(Course.code, Course.title)
            .filter(Course.institute_id == student.institution_id)
            .all()
        )

    known_codes = [
        {"code": row[0], "title": row[1] or ""}
        for row in catalog_rows
        if row and row[0]
    ]

    try:
        extracted_records = await parse_transcript_pdf_async(
            pdf_bytes=pdf_bytes,
            known_course_codes=known_codes,
        )
    except GeminiAPIError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI transcript extraction failed: {str(exc)}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    if not extracted_records:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No valid graded courses or semesters could be extracted from the uploaded PDF transcript.",
        )

    # Halt immediately if any extracted course is not in catalog or doesn't match institute/degree/majors
    _validate_student_transcript_curriculum(db, student_id, extracted_records, action="Transcript upload")

    # Determine final records based on mode ('replace' vs 'merge')
    existing_tr = get_transcript_by_student_id(db, student_id=student_id)
    if mode == "merge" and existing_tr and existing_tr.records:
        merged_records: Dict[str, Dict[str, str]] = copy.deepcopy(existing_tr.records)
        for sem, sem_courses in extracted_records.items():
            if sem not in merged_records or not isinstance(merged_records[sem], dict):
                merged_records[sem] = {}
            for code, grade in sem_courses.items():
                merged_records[sem][code] = grade
        final_records = merged_records
    else:
        final_records = copy.deepcopy(extracted_records)

    # Sort semesters chronologically for clean storage
    sorted_final_records: Dict[str, Dict[str, str]] = {
        sem: final_records[sem]
        for sem in sorted(final_records.keys(), key=parse_semester_key)
    }

    if not has_non_empty_transcript_records(sorted_final_records):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No valid graded courses or semesters could be extracted from the uploaded PDF transcript.",
        )

    # Ensure final merged/sorted records contain only valid catalog courses matching institute/degree/majors
    _validate_student_transcript_curriculum(db, student_id, sorted_final_records, action="Transcript upload")

    updated_tr = create_or_update_transcript(
        db,
        TranscriptCreate(student_id=student_id, records=sorted_final_records),
    )

    # Refresh student to get updated GPA
    db.refresh(student)
    semesters_extracted = len(extracted_records)
    courses_extracted = sum(len(courses) for courses in extracted_records.values())

    return TranscriptUploadResponse(
        id=updated_tr.id,
        student_id=updated_tr.student_id,
        records=updated_tr.records,
        extracted_records=extracted_records,
        mode=mode,
        gpa=round(float(student.gpa or 0.0), 2),
        semesters_extracted=semesters_extracted,
        courses_extracted=courses_extracted,
    )


@router.put("/student/{student_id}", response_model=TranscriptResponse)
def modify_transcript(
    student_id: int,
    transcript_in: TranscriptUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Setter: updates or creates a student's transcript records."""
    _verify_transcript_access(current_user, student_id)
    ensure_student_profile_complete(db, student_id, action="Updating transcript")

    if transcript_in.records is None or not has_non_empty_transcript_records(transcript_in.records):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transcript cannot be empty. A student must keep at least one course in their transcript.",
        )

    _validate_student_transcript_curriculum(db, student_id, transcript_in.records, action="Saving transcript")

    tr = get_transcript_by_student_id(db, student_id=student_id)
    if not tr:
        return create_or_update_transcript(
            db,
            TranscriptCreate(student_id=student_id, records=transcript_in.records),
        )
    return update_transcript_records(db, tr, transcript_in)


@router.post("/student/{student_id}/grades", response_model=TranscriptResponse)
def add_or_update_grade(
    student_id: int,
    grade_entry: GradeEntry,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """
    Setter: updates or adds a course letter grade from grading.py in a specific semester.
    e.g.: semester="Winter 2026", course_code="CSEN104", grade="A"
    """
    _verify_transcript_access(current_user, student_id)
    student = ensure_student_profile_complete(db, student_id, action="Adding a course grade")

    clean_code = grade_entry.course_code.upper().strip()
    course = db.query(Course).filter(
        func.upper(Course.code) == clean_code,
        Course.institute_id == student.institution_id,
    ).first()
    if not course:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Course '{clean_code}' is not available in our catalog.",
        )

    curriculum_codes = get_student_curriculum_course_codes(db, student_id)
    if curriculum_codes and clean_code not in curriculum_codes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Course '{clean_code}' does not match student's institute, degree, or majors curriculum.",
        )

    return set_course_grade(
        db,
        student_id=student_id,
        semester=grade_entry.semester,
        course_code=clean_code,
        grade=grade_entry.grade
    )


@router.post("/student/{student_id}/add-semester", response_model=AddSemesterResponse, status_code=status.HTTP_201_CREATED)
@router.post("/student/{student_id}/addsemester", response_model=AddSemesterResponse, status_code=status.HTTP_201_CREATED, include_in_schema=False)
def add_semester_endpoint(
    student_id: int,
    payload: AddSemesterRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """
    Setter: Adds a new semester for a student based on their last semester in transcript.
    - Automatically determines next semester (e.g. Spring 2027 -> Summer round 1 2027).
    - Calculates the sum credit hours of all courses in the array.
    - If total credit hours > student's institute semester_limit, raises HTTP 400 error.
    - Adds the semester with the courses to the transcript JSON.
    """
    _verify_transcript_access(current_user, student_id)
    ensure_student_profile_complete(db, student_id, action="Adding a semester")
    if not payload.courses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A semester must contain at least one course.",
        )
    try:
        return add_semester(
            db=db,
            student_id=student_id,
            courses=payload.courses,
            initial_grades=payload.initial_grades
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.delete("/student/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_transcript(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Setter: deletes a student's transcript."""
    _verify_transcript_access(current_user, student_id)
    if current_user.role == UserRole.STUDENT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Students cannot delete their transcript. Your transcript must contain at least one course.",
        )
    tr = get_transcript_by_student_id(db, student_id=student_id)
    if not tr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transcript not found.")
    delete_transcript(db, tr)
    return None

