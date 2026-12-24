import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  BookOpen,
  ArrowLeft,
  Calendar,
  SunMedium,
  Award,
  Layers,
  CheckCircle2,
  XCircle,
  Lock,
  CircleDot,
  GitBranch,
  ArrowRight,
  Building2,
  GraduationCap,
  AlertCircle,
  FileText
} from 'lucide-react';

export default function CourseDetailsPage() {
  const { code } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const queryStudentId = searchParams.get('studentId');
  const activeStudentId = useMemo(() => {
    if (user?.role === 'student') return user.id;
    if (queryStudentId) return Number(queryStudentId);
    return null;
  }, [user, queryStudentId]);

  const [course, setCourse] = useState(null);
  const [allCourses, setAllCourses] = useState([]);
  const [institutes, setInstitutes] = useState([]);
  const [degrees, setDegrees] = useState([]);
  const [majors, setMajors] = useState([]);
  const [studentProgress, setStudentProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadCourseDetails() {
      if (!code) return;
      setLoading(true);
      setError('');
      try {
        const cleanCode = decodeURIComponent(code).trim().toUpperCase();
        const [courseData, catalogRes, instRes, degRes, majRes, progRes] = await Promise.all([
          api.courses.getByCode(cleanCode).catch(() => null),
          api.courses.list(0, 300).catch(() => []),
          api.institutes.list(0, 100).catch(() => []),
          api.degrees.list().catch(() => []),
          api.majors.list().catch(() => []),
          activeStudentId ? api.students.getRisk(activeStudentId).catch(() => null) : Promise.resolve(null),
        ]);

        const fallbackCourse =
          courseData ||
          (catalogRes || []).find((c) => c.code.trim().toUpperCase() === cleanCode) ||
          null;

        if (!fallbackCourse) {
          setError(`Course '${cleanCode}' was not found in the catalog.`);
        } else {
          setCourse(fallbackCourse);
        }

        setAllCourses(catalogRes || []);
        setInstitutes(instRes || []);
        setDegrees(degRes || []);
        setMajors(majRes || []);
        setStudentProgress(progRes || null);
      } catch (err) {
        setError(err.message || 'Failed to load course details.');
      } finally {
        setLoading(false);
      }
    }
    loadCourseDetails();
  }, [code, activeStudentId]);

  const courseMap = useMemo(() => {
    const map = {};
    allCourses.forEach((c) => {
      map[c.code.trim().toUpperCase()] = c;
    });
    return map;
  }, [allCourses]);

  // Direct prerequisites details
  const prerequisiteDetails = useMemo(() => {
    if (!course || !Array.isArray(course.prerequisite_courses)) return [];
    return course.prerequisite_courses.map((pCode) => {
      const clean = pCode.trim().toUpperCase();
      return (
        courseMap[clean] || {
          code: clean,
          title: clean,
          credit_hours: 3,
          subject_type: null,
        }
      );
    });
  }, [course, courseMap]);

  // Courses unlocked by this course (post-requisites)
  const unlockedCourses = useMemo(() => {
    if (!course) return [];
    const targetCode = course.code.trim().toUpperCase();
    return allCourses.filter((c) =>
      (c.prerequisite_courses || []).some((p) => p.trim().toUpperCase() === targetCode)
    );
  }, [course, allCourses]);

  // Curriculum associations (Institutes general_courses, Degrees core courses, Majors courses)
  const associations = useMemo(() => {
    if (!course) return { generalInstitutes: [], coreDegrees: [], majorTracks: [] };
    const targetCode = course.code.trim().toUpperCase();

    const generalInstitutes = institutes.filter((inst) =>
      (inst.general_courses || []).some((gc) => gc.trim().toUpperCase() === targetCode)
    );
    const coreDegrees = degrees.filter((deg) =>
      (deg.courses || []).some((dc) => dc.trim().toUpperCase() === targetCode)
    );
    const majorTracks = majors.filter((maj) =>
      (maj.courses || []).some((mc) => mc.trim().toUpperCase() === targetCode)
    );

    return { generalInstitutes, coreDegrees, majorTracks };
  }, [course, institutes, degrees, majors]);

  // Student's status on this specific course & its prerequisites
  const studentCourseStatus = useMemo(() => {
    if (!studentProgress || !course) return null;
    const targetCode = course.code.trim().toUpperCase();
    const allTracked = [
      ...(studentProgress.general_progress?.courses || []),
      ...(studentProgress.core_progress?.courses || []),
      ...(studentProgress.major_progress?.courses || []),
      ...(studentProgress.elective_progress?.courses || []),
    ];
    return allTracked.find((item) => item.code.trim().toUpperCase() === targetCode) || null;
  }, [studentProgress, course]);

  const completedSet = useMemo(() => {
    if (!studentProgress) return new Set();
    const allTracked = [
      ...(studentProgress.general_progress?.courses || []),
      ...(studentProgress.core_progress?.courses || []),
      ...(studentProgress.major_progress?.courses || []),
      ...(studentProgress.elective_progress?.courses || []),
    ];
    return new Set(
      allTracked
        .filter((item) => item.status === 'completed')
        .map((item) => item.code.trim().toUpperCase())
    );
  }, [studentProgress]);

  const getInstituteName = (instId) => {
    const found = institutes.find((i) => i.id === instId);
    return found ? found.name : `Institute #${instId}`;
  };

  const getDegreeName = (degId) => {
    const found = degrees.find((d) => d.id === degId);
    return found ? found.name : `Degree #${degId}`;
  };

  const buildCourseLink = (targetCode) => {
    const base = `/courses/${encodeURIComponent(targetCode)}`;
    return activeStudentId ? `${base}?studentId=${activeStudentId}` : base;
  };

  const normalSemLabel =
    course?.normal_semester_eligibility === 'winter'
      ? 'Winter Semester Only'
      : course?.normal_semester_eligibility === 'spring'
      ? 'Spring Semester Only'
      : course?.normal_semester_eligibility === 'none'
      ? 'None (Neither Winter nor Spring)'
      : 'Winter & Spring Semesters (Both)';

  return (
    <div className="page-container" style={{ minHeight: '100vh', background: '#f4f8f5' }}>
      <Navbar />

      <main className="content-wrap" style={{ maxWidth: '1040px', padding: '28px 24px 72px 24px' }}>
        {/* Top Back Navigation Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '20px',
        }}>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn-secondary-pill"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 18px',
              fontSize: '13.5px',
              fontWeight: 700,
            }}
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link
              to="/dashboard"
              className="btn-secondary-pill"
              style={{ padding: '8px 16px', fontSize: '13px' }}
            >
              Dashboard
            </Link>
            <Link
              to="/recommendations"
              className="btn-primary-pill"
              style={{ padding: '8px 16px', fontSize: '13px' }}
            >
              Recommendations
            </Link>
          </div>
        </div>

        {loading && (
          <div style={{
            textAlign: 'center',
            padding: '70px 24px',
            background: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e1ebe4',
          }}>
            <div style={{ fontSize: '18px', fontWeight: 700, color: '#1a4731', marginBottom: '6px' }}>
              Loading Course Details...
            </div>
            <p style={{ fontSize: '14px', color: '#6b7280' }}>
              Fetching curriculum details, prerequisites, and eligibility rules...
            </p>
          </div>
        )}

        {error && !loading && (
          <div className="alert-error" style={{ marginBottom: '24px' }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {course && !loading && (
          <>
            {/* ============================================================== */}
            {/* 1. HERO COURSE BANNER */}
            {/* ============================================================== */}
            <div style={{
              background: 'linear-gradient(135deg, #1a4731 0%, #245e42 100%)',
              borderRadius: '20px',
              padding: '32px',
              color: '#ffffff',
              marginBottom: '24px',
              boxShadow: '0 14px 28px -8px rgba(26, 71, 49, 0.25)',
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '20px',
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <span style={{
                      background: '#ffffff',
                      color: '#1a4731',
                      padding: '6px 14px',
                      borderRadius: '10px',
                      fontSize: '16px',
                      fontWeight: 900,
                      letterSpacing: '0.02em',
                    }}>
                      {course.code}
                    </span>

                    <span style={{
                      background: 'rgba(255, 255, 255, 0.16)',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      color: '#ffffff',
                      padding: '5px 12px',
                      borderRadius: '9999px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}>
                      {course.credit_hours} Credit Hours
                    </span>

                    {course.subject_type && (
                      <span style={{
                        background: 'rgba(214, 104, 56, 0.92)',
                        color: '#ffffff',
                        padding: '5px 12px',
                        borderRadius: '9999px',
                        fontSize: '12.5px',
                        fontWeight: 700,
                      }}>
                        {course.subject_type}
                      </span>
                    )}
                  </div>

                  <h1 style={{ fontSize: '28px', fontWeight: 800, color: '#ffffff', margin: '0 0 8px 0', lineHeight: 1.25 }}>
                    {course.title}
                  </h1>

                  <p style={{ fontSize: '14.5px', color: '#d1e6d9', maxWidth: '680px', lineHeight: 1.55, margin: 0 }}>
                    {course.description ||
                      `Official ${course.credit_hours}-credit hour course (${course.code}) in ${course.subject_type || 'the university catalog'}.`}
                  </p>
                </div>

                {/* Student Status Box inside Hero (if student context available) */}
                {studentProgress && (
                  <div style={{
                    background: 'rgba(255, 255, 255, 0.13)',
                    border: '1.5px solid rgba(255, 255, 255, 0.25)',
                    borderRadius: '14px',
                    padding: '16px 20px',
                    minWidth: '230px',
                  }}>
                    <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#cfe3d7', fontWeight: 700, marginBottom: '6px' }}>
                      Status for {studentProgress.student_name}
                    </div>

                    {studentCourseStatus?.status === 'completed' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#86efac', fontWeight: 800, fontSize: '16px' }}>
                        <CheckCircle2 size={20} />
                        <span>Completed ({studentCourseStatus.grade})</span>
                      </div>
                    ) : studentCourseStatus?.status === 'failed' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fca5a5', fontWeight: 800, fontSize: '16px' }}>
                        <XCircle size={20} />
                        <span>Failed ({studentCourseStatus.grade})</span>
                      </div>
                    ) : studentCourseStatus?.status === 'prerequisites_undone' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fde68a', fontWeight: 800, fontSize: '16px' }}>
                        <Lock size={19} />
                        <span>Prerequisites Undone</span>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ffffff', fontWeight: 800, fontSize: '16px' }}>
                        <CircleDot size={19} />
                        <span>
                          {prerequisiteDetails.every((p) => completedSet.has(p.code))
                            ? 'Ready to Take'
                            : 'Prerequisites Pending'}
                        </span>
                      </div>
                    )}

                    {studentCourseStatus?.semester && (
                      <div style={{ fontSize: '12px', color: '#e8f3ed', marginTop: '4px' }}>
                        Semester: <strong>{studentCourseStatus.semester}</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* ============================================================== */}
            {/* 2. COURSE ATTRIBUTES & ELIGIBILITY TILES */}
            {/* ============================================================== */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '16px',
              marginBottom: '24px',
            }}>
              <div style={{
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #e1ebe4',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
              }}>
                <div style={{ padding: '10px', borderRadius: '12px', background: '#eaf4ee', color: '#1a4731' }}>
                  <Award size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                    Credit Weight
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                    {course.credit_hours} Credit Hours
                  </div>
                </div>
              </div>

              <div style={{
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #e1ebe4',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
              }}>
                <div style={{ padding: '10px', borderRadius: '12px', background: '#e0f2fe', color: '#0369a1' }}>
                  <Calendar size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                    Normal Semester Eligibility
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0369a1' }}>
                    {normalSemLabel}
                  </div>
                </div>
              </div>

              <div style={{
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #e1ebe4',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
              }}>
                <div style={{
                  padding: '10px',
                  borderRadius: '12px',
                  background: course.summer_eligibility ? '#fff7ed' : '#fef2f2',
                  color: course.summer_eligibility ? '#d66838' : '#b91c1c',
                }}>
                  <SunMedium size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                    Summer Eligibility
                  </div>
                  <div style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: course.summer_eligibility ? '#15803d' : '#b91c1c',
                  }}>
                    {course.summer_eligibility ? 'Eligible for Summer' : 'Not Available in Summer'}
                  </div>
                </div>
              </div>

              <div style={{
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #e1ebe4',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
              }}>
                <div style={{ padding: '10px', borderRadius: '12px', background: '#f3e8ff', color: '#6b21a8' }}>
                  <BookOpen size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                    Subject Discipline
                  </div>
                  <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#6b21a8' }}>
                    {course.subject_type || 'General Academic'}
                  </div>
                </div>
              </div>
            </div>

            {/* ============================================================== */}
            {/* 3. DESCRIPTION & CURRICULUM PLACEMENT CARD */}
            {/* ============================================================== */}
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e1ebe4',
              padding: '26px',
              marginBottom: '24px',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <div style={{ padding: '8px', background: '#eaf4ee', borderRadius: '10px', color: '#1a4731' }}>
                  <FileText size={19} />
                </div>
                <h2 style={{ fontSize: '18.5px', fontWeight: 800, color: '#111827', margin: 0 }}>
                  Course Description & Curriculum Placement
                </h2>
              </div>

              <p style={{
                fontSize: '14.5px',
                color: '#374151',
                lineHeight: 1.65,
                padding: '14px 18px',
                background: '#f8faf9',
                borderRadius: '12px',
                border: '1px solid #edf2ee',
                marginBottom: '18px',
              }}>
                {course.description ||
                  `${course.code} (${course.title}) is a ${course.credit_hours}-credit hour course under ${course.subject_type || 'the academic catalog'}.`}
              </p>

              {/* Where this course belongs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Program & Curriculum Associations
                </div>

                {associations.generalInstitutes.length === 0 &&
                associations.coreDegrees.length === 0 &&
                associations.majorTracks.length === 0 ? (
                  <div style={{ fontSize: '13.5px', color: '#6b7280' }}>
                    General University Catalog Course
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {associations.generalInstitutes.map((inst) => (
                      <span
                        key={`inst-${inst.id}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '10px',
                          background: '#e0f2fe',
                          color: '#0369a1',
                          fontSize: '13px',
                          fontWeight: 700,
                        }}
                      >
                        <Building2 size={14} />
                        <span>General Course: {inst.name}</span>
                      </span>
                    ))}

                    {associations.coreDegrees.map((deg) => (
                      <span
                        key={`deg-${deg.id}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '10px',
                          background: '#eaf4ee',
                          color: '#1a4731',
                          fontSize: '13px',
                          fontWeight: 700,
                        }}
                      >
                        <GraduationCap size={15} />
                        <span>Core Degree: {deg.name} ({getInstituteName(deg.institute_id)})</span>
                      </span>
                    ))}

                    {associations.majorTracks.map((maj) => (
                      <span
                        key={`maj-${maj.id}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '10px',
                          background: '#fef3c7',
                          color: '#92400e',
                          fontSize: '13px',
                          fontWeight: 700,
                        }}
                      >
                        <Layers size={14} />
                        <span>Major Track: {maj.name} ({getDegreeName(maj.degree_id)})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* ============================================================== */}
            {/* 4. PREREQUISITES & UNLOCKED COURSES SPLIT GRID */}
            {/* ============================================================== */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
              gap: '22px',
            }}>
              {/* LEFT: REQUIRED PREREQUISITES */}
              <div style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e1ebe4',
                padding: '24px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ padding: '8px', background: '#fef3c7', borderRadius: '10px', color: '#92400e' }}>
                      <Lock size={19} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '17.5px', fontWeight: 800, color: '#111827', margin: 0 }}>
                        Required Prerequisites ({prerequisiteDetails.length})
                      </h3>
                      <p style={{ fontSize: '12.5px', color: '#6b7280', margin: 0 }}>
                        Courses that must be completed before taking {course.code}.
                      </p>
                    </div>
                  </div>
                </div>

                {prerequisiteDetails.length === 0 ? (
                  <div style={{
                    padding: '24px',
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: '12px',
                    textAlign: 'center',
                    color: '#166534',
                    fontSize: '13.5px',
                    fontWeight: 600,
                  }}>
                    ✓ No prerequisites required — this is an entry-level course.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {prerequisiteDetails.map((prereq) => {
                      const isDone = completedSet.has(prereq.code.trim().toUpperCase());
                      return (
                        <div
                          key={prereq.code}
                          style={{
                            padding: '14px 16px',
                            borderRadius: '12px',
                            border: `1px solid ${studentProgress ? (isDone ? '#86efac' : '#fecaca') : '#e1ebe4'}`,
                            background: studentProgress ? (isDone ? '#f8fef9' : '#fffafa') : '#f8faf9',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
                              <span style={{ fontWeight: 800, fontSize: '14.5px', color: '#111827' }}>
                                {prereq.code}
                              </span>
                              <span style={{ fontSize: '11.5px', color: '#6b7280', fontWeight: 600 }}>
                                ({prereq.credit_hours} Cr)
                              </span>
                              {studentProgress && (
                                <span style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '9999px',
                                  background: isDone ? '#dcfce7' : '#fee2e2',
                                  color: isDone ? '#166534' : '#991b1b',
                                }}>
                                  {isDone ? '✓ Completed' : '✕ Undone'}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '13px', color: '#374151', fontWeight: 500 }}>
                              {prereq.title}
                            </div>
                          </div>

                          <Link
                            to={buildCourseLink(prereq.code)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '6px 12px',
                              borderRadius: '8px',
                              background: '#eaf4ee',
                              color: '#1a4731',
                              fontSize: '12px',
                              fontWeight: 700,
                              flexShrink: 0,
                            }}
                          >
                            <span>Details</span>
                            <ArrowRight size={13} />
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* RIGHT: COURSES UNLOCKED BY THIS COURSE */}
              <div style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e1ebe4',
                padding: '24px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                  <div style={{ padding: '8px', background: '#eaf4ee', borderRadius: '10px', color: '#1a4731' }}>
                    <GitBranch size={19} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '17.5px', fontWeight: 800, color: '#111827', margin: 0 }}>
                      Unlocks Courses ({unlockedCourses.length})
                    </h3>
                    <p style={{ fontSize: '12.5px', color: '#6b7280', margin: 0 }}>
                      Courses that require {course.code} as a prerequisite.
                    </p>
                  </div>
                </div>

                {unlockedCourses.length === 0 ? (
                  <div style={{
                    padding: '24px',
                    background: '#f8faf9',
                    border: '1px solid #e1ebe4',
                    borderRadius: '12px',
                    textAlign: 'center',
                    color: '#6b7280',
                    fontSize: '13.5px',
                  }}>
                    No downstream courses depend on {course.code} as a direct prerequisite.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {unlockedCourses.map((dep) => (
                      <div
                        key={dep.code}
                        style={{
                          padding: '14px 16px',
                          borderRadius: '12px',
                          border: '1px solid #e1ebe4',
                          background: '#f8faf9',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
                            <span style={{ fontWeight: 800, fontSize: '14.5px', color: '#1a4731' }}>
                              {dep.code}
                            </span>
                            <span style={{ fontSize: '11.5px', color: '#6b7280', fontWeight: 600 }}>
                              ({dep.credit_hours} Cr)
                            </span>
                          </div>
                          <div style={{ fontSize: '13px', color: '#374151', fontWeight: 500 }}>
                            {dep.title}
                          </div>
                        </div>

                        <Link
                          to={buildCourseLink(dep.code)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            background: '#1a4731',
                            color: '#ffffff',
                            fontSize: '12px',
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          <span>Details</span>
                          <ArrowRight size={13} />
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
