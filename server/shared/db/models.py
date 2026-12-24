import enum
from typing import Any, Dict, List, Optional
from sqlalchemy import (
    Column,
    Integer,
    Float,
    Boolean,
    String,
    Text,
    DateTime,
    ForeignKey,
    Enum as SAEnum,
    UniqueConstraint,
    text,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import relationship, synonym

from .database import Base
from server.shared.enums import NormalSemesterEligibility, SubjectType


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    STUDENT = "student"
    ADVISOR = "advisor"


class Institute(Base):
    """
    Institute Table
    Attributes:
        id: Primary Key
        name: Name of the institute
        semester_credit_hour_limit: Maximum credit hours allowed per regular semester (int)
        summer_credit_hour_limit: Maximum credit hours allowed per summer semester (int)
        elective_count: Number of electives required for students at this institute (int, default 4)
        elective_credit_hours: Total credit hours of electives required for students at this institute (int, default 12)
        general_courses: Array of general course codes belonging to this institute
    """
    __tablename__ = "institutes"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=False)
    semester_credit_hour_limit = Column(Integer, nullable=False)
    summer_credit_hour_limit = Column(Integer, nullable=False, default=6, server_default=text("6"))
    elective_count = Column(Integer, nullable=False, default=4, server_default=text("4"))
    elective_credit_hours = Column(Integer, nullable=False, default=12, server_default=text("12"))
    general_courses = Column(
        ARRAY(String(50)),
        nullable=False,
        default=list,
        server_default=text("'{}'::varchar[]")
    )

    # Synonyms for convenience and backward compatibility
    semester_limit = synonym("semester_credit_hour_limit")
    electivecount = synonym("elective_count")
    electivecredithours = synonym("elective_credit_hours")
    elective_credits = synonym("elective_credit_hours")
    elective_credit_hour = synonym("elective_credit_hours")
    generalcourses = synonym("general_courses")

    # Relationships
    users = relationship("User", back_populates="institution", passive_deletes=True)
    students = relationship("Student", back_populates="institution", cascade="all, delete-orphan")
    degrees = relationship("Degree", back_populates="institution", cascade="all, delete-orphan")
    course_catalog = relationship("Course", back_populates="institute", cascade="all, delete-orphan", passive_deletes=True)

    def __repr__(self) -> str:
        return (
            f"<Institute(id={self.id}, name='{self.name}', "
            f"semester_credit_hour_limit={self.semester_credit_hour_limit}, "
            f"summer_credit_hour_limit={self.summer_credit_hour_limit}, "
            f"elective_count={self.elective_count}, "
            f"elective_credit_hours={self.elective_credit_hours})>"
        )


