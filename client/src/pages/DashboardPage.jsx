import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import api from '../services/api';
import {
  GraduationCap,
  Award,
  BookOpen,
  CheckCircle2,
  XCircle,
  Lock,
  CircleDot,
  Sparkles,
  Search,
  AlertCircle,
  AlertTriangle,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Layers,
  TrendingUp,
  Calendar,
  Edit2,
  Trash2,
  Clock,
  Check,
  X
} from 'lucide-react';

function parseSemesterSortKey(sem) {
  const m = String(sem || '').trim().match(/^(.*?)\s*(\d{4})$/i);
  if (!m) return [0, 0];
  const name = m[1].trim().toLowerCase();
  const year = parseInt(m[2], 10) || 0;
  if (name.includes('summer round 1')) return [year, 2];
  if (name.includes('summer round 2')) return [year, 3];
  if (name.includes('spring') || name.includes('summer')) return [year, 1];
  if (name.includes('winter')) return [year, 4];
  return [year, 0];
}

function splitSemesterString(sem, fallbackSem = 'Winter 2026') {
  const target = String(sem || fallbackSem || 'Winter 2026').trim();
  const m = target.match(/^(.*?)\s*(\d{4})$/i);
  if (!m) {
    return { type: 'Winter', year: String(new Date().getFullYear()) };
  }
  const rawType = m[1].trim().toLowerCase();
  let type = 'Winter';
  if (rawType.includes('summer round 1')) type = 'Summer round 1';
  else if (rawType.includes('summer round 2')) type = 'Summer round 2';
  else if (rawType.includes('spring')) type = 'Spring';
  return { type, year: m[2] };
}

