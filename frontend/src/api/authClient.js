import axios from 'axios';

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  'http://localhost:8000';

const authApi = axios.create({
  baseURL: API_BASE,
  timeout: 55000,
});

export function clearStoredAuthSession() {
  localStorage.removeItem('sanjeevani_token');
  localStorage.removeItem('sanjeevani_refresh_token');
  localStorage.removeItem('sanjeevani_user_role');
  localStorage.removeItem('sanjeevani_user_profile');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sanjeevani:auth-cleared'));
  }
}

export function isTerminalAuthError(err) {
  const status = err?.response?.status;
  return status === 401 || status === 403 || status === 404;
}

function isTransientColdStartError(err) {
  const status = err?.response?.status;
  return !err?.response || status === 502 || status === 503 || status === 504 || err?.code === 'ECONNABORTED';
}

export function isJwtExpiredOrMalformed(jwtToken, skewMs = 5000) {
  if (!jwtToken || typeof jwtToken !== 'string') return true;
  try {
    const parts = jwtToken.split('.');
    if (parts.length !== 3) return true;
    let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const payload = JSON.parse(atob(b64));
    if (!payload || (!payload.sub && !payload.user_id)) return true;
    return payload.exp ? (Date.now() + skewMs >= payload.exp * 1000) : false;
  } catch {
    return true;
  }
}

// Attach token to every request if available, but skip public auth endpoints
authApi.interceptors.request.use((config) => {
  const isPublicAuth = config.url?.includes('/auth/login') ||
                       config.url?.includes('/auth/register') ||
                       config.url?.includes('/auth/google') ||
                       config.url?.includes('/auth/check-username') ||
                       config.url?.includes('/auth/otp') ||
                       config.url?.includes('/auth/captcha') ||
                       config.url?.includes('/auth/reset-password-with-otp') ||
                       config.url?.includes('/auth/refresh');
  if (!isPublicAuth) {
    const token = localStorage.getItem('sanjeevani_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// ── Transparent Token Refresh on 401 ────────────────────────────────────
let _isRefreshing = false;
let _refreshPromise = null;
let _failedQueue = [];

function _processQueue(error, token = null) {
  _failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token);
  });
  _failedQueue = [];
}

export async function refreshAccessToken() {
  const refreshToken = localStorage.getItem('sanjeevani_refresh_token');
  if (!refreshToken || isJwtExpiredOrMalformed(refreshToken, 0)) {
    clearStoredAuthSession();
    return null;
  }
  if (_refreshPromise) return _refreshPromise;

  const postRefresh = () =>
    axios.post(`${API_BASE}/auth/refresh`, { refresh_token: refreshToken }, { timeout: 55000 });

  _refreshPromise = postRefresh()
    .catch(async (err) => {
      if (isTransientColdStartError(err)) {
        await new Promise((r) => setTimeout(r, 1500));
        return postRefresh();
      }
      throw err;
    })
    .then((res) => {
      const { access_token, refresh_token: newRefresh } = res.data;
      localStorage.setItem('sanjeevani_token', access_token);
      if (newRefresh) {
        localStorage.setItem('sanjeevani_refresh_token', newRefresh);
      }
      return access_token;
    })
    .catch((err) => {
      if (isTerminalAuthError(err)) {
        clearStoredAuthSession();
      }
      throw err;
    })
    .finally(() => {
      _refreshPromise = null;
    });

  return _refreshPromise;
}

export function attachAuthRefreshInterceptor(axiosInstance) {
  axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
      if (error.response?.status === 403 && error.response.data?.detail === 'Authenticator setup required' && location.pathname !== '/access') {
        location.replace('/access?setup=required')
      }
      const originalRequest = error.config;
      if (!originalRequest) return Promise.reject(error);
      // Only attempt refresh on 401 for non-auth endpoints
      if (
        error.response?.status === 401 &&
        !originalRequest._retry &&
        !originalRequest.url?.includes('/auth/login') &&
        !originalRequest.url?.includes('/auth/register') &&
        !originalRequest.url?.includes('/auth/refresh')
      ) {
        const refreshToken = localStorage.getItem('sanjeevani_refresh_token');
        if (!refreshToken) return Promise.reject(error);

        if (_isRefreshing) {
          return new Promise((resolve, reject) => {
            _failedQueue.push({ resolve, reject });
          }).then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosInstance(originalRequest);
          });
        }

        originalRequest._retry = true;
        _isRefreshing = true;

        try {
          const access_token = await refreshAccessToken();
          if (!access_token) {
            throw error;
          }
          _processQueue(null, access_token);
          originalRequest.headers.Authorization = `Bearer ${access_token}`;
          return axiosInstance(originalRequest);
        } catch (refreshErr) {
          _processQueue(refreshErr, null);
          return Promise.reject(refreshErr);
        } finally {
          _isRefreshing = false;
        }
      }
      return Promise.reject(error);
    }
  );
}

