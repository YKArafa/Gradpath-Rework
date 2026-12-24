import React, { useState, useEffect, useMemo } from 'react';
import Navbar from '../components/Navbar';
import api from '../services/api';
import {
  GraduationCap,
  Building2,
  BookOpen,
  Award,
  Layers,
  Users,
  Plus,
  Edit2,
  Trash2,
  Search,
  AlertTriangle,
  CheckCircle2,
  X,
  RefreshCw,
  SunMedium,
  Calendar,
  Filter
} from 'lucide-react';

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState('institutes'); // 'institutes' | 'courses' | 'degrees' | 'majors' | 'students'

  // Data states
  const [institutes, setInstitutes] = useState([]);
  const [courses, setCourses] = useState([]);
  const [degrees, setDegrees] = useState([]);
  const [majors, setMajors] = useState([]);
  const [students, setStudents] = useState([]);

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Search & filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [filterInstituteId, setFilterInstituteId] = useState('');
  const [filterDegreeId, setFilterDegreeId] = useState('');
  const [filterSubjectType, setFilterSubjectType] = useState('');

  // Modal states
  const [modalType, setModalType] = useState(null); // 'institute' | 'course' | 'degree' | 'major' | 'deleteStudent' | 'deleteConfirm'
  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { type, item }
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  // Form states
  const [instituteForm, setInstituteForm] = useState({
    name: '',
    semester_credit_hour_limit: '',
    summer_credit_hour_limit: '',
    elective_count: '',
    elective_credit_hours: '',
    general_courses: [],
    has_internship: false,
    internship_code: '',
    internship_credit_hours: '',
    internship_description: '',
    internship_subject_type: '',
    internship_summer_eligibility: true,
    internship_normal_semester_eligibility: 'both',
    internship_bachelor: false,
  });

  const [courseForm, setCourseForm] = useState({
    code: '',
    title: '',
    credit_hours: 3,
    description: '',
    subject_type: '',
    summer_eligibility: true,
    bachelor: false,
    normal_semester_eligibility: 'both',
    prerequisite_courses: [],
    institute_id: '',
    degree_id: '',
    major_id: '',
  });

  // Prerequisite filter states inside Course Modal
  const [prereqFilterInstituteId, setPrereqFilterInstituteId] = useState('');
  const [prereqFilterDegreeId, setPrereqFilterDegreeId] = useState('');
  const [prereqFilterMajorId, setPrereqFilterMajorId] = useState('');

  const [degreeForm, setDegreeForm] = useState({
    name: '',
    year_count: 4,
    institute_id: '',
    courses: [],
    has_internship: false,
  });

  const [majorForm, setMajorForm] = useState({
    name: '',
    degree_id: '',
    courses: [],
  });

  // Load all initial data
  const loadAllData = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [instRes, courseRes, degRes, majRes, stuRes] = await Promise.all([
        api.institutes.list(0, 100),
        api.courses.list(0, 300),
        api.degrees.list(),
        api.majors.list(),
        api.students.list(0, 200),
      ]);
      setInstitutes(instRes || []);
      setCourses(courseRes || []);
      setDegrees(degRes || []);
      setMajors(majRes || []);
      setStudents(stuRes || []);
    } catch (err) {
      showFeedback('error', err.message || 'Failed to fetch admin data.');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData(true);
  }, []);

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback({ type: '', message: '' });
    }, 5000);
  };

  // Close modals
  const closeModal = () => {
    setModalType(null);
    setEditingItem(null);
    setDeleteTarget(null);
    setModalError('');
  };

  // ----------------------------------------------------
  // INSTITUTE HANDLERS
  // ----------------------------------------------------
  const openInstituteModal = (inst = null) => {
    setModalError('');
    setFeedback({ type: '', message: '' });
    if (inst) {
      setEditingItem(inst);
      const existingIntern =
        inst.internship_course ||
        courses.find(
          (c) =>
            c.institute_id === inst.id &&
            (c.title || '').trim().toLowerCase() === 'internship'
        ) ||
        null;
      setInstituteForm({
        name: inst.name,
        semester_credit_hour_limit: inst.semester_credit_hour_limit ?? inst.semester_limit ?? '',
        summer_credit_hour_limit: inst.summer_credit_hour_limit ?? '',
        elective_count: inst.elective_count ?? '',
        elective_credit_hours: inst.elective_credit_hours ?? '',
        general_courses: Array.isArray(inst.general_courses) ? [...inst.general_courses] : [],
        has_internship: Boolean(inst.has_internship || existingIntern),
        internship_code: existingIntern ? existingIntern.code : '',
        internship_credit_hours: existingIntern ? existingIntern.credit_hours : '',
        internship_description: existingIntern?.description || '',
        internship_subject_type: existingIntern?.subject_type || '',
        internship_summer_eligibility:
          existingIntern?.summer_eligibility !== undefined ? Boolean(existingIntern.summer_eligibility) : true,
        internship_normal_semester_eligibility: existingIntern?.normal_semester_eligibility || 'both',
        internship_bachelor: Boolean(existingIntern?.bachelor),
      });
    } else {
      setEditingItem(null);
      setInstituteForm({
        name: '',
        semester_credit_hour_limit: '',
        summer_credit_hour_limit: '',
        elective_count: '',
        elective_credit_hours: '',
        general_courses: [],
        has_internship: false,
        internship_code: '',
        internship_credit_hours: '',
        internship_description: '',
        internship_subject_type: '',
        internship_summer_eligibility: true,
        internship_normal_semester_eligibility: 'both',
        internship_bachelor: false,
      });
    }
    setModalType('institute');
  };

  const toggleInstituteGeneralCourse = (courseCode) => {
    setInstituteForm((prev) => {
      const exists = prev.general_courses.includes(courseCode);
      return {
        ...prev,
        general_courses: exists
          ? prev.general_courses.filter((c) => c !== courseCode)
          : [...prev.general_courses, courseCode],
      };
    });
  };

  const handleSaveInstitute = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!instituteForm.name.trim()) {
      setModalError('Institute name is required.');
      return;
    }
    if (
      instituteForm.semester_credit_hour_limit === '' ||
      instituteForm.summer_credit_hour_limit === '' ||
      instituteForm.elective_count === '' ||
      instituteForm.elective_credit_hours === ''
    ) {
      setModalError('Semester credit limit, summer credit limit, elective count, and elective credit hours are required.');
      return;
    }
    if (instituteForm.has_internship && !instituteForm.internship_code.trim()) {
      setModalError('Internship course code is required when internship is enabled.');
      return;
    }
    if (
      instituteForm.has_internship &&
      (instituteForm.internship_credit_hours === '' ||
        !Number.isFinite(Number(instituteForm.internship_credit_hours)) ||
        Number(instituteForm.internship_credit_hours) < 1)
    ) {
      setModalError('Internship credit hours must be at least 1.');
      return;
    }
    if (instituteForm.has_internship && internshipCreditHourExceedsLimit) {
      setModalError(
        `Internship credit hours (${instituteForm.internship_credit_hours}) must be less than or equal to ${internshipCreditHourMax} (${instituteForm.internship_summer_eligibility ? 'summer semester' : 'normal semester'} credit hour limit).`
      );
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        name: instituteForm.name.trim(),
        semester_credit_hour_limit: Number(instituteForm.semester_credit_hour_limit),
        summer_credit_hour_limit: Number(instituteForm.summer_credit_hour_limit),
        elective_count: Number(instituteForm.elective_count),
        elective_credit_hours: Number(instituteForm.elective_credit_hours),
        general_courses: instituteForm.general_courses,
        has_internship: Boolean(instituteForm.has_internship),
        internship_course: instituteForm.has_internship
          ? {
              code: instituteForm.internship_code.trim().toUpperCase(),
              credit_hours: Number(instituteForm.internship_credit_hours),
              description: instituteForm.internship_description
                ? instituteForm.internship_description.trim()
                : null,
              subject_type: instituteForm.internship_subject_type || null,
              summer_eligibility: Boolean(instituteForm.internship_summer_eligibility),
              normal_semester_eligibility: instituteForm.internship_normal_semester_eligibility || 'both',
              bachelor: Boolean(instituteForm.internship_bachelor),
            }
          : null,
      };

      if (editingItem) {
        const updated = await api.institutes.update(editingItem.id, payload);
        if (updated) {
          setInstitutes((prev) => prev.map((i) => (i.id === editingItem.id ? updated : i)));
        }
        showFeedback('success', `Institute '${payload.name}' updated successfully.`);
      } else {
        const created = await api.institutes.create(payload);
        if (created) {
          setInstitutes((prev) => [...prev, created]);
        }
        showFeedback('success', `Institute '${payload.name}' created successfully.`);
      }
      closeModal();
      await loadAllData(false);
    } catch (err) {
      setModalError(err.message || 'Failed to save institute.');
    } finally {
      setIsSaving(false);
    }
  };

  // ----------------------------------------------------
  // COURSE HANDLERS
  // ----------------------------------------------------
  const findInstituteForGeneralCourseCode = (code, instituteId = null) => {
    if (!code) return null;
    const clean = code.trim().toUpperCase();
    return (
      institutes.find((inst) =>
        (!instituteId || inst.id === Number(instituteId)) &&
        (inst.general_courses || []).some((gc) => gc.trim().toUpperCase() === clean)
      ) || null
    );
  };

  const findDegreeForCourseCode = (code, instituteId = null) => {
    if (!code) return null;
    const clean = code.trim().toUpperCase();
    return (
      degrees.find((d) =>
        (!instituteId || d.institute_id === Number(instituteId)) &&
        (d.courses || []).some((dc) => dc.trim().toUpperCase() === clean)
      ) || null
    );
  };

  const findMajorForCourseCode = (code, instituteId = null) => {
    if (!code) return null;
    const clean = code.trim().toUpperCase();
    return (
      majors.find((m) => {
        if (instituteId) {
          const parentDeg = degrees.find((d) => d.id === m.degree_id);
          if (!parentDeg || parentDeg.institute_id !== Number(instituteId)) return false;
        }
        return (m.courses || []).some((mc) => mc.trim().toUpperCase() === clean);
      }) || null
    );
  };

  const openCourseModal = (c = null) => {
    setModalError('');
    setFeedback({ type: '', message: '' });
    if (c) {
      setEditingItem(c);
      const instId = c.institute_id
        ? String(c.institute_id)
        : (findDegreeForCourseCode(c.code)?.institute_id
            ? String(findDegreeForCourseCode(c.code).institute_id)
            : (findInstituteForGeneralCourseCode(c.code)?.id
                ? String(findInstituteForGeneralCourseCode(c.code).id)
                : (institutes[0]?.id ? String(institutes[0].id) : '')));
      const matchedMajor = findMajorForCourseCode(c.code, instId);
      const matchedDeg = matchedMajor
        ? degrees.find((d) => d.id === matchedMajor.degree_id) || findDegreeForCourseCode(c.code, instId)
        : findDegreeForCourseCode(c.code, instId);
      const degId = matchedDeg ? String(matchedDeg.id) : '';
      const majId = matchedMajor ? String(matchedMajor.id) : '';
      setCourseForm({
        code: c.code,
        title: c.title,
        credit_hours: c.credit_hours,
        description: c.description || '',
        subject_type: c.subject_type || '',
        summer_eligibility: c.summer_eligibility !== undefined ? c.summer_eligibility : true,
        bachelor: Boolean(c.bachelor),
        normal_semester_eligibility: c.normal_semester_eligibility || 'both',
        prerequisite_courses: Array.isArray(c.prerequisite_courses) ? [...c.prerequisite_courses] : [],
        institute_id: instId,
        degree_id: degId,
        major_id: majId,
      });
      setPrereqFilterInstituteId(instId);
      setPrereqFilterDegreeId('');
      setPrereqFilterMajorId('');
    } else {
      setEditingItem(null);
      const defaultInstId = institutes[0]?.id ? String(institutes[0].id) : '';
      const firstDegInInst = degrees.find((d) => String(d.institute_id) === defaultInstId);
      const defaultDegId = firstDegInInst ? String(firstDegInInst.id) : '';
      setCourseForm({
        code: '',
        title: '',
        credit_hours: 3,
        description: '',
        subject_type: '',
        summer_eligibility: true,
        bachelor: false,
        normal_semester_eligibility: 'both',
        prerequisite_courses: [],
        institute_id: defaultInstId,
        degree_id: defaultDegId,
        major_id: '',
      });
      setPrereqFilterInstituteId(defaultInstId);
      setPrereqFilterDegreeId('');
      setPrereqFilterMajorId('');
    }
    setModalType('course');
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!courseForm.code.trim() || !courseForm.title.trim()) {
      setModalError('Course code and title are required.');
      return;
    }
    if (courseCodeError) {
      setModalError(courseCodeError);
      return;
    }
    setIsSaving(true);
    try {
      const cleanCode = courseForm.code.trim().toUpperCase();
      const oldCode = editingItem ? editingItem.code.trim().toUpperCase() : null;
      const targetInstituteId = courseForm.institute_id
        ? Number(courseForm.institute_id)
        : (institutes[0]?.id ? Number(institutes[0].id) : null);

      if (!targetInstituteId) {
        setModalError('Please select an institute for this course.');
        setIsSaving(false);
        return;
      }

      const creditHoursNum = Number(courseForm.credit_hours);
      if (!Number.isFinite(creditHoursNum) || creditHoursNum < 1) {
        setModalError('Course credit hours must be at least 1.');
        setIsSaving(false);
        return;
      }
      const targetInstObj = institutes.find((i) => i.id === targetInstituteId);
      const applicableCreditLimit = targetInstObj
        ? (courseForm.summer_eligibility
            ? Number(targetInstObj.summer_credit_hour_limit)
            : Number(targetInstObj.semester_credit_hour_limit ?? targetInstObj.semester_limit))
        : NaN;
      if (Number.isFinite(applicableCreditLimit) && applicableCreditLimit > 0 && creditHoursNum > applicableCreditLimit) {
        setModalError(
          `Course credit hours (${creditHoursNum}) must be less than or equal to ${applicableCreditLimit} (${courseForm.summer_eligibility ? 'summer semester' : 'normal semester'} credit hour limit).`
        );
        setIsSaving(false);
        return;
      }

      const payload = {
        institute_id: targetInstituteId,
        code: cleanCode,
        title: courseForm.title.trim(),
        credit_hours: Number(courseForm.credit_hours),
        description: courseForm.description ? courseForm.description.trim() : null,
        subject_type: courseForm.subject_type || null,
        summer_eligibility: Boolean(courseForm.summer_eligibility),
        bachelor: Boolean(courseForm.bachelor),
        normal_semester_eligibility: courseForm.normal_semester_eligibility,
        prerequisite_courses: courseForm.prerequisite_courses,
      };

      if (editingItem) {
        const updated = await api.courses.update(editingItem.id, payload);
        if (updated) {
          setCourses((prev) => prev.map((c) => (c.id === editingItem.id ? updated : c)));
        }
      } else {
        const created = await api.courses.create(payload);
        if (created) {
          setCourses((prev) => [...prev, created]);
        }
      }

      // Sync Institute General Courses, Degree, and Optional Major assignment
      const targetDegreeId = courseForm.degree_id ? Number(courseForm.degree_id) : null;
      const targetMajorId = courseForm.major_id ? Number(courseForm.major_id) : null;

      const prevGeneralInst = oldCode ? findInstituteForGeneralCourseCode(oldCode) : null;
      const prevDegree = oldCode ? findDegreeForCourseCode(oldCode) : null;
      const prevMajor = oldCode ? findMajorForCourseCode(oldCode) : null;

      // 0. If previously in an institute's general_courses and now moved to another institute or assigned to a degree/major
      if (prevGeneralInst && (prevGeneralInst.id !== targetInstituteId || targetDegreeId || targetMajorId)) {
        const remainingGenCourses = (prevGeneralInst.general_courses || []).filter(
          (gc) => gc.trim().toUpperCase() !== oldCode && gc.trim().toUpperCase() !== cleanCode
        );
        const updatedPrevInst = await api.institutes.updateGeneralCourses(prevGeneralInst.id, remainingGenCourses);
        if (updatedPrevInst) {
          setInstitutes((prev) => prev.map((i) => (i.id === prevGeneralInst.id ? updatedPrevInst : i)));
        }
      }

      // 1. If previously in a major and now either not in a major or in a different major, remove from old major
      if (prevMajor && prevMajor.id !== targetMajorId) {
        const remainingMajorCourses = (prevMajor.courses || []).filter(
          (mc) => mc.trim().toUpperCase() !== oldCode && mc.trim().toUpperCase() !== cleanCode
        );
        const updatedPrevMaj = await api.majors.updateCourses(prevMajor.id, remainingMajorCourses);
        if (updatedPrevMaj) {
          setMajors((prev) => prev.map((m) => (m.id === prevMajor.id ? updatedPrevMaj : m)));
        }
      }

      // 2. If previously in a degree's core courses and now moved to a different degree OR assigned to a major
      if (prevDegree && (prevDegree.id !== targetDegreeId || targetMajorId)) {
        const remainingDegCourses = (prevDegree.courses || []).filter(
          (dc) => dc.trim().toUpperCase() !== oldCode && dc.trim().toUpperCase() !== cleanCode
        );
        const updatedPrevDeg = await api.degrees.updateCourses(prevDegree.id, remainingDegCourses);
        if (updatedPrevDeg) {
          setDegrees((prev) => prev.map((d) => (d.id === prevDegree.id ? updatedPrevDeg : d)));
        }
      }

      // 3. If an optional Major is selected, assign the course to that Major
      if (targetMajorId) {
        const targetMaj = majors.find((m) => m.id === targetMajorId);
        if (targetMaj) {
          const existingCodes = (targetMaj.courses || []).map((mc) => mc.trim().toUpperCase());
          let nextCodes = [...existingCodes];
          if (oldCode && oldCode !== cleanCode && nextCodes.includes(oldCode)) {
            nextCodes = nextCodes.map((c) => (c === oldCode ? cleanCode : c));
          } else if (!nextCodes.includes(cleanCode)) {
            nextCodes.push(cleanCode);
          }
          const updatedTargetMaj = await api.majors.updateCourses(targetMajorId, nextCodes);
          if (updatedTargetMaj) {
            setMajors((prev) => prev.map((m) => (m.id === targetMajorId ? updatedTargetMaj : m)));
          }
        }
      } else if (targetDegreeId) {
        // 4. Otherwise, if a Degree is selected (with no Major), assign as a Core Degree course
        const targetDeg = degrees.find((d) => d.id === targetDegreeId);
        if (targetDeg) {
          const existingCodes = (targetDeg.courses || []).map((dc) => dc.trim().toUpperCase());
          let nextCodes = [...existingCodes];
          if (oldCode && oldCode !== cleanCode && nextCodes.includes(oldCode)) {
            nextCodes = nextCodes.map((c) => (c === oldCode ? cleanCode : c));
          } else if (!nextCodes.includes(cleanCode)) {
            nextCodes.push(cleanCode);
          }
          const updatedTargetDeg = await api.degrees.updateCourses(targetDegreeId, nextCodes);
          if (updatedTargetDeg) {
            setDegrees((prev) => prev.map((d) => (d.id === targetDegreeId ? updatedTargetDeg : d)));
          }
        }
      } else if (targetInstituteId) {
        // 5. If an Institute is selected without a Degree, assign to Institute's general_courses
        const targetInst = institutes.find((i) => i.id === targetInstituteId);
        if (targetInst) {
          const existingCodes = (targetInst.general_courses || []).map((gc) => gc.trim().toUpperCase());
          let nextCodes = [...existingCodes];
          if (oldCode && oldCode !== cleanCode && nextCodes.includes(oldCode)) {
            nextCodes = nextCodes.map((c) => (c === oldCode ? cleanCode : c));
          } else if (!nextCodes.includes(cleanCode)) {
            nextCodes.push(cleanCode);
          }
          const updatedTargetInst = await api.institutes.updateGeneralCourses(targetInstituteId, nextCodes);
          if (updatedTargetInst) {
            setInstitutes((prev) => prev.map((i) => (i.id === targetInstituteId ? updatedTargetInst : i)));
          }
        }
      }

      showFeedback(
        'success',
        editingItem
          ? `Course '${cleanCode}' updated successfully.`
          : `Course '${cleanCode}' created${
              targetMajorId
                ? ' and assigned to major'
                : targetDegreeId
                ? ' and assigned to degree'
                : targetInstituteId
                ? ' and added to institute general courses'
                : ''
            } successfully.`
      );
      closeModal();
      await loadAllData(false);
    } catch (err) {
      setModalError(err.message || 'Failed to save course.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleCoursePrerequisite = (courseCode) => {
    setCourseForm((prev) => {
      const exists = prev.prerequisite_courses.includes(courseCode);
      return {
        ...prev,
        prerequisite_courses: exists
          ? prev.prerequisite_courses.filter((p) => p !== courseCode)
          : [...prev.prerequisite_courses, courseCode],
      };
    });
  };

  // ----------------------------------------------------
  // DEGREE HANDLERS
  // ----------------------------------------------------
  const getInstituteInternshipCourse = (instituteId) => {
    if (!instituteId) return null;
    const inst = institutes.find((i) => String(i.id) === String(instituteId));
    if (inst?.internship_course) return inst.internship_course;
    return (
      courses.find(
        (c) => String(c.institute_id) === String(instituteId) && isInternshipCourse(c)
      ) || null
    );
  };

  const openDegreeModal = (deg = null) => {
    setModalError('');
    setFeedback({ type: '', message: '' });
    if (deg) {
      setEditingItem(deg);
      const instId = deg.institute_id || (institutes[0]?.id || '');
      const internCourse = getInstituteInternshipCourse(instId);
      const internCodeUp = internCourse ? internCourse.code.trim().toUpperCase() : null;
      const rawCourses = Array.isArray(deg.courses) ? [...deg.courses] : [];
      const degHasIntern = Boolean(
        internCodeUp && rawCourses.some((code) => code.trim().toUpperCase() === internCodeUp)
      );
      const nonInternCourses = internCodeUp
        ? rawCourses.filter((code) => code.trim().toUpperCase() !== internCodeUp)
        : rawCourses;
      setDegreeForm({
        name: deg.name,
        year_count: deg.year_count || 4,
        institute_id: instId,
        courses: nonInternCourses,
        has_internship: degHasIntern,
      });
    } else {
      setEditingItem(null);
      setDegreeForm({
        name: '',
        year_count: 4,
        institute_id: institutes[0]?.id || '',
        courses: [],
        has_internship: false,
      });
    }
    setModalType('degree');
  };

  const handleSaveDegree = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!degreeForm.name.trim() || !degreeForm.institute_id) {
      setModalError('Degree name and institute are required.');
      return;
    }
    setIsSaving(true);
    try {
      const internCourse = getInstituteInternshipCourse(degreeForm.institute_id);
      const internCodeUp = internCourse ? internCourse.code.trim().toUpperCase() : null;
      let finalCourses = [...degreeForm.courses];
      if (degreeForm.has_internship && internCodeUp) {
        if (!finalCourses.some((c) => c.trim().toUpperCase() === internCodeUp)) {
          finalCourses.push(internCourse.code);
        }
      } else if (internCodeUp) {
        finalCourses = finalCourses.filter((c) => c.trim().toUpperCase() !== internCodeUp);
      }

      const payload = {
        name: degreeForm.name.trim(),
        year_count: Number(degreeForm.year_count),
        institute_id: Number(degreeForm.institute_id),
        courses: finalCourses,
        has_internship: Boolean(degreeForm.has_internship),
      };

      if (editingItem) {
        const updated = await api.degrees.update(editingItem.id, payload);
        if (updated) {
          setDegrees((prev) => prev.map((d) => (d.id === editingItem.id ? updated : d)));
        }
        showFeedback('success', `Degree '${payload.name}' updated successfully.`);
      } else {
        const created = await api.degrees.create(payload);
        if (created) {
          setDegrees((prev) => [...prev, created]);
        }
        showFeedback('success', `Degree '${payload.name}' created successfully.`);
      }
      closeModal();
      await loadAllData(false);
    } catch (err) {
      setModalError(err.message || 'Failed to save degree.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleDegreeCourse = (courseCode) => {
    setDegreeForm((prev) => {
      const exists = prev.courses.includes(courseCode);
      return {
        ...prev,
        courses: exists ? prev.courses.filter((c) => c !== courseCode) : [...prev.courses, courseCode],
      };
    });
  };

  // ----------------------------------------------------
  // MAJOR HANDLERS
  // ----------------------------------------------------
  const openMajorModal = (maj = null) => {
    setModalError('');
    setFeedback({ type: '', message: '' });
    if (maj) {
      setEditingItem(maj);
      setMajorForm({
        name: maj.name,
        degree_id: maj.degree_id || (degrees[0]?.id || ''),
        courses: Array.isArray(maj.courses) ? [...maj.courses] : [],
      });
    } else {
      setEditingItem(null);
      setMajorForm({
        name: '',
        degree_id: degrees[0]?.id || '',
        courses: [],
      });
    }
    setModalType('major');
  };

  const handleSaveMajor = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!majorForm.name.trim() || !majorForm.degree_id) {
      setModalError('Major name and degree are required.');
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        name: majorForm.name.trim(),
        degree_id: Number(majorForm.degree_id),
        courses: majorForm.courses,
      };

      if (editingItem) {
        const updated = await api.majors.update(editingItem.id, payload);
        if (updated) {
          setMajors((prev) => prev.map((m) => (m.id === editingItem.id ? updated : m)));
        }
        showFeedback('success', `Major '${payload.name}' updated successfully.`);
      } else {
        const created = await api.majors.create(payload);
        if (created) {
          setMajors((prev) => [...prev, created]);
        }
        showFeedback('success', `Major '${payload.name}' created successfully.`);
      }
      closeModal();
      await loadAllData(false);
    } catch (err) {
      setModalError(err.message || 'Failed to save major.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleMajorCourse = (courseCode) => {
    setMajorForm((prev) => {
      const exists = prev.courses.includes(courseCode);
      return {
        ...prev,
        courses: exists ? prev.courses.filter((c) => c !== courseCode) : [...prev.courses, courseCode],
      };
    });
  };

  // ----------------------------------------------------
  // DELETE HANDLERS (Generic & Student)
  // ----------------------------------------------------
  const confirmDelete = (type, item) => {
    setModalError('');
    setFeedback({ type: '', message: '' });
    setDeleteTarget({ type, item });
    setModalType('deleteConfirm');
  };

  const handleExecuteDelete = async () => {
    if (!deleteTarget) return;
    setModalError('');
    const { type, item } = deleteTarget;
    setIsSaving(true);
    try {
      if (type === 'institute') {
        await api.institutes.delete(item.id);
        setInstitutes((prev) => prev.filter((i) => i.id !== item.id));
        showFeedback('success', `Institute '${item.name}' deleted.`);
      } else if (type === 'course') {
        await api.courses.delete(item.id);
        setCourses((prev) => prev.filter((c) => c.id !== item.id));
        showFeedback('success', `Course '${item.code}' deleted.`);
      } else if (type === 'degree') {
        await api.degrees.delete(item.id);
        setDegrees((prev) => prev.filter((d) => d.id !== item.id));
        showFeedback('success', `Degree '${item.name}' deleted.`);
      } else if (type === 'major') {
        await api.majors.delete(item.id);
        setMajors((prev) => prev.filter((m) => m.id !== item.id));
        showFeedback('success', `Major '${item.name}' deleted.`);
      } else if (type === 'student') {
        await api.students.delete(item.id);
        setStudents((prev) => prev.filter((s) => s.id !== item.id));
        showFeedback('success', `Student '${item.name}' and their academic transcript were deleted successfully.`);
      }
      closeModal();
      await loadAllData(false);
    } catch (err) {
      setModalError(err.message || `Failed to delete ${type}.`);
    } finally {
      setIsSaving(false);
    }
  };

  // ----------------------------------------------------
  // FILTERED LISTS
  // ----------------------------------------------------
  const isInternshipCourse = (c) => (c?.title || '').trim().toLowerCase() === 'internship';

  const nonInternshipCourses = useMemo(() => {
    return courses.filter((c) => !isInternshipCourse(c));
  }, [courses]);

  const filteredInstitutes = useMemo(() => {
    return institutes.filter((inst) =>
      inst.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [institutes, searchQuery]);

  const filteredCourses = useMemo(() => {
    return nonInternshipCourses.filter((c) => {
      const matchSearch =
        c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchSubject =
        !filterSubjectType ||
        (filterSubjectType === '__NONE__' ? !c.subject_type : c.subject_type === filterSubjectType);
      const matchInst = !filterInstituteId || c.institute_id === Number(filterInstituteId);
      return matchSearch && matchSubject && matchInst;
    });
  }, [nonInternshipCourses, searchQuery, filterSubjectType, filterInstituteId]);

  // Courses available for the Institute being edited
  const availableCoursesForInstitute = useMemo(() => {
    if (!editingItem?.id) return [];
    return nonInternshipCourses.filter((c) => c.institute_id === editingItem.id);
  }, [nonInternshipCourses, editingItem]);

  // Courses available for the Degree's institute
  const availableCoursesForDegree = useMemo(() => {
    if (!degreeForm.institute_id) return [];
    return nonInternshipCourses.filter((c) => String(c.institute_id) === String(degreeForm.institute_id));
  }, [nonInternshipCourses, degreeForm.institute_id]);

  const selectedDegreeInstituteInternship = useMemo(() => {
    return getInstituteInternshipCourse(degreeForm.institute_id);
  }, [institutes, courses, degreeForm.institute_id]);

  // Courses available for the Major's parent degree institute
  const availableCoursesForMajor = useMemo(() => {
    if (!majorForm.degree_id) return [];
    const deg = degrees.find((d) => String(d.id) === String(majorForm.degree_id));
    if (!deg?.institute_id) return [];
    return nonInternshipCourses.filter((c) => c.institute_id === deg.institute_id);
  }, [nonInternshipCourses, majorForm.degree_id, degrees]);

  // Degrees available in the Course Form's selected institute
  const courseFormDegreesInInstitute = useMemo(() => {
    if (!courseForm.institute_id) return degrees;
    return degrees.filter((d) => d.institute_id === Number(courseForm.institute_id));
  }, [degrees, courseForm.institute_id]);

  const selectedCourseInstitute = useMemo(() => {
    return institutes.find((i) => String(i.id) === String(courseForm.institute_id)) || institutes[0] || null;
  }, [institutes, courseForm.institute_id]);

  const courseCreditHourMax = useMemo(() => {
    if (!selectedCourseInstitute) return undefined;
    const rawLimit = courseForm.summer_eligibility
      ? Number(selectedCourseInstitute.summer_credit_hour_limit)
      : Number(selectedCourseInstitute.semester_credit_hour_limit ?? selectedCourseInstitute.semester_limit);
    return Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined;
  }, [selectedCourseInstitute, courseForm.summer_eligibility]);

  const COURSE_CODE_REGEX = /^[A-Z]{2,}[0-9]+[A-Z0-9]*$/;

  const courseCodeError = useMemo(() => {
    const cleanCode = courseForm.code.trim().toUpperCase();
    if (!cleanCode) return '';
    if (cleanCode.length > 50 || !COURSE_CODE_REGEX.test(cleanCode)) {
      return 'Invalid course code. Use at least 2 letters followed by numbers with no spaces or special characters (e.g. CSEN501, MATH103).';
    }
    const activeInstId = courseForm.institute_id
      ? Number(courseForm.institute_id)
      : (institutes[0]?.id ? Number(institutes[0].id) : null);
    if (
      activeInstId &&
      courses.some(
        (c) =>
          c.institute_id === activeInstId &&
          c.code.trim().toUpperCase() === cleanCode &&
          (!editingItem || c.id !== editingItem.id)
      )
    ) {
      return `Course with code '${cleanCode}' already exists for this institute.`;
    }
    return '';
  }, [courseForm.code, courseForm.institute_id, institutes, courses, editingItem]);

  const courseCreditHourExceedsLimit = Boolean(
    courseCreditHourMax != null &&
    courseForm.credit_hours !== '' &&
    Number(courseForm.credit_hours) > courseCreditHourMax
  );

  const internshipCreditHourMax = useMemo(() => {
    const rawLimit = instituteForm.internship_summer_eligibility
      ? Number(instituteForm.summer_credit_hour_limit)
      : Number(instituteForm.semester_credit_hour_limit);
    return Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined;
  }, [
    instituteForm.internship_summer_eligibility,
    instituteForm.summer_credit_hour_limit,
    instituteForm.semester_credit_hour_limit,
  ]);

  const internshipCreditHourExceedsLimit = Boolean(
    instituteForm.has_internship &&
    internshipCreditHourMax != null &&
    instituteForm.internship_credit_hours !== '' &&
    Number(instituteForm.internship_credit_hours) > internshipCreditHourMax
  );

  // Majors available in the Course Form's selected degree
  const courseFormMajorsInDegree = useMemo(() => {
    if (!courseForm.degree_id) return [];
    return majors.filter((m) => m.degree_id === Number(courseForm.degree_id));
  }, [majors, courseForm.degree_id]);

  // Degrees available in the Prerequisite Filter's selected institute (strictly scoped to course's institute)
  const prereqFilterDegreesInInstitute = useMemo(() => {
    const activeInstId = courseForm.institute_id
      ? Number(courseForm.institute_id)
      : (prereqFilterInstituteId ? Number(prereqFilterInstituteId) : null);
    if (!activeInstId) return degrees;
    return degrees.filter((d) => d.institute_id === activeInstId);
  }, [degrees, courseForm.institute_id, prereqFilterInstituteId]);

  // Majors available in the Prerequisite Filter's selected degree
  const prereqFilterMajorsInDegree = useMemo(() => {
    if (!prereqFilterDegreeId || prereqFilterDegreeId === '__general__') return [];
    return majors.filter((m) => m.degree_id === Number(prereqFilterDegreeId));
  }, [majors, prereqFilterDegreeId]);

  // Candidate prerequisite courses strictly filtered by course's institute, degree in that institute, and optional major
  const filteredPrerequisiteCourses = useMemo(() => {
    const courseInstId = courseForm.institute_id
      ? Number(courseForm.institute_id)
      : (editingItem?.institute_id || null);

    // Candidates MUST belong to the same institute as the course and cannot be the course itself
    const baseCourses = nonInternshipCourses.filter((c) => {
      if (editingItem && c.code === editingItem.code && c.institute_id === editingItem.institute_id) {
        return false;
      }
      if (courseInstId && c.institute_id !== courseInstId) {
        return false;
      }
      return true;
    });

    const activeInstId = courseInstId || (prereqFilterInstituteId ? Number(prereqFilterInstituteId) : null);

    if (prereqFilterDegreeId === '__general__' && activeInstId) {
      const targetInst = institutes.find((i) => i.id === activeInstId);
      const allowedCodes = new Set(
        (targetInst?.general_courses || []).map((code) => code.trim().toUpperCase())
      );
      return baseCourses.filter((c) => allowedCodes.has(c.code.trim().toUpperCase()));
    }

    if (prereqFilterMajorId === '__core__' && prereqFilterDegreeId) {
      const targetDeg = degrees.find((d) => d.id === Number(prereqFilterDegreeId));
      const allowedCodes = new Set(
        (targetDeg?.courses || []).map((code) => code.trim().toUpperCase())
      );
      return baseCourses.filter((c) => allowedCodes.has(c.code.trim().toUpperCase()));
    }

    if (prereqFilterMajorId && prereqFilterMajorId !== '__core__') {
      const targetMaj = majors.find((m) => m.id === Number(prereqFilterMajorId));
      const allowedCodes = new Set(
        (targetMaj?.courses || []).map((code) => code.trim().toUpperCase())
      );
      return baseCourses.filter((c) => allowedCodes.has(c.code.trim().toUpperCase()));
    }

    if (prereqFilterDegreeId) {
      const targetDeg = degrees.find((d) => d.id === Number(prereqFilterDegreeId));
      const allowedCodes = new Set();
      if (targetDeg) {
        (targetDeg.courses || []).forEach((code) => allowedCodes.add(code.trim().toUpperCase()));
        majors
          .filter((m) => m.degree_id === targetDeg.id)
          .forEach((m) => (m.courses || []).forEach((code) => allowedCodes.add(code.trim().toUpperCase())));
      }
      return baseCourses.filter((c) => allowedCodes.has(c.code.trim().toUpperCase()));
    }

    if (activeInstId) {
      const targetInst = institutes.find((i) => i.id === activeInstId);
      const instDegrees = degrees.filter((d) => d.institute_id === activeInstId);
      const instDegIds = new Set(instDegrees.map((d) => d.id));
      const allowedCodes = new Set();
      (targetInst?.general_courses || []).forEach((code) => allowedCodes.add(code.trim().toUpperCase()));
      instDegrees.forEach((d) => {
        (d.courses || []).forEach((code) => allowedCodes.add(code.trim().toUpperCase()));
      });
      majors
        .filter((m) => instDegIds.has(m.degree_id))
        .forEach((m) => (m.courses || []).forEach((code) => allowedCodes.add(code.trim().toUpperCase())));
      return baseCourses.filter((c) => allowedCodes.has(c.code.trim().toUpperCase()));
    }

    return baseCourses;
  }, [nonInternshipCourses, editingItem, courseForm.institute_id, prereqFilterInstituteId, prereqFilterDegreeId, prereqFilterMajorId, institutes, degrees, majors]);

  const filteredDegrees = useMemo(() => {
    return degrees.filter((d) => {
      const matchSearch = d.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchInst = !filterInstituteId || d.institute_id === Number(filterInstituteId);
      return matchSearch && matchInst;
    });
  }, [degrees, searchQuery, filterInstituteId]);

  const filteredMajors = useMemo(() => {
    return majors.filter((m) => {
      const matchSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase());
      const parentDeg = degrees.find((d) => d.id === m.degree_id);
      const matchInst = !filterInstituteId || parentDeg?.institute_id === Number(filterInstituteId);
      const matchDeg = !filterDegreeId || m.degree_id === Number(filterDegreeId);
      return matchSearch && matchInst && matchDeg;
    });
  }, [majors, searchQuery, filterInstituteId, filterDegreeId, degrees]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchInst = !filterInstituteId || s.institution_id === Number(filterInstituteId);
      const matchDeg = !filterDegreeId || s.degree_id === Number(filterDegreeId);
      return matchSearch && matchInst && matchDeg;
    });
  }, [students, searchQuery, filterInstituteId, filterDegreeId]);

  // Lookup helpers
  const getInstituteName = (instId) => {
    const inst = institutes.find((i) => i.id === instId);
    return inst ? inst.name : `Institute #${instId}`;
  };

  const getDegreeName = (degId) => {
    const deg = degrees.find((d) => d.id === degId);
    return deg ? deg.name : `Degree #${degId}`;
  };

  const getMajorName = (majId) => {
    const maj = majors.find((m) => m.id === majId);
    return maj ? maj.name : majId ? `Major #${majId}` : 'Undeclared';
  };

  return (
    <div className="page-container" style={{ minHeight: '100vh', background: '#f5f9f6' }}>
      <Navbar />

      <main className="content-wrap" style={{ padding: '30px 24px 60px 24px' }}>
        {/* Page Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '24px'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <div style={{ padding: '8px', background: '#eaf4ee', borderRadius: '10px', color: '#1a4731' }}>
                <GraduationCap size={24} />
              </div>
              <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#1a4731' }}>
                Admin Management Portal
              </h1>
            </div>
            <p style={{ fontSize: '14.5px', color: '#556960' }}>
              Create, configure, and manage Institutes, Courses, Degrees, Majors, and manage Student accounts.
            </p>
          </div>

          <button
            onClick={loadAllData}
            disabled={loading}
            className="btn-secondary-pill"
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontSize: '13.5px' }}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            <span>Refresh Data</span>
          </button>
        </div>

        {/* Feedback Alert Banner */}
        {feedback.message && !modalType && (
          <div
            style={{
              padding: '12px 18px',
              borderRadius: '10px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: feedback.type === 'error' ? '#fde8e8' : '#eaf4ee',
              color: feedback.type === 'error' ? '#9b1c1c' : '#1a4731',
              border: `1px solid ${feedback.type === 'error' ? '#f8b4b4' : '#b7dec7'}`,
              fontSize: '14px',
              fontWeight: 500,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {feedback.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
              <span>{feedback.message}</span>
            </div>
            <button
              onClick={() => setFeedback({ type: '', message: '' })}
              style={{ background: 'transparent', color: 'inherit', padding: '2px' }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Quick Metric Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '16px',
          marginBottom: '28px'
        }}>
          <div
            onClick={() => setActiveTab('institutes')}
            style={{
              background: activeTab === 'institutes' ? '#1a4731' : '#ffffff',
              color: activeTab === 'institutes' ? '#ffffff' : '#1a4731',
              padding: '18px 20px',
              borderRadius: '12px',
              border: '1px solid #e1ebe4',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, opacity: 0.9 }}>Institutes</span>
              <Building2 size={20} />
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800 }}>{institutes.length}</div>
          </div>

          <div
            onClick={() => setActiveTab('courses')}
            style={{
              background: activeTab === 'courses' ? '#1a4731' : '#ffffff',
              color: activeTab === 'courses' ? '#ffffff' : '#1a4731',
              padding: '18px 20px',
              borderRadius: '12px',
              border: '1px solid #e1ebe4',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, opacity: 0.9 }}>Courses</span>
              <BookOpen size={20} />
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800 }}>{nonInternshipCourses.length}</div>
          </div>

          <div
            onClick={() => setActiveTab('degrees')}
            style={{
              background: activeTab === 'degrees' ? '#1a4731' : '#ffffff',
              color: activeTab === 'degrees' ? '#ffffff' : '#1a4731',
              padding: '18px 20px',
              borderRadius: '12px',
              border: '1px solid #e1ebe4',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, opacity: 0.9 }}>Degrees</span>
              <Award size={20} />
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800 }}>{degrees.length}</div>
          </div>

          <div
            onClick={() => setActiveTab('majors')}
            style={{
              background: activeTab === 'majors' ? '#1a4731' : '#ffffff',
              color: activeTab === 'majors' ? '#ffffff' : '#1a4731',
              padding: '18px 20px',
              borderRadius: '12px',
              border: '1px solid #e1ebe4',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, opacity: 0.9 }}>Majors</span>
              <Layers size={20} />
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800 }}>{majors.length}</div>
          </div>

          <div
            onClick={() => setActiveTab('students')}
            style={{
              background: activeTab === 'students' ? '#1a4731' : '#ffffff',
              color: activeTab === 'students' ? '#ffffff' : '#1a4731',
              padding: '18px 20px',
              borderRadius: '12px',
              border: '1px solid #e1ebe4',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, opacity: 0.9 }}>Students</span>
              <Users size={20} />
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800 }}>{students.length}</div>
          </div>
        </div>

        {/* Tab Navigation & Search Toolbar */}
        <div style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e1ebe4',
          padding: '16px 20px',
          marginBottom: '24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}>
          {/* Navigation Pills */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              onClick={() => { setActiveTab('institutes'); setSearchQuery(''); }}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: 600,
                background: activeTab === 'institutes' ? '#1a4731' : '#f0f5f2',
                color: activeTab === 'institutes' ? '#ffffff' : '#374151',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Building2 size={16} />
              <span>Institutes</span>
            </button>

            <button
              onClick={() => { setActiveTab('courses'); setSearchQuery(''); }}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: 600,
                background: activeTab === 'courses' ? '#1a4731' : '#f0f5f2',
                color: activeTab === 'courses' ? '#ffffff' : '#374151',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <BookOpen size={16} />
              <span>Courses</span>
            </button>

            <button
              onClick={() => { setActiveTab('degrees'); setSearchQuery(''); }}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: 600,
                background: activeTab === 'degrees' ? '#1a4731' : '#f0f5f2',
                color: activeTab === 'degrees' ? '#ffffff' : '#374151',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Award size={16} />
              <span>Degrees</span>
            </button>

            <button
              onClick={() => { setActiveTab('majors'); setSearchQuery(''); }}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: 600,
                background: activeTab === 'majors' ? '#1a4731' : '#f0f5f2',
                color: activeTab === 'majors' ? '#ffffff' : '#374151',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Layers size={16} />
              <span>Majors</span>
            </button>

            <button
              onClick={() => { setActiveTab('students'); setSearchQuery(''); }}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: 600,
                background: activeTab === 'students' ? '#1a4731' : '#f0f5f2',
                color: activeTab === 'students' ? '#ffffff' : '#374151',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Users size={16} />
              <span>Students</span>
            </button>
          </div>

          {/* Action Bar (Search & Add Button) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder={`Search ${activeTab}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  padding: '8px 12px 8px 34px',
                  border: '1px solid #d3dfd8',
                  borderRadius: '8px',
                  fontSize: '13.5px',
                  width: '210px',
                  outline: 'none',
                }}
              />
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '10px', color: '#6b7280' }} />
            </div>

            {/* Tab specific Add buttons */}
            {activeTab === 'institutes' && (
              <button
                onClick={() => openInstituteModal()}
                className="btn-primary-pill"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13.5px' }}
              >
                <Plus size={16} />
                <span>Create Institute</span>
              </button>
            )}

            {activeTab === 'courses' && (
              <button
                onClick={() => openCourseModal()}
                className="btn-primary-pill"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13.5px' }}
              >
                <Plus size={16} />
                <span>Create Course</span>
              </button>
            )}

            {activeTab === 'degrees' && (
              <button
                onClick={() => openDegreeModal()}
                className="btn-primary-pill"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13.5px' }}
              >
                <Plus size={16} />
                <span>Create Degree</span>
              </button>
            )}

            {activeTab === 'majors' && (
              <button
                onClick={() => openMajorModal()}
                className="btn-primary-pill"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13.5px' }}
              >
                <Plus size={16} />
                <span>Create Major</span>
              </button>
            )}
          </div>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* TAB 1: INSTITUTES TABLE */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === 'institutes' && (
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e1ebe4', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
              <thead>
                <tr style={{ background: '#f8faf9', borderBottom: '1px solid #e1ebe4', color: '#1a4731' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>ID</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Institute Name</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Semester Limit</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Summer Limit</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Elective Count</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Elective Credit Hours</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>General Courses</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredInstitutes.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ padding: '36px', textAlign: 'center', color: '#6b7280' }}>
                      No institutes found.
                    </td>
                  </tr>
                ) : (
                  filteredInstitutes.map((inst) => (
                    <tr key={inst.id} style={{ borderBottom: '1px solid #f0f4f1' }}>
                      <td style={{ padding: '14px 18px', fontWeight: 600, color: '#6b7280' }}>#{inst.id}</td>
                      <td style={{ padding: '14px 18px', fontWeight: 600, color: '#1a4731' }}>
                        <div>{inst.name}</div>
                        {inst.has_internship && inst.internship_course && (
                          <span style={{
                            display: 'inline-block',
                            marginTop: '4px',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '4px',
                            background: '#ecfdf5',
                            color: '#047857',
                            border: '1px solid #a7f3d0',
                          }}>
                            Internship: {inst.internship_course.code}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <span style={{ padding: '4px 8px', background: '#eaf4ee', borderRadius: '6px', fontWeight: 600, color: '#1a4731' }}>
                          {inst.semester_credit_hour_limit ?? inst.semester_limit} Cr
                        </span>
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <span style={{ padding: '4px 8px', background: '#fff4ed', borderRadius: '6px', fontWeight: 600, color: '#d66838' }}>
                          {inst.summer_credit_hour_limit ?? 6} Cr
                        </span>
                      </td>
                      <td style={{ padding: '14px 18px' }}>{inst.elective_count ?? 4} courses</td>
                      <td style={{ padding: '14px 18px', fontWeight: 600 }}>{inst.elective_credit_hours ?? 12} Cr</td>
                      <td style={{ padding: '14px 18px' }}>
                        {inst.general_courses && inst.general_courses.length > 0 ? (
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', maxWidth: '240px' }}>
                            {inst.general_courses.slice(0, 4).map((code) => (
                              <span key={code} style={{ fontSize: '11px', background: '#f3e8ff', color: '#6b21a8', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                                {code}
                              </span>
                            ))}
                            {inst.general_courses.length > 4 && (
                              <span style={{ fontSize: '11px', color: '#6b7280', alignSelf: 'center' }}>
                                +{inst.general_courses.length - 4} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: '#9ca3af' }}>None</span>
                        )}
                      </td>
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => openInstituteModal(inst)}
                            title="Edit Institute"
                            style={{ padding: '6px 10px', background: '#eaf4ee', color: '#1a4731', borderRadius: '6px' }}
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() => confirmDelete('institute', inst)}
                            title="Delete Institute"
                            style={{ padding: '6px 10px', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 2: COURSES TABLE */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === 'courses' && (
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e1ebe4', overflow: 'hidden' }}>
            {/* Filter Toolbar: Institute & Subject */}
            <div style={{
              padding: '12px 18px',
              background: '#f8faf9',
              borderBottom: '1px solid #e1ebe4',
              display: 'flex',
              gap: '14px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={15} style={{ color: '#1a4731' }} />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>Filter Institute:</span>
                <select
                  value={filterInstituteId}
                  onChange={(e) => setFilterInstituteId(e.target.value)}
                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                >
                  <option value="">All Institutes</option>
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>Filter Subject:</span>
                <select
                  value={filterSubjectType}
                  onChange={(e) => setFilterSubjectType(e.target.value)}
                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                >
                  <option value="">All Subjects</option>
                  <option value="__NONE__">No Subject Type</option>
                  <option value="Mathematics & Statistics">Mathematics & Statistics</option>
                  <option value="Computer Science & IT">Computer Science & IT</option>
                  <option value="Engineering & Technology">Engineering & Technology</option>
                  <option value="Business & Finance">Business & Finance</option>
                  <option value="Natural Sciences">Natural Sciences</option>
                  <option value="Humanities & Literature">Humanities & Literature</option>
                  <option value="Social Sciences">Social Sciences</option>
                  <option value="Law & Legal Studies">Law & Legal Studies</option>
                  <option value="Medicine & Health Sciences">Medicine & Health Sciences</option>
                  <option value="Arts & Design">Arts & Design</option>
                  <option value="Communication & Media">Communication & Media</option>
                  <option value="Architecture & Design">Architecture & Design</option>
                  <option value="Interdisciplinary Studies">Interdisciplinary Studies</option>
                  <option value="Environmental & Agricultural Sciences">Environmental & Agricultural Sciences</option>
                </select>
              </div>

              {(filterInstituteId || filterSubjectType) && (
                <button
                  type="button"
                  onClick={() => { setFilterInstituteId(''); setFilterSubjectType(''); }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    border: '1px solid #d3dfd8',
                    background: '#ffffff',
                    fontSize: '12px',
                    color: '#6b7280',
                    cursor: 'pointer',
                  }}
                >
                  Clear Filters
                </button>
              )}

              <span style={{ fontSize: '12.5px', color: '#6b7280', marginLeft: 'auto' }}>
                Showing {filteredCourses.length} of {nonInternshipCourses.length} courses
              </span>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
              <thead>
                <tr style={{ background: '#f8faf9', borderBottom: '1px solid #e1ebe4', color: '#1a4731' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Code</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Title</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Degree / Institute</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Credits</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Subject</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Prerequisites</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Semesters</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Summer</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCourses.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ padding: '36px', textAlign: 'center', color: '#6b7280' }}>
                      No courses found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredCourses.map((c) => {
                    const assignedMajor = findMajorForCourseCode(c.code, c.institute_id);
                    const assignedDegree = assignedMajor
                      ? degrees.find((d) => d.id === assignedMajor.degree_id) || findDegreeForCourseCode(c.code, c.institute_id)
                      : findDegreeForCourseCode(c.code, c.institute_id);
                    const assignedGeneralInst = findInstituteForGeneralCourseCode(c.code, c.institute_id);
                    return (
                    <tr key={c.id} style={{ borderBottom: '1px solid #f0f4f1' }}>
                      <td style={{ padding: '12px 18px' }}>
                        <span style={{ fontWeight: 700, color: '#1a4731', padding: '3px 8px', background: '#eaf4ee', borderRadius: '6px' }}>
                          {c.code}
                        </span>
                      </td>
                      <td style={{ padding: '12px 18px', fontWeight: 500 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span>{c.title}</span>
                          {c.bachelor && (
                            <span style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: '4px',
                              background: '#fef3c7',
                              color: '#92400e',
                              border: '1px solid #fde68a',
                            }}>
                              Bachelor
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px 18px' }}>
                        {assignedDegree ? (
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#1a4731' }}>
                              {assignedDegree.name}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                              <span style={{ fontSize: '11.5px', color: '#6b7280' }}>
                                {getInstituteName(assignedDegree.institute_id)}
                              </span>
                              {assignedMajor ? (
                                <span style={{
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  background: '#fef3c7',
                                  color: '#92400e',
                                }}>
                                  Major: {assignedMajor.name}
                                </span>
                              ) : (
                                <span style={{
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  background: '#eaf4ee',
                                  color: '#1a4731',
                                }}>
                                  Core Degree
                                </span>
                              )}
                            </div>
                          </div>
                        ) : assignedGeneralInst ? (
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#6b21a8' }}>
                              {assignedGeneralInst.name}
                            </div>
                            <span style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '4px',
                              background: '#f3e8ff',
                              color: '#6b21a8',
                            }}>
                              Institute General Course
                            </span>
                          </div>
                        ) : c.institute_id ? (
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#1a4731' }}>
                              {getInstituteName(c.institute_id)}
                            </div>
                            <span style={{ fontSize: '11px', color: '#6b7280' }}>Institute Course</span>
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: '#9ca3af' }}>General Catalog</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 18px', fontWeight: 600 }}>{c.credit_hours} Cr</td>
                      <td style={{ padding: '12px 18px' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          background: !c.subject_type
                            ? '#f3f4f6'
                            : c.subject_type === 'CORE'
                              ? '#dbeafe'
                              : c.subject_type === 'MAJOR'
                                ? '#fef3c7'
                                : '#eaf4ee',
                          color: !c.subject_type
                            ? '#6b7280'
                            : c.subject_type === 'CORE'
                              ? '#1e40af'
                              : c.subject_type === 'MAJOR'
                                ? '#92400e'
                                : '#1a4731'
                        }}>
                          {c.subject_type || 'None'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 18px' }}>
                        {c.prerequisite_courses && c.prerequisite_courses.length > 0 ? (
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {c.prerequisite_courses.map((p) => (
                              <span key={p} style={{ fontSize: '11px', background: '#f3f4f6', padding: '2px 6px', borderRadius: '4px' }}>
                                {p}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: '#9ca3af' }}>None</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 18px' }}>
                        <span style={{
                          fontSize: '12px',
                          fontWeight: 600,
                          padding: '3px 8px',
                          borderRadius: '6px',
                          background: c.normal_semester_eligibility === 'both' ? '#eaf4ee' : c.normal_semester_eligibility === 'none' ? '#f3f4f6' : '#fef9c3',
                          color: c.normal_semester_eligibility === 'both' ? '#1a4731' : c.normal_semester_eligibility === 'none' ? '#4b5563' : '#854d0e',
                        }}>
                          {c.normal_semester_eligibility === 'both'
                            ? 'Winter & Spring'
                            : c.normal_semester_eligibility === 'winter'
                            ? 'Winter Only'
                            : c.normal_semester_eligibility === 'spring'
                            ? 'Spring Only'
                            : 'None'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 18px' }}>
                        <span style={{
                          fontSize: '11.5px',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: c.summer_eligibility ? '#eaf4ee' : '#fee2e2',
                          color: c.summer_eligibility ? '#1a4731' : '#b91c1c'
                        }}>
                          {c.summer_eligibility ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => openCourseModal(c)}
                            title="Edit Course"
                            style={{ padding: '6px 10px', background: '#eaf4ee', color: '#1a4731', borderRadius: '6px' }}
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() => confirmDelete('course', c)}
                            title="Delete Course"
                            style={{ padding: '6px 10px', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 3: DEGREES TABLE */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === 'degrees' && (
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e1ebe4', overflow: 'hidden' }}>
            {/* Filter Toolbar: Institute */}
            <div style={{
              padding: '12px 18px',
              background: '#f8faf9',
              borderBottom: '1px solid #e1ebe4',
              display: 'flex',
              gap: '14px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={15} style={{ color: '#1a4731' }} />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>Filter Institute:</span>
                <select
                  value={filterInstituteId}
                  onChange={(e) => setFilterInstituteId(e.target.value)}
                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                >
                  <option value="">All Institutes</option>
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              {filterInstituteId && (
                <button
                  type="button"
                  onClick={() => setFilterInstituteId('')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    border: '1px solid #d3dfd8',
                    background: '#ffffff',
                    fontSize: '12px',
                    color: '#6b7280',
                    cursor: 'pointer',
                  }}
                >
                  Clear Filter
                </button>
              )}

              <span style={{ fontSize: '12.5px', color: '#6b7280', marginLeft: 'auto' }}>
                Showing {filteredDegrees.length} of {degrees.length} degrees
              </span>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
              <thead>
                <tr style={{ background: '#f8faf9', borderBottom: '1px solid #e1ebe4', color: '#1a4731' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>ID</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Degree Name</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Institute</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Duration</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Core Courses</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDegrees.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '36px', textAlign: 'center', color: '#6b7280' }}>
                      No degrees found.
                    </td>
                  </tr>
                ) : (
                  filteredDegrees.map((deg) => {
                    const degInternCourse = getInstituteInternshipCourse(deg.institute_id);
                    const degHasInternship = Boolean(
                      degInternCourse &&
                      (deg.courses || []).some(
                        (code) => code.trim().toUpperCase() === degInternCourse.code.trim().toUpperCase()
                      )
                    );
                    return (
                    <tr key={deg.id} style={{ borderBottom: '1px solid #f0f4f1' }}>
                      <td style={{ padding: '14px 18px', fontWeight: 600, color: '#6b7280' }}>#{deg.id}</td>
                      <td style={{ padding: '14px 18px', fontWeight: 700, color: '#1a4731' }}>
                        <div>{deg.name}</div>
                        {degHasInternship && (
                          <span style={{
                            display: 'inline-block',
                            marginTop: '4px',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '4px',
                            background: '#ecfdf5',
                            color: '#047857',
                            border: '1px solid #a7f3d0',
                          }}>
                            Internship: {degInternCourse.code}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '14px 18px', color: '#374151' }}>{getInstituteName(deg.institute_id)}</td>
                      <td style={{ padding: '14px 18px' }}>{deg.year_count} Years</td>
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', maxWidth: '300px' }}>
                          {(deg.courses || []).slice(0, 5).map((code) => (
                            <span key={code} style={{ fontSize: '11px', background: '#eaf4ee', color: '#1a4731', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                              {code}
                            </span>
                          ))}
                          {(deg.courses || []).length > 5 && (
                            <span style={{ fontSize: '11px', color: '#6b7280', alignSelf: 'center' }}>
                              +{deg.courses.length - 5} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => openDegreeModal(deg)}
                            title="Edit Degree"
                            style={{ padding: '6px 10px', background: '#eaf4ee', color: '#1a4731', borderRadius: '6px' }}
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() => confirmDelete('degree', deg)}
                            title="Delete Degree"
                            style={{ padding: '6px 10px', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 4: MAJORS TABLE */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === 'majors' && (
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e1ebe4', overflow: 'hidden' }}>
            {/* Filter Toolbar: Institute & Degree */}
            <div style={{
              padding: '12px 18px',
              background: '#f8faf9',
              borderBottom: '1px solid #e1ebe4',
              display: 'flex',
              gap: '14px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={15} style={{ color: '#1a4731' }} />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>Filter Institute:</span>
                <select
                  value={filterInstituteId}
                  onChange={(e) => {
                    setFilterInstituteId(e.target.value);
                    setFilterDegreeId('');
                  }}
                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                >
                  <option value="">All Institutes</option>
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>Filter Degree:</span>
                <select
                  value={filterDegreeId}
                  onChange={(e) => setFilterDegreeId(e.target.value)}
                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                >
                  <option value="">{filterInstituteId ? 'All Degrees in Institute' : 'All Degrees'}</option>
                  {degrees
                    .filter((d) => !filterInstituteId || d.institute_id === Number(filterInstituteId))
                    .map((deg) => (
                      <option key={deg.id} value={deg.id}>
                        {deg.name} {!filterInstituteId ? `(${getInstituteName(deg.institute_id)})` : ''}
                      </option>
                    ))}
                </select>
              </div>

              {(filterInstituteId || filterDegreeId) && (
                <button
                  type="button"
                  onClick={() => { setFilterInstituteId(''); setFilterDegreeId(''); }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    border: '1px solid #d3dfd8',
                    background: '#ffffff',
                    fontSize: '12px',
                    color: '#6b7280',
                    cursor: 'pointer',
                  }}
                >
                  Clear Filters
                </button>
              )}

              <span style={{ fontSize: '12.5px', color: '#6b7280', marginLeft: 'auto' }}>
                Showing {filteredMajors.length} of {majors.length} majors
              </span>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
              <thead>
                <tr style={{ background: '#f8faf9', borderBottom: '1px solid #e1ebe4', color: '#1a4731' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>ID</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Major Name</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Parent Degree</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Major Courses</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMajors.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ padding: '36px', textAlign: 'center', color: '#6b7280' }}>
                      No majors found.
                    </td>
                  </tr>
                ) : (
                  filteredMajors.map((m) => (
                    <tr key={m.id} style={{ borderBottom: '1px solid #f0f4f1' }}>
                      <td style={{ padding: '14px 18px', fontWeight: 600, color: '#6b7280' }}>#{m.id}</td>
                      <td style={{ padding: '14px 18px', fontWeight: 700, color: '#1a4731' }}>{m.name}</td>
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ fontWeight: 600, color: '#374151' }}>{getDegreeName(m.degree_id)}</div>
                        {(() => {
                          const parentDeg = degrees.find((d) => d.id === m.degree_id);
                          return parentDeg ? (
                            <div style={{ fontSize: '11.5px', color: '#6b7280', marginTop: '2px' }}>
                              {getInstituteName(parentDeg.institute_id)}
                            </div>
                          ) : null;
                        })()}
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', maxWidth: '300px' }}>
                          {(m.courses || []).slice(0, 5).map((code) => (
                            <span key={code} style={{ fontSize: '11px', background: '#fef3c7', color: '#92400e', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                              {code}
                            </span>
                          ))}
                          {(m.courses || []).length > 5 && (
                            <span style={{ fontSize: '11px', color: '#6b7280', alignSelf: 'center' }}>
                              +{m.courses.length - 5} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => openMajorModal(m)}
                            title="Edit Major"
                            style={{ padding: '6px 10px', background: '#eaf4ee', color: '#1a4731', borderRadius: '6px' }}
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() => confirmDelete('major', m)}
                            title="Delete Major"
                            style={{ padding: '6px 10px', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 5: STUDENTS TABLE */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === 'students' && (
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e1ebe4', overflow: 'hidden' }}>
            {/* Caution Banner */}
            <div style={{
              padding: '12px 18px',
              background: '#fef3c7',
              borderBottom: '1px solid #fde68a',
              color: '#92400e',
              fontSize: '13.5px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <AlertTriangle size={18} />
              <span>
                <strong>Admin Caution:</strong> Deleting any student will <em>automatically and permanently purge their academic transcript and all semester records</em>.
              </span>
            </div>

            {/* Filter Toolbar: Institute & Degree */}
            <div style={{
              padding: '12px 18px',
              background: '#f8faf9',
              borderBottom: '1px solid #e1ebe4',
              display: 'flex',
              gap: '14px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={15} style={{ color: '#1a4731' }} />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>Filter Institute:</span>
                <select
                  value={filterInstituteId}
                  onChange={(e) => {
                    setFilterInstituteId(e.target.value);
                    setFilterDegreeId('');
                  }}
                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                >
                  <option value="">All Institutes</option>
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>Filter Degree:</span>
                <select
                  value={filterDegreeId}
                  onChange={(e) => setFilterDegreeId(e.target.value)}
                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                >
                  <option value="">{filterInstituteId ? 'All Degrees in Institute' : 'All Degrees'}</option>
                  {degrees
                    .filter((d) => !filterInstituteId || d.institute_id === Number(filterInstituteId))
                    .map((deg) => (
                      <option key={deg.id} value={deg.id}>
                        {deg.name} {!filterInstituteId ? `(${getInstituteName(deg.institute_id)})` : ''}
                      </option>
                    ))}
                </select>
              </div>

              {(filterInstituteId || filterDegreeId) && (
                <button
                  type="button"
                  onClick={() => { setFilterInstituteId(''); setFilterDegreeId(''); }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    border: '1px solid #d3dfd8',
                    background: '#ffffff',
                    fontSize: '12px',
                    color: '#6b7280',
                    cursor: 'pointer',
                  }}
                >
                  Clear Filters
                </button>
              )}

              <span style={{ fontSize: '12.5px', color: '#6b7280', marginLeft: 'auto' }}>
                Showing {filteredStudents.length} of {students.length} students
              </span>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
              <thead>
                <tr style={{ background: '#f8faf9', borderBottom: '1px solid #e1ebe4', color: '#1a4731' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>ID</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Student Name & Email</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Institution</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Degree & Major</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>GPA</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700 }}>Electives</th>
                  <th style={{ padding: '14px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ padding: '36px', textAlign: 'center', color: '#6b7280' }}>
                      No students found matching search.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f0f4f1' }}>
                      <td style={{ padding: '12px 18px', fontWeight: 600, color: '#6b7280' }}>#{s.id}</td>
                      <td style={{ padding: '12px 18px' }}>
                        <div style={{ fontWeight: 700, color: '#1a4731' }}>{s.name}</div>
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>{s.email}</div>
                      </td>
                      <td style={{ padding: '12px 18px', color: '#374151' }}>{getInstituteName(s.institution_id)}</td>
                      <td style={{ padding: '12px 18px' }}>
                        <div style={{ fontWeight: 600, color: '#1a4731' }}>{getDegreeName(s.degree_id)}</div>
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>{getMajorName(s.major_id)}</div>
                      </td>
                      <td style={{ padding: '12px 18px', fontWeight: 700, color: '#1a4731' }}>
                        {s.gpa !== null && s.gpa !== undefined ? s.gpa.toFixed(2) : '0.00'}
                      </td>
                      <td style={{ padding: '12px 18px' }}>
                        <span style={{
                          fontSize: '11.5px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '6px',
                          background: s.electives ? '#eaf4ee' : '#f3f4f6',
                          color: s.electives ? '#1a4731' : '#6b7280'
                        }}>
                          {s.electives ? 'Completed' : 'Pending'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                        <button
                          onClick={() => confirmDelete('student', s)}
                          className="btn-danger-pill"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 12px',
                            fontSize: '12.5px',
                            background: '#fee2e2',
                            color: '#b91c1c',
                            borderRadius: '6px',
                            border: '1px solid #fecaca',
                            fontWeight: 600
                          }}
                        >
                          <Trash2 size={14} />
                          <span>Delete Student</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* ==================================================================== */}
      {/* MODAL: CREATE / EDIT INSTITUTE */}
      {/* ==================================================================== */}
      {modalType === 'institute' && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '580px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#1a4731' }}>
                {editingItem ? 'Edit Institute' : 'Create New Institute'}
              </h2>
              <button onClick={closeModal} style={{ background: 'transparent', color: '#6b7280' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveInstitute}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  Institute Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. German University in Cairo"
                  value={instituteForm.name}
                  onChange={(e) => setInstituteForm({ ...instituteForm, name: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '14px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Semester Credit Limit
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="40"
                    required
                    value={instituteForm.semester_credit_hour_limit}
                    onChange={(e) => setInstituteForm({ ...instituteForm, semester_credit_hour_limit: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Summer Credit Limit
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    required
                    value={instituteForm.summer_credit_hour_limit}
                    onChange={(e) => setInstituteForm({ ...instituteForm, summer_credit_hour_limit: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Elective Count (Courses)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    required
                    value={instituteForm.elective_count}
                    onChange={(e) => setInstituteForm({ ...instituteForm, elective_count: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Elective Credit Hours
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    required
                    value={instituteForm.elective_credit_hours}
                    onChange={(e) => setInstituteForm({ ...instituteForm, elective_credit_hours: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '14px' }}
                  />
                </div>
              </div>

              {/* Internship Course Option */}
              <div style={{
                marginBottom: '18px',
                padding: '14px 16px',
                background: '#f4f8f5',
                borderRadius: '10px',
                border: '1px solid #d5e3da',
              }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 700, color: '#1a4731', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(instituteForm.has_internship)}
                    onChange={(e) => setInstituteForm({ ...instituteForm, has_internship: e.target.checked })}
                    style={{ width: '16px', height: '16px', accentColor: '#1a4731' }}
                  />
                  <span>This institute has an Internship course</span>
                </label>

                {editingItem && editingItem.has_internship && !instituteForm.has_internship && (
                  <div style={{
                    marginTop: '10px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#b91c1c',
                    fontSize: '12.5px',
                    fontWeight: 600,
                  }}>
                    Disabling this option will permanently delete the existing Internship course ({editingItem.internship_course?.code || 'Internship'}) when saved.
                  </div>
                )}

                {instituteForm.has_internship && (
                  <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #dce8e0' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 100px', gap: '10px', marginBottom: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Internship Course Code *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. INT400"
                          value={instituteForm.internship_code}
                          onChange={(e) => setInstituteForm({ ...instituteForm, internship_code: e.target.value })}
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Course Title (Fixed)
                        </label>
                        <input
                          type="text"
                          value="Internship"
                          readOnly
                          disabled
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#eef2ef', color: '#4b5563', fontWeight: 700 }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Credits *
                        </label>
                        <input
                          type="number"
                          min="1"
                          max={internshipCreditHourMax}
                          required
                          value={instituteForm.internship_credit_hours}
                          onChange={(e) => setInstituteForm({ ...instituteForm, internship_credit_hours: e.target.value })}
                          style={{
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border: `1px solid ${internshipCreditHourExceedsLimit ? '#dc2626' : '#d3dfd8'}`,
                            fontSize: '13px',
                            background: '#ffffff',
                          }}
                        />
                      </div>
                    </div>

                    {internshipCreditHourExceedsLimit && (
                      <div style={{ color: '#dc2626', fontSize: '12px', fontWeight: 600, marginTop: '-4px', marginBottom: '10px' }}>
                        Internship credit hours ({instituteForm.internship_credit_hours}) must be less than or equal to {internshipCreditHourMax} ({instituteForm.internship_summer_eligibility ? 'summer semester' : 'normal semester'} credit hour limit).
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Subject Type
                        </label>
                        <select
                          value={instituteForm.internship_subject_type}
                          onChange={(e) => setInstituteForm({ ...instituteForm, internship_subject_type: e.target.value })}
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '12.5px', background: '#ffffff' }}
                        >
                          <option value="">None (No Subject Type)</option>
                          <option value="Mathematics & Statistics">Mathematics & Statistics</option>
                          <option value="Computer Science & IT">Computer Science & IT</option>
                          <option value="Engineering & Technology">Engineering & Technology</option>
                          <option value="Business & Finance">Business & Finance</option>
                          <option value="Natural Sciences">Natural Sciences</option>
                          <option value="Humanities & Literature">Humanities & Literature</option>
                          <option value="Social Sciences">Social Sciences</option>
                          <option value="Law & Legal Studies">Law & Legal Studies</option>
                          <option value="Medicine & Health Sciences">Medicine & Health Sciences</option>
                          <option value="Arts & Design">Arts & Design</option>
                          <option value="Communication & Media">Communication & Media</option>
                          <option value="Architecture & Design">Architecture & Design</option>
                          <option value="Interdisciplinary Studies">Interdisciplinary Studies</option>
                          <option value="Environmental & Agricultural Sciences">Environmental & Agricultural Sciences</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Normal Semester Eligibility
                        </label>
                        <select
                          value={instituteForm.internship_normal_semester_eligibility}
                          onChange={(e) => setInstituteForm({ ...instituteForm, internship_normal_semester_eligibility: e.target.value })}
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '12.5px', background: '#ffffff' }}
                        >
                          <option value="both">Winter & Spring (Both)</option>
                          <option value="winter">Winter Only</option>
                          <option value="spring">Spring Only</option>
                          <option value="none">None (Neither Winter nor Spring)</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ marginBottom: '10px' }}>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                        Description (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="Internship details or requirements..."
                        value={instituteForm.internship_description}
                        onChange={(e) => setInstituteForm({ ...instituteForm, internship_description: e.target.value })}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600, color: '#374151', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(instituteForm.internship_summer_eligibility)}
                          onChange={(e) => setInstituteForm({ ...instituteForm, internship_summer_eligibility: e.target.checked })}
                          style={{ width: '15px', height: '15px', accentColor: '#1a4731' }}
                        />
                        <span>Summer Eligible</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Institute General Courses Multi-Selector */}
              <div style={{ marginBottom: '22px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  Institute General Courses (Selected: {instituteForm.general_courses.length})
                </label>
                <div style={{
                  maxHeight: '130px',
                  overflowY: 'auto',
                  border: '1px solid #d3dfd8',
                  borderRadius: '8px',
                  padding: '8px',
                  display: 'flex',
                  gap: '6px',
                  flexWrap: 'wrap',
                  background: '#fafcfb'
                }}>
                  {availableCoursesForInstitute.length === 0 ? (
                    <span style={{ fontSize: '12.5px', color: '#6b7280', padding: '6px' }}>
                      {editingItem?.id ? 'No courses cataloged for this institute yet.' : 'Save institute first before selecting general courses.'}
                    </span>
                  ) : (
                    availableCoursesForInstitute.map((c) => {
                      const isSelected = instituteForm.general_courses.includes(c.code);
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => toggleInstituteGeneralCourse(c.code)}
                          title={c.title}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            background: isSelected ? '#6b21a8' : '#f3e8ff',
                            color: isSelected ? '#ffffff' : '#6b21a8',
                            border: 'none',
                          }}
                        >
                          {isSelected ? '✓ ' : '+ '}{c.code}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {modalError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  background: '#fde8e8',
                  color: '#9b1c1c',
                  border: '1px solid #f8b4b4',
                  fontSize: '13px',
                  fontWeight: 600,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>{modalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalError('')}
                    style={{ background: 'transparent', color: 'inherit', padding: '2px', border: 'none', cursor: 'pointer' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  onClick={closeModal}
                  className="btn-secondary-pill"
                  style={{ padding: '10px 20px', fontSize: '14px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary-pill"
                  style={{ padding: '10px 22px', fontSize: '14px' }}
                >
                  {isSaving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Institute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CREATE / EDIT COURSE */}
      {/* ==================================================================== */}
      {modalType === 'course' && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '640px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#1a4731' }}>
                {editingItem ? `Edit Course (${editingItem.code})` : 'Create New Course'}
              </h2>
              <button onClick={closeModal} style={{ background: 'transparent', color: '#6b7280' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCourse} noValidate>
              <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr 100px', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CSEN501"
                    value={courseForm.code}
                    onChange={(e) => {
                      setCourseForm({ ...courseForm, code: e.target.value });
                      if (modalError) setModalError('');
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: `1px solid ${courseCodeError ? '#dc2626' : '#d3dfd8'}`,
                      fontSize: '13.5px',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Course Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Database Systems"
                    value={courseForm.title}
                    onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Credits *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={courseCreditHourMax}
                    required
                    value={courseForm.credit_hours}
                    onChange={(e) => setCourseForm({ ...courseForm, credit_hours: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: `1px solid ${courseCreditHourExceedsLimit ? '#dc2626' : '#d3dfd8'}`,
                      fontSize: '13.5px',
                    }}
                  />
                </div>
              </div>

              {courseCodeError && (
                <div style={{ color: '#dc2626', fontSize: '12.5px', fontWeight: 600, marginTop: '-8px', marginBottom: '14px' }}>
                  {courseCodeError}
                </div>
              )}

              {courseCreditHourExceedsLimit && (
                <div style={{ color: '#dc2626', fontSize: '12.5px', fontWeight: 600, marginTop: '-8px', marginBottom: '14px' }}>
                  Course credit hours ({courseForm.credit_hours}) must be less than or equal to {courseCreditHourMax} ({courseForm.summer_eligibility ? 'summer semester' : 'normal semester'} credit hour limit).
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Subject Type
                  </label>
                  <select
                    value={courseForm.subject_type}
                    onChange={(e) => setCourseForm({ ...courseForm, subject_type: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                  >
                    <option value="">None (No Subject Type)</option>
                    <option value="Mathematics & Statistics">Mathematics & Statistics</option>
                    <option value="Computer Science & IT">Computer Science & IT</option>
                    <option value="Engineering & Technology">Engineering & Technology</option>
                    <option value="Business & Finance">Business & Finance</option>
                    <option value="Natural Sciences">Natural Sciences</option>
                    <option value="Humanities & Literature">Humanities & Literature</option>
                    <option value="Social Sciences">Social Sciences</option>
                    <option value="Law & Legal Studies">Law & Legal Studies</option>
                    <option value="Medicine & Health Sciences">Medicine & Health Sciences</option>
                    <option value="Arts & Design">Arts & Design</option>
                    <option value="Communication & Media">Communication & Media</option>
                    <option value="Architecture & Design">Architecture & Design</option>
                    <option value="Interdisciplinary Studies">Interdisciplinary Studies</option>
                    <option value="Environmental & Agricultural Sciences">Environmental & Agricultural Sciences</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Normal Semester Eligibility
                  </label>
                  <select
                    value={courseForm.normal_semester_eligibility}
                    onChange={(e) => setCourseForm({ ...courseForm, normal_semester_eligibility: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                  >
                    <option value="both">Winter & Spring (Both)</option>
                    <option value="winter">Winter Only</option>
                    <option value="spring">Spring Only</option>
                    <option value="none">None (Neither Winter nor Spring)</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 600, color: '#374151', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={courseForm.summer_eligibility}
                    onChange={(e) => setCourseForm({ ...courseForm, summer_eligibility: e.target.checked })}
                    style={{ width: '16px', height: '16px', accentColor: '#1a4731' }}
                  />
                  <span>Course is eligible to be taken in Summer Semesters</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 600, color: '#374151', cursor: 'pointer', marginTop: '10px' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(courseForm.bachelor)}
                    onChange={(e) => setCourseForm({ ...courseForm, bachelor: e.target.checked })}
                    style={{ width: '16px', height: '16px', accentColor: '#1a4731' }}
                  />
                  <span>Bachelor Course</span>
                </label>
              </div>

              {/* Assign Course to Institute, Degree in that Institute, and Optional Major */}
              <div style={{
                padding: '14px 16px',
                background: '#f4f8f5',
                borderRadius: '10px',
                border: '1px solid #d5e3da',
                marginBottom: '16px',
              }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#1a4731', marginBottom: '10px' }}>
                  Course Curriculum Assignment (Institute, Degree & Optional Major)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                      Institute *
                    </label>
                    <select
                      required
                      value={courseForm.institute_id}
                      onChange={(e) => {
                        const newInstId = e.target.value;
                        const firstDeg = degrees.find((d) => String(d.institute_id) === String(newInstId));
                        setCourseForm((prev) => ({
                          ...prev,
                          institute_id: newInstId,
                          degree_id: newInstId ? (firstDeg ? String(firstDeg.id) : '') : '',
                          major_id: '',
                          prerequisite_courses: prev.prerequisite_courses.filter((pCode) =>
                            courses.some((c) => c.code === pCode && String(c.institute_id) === String(newInstId))
                          ),
                        }));
                        setPrereqFilterInstituteId(newInstId);
                        setPrereqFilterDegreeId('');
                        setPrereqFilterMajorId('');
                      }}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                    >
                      <option value="">-- Select Institute * --</option>
                      {institutes.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                      Degree in Institute
                    </label>
                    <select
                      value={courseForm.degree_id}
                      onChange={(e) => {
                        const newDegId = e.target.value;
                        const degObj = degrees.find((d) => String(d.id) === String(newDegId));
                        setCourseForm({
                          ...courseForm,
                          degree_id: newDegId,
                          institute_id: degObj ? String(degObj.institute_id) : courseForm.institute_id,
                          major_id: '',
                        });
                      }}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13px', background: '#ffffff' }}
                    >
                      <option value="">
                        {courseForm.institute_id ? '-- None (Institute General Course) --' : '-- Unassigned (General Catalog) --'}
                      </option>
                      {courseFormDegreesInInstitute.map((deg) => (
                        <option key={deg.id} value={deg.id}>
                          {deg.name} ({getInstituteName(deg.institute_id)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                      Major in Degree (Optional)
                    </label>
                    <select
                      value={courseForm.major_id}
                      onChange={(e) => setCourseForm({ ...courseForm, major_id: e.target.value })}
                      disabled={!courseForm.degree_id}
                      style={{
                        width: '100%',
                        padding: '9px 10px',
                        borderRadius: '8px',
                        border: '1px solid #d3dfd8',
                        fontSize: '13px',
                        background: !courseForm.degree_id ? '#f3f4f6' : '#ffffff',
                        cursor: !courseForm.degree_id ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <option value="">-- None (Core Degree Course) --</option>
                      {courseFormMajorsInDegree.map((maj) => (
                        <option key={maj.id} value={maj.id}>
                          {maj.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Prerequisites Multi-Selector with Institute, Degree & Optional Major Filters */}
              <div style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                  <label style={{ fontSize: '13px', fontWeight: 700, color: '#374151' }}>
                    Prerequisites (Selected: {courseForm.prerequisite_courses.length})
                  </label>
                  <span style={{ fontSize: '11.5px', color: '#6b7280' }}>
                    Showing {filteredPrerequisiteCourses.length} matching courses in institute
                  </span>
                </div>

                {/* Filter Prerequisites by Degree in Institute, and Optional Major */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
                  gap: '10px',
                  marginBottom: '10px',
                  padding: '10px 12px',
                  background: '#f8faf9',
                  borderRadius: '8px',
                  border: '1px solid #e2ebe5',
                }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#4b5563', marginBottom: '4px' }}>
                      Course Institute
                    </label>
                    <div style={{
                      padding: '7px 10px',
                      borderRadius: '6px',
                      border: '1px solid #d3dfd8',
                      fontSize: '12.5px',
                      background: '#f3f4f6',
                      color: '#1a4731',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {getInstituteName(courseForm.institute_id) || 'Select Institute Above'}
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#4b5563', marginBottom: '4px' }}>
                      Filter by Degree
                    </label>
                    <select
                      value={prereqFilterDegreeId}
                      onChange={(e) => {
                        const degId = e.target.value;
                        setPrereqFilterDegreeId(degId);
                        setPrereqFilterMajorId('');
                        if (degId && !prereqFilterInstituteId) {
                          const dObj = degrees.find((d) => String(d.id) === String(degId));
                          if (dObj) setPrereqFilterInstituteId(String(dObj.institute_id));
                        }
                      }}
                      style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #d3dfd8', fontSize: '12.5px', background: '#ffffff' }}
                    >
                      <option value="">
                        {prereqFilterInstituteId ? 'All Courses in Institute (General + Degrees)' : 'All Degrees'}
                      </option>
                      {prereqFilterInstituteId && (
                        <option value="__general__">Institute General Courses Only</option>
                      )}
                      {prereqFilterDegreesInInstitute.map((deg) => (
                        <option key={deg.id} value={deg.id}>
                          {deg.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#4b5563', marginBottom: '4px' }}>
                      Filter by Major (Optional)
                    </label>
                    <select
                      value={prereqFilterMajorId}
                      onChange={(e) => setPrereqFilterMajorId(e.target.value)}
                      disabled={!prereqFilterDegreeId}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: '6px',
                        border: '1px solid #d3dfd8',
                        fontSize: '12.5px',
                        background: !prereqFilterDegreeId ? '#f3f4f6' : '#ffffff',
                        cursor: !prereqFilterDegreeId ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <option value="">All Courses in Degree</option>
                      <option value="__core__">Core Degree Courses Only</option>
                      {prereqFilterMajorsInDegree.map((maj) => (
                        <option key={maj.id} value={maj.id}>
                          Major: {maj.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Selected Prerequisites Summary Chips */}
                {courseForm.prerequisite_courses.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#1a4731' }}>Active:</span>
                    {courseForm.prerequisite_courses.map((pCode) => (
                      <button
                        key={pCode}
                        type="button"
                        onClick={() => toggleCoursePrerequisite(pCode)}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          fontSize: '11px',
                          fontWeight: 700,
                          background: '#1a4731',
                          color: '#ffffff',
                          border: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                        title="Click to remove prerequisite"
                      >
                        <span>{pCode}</span>
                        <span>&times;</span>
                      </button>
                    ))}
                  </div>
                )}

                <div style={{
                  maxHeight: '130px',
                  overflowY: 'auto',
                  border: '1px solid #d3dfd8',
                  borderRadius: '8px',
                  padding: '8px',
                  display: 'flex',
                  gap: '6px',
                  flexWrap: 'wrap',
                  background: '#fafcfb'
                }}>
                  {filteredPrerequisiteCourses.length === 0 ? (
                    <div style={{ width: '100%', padding: '12px', textAlign: 'center', fontSize: '12.5px', color: '#6b7280' }}>
                      No courses found in the selected institute / degree filter.
                    </div>
                  ) : (
                    filteredPrerequisiteCourses.map((c) => {
                      const isSelected = courseForm.prerequisite_courses.includes(c.code);
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => toggleCoursePrerequisite(c.code)}
                          title={c.title}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            background: isSelected ? '#1a4731' : '#eaf4ee',
                            color: isSelected ? '#ffffff' : '#1a4731',
                            border: 'none',
                          }}
                        >
                          {isSelected ? '✓ ' : '+ '}{c.code}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {modalError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  background: '#fde8e8',
                  color: '#9b1c1c',
                  border: '1px solid #f8b4b4',
                  fontSize: '13px',
                  fontWeight: 600,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>{modalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalError('')}
                    style={{ background: 'transparent', color: 'inherit', padding: '2px', border: 'none', cursor: 'pointer' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  onClick={closeModal}
                  className="btn-secondary-pill"
                  style={{ padding: '10px 20px', fontSize: '14px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary-pill"
                  style={{ padding: '10px 22px', fontSize: '14px' }}
                >
                  {isSaving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CREATE / EDIT DEGREE */}
      {/* ==================================================================== */}
      {modalType === 'degree' && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '580px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#1a4731' }}>
                {editingItem ? 'Edit Degree' : 'Create New Degree'}
              </h2>
              <button onClick={closeModal} style={{ background: 'transparent', color: '#6b7280' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveDegree}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  Degree Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bachelor of Science in Computer Science"
                  value={degreeForm.name}
                  onChange={(e) => setDegreeForm({ ...degreeForm, name: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Institute *
                  </label>
                  <select
                    required
                    value={degreeForm.institute_id}
                    onChange={(e) => {
                      const newInstId = e.target.value;
                      const nextIntern = getInstituteInternshipCourse(newInstId);
                      setDegreeForm((prev) => ({
                        ...prev,
                        institute_id: newInstId,
                        courses: prev.courses.filter((code) =>
                          nonInternshipCourses.some((c) => c.code === code && String(c.institute_id) === String(newInstId))
                        ),
                        has_internship: nextIntern ? prev.has_internship : false,
                      }));
                    }}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                  >
                    {institutes.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                    Duration (Years)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    required
                    value={degreeForm.year_count}
                    onChange={(e) => setDegreeForm({ ...degreeForm, year_count: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                  />
                </div>
              </div>

              {/* Degree Internship Option */}
              <div style={{
                marginBottom: '16px',
                padding: '12px 14px',
                borderRadius: '10px',
                background: selectedDegreeInstituteInternship ? '#f4f8f5' : '#f9fafb',
                border: `1px solid ${selectedDegreeInstituteInternship ? '#d5e3da' : '#e5e7eb'}`,
              }}>
                {selectedDegreeInstituteInternship ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: '#1a4731', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(degreeForm.has_internship)}
                      onChange={(e) => setDegreeForm({ ...degreeForm, has_internship: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#1a4731' }}
                    />
                    <span>
                      Include Institute Internship ({selectedDegreeInstituteInternship.code} &mdash; {selectedDegreeInstituteInternship.credit_hours} Cr)
                    </span>
                  </label>
                ) : (
                  <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: 500 }}>
                    The selected institute does not have an Internship course configured.
                  </div>
                )}
              </div>

              {/* Core Courses Selection */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  Degree Core Courses (Selected: {degreeForm.courses.length})
                </label>
                <div style={{
                  maxHeight: '140px',
                  overflowY: 'auto',
                  border: '1px solid #d3dfd8',
                  borderRadius: '8px',
                  padding: '8px',
                  display: 'flex',
                  gap: '6px',
                  flexWrap: 'wrap',
                  background: '#fafcfb'
                }}>
                  {availableCoursesForDegree.length === 0 ? (
                    <span style={{ fontSize: '12.5px', color: '#6b7280', padding: '6px' }}>
                      {degreeForm.institute_id ? 'No courses cataloged for this institute yet.' : 'Select an institute first.'}
                    </span>
                  ) : (
                    availableCoursesForDegree.map((c) => {
                      const isSelected = degreeForm.courses.includes(c.code);
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => toggleDegreeCourse(c.code)}
                          title={c.title}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            background: isSelected ? '#1a4731' : '#eaf4ee',
                            color: isSelected ? '#ffffff' : '#1a4731',
                            border: 'none',
                          }}
                        >
                          {isSelected ? '✓ ' : '+ '}{c.code}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {modalError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  background: '#fde8e8',
                  color: '#9b1c1c',
                  border: '1px solid #f8b4b4',
                  fontSize: '13px',
                  fontWeight: 600,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>{modalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalError('')}
                    style={{ background: 'transparent', color: 'inherit', padding: '2px', border: 'none', cursor: 'pointer' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  onClick={closeModal}
                  className="btn-secondary-pill"
                  style={{ padding: '10px 20px', fontSize: '14px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary-pill"
                  style={{ padding: '10px 22px', fontSize: '14px' }}
                >
                  {isSaving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Degree'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CREATE / EDIT MAJOR */}
      {/* ==================================================================== */}
      {modalType === 'major' && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '580px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#1a4731' }}>
                {editingItem ? 'Edit Major' : 'Create New Major'}
              </h2>
              <button onClick={closeModal} style={{ background: 'transparent', color: '#6b7280' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveMajor}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  Major Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Software Engineering"
                  value={majorForm.name}
                  onChange={(e) => setMajorForm({ ...majorForm, name: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  Parent Degree *
                </label>
                <select
                  required
                  value={majorForm.degree_id}
                  onChange={(e) => {
                    const newDegId = e.target.value;
                    const parentDeg = degrees.find((d) => String(d.id) === String(newDegId));
                    setMajorForm((prev) => ({
                      ...prev,
                      degree_id: newDegId,
                      courses: prev.courses.filter((code) =>
                        courses.some((c) => c.code === code && c.institute_id === parentDeg?.institute_id)
                      ),
                    }));
                  }}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d3dfd8', fontSize: '13.5px' }}
                >
                  {degrees.map((deg) => (
                    <option key={deg.id} value={deg.id}>
                      {deg.name} ({getInstituteName(deg.institute_id)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Major Courses Selection */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  Major Specific Courses (Selected: {majorForm.courses.length})
                </label>
                <div style={{
                  maxHeight: '140px',
                  overflowY: 'auto',
                  border: '1px solid #d3dfd8',
                  borderRadius: '8px',
                  padding: '8px',
                  display: 'flex',
                  gap: '6px',
                  flexWrap: 'wrap',
                  background: '#fafcfb'
                }}>
                  {availableCoursesForMajor.length === 0 ? (
                    <span style={{ fontSize: '12.5px', color: '#6b7280', padding: '6px' }}>
                      {majorForm.degree_id ? "No courses cataloged for this degree's institute yet." : 'Select a parent degree first.'}
                    </span>
                  ) : (
                    availableCoursesForMajor.map((c) => {
                      const isSelected = majorForm.courses.includes(c.code);
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => toggleMajorCourse(c.code)}
                          title={c.title}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            background: isSelected ? '#1a4731' : '#fef3c7',
                            color: isSelected ? '#ffffff' : '#92400e',
                            border: 'none',
                          }}
                        >
                          {isSelected ? '✓ ' : '+ '}{c.code}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {modalError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  background: '#fde8e8',
                  color: '#9b1c1c',
                  border: '1px solid #f8b4b4',
                  fontSize: '13px',
                  fontWeight: 600,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>{modalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalError('')}
                    style={{ background: 'transparent', color: 'inherit', padding: '2px', border: 'none', cursor: 'pointer' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  onClick={closeModal}
                  className="btn-secondary-pill"
                  style={{ padding: '10px 20px', fontSize: '14px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary-pill"
                  style={{ padding: '10px 22px', fontSize: '14px' }}
                >
                  {isSaving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Major'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: DELETE CONFIRMATION (With Student Transcript Warning) */}
      {/* ==================================================================== */}
      {modalType === 'deleteConfirm' && deleteTarget && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '20px',
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
          }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: '#fee2e2',
              color: '#b91c1c',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '16px',
            }}>
              <AlertTriangle size={26} />
            </div>

            <h3 style={{ fontSize: '19px', fontWeight: 800, color: '#111827', marginBottom: '8px' }}>
              Confirm Deletion: {deleteTarget.type.toUpperCase()}
            </h3>

            {deleteTarget.type === 'student' ? (
              <div style={{ fontSize: '14px', color: '#4b5563', lineHeight: 1.5, marginBottom: '22px' }}>
                <p style={{ marginBottom: '10px' }}>
                  Are you sure you want to delete student <strong>{deleteTarget.item.name}</strong> ({deleteTarget.item.email})?
                </p>
                <div style={{
                  padding: '12px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '8px',
                  color: '#991b1b',
                  fontSize: '13px',
                }}>
                  ⚠️ <strong>Warning:</strong> Deleting this student will <strong>automatically delete their transcript and all semester grades</strong> from the database. This action cannot be reversed.
                </div>
              </div>
            ) : (
              <p style={{ fontSize: '14px', color: '#4b5563', marginBottom: '22px' }}>
                Are you sure you want to delete this {deleteTarget.type}: <strong>{deleteTarget.item.name || deleteTarget.item.code}</strong>?
              </p>
            )}

            {modalError && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '8px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                background: '#fde8e8',
                color: '#9b1c1c',
                border: '1px solid #f8b4b4',
                fontSize: '13px',
                fontWeight: 600,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>{modalError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalError('')}
                  style={{ background: 'transparent', color: 'inherit', padding: '2px', border: 'none', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={closeModal}
                disabled={isSaving}
                className="btn-secondary-pill"
                style={{ padding: '9px 18px', fontSize: '13.5px' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={isSaving}
                style={{
                  padding: '9px 20px',
                  background: '#dc2626',
                  color: '#ffffff',
                  borderRadius: '9999px',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  border: 'none',
                }}
              >
                {isSaving ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