class User(Base):
    """
    User Table
    Attributes:
        id: Primary Key
        email: Unique user email for auth
        password_hash: Secure hashed password
        role: admin, student, or advisor
        institution_id: Foreign key linking to institutes.id
    """
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(
        SAEnum(UserRole, name="user_role_enum", native_enum=False),
        nullable=False,
        default=UserRole.STUDENT
    )
    institution_id = Column(Integer, ForeignKey("institutes.id", ondelete="SET NULL"), nullable=True, index=True)

    # Relationships
    institution = relationship("Institute", back_populates="users")
    student = relationship("Student", back_populates="user", uselist=False, cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<User(id={self.id}, email='{self.email}', role='{self.role}', institution_id={self.institution_id})>"


class Student(Base):
    """
    Student Table
    Attributes:
        id: Primary Key & Foreign Key referencing users.id (same as in user table)
        institution_id: Foreign Key referencing institutes.id
        name: Student's full name
        email: Student's email (unique)
        degree_id: Foreign Key referencing degrees.id
        major_id: Foreign Key referencing majors.id
        semester_of_enrollment: Semester of student enrollment (e.g. 'Winter 2026', 'Spring 2028')
        gpa: Cumulative Grade Point Average (float)
        electives: Boolean flag set to true if student has completed at least 4 electives
        preferences: JSON containing preferred and disliked subject types
    """
    __tablename__ = "students"

    id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutes.id", ondelete="RESTRICT"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    degree_id = Column(Integer, ForeignKey("degrees.id", ondelete="SET NULL"), nullable=True, index=True)
    major_id = Column(Integer, ForeignKey("majors.id", ondelete="SET NULL"), nullable=True, index=True)
    semester_of_enrollment = Column(String(50), nullable=True)
    gpa = Column(Float, nullable=True, default=0.0, server_default=text("0.0"))
    electives = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    preferences = Column(
        JSONB,
        nullable=False,
        default=lambda: {
            "preferred_subject_types": [],
            "disliked_subject_types": []
        },
        server_default=text('\'{"preferred_subject_types": [], "disliked_subject_types": []}\'::jsonb')
    )

    # Synonyms for backward compatibility
    enrollment_time = synonym("semester_of_enrollment")
    time_of_enrollment = synonym("semester_of_enrollment")

    # Relationships
    user = relationship("User", back_populates="student")
    institution = relationship("Institute", back_populates="students")
    degree = relationship("Degree", back_populates="students")
    major = relationship("Major", back_populates="students")
    transcript = relationship("Transcript", back_populates="student", uselist=False, cascade="all, delete-orphan")
    current_courses_record = relationship(
        "CurrentCourses",
        back_populates="student",
        uselist=False,
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return (
            f"<Student(id={self.id}, name='{self.name}', email='{self.email}', "
            f"semester_of_enrollment='{self.semester_of_enrollment}', gpa={self.gpa}, "
            f"electives={self.electives})>"
        )


class Transcript(Base):
    """
    Transcript Table
    Attributes:
        id: Primary Key
        student_id: Foreign Key referencing students.id (unique, 1-to-1)
        records: JSONB mapping semester -> course codes -> letter grade value from grading.py:
            {
                "Winter 2026": {
                    "CSEN104": "A",
                    "CSEN103": "A-",
                    "PHYS101": "A*"
                },
                "Spring 2027": {
                    "MATH103": "A",
                    "DE101": "A-",
                    "AS101": "B+"
                }
            }
    """
    __tablename__ = "transcripts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    records = Column(
        JSONB,
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb")
    )

    # Synonyms for convenience
    studentid = synonym("student_id")
    semesters = synonym("records")
    data = synonym("records")

    # Relationships
    student = relationship("Student", back_populates="transcript")

    def add_semester(
        self,
        courses: List[str],
        db: Any,
        initial_grades: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Adds a new semester depending on the last semester in records.
        Validates total credit hours against the student's institute semester limit.
        """
        from server.src.crud.transcript import add_semester as crud_add_semester
        return crud_add_semester(db=db, student_id=self.student_id, courses=courses, initial_grades=initial_grades)

    def addsemester(
        self,
        courses: List[str],
        db: Any,
        initial_grades: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Alias for add_semester."""
        return self.add_semester(courses=courses, db=db, initial_grades=initial_grades)

    def __repr__(self) -> str:
        return f"<Transcript(id={self.id}, student_id={self.student_id})>"


class Course(Base):
    """
    Course Table
    Attributes:
        id: Primary Key
        code: Course code (e.g. "AS101")
        title: Course title
        credit_hours: Credit hours (int)
        description: Course description
        prerequisite_courses: Array containing course codes
        subject_type: Category/type of the course (SubjectType enum)
    """
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    institute_id = Column(Integer, ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    code = Column(String(50), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    credit_hours = Column(Integer, nullable=False)
    description = Column(Text, nullable=True)
    prerequisite_courses = Column(
        ARRAY(String(50)),
        nullable=False,
        default=list,
        server_default=text("'{}'::varchar[]")
    )
    subject_type = Column(
        SAEnum(
            SubjectType,
            name="subject_type_enum",
            native_enum=True,
            create_type=False,       # already created via migration
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=True,
    )
    summer_eligibility = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    bachelor = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    normal_semester_eligibility = Column(
        SAEnum(
            NormalSemesterEligibility,
            name="normal_semester_eligibility_enum",
            native_enum=True,
            create_type=False,
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=False,
        default=NormalSemesterEligibility.BOTH,
        server_default=text("'both'::normal_semester_eligibility_enum"),
    )

    __table_args__ = (
        UniqueConstraint("institute_id", "code", name="uq_course_institute_code"),
    )

    institute = relationship("Institute", back_populates="course_catalog")

    # Synonyms for convenience and backward compatibility
    summereligibility = synonym("summer_eligibility")
    summer_eligible = synonym("summer_eligibility")
    is_summer_eligible = synonym("summer_eligibility")
    is_bachelor = synonym("bachelor")
    normalsemestereligibility = synonym("normal_semester_eligibility")
    normal_eligibility = synonym("normal_semester_eligibility")
    semester_eligibility = synonym("normal_semester_eligibility")

    def __repr__(self) -> str:
        return (
            f"<Course(id={self.id}, institute_id={self.institute_id}, code='{self.code}', title='{self.title}', "
            f"credit_hours={self.credit_hours}, subject_type={self.subject_type}, "
            f"summer_eligibility={self.summer_eligibility}, bachelor={self.bachelor}, "
            f"normal_semester_eligibility='{self.normal_semester_eligibility}')>"
        )


class Degree(Base):
    """
    Degree Table
    Attributes:
        id: Primary Key
        name: Name of degree
        year_count: Total number of years the degree usually takes (int)
        courses: Array containing course codes
        institute_id: Foreign Key referencing institutes.id
        majors: Array of major IDs
    """
    __tablename__ = "degrees"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=False)
    year_count = Column(Integer, nullable=False, default=4, server_default=text("4"))
    courses = Column(
        ARRAY(String(50)),
        nullable=False,
        default=list,
        server_default=text("'{}'::varchar[]")
    )
    institute_id = Column(Integer, ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    majors = Column(
        ARRAY(Integer),
        nullable=False,
        default=list,
        server_default=text("'{}'::integer[]")
    )

    # Relationships
    institution = relationship("Institute", back_populates="degrees")
    majors_list = relationship("Major", back_populates="degree", cascade="all, delete-orphan")
    students = relationship("Student", back_populates="degree")

    def __repr__(self) -> str:
        return f"<Degree(id={self.id}, name='{self.name}', year_count={self.year_count}, institute_id={self.institute_id})>"


class Major(Base):
    """
    Major Table
    Attributes:
        id: Primary Key
        name: Name of major
        degree_id: Foreign Key referencing degrees.id
        courses: Array of course codes
    """
    __tablename__ = "majors"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=False)
    degree_id = Column(Integer, ForeignKey("degrees.id", ondelete="CASCADE"), nullable=False, index=True)
    courses = Column(
        ARRAY(String(50)),
        nullable=False,
        default=list,
        server_default=text("'{}'::varchar[]")
    )

    # Relationships
    degree = relationship("Degree", back_populates="majors_list")
    students = relationship("Student", back_populates="major")

    def __repr__(self) -> str:
        return f"<Major(id={self.id}, name='{self.name}', degree_id={self.degree_id})>"


class CurrentCourses(Base):
    """
    CurrentCourses Table
    Links a student to the list of course codes they are currently taking
    and the semester in which they are currently taking them.
    """
    __tablename__ = "current_courses"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    semester = Column(String(50), nullable=True)
    courses = Column(
        ARRAY(String(50)),
        nullable=False,
        default=list,
        server_default=text("'{}'::varchar[]")
    )

    student = relationship("Student", back_populates="current_courses_record")

    def __repr__(self) -> str:
        return f"<CurrentCourses(id={self.id}, student_id={self.student_id}, semester='{self.semester}', courses={self.courses})>"


CurrentCourse = CurrentCourses
