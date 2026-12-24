import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  User,
  GraduationCap,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Save,
  ArrowRight,
  Sparkles,
  Calendar,
  Layers,
  Heart,
  ThumbsDown,
  Scale,
  Building2,
  Mail,
  Award,
  Search,
  RotateCcw,
  LayoutDashboard,
  Lock
} from 'lucide-react';

// Exact SubjectType enum values from server/shared/enums.py (server/src/core/preferences.py)
const SERVER_SUBJECT_TYPE_ENUMS = [
  'Mathematics & Statistics',
  'Computer Science & IT',
  'Engineering & Technology',
  'Business & Finance',
  'Natural Sciences',
  'Humanities & Literature',
  'Social Sciences',
  'Law & Legal Studies',
  'Medicine & Health Sciences',
  'Arts & Design',
  'Communication & Media',
  'Architecture & Design',
  'Interdisciplinary Studies',
  'Environmental & Agricultural Sciences',
];

export default function ProfilePage() {
  const { user, profileComplete, hasTranscript, onboardingComplete, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [institute, setInstitute] = useState(null);
  const [subjectEnums, setSubjectEnums] = useState(SERVER_SUBJECT_TYPE_ENUMS);
  const [availableDegrees, setAvailableDegrees] = useState([]);
  const [selectedDegreeId, setSelectedDegreeId] = useState('');
  const [availableMajors, setAvailableMajors] = useState([]);
  const [selectedMajorId, setSelectedMajorId] = useState('');
  const [preferredSubjects, setPreferredSubjects] = useState([]);
  const [dislikedSubjects, setDislikedSubjects] = useState([]);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all'); // 'all' | 'preferred' | 'neutral' | 'disliked'

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Load student profile, server preference enums, institution, degrees & majors
  useEffect(() => {
    async function loadProfile() {
      if (!user) return;
      setLoading(true);
      setError('');
      try {
        const [studentData, enumList] = await Promise.all([
          api.students.get(user.id),
          api.students.getPreferenceEnums().catch(() => SERVER_SUBJECT_TYPE_ENUMS),
        ]);

        if (Array.isArray(enumList) && enumList.length > 0) {
          setSubjectEnums(enumList);
        }

        setStudent(studentData);
        setSelectedDegreeId(studentData.degree_id ? String(studentData.degree_id) : '');
        setSelectedMajorId(studentData.major_id ? String(studentData.major_id) : '');

        if (studentData.preferences) {
          setPreferredSubjects(studentData.preferences.preferred_subject_types || []);
          setDislikedSubjects(studentData.preferences.disliked_subject_types || []);
        }

        if (studentData.institution_id) {
          try {
            const [insts, degs] = await Promise.all([
              api.institutes.list(),
              api.degrees.list(studentData.institution_id),
            ]);
            const inst = insts.find((i) => i.id === studentData.institution_id);
            if (inst) setInstitute(inst);
            setAvailableDegrees(degs.length > 0 ? degs : await api.degrees.list());
          } catch (err) {
            console.warn('Could not load institute/degrees:', err);
          }
        } else {
          try {
            const degs = await api.degrees.list();
            setAvailableDegrees(degs);
          } catch (err) {
            console.warn('Could not load degrees:', err);
          }
        }

        if (studentData.degree_id) {
          try {
            const majors = await api.majors.list(studentData.degree_id);
            setAvailableMajors(majors);
          } catch (err) {
            console.warn('Could not load degree majors:', err);
          }
        }
      } catch (err) {
        setError(err.message || 'Failed to load student profile.');
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, [user]);

  const handleDegreeChange = async (newDegreeId) => {
    setSelectedDegreeId(newDegreeId);
    setSelectedMajorId('');
    if (newDegreeId) {
      try {
        const majors = await api.majors.list(Number(newDegreeId));
        setAvailableMajors(majors);
      } catch (err) {
        console.warn('Could not load majors for degree:', err);
        setAvailableMajors([]);
      }
    } else {
      setAvailableMajors([]);
    }
  };

  const setSubjectPreference = (subject, status) => {
    if (status === 'preferred') {
      if (!preferredSubjects.includes(subject)) {
        setPreferredSubjects([...preferredSubjects, subject]);
      }
      setDislikedSubjects(dislikedSubjects.filter((s) => s !== subject));
    } else if (status === 'disliked') {
      if (!dislikedSubjects.includes(subject)) {
        setDislikedSubjects([...dislikedSubjects, subject]);
      }
      setPreferredSubjects(preferredSubjects.filter((s) => s !== subject));
    } else {
      // neutral
      setPreferredSubjects(preferredSubjects.filter((s) => s !== subject));
      setDislikedSubjects(dislikedSubjects.filter((s) => s !== subject));
    }
  };

  const handleResetPreferences = () => {
    setPreferredSubjects([]);
    setDislikedSubjects([]);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!student) return;
    if (user?.role === 'student' && !selectedDegreeId) {
      setError('Please select a degree program to complete your profile.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const payload = {
        degree_id: selectedDegreeId ? Number(selectedDegreeId) : null,
        major_id: selectedMajorId ? Number(selectedMajorId) : null,
        preferences: {
          preferred_subject_types: preferredSubjects,
          disliked_subject_types: dislikedSubjects,
        },
      };

      const updated = await api.students.update(student.id, payload);
      setStudent(updated);
      setSelectedDegreeId(updated.degree_id ? String(updated.degree_id) : '');
      setSelectedMajorId(updated.major_id ? String(updated.major_id) : '');
      const refreshed = await refreshUser();
      if (user?.role === 'student' && !refreshed?.has_transcript) {
        navigate('/transcript', { state: { fromProfileSetup: true } });
        return;
      }
      setSuccess('Profile saved! Your academic program and subject preferences have been updated.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message || 'Failed to update student profile.');
    } finally {
      setSaving(false);
    }
  };

  const currentDegreeObj = availableDegrees.find((d) => String(d.id) === String(selectedDegreeId));
  const currentMajorObj = availableMajors.find((m) => String(m.id) === String(selectedMajorId));

  const neutralCount = useMemo(() => {
    return subjectEnums.filter(
      (s) => !preferredSubjects.includes(s) && !dislikedSubjects.includes(s)
    ).length;
  }, [subjectEnums, preferredSubjects, dislikedSubjects]);

  const filteredSubjectEnums = useMemo(() => {
    return subjectEnums.filter((subj) => {
      const matchesSearch = subj.toLowerCase().includes(subjectSearch.toLowerCase());
      if (!matchesSearch) return false;
      const isPref = preferredSubjects.includes(subj);
      const isDis = dislikedSubjects.includes(subj);
      if (subjectFilter === 'preferred') return isPref;
      if (subjectFilter === 'disliked') return isDis;
      if (subjectFilter === 'neutral') return !isPref && !isDis;
      return true;
    });
  }, [subjectEnums, subjectSearch, subjectFilter, preferredSubjects, dislikedSubjects]);

  const initials = (student?.name || user?.email || 'ST')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="page-container" style={{ minHeight: '100vh', background: '#f4f8f5' }}>
      <Navbar />

      <main className="content-wrap" style={{ maxWidth: '1040px', padding: '28px 24px 80px 24px' }}>
        {/* Student Onboarding Banner */}
        {user?.role === 'student' && !onboardingComplete && (
          <div
            style={{
              background: '#fffbeb',
              border: '1.5px solid #fcd34d',
              borderRadius: '16px',
              padding: '20px 24px',
              marginBottom: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: '#fef3c7',
                  color: '#b45309',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Lock size={18} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#78350f' }}>
                  Complete Your Account Setup to Unlock GradPath
                </h2>
                <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#92400e' }}>
                  Both steps below are required before accessing Dashboard, Recommendations, or Simulation.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <div
                style={{
                  flex: '1 1 240px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: profileComplete ? '#f0fdf4' : '#ffffff',
                  border: `1px solid ${profileComplete ? '#86efac' : '#f59e0b'}`,
                  color: profileComplete ? '#166534' : '#78350f',
                  fontSize: '13px',
                  fontWeight: 700,
                }}
              >
                {profileComplete ? <CheckCircle2 size={17} /> : <span style={{ width: '20px', height: '20px', borderRadius: '9999px', background: '#f59e0b', color: '#ffffff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 800 }}>1</span>}
                <span>1. Complete Your Profile {profileComplete ? '✓' : '(Required Now)'}</span>
              </div>

              <div
                style={{
                  flex: '1 1 240px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: hasTranscript ? '#f0fdf4' : '#f9fafb',
                  border: `1px solid ${hasTranscript ? '#86efac' : '#d1d5db'}`,
                  color: hasTranscript ? '#166534' : '#6b7280',
                  fontSize: '13px',
                  fontWeight: 700,
                }}
              >
                {hasTranscript ? <CheckCircle2 size={17} /> : <span style={{ width: '20px', height: '20px', borderRadius: '9999px', background: profileComplete ? '#f59e0b' : '#9ca3af', color: '#ffffff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 800 }}>2</span>}
                <span>2. Upload or Add Transcript {hasTranscript ? '✓' : profileComplete ? '(Next Step)' : '(Pending)'}</span>
              </div>
            </div>
          </div>
        )}

        {/* Notifications */}
        {error && (
          <div className="alert-error" style={{ marginBottom: '20px' }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="alert-success" style={{ marginBottom: '20px' }}>
            <CheckCircle2 size={20} />
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div style={{
            textAlign: 'center',
            padding: '70px 20px',
            background: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e1ebe4',
          }}>
            <p style={{ fontWeight: 700, fontSize: '17px', color: '#1a4731' }}>
              Loading your academic profile...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSave}>
            {/* ============================================================ */}
            {/* 1. HERO PROFILE BANNER */}
            {/* ============================================================ */}
            <div style={{
              background: 'linear-gradient(135deg, #1a4731 0%, #245e42 100%)',
              borderRadius: '20px',
              padding: '30px 32px',
              color: '#ffffff',
              marginBottom: '24px',
              boxShadow: '0 14px 28px -8px rgba(26, 71, 49, 0.25)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '22px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                <div style={{
                  width: '72px',
                  height: '72px',
                  borderRadius: '18px',
                  background: 'rgba(255, 255, 255, 0.14)',
                  border: '2px solid rgba(255, 255, 255, 0.28)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '26px',
                  fontWeight: 800,
                  color: '#ffffff',
                }}>
                  {initials}
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#ffffff', margin: 0 }}>
                      {student?.name}
                    </h1>
                    <span style={{
                      background: 'rgba(255, 255, 255, 0.18)',
                      color: '#e8f3ed',
                      padding: '4px 12px',
                      borderRadius: '9999px',
                      fontSize: '12px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}>
                      Student Profile
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', fontSize: '13.5px', color: '#d1e6d9' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Mail size={14} />
                      <span>{student?.email}</span>
                    </span>
                    <span>&bull;</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Building2 size={14} />
                      <span>{institute?.name || 'Academic Institution'}</span>
                    </span>
                    <span>&bull;</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={14} />
                      <span>Enrolled: {student?.semester_of_enrollment || 'Winter 2026'}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {profileComplete && (
                  <Link
                    to="/transcript"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      background: 'rgba(255, 255, 255, 0.14)',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      color: '#ffffff',
                      padding: '10px 16px',
                      borderRadius: '12px',
                      fontSize: '13.5px',
                      fontWeight: 700,
                    }}
                  >
                    <BookOpen size={15} />
                    <span>Transcript PDF</span>
                  </Link>
                )}

                {onboardingComplete && (
                  <>
                    <Link
                      to="/dashboard"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px',
                        background: 'rgba(255, 255, 255, 0.14)',
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        color: '#ffffff',
                        padding: '10px 16px',
                        borderRadius: '12px',
                        fontSize: '13.5px',
                        fontWeight: 700,
                      }}
                    >
                      <LayoutDashboard size={15} />
                      <span>Dashboard</span>
                    </Link>

                    <Link
                      to="/recommendations"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px',
                        background: '#d66838',
                        color: '#ffffff',
                        padding: '10px 16px',
                        borderRadius: '12px',
                        fontSize: '13.5px',
                        fontWeight: 700,
                        boxShadow: '0 4px 12px rgba(214, 104, 56, 0.3)',
                      }}
                    >
                      <Sparkles size={15} />
                      <span>Recommendations</span>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* ============================================================ */}
            {/* 2. QUICK ACADEMIC METRIC TILES */}
            {/* ============================================================ */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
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
                    Cumulative GPA
                  </div>
                  <div style={{ fontSize: '21px', fontWeight: 900, color: '#1a4731' }}>
                    {student?.gpa !== null && student?.gpa !== undefined ? Number(student.gpa).toFixed(2) : '0.00'}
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
                <div style={{ padding: '10px', borderRadius: '12px', background: '#fef3c7', color: '#92400e' }}>
                  <GraduationCap size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                    Program Duration
                  </div>
                  <div style={{ fontSize: '17px', fontWeight: 800, color: '#111827' }}>
                    {currentDegreeObj ? `${currentDegreeObj.year_count || 4} Academic Years` : 'Undeclared'}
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
                    Elective Requirement
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: student?.electives ? '#15803d' : '#6b21a8' }}>
                    {student?.electives
                      ? 'Completed ✓'
                      : `${institute?.elective_count ?? 4} Electives (${institute?.elective_credit_hours ?? 12} Cr)`}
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
                <div style={{ padding: '10px', borderRadius: '12px', background: '#fff7ed', color: '#d66838' }}>
                  <Building2 size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                    Semester Credit Limits
                  </div>
                  <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#111827' }}>
                    {institute?.semester_credit_hour_limit ?? 18} Cr Regular &bull; {institute?.summer_credit_hour_limit ?? 6} Cr Summer
                  </div>
                </div>
              </div>
            </div>

            {/* ============================================================ */}
            {/* 3. DEGREE & MAJOR DECLARATION CARD */}
            {/* ============================================================ */}
            <div style={{
              background: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #d5e3da',
              padding: '28px',
              marginBottom: '26px',
              boxShadow: '0 4px 12px rgba(26, 71, 49, 0.04)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ padding: '9px', background: '#eaf4ee', borderRadius: '10px', color: '#1a4731' }}>
                    <Layers size={20} />
                  </div>
                  <div>
                    <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#111827', margin: 0 }}>
                      Degree & Major Declaration
                    </h2>
                    <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                      Select your degree curriculum and specialized major track.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{
                    padding: '5px 12px',
                    borderRadius: '9999px',
                    fontSize: '12px',
                    fontWeight: 700,
                    background: selectedDegreeId ? '#dcfce7' : '#fef3c7',
                    color: selectedDegreeId ? '#166534' : '#92400e',
                  }}>
                    Degree: {currentDegreeObj?.name || 'Undeclared'}
                  </span>
                  <span style={{
                    padding: '5px 12px',
                    borderRadius: '9999px',
                    fontSize: '12px',
                    fontWeight: 700,
                    background: selectedMajorId ? '#dcfce7' : '#fef3c7',
                    color: selectedMajorId ? '#166534' : '#92400e',
                  }}>
                    Major: {selectedMajorId ? (currentMajorObj?.name || 'Declared') : 'Undeclared'}
                  </span>
                </div>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '18px',
                marginBottom: '18px',
              }}>
                {/* Degree Select */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" htmlFor="degree-select" style={{ fontSize: '13.5px', fontWeight: 700, color: '#374151', marginBottom: '6px' }}>
                    Enrolled Degree Program
                  </label>
                  <div className="input-wrapper">
                    <select
                      id="degree-select"
                      className="form-select"
                      value={selectedDegreeId}
                      onChange={(e) => handleDegreeChange(e.target.value)}
                      required
                      style={{ fontSize: '14.5px', padding: '12px 38px 12px 14px', borderRadius: '10px' }}
                    >
                      <option value="" disabled>-- Select your Degree Program (Required) --</option>
                      {availableDegrees.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.year_count || 4} Years • {d.courses?.length || 0} Core Courses)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Major Select */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" htmlFor="major-select" style={{ fontSize: '13.5px', fontWeight: 700, color: '#374151', marginBottom: '6px' }}>
                    Declared Major Track
                  </label>
                  <div className="input-wrapper">
                    <select
                      id="major-select"
                      className="form-select"
                      value={selectedMajorId}
                      onChange={(e) => setSelectedMajorId(e.target.value)}
                      disabled={!selectedDegreeId}
                      style={{
                        fontSize: '14.5px',
                        padding: '12px 38px 12px 14px',
                        borderRadius: '10px',
                        backgroundColor: !selectedDegreeId ? '#f3f4f6' : '#ffffff',
                        cursor: !selectedDegreeId ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <option value="">-- Undeclared (No Major) --</option>
                      {availableMajors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.courses?.length || 0} Major Courses)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Active Curriculum Preview */}
              {!selectedDegreeId ? (
                <div style={{
                  padding: '14px 18px',
                  background: '#fffbeb',
                  borderRadius: '12px',
                  border: '1px solid #fde68a',
                  fontSize: '13.5px',
                  color: '#92400e',
                }}>
                  <strong>Notice:</strong> Select a degree program above to configure your core curriculum and view available majors.
                </div>
              ) : (
                <div style={{
                  padding: '16px 18px',
                  background: '#f8faf9',
                  borderRadius: '12px',
                  border: '1px solid #e1ebe4',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}>
                  <div style={{ fontSize: '13.5px', color: '#1a4731', fontWeight: 600 }}>
                    <strong>Selected Degree:</strong> {currentDegreeObj?.name} ({currentDegreeObj?.courses?.length || 0} core courses)
                  </div>
                  {currentMajorObj && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>
                        {currentMajorObj.name} Major Courses:
                      </span>
                      {(currentMajorObj.courses || []).map((code) => (
                        <span
                          key={code}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            background: '#eaf4ee',
                            color: '#1a4731',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          <span>{code}</span>
                          {onboardingComplete && (
                            <Link
                              to={`/courses/${encodeURIComponent(code)}`}
                              style={{
                                padding: '1px 6px',
                                borderRadius: '4px',
                                background: '#1a4731',
                                color: '#ffffff',
                                fontSize: '10.5px',
                                fontWeight: 700,
                              }}
                            >
                              Details
                            </Link>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ============================================================ */}
            {/* 4. SUBJECT PREFERENCES CARD (Server SubjectType Enums) */}
            {/* ============================================================ */}
            <div style={{
              background: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e1ebe4',
              padding: '28px',
              marginBottom: '28px',
              boxShadow: '0 4px 12px rgba(26, 71, 49, 0.04)',
            }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: '16px',
                marginBottom: '18px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ padding: '9px', background: '#fff7ed', borderRadius: '10px', color: '#d66838' }}>
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#111827', margin: 0 }}>
                      Academic Subject Preferences
                    </h2>
                    <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                      Official server subject categories used by the 10-point AI & algorithmic recommendation engine (+1.5 pts Preferred, +0.75 pts Neutral, 0.0 pts Disliked).
                    </p>
                  </div>
                </div>

                {(preferredSubjects.length > 0 || dislikedSubjects.length > 0) && (
                  <button
                    type="button"
                    onClick={handleResetPreferences}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '9999px',
                      background: '#f3f4f6',
                      color: '#4b5563',
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}
                  >
                    <RotateCcw size={13} />
                    <span>Reset All to Neutral</span>
                  </button>
                )}
              </div>

              {/* Filter & Search Toolbar */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '14px 16px',
                background: '#f8faf9',
                borderRadius: '12px',
                border: '1px solid #edf2ee',
                marginBottom: '20px',
              }}>
                {/* Filter Tabs */}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setSubjectFilter('all')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '9999px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      background: subjectFilter === 'all' ? '#1a4731' : '#ffffff',
                      color: subjectFilter === 'all' ? '#ffffff' : '#374151',
                      border: '1px solid #d5e3da',
                    }}
                  >
                    All Subjects ({subjectEnums.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubjectFilter('preferred')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '9999px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      background: subjectFilter === 'preferred' ? '#15803d' : '#f0fdf4',
                      color: subjectFilter === 'preferred' ? '#ffffff' : '#166534',
                      border: '1px solid #bbf7d0',
                    }}
                  >
                    ♥ Preferred ({preferredSubjects.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubjectFilter('neutral')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '9999px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      background: subjectFilter === 'neutral' ? '#475569' : '#f8fafc',
                      color: subjectFilter === 'neutral' ? '#ffffff' : '#475569',
                      border: '1px solid #cbd5e1',
                    }}
                  >
                    Neutral ({neutralCount})
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubjectFilter('disliked')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '9999px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      background: subjectFilter === 'disliked' ? '#dc2626' : '#fef2f2',
                      color: subjectFilter === 'disliked' ? '#ffffff' : '#991b1b',
                      border: '1px solid #fecaca',
                    }}
                  >
                    👎 Disliked ({dislikedSubjects.length})
                  </button>
                </div>

                {/* Search Input */}
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    placeholder="Filter subjects..."
                    value={subjectSearch}
                    onChange={(e) => setSubjectSearch(e.target.value)}
                    style={{
                      padding: '7px 12px 7px 32px',
                      borderRadius: '8px',
                      border: '1px solid #d3dfd8',
                      fontSize: '13px',
                      width: '200px',
                      outline: 'none',
                      background: '#ffffff',
                    }}
                  />
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '9px', color: '#6b7280' }} />
                </div>
              </div>

              {/* 2-Column Responsive Subject Enum Cards Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
                gap: '12px',
              }}>
                {filteredSubjectEnums.map((type) => {
                  const isPref = preferredSubjects.includes(type);
                  const isDis = dislikedSubjects.includes(type);
                  const isNeutral = !isPref && !isDis;

                  return (
                    <div
                      key={type}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '14px 16px',
                        borderRadius: '12px',
                        background: isPref ? '#f0fdf4' : isDis ? '#fef2f2' : '#ffffff',
                        border: `1.5px solid ${isPref ? '#86efac' : isDis ? '#fca5a5' : '#e5ede8'}`,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          color: isPref ? '#14532d' : isDis ? '#7f1d1d' : '#1f2937',
                        }}>
                          {type}
                        </div>
                        <div style={{
                          fontSize: '11.5px',
                          fontWeight: 600,
                          color: isPref ? '#15803d' : isDis ? '#dc2626' : '#6b7280',
                          marginTop: '2px',
                        }}>
                          {isPref
                            ? 'Preferred (+1.5 base pts + AI boost)'
                            : isDis
                            ? 'Disliked (0.0 base pts)'
                            : 'Neutral (+0.75 base pts)'}
                        </div>
                      </div>

                      {/* 3-State Segmented Action Control */}
                      <div style={{
                        display: 'inline-flex',
                        background: '#f1f5f9',
                        padding: '3px',
                        borderRadius: '9999px',
                        border: '1px solid #e2e8f0',
                        flexShrink: 0,
                      }}>
                        <button
                          type="button"
                          onClick={() => setSubjectPreference(type, 'preferred')}
                          title="Mark as Preferred (+1.5 pts)"
                          style={{
                            padding: '5px 10px',
                            borderRadius: '9999px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: isPref ? '#15803d' : 'transparent',
                            color: isPref ? '#ffffff' : '#475569',
                          }}
                        >
                          <Heart size={12} />
                          <span>Prefer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSubjectPreference(type, 'neutral')}
                          title="Mark as Neutral (+0.75 pts)"
                          style={{
                            padding: '5px 10px',
                            borderRadius: '9999px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: isNeutral ? '#475569' : 'transparent',
                            color: isNeutral ? '#ffffff' : '#64748b',
                          }}
                        >
                          <Scale size={12} />
                          <span>Neutral</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSubjectPreference(type, 'disliked')}
                          title="Mark as Disliked (0.0 pts)"
                          style={{
                            padding: '5px 10px',
                            borderRadius: '9999px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: isDis ? '#dc2626' : 'transparent',
                            color: isDis ? '#ffffff' : '#475569',
                          }}
                        >
                          <ThumbsDown size={12} />
                          <span>Dislike</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ============================================================ */}
            {/* 5. BOTTOM ACTION BAR */}
            {/* ============================================================ */}
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e1ebe4',
              padding: '18px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '14px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.04)',
            }}>
              <div style={{ fontSize: '13.5px', color: '#4b5563' }}>
                <strong>Summary:</strong> {preferredSubjects.length} Preferred &bull; {neutralCount} Neutral &bull; {dislikedSubjects.length} Disliked
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                {onboardingComplete && (
                  <Link
                    to="/dashboard"
                    className="btn-secondary-pill"
                    style={{ padding: '11px 22px', fontSize: '14px' }}
                  >
                    Cancel
                  </Link>
                )}

                <button
                  type="submit"
                  className="btn-primary-pill"
                  style={{
                    padding: '11px 28px',
                    fontSize: '14.5px',
                    borderRadius: '9999px',
                  }}
                  disabled={saving}
                >
                  {!hasTranscript && user?.role === 'student' ? <ArrowRight size={16} /> : <Save size={16} />}
                  <span>
                    {saving
                      ? 'Saving Profile...'
                      : !hasTranscript && user?.role === 'student'
                      ? 'Save & Continue to Transcript'
                      : 'Save Profile Changes'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