attachAuthRefreshInterceptor(authApi);

// ── Auth Endpoints ──────────────────────────────────────────────────────

export const checkUsernameAvailability = async (username, name = '') => {
  const res = await authApi.get('/auth/check-username', {
    params: { username, name },
  });
  return res.data;
};

export const fetchOtpCapabilities = async () => {
  const res = await authApi.get('/auth/otp/capabilities');
  return res.data;
};

export const sendOtp = async (target, purpose = 'register') => {
  const res = await authApi.post('/auth/otp/send', { target, purpose });
  return res.data;
};

export const verifyOtp = async (target, otp, purpose = 'register') => {
  const res = await authApi.post('/auth/otp/verify', { target, otp, purpose });
  return res.data;
};

export const fetchCaptcha = async () => {
  const res = await authApi.get('/auth/captcha');
  return res.data;
};

export const fetchGoogleAuthConfig = async () => {
  const res = await authApi.get('/auth/google/config');
  return res.data;
};

export const loginWithGoogle = async (credential, village = '', authenticator = '') => {
  const res = await authApi.post('/auth/google', { credential, village, authenticator });
  if (res.data.refresh_token) {
    localStorage.setItem('sanjeevani_refresh_token', res.data.refresh_token);
  }
  return res.data;
};

export const fetchEmergencyConfig = async () => {
  const res = await authApi.get('/activity/emergency-config');
  return res.data;
};

export const fetchEmergencyUpdates = (memberId, signal) =>
  authApi.get('/activity/emergency-updates', {params:{member_id:memberId}, signal, timeout:15000})
    .then(response => response.data);

export const fetchAlertStatus = (id,signal) =>
  authApi.get('/activity/emergency-dispatch/' + id, {signal, timeout:15000}).then(response => response.data.status);

export const dispatchEmergencySos = async (payload) => {
  const res = await authApi.post('/activity/emergency-dispatch', payload);
  return res.data;
};

export const loginWithOtp = async (identifier, otp, captcha = null) => {
  const body = { identifier, otp };
  const headers = {};
  if (captcha) {
    body.authenticator = captcha.authenticator || '';
    body.captcha_id = captcha.captchaId || '';
    body.captcha_answer = captcha.captchaAnswer || '';
    headers['X-Require-Captcha'] = '1';
  }
  const res = await authApi.post('/auth/login-with-otp', body, { headers });
  if (res.data.refresh_token) {
    localStorage.setItem('sanjeevani_refresh_token', res.data.refresh_token);
  }
  return res.data;
};

export const resetPasswordWithOtp = async (target, otp, newPassword) => {
  const res = await authApi.post('/auth/reset-password-with-otp', {
    target,
    otp,
    new_password: newPassword,
  });
  return res.data;
};

export const loginUser = async (identifier, password, captcha = null) => {
  const body = {
    identifier,
    phone: identifier,
    password,
  };
  const headers = {};
  if (captcha) {
    body.authenticator = captcha.authenticator || '';
    body.captcha_id = captcha.captchaId || '';
    body.captcha_answer = captcha.captchaAnswer || '';
    headers['X-Require-Captcha'] = '1';
  }
  const res = await authApi.post('/auth/login', body, { headers });
  // Store refresh token if returned
  if (res.data.refresh_token) {
    localStorage.setItem('sanjeevani_refresh_token', res.data.refresh_token);
  }
  return res.data;
};

export const resetPassword = async (identifier, newPassword) => {
  const res = await authApi.post('/auth/reset-password', {
    identifier,
    phone: identifier,
    new_password: newPassword,
  });
  return res.data;
};


