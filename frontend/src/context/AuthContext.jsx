import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  loginUser,
  loginWithOtp as loginWithOtpApi,
  loginWithGoogle as loginWithGoogleApi,
  registerUser,
  fetchCurrentUser,
  logoutUser,
  clearStoredAuthSession,
  isJwtExpiredOrMalformed,
} from '../api/authClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => {
    const stored = localStorage.getItem('sanjeevani_token');
    if (!stored) return null;
    const hasRefresh = Boolean(localStorage.getItem('sanjeevani_refresh_token'));
    if (isJwtExpiredOrMalformed(stored) && !hasRefresh) {
      clearStoredAuthSession();
      return null;
    }
    return stored;
  });
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('sanjeevani_token')));

  // On mount: if token exists, fetch user profile (refreshing expired access tokens before calling /auth/me)
  useEffect(() => {
    let cancelled = false;
    if (user) {
      setLoading(false);
      return;
    }

    if (token) {
      fetchCurrentUser()
        .then((profile) => {
          if (cancelled) return;
          if (profile) {
            setUser(profile);
            setToken(localStorage.getItem('sanjeevani_token'));
            if (profile?.role) {
              localStorage.setItem('sanjeevani_user_role', profile.role);
            }
            localStorage.setItem('sanjeevani_user_profile', JSON.stringify(profile));
          } else {
            clearStoredAuthSession();
            setToken(null);
            setUser(null);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          // Clear session on 401/403 (revoked, expired refresh, rotated secret)
          if (err?.response?.status === 401 || err?.response?.status === 403) {
            clearStoredAuthSession();
            setToken(null);
            setUser(null);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, [token, user]);

  const applyAuthenticatedSession = useCallback((data, clearGuestHistory = false) => {
    localStorage.setItem('sanjeevani_token', data.access_token);
    if (data.refresh_token) {
      localStorage.setItem('sanjeevani_refresh_token', data.refresh_token);
    }
    if (data.user?.role) {
      localStorage.setItem('sanjeevani_user_role', data.user.role);
    }
    if (data.user) {
      localStorage.setItem('sanjeevani_user_profile', JSON.stringify(data.user));
    }
    sessionStorage.removeItem('sanjeevani_conv_id');
    if (clearGuestHistory) {
      localStorage.removeItem('sanjeevani_session_history_guest');
      localStorage.removeItem('sanjeevani_session_history_v1');
    }
    setUser(data.user);
    setToken(data.access_token);
    return data.user;
  }, []);

  const login = useCallback(async (identifier, password, captcha = null) => {
    const data = await loginUser(identifier, password, captcha);
    return applyAuthenticatedSession(data, false);
  }, [applyAuthenticatedSession]);

  const loginWithOtp = useCallback(async (identifier, otp, captcha = null) => {
    const data = await loginWithOtpApi(identifier, otp, captcha);
    return applyAuthenticatedSession(data, false);
  }, [applyAuthenticatedSession]);

  const loginWithGoogle = useCallback(async (credential, village = '') => {
    const data = await loginWithGoogleApi(credential, village);
    return applyAuthenticatedSession(data, false);
  }, [applyAuthenticatedSession]);

  const register = useCallback(async (registrationData, maybePhone, maybePassword, maybeVillage) => {
    // Support either single object { name, phone, password, username, email, village } or legacy args
    let payload = registrationData;
    if (typeof registrationData === 'string') {
      payload = {
        name: registrationData,
        phone: maybePhone,
        password: maybePassword,
        village: maybeVillage || '',
      };
    }
    const data = await registerUser(payload);
    localStorage.setItem('sanjeevani_token', data.access_token);
    if (data.refresh_token) {
      localStorage.setItem('sanjeevani_refresh_token', data.refresh_token);
    }
    if (data.user?.role) {
      localStorage.setItem('sanjeevani_user_role', data.user.role);
    }
    if (data.user) {
      localStorage.setItem('sanjeevani_user_profile', JSON.stringify(data.user));
    }
    // Clean old conversation ID and guest history for the fresh account
    sessionStorage.removeItem('sanjeevani_conv_id');
    localStorage.removeItem('sanjeevani_session_history_guest');
    localStorage.removeItem('sanjeevani_session_history_v1');
    setUser(data.user);
    setToken(data.access_token);
    return data.user;
  }, []);

  const updateUser = useCallback((updatedProfile) => {
    setUser((prev) => {
      const merged = { ...prev, ...updatedProfile };
      try {
        localStorage.setItem('sanjeevani_user_profile', JSON.stringify(merged));
      } catch {}
      return merged;
    });
  }, []);

  const logout = useCallback(() => {
    // Send audit log to backend asynchronously
    logoutUser().catch(() => {});
    clearStoredAuthSession();
    sessionStorage.removeItem('sanjeevani_conv_id');
    setToken(null);
    setUser(null);
  }, []);

  const value = {
    user,
    token,
    loading,
    login,
    loginWithOtp,
    loginWithGoogle,
    register,
    updateUser,
    logout,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'admin',
    isAsha: user?.role === 'asha',
    isPatient: user?.role === 'patient',
    isUser: user?.role === 'patient',   // UI-facing alias for isPatient
    isMitra: user?.role === 'patient',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
