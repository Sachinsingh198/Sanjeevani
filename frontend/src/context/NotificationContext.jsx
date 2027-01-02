import { getActiveFamilyMember } from '../lib/familyStore';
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
  fetchSchedulesApi,
  getNotificationPermission,
  getTimezoneOffsetEastMinutes,
  isScheduleDue,
  loadDismissedToastMap,
  loadLocalPrefs,
  loadLocalSchedules,
  markSchedulesNotifiedApi,
  normalizeScheduleInput,
  recordDismissedToast,
  deliverBrowserReminder,
  requestBrowserNotificationPermission,
  rollForwardExpiredSchedules,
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

function mergeSchedules(baseItems, incomingItems) {
  const byUid = new Map();
  for (const item of baseItems || []) {
    const key = item.client_uid || `id-${item.id}`;
    byUid.set(key, item);
  }
  for (const item of incomingItems || []) {
    const key = item.client_uid || `id-${item.id}`;
    byUid.set(key, item);
  }
  return Array.from(byUid.values()).sort(
    (a, b) => new Date(a.next_due_at).getTime() - new Date(b.next_due_at).getTime()
  );
}

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  return <AccountNotifications key={user?.id || 'guest'}>{children}</AccountNotifications>;
}

function AccountNotifications({ children }) {
  const { user, isAuthenticated } = useAuth();
  const userId = user?.id || null;

  const [schedules, setSchedules] = useState(
    () => rollForwardExpiredSchedules(loadLocalSchedules(userId)).items
  );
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
  const [syncSettledTick, setSyncSettledTick] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [dismissedToastMap, setDismissedToastMap] = useState(() => loadDismissedToastMap());

  const schedulesRef = useRef(schedules);
  schedulesRef.current = schedules;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const pushRetryAt = useRef(new Map());
  const syncReadyRef = useRef(!isAuthenticated || !userId);
  const inFlightNotifyKeysRef = useRef(new Set());

  // Persist locally whenever schedules change
  useEffect(() => {
    saveLocalSchedules(schedules, userId);
  }, [schedules, userId]);

  // Reload local cache & sync with backend whenever authenticated user changes
  useEffect(() => {
    const localForUser = loadLocalSchedules(userId);
    const combinedInitial = rollForwardExpiredSchedules(localForUser).items;
    setSchedules(combinedInitial);

    if (!isAuthenticated || !userId) {
      syncReadyRef.current = true;
      setSyncSettledTick((t) => t + 1);
      return;
    }
    syncReadyRef.current = false;

    let cancelled = false;
    setSyncing(true);

    (async () => {
      try {
        // Upload ONLY genuinely unsynced offline changes; otherwise fetch authoritative server schedules
        const unsyncedOnly = combinedInitial.filter((s) => s.id == null || s._dirty);
        const serverList =
          unsyncedOnly.length > 0 ? await syncSchedulesApi(unsyncedOnly) : await fetchSchedulesApi();
        if (!cancelled) {
          const { items: rolledServer } = rollForwardExpiredSchedules(serverList || []);
          setSchedules(rolledServer);
        }
      } catch {
        // Keep rolled-forward local schedules intact during transient cold starts / offline mode
      }

      try {
        const remotePrefs = await fetchNotificationPrefsApi();
        if (!cancelled && remotePrefs) {
          setPrefs(remotePrefs);
          saveLocalPrefs(remotePrefs);
        }
      } catch {}

      if (!cancelled) {
        syncReadyRef.current = true;
        setSyncing(false);
        setSyncSettledTick((t) => t + 1);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userId]);

  const checkDueAndNotify = useCallback(async () => {
    const now = Date.now();
    setNowTick(now);

    const { items: rolledCurrent, changed } = rollForwardExpiredSchedules(schedulesRef.current, now);
    if (changed) {
      schedulesRef.current = rolledCurrent;
      setSchedules(rolledCurrent);
    }

    // Do not fire alerts from stale pre-sync localStorage while initial authenticated sync is still in flight
    if (isAuthenticated && userId && !syncReadyRef.current) {
      return;
    }

    const dueItems = rolledCurrent.filter((item) => isScheduleDue(item, now));
    for (const [key, until] of pushRetryAt.current) {
      if (until <= now) pushRetryAt.current.delete(key);
    }
    if (dueItems.length === 0) return;

    const notifiedIds = [];
    const notifiedUids = [];
    const notifiedKeys = new Set();
    const pushKeys = new Set();

    for (const item of dueItems) {
      const itemKey = item.client_uid || String(item.id);
      const occurrenceKey = `${itemKey}:${item.next_due_at || ''}`;
      if (inFlightNotifyKeysRef.current.has(occurrenceKey)) continue;

      if (canFireBrowserNotification(item, now, prefsRef.current)) {
        inFlightNotifyKeysRef.current.add(occurrenceKey);
        try {
          if (await deliverBrowserReminder(item, now)) {
            notifiedKeys.add(occurrenceKey);
            if (item.id != null) notifiedIds.push(item.id);
            if (item.client_uid) notifiedUids.push(item.client_uid);
          } else if (!pushRetryAt.current.has(occurrenceKey)) {
            pushKeys.add(occurrenceKey);
          }
        } finally {
          inFlightNotifyKeysRef.current.delete(occurrenceKey);
        }
      }
    }

    if (notifiedKeys.size > 0) {
      const notifiedIso = new Date(now).toISOString();
      setSchedules((prev) =>
        prev.map((item) => {
          const itemKey = item.client_uid || String(item.id);
          return notifiedKeys.has(`${itemKey}:${item.next_due_at || ''}`) ? { ...item, last_notified_at: notifiedIso } : item;
        })
      );

      if (isAuthenticated) {
        await markSchedulesNotifiedApi(notifiedIds, notifiedUids).catch(() => {});
      }
    }
    // Push is the alternate channel. The server deduplicates successful deliveries.
    if (pushKeys.size && isAuthenticated && prefsRef.current?.ntfy_topic && prefsRef.current?.push_enabled) {
      for (const key of pushKeys) pushRetryAt.current.set(key, now + 60000);
      try {
        await dispatchDuePushApi();
        // Counts alone cannot identify which push succeeded. Only apply confirmed
        // delivery times to the exact occurrence, preserving unrelated local edits.
        const remote = await fetchSchedulesApi();
        const delivered = new Map(remote.filter(item => item.last_notified_at &&
          Date.parse(item.last_notified_at) >= Date.parse(item.next_due_at))
          .map(item => [item.id, item]));
        if (delivered.size) {
          setSchedules(prev => prev.map(item => {
            const match = delivered.get(item.id);
            return match && Date.parse(match.next_due_at) === Date.parse(item.next_due_at)
              ? { ...item, last_notified_at: match.last_notified_at } : item;
          }));
        }
      } catch {
        // A later heartbeat can retry an unconfirmed occurrence.
      }
    }
  }, [isAuthenticated, userId]);

  // Run a fresh due check once initial sync settles
  useEffect(() => {
    if (syncSettledTick > 0) {
      checkDueAndNotify();
    }
  }, [syncSettledTick, checkDueAndNotify]);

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
      const memberId = getActiveFamilyMember(user).id;
      if (input.meta?.planId && input.meta.memberId !== memberId) throw Error('Profile changed');
      const normalized = normalizeScheduleInput({ ...input, meta: { ...input.meta, memberId } });
      if (memberId !== 'self') normalized.client_uid += '-' + memberId;
      clearScheduleCooldown(normalized);
      setDismissedToastMap((prev) => {
        const copy = { ...prev };
        delete copy[normalized.client_uid];
        return copy;
      });

      const localEntry = isAuthenticated ? normalized : { ...normalized, _dirty: true };
      setSchedules((prev) => mergeSchedules(prev, [localEntry]));

      if (isAuthenticated) {
        try {
          const created = await createScheduleApi(normalized);
          if (created) {
            setSchedules((prev) => mergeSchedules(prev, [created]));
            return created;
          }
        } catch {
          // Mark dirty so local copy syncs cleanly next mount
          setSchedules((prev) =>
            prev.map((item) =>
              item.client_uid === normalized.client_uid ? { ...item, _dirty: true } : item
            )
          );
        }
      }
      return localEntry;
    },
    [isAuthenticated, user]
  );

  const updateReminder = useCallback(
    async (idOrUid, patch) => {
      let targetServerId = null;
      let resolvedPatch = { ...patch };
      setSchedules((prev) =>
        prev.map((item) => {
          if (!matchKey(item, idOrUid)) return item;
          targetServerId = item.id;
          clearScheduleCooldown(item);
          const nextTime = patch.time_of_day !== undefined ? patch.time_of_day : item.time_of_day;
          const nextKind = patch.schedule_kind || item.schedule_kind;
          const isResumingExpired =
            patch.status === 'active' &&
            item.status !== 'active' &&
            patch.next_due_at === undefined &&
            patch.time_of_day === undefined &&
            patch.delay_minutes === undefined &&
            !isScheduleDue(item) &&
            new Date(item.next_due_at).getTime() <= Date.now();
          const recomputedDue =
            patch.next_due_at ||
            (patch.time_of_day !== undefined || patch.delay_minutes !== undefined || isResumingExpired
              ? computeNextDueIso({
                  scheduleKind: nextKind,
                  timeOfDay: nextTime,
                  delayMinutes: patch.delay_minutes,
                })
              : item.next_due_at);
          if (isResumingExpired) {
            resolvedPatch = { ...resolvedPatch, next_due_at: recomputedDue };
          }
          return {
            ...item,
            ...resolvedPatch,
            time_of_day: nextTime,
            schedule_kind: nextKind,
            next_due_at: recomputedDue,
            _dirty: !isAuthenticated || !item.id,
          };
        })
      );

      if (isAuthenticated && targetServerId) {
        try {
          const updated = await updateScheduleApi(targetServerId, resolvedPatch);
          if (updated) {
            setSchedules((prev) => mergeSchedules(prev, [updated]));
            return updated;
          }
        } catch {
          setSchedules((prev) =>
            prev.map((item) => (matchKey(item, idOrUid) ? { ...item, _dirty: true } : item))
          );
        }
      }
      return null;
    },
    [isAuthenticated]
  );

  const removeReminder = useCallback(
    async (idOrUid) => {
      const item = schedulesRef.current.find(entry => matchKey(entry, idOrUid));
      if (!item) return true;
      if (isAuthenticated && item.id) {
        try {
          await deleteScheduleApi(item.id);
        } catch (error) {
          if (error.response?.status !== 404) return false;
        }
      }
      clearScheduleCooldown(item);
      setSchedules(prev => prev.filter(entry => !matchKey(entry, idOrUid)));
      return true;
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
          const itemKey = item.client_uid || String(item.id);
          setDismissedToastMap((dPrev) => {
            if (!dPrev[itemKey]) return dPrev;
            const copy = { ...dPrev };
            delete copy[itemKey];
            return copy;
          });
          const nowIso = new Date().toISOString();

          if (action === 'snooze') {
            return {
              ...item,
              status: 'active',
              last_acked_at: nowIso,
              last_notified_at: null,
              next_due_at: new Date(Date.now() + snoozeMinutes * 60 * 1000).toISOString(),
              _dirty: !isAuthenticated || !item.id,
            };
          }
          if (action === 'dismiss') {
            return { ...item, status: 'dismissed', last_acked_at: nowIso, _dirty: !isAuthenticated || !item.id };
          }
          if (item.schedule_kind === 'daily' && (action === 'taken' || action === 'done')) {
            return {
              ...item,
              status: 'active',
              last_acked_at: nowIso,
              last_notified_at: null,
              next_due_at: computeNextDueIso({
                scheduleKind: 'daily',
                timeOfDay: item.time_of_day,
                forceTomorrow: true,
              }),
              _dirty: !isAuthenticated || !item.id,
            };
          }
          return { ...item, status: 'completed', last_acked_at: nowIso, _dirty: !isAuthenticated || !item.id };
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
        } catch {
          setSchedules((prev) =>
            prev.map((item) => (matchKey(item, idOrUid) ? { ...item, _dirty: true } : item))
          );
        }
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

  // Also process URL query acknowledgements (?ack=...&ackAction=...) after initial sync settles
  useEffect(() => {
    if (isAuthenticated && syncSettledTick === 0) return;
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
  }, [acknowledgeReminder, isAuthenticated, syncSettledTick]);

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

  const [memberId, setMemberId] = useState(() => getActiveFamilyMember(user).id);
  useEffect(() => {
    const refresh = () => setMemberId(getActiveFamilyMember(user).id);
    window.addEventListener('sj-member', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('sj-member', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [user]);
  const memberSchedules = useMemo(() => schedules.filter(s => (s.meta?.memberId ?? 'self') === memberId), [schedules, memberId]);
  const dueAlerts = useMemo(
    () => memberSchedules.filter((item) => isScheduleDue(item, nowTick)),
    [memberSchedules, nowTick]
  );

  const visibleDueToasts = useMemo(
    () =>
      dueAlerts.filter((item) => {
        const key = item.client_uid || String(item.id);
        const dismissedDueAt = dismissedToastMap[key];
        return !(dismissedDueAt && dismissedDueAt === item.next_due_at);
      }),
    [dueAlerts, dismissedToastMap]
  );

  const snoozeToastLocally = useCallback((item) => {
    const key = item.client_uid || String(item.id);
    recordDismissedToast(item);
    setDismissedToastMap((prev) => ({
      ...prev,
      [key]: item.next_due_at || String(Date.now()),
    }));
  }, []);

  // The appointment API has already committed these changes on the server.
  const reconcileVisit = useCallback((row, next) => {
    const member = row.member || 'self'
    const key = row.id + (member === 'self' ? '' : '-' + member)
    setSchedules(items => items.flatMap(item => {
      if (!['clinic-'+key, 'visit-'+key].includes(item.client_uid) || item.status !== 'active' ||
          (item.meta?.memberId || 'self') !== member || item.schedule_kind !== 'once') return [item]
      if (!next) return []
      if (Date.parse(next) === Date.parse(item.next_due_at)) return [item]
      return [{...item, next_due_at:next, last_notified_at:null, last_acked_at:null}]
    }))
  }, [])

  const value = {
    reconcileVisit,
    schedules: memberSchedules,
    familySchedules: schedules,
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
