import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Eye, EyeOff, GraduationCap, AlertCircle } from 'lucide-react';

export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    try {
      setSubmitting(true);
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
    } catch (err) {
      setError(err.message || 'Incorrect email or password.');
    } finally {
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

      <main className="content-wrap">
        <div className="auth-split-layout">
          {/* Left: Sign In Form */}
          <div className="auth-form-card">
            <div className="auth-header">
              <h1 className="auth-title">Sign In</h1>
              <p className="auth-subtitle">
                Don't have an account?
                <Link to="/register" className="auth-link">
                  Create now
                </Link>
              </p>
            </div>

            {error && (
              <div className="alert-error">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label" htmlFor="email">
                  E-mail
                </label>
                <div className="input-wrapper">
                  <input
                    id="email"
                    type="email"
                    className="form-input"
                    placeholder="example@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="password">
                  Password
                </label>
                <div className="input-wrapper">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="form-input"
                    placeholder="@#*%"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="input-icon-btn"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="form-checkbox-row">
                <input
                  id="remember-me"
                  type="checkbox"
                  className="custom-checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <label htmlFor="remember-me" style={{ cursor: 'pointer' }}>
                  Remember me
                </label>
              </div>

              <button
                type="submit"
                className="btn-primary-pill"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  padding: '13px',
                  fontSize: '15px',
                  borderRadius: '10px'
                }}
                disabled={submitting}
              >
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </div>

          {/* Right: Illustration */}
          <div className="hero-image-wrapper">
            <img
              src="/advisoradvising.png"
              alt="Academic counseling illustration"
              className="hero-image"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = '/advising2.png';
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

