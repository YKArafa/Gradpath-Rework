import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import HomePage from './pages/HomePage';
import SignInPage from './pages/SignInPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import RecommendationsPage from './pages/RecommendationsPage';
import SimulationPage from './pages/SimulationPage';
import CourseDetailsPage from './pages/CourseDetailsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import ProfilePage from './pages/ProfilePage';
import TranscriptPage from './pages/TranscriptPage';
import { useAuth } from './context/AuthContext';

function ProtectedRoute({ children, allowIncompleteProfile = false, allowMissingTranscript = false }) {
  const { isAuthenticated, loading, user, profileComplete, hasTranscript } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: '#1a4731', fontWeight: 600 }}>Loading GradPath...</p>
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  if (user?.role === 'student') {
    if (!profileComplete && !allowIncompleteProfile) {
      return <Navigate to="/profile" replace />;
    }
    if (profileComplete && !hasTranscript && !allowMissingTranscript) {
      return <Navigate to="/transcript" replace />;
    }
  }
  return children;
}

function AdminRoute({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: '#1a4731', fontWeight: 600 }}>Loading GradPath...</p>
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  if (user?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<SignInPage />} />
      <Route path="/register" element={<RegisterPage />} />
      
      {/* Admin Dedicated Management Portal */}
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminDashboardPage />
          </AdminRoute>
        }
      />

      {/* Student & Advisor Academic Progress & Risk Dashboard */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/advisor"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      {/* Dedicated Course Recommendations Page (Accessed via Navbar) */}
      <Route
        path="/recommendations"
        element={
          <ProtectedRoute>
            <RecommendationsPage />
          </ProtectedRoute>
        }
      />

      {/* Graduation Pathway Drag-and-Drop Simulation Page */}
      <Route
        path="/simulation"
        element={
          <ProtectedRoute>
            <SimulationPage />
          </ProtectedRoute>
        }
      />

      {/* Dedicated Course Details Page */}
      <Route
        path="/courses/:code"
        element={
          <ProtectedRoute>
            <CourseDetailsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/transcript"
        element={
          <ProtectedRoute allowMissingTranscript>
            <TranscriptPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/profile"
        element={
          <ProtectedRoute allowIncompleteProfile allowMissingTranscript>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
