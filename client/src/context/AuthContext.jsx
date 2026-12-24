import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('gradpath_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('gradpath_token'));
  const [loading, setLoading] = useState(true);

  // Validate session on mount
  useEffect(() => {
    async function verifyUser() {
      if (token) {
        try {
          const profile = await api.auth.getMe();
          setUser(profile);
          localStorage.setItem('gradpath_user', JSON.stringify(profile));
        } catch (err) {
          console.warn('Session expired or invalid:', err);
          logout();
        }
      }
      setLoading(false);
    }
    verifyUser();
  }, [token]);

  const refreshUser = useCallback(async () => {
    const profile = await api.auth.getMe();
    setUser(profile);
    localStorage.setItem('gradpath_user', JSON.stringify(profile));
    return profile;
  }, []);

  const login = async (email, password) => {
    const data = await api.auth.login(email, password);
    setToken(data.access_token);
    setUser(data.user);
    localStorage.setItem('gradpath_user', JSON.stringify(data.user));
    return data;
  };

  const register = async (userData) => {
    return api.auth.register(userData);
  };

  const logout = () => {
    api.auth.logout();
    setToken(null);
    setUser(null);
  };

  const isStudent = user?.role === 'student';
  const profileComplete = !isStudent || user?.profile_complete === true;
  const hasTranscript = !isStudent || user?.has_transcript === true;
  const onboardingComplete = !isStudent || (profileComplete && hasTranscript);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        role: user?.role,
        loading,
        profileComplete,
        hasTranscript,
        onboardingComplete,
        refreshUser,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