function ProgressBar({ percentage, color = '#1a4731', bg = '#e6f0ea', height = '12px' }) {
  const safePct = Math.min(100, Math.max(0, Number(percentage) || 0));
  return (
    <div style={{
      width: '100%',
      height,
      background: bg,
      borderRadius: '9999px',
      overflow: 'hidden',
      position: 'relative',
    }}>
      <div
        style={{
          width: `${safePct}%`,
          height: '100%',
          background: color,
          borderRadius: '9999px',
          transition: 'width 0.45s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      />
    </div>
  );
}

function CourseStatusCard({ course, studentId }) {
  const isCompleted = course.status === 'completed';
  const isFailed = course.status === 'failed';
  const isPrereqUndone = course.status === 'prerequisites_undone';
  const detailsUrl = `/courses/${encodeURIComponent(course.code)}${studentId ? `?studentId=${studentId}` : ''}`;

  const borderColor = isCompleted
    ? '#86efac'
    : isFailed
      ? '#fca5a5'
      : isPrereqUndone
        ? '#fcd34d'
        : '#d5e3da';

  const accentColor = isCompleted
    ? '#15803d'
    : isFailed
      ? '#b91c1c'
      : isPrereqUndone
        ? '#b45309'
        : '#475569';

  const cardBg = isCompleted
    ? '#f8fef9'
    : isFailed
      ? '#fffafa'
      : isPrereqUndone
        ? '#fffdf7'
        : '#ffffff';

  return (
    <div
      style={{
        background: cardBg,
        border: `1px solid ${borderColor}`,
        borderLeft: `4px solid ${accentColor}`,
        borderRadius: '12px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '10px',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
      }}
    >
      <div>
        {/* Top Row: Code & Status Badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              fontSize: '14.5px',
              fontWeight: 800,
              color: '#111827',
              letterSpacing: '0.01em'
            }}>
              {course.code}
            </span>
            <span style={{
              fontSize: '11.5px',
              fontWeight: 600,
              color: '#6b7280',
              background: '#f3f4f6',
              padding: '2px 7px',
              borderRadius: '6px'
            }}>
              {course.credit_hours} Cr
            </span>
          </div>

          {/* Status Pill */}
          {isCompleted && (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 9px',
              borderRadius: '9999px',
              background: '#dcfce7',
              color: '#166534',
              fontSize: '11.5px',
              fontWeight: 700,
            }}>
              <CheckCircle2 size={13} />
              <span>Completed {course.grade ? `(${course.grade})` : ''}</span>
            </span>
          )}

          {isFailed && (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 9px',
              borderRadius: '9999px',
              background: '#fee2e2',
              color: '#991b1b',
              fontSize: '11.5px',
              fontWeight: 700,
            }}>
              <XCircle size={13} />
              <span>Failed ({course.grade || 'F'})</span>
            </span>
          )}

          {isPrereqUndone && (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 9px',
              borderRadius: '9999px',
              background: '#fef3c7',
              color: '#92400e',
              fontSize: '11.5px',
              fontWeight: 700,
            }}>
              <Lock size={12} />
              <span>Prereqs Undone</span>
            </span>
          )}

          {!isCompleted && !isFailed && !isPrereqUndone && (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 9px',
              borderRadius: '9999px',
              background: '#f1f5f9',
              color: '#475569',
              fontSize: '11.5px',
              fontWeight: 700,
            }}>
              <CircleDot size={12} />
              <span>Undone (Ready)</span>
            </span>
          )}
        </div>

        {/* Course Title & Details Button */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '4px' }}>
          <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#1f2937', lineHeight: 1.35 }}>
            {course.title}
          </div>
          <Link
            to={detailsUrl}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              background: '#eaf4ee',
              color: '#1a4731',
              fontSize: '11.5px',
              fontWeight: 700,
              flexShrink: 0,
              border: '1px solid #cce3d6',
            }}
          >
            Details &rarr;
          </Link>
        </div>
      </div>

      {/* Footer Info: Semester or Prerequisites */}
      <div style={{
        borderTop: '1px solid #edf2ee',
        paddingTop: '8px',
        display: 'flex',
        flexDirection: 'column',
        gap: '5px',
        fontSize: '11.5px',
      }}>
        {course.semester && (
          <div style={{ color: '#4b5563', display: 'flex', justifyContent: 'space-between' }}>
            <span>Semester Taken: <strong>{course.semester}</strong></span>
            {isFailed && (
              <span style={{ color: '#b91c1c', fontWeight: 600 }}>
                0% added to bar
              </span>
            )}
          </div>
        )}

        {course.prerequisites && course.prerequisites.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <span style={{ color: '#6b7280', fontWeight: 600 }}>Prereqs:</span>
            {course.prerequisites.map((prereq) => {
              const isMissing = (course.missing_prerequisites || []).includes(prereq);
              return (
                <span
                  key={prereq}
                  style={{
                    padding: '1px 6px',
                    borderRadius: '4px',
                    fontWeight: 700,
                    fontSize: '11px',
                    background: isMissing ? '#fee2e2' : '#dcfce7',
                    color: isMissing ? '#991b1b' : '#166534',
                    border: `1px solid ${isMissing ? '#fecaca' : '#bbf7d0'}`,
                  }}
                  title={isMissing ? 'Prerequisite not completed yet' : 'Prerequisite completed'}
                >
                  {isMissing ? `✕ ${prereq} (Undone)` : `✓ ${prereq}`}
                </span>
              );
            })}
          </div>
        ) : (
          !course.semester && (
            <span style={{ color: '#9ca3af' }}>No prerequisites required</span>
          )
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Section filters
  const [generalFilter, setGeneralFilter] = useState('all');
  const [coreFilter, setCoreFilter] = useState('all');
  const [majorFilter, setMajorFilter] = useState('all');

  // Currently Taking Courses states
  const [currentCoursesData, setCurrentCoursesData] = useState(null);
  const [isEditingCurrentCourses, setIsEditingCurrentCourses] = useState(false);
  const [editCurrentSemType, setEditCurrentSemType] = useState('Winter');
  const [editCurrentSemYear, setEditCurrentSemYear] = useState(String(new Date().getFullYear()));
  const [editSelectedCourses, setEditSelectedCourses] = useState([]);
  const [currentCourseSearch, setCurrentCourseSearch] = useState('');
  const [currentCourseCategoryFilter, setCurrentCourseCategoryFilter] = useState('all');
  const [hideCompletedInPicker, setHideCompletedInPicker] = useState(true);
  const [savingCurrentCourses, setSavingCurrentCourses] = useState(false);
  const [currentCoursesError, setCurrentCoursesError] = useState('');
  const [currentCoursesSuccess, setCurrentCoursesSuccess] = useState('');

  // Initial load of user / students
  useEffect(() => {
    async function loadInitial() {
      setLoading(true);
      setError('');
      try {
        if (user?.role === 'student') {
          setSelectedStudentId(user.id);
        } else {
          const instId = user?.institution_id ?? null;
          const studentList = await api.students.list(0, 100, instId);
          const scopedList = instId
            ? (studentList || []).filter((s) => Number(s.institution_id) === Number(instId))
            : (studentList || []);
          setStudents(scopedList);
          if (scopedList.length > 0) {
            setSelectedStudentId(scopedList[0].id);
          } else {
            setSelectedStudentId(null);
            setProgressData(null);
          }
        }
      } catch (err) {
        setError(err.message || 'Failed to load student information.');
      } finally {
        setLoading(false);
      }
    }
    loadInitial();
  }, [user]);

  // Fetch Academic Progress, Risk, and Current Courses whenever selectedStudentId changes
  useEffect(() => {
    async function fetchProgress() {
      if (!selectedStudentId) return;
      setLoading(true);
      setError('');
      setIsEditingCurrentCourses(false);
      setCurrentCoursesError('');
      setCurrentCoursesSuccess('');
      try {
        const [data, currData] = await Promise.all([
          api.students.getRisk(selectedStudentId),
          api.currentCourses.getByStudent(selectedStudentId).catch(() => null),
        ]);
        setProgressData(data);
        setCurrentCoursesData(currData);
      } catch (err) {
        setError(err.message || 'Failed to load academic progress and risk analysis.');
        setProgressData(null);
      } finally {
        setLoading(false);
      }
    }
    fetchProgress();
  }, [selectedStudentId]);

  const openEditCurrentCourses = () => {
    const initialSem = currentCoursesData?.semester || currentCoursesData?.suggested_semester || 'Winter 2026';
    const { type, year } = splitSemesterString(initialSem);
    setEditCurrentSemType(type);
    setEditCurrentSemYear(year);
    setEditSelectedCourses(Array.isArray(currentCoursesData?.courses) ? [...currentCoursesData.courses] : []);
    setCurrentCourseSearch('');
    setCurrentCourseCategoryFilter('all');
    setCurrentCoursesError('');
    setCurrentCoursesSuccess('');
    setIsEditingCurrentCourses(true);
  };

  const toggleEditCurrentCourse = (code) => {
    setEditSelectedCourses((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const candidateCurrentSemester = `${editCurrentSemType} ${String(editCurrentSemYear || '').trim()}`.trim();
  const latestTranscriptSemester = currentCoursesData?.latest_transcript_semester || null;
  const isSemesterBeforeTranscript = (() => {
    if (!latestTranscriptSemester || !candidateCurrentSemester) return false;
    const candKey = parseSemesterSortKey(candidateCurrentSemester);
    const latKey = parseSemesterSortKey(latestTranscriptSemester);
    if (candKey[0] === 0 || latKey[0] === 0) return false;
    return candKey[0] < latKey[0] || (candKey[0] === latKey[0] && candKey[1] < latKey[1]);
  })();

  const handleSaveCurrentCourses = async (e) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    setCurrentCoursesError('');
    setCurrentCoursesSuccess('');

    if (editSelectedCourses.length > 0 && (!editCurrentSemYear.trim() || !/^\d{4}$/.test(editCurrentSemYear.trim()))) {
      setCurrentCoursesError('Please enter a valid 4-digit year for the semester.');
      return;
    }
    if (isSemesterBeforeTranscript) {
      setCurrentCoursesError(
        `The semester of current courses (${candidateCurrentSemester}) cannot be earlier than the latest semester in your transcript (${latestTranscriptSemester}).`
      );
      return;
    }

    setSavingCurrentCourses(true);
    try {
      const updated = await api.currentCourses.updateByStudent(selectedStudentId, {
        semester: editSelectedCourses.length > 0 || editCurrentSemYear.trim() ? candidateCurrentSemester : null,
        courses: editSelectedCourses,
      });
      setCurrentCoursesData(updated);
      setIsEditingCurrentCourses(false);
      setCurrentCoursesSuccess(
        updated.courses.length > 0
          ? `Saved ${updated.courses.length} course(s) for ${updated.semester}.`
          : 'Current courses list cleared.'
      );
    } catch (err) {
      setCurrentCoursesError(err.message || 'Failed to save current courses.');
    } finally {
      setSavingCurrentCourses(false);
    }
  };

  const handleClearCurrentCourses = async () => {
    if (!selectedStudentId) return;
    setSavingCurrentCourses(true);
    setCurrentCoursesError('');
    setCurrentCoursesSuccess('');
    try {
      const updated = await api.currentCourses.clearByStudent(selectedStudentId);
      setCurrentCoursesData(updated);
      setIsEditingCurrentCourses(false);
      setCurrentCoursesSuccess('Current courses list cleared.');
    } catch (err) {
      setCurrentCoursesError(err.message || 'Failed to clear current courses.');
    } finally {
      setSavingCurrentCourses(false);
    }
  };

  const filteredStudents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const generalProgress = progressData?.general_progress || {
    total_courses: 0,
    completed_courses: 0,
    failed_courses: 0,
    prerequisites_undone_courses: 0,
    undone_courses: 0,
    total_credit_hours: 0,
    completed_credit_hours: 0,
    completion_percentage: 0,
    courses: [],
  };

  const coreProgress = progressData?.core_progress || {
    total_courses: 0,
    completed_courses: 0,
    failed_courses: 0,
    prerequisites_undone_courses: 0,
    undone_courses: 0,
    total_credit_hours: 0,
    completed_credit_hours: 0,
    completion_percentage: 0,
    courses: [],
  };

  const majorProgress = progressData?.major_progress || {
    total_courses: 0,
    completed_courses: 0,
    failed_courses: 0,
    prerequisites_undone_courses: 0,
    undone_courses: 0,
    total_credit_hours: 0,
    completed_credit_hours: 0,
    completion_percentage: 0,
    courses: [],
  };

  const electiveProgress = progressData?.elective_progress || {
    required_count: progressData?.elective_count || 4,
    elective_credit_hours: progressData?.elective_credit_hours || 12,
    total_required_credit_hours: progressData?.elective_total_credit_hours || 48,
    taken_count: 0,
    completed_count: 0,
    failed_count: 0,
    completed_credit_hours: 0,
    completion_percentage: 0,
    courses: [],
  };

  const filterCourses = (courses, filterVal) => {
    if (!courses) return [];
    if (filterVal === 'all') return courses;
    return courses.filter((c) => c.status === filterVal);
  };

  const filteredGeneralCourses = filterCourses(generalProgress.courses, generalFilter);
  const filteredCoreCourses = filterCourses(coreProgress.courses, coreFilter);
  const filteredMajorCourses = filterCourses(majorProgress.courses, majorFilter);

  const riskLevel = progressData?.risk || 'high';
  const riskTheme =
    riskLevel === 'low'
      ? {
        bg: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
        border: '#86efac',
        text: '#166534',
        badgeBg: '#15803d',
        icon: <ShieldCheck size={24} color="#15803d" />,
        label: 'Low Academic Risk',
        desc: 'Comfortable semester workload with sufficient regular semester capacity to graduate on time.',
      }
      : riskLevel === 'medium'
        ? {
          bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
          border: '#fcd34d',
          text: '#92400e',
          badgeBg: '#d97706',
          icon: <AlertTriangle size={24} color="#d97706" />,
          label: 'Medium Academic Risk',
          desc: 'Standard-to-full regular semester workload required. Passing all courses each semester is essential.',
        }
        : {
          bg: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
          border: '#fca5a5',
          text: '#991b1b',
          badgeBg: '#dc2626',
          icon: <ShieldAlert size={24} color="#dc2626" />,
          label: 'High Academic Risk',
          desc: 'Remaining credits exceed normal regular semester capacity. Summer enrollment or extended timeline may be needed.',
        };

  return (
    <div className="page-container" style={{ minHeight: '100vh', background: '#f4f8f5' }}>
      <Navbar />

      <main className="content-wrap" style={{ padding: '28px 24px 64px 24px' }}>
        {/* Admin Quick Jump Banner */}
        {user?.role === 'admin' && (
          <div style={{
            background: '#1a4731',
            color: '#ffffff',
            padding: '14px 20px',
            borderRadius: '12px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Shield size={20} />
              <span style={{ fontSize: '14px', fontWeight: 600 }}>
                Viewing Student Academic Progress & Risk Dashboard as Administrator.
              </span>
            </div>
            <Link
              to="/admin"
              className="btn-primary-pill"
              style={{
                background: '#ffffff',
                color: '#1a4731',
                padding: '6px 16px',
                fontSize: '13px',
                fontWeight: 700
              }}
            >
              Go to Admin Management Portal &rarr;
            </Link>
          </div>
        )}

        {/* Advisor / Admin Student Selector Bar */}
        {user?.role !== 'student' && (
          <div style={{
            background: '#ffffff',
            padding: '18px 24px',
            borderRadius: '14px',
            border: '1px solid #e1ebe4',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ padding: '8px', background: '#eaf4ee', borderRadius: '8px', color: '#1a4731' }}>
                <Search size={18} />
              </div>
              <input
                type="text"
                placeholder="Search students by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  padding: '8px 14px',
                  border: '1px solid #d3dfd8',
                  borderRadius: '8px',
                  width: '260px',
                  outline: 'none',
                  fontSize: '14px',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#374151' }}>Inspecting Student:</span>
              <select
                className="form-select"
                style={{ width: 'auto', minWidth: '230px', padding: '8px 36px 8px 12px', fontSize: '13.5px' }}
                value={selectedStudentId || ''}
                onChange={(e) => setSelectedStudentId(Number(e.target.value))}
              >
                {filteredStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.email})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div style={{
            textAlign: 'center',
            padding: '60px 20px',
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e1ebe4',
            color: '#4b5563'
          }}>
            <div style={{ fontSize: '18px', fontWeight: 700, color: '#1a4731', marginBottom: '6px' }}>
              Loading Academic Progress & Risk Profile...
            </div>
            <p style={{ fontSize: '14px' }}>Analyzing transcript grades, prerequisites, and degree requirements...</p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="alert-error" style={{ marginBottom: '24px' }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* Empty State if Advisor/Admin's Institute has no students */}
        {user?.role !== 'student' && !loading && !error && students.length === 0 && (
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e1ebe4',
            padding: '48px 24px',
            textAlign: 'center',
            color: '#4b5563',
          }}>
            <GraduationCap size={36} color="#1a4731" style={{ margin: '0 auto 12px auto' }} />
            <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#111827', marginBottom: '6px' }}>
              No Students Found in Your Institute
            </h2>
            <p style={{ fontSize: '14px', color: '#6b7280' }}>
              There are currently no students enrolled in your assigned institute.
            </p>
          </div>
        )}

        {progressData && !loading && (
          <>
            {/* ============================================================== */}
            {/* 1. STUDENT HERO HEADER CARD */}
            {/* ============================================================== */}
            <div style={{
              background: 'linear-gradient(135deg, #1a4731 0%, #235c40 100%)',
              borderRadius: '18px',
              padding: '28px 32px',
              color: '#ffffff',
              marginBottom: '24px',
              boxShadow: '0 12px 24px -6px rgba(26, 71, 49, 0.22)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '20px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
                <div style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '16px',
                  background: 'rgba(255, 255, 255, 0.14)',
                  border: '1.5px solid rgba(255, 255, 255, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '22px',
                  fontWeight: 800,
                  color: '#ffffff',
                }}>
                  {(progressData.student_name || 'S')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#ffffff', margin: 0 }}>
                      {progressData.student_name}
                    </h1>
                    <span style={{
                      background: 'rgba(255, 255, 255, 0.16)',
                      padding: '4px 12px',
                      borderRadius: '9999px',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#e8f3ed'
                    }}>
                      {progressData.institution_name || 'University Institute'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '13.5px', color: '#d1e6d9' }}>
                    <span>
                      <strong style={{ color: '#ffffff' }}>Degree:</strong>{' '}
                      {progressData.degree_name || 'Undeclared'}
                      {user?.role === 'student' && (
                        <Link to="/profile" style={{ marginLeft: '6px', color: '#fde68a', textDecoration: 'underline', fontSize: '12px' }}>
                          (Edit)
                        </Link>
                      )}
                    </span>
                    <span>&bull;</span>
                    <span>
                      <strong style={{ color: '#ffffff' }}>Major:</strong>{' '}
                      {progressData.major_name || 'Undeclared'}
                      {user?.role === 'student' && (
                        <Link to="/profile" style={{ marginLeft: '6px', color: '#fde68a', textDecoration: 'underline', fontSize: '12px' }}>
                          (Edit)
                        </Link>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Metrics in Hero Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <div style={{
                  background: 'rgba(255, 255, 255, 0.12)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#cfe3d7', fontWeight: 600 }}>
                    Cumulative GPA
                  </div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#ffffff' }}>
                    {progressData.gpa !== null && progressData.gpa !== undefined ? Number(progressData.gpa).toFixed(2) : '0.00'}
                  </div>
                </div>

                <div style={{
                  background: 'rgba(255, 255, 255, 0.12)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#cfe3d7', fontWeight: 600 }}>
                    Enrolled / Target Grad
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff', marginTop: '3px' }}>
                    {progressData.semester_of_enrollment || 'N/A'} &rarr; {progressData.nominal_end_semester || 'N/A'}
                  </div>
                </div>

                <Link
                  to="/recommendations"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: '#d66838',
                    color: '#ffffff',
                    padding: '12px 20px',
                    borderRadius: '12px',
                    fontWeight: 700,
                    fontSize: '13.5px',
                    boxShadow: '0 4px 12px rgba(214, 104, 56, 0.35)'
                  }}
                >
                  <Sparkles size={16} />
                  <span>View Course Recommendations</span>
                </Link>
              </div>
            </div>

            {!progressData.degree_name ? (
              <div style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: '1.5px solid #fde68a',
                padding: '40px',
                textAlign: 'center',
                boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
              }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', color: '#92400e' }}>
                  <GraduationCap size={28} />
                </div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', marginBottom: '8px' }}>
                  Declare Your Degree to Track Academic Progress
                </h2>
                <p style={{ color: '#4b5563', maxWidth: '520px', margin: '0 auto 24px auto', fontSize: '14.5px', lineHeight: 1.6 }}>
                  Once you select your degree program in your profile, GradPath will calculate your overall degree completion bar, academic risk, core progress, major progress, and elective progress.
                </p>
                <Link to="/profile" className="btn-primary-pill" style={{ padding: '12px 28px', fontSize: '15px' }}>
                  <span>Choose Degree in Profile &rarr;</span>
                </Link>
              </div>
            ) : (
              <>
                {/* ============================================================== */}
                {/* 2. TOP ROW: DEGREE PROGRESS & ACADEMIC RISK ANALYSIS */}
                {/* ============================================================== */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
                  gap: '22px',
                  marginBottom: '28px',
                }}>
                  {/* CARD A: OVERALL DEGREE PROGRESS */}
                  <div style={{
                    background: '#ffffff',
                    borderRadius: '16px',
                    border: '1px solid #e1ebe4',
                    padding: '26px',
                    boxShadow: '0 4px 12px rgba(26, 71, 49, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                            <TrendingUp size={20} color="#1a4731" />
                            <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#111827' }}>
                              Overall Degree Progress
                            </h2>
                          </div>
                          <p style={{ fontSize: '13px', color: '#6b7280' }}>
                            Completed Credits / Total Credits Required
                          </p>
                        </div>

                        <div style={{
                          fontSize: '28px',
                          fontWeight: 900,
                          color: '#1a4731',
                          background: '#eaf4ee',
                          padding: '6px 14px',
                          borderRadius: '12px',
                        }}>
                          {progressData.completion_percentage}%
                        </div>
                      </div>

                      {/* Degree Completion Bar */}
                      <div style={{ marginBottom: '18px' }}>
                        <ProgressBar
                          percentage={progressData.completion_percentage}
                          color="linear-gradient(90deg, #1a4731 0%, #2e7d56 100%)"
                          bg="#e6f0ea"
                          height="16px"
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', fontWeight: 700, color: '#374151', marginTop: '8px' }}>
                          <span>{progressData.completed_credit_hours} Credits Completed</span>
                          <span>{progressData.total_required_credit_hours} Total Required Credits</span>
                        </div>
                      </div>
                    </div>

                    {/* Formula Breakdown Grid */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '10px',
                      background: '#f8faf9',
                      padding: '14px',
                      borderRadius: '12px',
                      border: '1px solid #edf2ee',
                    }}>
                      <div>
                        <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 700, textTransform: 'uppercase' }}>
                          Core + Major + General
                        </div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#111827', marginTop: '2px' }}>
                          {progressData.degree_major_credit_hours} Cr
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 700, textTransform: 'uppercase' }}>
                          Electives
                        </div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#111827', marginTop: '2px' }}>
                          {progressData.elective_total_credit_hours} Cr
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 700, textTransform: 'uppercase' }}>
                          Remaining Credits
                        </div>
                        <div style={{ fontSize: '16px', fontWeight: 800, color: '#d66838', marginTop: '2px' }}>
                          {progressData.remaining_credit_hours} Cr
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* CARD B: STUDENT ACADEMIC RISK ANALYSIS */}
                  <div style={{
                    background: riskTheme.bg,
                    borderRadius: '16px',
                    border: `1.5px solid ${riskTheme.border}`,
                    padding: '26px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {riskTheme.icon}
                          <div>
                            <div style={{ fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: riskTheme.text }}>
                              Student Risk Evaluation
                            </div>
                            <h2 style={{ fontSize: '22px', fontWeight: 900, color: riskTheme.text, margin: 0 }}>
                              {riskTheme.label}
                            </h2>
                          </div>
                        </div>

                        <span style={{
                          background: riskTheme.badgeBg,
                          color: '#ffffff',
                          padding: '6px 14px',
                          borderRadius: '9999px',
                          fontSize: '12.5px',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em'
                        }}>
                          {riskLevel}
                        </span>
                      </div>

                      <p style={{ fontSize: '13.5px', color: riskTheme.text, opacity: 0.92, marginBottom: '16px', lineHeight: 1.45 }}>
                        {riskTheme.desc}
                      </p>

                      {/* Capacity Load Bar */}
                      <div style={{ marginBottom: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: riskTheme.text, marginBottom: '6px' }}>
                          <span>Regular Capacity Workload Ratio</span>
                          <span>
                            {progressData.total_regular_capacity_credit_hours > 0
                              ? `${Math.round((progressData.risk_ratio || 0) * 100)}% (${progressData.remaining_credit_hours} / ${progressData.total_regular_capacity_credit_hours} Cr)`
                              : `${progressData.remaining_credit_hours} Cr remaining (0 regular sems left)`}
                          </span>
                        </div>
                        <ProgressBar
                          percentage={
                            progressData.total_regular_capacity_credit_hours > 0
                              ? Math.min(100, Math.round((progressData.risk_ratio || 0) * 100))
                              : 100
                          }
                          color={riskTheme.badgeBg}
                          bg="rgba(255,255,255,0.65)"
                          height="12px"
                        />
                      </div>
                    </div>

                    {/* Risk Formula Metrics */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '10px',
                      background: 'rgba(255, 255, 255, 0.72)',
                      padding: '14px',
                      borderRadius: '12px',
                      border: `1px solid ${riskTheme.border}`,
                    }}>
                      <div>
                        <div style={{ fontSize: '11px', color: '#4b5563', fontWeight: 700, textTransform: 'uppercase' }}>
                          Semesters Left
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: 800, color: '#111827', marginTop: '2px' }}>
                          {progressData.regular_semesters_remaining ?? 0} ({progressData.winter_semesters_remaining ?? 0}W + {progressData.spring_semesters_remaining ?? 0}S)
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '11px', color: '#4b5563', fontWeight: 700, textTransform: 'uppercase' }}>
                          Normal Sem Limit
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: 800, color: '#111827', marginTop: '2px' }}>
                          {progressData.normal_semester_credit_hours ?? 18} Cr / sem
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '11px', color: '#4b5563', fontWeight: 700, textTransform: 'uppercase' }}>
                          Regular Capacity
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: 800, color: '#111827', marginTop: '2px' }}>
                          {progressData.total_regular_capacity_credit_hours ?? 0} Cr
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ============================================================== */}
                {/* 2b. SECTION: CURRENTLY TAKING COURSES */}
                {/* ============================================================== */}
                <section style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #d5e3da',
                  padding: '26px',
                  marginBottom: '26px',
                  boxShadow: '0 2px 10px rgba(26, 71, 49, 0.04)',
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '16px',
                    marginBottom: '16px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ padding: '10px', background: '#ecfdf5', borderRadius: '12px', color: '#047857' }}>
                        <Clock size={22} />
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', margin: 0 }}>
                            Currently Taking Courses
                          </h3>
                          {currentCoursesData?.semester && (currentCoursesData?.courses || []).length > 0 && (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '3px 10px',
                              borderRadius: '9999px',
                              background: '#d1fae5',
                              color: '#065f46',
                              fontSize: '12px',
                              fontWeight: 700,
                            }}>
                              <Calendar size={12} />
                              <span>{currentCoursesData.semester}</span>
                            </span>
                          )}
                        </div>
                        <p style={{ fontSize: '13px', color: '#6b7280', margin: '3px 0 0 0' }}>
                          Courses in progress this semester. Treated as passed prerequisites in Course Recommendations and cleared automatically when your transcript is updated.
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      {currentCoursesData && (currentCoursesData.courses || []).length > 0 && (
                        <div style={{ textAlign: 'right', marginRight: '6px' }}>
                          <div style={{ fontSize: '18px', fontWeight: 900, color: '#047857' }}>
                            {currentCoursesData.courses.length} Course{currentCoursesData.courses.length === 1 ? '' : 's'}
                          </div>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: '#4b5563' }}>
                            {currentCoursesData.total_credit_hours || 0} Credit Hours
                          </div>
                        </div>
                      )}

                      {user?.role === 'student' && !isEditingCurrentCourses && (
                        <>
                          {(currentCoursesData?.courses || []).length > 0 && (
                            <button
                              type="button"
                              onClick={handleClearCurrentCourses}
                              disabled={savingCurrentCourses}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '8px 14px',
                                borderRadius: '10px',
                                background: '#fef2f2',
                                color: '#b91c1c',
                                border: '1px solid #fecaca',
                                fontSize: '13px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={14} />
                              <span>Clear List</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={openEditCurrentCourses}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '9px 16px',
                              borderRadius: '10px',
                              background: '#1a4731',
                              color: '#ffffff',
                              border: 'none',
                              fontSize: '13px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <Edit2 size={14} />
                            <span>
                              {(currentCoursesData?.courses || []).length > 0
                                ? 'Edit Current Courses'
                                : 'Add Current Courses'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {currentCoursesError && (
                    <div className="alert-error" style={{ marginBottom: '14px' }}>
                      <AlertCircle size={18} />
                      <span>{currentCoursesError}</span>
                    </div>
                  )}

                  {currentCoursesSuccess && (
                    <div style={{
                      marginBottom: '14px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      color: '#065f46',
                      fontSize: '13px',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <CheckCircle2 size={16} />
                        <span>{currentCoursesSuccess}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCurrentCoursesSuccess('')}
                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer' }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}

                  {isEditingCurrentCourses ? (
                    <form
                      onSubmit={handleSaveCurrentCourses}
                      style={{
                        background: '#f8faf9',
                        border: '1px solid #d5e3da',
                        borderRadius: '12px',
                        padding: '18px',
                      }}
                    >
                      {/* Semester Selection */}
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'flex-end',
                        gap: '14px',
                        marginBottom: '16px',
                        paddingBottom: '16px',
                        borderBottom: '1px solid #e1ebe4',
                      }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#374151', marginBottom: '5px' }}>
                            Current Semester Term *
                          </label>
                          <select
                            value={editCurrentSemType}
                            onChange={(e) => setEditCurrentSemType(e.target.value)}
                            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px', background: '#ffffff' }}
                          >
                            <option value="Winter">Winter</option>
                            <option value="Spring">Spring</option>
                            <option value="Summer round 1">Summer round 1</option>
                            <option value="Summer round 2">Summer round 2</option>
                          </select>
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#374151', marginBottom: '5px' }}>
                            Year *
                          </label>
                          <input
                            type="number"
                            min="2000"
                            max="2100"
                            required
                            value={editCurrentSemYear}
                            onChange={(e) => setEditCurrentSemYear(e.target.value)}
                            style={{ width: '100px', padding: '8px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px', background: '#ffffff' }}
                          />
                        </div>

                        <div style={{ flex: 1, minWidth: '220px', fontSize: '12.5px', color: isSemesterBeforeTranscript ? '#b91c1c' : '#4b5563' }}>
                          {latestTranscriptSemester ? (
                            <div style={{
                              padding: '8px 12px',
                              borderRadius: '8px',
                              background: isSemesterBeforeTranscript ? '#fef2f2' : '#ffffff',
                              border: `1px solid ${isSemesterBeforeTranscript ? '#fca5a5' : '#e1ebe4'}`,
                              fontWeight: isSemesterBeforeTranscript ? 700 : 500,
                            }}>
                              {isSemesterBeforeTranscript
                                ? `⚠ '${candidateCurrentSemester}' is earlier than your latest transcript semester ('${latestTranscriptSemester}').`
                                : `Latest transcript semester: ${latestTranscriptSemester} (current semester cannot be earlier).`}
                            </div>
                          ) : (
                            <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#ffffff', border: '1px solid #e1ebe4' }}>
                              No transcript semesters recorded yet.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Selected Summary Chips */}
                      <div style={{ marginBottom: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 700, color: '#1a4731' }}>
                            Selected Courses ({editSelectedCourses.length}) &bull;{' '}
                            {editSelectedCourses.reduce((sum, code) => {
                              const found = (currentCoursesData?.available_curriculum_courses || []).find((c) => c.code === code);
                              return sum + (found ? found.credit_hours : 3);
                            }, 0)} Cr
                          </span>
                        </div>
                        {editSelectedCourses.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {editSelectedCourses.map((code) => (
                              <button
                                key={code}
                                type="button"
                                onClick={() => toggleEditCurrentCourse(code)}
                                title="Click to remove"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  padding: '4px 10px',
                                  borderRadius: '9999px',
                                  background: '#1a4731',
                                  color: '#ffffff',
                                  border: 'none',
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                <span>{code}</span>
                                <span>&times;</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Search & Category Filters inside Picker */}
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '12px',
                      }}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {['all', 'General', 'Core', 'Major', 'Elective'].map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setCurrentCourseCategoryFilter(cat)}
                              style={{
                                padding: '5px 11px',
                                borderRadius: '9999px',
                                fontSize: '12px',
                                fontWeight: 700,
                                border: 'none',
                                cursor: 'pointer',
                                background: currentCourseCategoryFilter === cat ? '#047857' : '#e5ede8',
                                color: currentCourseCategoryFilter === cat ? '#ffffff' : '#374151',
                              }}
                            >
                              {cat === 'all' ? 'All Curriculum' : cat}
                            </button>
                          ))}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#374151', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={hideCompletedInPicker}
                              onChange={(e) => setHideCompletedInPicker(e.target.checked)}
                            />
                            <span>Hide already passed</span>
                          </label>
                          <div style={{ position: 'relative' }}>
                            <input
                              type="text"
                              placeholder="Search code or title..."
                              value={currentCourseSearch}
                              onChange={(e) => setCurrentCourseSearch(e.target.value)}
                              style={{
                                padding: '6px 10px 6px 28px',
                                borderRadius: '8px',
                                border: '1px solid #d3dfd8',
                                fontSize: '12.5px',
                                width: '200px',
                                background: '#ffffff',
                              }}
                            />
                            <Search size={13} style={{ position: 'absolute', left: '9px', top: '9px', color: '#6b7280' }} />
                          </div>
                        </div>
                      </div>

                      {/* Available Curriculum Courses Grid */}
                      <div style={{
                        maxHeight: '250px',
                        overflowY: 'auto',
                        border: '1px solid #d3dfd8',
                        borderRadius: '10px',
                        background: '#ffffff',
                        padding: '10px',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                        gap: '8px',
                        marginBottom: '16px',
                      }}>
                        {(() => {
                          const q = currentCourseSearch.trim().toLowerCase();
                          const candidates = (currentCoursesData?.available_curriculum_courses || []).filter((c) => {
                            if (hideCompletedInPicker && c.is_completed_in_transcript && !editSelectedCourses.includes(c.code)) {
                              return false;
                            }
                            if (currentCourseCategoryFilter !== 'all' && c.category !== currentCourseCategoryFilter) {
                              return false;
                            }
                            if (q && !c.code.toLowerCase().includes(q) && !c.title.toLowerCase().includes(q)) {
                              return false;
                            }
                            return true;
                          });

                          if (candidates.length === 0) {
                            return (
                              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '20px', fontSize: '13px', color: '#6b7280' }}>
                                No curriculum courses match your filter.
                              </div>
                            );
                          }

                          return candidates.map((c) => {
                            const selected = editSelectedCourses.includes(c.code);
                            return (
                              <button
                                key={c.code}
                                type="button"
                                onClick={() => toggleEditCurrentCourse(c.code)}
                                style={{
                                  textAlign: 'left',
                                  padding: '8px 10px',
                                  borderRadius: '8px',
                                  border: `1.5px solid ${selected ? '#047857' : '#e2ebe5'}`,
                                  background: selected ? '#ecfdf5' : '#ffffff',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  justifyContent: 'space-between',
                                  gap: '8px',
                                }}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '13px', fontWeight: 800, color: '#111827' }}>{c.code}</span>
                                    <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: '#f3f4f6', color: '#4b5563' }}>
                                      {c.credit_hours} Cr
                                    </span>
                                    <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: '#eaf4ee', color: '#1a4731' }}>
                                      {c.category}
                                    </span>
                                  </div>
                                  <div style={{
                                    fontSize: '12px',
                                    color: '#4b5563',
                                    marginTop: '3px',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}>
                                    {c.title}
                                  </div>
                                  {c.is_completed_in_transcript && (
                                    <div style={{ fontSize: '10.5px', color: '#15803d', fontWeight: 600, marginTop: '2px' }}>
                                      Already passed in transcript
                                    </div>
                                  )}
                                </div>
                                <div style={{
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '6px',
                                  flexShrink: 0,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  background: selected ? '#047857' : '#f3f4f6',
                                  color: selected ? '#ffffff' : '#9ca3af',
                                  marginTop: '2px',
                                }}>
                                  {selected ? <Check size={13} /> : <span style={{ fontSize: '13px', fontWeight: 700 }}>+</span>}
                                </div>
                              </button>
                            );
                          });
                        })()}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingCurrentCourses(false);
                            setCurrentCoursesError('');
                          }}
                          className="btn-secondary-pill"
                          style={{ padding: '8px 18px', fontSize: '13.5px' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingCurrentCourses || isSemesterBeforeTranscript}
                          className="btn-primary-pill"
                          style={{
                            padding: '8px 20px',
                            fontSize: '13.5px',
                            opacity: savingCurrentCourses || isSemesterBeforeTranscript ? 0.65 : 1,
                          }}
                        >
                          {savingCurrentCourses ? 'Saving...' : 'Save Current Courses'}
                        </button>
                      </div>
                    </form>
                  ) : !currentCoursesData || (currentCoursesData.courses || []).length === 0 ? (
                    <div style={{
                      padding: '22px',
                      background: '#f8faf9',
                      border: '1.5px dashed #cce3d6',
                      borderRadius: '12px',
                      textAlign: 'center',
                      color: '#4b5563',
                      fontSize: '13.5px',
                    }}>
                      <div style={{ fontWeight: 700, color: '#1a4731', marginBottom: '4px' }}>
                        No courses currently marked as in-progress
                      </div>
                      <span>
                        {user?.role === 'student'
                          ? 'Click "Add Current Courses" to record the courses you are taking this semester so Course Recommendations treat them as completed prerequisites.'
                          : 'This student has no courses listed in current_courses.'}
                      </span>
                    </div>
                  ) : (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
                      gap: '14px',
                    }}>
                      {(currentCoursesData.course_details || []).map((course) => {
                        const detailsUrl = `/courses/${encodeURIComponent(course.code)}${selectedStudentId ? `?studentId=${selectedStudentId}` : ''}`;
                        return (
                          <div
                            key={course.code}
                            style={{
                              background: '#f8fefc',
                              border: '1px solid #a7f3d0',
                              borderLeft: '4px solid #047857',
                              borderRadius: '12px',
                              padding: '15px 16px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: '10px',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{ fontSize: '14.5px', fontWeight: 800, color: '#111827' }}>
                                    {course.code}
                                  </span>
                                  <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#4b5563', background: '#f3f4f6', padding: '2px 7px', borderRadius: '6px' }}>
                                    {course.credit_hours} Cr
                                  </span>
                                </div>
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '3px 9px',
                                  borderRadius: '9999px',
                                  background: '#d1fae5',
                                  color: '#065f46',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                }}>
                                  <Clock size={11} />
                                  <span>In Progress</span>
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#1f2937' }}>
                                  {course.title}
                                </div>
                                <Link
                                  to={detailsUrl}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: '6px',
                                    background: '#eaf4ee',
                                    color: '#1a4731',
                                    fontSize: '11.5px',
                                    fontWeight: 700,
                                    flexShrink: 0,
                                    border: '1px solid #cce3d6',
                                  }}
                                >
                                  Details &rarr;
                                </Link>
                              </div>
                            </div>

                            <div style={{
                              borderTop: '1px solid #e6f4ee',
                              paddingTop: '8px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontSize: '11.5px',
                              color: '#4b5563',
                            }}>
                              <span>Semester: <strong>{currentCoursesData.semester || 'N/A'}</strong></span>
                              {course.category && (
                                <span style={{
                                  padding: '1px 7px',
                                  borderRadius: '4px',
                                  background: '#eaf4ee',
                                  color: '#1a4731',
                                  fontWeight: 700,
                                  fontSize: '11px',
                                }}>
                                  {course.category}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* ============================================================== */}
                {/* 3. SECTION: GENERAL COURSES PROGRESS (Institute General Courses) */}
                {/* ============================================================== */}
                <section style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e1ebe4',
                  padding: '26px',
                  marginBottom: '26px',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '16px',
                    marginBottom: '16px',
                  }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <div style={{ padding: '8px', background: '#e0f2fe', borderRadius: '10px', color: '#0369a1' }}>
                          <GraduationCap size={20} />
                        </div>
                        <div>
                          <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', margin: 0 }}>
                            General Courses Progress
                          </h3>
                          <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                            Mandatory general courses required by {progressData.institution_name || 'your institute'} (contributes directly to overall academic progress; not electives).
                          </p>
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '24px', fontWeight: 900, color: '#0369a1' }}>
                        {generalProgress.completion_percentage}%
                      </span>
                      <div style={{ fontSize: '12.5px', color: '#4b5563', fontWeight: 600 }}>
                        {generalProgress.completed_courses} / {generalProgress.total_courses} Courses &bull; {generalProgress.completed_credit_hours} / {generalProgress.total_credit_hours} Cr
                      </div>
                    </div>
                  </div>

                  {/* General Courses Completion Bar */}
                  <div style={{ marginBottom: '18px' }}>
                    <ProgressBar
                      percentage={generalProgress.completion_percentage}
                      color="#0284c7"
                      bg="#e0f2fe"
                      height="13px"
                    />
                  </div>

                  {generalProgress.total_courses === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280', fontSize: '13.5px', background: '#f8fafc', borderRadius: '10px' }}>
                      No general courses configured for {progressData.institution_name || 'this institute'}.
                    </div>
                  ) : (
                    <>
                      {/* Filter Pills */}
                      <div style={{
                        display: 'flex',
                        gap: '8px',
                        flexWrap: 'wrap',
                        marginBottom: '20px',
                        paddingBottom: '16px',
                        borderBottom: '1px solid #edf2ee',
                      }}>
                        {[
                          { key: 'all', label: `All (${generalProgress.total_courses})` },
                          { key: 'completed', label: `✓ Completed (${generalProgress.completed_courses})` },
                          { key: 'failed', label: `✕ Failed: ABS/FF/F (${generalProgress.failed_courses})` },
                          { key: 'prerequisites_undone', label: `🔒 Prereqs Undone (${generalProgress.prerequisites_undone_courses})` },
                          { key: 'undone', label: `○ Undone / Ready (${generalProgress.undone_courses})` },
                        ].map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setGeneralFilter(tab.key)}
                            style={{
                              padding: '6px 13px',
                              borderRadius: '9999px',
                              fontSize: '12.5px',
                              fontWeight: 700,
                              background: generalFilter === tab.key ? '#0369a1' : '#f3f6f4',
                              color: generalFilter === tab.key ? '#ffffff' : '#374151',
                              border: 'none',
                            }}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {filteredGeneralCourses.length === 0 ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '14px' }}>
                          No general courses match the selected filter.
                        </div>
                      ) : (
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
                          gap: '14px',
                        }}>
                          {filteredGeneralCourses.map((course) => (
                            <CourseStatusCard key={course.code} course={course} studentId={selectedStudentId} />
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>

                {/* ============================================================== */}
                {/* 4. SECTION: CORE PROGRESS (Degree Required Courses) */}
                {/* ============================================================== */}
                <section style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e1ebe4',
                  padding: '26px',
                  marginBottom: '26px',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '16px',
                    marginBottom: '16px',
                  }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <div style={{ padding: '8px', background: '#eaf4ee', borderRadius: '10px', color: '#1a4731' }}>
                          <BookOpen size={20} />
                        </div>
                        <div>
                          <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', margin: 0 }}>
                            Core Progress
                          </h3>
                          <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                            Required courses in {progressData.degree_name}. Failed (ABS, FF, F) or undone courses do not add to bar completion.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '24px', fontWeight: 900, color: '#1a4731' }}>
                        {coreProgress.completion_percentage}%
                      </span>
                      <div style={{ fontSize: '12.5px', color: '#4b5563', fontWeight: 600 }}>
                        {coreProgress.completed_courses} / {coreProgress.total_courses} Courses &bull; {coreProgress.completed_credit_hours} / {coreProgress.total_credit_hours} Cr
                      </div>
                    </div>
                  </div>

                  {/* Core Completion Bar */}
                  <div style={{ marginBottom: '18px' }}>
                    <ProgressBar
                      percentage={coreProgress.completion_percentage}
                      color="#1a4731"
                      bg="#e6f0ea"
                      height="13px"
                    />
                  </div>

                  {/* Status Summary & Filter Pills */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                    marginBottom: '20px',
                    paddingBottom: '16px',
                    borderBottom: '1px solid #edf2ee',
                  }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {[
                        { key: 'all', label: `All (${coreProgress.total_courses})` },
                        { key: 'completed', label: `✓ Completed (${coreProgress.completed_courses})` },
                        { key: 'failed', label: `✕ Failed: ABS/FF/F (${coreProgress.failed_courses})` },
                        { key: 'prerequisites_undone', label: `🔒 Prereqs Undone (${coreProgress.prerequisites_undone_courses})` },
                        { key: 'undone', label: `○ Undone / Ready (${coreProgress.undone_courses})` },
                      ].map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setCoreFilter(tab.key)}
                          style={{
                            padding: '6px 13px',
                            borderRadius: '9999px',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            background: coreFilter === tab.key ? '#1a4731' : '#f3f6f4',
                            color: coreFilter === tab.key ? '#ffffff' : '#374151',
                            border: 'none',
                          }}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Core Courses Grid */}
                  {filteredCoreCourses.length === 0 ? (
                    <div style={{ padding: '28px', textAlign: 'center', color: '#6b7280', fontSize: '14px' }}>
                      No core courses match the selected filter.
                    </div>
                  ) : (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
                      gap: '14px',
                    }}>
                      {filteredCoreCourses.map((course) => (
                        <CourseStatusCard key={course.code} course={course} studentId={selectedStudentId} />
                      ))}
                    </div>
                  )}
                </section>

                {/* ============================================================== */}
                {/* 4. SECTION 2: MAJOR PROGRESS (Major Required Courses) */}
                {/* ============================================================== */}
                <section style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e1ebe4',
                  padding: '26px',
                  marginBottom: '26px',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '16px',
                    marginBottom: '16px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ padding: '8px', background: '#fef3c7', borderRadius: '10px', color: '#92400e' }}>
                        <Award size={20} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', margin: 0 }}>
                          Major Progress {progressData.major_name ? `— ${progressData.major_name}` : ''}
                        </h3>
                        <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                          Courses required by declared major. Failed (ABS, FF, F) or undone courses do not add to bar completion.
                        </p>
                      </div>
                    </div>

                    {progressData.major_name && (
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '24px', fontWeight: 900, color: '#92400e' }}>
                          {majorProgress.completion_percentage}%
                        </span>
                        <div style={{ fontSize: '12.5px', color: '#4b5563', fontWeight: 600 }}>
                          {majorProgress.completed_courses} / {majorProgress.total_courses} Courses &bull; {majorProgress.completed_credit_hours} / {majorProgress.total_credit_hours} Cr
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Major Completion Bar */}
                  <div style={{ marginBottom: '18px' }}>
                    <ProgressBar
                      percentage={majorProgress.completion_percentage}
                      color="#d97706"
                      bg="#fef3c7"
                      height="13px"
                    />
                  </div>

                  {!progressData.major_name ? (
                    <div style={{
                      padding: '24px',
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '12px',
                    }}>
                      <div style={{ fontSize: '14px', color: '#92400e', fontWeight: 600 }}>
                        No major has been declared yet. Select a major to view and track required major courses.
                      </div>
                      {user?.role === 'student' && (
                        <Link to="/profile" className="btn-primary-pill" style={{ padding: '8px 18px', fontSize: '13px' }}>
                          Declare Major &rarr;
                        </Link>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Filter Pills */}
                      <div style={{
                        display: 'flex',
                        gap: '8px',
                        flexWrap: 'wrap',
                        marginBottom: '20px',
                        paddingBottom: '16px',
                        borderBottom: '1px solid #edf2ee',
                      }}>
                        {[
                          { key: 'all', label: `All (${majorProgress.total_courses})` },
                          { key: 'completed', label: `✓ Completed (${majorProgress.completed_courses})` },
                          { key: 'failed', label: `✕ Failed: ABS/FF/F (${majorProgress.failed_courses})` },
                          { key: 'prerequisites_undone', label: `🔒 Prereqs Undone (${majorProgress.prerequisites_undone_courses})` },
                          { key: 'undone', label: `○ Undone / Ready (${majorProgress.undone_courses})` },
                        ].map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setMajorFilter(tab.key)}
                            style={{
                              padding: '6px 13px',
                              borderRadius: '9999px',
                              fontSize: '12.5px',
                              fontWeight: 700,
                              background: majorFilter === tab.key ? '#92400e' : '#f3f6f4',
                              color: majorFilter === tab.key ? '#ffffff' : '#374151',
                              border: 'none',
                            }}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {filteredMajorCourses.length === 0 ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '14px' }}>
                          No major courses match the selected filter.
                        </div>
                      ) : (
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
                          gap: '14px',
                        }}>
                          {filteredMajorCourses.map((course) => (
                            <CourseStatusCard key={course.code} course={course} studentId={selectedStudentId} />
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>

                {/* ============================================================== */}
                {/* 5. SECTION 3: ELECTIVE PROGRESS (Taken Electives) */}
                {/* ============================================================== */}
                <section style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e1ebe4',
                  padding: '26px',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '16px',
                    marginBottom: '16px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ padding: '8px', background: '#f3e8ff', borderRadius: '10px', color: '#6b21a8' }}>
                        <Layers size={20} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', margin: 0 }}>
                          Elective Progress
                        </h3>
                        <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                          Electives taken in transcript ({electiveProgress.required_count} required by institute). Failed electives (ABS, FF, F) do not add to bar completion.
                        </p>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '24px', fontWeight: 900, color: '#6b21a8' }}>
                        {electiveProgress.completion_percentage}%
                      </span>
                      <div style={{ fontSize: '12.5px', color: '#4b5563', fontWeight: 600 }}>
                        {electiveProgress.completed_count} / {electiveProgress.required_count} Electives Completed ({electiveProgress.completed_credit_hours} Cr)
                        {electiveProgress.failed_count > 0 && (
                          <span style={{ color: '#b91c1c', marginLeft: '8px' }}>
                            &bull; {electiveProgress.failed_count} Failed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Elective Completion Bar */}
                  <div style={{ marginBottom: '20px' }}>
                    <ProgressBar
                      percentage={electiveProgress.completion_percentage}
                      color="#7e22ce"
                      bg="#f3e8ff"
                      height="13px"
                    />
                  </div>

                  {/* Taken Electives & Remaining Elective Slots */}
                  {electiveProgress.courses.length === 0 ? (
                    <div style={{
                      padding: '28px',
                      background: '#faf5ff',
                      border: '1px dashed #d8b4fe',
                      borderRadius: '12px',
                      textAlign: 'center',
                      color: '#6b21a8',
                    }}>
                      <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '4px' }}>
                        No Electives Taken Yet (0 / {electiveProgress.required_count} Completed)
                      </div>
                      <p style={{ fontSize: '13px', color: '#7e22ce', margin: 0 }}>
                        You need to complete {electiveProgress.required_count} elective courses. Check the Recommendations tab in the navigation bar for AI-suggested electives.
                      </p>
                    </div>
                  ) : (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
                      gap: '14px',
                    }}>
                      {electiveProgress.courses.map((course) => (
                        <CourseStatusCard key={course.code} course={course} studentId={selectedStudentId} />
                      ))}

                      {/* Remaining Undone Elective Slots */}
                      {Array.from({
                        length: Math.max(0, electiveProgress.required_count - electiveProgress.completed_count),
                      }).map((_, idx) => (
                        <div
                          key={`remaining-elective-${idx}`}
                          style={{
                            background: '#faf8ff',
                            border: '1.5px dashed #d8b4fe',
                            borderRadius: '12px',
                            padding: '16px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            alignItems: 'center',
                            textAlign: 'center',
                            minHeight: '110px',
                            color: '#6b21a8',
                          }}
                        >
                          <CircleDot size={20} style={{ marginBottom: '6px', opacity: 0.7 }} />
                          <div style={{ fontSize: '13.5px', fontWeight: 700 }}>
                            Remaining Elective Slot #{electiveProgress.completed_count + idx + 1}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#7e22ce', marginTop: '2px' }}>
                            Undone — 0% added to completion bar
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
