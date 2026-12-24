import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import RecommendationChatbot from '../components/RecommendationChatbot';
import api from '../services/api';
import {
  GraduationCap,
  Calendar,
  Sparkles,
  Search,
  AlertCircle,
  ArrowLeft,
  GitBranch,
  MessageSquare,
  CheckCircle2,
  Loader2
} from 'lucide-react';

export default function RecommendationsPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [recommendationMode, setRecommendationMode] = useState('general'); // 'general' | 'personalized'
  const [loading, setLoading] = useState(true);
  const [loadingElapsed, setLoadingElapsed] = useState(0);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    if (!loading) {
      setLoadingElapsed(0);
      return;
    }
    const start = Date.now();
    const interval = setInterval(() => {
      setLoadingElapsed((Date.now() - start) / 1000);
    }, 100);
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      if (!user) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        if (user.role === 'student') {
          if (!cancelled) {
            setSelectedStudentId(user.id);
          }
        } else {
          const instId = user.institution_id ?? null;
          const studentList = await api.students.list(0, 100, instId);
          const scopedList = instId
            ? (studentList || []).filter((s) => Number(s.institution_id) === Number(instId))
            : (studentList || []);
          if (cancelled) return;
          setStudents(scopedList);
          if (scopedList.length > 0) {
            setSelectedStudentId(scopedList[0].id);
          } else {
            setSelectedStudentId(null);
            setRecommendations(null);
            setLoading(false);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load students.');
          setLoading(false);
        }
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!selectedStudentId) return;
    let cancelled = false;
    async function fetchRecommendations() {
      setLoading(true);
      setError('');
      try {
        const recData = await api.students.getRecommendations(
          selectedStudentId,
          true,
          recommendationMode
        );
        if (!cancelled) {
          setRecommendations(recData);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to generate course recommendations.');
          setRecommendations(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    fetchRecommendations();
    return () => {
      cancelled = true;
    };
  }, [selectedStudentId, recommendationMode]);

  const isGeneralMode = recommendationMode === 'general';
  const activeLoadingStep = isGeneralMode
    ? loadingElapsed < 0.8 ? 0 : loadingElapsed < 2.5 ? 1 : 2
    : loadingElapsed < 1.2 ? 0 : loadingElapsed < 5.0 ? 1 : 2;
  const loadingSteps = isGeneralMode
    ? [
        'Checking completed & in-progress courses',
        'Analyzing prerequisite chains & semester eligibility',
        'Scheduling semesters within credit limits',
      ]
    : [
        'Evaluating transcript grades & subject preferences',
        'Scoring candidate courses with Gemini AI',
        'Optimizing semester-by-semester schedule',
      ];

const filteredStudents = students.filter(
  (s) =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.email.toLowerCase().includes(searchQuery.toLowerCase())
);

return (
  <div className="page-container" style={{ minHeight: '100vh', background: '#f5f9f6' }}>
    <Navbar />

    <main className="content-wrap" style={{ padding: '30px 24px 60px 24px' }}>
      {/* Header Bar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '22px'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <div style={{ padding: '8px', background: '#eaf4ee', borderRadius: '10px', color: '#1a4731' }}>
              <Sparkles size={22} />
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#1a4731' }}>
              Course Recommendations & Pathway
            </h1>
          </div>
          <p style={{ fontSize: '14px', color: '#556960' }}>
            {recommendationMode === 'general'
              ? 'General semester-by-semester pathway.'
              : 'Personalized semester-by-semester course recommendations scored out of 10.0 points.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {recommendations && !loading && (
            <button
              type="button"
              onClick={() => setChatOpen((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 18px',
                fontSize: '13.5px',
                fontWeight: 700,
                borderRadius: '999px',
                border: '1px solid #1a4731',
                background: chatOpen ? '#eaf4ee' : '#1a4731',
                color: chatOpen ? '#1a4731' : '#ffffff',
                cursor: 'pointer',
              }}
            >
              <MessageSquare size={15} />
              <span>{chatOpen ? 'Hide AI Advisor' : 'Ask AI Advisor'}</span>
            </button>
          )}
          <Link
            to="/dashboard"
            className="btn-secondary-pill"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 18px', fontSize: '13.5px' }}
          >
            <ArrowLeft size={15} />
            <span>Back to Academic Progress Dashboard</span>
          </Link>
        </div>
      </div>

      {/* Advisor / Admin Student Selector Bar */}
      {user?.role !== 'student' && (
        <div style={{
          background: '#ffffff',
          padding: '20px 24px',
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
            <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#374151' }}>Selected Student:</span>
            <select
              className="form-select"
              style={{ width: 'auto', minWidth: '220px', padding: '8px 36px 8px 12px', fontSize: '13.5px' }}
              value={selectedStudentId || ''}
              disabled={loading}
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

      {loading && (
        <div
          role="status"
          aria-live="polite"
          style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
        >
          {/* Hero Loading Panel */}
          <div style={{
            minHeight: '320px',
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #d5e3da',
            boxShadow: '0 8px 24px rgba(26, 71, 49, 0.06)',
            padding: '44px 28px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
          }}>
            {/* Dual-Ring Spinner with Center Icon */}
            <div style={{
              position: 'relative',
              width: '76px',
              height: '76px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <div
                className="gp-spin"
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: '3.5px solid #e6f0ea',
                  borderTopColor: '#1a4731',
                }}
              />
              <div
                className="gp-spin-reverse"
                style={{
                  position: 'absolute',
                  inset: '10px',
                  borderRadius: '50%',
                  border: '2.5px solid transparent',
                  borderBottomColor: '#d66838',
                  borderLeftColor: '#a7c5b5',
                }}
              />
              <div
                className="gp-pulse"
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: '#eaf4ee',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#1a4731',
                }}
              >
                {isGeneralMode ? <GitBranch size={18} /> : <Sparkles size={18} />}
              </div>
            </div>

            {/* Mode Badge + Elapsed Timer Pill */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              marginBottom: '14px',
            }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 12px',
                borderRadius: '9999px',
                background: isGeneralMode ? '#eaf4ee' : '#fff7ed',
                border: `1px solid ${isGeneralMode ? '#c6dfd0' : '#fed7aa'}`,
                color: isGeneralMode ? '#1a4731' : '#c2410c',
                fontSize: '12px',
                fontWeight: 700,
              }}>
                {isGeneralMode ? <GitBranch size={13} /> : <Sparkles size={13} />}
                <span>{isGeneralMode ? 'General Mode' : 'Personalized AI Mode'}</span>
              </span>
              <span style={{
                padding: '4px 10px',
                borderRadius: '9999px',
                background: '#f3f8f5',
                border: '1px solid #d5e3da',
                color: '#1a4731',
                fontSize: '12px',
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
              }}>
                {loadingElapsed.toFixed(1)}s
              </span>
            </div>

            <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#1a4731', marginBottom: '6px' }}>
              {isGeneralMode
                ? 'Building Your General Course Pathway'
                : 'Generating Your Personalized AI Pathway'}
            </h2>
            <p style={{ fontSize: '14px', color: '#556960', maxWidth: '500px', marginBottom: '22px' }}>
              {isGeneralMode
                ? 'Analyzing prerequisite dependencies, semester offerings, and credit limits to map your path to graduation.'
                : 'Combining your grades, subject preferences, and Gemini AI scoring to build your tailored semester schedule.'}
            </p>

            {/* Progress Bar */}
            <div style={{
              width: '100%',
              maxWidth: '460px',
              height: '8px',
              background: '#eaf4ee',
              borderRadius: '9999px',
              overflow: 'hidden',
              marginBottom: '22px',
            }}>
              <div style={{
                width: `${Math.min(95, 12 + loadingElapsed * 14)}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #1a4731, #2f7a55)',
                borderRadius: '9999px',
                transition: 'width 0.2s linear',
              }} />
            </div>

            {/* 3-Step Live Checklist */}
            <div style={{
              width: '100%',
              maxWidth: '460px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              textAlign: 'left',
              background: '#f7faf8',
              border: '1px solid #e1ebe4',
              borderRadius: '12px',
              padding: '14px 16px',
            }}>
              {loadingSteps.map((stepLabel, idx) => {
                const isDone = idx < activeLoadingStep;
                const isActive = idx === activeLoadingStep;
                return (
                  <div
                    key={stepLabel}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '13.5px',
                      fontWeight: isActive ? 700 : isDone ? 600 : 500,
                      color: isDone ? '#15803d' : isActive ? '#1a4731' : '#8b9b93',
                      transition: 'color 0.2s ease',
                    }}
                  >
                    {isDone ? (
                      <CheckCircle2 size={16} color="#15803d" style={{ flexShrink: 0 }} />
                    ) : isActive ? (
                      <Loader2 size={16} color="#1a4731" className="gp-spin" style={{ flexShrink: 0 }} />
                    ) : (
                      <div style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        border: '2px solid #cbd7d0',
                        flexShrink: 0,
                      }} />
                    )}
                    <span>{stepLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Shimmering Semester Skeleton Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '16px',
          }}>
            {[0, 1, 2].map((cardIdx) => (
              <div
                key={cardIdx}
                style={{
                  background: '#ffffff',
                  borderRadius: '14px',
                  border: '1px solid #e1ebe4',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="gp-skeleton" style={{ width: '52%', height: '18px' }} />
                  <div className="gp-skeleton" style={{ width: '24%', height: '18px', borderRadius: '9999px' }} />
                </div>
                <div style={{ height: '1px', background: '#eef3f0' }} />
                {[0, 1, 2].map((rowIdx) => (
                  <div
                    key={rowIdx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#f8fbf9',
                      border: '1px solid #edf3ef',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <div className="gp-skeleton" style={{ width: '32%', height: '13px' }} />
                      <div className="gp-skeleton" style={{ width: '18%', height: '13px' }} />
                    </div>
                    <div className="gp-skeleton" style={{ width: rowIdx === 1 ? '76%' : '88%', height: '12px' }} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="alert-error" style={{ marginBottom: '24px' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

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

      {recommendations && !loading && (
        <>
          {/* Overview & Summer Toggle Card */}
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e1ebe4',
            padding: '24px 28px',
            marginBottom: '24px',
            boxShadow: '0 4px 12px rgba(26, 71, 49, 0.04)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <h2 style={{ fontSize: '21px', fontWeight: 800, color: '#111827', marginBottom: '4px' }}>
                  {recommendations.student_name}
                </h2>
                <p style={{ fontSize: '14px', color: '#4b5563' }}>
                  <strong>Degree:</strong> {recommendations.degree_name || 'Undeclared'} &bull;{' '}
                  <strong>Major:</strong> {recommendations.major_name || 'Undeclared'}
                </p>
              </div>

              {/* Recommendation Mode Toggle + Summer Semester Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div
                  role="group"
                  aria-label="Recommendation mode"
                  style={{
                    display: 'inline-flex',
                    background: '#eef4f0',
                    padding: '4px',
                    borderRadius: '9999px',
                    border: '1px solid #d5e3da',
                    gap: '4px',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setRecommendationMode('general')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '9999px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '13px',
                      fontWeight: 700,
                      background: recommendationMode === 'general' ? '#1a4731' : 'transparent',
                      color: recommendationMode === 'general' ? '#ffffff' : '#374151',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <GitBranch size={14} />
                    <span>General (Prerequisites)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecommendationMode('personalized')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '9999px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '13px',
                      fontWeight: 700,
                      background: recommendationMode === 'personalized' ? '#1a4731' : 'transparent',
                      color: recommendationMode === 'personalized' ? '#ffffff' : '#374151',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <Sparkles size={14} />
                    <span>Personalized</span>
                  </button>
                </div>
              </div>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '16px',
              marginTop: '20px',
              paddingTop: '18px',
              borderTop: '1px solid #edf3ef',
            }}>
              <div style={{ padding: '12px 16px', background: '#f8faf9', borderRadius: '10px' }}>
                <div style={{ fontSize: '11.5px', color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                  Target Graduation
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: '#111827' }}>
                  {recommendations.nominal_end_semester}
                </div>
              </div>

              <div style={{ padding: '12px 16px', background: '#f8faf9', borderRadius: '10px' }}>
                <div style={{ fontSize: '11.5px', color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                  Projected Graduation
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: recommendations.finished_on_time ? '#15803d' : '#b91c1c' }}>
                  {recommendations.actual_end_semester}
                  {recommendations.finished_on_time ? ' (On Time)' : ' (Extended)'}
                </div>
              </div>

              <div style={{ padding: '12px 16px', background: '#f8faf9', borderRadius: '10px' }}>
                <div style={{ fontSize: '11.5px', color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                  Scheduled Semesters
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: '#1a4731' }}>
                  {recommendations.semesters.length} Semesters ({recommendations.remaining_courses_count} Courses)
                </div>
              </div>
            </div>

            {recommendations.selected_electives && recommendations.selected_electives.length > 0 && (
              <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#4b5563' }}>
                  Recommended Electives Selected:
                </span>
                {recommendations.selected_electives.map((code) => (
                  <span
                    key={code}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      background: '#f3e8ff',
                      color: '#6b21a8',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}
                  >
                    <span>{code}</span>
                    <Link
                      to={`/courses/${encodeURIComponent(code)}${selectedStudentId ? `?studentId=${selectedStudentId}` : ''}`}
                      style={{
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: '#6b21a8',
                        color: '#ffffff',
                        fontSize: '10.5px',
                        fontWeight: 700,
                      }}
                    >
                      Details
                    </Link>
                  </span>
                ))}
              </div>
            )}
          </div>

          {!recommendations.degree_name ? (
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              border: '1.5px solid #fde68a',
              padding: '36px',
              textAlign: 'center',
            }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', color: '#92400e' }}>
                <GraduationCap size={28} />
              </div>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', marginBottom: '8px' }}>
                Choose Your Degree to Unlock Recommendations
              </h2>
              <p style={{ color: '#4b5563', maxWidth: '520px', margin: '0 auto 24px auto', fontSize: '14.5px', lineHeight: 1.6 }}>
                Declare a degree in your profile to generate your semester-by-semester recommended course plan.
              </p>
              <Link to="/profile" className="btn-primary-pill" style={{ padding: '12px 28px', fontSize: '15px' }}>
                <span>Choose Degree Now &rarr;</span>
              </Link>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {recommendations.semesters.map((sem, sIdx) => (
                  <div
                    key={sIdx}
                    style={{
                      background: '#ffffff',
                      borderRadius: '14px',
                      border: '1px solid #e1ebe4',
                      overflow: 'hidden',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                    }}
                  >
                    <div style={{
                      padding: '16px 24px',
                      background: sem.is_summer ? '#fff7ed' : '#f5faf7',
                      borderBottom: '1px solid #e1ebe4',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Calendar size={18} color={sem.is_summer ? '#d66838' : '#1a4731'} />
                        <span style={{ fontSize: '16px', fontWeight: 800, color: '#111827' }}>
                          {sem.semester}
                        </span>
                        {sem.is_summer && (
                          <span style={{
                            background: '#ffedd5',
                            color: '#9a3412',
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '9999px',
                          }}>
                            Summer
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#4b5563' }}>
                        Total Credits:{' '}
                        <span style={{ color: '#1a4731', fontWeight: 700 }}>
                          {sem.total_credit_hours}
                        </span>{' '}
                        / {sem.credit_hour_limit} cr max
                      </div>
                    </div>

                    <div style={{ padding: '16px 24px' }}>
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                        gap: '14px',
                      }}>
                        {sem.courses.map((course) => (
                          <div
                            key={course.code}
                            style={{
                              border: course.is_elective ? '1.5px solid #d8b4fe' : '1px solid #e5ede8',
                              background: course.is_elective ? '#faf5ff' : '#ffffff',
                              borderRadius: '10px',
                              padding: '14px 16px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                <span style={{ fontSize: '15px', fontWeight: 800, color: '#111827' }}>
                                  {course.code}
                                </span>
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  {course.bachelor && (
                                    <span style={{
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      background: '#fef3c7',
                                      color: '#92400e',
                                      border: '1px solid #fde68a',
                                      padding: '2px 6px',
                                      borderRadius: '6px',
                                    }}>
                                      Bachelor
                                    </span>
                                  )}
                                  {course.normal_semester_eligibility && course.normal_semester_eligibility !== 'both' && (
                                    <span style={{
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      background:
                                        course.normal_semester_eligibility === 'winter'
                                          ? '#e0f2fe'
                                          : course.normal_semester_eligibility === 'none'
                                          ? '#f3f4f6'
                                          : '#ecfdf5',
                                      color:
                                        course.normal_semester_eligibility === 'winter'
                                          ? '#0369a1'
                                          : course.normal_semester_eligibility === 'none'
                                          ? '#4b5563'
                                          : '#047857',
                                      padding: '2px 6px',
                                      borderRadius: '6px',
                                    }}>
                                      {course.normal_semester_eligibility === 'none'
                                        ? 'No Winter/Spring'
                                        : course.normal_semester_eligibility === 'winter'
                                        ? 'Winter Only'
                                        : 'Spring Only'}
                                    </span>
                                  )}
                                  {course.is_elective ? (
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      background: '#e9d5ff',
                                      color: '#6b21a8',
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                    }}>
                                      Elective
                                    </span>
                                  ) : (
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: 600,
                                      background: '#f3f4f6',
                                      color: '#4b5563',
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                    }}>
                                      Core / Major
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#374151' }}>
                                  {course.title}
                                </div>
                                <Link
                                  to={`/courses/${encodeURIComponent(course.code)}${selectedStudentId ? `?studentId=${selectedStudentId}` : ''}`}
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

                            <div style={{ borderTop: '1px solid #edf2ee', paddingTop: '10px', marginTop: '8px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#6b7280' }}>
                                <span>{course.credit_hours} Credit Hours</span>
                                {(recommendations.recommendation_mode || recommendationMode) === 'general' ? (
                                  <span style={{ fontWeight: 700, color: '#1a4731' }}>
                                    {course.unlocks_count > 0
                                      ? `Unlocks ${course.unlocks_count} course${course.unlocks_count === 1 ? '' : 's'}`
                                      : 'Prerequisites Met'}
                                  </span>
                                ) : (
                                  <span
                                    style={{ fontWeight: 700, color: '#1a4731' }}
                                    title={`Preference: ${course.preference_points?.toFixed(2)}/1.5 | Performance: ${course.performance_points?.toFixed(2)}/3.5 | AI: ${(course.ai_points ?? 0).toFixed(2)}/5.0`}
                                  >
                                    {course.points?.toFixed(2)} / 10.0 pts
                                  </span>
                                )}
                              </div>

                              {course.prerequisites && course.prerequisites.length > 0 && (
                                <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '6px' }}>
                                  Prerequisites: {course.prerequisites.join(', ')}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </main>

    {recommendations && !loading && (
      <RecommendationChatbot
        studentId={selectedStudentId}
        recommendations={recommendations}
        recommendationMode={recommendations.recommendation_mode || recommendationMode}
        includeSummer={true}
        isOpen={chatOpen}
        onToggle={() => setChatOpen((prev) => !prev)}
      />
    )}
  </div>
);
}
