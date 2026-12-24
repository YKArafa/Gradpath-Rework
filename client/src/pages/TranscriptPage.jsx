import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  FileText,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Award,
  Calendar,
  BookOpen,
  Trash2,
  Plus,
  RefreshCw,
  FileUp,
  Layers,
  ExternalLink,
  ArrowRight
} from 'lucide-react';

const ALLOWED_GRADES = [
  'A*', 'A', 'A-',
  'B+', 'B', 'B-',
  'C+', 'C', 'C-',
  'D+', 'D',
  'F', 'ABS', 'FF'
];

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

function getGradeBadgeStyle(grade) {
  const g = String(grade || '').toUpperCase().trim();
  if (['F', 'FF', 'ABS'].includes(g)) {
    return { background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca' };
  }
  if (['A*', 'A', 'A-'].includes(g)) {
    return { background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' };
  }
  if (['B+', 'B', 'B-'].includes(g)) {
    return { background: '#eaf4ee', color: '#1a4731', border: '1px solid #c6decb' };
  }
  if (['C+', 'C', 'C-'].includes(g)) {
    return { background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047' };
  }
  return { background: '#ffedd5', color: '#9a3412', border: '1px solid #fed7aa' };
}

export default function TranscriptPage() {
  const { user, profileComplete, hasTranscript, onboardingComplete, refreshUser } = useAuth();
  const location = useLocation();
  const fileInputRef = useRef(null);
  const [justCompletedOnboarding, setJustCompletedOnboarding] = useState(false);

  const [student, setStudent] = useState(null);
  const [records, setRecords] = useState({});
  const [coursesCatalog, setCoursesCatalog] = useState({});
  const [loading, setLoading] = useState(true);

  // PDF Upload & AI Extraction states
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadMode, setUploadMode] = useState('replace'); // 'replace' | 'merge'
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadElapsed, setUploadElapsed] = useState(0);

  // Manual Grade / Semester Quick-Add states
  const [manualSemesterType, setManualSemesterType] = useState('Winter');
  const [manualSemesterYear, setManualSemesterYear] = useState('2026');
  const [manualCourseCode, setManualCourseCode] = useState('');
  const [manualGrade, setManualGrade] = useState('A');
  const [savingManual, setSavingManual] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadTranscriptData = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [studentData, catalogList, transcriptData] = await Promise.all([
        api.students.get(user.id).catch(() => null),
        api.courses.list(0, 500).catch(() => []),
        api.transcripts.getByStudent(user.id).catch((err) => {
          if (err.status === 404) return { student_id: user.id, records: {} };
          throw err;
        }),
      ]);

      if (studentData) {
        setStudent(studentData);
      }

      const catalogMap = {};
      if (Array.isArray(catalogList)) {
        catalogList.forEach((c) => {
          if (c && c.code) {
            catalogMap[c.code.toUpperCase().trim()] = c;
          }
        });
      }
      setCoursesCatalog(catalogMap);
      setRecords(transcriptData?.records || {});
    } catch (err) {
      setError(err.message || 'Failed to load transcript data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTranscriptData();
  }, [user]);

  useEffect(() => {
    if (!uploadingPdf) {
      setUploadElapsed(0);
      return;
    }
    const start = Date.now();
    const interval = setInterval(() => {
      setUploadElapsed((Date.now() - start) / 1000);
    }, 100);
    return () => clearInterval(interval);
  }, [uploadingPdf]);

  const sortedSemesters = useMemo(() => {
    return Object.keys(records || {}).sort((a, b) => {
      const [yA, oA] = parseSemesterSortKey(a);
      const [yB, oB] = parseSemesterSortKey(b);
      if (yA !== yB) return yA - yB;
      return oA - oB;
    });
  }, [records]);

  const summaryStats = useMemo(() => {
    let totalEntries = 0;
    const latestByCourse = {};
    sortedSemesters.forEach((sem) => {
      const semCourses = records[sem] || {};
      Object.entries(semCourses).forEach(([code, grade]) => {
        totalEntries += 1;
        latestByCourse[code.toUpperCase().trim()] = grade;
      });
    });

    const uniqueCourses = Object.keys(latestByCourse).length;
    let passedCount = 0;
    let failedCount = 0;
    Object.values(latestByCourse).forEach((g) => {
      if (['F', 'FF', 'ABS'].includes(String(g).toUpperCase().trim())) {
        failedCount += 1;
      } else {
        passedCount += 1;
      }
    });

    return {
      semestersCount: sortedSemesters.length,
      totalEntries,
      uniqueCourses,
      passedCount,
      failedCount,
    };
  }, [records, sortedSemesters]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Please select a valid PDF file (.pdf).');
      return;
    }
    setError('');
    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Please drop a valid PDF file (.pdf).');
      return;
    }
    setError('');
    setSelectedFile(file);
  };

  const handleUploadPdf = async (e) => {
    e.preventDefault();
    if (!selectedFile || !user) return;

    setUploadingPdf(true);
    setError('');
    setSuccess('');

    try {
      const result = await api.transcripts.uploadPdf(user.id, selectedFile, uploadMode);
      setRecords(result.records || {});

      // Refresh student record to reflect newly calculated GPA & electives flag
      const updatedStudent = await api.students.get(user.id).catch(() => null);
      if (updatedStudent) {
        setStudent(updatedStudent);
      } else if (result.gpa !== undefined) {
        setStudent((prev) => (prev ? { ...prev, gpa: result.gpa } : prev));
      }

      setSuccess(
        `AI successfully extracted ${result.courses_extracted} graded course(s) across ${result.semesters_extracted} semester(s) and updated your transcript! Your cumulative GPA is now ${Number(result.gpa ?? 0).toFixed(2)}.`
      );
      const wasIncomplete = !onboardingComplete;
      const refreshed = await refreshUser();
      if (wasIncomplete && refreshed?.onboarding_complete) {
        setJustCompletedOnboarding(true);
      }
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setError(err.message || 'Failed to parse and upload transcript PDF.');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleGradeChange = async (semester, courseCode, newGrade) => {
    if (!user) return;
    setError('');
    setSuccess('');
    try {
      const updated = await api.transcripts.setGrade(user.id, {
        semester,
        course_code: courseCode,
        grade: newGrade,
      });
      setRecords(updated.records || {});
      const updatedStudent = await api.students.get(user.id).catch(() => null);
      if (updatedStudent) setStudent(updatedStudent);
      const wasIncomplete = !onboardingComplete;
      const refreshed = await refreshUser();
      if (wasIncomplete && refreshed?.onboarding_complete) {
        setJustCompletedOnboarding(true);
      }
      setSuccess(`Updated grade for ${courseCode} in ${semester} to ${newGrade}.`);
    } catch (err) {
      setError(err.message || 'Failed to update course grade.');
    }
  };

  const handleRemoveCourseFromSemester = async (semester, courseCode) => {
    if (!user) return;
    if (summaryStats.totalEntries <= 1) {
      setError('Your transcript cannot be empty. Keep at least one course or add another course before removing this one.');
      return;
    }
    setError('');
    setSuccess('');
    try {
      const nextRecords = JSON.parse(JSON.stringify(records || {}));
      if (nextRecords[semester]) {
        delete nextRecords[semester][courseCode];
        if (Object.keys(nextRecords[semester]).length === 0) {
          delete nextRecords[semester];
        }
      }
      const updated = await api.transcripts.updateByStudent(user.id, nextRecords);
      setRecords(updated.records || {});
      const updatedStudent = await api.students.get(user.id).catch(() => null);
      if (updatedStudent) setStudent(updatedStudent);
      const wasIncomplete = !onboardingComplete;
      const refreshed = await refreshUser();
      if (wasIncomplete && refreshed?.onboarding_complete) {
        setJustCompletedOnboarding(true);
      }
      setSuccess(`Removed ${courseCode} from ${semester}.`);
    } catch (err) {
      setError(err.message || 'Failed to remove course from transcript.');
    }
  };

  const handleAddManualGrade = async (e) => {
    e.preventDefault();
    if (!user || !manualCourseCode.trim()) return;
    setSavingManual(true);
    setError('');
    setSuccess('');
    try {
      const semesterName = `${manualSemesterType} ${manualSemesterYear.trim()}`;
      const cleanCode = manualCourseCode.toUpperCase().replace(/[\s\-_]+/g, '');
      const updated = await api.transcripts.setGrade(user.id, {
        semester: semesterName,
        course_code: cleanCode,
        grade: manualGrade,
      });
      setRecords(updated.records || {});
      setManualCourseCode('');
      const updatedStudent = await api.students.get(user.id).catch(() => null);
      if (updatedStudent) setStudent(updatedStudent);
      const wasIncomplete = !onboardingComplete;
      const refreshed = await refreshUser();
      if (wasIncomplete && refreshed?.onboarding_complete) {
        setJustCompletedOnboarding(true);
      }
      setSuccess(`Added ${cleanCode} (${manualGrade}) to ${semesterName}.`);
    } catch (err) {
      setError(err.message || 'Failed to add course grade.');
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div className="page-container" style={{ minHeight: '100vh', background: '#f4f8f5' }}>
      <Navbar />

      <main className="content-wrap" style={{ maxWidth: '1080px', padding: '28px 24px 80px 24px' }}>
        {/* Student Onboarding Banner (Step 2 of 2) */}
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
            <div>
              <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#78350f' }}>
                {location.state?.fromProfileSetup
                  ? 'Step 1 Saved! Now Set Up Your Transcript'
                  : 'Step 2 of 2: Set Up Your Transcript to Unlock GradPath'}
              </h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#92400e' }}>
                Upload your transcript PDF or manually add at least one course grade below. Your transcript cannot be empty.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <div
                style={{
                  flex: '1 1 240px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: '#f0fdf4',
                  border: '1px solid #86efac',
                  color: '#166534',
                  fontSize: '13px',
                  fontWeight: 700,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={17} />
                  <span>1. Profile Complete ✓</span>
                </span>
                <Link to="/profile" style={{ fontSize: '12px', color: '#15803d', textDecoration: 'underline' }}>
                  Edit
                </Link>
              </div>

              <div
                style={{
                  flex: '1 1 240px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: '#ffffff',
                  border: '1px solid #f59e0b',
                  color: '#78350f',
                  fontSize: '13px',
                  fontWeight: 700,
                }}
              >
                <span style={{ width: '20px', height: '20px', borderRadius: '9999px', background: '#f59e0b', color: '#ffffff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 800 }}>2</span>
                <span>2. Set Up Your Transcript (Required)</span>
              </div>
            </div>
          </div>
        )}

        {/* Setup Complete Callout */}
        {justCompletedOnboarding && onboardingComplete && (
          <div
            style={{
              background: '#f0fdf4',
              border: '1.5px solid #86efac',
              borderRadius: '16px',
              padding: '18px 24px',
              marginBottom: '22px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <CheckCircle2 size={24} color="#15803d" />
              <div>
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#14532d' }}>
                  Setup Complete!
                </h2>
                <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#166534' }}>
                  Your profile and transcript are ready. You can add more courses now or head to your dashboard.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '10px 18px',
                borderRadius: '10px',
                background: '#1a4731',
                color: '#ffffff',
                fontSize: '13.5px',
                fontWeight: 700,
              }}
            >
              <span>Go to Dashboard</span>
              <ArrowRight size={16} />
            </Link>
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

        {/* ============================================================ */}
        {/* 1. HERO HEADER BANNER */}
        {/* ============================================================ */}
        <div
          style={{
            background: 'linear-gradient(135deg, #1a4731 0%, #245e42 100%)',
            borderRadius: '20px',
            padding: '28px 32px',
            color: '#ffffff',
            marginBottom: '24px',
            boxShadow: '0 14px 28px -8px rgba(26, 71, 49, 0.25)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '20px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <span
                style={{
                  background: 'rgba(255, 255, 255, 0.16)',
                  color: '#e8f3ed',
                  padding: '4px 12px',
                  borderRadius: '9999px',
                  fontSize: '12px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Sparkles size={13} />
                <span>AI-Powered Transcript Sync</span>
              </span>
            </div>
            <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#ffffff', margin: '0 0 6px 0' }}>
              Academic Transcript & PDF Importer
            </h1>
            <p style={{ fontSize: '14px', color: '#d1e6d9', margin: 0, maxWidth: '640px' }}>
              Upload your official university transcript PDF. Our Gemini AI service extracts your semester records and updates your cumulative GPA and degree progress.
            </p>
          </div>

          {onboardingComplete && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Link
                to="/dashboard"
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
                }}
              >
                <span>View Progress Dashboard</span>
              </Link>
            </div>
          )}
        </div>

        {/* ============================================================ */}
        {/* 2. SUMMARY METRIC TILES */}
        {/* ============================================================ */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '16px',
            marginBottom: '24px',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #e1ebe4',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}
          >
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

          <div
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #e1ebe4',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}
          >
            <div style={{ padding: '10px', borderRadius: '12px', background: '#fef3c7', color: '#92400e' }}>
              <Calendar size={22} />
            </div>
            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                Recorded Semesters
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: '#111827' }}>
                {summaryStats.semestersCount}
              </div>
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #e1ebe4',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}
          >
            <div style={{ padding: '10px', borderRadius: '12px', background: '#dcfce7', color: '#15803d' }}>
              <BookOpen size={22} />
            </div>
            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                Passed Courses
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: '#15803d' }}>
                {summaryStats.passedCount}{' '}
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#6b7280' }}>
                  / {summaryStats.uniqueCourses} unique
                </span>
              </div>
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #e1ebe4',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}
          >
            <div style={{ padding: '10px', borderRadius: '12px', background: '#fff7ed', color: '#d66838' }}>
              <Layers size={22} />
            </div>
            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>
                Total Attempts Logged
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: '#111827' }}>
                {summaryStats.totalEntries}
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* 3. PDF UPLOAD & AI EXTRACTION CARD */}
        {/* ============================================================ */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #d5e3da',
            padding: '28px',
            marginBottom: '24px',
            boxShadow: '0 4px 12px rgba(26, 71, 49, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ padding: '10px', background: '#eaf4ee', borderRadius: '12px', color: '#1a4731' }}>
                <FileUp size={22} />
              </div>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#111827', margin: 0 }}>
                  Upload Transcript PDF
                </h2>
                <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                  Our AI service parses your PDF and returns strict JSON matching GradPath&apos;s semester and grading schema.
                </p>
              </div>
            </div>

            {/* Mode Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f4f8f5', padding: '5px', borderRadius: '10px', border: '1px solid #d5e3da' }}>
              <button
                type="button"
                onClick={() => setUploadMode('replace')}
                style={{
                  padding: '6px 12px',
                  borderRadius: '7px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  background: uploadMode === 'replace' ? '#1a4731' : 'transparent',
                  color: uploadMode === 'replace' ? '#ffffff' : '#374151',
                }}
              >
                Replace Existing
              </button>
              <button
                type="button"
                onClick={() => setUploadMode('merge')}
                style={{
                  padding: '6px 12px',
                  borderRadius: '7px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  background: uploadMode === 'merge' ? '#1a4731' : 'transparent',
                  color: uploadMode === 'merge' ? '#ffffff' : '#374151',
                }}
              >
                Merge with Existing
              </button>
            </div>
          </div>

          <form onSubmit={handleUploadPdf}>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: `2px dashed ${isDragging ? '#1a4731' : selectedFile ? '#15803d' : '#bfd4c7'}`,
                background: isDragging ? '#eaf4ee' : selectedFile ? '#f0fdf4' : '#f8faf9',
                borderRadius: '14px',
                padding: '32px 24px',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                marginBottom: '18px',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />

              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '14px',
                  background: selectedFile ? '#dcfce7' : '#eaf4ee',
                  color: selectedFile ? '#15803d' : '#1a4731',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px auto',
                }}
              >
                {selectedFile ? <FileText size={26} /> : <Upload size={26} />}
              </div>

              {selectedFile ? (
                <div>
                  <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#15803d', marginBottom: '4px' }}>
                    {selectedFile.name}
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#4b5563' }}>
                    {(selectedFile.size / 1024).toFixed(1)} KB &bull; Ready for AI extraction ({uploadMode === 'replace' ? 'Will replace current transcript' : 'Will merge into current transcript'})
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: '#111827', marginBottom: '4px' }}>
                    Click to select a PDF file or drag and drop it here
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#6b7280' }}>
                    Supports official university transcript PDFs up to 20 MB
                  </div>
                </div>
              )}
            </div>

            {uploadingPdf && (
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #86efac',
                  borderRadius: '12px',
                  padding: '16px 20px',
                  marginBottom: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <style>{`@keyframes gradpath-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <RefreshCw
                      size={18}
                      color="#15803d"
                      style={{ animation: 'gradpath-spin 1s linear infinite' }}
                    />
                    <span style={{ fontSize: '14px', fontWeight: 800, color: '#14532d' }}>
                      {uploadElapsed < 1.5
                        ? 'Step 1/3: Uploading PDF & reading course catalog...'
                        : uploadElapsed < 6.0
                        ? 'Step 2/3: Gemini AI extracting semester records & normalizing grades...'
                        : 'Step 3/3: Storing transcript JSON & recalculating cumulative GPA...'}
                    </span>
                  </div>
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: '9999px',
                      background: '#dcfce7',
                      color: '#15803d',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {uploadElapsed.toFixed(1)}s
                  </span>
                </div>
                <div style={{ width: '100%', height: '6px', background: '#dcfce7', borderRadius: '9999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(95, 15 + uploadElapsed * 12)}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #1a4731, #15803d)',
                      transition: 'width 0.2s linear',
                    }}
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              {selectedFile && !uploadingPdf && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '10px',
                    background: '#f3f4f6',
                    color: '#374151',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  Clear File
                </button>
              )}

              <button
                type="submit"
                disabled={!selectedFile || uploadingPdf}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 24px',
                  borderRadius: '10px',
                  background: !selectedFile || uploadingPdf ? '#9ca3af' : '#1a4731',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: !selectedFile || uploadingPdf ? 'not-allowed' : 'pointer',
                  boxShadow: !selectedFile || uploadingPdf ? 'none' : '0 4px 12px rgba(26, 71, 49, 0.2)',
                }}
              >
                {uploadingPdf ? (
                  <>
                    <RefreshCw size={16} />
                    <span>Analyzing PDF with Gemini AI...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>Extract &amp; Save Transcript</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* ============================================================ */}
        {/* 4. MANUAL QUICK-ADD COURSE GRADE BAR */}
        {/* ============================================================ */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e1ebe4',
            padding: '22px 26px',
            marginBottom: '24px',
          }}
        >
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#111827', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Plus size={18} color="#1a4731" />
            <span>Add or Update Individual Course Grade</span>
          </div>

          <form
            onSubmit={handleAddManualGrade}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '12px',
              alignItems: 'end',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '4px' }}>
                Term
              </label>
              <select
                className="form-select"
                value={manualSemesterType}
                onChange={(e) => setManualSemesterType(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: '9px', fontSize: '13.5px' }}
              >
                <option value="Winter">Winter</option>
                <option value="Spring">Spring</option>
                <option value="Summer round 1">Summer round 1</option>
                <option value="Summer round 2">Summer round 2</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '4px' }}>
                Year
              </label>
              <input
                type="number"
                min="2015"
                max="2035"
                className="form-input"
                value={manualSemesterYear}
                onChange={(e) => setManualSemesterYear(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: '9px', fontSize: '13.5px', width: '100%' }}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '4px' }}>
                Course Code
              </label>
              <input
                type="text"
                placeholder="e.g. CSEN104"
                className="form-input"
                value={manualCourseCode}
                onChange={(e) => setManualCourseCode(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: '9px', fontSize: '13.5px', width: '100%' }}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '4px' }}>
                Grade
              </label>
              <select
                className="form-select"
                value={manualGrade}
                onChange={(e) => setManualGrade(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: '9px', fontSize: '13.5px' }}
              >
                {ALLOWED_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <button
                type="submit"
                disabled={savingManual || !manualCourseCode.trim()}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  borderRadius: '9px',
                  background: '#1a4731',
                  color: '#ffffff',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: savingManual ? 'not-allowed' : 'pointer',
                }}
              >
                {savingManual ? 'Saving...' : 'Save Grade'}
              </button>
            </div>
          </form>
        </div>

        {/* ============================================================ */}
        {/* 5. SEMESTER-BY-SEMESTER TRANSCRIPT RECORDS */}
        {/* ============================================================ */}
        {loading ? (
          <div
            style={{
              textAlign: 'center',
              padding: '60px 20px',
              background: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e1ebe4',
            }}
          >
            <p style={{ fontWeight: 700, fontSize: '16px', color: '#1a4731' }}>
              Loading your transcript records...
            </p>
          </div>
        ) : sortedSemesters.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '56px 24px',
              background: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e1ebe4',
            }}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '16px',
                background: '#eaf4ee',
                color: '#1a4731',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px auto',
              }}
            >
              <FileText size={28} />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#111827', margin: '0 0 6px 0' }}>
              No Transcript Records Found Yet
            </h3>
            <p style={{ fontSize: '13.5px', color: '#6b7280', maxWidth: '460px', margin: '0 auto' }}>
              Upload a PDF of your academic transcript above to automatically populate your semesters and grades using our AI service, or add individual course grades manually.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {sortedSemesters.map((semester, idx) => {
              const semCourses = records[semester] || {};
              const courseEntries = Object.entries(semCourses);
              const semCredits = courseEntries.reduce((acc, [code]) => {
                const cObj = coursesCatalog[code.toUpperCase().trim()];
                return acc + (cObj?.credit_hours ?? 3);
              }, 0);

              return (
                <div
                  key={semester}
                  style={{
                    background: '#ffffff',
                    borderRadius: '16px',
                    border: '1px solid #d5e3da',
                    overflow: 'hidden',
                    boxShadow: '0 3px 10px rgba(26, 71, 49, 0.03)',
                  }}
                >
                  {/* Semester Header */}
                  <div
                    style={{
                      padding: '16px 22px',
                      background: '#f8faf9',
                      borderBottom: '1px solid #e1ebe4',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span
                        style={{
                          padding: '4px 10px',
                          borderRadius: '7px',
                          background: '#1a4731',
                          color: '#ffffff',
                          fontSize: '11.5px',
                          fontWeight: 800,
                        }}
                      >
                        Semester {idx + 1}
                      </span>
                      <h3 style={{ fontSize: '17px', fontWeight: 800, color: '#111827', margin: 0 }}>
                        {semester}
                      </h3>
                    </div>

                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#4b5563' }}>
                      {courseEntries.length} Course{courseEntries.length === 1 ? '' : 's'} &bull; {semCredits} Credit Hours
                    </div>
                  </div>

                  {/* Courses Table */}
                  <div style={{ padding: '12px 22px 18px 22px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {courseEntries.map(([code, grade]) => {
                        const cleanCode = code.toUpperCase().trim();
                        const courseObj = coursesCatalog[cleanCode];
                        const badgeStyle = getGradeBadgeStyle(grade);

                        return (
                          <div
                            key={cleanCode}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '12px',
                              padding: '12px 16px',
                              borderRadius: '12px',
                              background: '#fcfdfc',
                              border: '1px solid #e6efe9',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '7px',
                                  background: '#eaf4ee',
                                  color: '#1a4731',
                                  fontSize: '13px',
                                  fontWeight: 800,
                                }}
                              >
                                {cleanCode}
                              </span>
                              <div>
                                <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#111827' }}>
                                  {courseObj?.title || cleanCode}
                                </div>
                                <div style={{ fontSize: '12px', color: '#6b7280' }}>
                                  {courseObj ? `${courseObj.credit_hours} Credit Hours` : '3 Credit Hours'}
                                  {courseObj?.subject_type ? ` • ${courseObj.subject_type}` : ''}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                              {/* Grade Selector */}
                              <select
                                aria-label={`Grade for ${cleanCode}`}
                                value={grade}
                                onChange={(e) => handleGradeChange(semester, cleanCode, e.target.value)}
                                style={{
                                  ...badgeStyle,
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  fontSize: '13px',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  outline: 'none',
                                }}
                              >
                                {ALLOWED_GRADES.map((g) => (
                                  <option key={g} value={g} style={{ background: '#ffffff', color: '#111827' }}>
                                    Grade: {g}
                                  </option>
                                ))}
                              </select>

                              {/* Course Details Link */}
                              <Link
                                to={`/courses/${encodeURIComponent(cleanCode)}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '6px 11px',
                                  borderRadius: '8px',
                                  background: '#f3f4f6',
                                  color: '#1a4731',
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  textDecoration: 'none',
                                }}
                              >
                                <span>Details &rarr;</span>
                              </Link>

                              {/* Delete Course Entry */}
                              <button
                                type="button"
                                onClick={() => handleRemoveCourseFromSemester(semester, cleanCode)}
                                disabled={summaryStats.totalEntries <= 1}
                                title={
                                  summaryStats.totalEntries <= 1
                                    ? 'Your transcript must contain at least one course'
                                    : `Remove ${cleanCode} from ${semester}`
                                }
                                style={{
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                  background: '#fef2f2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  cursor: summaryStats.totalEntries <= 1 ? 'not-allowed' : 'pointer',
                                  opacity: summaryStats.totalEntries <= 1 ? 0.45 : 1,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
