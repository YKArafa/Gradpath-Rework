import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import api from '../services/api';
import {
  Sliders,
  GraduationCap,
  Calendar,
  Search,
  AlertCircle,
  RotateCcw,
  Play,
  GripVertical,
  X,
  Lock,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  ArrowLeft,
  TrendingUp
} from 'lucide-react';

function parseSemesterKey(sem) {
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

function getNextSemester(sem, includeSummer) {
  const m = String(sem || '').trim().match(/^(.*?)\s*(\d{4})$/i);
  if (!m) return `Winter ${new Date().getFullYear()}`;
  const semName = m[1].trim().toLowerCase();
  const year = parseInt(m[2], 10);

  if (includeSummer) {
    if (semName.includes('summer round 1')) return `Summer round 2 ${year}`;
    if (semName.includes('summer round 2')) return `Winter ${year}`;
    if (semName.includes('spring') || semName.includes('summer')) return `Summer round 1 ${year}`;
    if (semName.includes('winter')) return `Spring ${year + 1}`;
  } else {
    if (semName.includes('winter')) return `Spring ${year + 1}`;
    if (semName.includes('spring') || semName.includes('summer')) return `Winter ${year}`;
  }
  return `Winter ${year}`;
}

function isSummerSemester(sem) {
  const s = String(sem || '').toLowerCase();
  return s.includes('summer round 1') || s.includes('summer round 2') || (s.includes('summer') && !s.includes('spring'));
}

function generateSemesterTimeline(startSem, targetGradYear, includeSummer) {
  if (!startSem || !targetGradYear) return [];
  const targetSem = `Spring ${targetGradYear}`;
  const [sY, sO] = parseSemesterKey(startSem);
  const [tY, tO] = parseSemesterKey(targetSem);
  if (sY === 0 || tY === 0) return [];
  if (sY > tY || (sY === tY && sO > tO)) return [];

  const list = [];
  let cur = startSem;
  for (let i = 0; i < 40; i++) {
    list.push(cur);
    const [cY, cO] = parseSemesterKey(cur);
    if (cY > tY || (cY === tY && cO >= tO)) break;
    cur = getNextSemester(cur, includeSummer);
  }
  return list;
}

function classifyWorkload(ratio) {
  if (ratio <= 0.55) return 'low';
  if (ratio <= 0.80) return 'medium';
  return 'high';
}

function getLevelStyle(level) {
  if (level === 'low') {
    return { bg: '#dcfce7', color: '#166534', border: '#86efac', label: 'Low' };
  }
  if (level === 'medium') {
    return { bg: '#fef3c7', color: '#92400e', border: '#fcd34d', label: 'Medium' };
  }
  return { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5', label: 'High' };
}

export default function SimulationPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');

  const [setup, setSetup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Simulation Board States
  const [targetGradYear, setTargetGradYear] = useState(new Date().getFullYear() + 3);
  const includeSummer = true;
  const [semesterCourses, setSemesterCourses] = useState({}); // { [semName]: [code, ...] }

  // Drag & Drop + Feedback States
  const [draggingItem, setDraggingItem] = useState(null); // { code, fromSemester: string | null }
  const [dragOverSem, setDragOverSem] = useState(null);
  const [actionAlert, setActionAlert] = useState({ type: '', message: '' });

  // Pool Filters
  const [poolSearch, setPoolSearch] = useState('');
  const [poolCategory, setPoolCategory] = useState('all');

  // Full Simulation Output
  const [runningSimulation, setRunningSimulation] = useState(false);
  const [simResult, setSimResult] = useState(null);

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
            setSetup(null);
          }
        }
      } catch (err) {
        setError(err.message || 'Failed to load students.');
      } finally {
        setLoading(false);
      }
    }
    loadInitial();
  }, [user]);

  useEffect(() => {
    async function fetchSetup() {
      if (!selectedStudentId) return;
      setLoading(true);
      setError('');
      setSimResult(null);
      setActionAlert({ type: '', message: '' });
      try {
        const data = await api.students.getSimulationSetup(selectedStudentId);
        setSetup(data);
        setTargetGradYear(data.default_graduation_year || data.min_graduation_year || new Date().getFullYear() + 3);
        setSemesterCourses({});
      } catch (err) {
        setError(err.message || 'Failed to load simulation setup.');
        setSetup(null);
      } finally {
        setLoading(false);
      }
    }
    fetchSetup();
  }, [selectedStudentId]);

  const timelineSemesters = useMemo(() => {
    if (!setup?.starting_semester) return [];
    const startSem = includeSummer
      ? (setup.starting_semester_with_summer || setup.starting_semester)
      : setup.starting_semester;
    return generateSemesterTimeline(startSem, targetGradYear, includeSummer);
  }, [setup?.starting_semester, setup?.starting_semester_with_summer, targetGradYear]);

  // Clean up courses from semesters no longer on the timeline when target year or summer toggle changes
  useEffect(() => {
    const validSet = new Set(timelineSemesters);
    setSemesterCourses((prev) => {
      const next = {};
      let removedAny = false;
      Object.entries(prev).forEach(([sem, list]) => {
        if (validSet.has(sem)) {
          next[sem] = list;
        } else if (list && list.length > 0) {
          removedAny = true;
        }
      });
      if (removedAny) {
        setSimResult(null);
      }
      return next;
    });
  }, [timelineSemesters]);

  const courseLookup = useMemo(() => {
    const map = {};
    (setup?.remaining_mandatory_courses || []).forEach((c) => {
      map[c.code] = c;
    });
    (setup?.available_elective_courses || []).forEach((c) => {
      map[c.code] = c;
    });
    return map;
  }, [setup]);

  const completedSet = useMemo(() => {
    return new Set(setup?.completed_courses || []);
  }, [setup?.completed_courses]);

  const scheduledLocationMap = useMemo(() => {
    const loc = {};
    timelineSemesters.forEach((sem, idx) => {
      (semesterCourses[sem] || []).forEach((code) => {
        loc[code] = { sem, idx };
      });
    });
    return loc;
  }, [timelineSemesters, semesterCourses]);

  const scheduledElectivesCount = useMemo(() => {
    let count = 0;
    Object.keys(scheduledLocationMap).forEach((code) => {
      if (courseLookup[code]?.category === 'Elective') count += 1;
    });
    return count;
  }, [scheduledLocationMap, courseLookup]);

  const unscheduledMandatory = useMemo(() => {
    return (setup?.remaining_mandatory_courses || []).filter((c) => !scheduledLocationMap[c.code]);
  }, [setup, scheduledLocationMap]);

  const unscheduledElectives = useMemo(() => {
    return (setup?.available_elective_courses || []).filter((c) => !scheduledLocationMap[c.code]);
  }, [setup, scheduledLocationMap]);

  const electivesRemainingToPlace = Math.max(0, (setup?.electives_needed || 0) - scheduledElectivesCount);

  const canRunFullSimulation = Boolean(
    setup?.degree_name &&
    unscheduledMandatory.length === 0 &&
    electivesRemainingToPlace === 0 &&
    timelineSemesters.length > 0
  );

  // Computes remaining counted courses before a given semester index (for Bachelor rule)
  const countRemainingBeforeSemester = (targetIdx, boardState) => {
    const completedBefore = new Set(completedSet);
    let electivesDoneBefore = 0;
    for (let i = 0; i < targetIdx; i++) {
      const sName = timelineSemesters[i];
      (boardState[sName] || []).forEach((code) => {
        completedBefore.add(code);
        if (courseLookup[code]?.category === 'Elective') electivesDoneBefore += 1;
      });
    }
    const remainingCountedMandatory = (setup?.remaining_mandatory_courses || []).filter(
      (c) => !completedBefore.has(c.code) && !c.is_internship
    ).length;
    const remElectivesNeeded = Math.max(0, (setup?.electives_needed || 0) - electivesDoneBefore);
    return remainingCountedMandatory + remElectivesNeeded;
  };

  // Checks if the entire board state satisfies every prerequisite, credit limit, eligibility, and bachelor constraint
  const validateEntireBoard = (boardState) => {
    const simCompleted = new Set(completedSet);
    let totalElectivesScheduled = 0;

    for (let idx = 0; idx < timelineSemesters.length; idx++) {
      const semName = timelineSemesters[idx];
      const list = boardState[semName] || [];
      const isSummer = isSummerSemester(semName);
      const semLower = semName.toLowerCase();
      const isWinter = semLower.includes('winter');
      const isSpring = semLower.includes('spring') && !isSummer;
      const semLimit = isSummer
        ? (setup?.summer_credit_hour_limit || 6)
        : (setup?.semester_credit_hour_limit || 18);

      let semCredits = 0;
      let semElectives = 0;

      for (const code of list) {
        const course = courseLookup[code];
        if (!course) continue;
        semCredits += course.credit_hours;

        const missingPrereqs = (course.prerequisites || []).filter((p) => !simCompleted.has(p));
        if (missingPrereqs.length > 0) {
          return {
            ok: false,
            reason: `Cannot move: '${code}' in ${semName} requires ${missingPrereqs.join(', ')} in an earlier semester.`,
          };
        }

        if (isSummer && !course.summer_eligibility) {
          return {
            ok: false,
            reason: `'${code}' is not eligible for Summer semesters (${semName}).`,
          };
        }
        if (!isSummer) {
          const elig = course.normal_semester_eligibility || 'both';
          if (elig === 'none') {
            return {
              ok: false,
              reason: `'${code}' is not offered in regular Winter or Spring semesters, so it cannot be placed in ${semName}.`,
            };
          }
          if (isWinter && elig !== 'winter' && elig !== 'both') {
            return { ok: false, reason: `'${code}' is only offered in Spring semesters, not ${semName}.` };
          }
          if (isSpring && elig !== 'spring' && elig !== 'both') {
            return { ok: false, reason: `'${code}' is only offered in Winter semesters, not ${semName}.` };
          }
        }

        if (course.bachelor) {
          const leftAtStep = countRemainingBeforeSemester(idx, boardState);
          if (leftAtStep > 4) {
            return {
              ok: false,
              reason: `Bachelor course '${code}' in ${semName} requires 4 or fewer counted courses remaining (would have ${leftAtStep} left, excluding Internship).`,
            };
          }
        }

        if (course.category === 'Elective') semElectives += 1;
      }

      if (semCredits > semLimit) {
        return {
          ok: false,
          reason: `${semName} exceeds credit limit (${semCredits} / ${semLimit} Cr max).`,
        };
      }

      totalElectivesScheduled += semElectives;
      if (totalElectivesScheduled > (setup?.electives_needed || 0)) {
        return {
          ok: false,
          reason: `Only ${setup?.electives_needed || 0} elective course(s) are needed in total.`,
        };
      }

      list.forEach((c) => simCompleted.add(c));
    }

    return { ok: true, reason: '' };
  };

  const validateDrop = (code, targetSemName, fromSemName = null) => {
    const course = courseLookup[code];
    if (!course) return { ok: false, reason: 'Unknown course.' };
    if (fromSemName === targetSemName) return { ok: true, reason: '' };

    // Build proposed board
    const proposed = {};
    timelineSemesters.forEach((s) => {
      proposed[s] = [...(semesterCourses[s] || [])];
    });
    if (fromSemName && proposed[fromSemName]) {
      proposed[fromSemName] = proposed[fromSemName].filter((c) => c !== code);
    }
    if (!proposed[targetSemName].includes(code)) {
      proposed[targetSemName] = [...proposed[targetSemName], code];
    }

    const targetIdx = timelineSemesters.indexOf(targetSemName);
    const isSummer = isSummerSemester(targetSemName);
    const semLower = targetSemName.toLowerCase();
    const isWinter = semLower.includes('winter');
    const isSpring = semLower.includes('spring') && !isSummer;
    const semLimit = isSummer
      ? (setup?.summer_credit_hour_limit || 6)
      : (setup?.semester_credit_hour_limit || 18);

    // Check target-specific rules first so user gets immediate direct reason
    if (isSummer && !course.summer_eligibility) {
      return { ok: false, reason: `${course.code} cannot be taken in Summer semesters.` };
    }
    if (!isSummer) {
      const elig = course.normal_semester_eligibility || 'both';
      if (elig === 'none') {
        return { ok: false, reason: `${course.code} cannot be taken in regular Winter or Spring semesters.` };
      }
      if (isWinter && elig !== 'winter' && elig !== 'both') {
        return { ok: false, reason: `${course.code} is only offered in Spring semesters.` };
      }
      if (isSpring && elig !== 'spring' && elig !== 'both') {
        return { ok: false, reason: `${course.code} is only offered in Winter semesters.` };
      }
    }

    const targetCredits = proposed[targetSemName].reduce(
      (sum, c) => sum + (courseLookup[c]?.credit_hours || 3),
      0
    );
    if (targetCredits > semLimit) {
      return {
        ok: false,
        reason: `Credit limit exceeded for ${targetSemName} (${targetCredits} / ${semLimit} Cr max).`,
      };
    }

    if (!fromSemName && course.category === 'Elective' && electivesRemainingToPlace <= 0) {
      return {
        ok: false,
        reason: `All ${setup?.electives_needed || 0} required elective(s) have already been placed.`,
      };
    }

    // Completed strictly before targetIdx
    const completedBeforeTarget = new Set(completedSet);
    for (let i = 0; i < targetIdx; i++) {
      (proposed[timelineSemesters[i]] || []).forEach((c) => completedBeforeTarget.add(c));
    }
    const missingPrereqs = (course.prerequisites || []).filter((p) => !completedBeforeTarget.has(p));
    if (missingPrereqs.length > 0) {
      return {
        ok: false,
        reason: `Cannot drop ${course.code} in ${targetSemName}: prerequisite(s) ${missingPrereqs.join(', ')} must be completed in an earlier semester.`,
      };
    }

    if (course.bachelor) {
      const remainingBefore = countRemainingBeforeSemester(targetIdx, proposed);
      if (remainingBefore > 4) {
        return {
          ok: false,
          reason: `Bachelor course '${course.code}' cannot be placed in ${targetSemName}: ${remainingBefore} counted courses still remain (must be 4 or fewer, excluding Internship).`,
        };
      }
    }

    // Finally verify moving/inserting doesn't break any downstream course on the board
    return validateEntireBoard(proposed);
  };

  const handleDropOnSemester = (e, targetSemName) => {
    e.preventDefault();
    setDragOverSem(null);
    let payload = draggingItem;
    if (!payload) {
      try {
        const raw = e.dataTransfer.getData('application/json');
        if (raw) payload = JSON.parse(raw);
      } catch {
        payload = null;
      }
    }
    setDraggingItem(null);
    if (!payload || !payload.code) return;

    placeCourseInSemester(payload.code, targetSemName, payload.fromSemester || null);
  };

  const placeCourseInSemester = (code, targetSemName, fromSemName = null) => {
    const check = validateDrop(code, targetSemName, fromSemName);
    if (!check.ok) {
      setActionAlert({ type: 'error', message: check.reason });
      return;
    }

    setSemesterCourses((prev) => {
      const next = { ...prev };
      if (fromSemName && next[fromSemName]) {
        next[fromSemName] = next[fromSemName].filter((c) => c !== code);
      }
      const existing = next[targetSemName] || [];
      if (!existing.includes(code)) {
        next[targetSemName] = [...existing, code];
      }
      return next;
    });
    setSimResult(null);
    setActionAlert({ type: '', message: '' });
  };

  const handleRemoveFromSemester = (code, semName) => {
    const proposed = {};
    timelineSemesters.forEach((s) => {
      proposed[s] = s === semName
        ? (semesterCourses[s] || []).filter((c) => c !== code)
        : [...(semesterCourses[s] || [])];
    });

    const check = validateEntireBoard(proposed);
    if (!check.ok) {
      setActionAlert({ type: 'error', message: check.reason });
      return;
    }

    setSemesterCourses(proposed);
    setSimResult(null);
    setActionAlert({ type: '', message: '' });
  };

  const handleResetBoard = () => {
    setSemesterCourses({});
    setSimResult(null);
    setActionAlert({ type: '', message: '' });
  };

  const handleRunFullSimulation = async () => {
    if (!selectedStudentId || !canRunFullSimulation) return;
    setRunningSimulation(true);
    setActionAlert({ type: '', message: '' });
    try {
      const payload = {
        target_graduation_year: Number(targetGradYear),
        include_summer: Boolean(includeSummer),
        semesters: timelineSemesters.map((sem) => ({
          semester: sem,
          courses: semesterCourses[sem] || [],
        })),
      };
      const result = await api.students.runSimulation(selectedStudentId, payload);
      setSimResult(result);
    } catch (err) {
      setActionAlert({ type: 'error', message: err.message || 'Simulation validation failed.' });
    } finally {
      setRunningSimulation(false);
    }
  };

  const filteredPoolCourses = useMemo(() => {
    const combined = [...unscheduledMandatory, ...unscheduledElectives];
    const q = poolSearch.trim().toLowerCase();
    return combined.filter((c) => {
      if (poolCategory !== 'all' && c.category !== poolCategory) return false;
      if (q && !c.code.toLowerCase().includes(q) && !c.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [unscheduledMandatory, unscheduledElectives, poolSearch, poolCategory]);

  const filteredStudents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
      s.email.toLowerCase().includes(studentSearch.toLowerCase())
  );

  const gradYearOptions = useMemo(() => {
    const minY = setup?.min_graduation_year || new Date().getFullYear() + 1;
    const years = [];
    for (let y = minY; y <= minY + 8; y++) {
      years.push(y);
    }
    return years;
  }, [setup?.min_graduation_year]);

  return (
    <div className="page-container" style={{ minHeight: '100vh', background: '#f5f9f6' }}>
      <Navbar />

      <main className="content-wrap" style={{ padding: '28px 24px 70px 24px' }}>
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
                <Sliders size={22} />
              </div>
              <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#1a4731', margin: 0 }}>
                Graduation Pathway Simulation
              </h1>
            </div>
            <p style={{ fontSize: '14px', color: '#556960', margin: 0 }}>
              Set your target graduation year (Spring semester) and drag-and-drop courses into semesters to simulate workload and academic risk.
            </p>
          </div>

          <Link
            to="/dashboard"
            className="btn-secondary-pill"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 18px', fontSize: '13.5px' }}
          >
            <ArrowLeft size={15} />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        {/* Advisor / Admin Student Selector Bar */}
        {user?.role !== 'student' && (
          <div style={{
            background: '#ffffff',
            padding: '16px 22px',
            borderRadius: '14px',
            border: '1px solid #e1ebe4',
            marginBottom: '20px',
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
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                style={{
                  padding: '8px 14px',
                  border: '1px solid #d3dfd8',
                  borderRadius: '8px',
                  width: '250px',
                  outline: 'none',
                  fontSize: '14px',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#374151' }}>Simulating Student:</span>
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

        {loading && (
          <div style={{
            textAlign: 'center',
            padding: '60px 24px',
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e1ebe4',
            color: '#4b5563'
          }}>
            <div style={{ fontSize: '18px', fontWeight: 700, color: '#1a4731', marginBottom: '6px' }}>
              Loading Simulation Workspace...
            </div>
            <p style={{ fontSize: '14px' }}>Fetching curriculum courses, transcript history, and institute credit limits...</p>
          </div>
        )}

        {error && (
          <div className="alert-error" style={{ marginBottom: '20px' }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {setup && !loading && !setup.degree_name && (
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1.5px solid #fde68a',
            padding: '36px',
            textAlign: 'center',
          }}>
            <GraduationCap size={36} color="#92400e" style={{ margin: '0 auto 12px auto' }} />
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#111827', marginBottom: '8px' }}>
              Declare Your Degree Before Running Simulation
            </h2>
            <p style={{ color: '#4b5563', maxWidth: '500px', margin: '0 auto 20px auto', fontSize: '14px' }}>
              Choose a degree program in your profile first so GradPath knows which courses you need for graduation.
            </p>
            <Link to="/profile" className="btn-primary-pill" style={{ padding: '10px 24px', fontSize: '14px' }}>
              Go to Profile &rarr;
            </Link>
          </div>
        )}

        {setup && !loading && setup.degree_name && (
          <>
            {/* Controls & Graduation Year Bar */}
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e1ebe4',
              padding: '20px 24px',
              marginBottom: '20px',
              boxShadow: '0 4px 12px rgba(26, 71, 49, 0.04)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '16px',
            }}>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#111827', margin: '0 0 4px 0' }}>
                  {setup.student_name} &bull; {setup.degree_name}
                </h2>
                <div style={{ fontSize: '13px', color: '#4b5563', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <span><strong>Institute:</strong> {setup.institution_name || 'N/A'}</span>
                  <span><strong>Major:</strong> {setup.major_name || 'Undeclared'}</span>
                  <span><strong>Limits:</strong> {setup.semester_credit_hour_limit} Cr Regular / {setup.summer_credit_hour_limit} Cr Summer</span>
                  <span><strong>Past GPA:</strong> {Number(setup.gpa || 0).toFixed(2)}</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', marginBottom: '3px' }}>
                    Target Graduation (Spring)
                  </label>
                  <select
                    value={targetGradYear}
                    onChange={(e) => setTargetGradYear(Number(e.target.value))}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #d3dfd8',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      color: '#1a4731',
                      background: '#f8faf9',
                    }}
                  >
                    {gradYearOptions.map((yr) => (
                      <option key={yr} value={yr}>
                        Spring {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleResetBoard}
                  className="btn-secondary-pill"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 14px', fontSize: '13px', marginTop: '14px' }}
                >
                  <RotateCcw size={14} />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={handleRunFullSimulation}
                  disabled={!canRunFullSimulation || runningSimulation}
                  className="btn-primary-pill"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '10px 20px',
                    fontSize: '13.5px',
                    marginTop: '14px',
                    opacity: !canRunFullSimulation || runningSimulation ? 0.55 : 1,
                    cursor: !canRunFullSimulation || runningSimulation ? 'not-allowed' : 'pointer',
                  }}
                  title={
                    canRunFullSimulation
                      ? 'Run full graduation simulation and analyze workload & risk'
                      : 'Place all remaining mandatory courses and required electives before running full simulation'
                  }
                >
                  <Play size={15} />
                  <span>{runningSimulation ? 'Running...' : 'Begin Full Simulation'}</span>
                </button>
              </div>
            </div>

            {/* Requirement Status Banner */}
            {!canRunFullSimulation && (
              <div style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '12px',
                padding: '12px 18px',
                marginBottom: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
                fontSize: '13.5px',
                color: '#92400e',
                fontWeight: 600,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={17} />
                  <span>
                    Cannot begin full simulation until all remaining courses till graduation are placed in semesters:{' '}
                    <strong>{unscheduledMandatory.length} mandatory</strong>
                    {setup.electives_needed > 0 && (
                      <> and <strong>{electivesRemainingToPlace} elective(s)</strong></>
                    )}{' '}
                    remaining.
                  </span>
                </div>
              </div>
            )}

            {/* Action Error Alert */}
            {actionAlert.message && (
              <div className="alert-error" style={{ marginBottom: '18px', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} />
                  <span>{actionAlert.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionAlert({ type: '', message: '' })}
                  style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* FULL SIMULATION RESULTS PANEL */}
            {simResult && (
              <section style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: '2px solid #1a4731',
                padding: '24px',
                marginBottom: '24px',
                boxShadow: '0 8px 20px rgba(26, 71, 49, 0.08)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <TrendingUp size={22} color="#1a4731" />
                    <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#1a4731', margin: 0 }}>
                      Full Simulation Analysis (Till {simResult.target_graduation_semester})
                    </h2>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#4b5563' }}>
                    {simResult.total_simulated_semesters} Active Semesters &bull; {simResult.total_scheduled_courses} Courses &bull; {simResult.total_scheduled_credits} Credits
                  </span>
                </div>

                {/* Top 3 Result Cards: Average Workload, Academic Risk, Past Performance */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: '16px',
                  marginBottom: '18px',
                }}>
                  {/* Average Workload Card */}
                  {(() => {
                    const wlStyle = getLevelStyle(simResult.average_workload_level);
                    return (
                      <div style={{
                        padding: '18px',
                        borderRadius: '12px',
                        background: '#f8faf9',
                        border: `1.5px solid ${wlStyle.border}`,
                      }}>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280', marginBottom: '6px' }}>
                          Average Simulated Workload
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                          <div style={{ fontSize: '28px', fontWeight: 900, color: '#111827' }}>
                            {simResult.average_workload_percentage}%
                          </div>
                          <span style={{
                            padding: '5px 12px',
                            borderRadius: '9999px',
                            background: wlStyle.bg,
                            color: wlStyle.color,
                            fontSize: '12.5px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                          }}>
                            {wlStyle.label} Workload
                          </span>
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#4b5563', marginTop: '8px' }}>
                          Peak semester load: <strong>{simResult.peak_workload_percentage}%</strong> of credit limit
                        </div>
                      </div>
                    );
                  })()}

                  {/* Academic Risk Card */}
                  {(() => {
                    const rkStyle = getLevelStyle(simResult.risk_level);
                    const RkIcon = simResult.risk_level === 'low'
                      ? ShieldCheck
                      : simResult.risk_level === 'medium'
                        ? AlertTriangle
                        : ShieldAlert;
                    return (
                      <div style={{
                        padding: '18px',
                        borderRadius: '12px',
                        background: rkStyle.bg,
                        border: `1.5px solid ${rkStyle.border}`,
                      }}>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: rkStyle.color, marginBottom: '6px' }}>
                          Simulated Academic Risk
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <RkIcon size={24} color={rkStyle.color} />
                            <span style={{ fontSize: '24px', fontWeight: 900, color: rkStyle.color }}>
                              {rkStyle.label} Risk
                            </span>
                          </div>
                          <span style={{ fontSize: '12.5px', fontWeight: 800, color: rkStyle.color }}>
                            Ratio: {simResult.risk_ratio}
                          </span>
                        </div>
                        <p style={{ fontSize: '12.5px', color: rkStyle.color, margin: '8px 0 0 0', lineHeight: 1.4 }}>
                          {simResult.risk_summary}
                        </p>
                      </div>
                    );
                  })()}

                  {/* Past Performance Capability Card */}
                  <div style={{
                    padding: '18px',
                    borderRadius: '12px',
                    background: '#f8faf9',
                    border: '1px solid #d5e3da',
                  }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280', marginBottom: '6px' }}>
                      Past Performance Capacity
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 900, color: '#1a4731' }}>
                      {simResult.past_performance.sustainable_workload_percentage}% Sustainable
                    </div>
                    <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '8px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 10px' }}>
                      <span>GPA: <strong>{simResult.past_performance.gpa.toFixed(2)}</strong></span>
                      <span>Pass Rate: <strong>{Math.round(simResult.past_performance.pass_rate * 100)}%</strong></span>
                      <span>Subject Fit: <strong>{Math.round(simResult.past_performance.subject_fit_score * 100)}%</strong></span>
                      <span>Capability: <strong>{Math.round(simResult.past_performance.capability_score * 100)}%</strong></span>
                    </div>
                    {!simResult.past_performance.has_transcript_history && (
                      <div style={{ fontSize: '11px', color: '#92400e', marginTop: '6px', fontWeight: 600 }}>
                        Baseline capability used (no transcript grades recorded yet).
                      </div>
                    )}
                  </div>
                </div>

                {/* Per-Semester Breakdown Table */}
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: '#f4f8f5', borderBottom: '1px solid #d5e3da', color: '#1a4731' }}>
                        <th style={{ padding: '10px 12px', fontWeight: 700 }}>Semester</th>
                        <th style={{ padding: '10px 12px', fontWeight: 700 }}>Courses</th>
                        <th style={{ padding: '10px 12px', fontWeight: 700 }}>Credits</th>
                        <th style={{ padding: '10px 12px', fontWeight: 700 }}>Workload</th>
                        <th style={{ padding: '10px 12px', fontWeight: 700 }}>Semester Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {simResult.semesters.map((s) => {
                        const wl = getLevelStyle(s.workload_level);
                        const rk = getLevelStyle(s.semester_risk_level);
                        return (
                          <tr key={s.semester} style={{ borderBottom: '1px solid #edf2ee' }}>
                            <td style={{ padding: '10px 12px', fontWeight: 700, color: '#111827' }}>{s.semester}</td>
                            <td style={{ padding: '10px 12px' }}>
                              {s.courses.length === 0 ? (
                                <span style={{ color: '#9ca3af' }}>No courses</span>
                              ) : (
                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                  {s.courses.map((c) => (
                                    <span key={c.code} style={{ fontSize: '11px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: '#eaf4ee', color: '#1a4731' }}>
                                      {c.code}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '10px 12px', fontWeight: 600 }}>
                              {s.total_credit_hours} / {s.credit_hour_limit} Cr
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              <span style={{
                                padding: '2px 8px',
                                borderRadius: '9999px',
                                fontSize: '11px',
                                fontWeight: 700,
                                background: wl.bg,
                                color: wl.color,
                              }}>
                                {wl.label} ({s.workload_percentage}%)
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              {s.courses.length === 0 ? (
                                <span style={{ color: '#9ca3af' }}>-</span>
                              ) : (
                                <span style={{
                                  padding: '2px 8px',
                                  borderRadius: '9999px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  background: rk.bg,
                                  color: rk.color,
                                }}>
                                  {rk.label}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* TWO-COLUMN DRAG & DROP WORKSPACE */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(300px, 370px) 1fr',
              gap: '22px',
              alignItems: 'start',
            }}>
              {/* LEFT PANEL: UNSCHEDULED COURSE POOL */}
              <aside style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e1ebe4',
                padding: '18px',
                position: 'sticky',
                top: '20px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#1a4731', margin: 0 }}>
                    Course Pool
                  </h3>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#4b5563' }}>
                    {unscheduledMandatory.length} Mandatory &bull; {electivesRemainingToPlace} Electives Left
                  </span>
                </div>

                {/* Search & Category Filters */}
                <div style={{ position: 'relative', marginBottom: '10px' }}>
                  <input
                    type="text"
                    placeholder="Search code or title..."
                    value={poolSearch}
                    onChange={(e) => setPoolSearch(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 10px 7px 30px',
                      borderRadius: '8px',
                      border: '1px solid #d3dfd8',
                      fontSize: '13px',
                    }}
                  />
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: '#6b7280' }} />
                </div>

                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  {['all', 'General', 'Core', 'Major', 'Elective'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPoolCategory(cat)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '9999px',
                        border: 'none',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: poolCategory === cat ? '#1a4731' : '#eef4f0',
                        color: poolCategory === cat ? '#ffffff' : '#374151',
                      }}
                    >
                      {cat === 'all' ? 'All' : cat}
                    </button>
                  ))}
                </div>

                <div style={{
                  maxHeight: '560px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  paddingRight: '4px',
                }}>
                  {filteredPoolCourses.length === 0 ? (
                    <div style={{
                      padding: '28px 16px',
                      textAlign: 'center',
                      background: '#f8faf9',
                      borderRadius: '10px',
                      border: '1px dashed #cce3d6',
                      color: '#4b5563',
                      fontSize: '13px',
                    }}>
                      {unscheduledMandatory.length === 0 && electivesRemainingToPlace === 0 ? (
                        <>
                          <CheckCircle2 size={22} color="#15803d" style={{ margin: '0 auto 6px auto' }} />
                          <div style={{ fontWeight: 700, color: '#15803d' }}>All required courses scheduled!</div>
                          <div>Click "Begin Full Simulation" above.</div>
                        </>
                      ) : (
                        'No matching courses in pool.'
                      )}
                    </div>
                  ) : (
                    filteredPoolCourses.map((c) => {
                      const isElectiveDisabled = c.category === 'Elective' && electivesRemainingToPlace <= 0;
                      return (
                        <div
                          key={c.code}
                          draggable={!isElectiveDisabled}
                          onDragStart={(e) => {
                            if (isElectiveDisabled) return;
                            const payload = { code: c.code, fromSemester: null };
                            setDraggingItem(payload);
                            e.dataTransfer.setData('application/json', JSON.stringify(payload));
                          }}
                          onDragEnd={() => {
                            setDraggingItem(null);
                            setDragOverSem(null);
                          }}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: c.category === 'Elective' ? '1px solid #d8b4fe' : '1px solid #d5e3da',
                            background: isElectiveDisabled ? '#f9fafb' : c.category === 'Elective' ? '#faf5ff' : '#ffffff',
                            opacity: isElectiveDisabled ? 0.55 : 1,
                            cursor: isElectiveDisabled ? 'not-allowed' : 'grab',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <GripVertical size={14} color="#9ca3af" />
                              <span style={{ fontWeight: 800, fontSize: '13.5px', color: '#111827' }}>{c.code}</span>
                              <span style={{ fontSize: '11px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: '#f3f4f6', color: '#4b5563' }}>
                                {c.credit_hours} Cr
                              </span>
                            </div>
                            <span style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '4px',
                              background: c.category === 'Elective' ? '#e9d5ff' : '#eaf4ee',
                              color: c.category === 'Elective' ? '#6b21a8' : '#1a4731',
                            }}>
                              {c.category}
                            </span>
                          </div>

                          <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#374151', marginTop: '4px' }}>
                            {c.title}
                          </div>

                          {/* Badges: Bachelor, Semester Restrictions */}
                          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '6px' }}>
                            {c.bachelor && (
                              <span style={{ fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }}>
                                Bachelor (&le;4 left)
                              </span>
                            )}
                            {!c.summer_eligibility && (
                              <span style={{ fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: '#fee2e2', color: '#991b1b' }}>
                                No Summer
                              </span>
                            )}
                            {c.normal_semester_eligibility !== 'both' && (
                              <span style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: '4px',
                                background: c.normal_semester_eligibility === 'none' ? '#f3f4f6' : '#e0f2fe',
                                color: c.normal_semester_eligibility === 'none' ? '#4b5563' : '#0369a1',
                              }}>
                                {c.normal_semester_eligibility === 'none'
                                  ? 'No Winter/Spring'
                                  : c.normal_semester_eligibility === 'winter'
                                  ? 'Winter Only'
                                  : 'Spring Only'}
                              </span>
                            )}
                          </div>

                          {/* Prerequisites Status */}
                          {c.prerequisites && c.prerequisites.length > 0 && (
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center', marginTop: '6px', fontSize: '10.5px' }}>
                              <span style={{ color: '#6b7280', fontWeight: 600 }}>Prereqs:</span>
                              {c.prerequisites.map((p) => {
                                const done = completedSet.has(p);
                                const scheduled = Boolean(scheduledLocationMap[p]);
                                return (
                                  <span
                                    key={p}
                                    style={{
                                      padding: '1px 5px',
                                      borderRadius: '4px',
                                      fontWeight: 700,
                                      background: done ? '#dcfce7' : scheduled ? '#e0f2fe' : '#fef3c7',
                                      color: done ? '#166534' : scheduled ? '#0369a1' : '#92400e',
                                    }}
                                    title={done ? 'Completed' : scheduled ? `Scheduled in ${scheduledLocationMap[p].sem}` : 'Not scheduled yet'}
                                  >
                                    {done ? '✓ ' : scheduled ? '⏱ ' : ''}{p}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {/* Quick Add Select (accessibility / keyboard / mobile fallback) */}
                          {!isElectiveDisabled && timelineSemesters.length > 0 && (
                            <div style={{ marginTop: '8px' }}>
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) placeCourseInSemester(c.code, e.target.value, null);
                                }}
                                style={{
                                  width: '100%',
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid #d3dfd8',
                                  fontSize: '11.5px',
                                  background: '#f8faf9',
                                  color: '#1a4731',
                                  fontWeight: 600,
                                }}
                              >
                                <option value="">+ Quick Add to Semester...</option>
                                {timelineSemesters.map((sem) => (
                                  <option key={sem} value={sem}>
                                    {sem}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* RIGHT PANEL: SEMESTER DROP BOXES TILL TARGET SPRING GRADUATION */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
                gap: '16px',
              }}>
                {timelineSemesters.length === 0 ? (
                  <div style={{
                    gridColumn: '1 / -1',
                    background: '#ffffff',
                    borderRadius: '14px',
                    border: '1px solid #e1ebe4',
                    padding: '40px',
                    textAlign: 'center',
                    color: '#6b7280',
                  }}>
                    Please choose a target graduation year greater than or equal to your starting semester ({setup.starting_semester}).
                  </div>
                ) : (
                  timelineSemesters.map((semName, semIdx) => {
                    const isSummer = isSummerSemester(semName);
                    const semLimit = isSummer
                      ? (setup.summer_credit_hour_limit || 6)
                      : (setup.semester_credit_hour_limit || 18);
                    const list = semesterCourses[semName] || [];
                    const credits = list.reduce((sum, code) => sum + (courseLookup[code]?.credit_hours || 3), 0);
                    const wRatio = semLimit > 0 ? credits / semLimit : 0;
                    const wPct = Math.min(100, Math.round(wRatio * 100));
                    const wLevel = classifyWorkload(wRatio);
                    const wStyle = getLevelStyle(wLevel);
                    const isGradSem = semIdx === timelineSemesters.length - 1;

                    const hoverCheck =
                      dragOverSem === semName && draggingItem
                        ? validateDrop(draggingItem.code, semName, draggingItem.fromSemester || null)
                        : null;

                    const boxBorder = hoverCheck
                      ? (hoverCheck.ok ? '2px dashed #15803d' : '2px dashed #dc2626')
                      : isGradSem
                        ? '2px solid #1a4731'
                        : isSummer
                          ? '1.5px solid #fed7aa'
                          : '1.5px solid #d5e3da';

                    const boxBg = hoverCheck
                      ? (hoverCheck.ok ? '#f0fdf4' : '#fef2f2')
                      : isSummer
                        ? '#fffbf5'
                        : '#ffffff';

                    return (
                      <div
                        key={semName}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverSem !== semName) setDragOverSem(semName);
                        }}
                        onDragLeave={() => {
                          if (dragOverSem === semName) setDragOverSem(null);
                        }}
                        onDrop={(e) => handleDropOnSemester(e, semName)}
                        style={{
                          background: boxBg,
                          border: boxBorder,
                          borderRadius: '14px',
                          padding: '16px',
                          minHeight: '220px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          transition: 'background 0.15s, border-color 0.15s',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                        }}
                      >
                        <div>
                          {/* Box Header */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <Calendar size={15} color={isSummer ? '#d66838' : '#1a4731'} />
                                <span style={{ fontSize: '15.5px', fontWeight: 800, color: '#111827' }}>
                                  {semName}
                                </span>
                                {isGradSem && (
                                  <span style={{
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    padding: '2px 7px',
                                    borderRadius: '9999px',
                                    background: '#1a4731',
                                    color: '#ffffff',
                                  }}>
                                    Graduation
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '11.5px', color: '#6b7280', fontWeight: 600, marginTop: '2px' }}>
                                {credits} / {semLimit} Credits
                              </div>
                            </div>

                            {/* Live Workload Pill */}
                            <span style={{
                              padding: '3px 9px',
                              borderRadius: '9999px',
                              fontSize: '11px',
                              fontWeight: 800,
                              background: credits === 0 ? '#f3f4f6' : wStyle.bg,
                              color: credits === 0 ? '#6b7280' : wStyle.color,
                            }}>
                              {credits === 0 ? 'Empty' : `${wStyle.label} (${wPct}%)`}
                            </span>
                          </div>

                          {/* Credit Usage Bar */}
                          <div style={{
                            width: '100%',
                            height: '7px',
                            background: '#e5ede8',
                            borderRadius: '9999px',
                            overflow: 'hidden',
                            marginBottom: '12px',
                          }}>
                            <div style={{
                              width: `${wPct}%`,
                              height: '100%',
                              background: wStyle.color,
                              transition: 'width 0.25s ease',
                            }} />
                          </div>

                          {/* Dropped Hover Hint */}
                          {hoverCheck && !hoverCheck.ok && (
                            <div style={{
                              padding: '6px 8px',
                              borderRadius: '6px',
                              background: '#fee2e2',
                              color: '#991b1b',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              marginBottom: '8px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '5px',
                            }}>
                              <Lock size={12} />
                              <span>{hoverCheck.reason}</span>
                            </div>
                          )}

                          {/* Courses Dropped in this Semester */}
                          {list.length === 0 ? (
                            <div style={{
                              padding: '26px 12px',
                              border: '1.5px dashed #d3dfd8',
                              borderRadius: '10px',
                              textAlign: 'center',
                              fontSize: '12.5px',
                              color: '#9ca3af',
                            }}>
                              Drop courses here for {semName}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              {list.map((code) => {
                                const c = courseLookup[code];
                                if (!c) return null;
                                return (
                                  <div
                                    key={code}
                                    draggable
                                    onDragStart={(e) => {
                                      const payload = { code, fromSemester: semName };
                                      setDraggingItem(payload);
                                      e.dataTransfer.setData('application/json', JSON.stringify(payload));
                                    }}
                                    onDragEnd={() => {
                                      setDraggingItem(null);
                                      setDragOverSem(null);
                                    }}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '8px',
                                      padding: '8px 10px',
                                      borderRadius: '8px',
                                      background: c.category === 'Elective' ? '#faf5ff' : '#f4f8f5',
                                      border: c.category === 'Elective' ? '1px solid #d8b4fe' : '1px solid #cce3d6',
                                      cursor: 'grab',
                                    }}
                                  >
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#111827' }}>{c.code}</span>
                                        <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#4b5563' }}>{c.credit_hours} Cr</span>
                                        {c.bachelor && (
                                          <span style={{ fontSize: '9.5px', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', background: '#fef3c7', color: '#92400e' }}>
                                            Bachelor
                                          </span>
                                        )}
                                      </div>
                                      <div style={{
                                        fontSize: '11.5px',
                                        color: '#4b5563',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}>
                                        {c.title}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFromSemester(code, semName)}
                                      title="Remove course from semester"
                                      style={{
                                        padding: '3px',
                                        borderRadius: '6px',
                                        border: 'none',
                                        background: '#ffffff',
                                        color: '#b91c1c',
                                        cursor: 'pointer',
                                        flexShrink: 0,
                                      }}
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
