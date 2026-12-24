import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  GraduationCap,
  LogOut,
  User as UserIcon,
  Shield,
  LayoutDashboard,
  Sparkles,
  FileText,
  Sliders,
  Lock
} from 'lucide-react';

export default function Navbar() {
  const { user, isAuthenticated, logout, profileComplete, hasTranscript, onboardingComplete } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const isActive = (path) => location.pathname === path;

  return (
    <header className="navbar">
      <Link to="/" className="brand-logo">
        <GraduationCap size={30} color="#1a4731" strokeWidth={2.4} />
        <span>GradPath</span>
      </Link>

      <nav className="nav-links">
        {isAuthenticated ? (
          <>
            {/* Admin Navigation */}
            {user?.role === 'admin' && (
              <>
                <Link
                  to="/admin"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/admin') ? 700 : 500,
                    color: isActive('/admin') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Shield size={16} />
                  <span>Admin Portal</span>
                </Link>
                <Link
                  to="/dashboard"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/dashboard') ? 700 : 500,
                    color: isActive('/dashboard') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <LayoutDashboard size={16} />
                  <span>Dashboard</span>
                </Link>
                <Link
                  to="/recommendations"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/recommendations') ? 700 : 500,
                    color: isActive('/recommendations') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Sparkles size={16} />
                  <span>Recommendations</span>
                </Link>
                <Link
                  to="/simulation"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/simulation') ? 700 : 500,
                    color: isActive('/simulation') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Sliders size={16} />
                  <span>Simulation</span>
                </Link>
              </>
            )}

            {/* Advisor Navigation */}
            {user?.role === 'advisor' && (
              <>
                <Link
                  to="/dashboard"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/dashboard') ? 700 : 500,
                    color: isActive('/dashboard') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <LayoutDashboard size={16} />
                  <span>Dashboard</span>
                </Link>
                <Link
                  to="/recommendations"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/recommendations') ? 700 : 500,
                    color: isActive('/recommendations') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Sparkles size={16} />
                  <span>Recommendations</span>
                </Link>
                <Link
                  to="/simulation"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/simulation') ? 700 : 500,
                    color: isActive('/simulation') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Sliders size={16} />
                  <span>Simulation</span>
                </Link>
              </>
            )}

            {/* Student Navigation */}
            {user?.role === 'student' && (
              <>
                {onboardingComplete ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="nav-link"
                      style={{
                        fontWeight: isActive('/dashboard') ? 700 : 500,
                        color: isActive('/dashboard') ? '#1a4731' : '#4b5563',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <LayoutDashboard size={16} />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      to="/recommendations"
                      className="nav-link"
                      style={{
                        fontWeight: isActive('/recommendations') ? 700 : 500,
                        color: isActive('/recommendations') ? '#1a4731' : '#4b5563',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <Sparkles size={16} />
                      <span>Recommendations</span>
                    </Link>
                    <Link
                      to="/simulation"
                      className="nav-link"
                      style={{
                        fontWeight: isActive('/simulation') ? 700 : 500,
                        color: isActive('/simulation') ? '#1a4731' : '#4b5563',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <Sliders size={16} />
                      <span>Simulation</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <span
                      className="nav-link"
                      title="Complete your profile and transcript setup first"
                      style={{
                        fontWeight: 500,
                        color: '#9ca3af',
                        cursor: 'not-allowed',
                        opacity: 0.75,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <Lock size={14} />
                      <span>Dashboard</span>
                    </span>
                    <span
                      className="nav-link"
                      title="Complete your profile and transcript setup first"
                      style={{
                        fontWeight: 500,
                        color: '#9ca3af',
                        cursor: 'not-allowed',
                        opacity: 0.75,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <Lock size={14} />
                      <span>Recommendations</span>
                    </span>
                    <span
                      className="nav-link"
                      title="Complete your profile and transcript setup first"
                      style={{
                        fontWeight: 500,
                        color: '#9ca3af',
                        cursor: 'not-allowed',
                        opacity: 0.75,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <Lock size={14} />
                      <span>Simulation</span>
                    </span>
                  </>
                )}

                {!profileComplete ? (
                  <span
                    className="nav-link"
                    title="Complete your profile first"
                    style={{
                      fontWeight: 500,
                      color: '#9ca3af',
                      cursor: 'not-allowed',
                      opacity: 0.75,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Lock size={14} />
                    <span>Transcript</span>
                  </span>
                ) : (
                  <Link
                    to="/transcript"
                    className="nav-link"
                    style={{
                      fontWeight: isActive('/transcript') ? 700 : 500,
                      color: isActive('/transcript') ? '#1a4731' : '#4b5563',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <FileText size={16} />
                    <span>Transcript</span>
                    {!hasTranscript && (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          padding: '1px 6px',
                          borderRadius: '9999px',
                          background: '#fef3c7',
                          color: '#92400e',
                          border: '1px solid #fcd34d',
                        }}
                      >
                        Step 2
                      </span>
                    )}
                  </Link>
                )}

                <Link
                  to="/profile"
                  className="nav-link"
                  style={{
                    fontWeight: isActive('/profile') ? 700 : 500,
                    color: isActive('/profile') ? '#1a4731' : '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <span>Profile</span>
                  {!profileComplete && (
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        padding: '1px 6px',
                        borderRadius: '9999px',
                        background: '#fef3c7',
                        color: '#92400e',
                        border: '1px solid #fcd34d',
                      }}
                    >
                      Step 1
                    </span>
                  )}
                </Link>
              </>
            )}

            {/* User Profile Pill */}
            <Link
              to={user?.role === 'admin' ? '/admin' : user?.role === 'student' ? '/profile' : '/dashboard'}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                background: user?.role === 'admin' ? '#fef3c7' : '#eaf4ee',
                borderRadius: '9999px',
                fontSize: '13px',
                fontWeight: 600,
                color: user?.role === 'admin' ? '#92400e' : '#1a4731',
                border: `1px solid ${user?.role === 'admin' ? '#fde68a' : '#d1e6d9'}`
              }}
            >
              <UserIcon size={15} />
              <span>{user?.email?.split('@')[0]}</span>
              <span style={{
                fontSize: '11px',
                textTransform: 'uppercase',
                padding: '1px 6px',
                borderRadius: '4px',
                background: user?.role === 'admin' ? '#b45309' : '#1a4731',
                color: '#ffffff',
                fontWeight: 700
              }}>
                {user?.role}
              </span>
            </Link>

            <button
              onClick={handleLogout}
              className="btn-secondary-pill"
              style={{ padding: '8px 16px', fontSize: '13px' }}
            >
              <LogOut size={14} />
              <span>Logout</span>
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="nav-link">
              Login
            </Link>
            <Link to="/register" className="btn-primary-pill">
              Sign Up
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