export const registerUser = async (registrationData, ...legacyArgs) => {
  // Support both object argument or legacy positional arguments
  const payload = typeof registrationData === 'object' && !Array.isArray(registrationData)
    ? {
        name: registrationData.name,
        phone: registrationData.phone,
        password: registrationData.password,
        username: registrationData.username || '',
        email: registrationData.email || '',
        role: 'patient',
        village: registrationData.village || '',
        captcha_id: registrationData.captcha_id,
        captcha_answer: registrationData.captcha_answer,
      }
    : {
        name: registrationData,
        phone: legacyArgs[0],
        password: legacyArgs[1],
        role: 'patient',
        village: legacyArgs[2] || '',
      };

  const headers = (payload.captcha_id !== undefined || payload.captcha_answer !== undefined)
    ? { 'X-Require-Captcha': '1' }
    : {};
  const res = await authApi.post('/auth/register', payload, { headers });
  // Store refresh token if returned
  if (res.data.refresh_token) {
    localStorage.setItem('sanjeevani_refresh_token', res.data.refresh_token);
  }
  return res.data;
};

let _inFlightMePromise = null;

export const fetchCurrentUser = async () => {
  if (_inFlightMePromise) return _inFlightMePromise;

  _inFlightMePromise = (async () => {
    let token = localStorage.getItem('sanjeevani_token');
    const refreshToken = localStorage.getItem('sanjeevani_refresh_token');
    if (!token && !refreshToken) return null;

    if (!token || isJwtExpiredOrMalformed(token)) {
      if (!refreshToken || isJwtExpiredOrMalformed(refreshToken, 0)) {
        clearStoredAuthSession();
        return null;
      }
      try {
        token = await refreshAccessToken();
      } catch (err) {
        if (isTerminalAuthError(err)) {
          clearStoredAuthSession();
          return null;
        }
        throw err;
      }
    }

    if (!token) return null;
    try {
      const res = await authApi.get('/auth/me');
      return res.data;
    } catch (err) {
      if (isTransientColdStartError(err)) {
        await new Promise((r) => setTimeout(r, 1500));
        const res = await authApi.get('/auth/me');
        return res.data;
      }
      throw err;
    }
  })().finally(() => {
    _inFlightMePromise = null;
  });

  return _inFlightMePromise;
};

export const updateUserProfile = async (profileData) => {
  const res = await authApi.put('/auth/profile', profileData);
  return res.data;
};

export const changeUserPassword = async (oldPassword, newPassword) => {
  const res = await authApi.post('/auth/change-password', {
    old_password: oldPassword,
    new_password: newPassword,
  });
  return res.data;
};

export const logoutUser = async () => {
  try {
    const token = localStorage.getItem('sanjeevani_token');
    if (!token) return {success:false};
    const res = await authApi.post('/auth/logout', {}, {headers:{Authorization:'Bearer '+token}});
    return res.data;
  } catch (e) {
    console.debug('Logout audit notification skipped', e);
    return { success: false };
  } finally {
    // Always clear refresh token on logout
    localStorage.removeItem('sanjeevani_refresh_token');
  }
};

// ── Activity Audit Logging Endpoints ────────────────────────────────────

export const fetchMyActivity = async (params = {}) => {
  const res = await authApi.get('/activity/my', { params });
  return res.data;
};

export const fetchAshaActivity = async (params = {}) => {
  const res = await authApi.get('/activity/asha', { params });
  return res.data;
};

export const fetchAdminActivity = async (params = {}) => {
  const res = await authApi.get('/activity/admin', { params });
  return res.data;
};

export const logClientActivity = async (action, description = '', metadata = null) => {
  try {
    const res = await authApi.post('/activity/log', {
      action,
      description,
      metadata,
    });
    return res.data;
  } catch (e) {
    console.debug(`Activity logging failed for ${action}`, e);
    return null;
  }
};

export const fetchDailyWellnessState = async (clientDate = null) => {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem('sanjeevani_token')) {
    return null;
  }
  try {
    const res = await authApi.get('/activity/daily-state', {
      params: clientDate ? { client_date: clientDate } : undefined,
    });
    return res.data;
  } catch (e) {
    console.debug('Failed to fetch daily wellness state', e);
    return null;
  }
};

