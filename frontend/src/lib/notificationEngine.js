/**
 * Sanjeevani Unified Notification Engine
 * Handles scheduling, persistence (Neon API + localStorage offline fallback),
 * Service Worker notifications (Android/Desktop/PWA), and user preferences.
 */
import axios from 'axios';
import {
  attachAuthRefreshInterceptor,
  isJwtExpiredOrMalformed,
  refreshAccessToken,
} from '../api/authClient.js';

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  'http://localhost:8000';

const notifApi = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

notifApi.interceptors.request.use(async (config) => {
  let token = localStorage.getItem('sanjeevani_token');
  if (token && isJwtExpiredOrMalformed(token) && localStorage.getItem('sanjeevani_refresh_token')) {
    try {
      token = await refreshAccessToken();
    } catch {
      // Fallback to response 401 interceptor
    }
  }
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

attachAuthRefreshInterceptor(notifApi);

const SCHEDULES_STORAGE_PREFIX = 'sanjeevani_notification_schedules_v1';
const LAST_FIRED_STORAGE_KEY = 'sanjeevani_notif_last_fired_v1';
const DISMISSED_TOASTS_STORAGE_KEY = 'sanjeevani_notif_dismissed_v1';
const PREFS_STORAGE_KEY = 'sanjeevani_notification_prefs_v1';
export const DAILY_DUE_GRACE_MS = 30 * 60 * 1000;
export const ONCE_DUE_GRACE_MS = 6 * 60 * 60 * 1000;

export const NOTIFICATION_CATEGORIES = {
  medicine: {
    id: 'medicine',
    label: 'Medicine & Dosage',
    labelHi: 'दवा और औषधि समय',
    defaultUrl: '/mitra?tab=remedies',
    tag: 'sanjeevani-medicine',
  },
  yoga: {
    id: 'yoga',
    label: 'Yoga Session',
    labelHi: 'दैनिक योग अभ्यास',
    defaultUrl: '/mitra/wellness/yoga',
    tag: 'sanjeevani-yoga',
  },
  meditation: {
    id: 'meditation',
    label: 'Meditation & Pranayama',
    labelHi: 'ध्यान और प्राणायाम',
    defaultUrl: '/mitra/wellness/dhyan',
    tag: 'sanjeevani-meditation',
  },
  followup: {
    id: 'followup',
    label: 'Health Follow-Up',
    labelHi: 'पिछले परामर्श का हालचाल',
    defaultUrl: '/mitra/chat',
    tag: 'sanjeevani-followup',
  },
};

/**
 * Returns local timezone offset in minutes EAST of UTC (e.g. IST = +330).
 */
export function getTimezoneOffsetEastMinutes() {
  return -new Date().getTimezoneOffset();
}

export function getScheduleKey(userId) {
  return userId ? `${SCHEDULES_STORAGE_PREFIX}_u${userId}` : `${SCHEDULES_STORAGE_PREFIX}_guest`;
}

export function loadLocalSchedules(userId = null) {
  try {
    const raw = localStorage.getItem(getScheduleKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalSchedules(items, userId = null) {
  try {
    localStorage.setItem(getScheduleKey(userId), JSON.stringify(items || []));
  } catch (e) {
    console.warn('[Notifications] Unable to persist schedules locally:', e);
  }
}

export function loadLocalPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalPrefs(prefs) {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}

/**
 * Computes the next UTC ISO timestamp given schedule kind, HH:MM, or delayMinutes.
 */
export function computeNextDueIso({
  scheduleKind = 'daily',
  timeOfDay = null,
  delayMinutes = null,
  explicitDueAt = null,
  forceTomorrow = false,
  nowMs = null,
}) {
  const nowTime = nowMs != null ? Number(nowMs) : Date.now();
  const now = new Date(nowTime);

  if (explicitDueAt && !forceTomorrow) {
    const dt = new Date(explicitDueAt);
    if (!Number.isNaN(dt.getTime())) {
      const isExpiredDaily =
        (scheduleKind || 'daily') === 'daily' && nowTime - dt.getTime() > DAILY_DUE_GRACE_MS;
      if (!isExpiredDaily) {
        return dt.toISOString();
      }
    }
  }
  if (delayMinutes != null && !forceTomorrow) {
    const clamped = Math.max(1, Number(delayMinutes) || 60);
    return new Date(now.getTime() + clamped * 60 * 1000).toISOString();
  }
  if (timeOfDay && /^\d{2}:\d{2}$/.test(timeOfDay.trim())) {
    const [hh, mm] = timeOfDay.trim().split(':').map(Number);
    const target = new Date(now);
    target.setHours(hh, mm, 0, 0);
    if (forceTomorrow) {
      target.setDate(target.getDate() + 1);
    } else if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    return target.toISOString();
  }
  const fallbackHours = forceTomorrow || scheduleKind === 'once' ? 24 : 12;
  return new Date(now.getTime() + fallbackHours * 60 * 60 * 1000).toISOString();
}

export function normalizeScheduleInput(input) {
  const category = NOTIFICATION_CATEGORIES[input.category] ? input.category : 'medicine';
  const scheduleKind = input.schedule_kind || input.scheduleKind || (category === 'followup' ? 'once' : 'daily');
  const timeOfDay = input.time_of_day ?? input.timeOfDay ?? null;
  const delayMinutes = input.delay_minutes ?? input.delayMinutes ?? null;
  const explicitDue = input.next_due_at ?? input.nextDueAt ?? null;
  const nextDueIso = computeNextDueIso({
    scheduleKind,
    timeOfDay,
    delayMinutes,
    explicitDueAt: explicitDue,
  });

  const clientUid =
    input.client_uid ||
    input.clientUid ||
    `${category}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id: input.id || null,
    client_uid: clientUid,
    category,
    title: (input.title || NOTIFICATION_CATEGORIES[category].label).trim(),
    body: (input.body || '').trim(),
    schedule_kind: scheduleKind,
    time_of_day: timeOfDay,
    timezone_offset_minutes: input.timezone_offset_minutes ?? getTimezoneOffsetEastMinutes(),
    next_due_at: nextDueIso,
    status: input.status || 'active',
    target_url: input.target_url || input.targetUrl || NOTIFICATION_CATEGORIES[category].defaultUrl,
    meta: input.meta || {},
  };
}

export function rollForwardExpiredSchedules(items, nowMs = Date.now()) {
  if (!Array.isArray(items) || items.length === 0) {
    return { items: Array.isArray(items) ? items : [], changed: false };
  }
  let changed = false;
  const rolled = items.map((item) => {
    if (!item || item.status !== 'active') return item;
    if ((item.schedule_kind || 'daily') !== 'daily') return item;
    const dueMs = item.next_due_at ? new Date(item.next_due_at).getTime() : NaN;
    if (!Number.isFinite(dueMs) || nowMs - dueMs > DAILY_DUE_GRACE_MS) {
      changed = true;
      return {
        ...item,
        next_due_at: computeNextDueIso({
          scheduleKind: 'daily',
          timeOfDay: item.time_of_day,
          nowMs,
        }),
      };
    }
    return item;
  });
  return { items: rolled, changed };
}

export function isScheduleDue(item, nowMs = Date.now()) {
  if (!item || item.status !== 'active' || !item.next_due_at) return false;
  const dueMs = new Date(item.next_due_at).getTime();
  if (!Number.isFinite(dueMs) || dueMs > nowMs) return false;
  const graceMs = (item.schedule_kind || 'daily') === 'daily' ? DAILY_DUE_GRACE_MS : ONCE_DUE_GRACE_MS;
  return nowMs - dueMs <= graceMs;
}

export function isWithinQuietHours(prefs, nowMs = Date.now()) {
  const startStr = (prefs?.quiet_start || '').trim();
  const endStr = (prefs?.quiet_end || '').trim();
  if (!/^\d{2}:\d{2}$/.test(startStr) || !/^\d{2}:\d{2}$/.test(endStr)) return false;
  const [sh, sm] = startStr.split(':').map(Number);
  const [eh, em] = endStr.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin === endMin) return false;
  const now = new Date(nowMs);
  const curMin = now.getHours() * 60 + now.getMinutes();
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  return curMin >= startMin || curMin < endMin;
}

export function getLastFiredMap() {
  try {
    const raw = localStorage.getItem(LAST_FIRED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordScheduleFired(schedule, nowMs = Date.now()) {
  const key = schedule.client_uid || String(schedule.id);
  const map = getLastFiredMap();
  map[key] = {
    dueAt: schedule.next_due_at || null,
    firedAt: nowMs,
  };
  try {
    localStorage.setItem(LAST_FIRED_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export function clearScheduleCooldown(schedule) {
  const key = schedule.client_uid || String(schedule.id);
  const map = getLastFiredMap();
  if (map[key]) {
    delete map[key];
    try {
      localStorage.setItem(LAST_FIRED_STORAGE_KEY, JSON.stringify(map));
    } catch {}
  }
  clearDismissedToast(schedule);
}

export function canFireBrowserNotification(schedule, nowMs = Date.now(), prefs = null) {
  if (!isScheduleDue(schedule, nowMs)) return false;
  if (isWithinQuietHours(prefs, nowMs)) return false;

  if (schedule.last_notified_at && schedule.next_due_at) {
    const serverLastMs = new Date(schedule.last_notified_at).getTime();
    const dueMs = new Date(schedule.next_due_at).getTime();
    if (Number.isFinite(serverLastMs) && Number.isFinite(dueMs) && serverLastMs >= dueMs) {
      return false;
    }
  }

  const key = schedule.client_uid || String(schedule.id);
  const map = getLastFiredMap();
  const entry = map[key];
  if (entry && typeof entry === 'object') {
    if (entry.dueAt && schedule.next_due_at && entry.dueAt === schedule.next_due_at) {
      return false;
    }
    const firedAt = Number(entry.firedAt || 0);
    if (firedAt && nowMs - firedAt < DAILY_DUE_GRACE_MS) {
      return false;
    }
    return true;
  }

  const last = Number(entry || 0);
  return !last || nowMs - last >= DAILY_DUE_GRACE_MS;
}

export function loadDismissedToastMap() {
  try {
    const raw = localStorage.getItem(DISMISSED_TOASTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordDismissedToast(schedule) {
  const key = schedule?.client_uid || (schedule?.id != null ? String(schedule.id) : '');
  if (!key) return;
  const map = loadDismissedToastMap();
  map[key] = schedule.next_due_at || String(Date.now());
  try {
    localStorage.setItem(DISMISSED_TOASTS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export function clearDismissedToast(schedule) {
  const key = schedule?.client_uid || (schedule?.id != null ? String(schedule.id) : '');
  if (!key) return;
  const map = loadDismissedToastMap();
  if (map[key]) {
    delete map[key];
    try {
      localStorage.setItem(DISMISSED_TOASTS_STORAGE_KEY, JSON.stringify(map));
    } catch {}
  }
}

export function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission || 'default';
  }
}

export async function deliverBrowserReminder(item, now = Date.now()) {
  try {
    if (!await triggerBrowserNotification(item)) return false;
    recordScheduleFired(item, now);
    return true;
  } catch {
    // Notification permission can change while an occurrence is being delivered.
    return false;
  }
}

export async function triggerBrowserNotification(schedule) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const catMeta = NOTIFICATION_CATEGORIES[schedule.category] || NOTIFICATION_CATEGORIES.medicine;
  const actions =
    schedule.category === 'medicine'
      ? [
          { action: 'taken', title: 'Taken' },
          { action: 'snooze', title: 'Snooze 30m' },
        ]
      : schedule.category === 'followup'
        ? [{ action: 'open', title: 'Update Health Status' }]
        : [
            { action: 'open', title: 'Start Now' },
            { action: 'done', title: 'Mark Done' },
          ];

  const privateAlert = typeof localStorage !== 'undefined' && localStorage.sjShared === '1';
  const title = privateAlert ? 'Sanjeevani' : schedule.title;
  const options = {
    body: privateAlert ? 'Open Sanjeevani • संजीवनी खोलें' : schedule.body || catMeta.labelHi,
    icon: '/pwa-192x192.svg',
    badge: '/pwa-192x192.svg',
    tag: `${catMeta.tag}-${schedule.client_uid || schedule.id || 'item'}`,
    renotify: true,
    requireInteraction: schedule.category === 'medicine' || schedule.category === 'followup',
    actions: privateAlert ? [] : actions,
    data: {
      targetUrl: schedule.target_url || catMeta.defaultUrl,
      scheduleId: schedule.id || null,
      clientUid: schedule.client_uid || null,
      category: schedule.category,
    },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch (err) {
    console.warn('[Notifications] Service Worker showNotification fallback:', err);
  }

  try {
    // Desktop browser fallback (non-SW dev environments & Chromium tests)
    const { actions: _omitActions, ...desktopOpts } = options;
    const notif = new Notification(title, desktopOpts);
    notif.onclick = () => {
      window.focus();
      if (schedule.target_url) {
        window.location.href = schedule.target_url;
      }
    };
    return true;
  } catch {
    return false;
  }
}

// ── Backend Sync API Calls ────────────────────────────────────────────────

export async function fetchSchedulesApi() {
  const res = await notifApi.get('/notifications/schedules');
  return res.data?.schedules || [];
}

export async function syncSchedulesApi(schedules) {
  const res = await notifApi.post('/notifications/schedules/sync', {
    schedules: schedules.map((s) => ({
      client_uid: s.client_uid,
      category: s.category,
      title: s.title,
      body: s.body,
      schedule_kind: s.schedule_kind,
      time_of_day: s.time_of_day,
      timezone_offset_minutes: s.timezone_offset_minutes ?? getTimezoneOffsetEastMinutes(),
      next_due_at: s.next_due_at,
      status: s.status,
      target_url: s.target_url,
      meta: s.meta || {},
    })),
    timezone_offset_minutes: getTimezoneOffsetEastMinutes(),
  });
  return res.data?.schedules || [];
}

export async function createScheduleApi(schedule) {
  const res = await notifApi.post('/notifications/schedules', {
    client_uid: schedule.client_uid,
    category: schedule.category,
    title: schedule.title,
    body: schedule.body,
    schedule_kind: schedule.schedule_kind,
    time_of_day: schedule.time_of_day,
    timezone_offset_minutes: schedule.timezone_offset_minutes ?? getTimezoneOffsetEastMinutes(),
    next_due_at: schedule.next_due_at,
    status: schedule.status,
    target_url: schedule.target_url,
    meta: schedule.meta || {},
  });
  return res.data?.schedule;
}

export async function updateScheduleApi(id, patch) {
  const res = await notifApi.patch(`/notifications/schedules/${id}`, patch);
  return res.data?.schedule;
}

export async function deleteScheduleApi(id) {
  const res = await notifApi.delete(`/notifications/schedules/${id}`);
  return res.data;
}

export async function ackScheduleApi(id, action = 'done', snoozeMinutes = 30, note = '') {
  const res = await notifApi.post(`/notifications/schedules/${id}/ack`, {
    action,
    snooze_minutes: snoozeMinutes,
    timezone_offset_minutes: getTimezoneOffsetEastMinutes(),
    note: note || undefined,
  });
  return res.data?.schedule;
}

export async function fetchNotificationPrefsApi() {
  const res = await notifApi.get('/notifications/preferences');
  return res.data;
}

export async function saveNotificationPrefsApi(prefs) {
  const res = await notifApi.put('/notifications/preferences', {
    ...prefs,
    timezone_offset_minutes: prefs.timezone_offset_minutes ?? getTimezoneOffsetEastMinutes(),
  });
  return res.data;
}

export async function sendTestPushApi(payload = {}) {
  const res = await notifApi.post('/notifications/test-push', payload);
  return res.data;
}

export async function dispatchDuePushApi() {
  const res = await notifApi.post('/notifications/dispatch-due');
  return res.data;
}

export async function markSchedulesNotifiedApi(scheduleIds = [], clientUids = []) {
  if (scheduleIds.length === 0 && clientUids.length === 0) return { marked: 0 };
  const res = await notifApi.post('/notifications/schedules/mark-notified', {
    schedule_ids: scheduleIds,
    client_uids: clientUids,
  });
  return res.data;
}
