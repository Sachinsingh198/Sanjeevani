import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  ackScheduleApi,
  canFireBrowserNotification,
  clearScheduleCooldown,
  computeNextDueIso,
  createScheduleApi,
  deleteScheduleApi,
  dispatchDuePushApi,
  fetchNotificationPrefsApi,
  getNotificationPermission,
  getTimezoneOffsetEastMinutes,
  isScheduleDue,
  loadLocalPrefs,
  loadLocalSchedules,
  normalizeScheduleInput,
  recordScheduleFired,
  requestBrowserNotificationPermission,
  saveLocalPrefs,
  saveLocalSchedules,
  saveNotificationPrefsApi,
  sendTestPushApi,
  syncSchedulesApi,
  triggerBrowserNotification,
  updateScheduleApi,
} from '../lib/notificationEngine';
import { updateFollowUpStatus } from '../lib/followUpStore';

const NotificationContext = createContext(null);

function matchKey(item, idOrUid) {
  return (
    (item.id != null && String(item.id) === String(idOrUid)) ||
    (item.client_uid && String(item.client_uid) === String(idOrUid))
  );
}

function mergeSchedules(serverItems, localItems) {
  const byUid = new Map();
  for (const l of localItems || []) {
    const key = l.client_uid || `id-${l.id}`;
    byUid.set(key, l);
  }
  for (const s of serverItems || []) {
    const key = s.client_uid || `id-${s.id}`;
    byUid.set(key, s);
  }
  return Array.from(byUid.values()).sort(
    (a, b) => new Date(a.next_due_at).getTime() - new Date(b.next_due_at).getTime()
  );
}

