/**
 * Sanjeevani Proactive Follow-Up Recovery Store
 * Schedules, tracks, and escalates post-consultation health check-ins
 * at user-chosen delays or exact timestamps.
 */

function storageKey() {
  const user = JSON.parse(localStorage.getItem('sanjeevani_user_profile') || 'null')
  const member = user?.id && localStorage.getItem('sanjeevani_active_family_member_u_' + user.id)
  return 'sanjeevani_followups/' + (user?.id || 'guest') + '/' + (member || 'self')
}

export function scheduleFollowUp({
  conversationId,
  condition = 'Lakshan',
  tier = 'Green',
  patientName = 'Self',
  scope = null,
  hours = 24,
  delayMinutes = null,
  dueAt = null,
  queryText = '',
  clientUid = null,
}) {
  try {
    const scheduledAt = Date.now();
    let computedDueAt;
    if (dueAt) {
      computedDueAt = typeof dueAt === 'number' ? dueAt : new Date(dueAt).getTime();
    } else if (delayMinutes != null) {
      computedDueAt = scheduledAt + Math.max(1, Number(delayMinutes)) * 60 * 1000;
    } else {
      computedDueAt = scheduledAt + Math.max(0.05, Number(hours) || 24) * 60 * 60 * 1000;
    }

    const followUp = {
      id: clientUid || `fu-${Date.now()}`,
      conversationId,
      condition,
      tier,
      patientName,
      scope,
      queryText: (queryText || '').slice(0, 180),
      scheduledAt,
      dueAt: Number.isFinite(computedDueAt) ? computedDueAt : scheduledAt + 24 * 60 * 60 * 1000,
      status: 'pending', // 'pending' | 'better' | 'same' | 'worsened' | 'resolved' | 'dismissed'
    };

    const existing = getAllFollowUps().filter((f) => f.id !== followUp.id);
    localStorage.setItem(storageKey(), JSON.stringify([followUp, ...existing].slice(0, 10)));
    return followUp;
  } catch (e) {
    console.warn('Failed scheduling follow-up:', e);
    return null;
  }
}

export function getAllFollowUps() {
  try {
    const saved = localStorage.getItem(storageKey());
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export function getPendingFollowUp(includeUpcoming = false) {
  try {
    const followups = getAllFollowUps();
    const now = Date.now();
    return (
      followups.find(
        (f) => f.status === 'pending' && (includeUpcoming || !f.dueAt || Number(f.dueAt) <= now)
      ) || null
    );
  } catch {
    return null;
  }
}

export function updateFollowUpStatus(id, outcome) {
  try {
    const all = getAllFollowUps();
    const updated = all.map((f) => {
      if (f.id === id) {
        return { ...f, status: outcome, completedAt: Date.now() };
      }
      return f;
    });
    localStorage.setItem(storageKey(), JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export function getWorsenedFollowUps() {
  try {
    const all = getAllFollowUps();
    return all.filter((f) => f.status === 'worsened');
  } catch {
    return [];
  }
}

export function markFollowUpHandled(id) {
  return updateFollowUpStatus(id, 'resolved');
}