export const postDailyWellnessCheckin = async (payload = {}) => {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem('sanjeevani_token')) {
    return null;
  }
  try {
    const res = await authApi.post('/activity/daily-checkin', payload);
    return res.data;
  } catch (e) {
    console.debug('Failed to sync daily wellness checkin', e);
    return null;
  }
};

// ── Admin Endpoints ─────────────────────────────────────────────────────

export const fetchAllUsers = async () => {
  const res = await authApi.get('/admin/users');
  return res.data;
};

export const createUser = async (data) => {
  const res = await authApi.post('/admin/users', data);
  return res.data;
};

export const deleteUser = async (userId) => {
  const res = await authApi.delete(`/admin/users/${userId}`);
  return res.data;
};

export const fetchAdminStats = async () => {
  const res = await authApi.get('/admin/stats');
  return res.data;
};

export const fetchAnalyticsSummary = async (days = 30) => {
  const res = await authApi.get(`/admin/analytics/summary?days=${days}`);
  return res.data;
};

// ── Admin Dynamic System Configuration & Operational Controls ───────────

export const fetchSystemConfig = async () => {
  const res = await authApi.get('/admin/config');
  return res.data;
};

export const updateSystemConfig = async (updates) => {
  const res = await authApi.post('/admin/config', updates);
  return res.data;
};

export const resetSystemConfig = async () => {
  const res = await authApi.post('/admin/config/reset');
  return res.data;
};

export const testLlmLatency = async () => {
  const res = await authApi.post('/admin/actions/test-llm-latency');
  return res.data;
};

export const purgeSystemCache = async () => {
  const res = await authApi.post('/admin/actions/purge-cache');
  return res.data;
};

export const reindexKnowledgeStore = async () => {
  const res = await authApi.post('/admin/actions/reindex-knowledge');
  return res.data;
};

export const updateUserRole = async (userId, role) => {
  const res = await authApi.patch(`/admin/users/${userId}/role`, { role });
  return res.data;
};

export const updateUserDetails = async (userId, data) => {
  const res = await authApi.put(`/admin/users/${userId}`, data);
  return res.data;
};

// ── District CMO Health Advisory Broadcasts ──────────────────────────────

export const fetchCurrentBroadcast = async (village = 'all') => {
  const res = await authApi.get('/admin/broadcast', { params: { village: village || 'all' } });
  return res.data;
};

export const fetchBroadcastHistory = async () => {
  const res = await authApi.get('/admin/broadcast/history');
  return res.data;
};

export const publishBroadcast = async (data) => {
  const res = await authApi.post('/admin/broadcast', data);
  return res.data;
};

export const deactivateBroadcast = async (broadcastId) => {
  const res = await authApi.delete(`/admin/broadcast/${broadcastId}`);
  return res.data;
};

// ── District Disease Surveillance & Heatmap ──────────────────────────────

export const fetchSurveillanceHeatmap = async (params = {}) => {
  const res = await authApi.get('/admin/surveillance/heatmap', { params });
  return res.data;
};

export const fetchOutbreakAlerts = async (timeframe = 30) => {
  const res = await authApi.get(`/admin/surveillance/outbreaks?timeframe=${timeframe}`);
  return res.data;
};

export const fetchSurveillanceTrends = async (timeframe = 30) => {
  const res = await authApi.get(`/admin/surveillance/trends?timeframe=${timeframe}`);
  return res.data;
};

export const dispatchSurveillanceTeam = async (payload) => {
  const res = await authApi.post('/admin/surveillance/dispatch', payload);
  return res.data;
};

export const broadcastOutbreakAlert = async (payload) => {
  const res = await authApi.post('/admin/surveillance/broadcast-alert', payload);
  return res.data;
};


// Staff requests use the same token refresh and error handling as account tools.
export const staffGet = (path, params) => authApi.get(path, {params}).then(res => res.data);
export const staffPost = (path, data = {}) => authApi.post(path, data).then(res => res.data);
export const monthlyExcel = () => monthlyFile('xlsx')
export const monthlyPdf = () => monthlyFile('pdf')
async function monthlyFile(extension) {
  const {data} = await authApi.get('/admin/monthly.'+extension, {responseType:'blob'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(data)
  link.download = 'Sanjeevani-monthly.'+extension
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
