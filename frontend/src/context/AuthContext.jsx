import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  loginUser,
  loginWithOtp as loginWithOtpApi,
  loginWithGoogle as loginWithGoogleApi,
  registerUser,
  fetchCurrentUser,
  logoutUser,
  clearStoredAuthSession,
  isJwtExpiredOrMalformed,
  isTerminalAuthError,
} from '../api/authClient';

const AuthContext = createContext(null);

function readCachedProfile() {
  try {
    const raw = localStorage.getItem('sanjeevani_user_profile');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function hasUsableStoredSession() {
  const storedToken = localStorage.getItem('sanjeevani_token');
  const storedRefresh = localStorage.getItem('sanjeevani_refresh_token');
  if (!storedToken && !storedRefresh) return false;
  const refreshValid = Boolean(storedRefresh && !isJwtExpiredOrMalformed(storedRefresh, 0));
  const accessValid = Boolean(storedToken && !isJwtExpiredOrMalformed(storedToken, 0));
  return accessValid || refreshValid;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (hasUsableStoredSession() ? readCachedProfile() : null));
  const [token, setToken] = useState(() => {
    const stored = localStorage.getItem('sanjeevani_token');
    const refresh = localStorage.getItem('sanjeevani_refresh_token');
    if (!stored && !refresh) return null;
    if (!hasUsableStoredSession()) {
      clearStoredAuthSession();
      return null;
    }
    return stored || refresh;
  });
  const [loading, setLoading] = useState(() => {
    const cached = hasUsableStoredSession() ? readCachedProfile() : null;
    return hasUsableStoredSession() && !cached;
  });
  const verifiedSessionTokenRef = useRef(null);

  useEffect(() => {
    const handleCleared = () => {
      verifiedSessionTokenRef.current = null;
      setToken(null);
      setUser(null);
      setLoading(false);
    };
    window.addEventListener('sanjeevani:auth-cleared', handleCleared);
    return () => window.removeEventListener('sanjeevani:auth-cleared', handleCleared);
  }, []);

  // On mount: silently verify/refresh session without logging out on Render cold-start timeouts
  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setLoading(false);
      return;
    }
    if (verifiedSessionTokenRef.current === token && user) {
      setLoading(false);
      return;
    }

    verifiedSessionTokenRef.current = token;
    fetchCurrentUser()
      .then((profile) => {
        if (cancelled) return;
        if (profile) {
          const latestToken = localStorage.getItem('sanjeevani_token') || token;
          verifiedSessionTokenRef.current = latestToken;
          setUser(profile);
          setToken(latestToken);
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
        // Clear session ONLY on explicit 401/403/404 revocation; keep cached session during cold starts/offline
        if (isTerminalAuthError(err)) {
          clearStoredAuthSession();
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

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
    verifiedSessionTokenRef.current = data.access_token;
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

  const loginWithGoogle = useCallback(async (credential, village = '', authenticator = '') => {
    const data = await loginWithGoogleApi(credential, village, authenticator);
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
    return applyAuthenticatedSession(data, true);
  }, [applyAuthenticatedSession]);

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