export function NotificationProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const userId = user?.id || null;

  const [schedules, setSchedules] = useState(() => loadLocalSchedules(userId));
  const [prefs, setPrefs] = useState(
    () =>
      loadLocalPrefs() || {
        ntfy_topic: '',
        push_enabled: true,
        quiet_start: '',
        quiet_end: '',
        timezone_offset_minutes: getTimezoneOffsetEastMinutes(),
      }
  );
  const [permission, setPermission] = useState(() => getNotificationPermission());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [dismissedToastUids, setDismissedToastUids] = useState({});

  const schedulesRef = useRef(schedules);
  schedulesRef.current = schedules;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const hasSyncedUserRef = useRef(null);

  // Persist locally whenever schedules change
  useEffect(() => {
    saveLocalSchedules(schedules, userId);
  }, [schedules, userId]);

  // Reload local cache & sync with backend whenever authenticated user changes
  useEffect(() => {
    const localForUser = loadLocalSchedules(userId);
    const guestLocal = userId ? loadLocalSchedules(null) : [];
    const combinedInitial = mergeSchedules(localForUser, guestLocal);
    setSchedules(combinedInitial);

    if (!isAuthenticated || !userId) {
      hasSyncedUserRef.current = null;
      return;
    }
    if (hasSyncedUserRef.current === userId) return;
    hasSyncedUserRef.current = userId;

    let cancelled = false;
    setSyncing(true);

    (async () => {
      try {
        // Upload any guest/offline local schedules up to Neon backend cleanly on login/open
        const activeUnsynced = combinedInitial.filter((s) => s.status === 'active' || s.id == null);
        const serverList = await syncSchedulesApi(activeUnsynced);
        if (!cancelled) {
          setSchedules(serverList);
          if (guestLocal.length > 0) saveLocalSchedules([], null);
        }
      } catch {
        // Keep local schedules intact during transient cold starts
      }

      try {
        const remotePrefs = await fetchNotificationPrefsApi();
        if (!cancelled && remotePrefs) {
          setPrefs(remotePrefs);
          saveLocalPrefs(remotePrefs);
        }
      } catch {}

      if (!cancelled) setSyncing(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userId]);

  const checkDueAndNotify = useCallback(async () => {
    const now = Date.now();
    setNowTick(now);
    const current = schedulesRef.current;
    const dueItems = current.filter((item) => isScheduleDue(item, now));
    if (dueItems.length === 0) return;

    let firedAny = false;
    for (const item of dueItems) {
      if (canFireBrowserNotification(item, now)) {
        recordScheduleFired(item);
        firedAny = true;
        if (getNotificationPermission() === 'granted') {
          await triggerBrowserNotification(item);
        }
      }
    }

    if (firedAny && isAuthenticated && prefsRef.current?.ntfy_topic && prefsRef.current?.push_enabled) {
      dispatchDuePushApi().catch(() => {});
    }
  }, [isAuthenticated]);

  // Live 15-second heartbeat + instant check when returning to app/PWA
  useEffect(() => {
    checkDueAndNotify();
    const timer = setInterval(checkDueAndNotify, 15000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setPermission(getNotificationPermission());
        checkDueAndNotify();
      }
    };
    const handleFocus = () => {
      setPermission(getNotificationPermission());
      checkDueAndNotify();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [checkDueAndNotify]);

  const requestPermission = useCallback(async () => {
    const next = await requestBrowserNotificationPermission();
    setPermission(next);
    return next;
  }, []);

  const scheduleReminder = useCallback(
    async (input) => {
      const normalized = normalizeScheduleInput(input);
      clearScheduleCooldown(normalized);
      setDismissedToastUids((prev) => {
        const copy = { ...prev };
        delete copy[normalized.client_uid];
        return copy;
      });

      setSchedules((prev) => mergeSchedules(prev, [normalized]));

      if (isAuthenticated) {
        try {
          const created = await createScheduleApi(normalized);
          if (created) {
            setSchedules((prev) => mergeSchedules(prev, [created]));
            return created;
          }
        } catch {
          // Local copy remains saved and syncs next mount
        }
      }
      return normalized;
    },
    [isAuthenticated]
  );

  const updateReminder = useCallback(
    async (idOrUid, patch) => {
      let targetServerId = null;
      setSchedules((prev) =>
        prev.map((item) => {
          if (!matchKey(item, idOrUid)) return item;
          targetServerId = item.id;
          clearScheduleCooldown(item);
          const nextTime = patch.time_of_day !== undefined ? patch.time_of_day : item.time_of_day;
          const nextKind = patch.schedule_kind || item.schedule_kind;
          const recomputedDue =
            patch.next_due_at ||
            (patch.time_of_day !== undefined || patch.delay_minutes !== undefined
              ? computeNextDueIso({
                  scheduleKind: nextKind,
                  timeOfDay: nextTime,
                  delayMinutes: patch.delay_minutes,
                })
              : item.next_due_at);
          return {
            ...item,
            ...patch,
            time_of_day: nextTime,
            schedule_kind: nextKind,
            next_due_at: recomputedDue,
          };
        })
      );

      if (isAuthenticated && targetServerId) {
        try {
          const updated = await updateScheduleApi(targetServerId, patch);
          if (updated) {
            setSchedules((prev) => mergeSchedules(prev, [updated]));
            return updated;
          }
        } catch {}
      }
      return null;
    },
    [isAuthenticated]
  );

  const removeReminder = useCallback(
    async (idOrUid) => {
      let serverId = null;
      setSchedules((prev) =>
        prev.filter((item) => {
          if (matchKey(item, idOrUid)) {
            serverId = item.id;
            return false;
          }
          return true;
        })
      );
      if (isAuthenticated && serverId) {
        try {
          await deleteScheduleApi(serverId);
        } catch {}
      }
    },
    [isAuthenticated]
  );

  const acknowledgeReminder = useCallback(
    async (idOrUid, action = 'done', opts = {}) => {
      const snoozeMinutes = opts.snoozeMinutes || 30;
      const note = opts.note || '';
      let serverId = null;
      let matchedItem = null;

      setSchedules((prev) =>
        prev.map((item) => {
          if (!matchKey(item, idOrUid)) return item;
          matchedItem = item;
          serverId = item.id;
          clearScheduleCooldown(item);
          const nowIso = new Date().toISOString();

          if (action === 'snooze') {
            return {
              ...item,
              status: 'active',
              last_acked_at: nowIso,
              next_due_at: new Date(Date.now() + snoozeMinutes * 60 * 1000).toISOString(),
            };
          }
          if (action === 'dismiss') {
            return { ...item, status: 'dismissed', last_acked_at: nowIso };
          }
          if (item.schedule_kind === 'daily' && (action === 'taken' || action === 'done')) {
            return {
              ...item,
              status: 'active',
              last_acked_at: nowIso,
              next_due_at: computeNextDueIso({
                scheduleKind: 'daily',
                timeOfDay: item.time_of_day,
                forceTomorrow: true,
              }),
            };
          }
          return { ...item, status: 'completed', last_acked_at: nowIso };
        })
      );

      if (matchedItem?.meta?.followUpId || matchedItem?.client_uid?.startsWith('fu-')) {
        const fuId = matchedItem.meta?.followUpId || matchedItem.client_uid;
        const mappedOutcome = action === 'worse' ? 'worsened' : action === 'dismiss' ? 'dismissed' : action;
        updateFollowUpStatus(fuId, mappedOutcome);
      }

      if (isAuthenticated && serverId) {
        try {
          const updated = await ackScheduleApi(serverId, action, snoozeMinutes, note);
          if (updated) {
            setSchedules((prev) => mergeSchedules(prev, [updated]));
          }
        } catch {}
      }
    },
    [isAuthenticated]
  );

  // Listen to Service Worker click-action messages when app focuses
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event) => {
      if (event.data?.type !== 'NOTIFICATION_ACTION') return;
      const { action, data, targetUrl } = event.data;
      const key = data?.scheduleId || data?.clientUid;
      if (key && (action === 'taken' || action === 'done' || action === 'snooze')) {
        acknowledgeReminder(key, action);
      } else if (targetUrl) {
        window.location.assign(targetUrl);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, [acknowledgeReminder]);

  // Also process URL query acknowledgements (?ack=...&ackAction=...) if clicked from cold state
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ackKey = params.get('ack');
    const ackAction = params.get('ackAction');
    if (ackKey && ackAction) {
      acknowledgeReminder(ackKey, ackAction);
      params.delete('ack');
      params.delete('ackAction');
      const cleaned = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', cleaned);
    }
  }, [acknowledgeReminder]);

  const savePreferences = useCallback(
    async (nextPrefs) => {
      const merged = { ...prefsRef.current, ...nextPrefs };
      setPrefs(merged);
      saveLocalPrefs(merged);
      if (isAuthenticated) {
        const saved = await saveNotificationPrefsApi(merged);
        setPrefs(saved);
        saveLocalPrefs(saved);
        return saved;
      }
      return merged;
    },
    [isAuthenticated]
  );

  const sendTestNotification = useCallback(async () => {
    const perm = await requestPermission();
    const sample = {
      id: null,
      client_uid: `test-${Date.now()}`,
      category: 'medicine',
      title: 'Sanjeevani Live Alert Check',
      body: 'Your Medicine Dosage, Yoga, Meditation & Health Follow-Up alerts are active!',
      target_url: '/mitra',
    };
    const browserDelivered = perm === 'granted' ? await triggerBrowserNotification(sample) : false;

    let remoteResult = null;
    if (isAuthenticated && prefsRef.current?.ntfy_topic) {
      try {
        remoteResult = await sendTestPushApi({
          title: sample.title,
          message: sample.body,
        });
      } catch (err) {
        remoteResult = { ok: false, error: err?.response?.data?.detail || 'Remote push failed' };
      }
    }
    return { permission: perm, browserDelivered, remoteResult };
  }, [isAuthenticated, requestPermission]);

  const dueAlerts = useMemo(
    () => schedules.filter((item) => isScheduleDue(item, nowTick)),
    [schedules, nowTick]
  );

  const visibleDueToasts = useMemo(
    () =>
      dueAlerts.filter(
        (item) => !dismissedToastUids[item.client_uid || String(item.id)]
      ),
    [dueAlerts, dismissedToastUids]
  );

  const snoozeToastLocally = useCallback((item) => {
    const key = item.client_uid || String(item.id);
    setDismissedToastUids((prev) => ({ ...prev, [key]: true }));
  }, []);

  const value = {
    schedules,
    dueAlerts,
    visibleDueToasts,
    dueCount: dueAlerts.length,
    permission,
    prefs,
    syncing,
    drawerOpen,
    openDrawer: () => setDrawerOpen(true),
    closeDrawer: () => setDrawerOpen(false),
    requestPermission,
    scheduleReminder,
    updateReminder,
    removeReminder,
    acknowledgeReminder,
    savePreferences,
    sendTestNotification,
    snoozeToastLocally,
    refreshCheck: checkDueAndNotify,
    nowTick,
  };

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within <NotificationProvider>');
  return ctx;
}
