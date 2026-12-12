import assert from 'node:assert/strict';

// Minimal localStorage stub for Node unit tests
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const {
  DAILY_DUE_GRACE_MS,
  ONCE_DUE_GRACE_MS,
  canFireBrowserNotification,
  clearScheduleCooldown,
  computeNextDueIso,
  isScheduleDue,
  isWithinQuietHours,
  recordScheduleFired,
  rollForwardExpiredSchedules,
} = await import('../src/lib/notificationEngine.js');

// 1. A 10:00 AM daily task must NOT be due when opening the app hours later (e.g., 7:53 PM)
const nowEvening = new Date(2026, 11, 12, 19, 53, 0, 0).getTime();
const morningDue = new Date(2026, 11, 12, 10, 0, 0, 0).toISOString();
const staleMorningTask = {
  id: 1,
  client_uid: 'med-10am',
  category: 'medicine',
  schedule_kind: 'daily',
  time_of_day: '10:00',
  next_due_at: morningDue,
  status: 'active',
};
assert.equal(isScheduleDue(staleMorningTask, nowEvening), false);
assert.equal(canFireBrowserNotification(staleMorningTask, nowEvening), false);

// Rolling forward moves missed 10:00 AM task to tomorrow 10:00 AM
const { items: rolled, changed } = rollForwardExpiredSchedules([staleMorningTask], nowEvening);
assert.equal(changed, true);
const rolledDate = new Date(rolled[0].next_due_at);
assert.equal(rolledDate.getHours(), 10);
assert.equal(rolledDate.getMinutes(), 0);
assert.equal(rolledDate.getDate(), 13);
assert.equal(isScheduleDue(rolled[0], nowEvening), false);

// 2. Inside the 30-min active window (e.g. 10:05 AM), it fires ONCE and never again on reopen
const nowMorningWindow = new Date(2026, 11, 12, 10, 5, 0, 0).getTime();
assert.equal(isScheduleDue(staleMorningTask, nowMorningWindow), true);
assert.equal(canFireBrowserNotification(staleMorningTask, nowMorningWindow), true);

recordScheduleFired(staleMorningTask, nowMorningWindow);
// Even 25 mins later (within grace window), same occurrence must NOT fire again on reopen
const nowMorningReopen = new Date(2026, 11, 12, 10, 25, 0, 0).getTime();
assert.equal(canFireBrowserNotification(staleMorningTask, nowMorningReopen), false);

// 3. Server last_notified_at >= next_due_at blocks duplicate notification on a fresh browser/device
globalThis.localStorage.clear();
const notifiedOnAnotherDevice = {
  ...staleMorningTask,
  last_notified_at: new Date(2026, 11, 12, 10, 2, 0, 0).toISOString(),
};
assert.equal(canFireBrowserNotification(notifiedOnAnotherDevice, nowMorningReopen), false);

// 4. Snoozing advances next_due_at and clears cooldown so snoozed time fires once
clearScheduleCooldown(staleMorningTask);
const snoozedDue = new Date(2026, 11, 12, 10, 35, 0, 0).toISOString();
const snoozedTask = { ...notifiedOnAnotherDevice, next_due_at: snoozedDue };
assert.equal(canFireBrowserNotification(snoozedTask, new Date(2026, 11, 12, 10, 36, 0, 0).getTime()), true);

// 5. One-time follow-ups respect ONCE_DUE_GRACE_MS and never fire outside window
const veryOldOnce = {
  id: 2,
  client_uid: 'fu-old',
  category: 'followup',
  schedule_kind: 'once',
  next_due_at: new Date(nowEvening - ONCE_DUE_GRACE_MS - 60_000).toISOString(),
  status: 'active',
};
assert.equal(isScheduleDue(veryOldOnce, nowEvening), false);

// 6. Quiet hours check (overnight & same-day)
assert.equal(
  isWithinQuietHours({ quiet_start: '22:00', quiet_end: '07:00' }, new Date(2026, 11, 12, 23, 15, 0).getTime()),
  true
);
assert.equal(
  isWithinQuietHours({ quiet_start: '22:00', quiet_end: '07:00' }, new Date(2026, 11, 12, 10, 15, 0).getTime()),
  false
);

// 7. computeNextDueIso rejects expired explicit daily next_due_at and rolls to next valid slot
const recomputed = computeNextDueIso({
  scheduleKind: 'daily',
  timeOfDay: '10:00',
  explicitDueAt: morningDue,
  nowMs: nowEvening,
});
assert.equal(new Date(recomputed).getDate(), 13);
assert.equal(DAILY_DUE_GRACE_MS, 30 * 60 * 1000);

console.log('All notificationEngine tests passed!');
