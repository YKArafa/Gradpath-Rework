import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { Eye, EyeOff, GraduationCap, AlertCircle, CheckCircle2 } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();
// Generate available enrollment years from current year down to 1980
const ENROLLMENT_YEARS = Array.from(
  { length: CURRENT_YEAR - 1980 + 1 },
  (_, i) => CURRENT_YEAR - i
);

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [institutes, setInstitutes] = useState([]);
  const [selectedInstituteId, setSelectedInstituteId] = useState('');
  const [degrees, setDegrees] = useState([]);
  const [selectedDegreeId, setSelectedDegreeId] = useState(''); // Never defaulted to anything
  const [enrollmentSeason, setEnrollmentSeason] = useState('Winter');
  const [enrollmentYear, setEnrollmentYear] = useState(String(CURRENT_YEAR));
  const [customYear, setCustomYear] = useState('');
  const [role, setRole] = useState('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { register, login } = useAuth();
  const navigate = useNavigate();

  const chosenYear = enrollmentYear === 'custom' ? customYear.trim() : enrollmentYear;
  const semesterOfEnrollment = chosenYear ? `${enrollmentSeason} ${chosenYear}` : '';

  // Load available institutes for the dropdown
  useEffect(() => {
    async function loadInstitutes() {
      try {
        const list = await api.institutes.list();
        setInstitutes(list);
        if (list.length > 0) {
          const guc = list.find((i) => i.name.toLowerCase().includes('german university')) || list[0];
          setSelectedInstituteId(String(guc.id));
        }
      } catch (err) {
        console.warn('Could not load institutes:', err);
      }
    }
    loadInstitutes();
  }, []);

  // Load degrees for the selected institute (never default to any degree)
  useEffect(() => {
    async function loadDegrees() {
      if (!selectedInstituteId) {
        setDegrees([]);
        setSelectedDegreeId('');
        return;
      }
      try {
        const degList = await api.degrees.list(Number(selectedInstituteId));
        setDegrees(degList);
        setSelectedDegreeId(''); // Never default to any degree!
      } catch (err) {
        console.warn('Could not load degrees:', err);
        setDegrees([]);
      }
    }
    loadDegrees();
  }, [selectedInstituteId]);

  const isFormValid =
    email.trim() &&
    password.length >= 6 &&
    name.trim() &&
    !!selectedInstituteId &&
    (role !== 'student' || (!!chosenYear && Number(chosenYear) <= CURRENT_YEAR));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!name.trim()) {
      setError('Please provide your profile name.');
      return;
    }

    if (!selectedInstituteId) {
      setError('Please select your institution.');
      return;
    }

    if (role === 'student') {
      if (!chosenYear) {
        setError('Please select or specify your enrollment year.');
        return;
      }
      const numYear = Number(chosenYear);
      if (isNaN(numYear) || numYear < 1950 || numYear > CURRENT_YEAR) {
        setError(`Please enter a valid enrollment year up to ${CURRENT_YEAR}.`);
        return;
      }
    }

    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must contain at least 6 characters.');
      return;
    }

    try {
      setSubmitting(true);
      await register({
        name: name.trim(),
        institution_id: Number(selectedInstituteId),
        degree_id: selectedDegreeId ? Number(selectedDegreeId) : undefined,
        semester_of_enrollment: role === 'student' ? semesterOfEnrollment : undefined,
        role,
        email: email.trim(),
        password,
      });

      setSuccess('Account created successfully! Logging you in...');

      // Auto login user after registration
      setTimeout(async () => {
        try {
          const res = await login(email.trim(), password);
          if (res?.user?.role === 'admin') {
            navigate('/admin');
          } else if (res?.user?.role === 'student' && !res?.user?.profile_complete) {
            navigate('/profile');
          } else if (res?.user?.role === 'student' && !res?.user?.has_transcript) {
            navigate('/transcript');
          } else {
            navigate('/dashboard');
          }
        } catch {
          navigate('/login');
        }
      }, 1200);
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details.');
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container">
      {/* Top Header Logo */}
      <header style={{ padding: '24px 36px' }}>
        <Link to="/" className="brand-logo">
          <GraduationCap size={30} color="#1a4731" strokeWidth={2.4} />
          <span>GradPath</span>
        </Link>
      </header>

      <main className="content-wrap register-container">
        <div className="register-card">
          <div className="auth-header">
            <h1 className="auth-title text-primary-color">Create an account</h1>
            <p className="auth-subtitle">
              Already have an Account?
              <Link to="/login" className="auth-link">
                Sign In
              </Link>
            </p>
          </div>

          {error && (
            <div className="alert-error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="alert-success">
              <CheckCircle2 size={18} />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {/* 1. Profile Name */}
            <div className="form-group">
              <label className="form-label" htmlFor="name">
                What should we call you?
              </label>
              <div className="input-wrapper">
                <input
                  id="name"
                  type="text"
                  className="form-input"
                  placeholder="Enter your profile name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* 2. Institution Dropdown */}
            <div className="form-group">
              <label className="form-label" htmlFor="institution">
                Institution
              </label>
              <div className="input-wrapper">
                <select
                  id="institution"
                  className="form-select"
                  value={selectedInstituteId}
                  onChange={(e) => setSelectedInstituteId(e.target.value)}
                  required
                >
                  <option value="" disabled>-- Select your institution --</option>
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 3. Role Dropdown (Requested Feature) */}
            <div className="form-group">
              <label className="form-label" htmlFor="role">
                Select your role
              </label>
              <div className="input-wrapper">
                <select
                  id="role"
                  className="form-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  required
                >
                  <option value="student">Student</option>
                  <option value="advisor">Academic Advisor</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            </div>

            {/* 4. Degree Dropdown for Students (Never defaulted) */}
            {role === 'student' && degrees.length > 0 && (
              <div className="form-group">
                <label className="form-label" htmlFor="degree">
                  Select your Degree
                </label>
                <div className="input-wrapper">
                  <select
                    id="degree"
                    className="form-select"
                    value={selectedDegreeId}
                    onChange={(e) => setSelectedDegreeId(e.target.value)}
                  >
                    <option value="">-- Choose Degree Later (Undeclared) --</option>
                    {degrees.map((deg) => (
                      <option key={deg.id} value={deg.id}>
                        {deg.name} ({deg.year_count || 4} Years)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 5. Semester of Enrollment for Students (Term & Open Year up to current year) */}
            {role === 'student' && (
              <div className="form-group">
                <label className="form-label" htmlFor="enrollment-season">
                  Semester of Enrollment
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="input-wrapper">
                    <select
                      id="enrollment-season"
                      className="form-select"
                      value={enrollmentSeason}
                      onChange={(e) => setEnrollmentSeason(e.target.value)}
                      required
                    >
                      <option value="Winter">Winter</option>
                      <option value="Spring">Spring</option>
                    </select>
                  </div>
                  <div className="input-wrapper">
                    <select
                      id="enrollment-year"
                      className="form-select"
                      value={enrollmentYear}
                      onChange={(e) => setEnrollmentYear(e.target.value)}
                      required
                    >
                      {ENROLLMENT_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                      <option value="custom">Other year...</option>
                    </select>
                  </div>
                </div>

                {enrollmentYear === 'custom' && (
                  <div className="input-wrapper" style={{ marginTop: '10px' }}>
                    <input
                      type="number"
                      className="form-input"
                      placeholder={`Enter custom year (up to ${CURRENT_YEAR})`}
                      value={customYear}
                      max={CURRENT_YEAR}
                      min={1950}
                      onChange={(e) => setCustomYear(e.target.value)}
                      required
                    />
                  </div>
                )}
                <span className="form-hint" style={{ marginTop: '5px' }}>
                  Enrolling in: <strong>{semesterOfEnrollment || 'None'}</strong>
                </span>
              </div>
            )}

            {/* 4. Email */}
            <div className="form-group">
              <label className="form-label" htmlFor="email">
                What's your email?
              </label>
              <div className="input-wrapper">
                <input
                  id="email"
                  type="email"
                  className="form-input"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            {/* 5. Password */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '7px' }}>
                <label className="form-label" htmlFor="password" style={{ marginBottom: 0 }}>
                  Create a password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    background: 'none',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#6b7280',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  {showPassword ? (
                    <>
                      <EyeOff size={14} />
                      <span>Hide</span>
                    </>
                  ) : (
                    <>
                      <Eye size={14} />
                      <span>Show</span>
                    </>
                  )}
                </button>
              </div>
              <div className="input-wrapper">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                />
              </div>
              <span className="form-hint">
                Use 8 or more characters with a mix of letters, numbers & symbols
              </span>
            </div>

            {/* Terms and conditions */}
            <p className="form-terms">
              By creating an account, you agree to the{' '}
              <a href="#terms" onClick={(e) => e.preventDefault()}>Terms of use</a> and{' '}
              <a href="#privacy" onClick={(e) => e.preventDefault()}>Privacy Policy</a>.
            </p>

            {/* Submit Button */}
            <button
              type="submit"
              className="btn-mint-pill"
              style={{
                width: '100%',
                padding: '14px',
                fontSize: '16px',
                backgroundColor: isFormValid ? '#1a4731' : '#b2cbbe',
                cursor: isFormValid ? 'pointer' : 'default',
              }}
              disabled={submitting}
            >
              {submitting ? 'Creating account...' : 'Create an account'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

