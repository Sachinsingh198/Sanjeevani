import { fetchDailyWellnessState, postDailyWellnessCheckin } from '../api/authClient';

export const WELLNESS_UPDATED_EVENT = 'sanjeevani:wellness-updated';
const STORAGE_PREFIX = 'sanjeevani_daily_wellness_v2_';
const LEGACY_STATS_KEY = 'sanjeevani_wellness_stats';

const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES_HI = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DAILY_BLESSING_FALLBACKS = {
  morning: [
    {
      quote: 'Har subah pahaadon par nayi kiran ke saath nayi shakti aur aasha laati hai.',
      author: 'Sanjeevani Saathi • Morning',
      action: 'Aaj 5 minute khuli subah ki hawa me gehri saans lein aur ek gilaas gunguna paani piyein.',
    },
    {
      quote: 'Shant man aur surya ki pehli dhoop se din ki shuruat sabse badi aushadhi hai.',
      author: 'Himalayan Dinacharya',
      action: 'Subah thodi der dhoop me baithkar apne pasandeeda gunguni chai ya kadhe ka anand lein.',
    },
  ],
  afternoon: [
    {
      quote: 'Aap akele bilkul nahi hain — pahaadon ki shanti aur hamara sneh hamesha aapke saath hai.',
      author: 'Sanjeevani Saathi • Afternoon',
      action: 'Dopahar ke bhojan ke baad 10 minute aaram karein aur thoda paani zaroor piyein.',
    },
    {
      quote: 'Din ke madhya me thoda rukkar saans lena man aur sharir dono ko taro-taaza karta hai.',
      author: 'Himalayan Wisdom',
      action: 'Aaj kisi purane dost ya parivar ke sadasya ko Namaste kehkar unka haal poochhein.',
    },
  ],
  evening: [
    {
      quote: 'Man jab shaant hota hai, toh dhalti shaam ke har pal me eeshwar ka aashirwaad mehsus hota hai.',
      author: 'Sanjeevani Saathi • Evening',
      action: 'Shaam ko 3 minute Bhramari ya Anulom-Vilom karke din bhar ki thakan door karein.',
    },
    {
      quote: 'Jaise Mandakini dhire-dhire apni dhara me behti hai, aap bhi din ki chintayein shaam ki hawa me chhod dein.',
      author: 'Mandakini Sandhya Vani',
      action: 'Ek cup adrak-tulsi chai ya halki sangeet ke saath shaam ka shant samay bitayein.',
    },
  ],
  night: [
    {
      quote: 'Raat ka aasmaan aur pahaadi hawa aapko gehri, sukhad aur surakshit neend dene ke liye hai.',
      author: 'Sanjeevani Saathi • Night',
      action: 'Sone se pehle halka gunguna paani ya haldi doodh lein aur mobile door rakhkar vishram karein.',
    },
    {
      quote: 'Aaj jo bhi aapne kiya woh kaafi hai — ab man ko vishram aur aabhar ka uphar dein.',
      author: 'Himalayan Night Sanctuary',
      action: 'Aankhein band karke 4-7-8 shaant shwas lein: sab theek hai, aap surakshit hain.',
    },
  ],
};

let pendingCheckinSeq = 0;

export const getLocalDateKey = (input = new Date()) => {
  if (typeof input === 'string' && ISO_DATE_RE.test(input.trim())) {
    return input.trim();
  }
  const dateObj = input instanceof Date ? input : new Date(input);
  const safe = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, '0');
  const d = String(safe.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const parseLocalDateKey = (dateKey) => {
  const safeKey = getLocalDateKey(dateKey);
  const [y, m, d] = safeKey.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const shiftLocalDateKey = (dateKey, deltaDays) => {
  const base = parseLocalDateKey(dateKey);
  base.setDate(base.getDate() + deltaDays);
  return getLocalDateKey(base);
};

export const getTimeSlotInfo = (input = new Date()) => {
  const hour =
    typeof input === 'number' && Number.isFinite(input)
      ? ((Math.floor(input) % 24) + 24) % 24
      : (input instanceof Date ? input : new Date()).getHours();

  if (hour >= 5 && hour < 12) {
    return {
      slot: 'morning',
      hour,
      labelEn: 'Morning',
      labelHi: 'प्रातः काल',
      badgeEn: 'Morning Vitality',
      badgeHi: 'प्रातः अभ्यास',
      recommendedJourneyId: 'morning-vitality',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      slot: 'afternoon',
      hour,
      labelEn: 'Afternoon',
      labelHi: 'दोपहर',
      badgeEn: 'Midday Reset',
      badgeHi: 'दोपहर संजीवनी',
      recommendedJourneyId: 'joint-relief',
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      slot: 'evening',
      hour,
      labelEn: 'Evening',
      labelHi: 'संध्या काल',
      badgeEn: 'Evening Unwind',
      badgeHi: 'संध्या विश्राम',
      recommendedJourneyId: 'evening-nidra',
    };
  }
  return {
    slot: 'night',
    hour,
    labelEn: 'Night',
    labelHi: 'रात्रि विश्राम',
    badgeEn: 'Night Nidra',
    badgeHi: 'रात्रि विश्राम',
    recommendedJourneyId: 'evening-nidra',
  };
};

export const getDailyThoughtFallback = (now = new Date()) => {
  const dateKey = getLocalDateKey(now);
  const slotInfo = getTimeSlotInfo(now);
  const pool = DAILY_BLESSING_FALLBACKS[slotInfo.slot] || DAILY_BLESSING_FALLBACKS.morning;
  const seedStr = `${dateKey}:${slotInfo.slot}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return {
    thought: pool[hash % pool.length],
    date: dateKey,
    time_slot: slotInfo.slot,
  };
};

export const isLegacyDummyStats = (raw) => {
  if (!raw || typeof raw !== 'object') return false;
  if (raw.version >= 2 && typeof raw.date === 'string' && ISO_DATE_RE.test(raw.date)) {
    return false;
  }
  // Old deployed frontend hardcoded static fake numbers without version/date/activeDates
  if (!raw.version && !raw.date && !Array.isArray(raw.activeDates)) {
    if (
      raw.streakDays === 4 &&
      (raw.waterGlassesToday === 3 ||
        raw.breathCyclesToday === 24 ||
        raw.mindfulMinutesToday === 8 ||
        raw.asanasCompletedToday === 2)
    ) {
      return true;
    }
    if (raw.streakDays === 4) {
      return true;
    }
  }
  return false;
};

const toNonNegInt = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.floor(num);
};

export const computeStreakDays = (activeDates = [], todayKey = getLocalDateKey()) => {
  const safeSet = new Set(
    (Array.isArray(activeDates) ? activeDates : []).filter(
      (d) => typeof d === 'string' && ISO_DATE_RE.test(d),
    ),
  );
  if (safeSet.size === 0) return 0;

  let cursor = null;
  if (safeSet.has(todayKey)) {
    cursor = todayKey;
  } else {
    const yesterdayKey = shiftLocalDateKey(todayKey, -1);
    if (safeSet.has(yesterdayKey)) {
      cursor = yesterdayKey;
    }
  }
  if (!cursor) return 0;

  let streak = 0;
  while (safeSet.has(cursor) && streak < 3650) {
    streak += 1;
    cursor = shiftLocalDateKey(cursor, -1);
  }
  return streak;
};

export const buildLast7Days = (
  dailyHistory = {},
  activeDates = [],
  todayKey = getLocalDateKey(),
) => {
  const activeSet = new Set(
    (Array.isArray(activeDates) ? activeDates : []).filter(
      (d) => typeof d === 'string' && ISO_DATE_RE.test(d),
    ),
  );
  const days = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dateKey = shiftLocalDateKey(todayKey, offset);
    const dateObj = parseLocalDateKey(dateKey);
    const dayIdx = dateObj.getDay();
    const rec = (dailyHistory && dailyHistory[dateKey]) || {};
    const minutes = toNonNegInt(rec.minutes);
    const breathCycles = toNonNegInt(rec.breathCycles);
    const asanas = toNonNegInt(rec.asanas);
    const waterGlasses = toNonNegInt(rec.waterGlasses);
    const sessions = toNonNegInt(rec.sessions);
    const remediesDone = toNonNegInt(rec.remediesDone);
    const hasActivity =
      activeSet.has(dateKey) ||
      minutes > 0 ||
      breathCycles > 0 ||
      asanas > 0 ||
      waterGlasses > 0 ||
      sessions > 0 ||
      remediesDone > 0;

    days.push({
      date: dateKey,
      dayShortEn: DAY_NAMES_EN[dayIdx],
      dayShortHi: DAY_NAMES_HI[dayIdx],
      dayNum: dateObj.getDate(),
      isToday: dateKey === todayKey,
      active: hasActivity,
      minutes,
      breathCycles,
      asanas,
      waterGlasses,
      sessions,
      remediesDone,
    });
  }
  return days;
};

export const normalizeRemediesForToday = (remedies, todayKey = getLocalDateKey()) => {
  if (!Array.isArray(remedies)) return null;
  return remedies.map((rem) => {
    if (!rem || typeof rem !== 'object') return rem;
    const isCompletedToday = Boolean(rem.completed) && rem.completedDate === todayKey;
    return {
      ...rem,
      completed: isCompletedToday,
      completedDate: isCompletedToday ? todayKey : null,
    };
  });
};

export const remedyMatchesCurrentSlot = (timingText = '', hourInput = new Date().getHours()) => {
  const text = String(timingText || '').toLowerCase();
  const { slot } = getTimeSlotInfo(hourInput);

  if (
    text.includes('daily') ||
    text.includes('anytime') ||
    text.includes('कभी') ||
    text.includes('दिन भर')
  ) {
    return true;
  }

  const isMorning =
    text.includes('morning') ||
    text.includes('breakfast') ||
    text.includes('सुबह') ||
    text.includes('प्रात') ||
    text.includes('खाली पेट') ||
    /\bam\b/.test(text);
  const isAfternoon =
    text.includes('afternoon') ||
    text.includes('lunch') ||
    text.includes('midday') ||
    text.includes('दोपहर');
  const isEvening =
    text.includes('evening') ||
    text.includes('dinner') ||
    text.includes('शाम') ||
    text.includes('संध्या');
  const isNight =
    text.includes('night') ||
    text.includes('bedtime') ||
    text.includes('sleep') ||
    text.includes('रात') ||
    text.includes('रात्रि') ||
    text.includes('सोने');

  if (slot === 'morning') return isMorning;
  if (slot === 'afternoon') return isAfternoon;
  if (slot === 'evening') return isEvening;
  if (slot === 'night') return isNight;
  return false;
};

export const createEmptyDailyState = (todayKey = getLocalDateKey()) => ({
  version: 2,
  date: todayKey,
  mindfulMinutesToday: 0,
  asanasCompletedToday: 0,
  breathCyclesToday: 0,
  waterGlassesToday: 0,
  totalSessions: 0,
  streakDays: 0,
  activeDates: [],
  dailyHistory: {},
  moodLogs: {},
  last7Days: buildLast7Days({}, [], todayKey),
  todayMood: null,
  dailyRemedies: null,
  remediesDoneToday: 0,
  updatedAt: null,
});

const sanitizeHistoryEntry = (rec = {}) => ({
  minutes: toNonNegInt(rec.minutes),
  asanas: toNonNegInt(rec.asanas),
  breathCycles: toNonNegInt(rec.breathCycles),
  waterGlasses: toNonNegInt(rec.waterGlasses),
  sessions: toNonNegInt(rec.sessions),
  remediesDone: toNonNegInt(rec.remediesDone),
});

const hasSnapshotActivity = (rec) =>
  Boolean(
    rec &&
      (rec.minutes > 0 ||
        rec.asanas > 0 ||
        rec.breathCycles > 0 ||
        rec.waterGlasses > 0 ||
        rec.sessions > 0 ||
        rec.remediesDone > 0),
  );

export const rolloverDailyState = (rawState, todayKeyInput = getLocalDateKey()) => {
  const todayKey = getLocalDateKey(todayKeyInput);
  if (!rawState || typeof rawState !== 'object' || isLegacyDummyStats(rawState)) {
    return createEmptyDailyState(todayKey);
  }

  const prevDate =
    typeof rawState.date === 'string' && ISO_DATE_RE.test(rawState.date) ? rawState.date : todayKey;

  const dailyHistory = {};
  if (rawState.dailyHistory && typeof rawState.dailyHistory === 'object') {
    for (const [k, v] of Object.entries(rawState.dailyHistory)) {
      if (ISO_DATE_RE.test(k) && v && typeof v === 'object') {
        dailyHistory[k] = sanitizeHistoryEntry(v);
      }
    }
  }

  // Hydrate history entries from last7Days if server returned compact object without full dailyHistory
  if (Array.isArray(rawState.last7Days)) {
    for (const item of rawState.last7Days) {
      if (item && ISO_DATE_RE.test(item.date)) {
        const existing = dailyHistory[item.date];
        const candidate = sanitizeHistoryEntry(item);
        if (!existing || hasSnapshotActivity(candidate)) {
          dailyHistory[item.date] = existing
            ? {
                minutes: Math.max(existing.minutes, candidate.minutes),
                asanas: Math.max(existing.asanas, candidate.asanas),
                breathCycles: Math.max(existing.breathCycles, candidate.breathCycles),
                waterGlasses: Math.max(existing.waterGlasses, candidate.waterGlasses),
                sessions: Math.max(existing.sessions, candidate.sessions),
                remediesDone: Math.max(existing.remediesDone, candidate.remediesDone),
              }
            : candidate;
        }
      }
    }
  }

  const activeSet = new Set(
    (Array.isArray(rawState.activeDates) ? rawState.activeDates : []).filter(
      (d) => typeof d === 'string' && ISO_DATE_RE.test(d),
    ),
  );

  const moodLogs = {};
  if (rawState.moodLogs && typeof rawState.moodLogs === 'object') {
    for (const [k, v] of Object.entries(rawState.moodLogs)) {
      if (ISO_DATE_RE.test(k) && typeof v === 'string' && v.trim()) {
        moodLogs[k] = v.trim();
      }
    }
  }
  if (typeof rawState.todayMood === 'string' && rawState.todayMood.trim() && !moodLogs[prevDate]) {
    moodLogs[prevDate] = rawState.todayMood.trim();
  }

  let mindfulMinutesToday = toNonNegInt(rawState.mindfulMinutesToday);
  let asanasCompletedToday = toNonNegInt(rawState.asanasCompletedToday);
  let breathCyclesToday = toNonNegInt(rawState.breathCyclesToday);
  let waterGlassesToday = Math.min(20, toNonNegInt(rawState.waterGlassesToday));
  let remediesDoneToday = toNonNegInt(rawState.remediesDoneToday);
  const totalSessions = toNonNegInt(rawState.totalSessions);

  const prevSnapshot = {
    minutes: mindfulMinutesToday,
    asanas: asanasCompletedToday,
    breathCycles: breathCyclesToday,
    waterGlasses: waterGlassesToday,
    sessions: toNonNegInt(dailyHistory[prevDate]?.sessions),
    remediesDone: remediesDoneToday,
  };

  if (prevDate !== todayKey) {
    if (hasSnapshotActivity(prevSnapshot)) {
      dailyHistory[prevDate] = prevSnapshot;
      activeSet.add(prevDate);
    }
    const todayRec = dailyHistory[todayKey] || {};
    mindfulMinutesToday = toNonNegInt(todayRec.minutes);
    asanasCompletedToday = toNonNegInt(todayRec.asanas);
    breathCyclesToday = toNonNegInt(todayRec.breathCycles);
    waterGlassesToday = toNonNegInt(todayRec.waterGlasses);
    remediesDoneToday = toNonNegInt(todayRec.remediesDone);
  } else {
    const todayRec = {
      minutes: Math.max(mindfulMinutesToday, toNonNegInt(dailyHistory[todayKey]?.minutes)),
      asanas: Math.max(asanasCompletedToday, toNonNegInt(dailyHistory[todayKey]?.asanas)),
      breathCycles: Math.max(breathCyclesToday, toNonNegInt(dailyHistory[todayKey]?.breathCycles)),
      waterGlasses: waterGlassesToday,
      sessions: toNonNegInt(dailyHistory[todayKey]?.sessions),
      remediesDone: Math.max(remediesDoneToday, toNonNegInt(dailyHistory[todayKey]?.remediesDone)),
    };
    if (hasSnapshotActivity(todayRec) || moodLogs[todayKey]) {
      dailyHistory[todayKey] = todayRec;
      if (hasSnapshotActivity(todayRec)) {
        activeSet.add(todayKey);
      }
    }
  }

  // Prune history older than 90 days to keep localStorage bounded
  const cutoffKey = shiftLocalDateKey(todayKey, -90);
  const boundedHistory = {};
  for (const [k, v] of Object.entries(dailyHistory)) {
    if (k >= cutoffKey && k <= todayKey) {
      boundedHistory[k] = v;
    }
  }
  const boundedActiveDates = Array.from(activeSet)
    .filter((d) => d >= cutoffKey && d <= todayKey)
    .sort()
    .slice(-90);
  const boundedMoodLogs = {};
  for (const [k, v] of Object.entries(moodLogs)) {
    if (k >= cutoffKey && k <= todayKey) {
      boundedMoodLogs[k] = v;
    }
  }

  const normalizedRemedies = normalizeRemediesForToday(rawState.dailyRemedies, todayKey);
  const effectiveRemediesDone = normalizedRemedies
    ? normalizedRemedies.filter((r) => Boolean(r?.completed)).length
    : remediesDoneToday;

  const streakDays = computeStreakDays(boundedActiveDates, todayKey);
  const last7Days = buildLast7Days(boundedHistory, boundedActiveDates, todayKey);

  return {
    version: 2,
    date: todayKey,
    mindfulMinutesToday,
    asanasCompletedToday,
    breathCyclesToday,
    waterGlassesToday,
    totalSessions,
    streakDays,
    activeDates: boundedActiveDates,
    dailyHistory: boundedHistory,
    moodLogs: boundedMoodLogs,
    last7Days,
    todayMood: boundedMoodLogs[todayKey] || null,
    dailyRemedies: normalizedRemedies,
    remediesDoneToday: effectiveRemediesDone,
    updatedAt: rawState.updatedAt || null,
  };
};

const getStorageKey = (userId) => `${STORAGE_PREFIX}${userId || 'guest'}`;

export const emitWellnessUpdated = (state) => {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(WELLNESS_UPDATED_EVENT, { detail: state }));
  }
};

const purgeLegacyDummyCache = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(LEGACY_STATS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (isLegacyDummyStats(parsed)) {
      localStorage.removeItem(LEGACY_STATS_KEY);
    }
  } catch {
    try {
      localStorage.removeItem(LEGACY_STATS_KEY);
    } catch {}
  }
};

export const saveDailyWellnessState = (userId, state, emit = true) => {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
      // Also mirror sanitized summary to legacy key only with v2 marker so nothing reads stale dummy data
      localStorage.setItem(
        LEGACY_STATS_KEY,
        JSON.stringify({
          version: 2,
          userId: userId || 'guest',
          date: state.date,
          mindfulMinutesToday: state.mindfulMinutesToday,
          asanasCompletedToday: state.asanasCompletedToday,
          breathCyclesToday: state.breathCyclesToday,
          waterGlassesToday: state.waterGlassesToday,
          totalSessions: state.totalSessions,
          streakDays: state.streakDays,
        }),
      );
    } catch {}
  }
  if (emit) emitWellnessUpdated(state);
  return state;
};

export const loadDailyWellnessState = (userId, now = new Date()) => {
  const todayKey = getLocalDateKey(now);
  purgeLegacyDummyCache();

  if (typeof localStorage === 'undefined') {
    return createEmptyDailyState(todayKey);
  }

  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) {
      return createEmptyDailyState(todayKey);
    }
    const parsed = JSON.parse(raw);
    const rolled = rolloverDailyState(parsed, todayKey);
    if (parsed?.date !== rolled.date) {
      saveDailyWellnessState(userId, rolled, false);
    }
    return rolled;
  } catch {
    return createEmptyDailyState(todayKey);
  }
};

export const syncDailyStateFromServer = async (userId, now = new Date()) => {
  const todayKey = getLocalDateKey(now);
  if (!userId) {
    return loadDailyWellnessState(null, now);
  }
  const started = pendingCheckinSeq;
  const serverState = await fetchDailyWellnessState(todayKey);
  if (started !== pendingCheckinSeq || serverState?.date !== todayKey || !Number.isFinite(serverState.totalSessions)) {
    return loadDailyWellnessState(userId, now);
  }
  const normalized = rolloverDailyState({ ...serverState, version: 2 }, todayKey);
  return saveDailyWellnessState(userId, normalized, true);
};

export const recordDailyWellnessAction = async (userId, payload = {}, now = new Date()) => {
  const todayKey = getLocalDateKey(now);
  const current = loadDailyWellnessState(userId, now);

  const deltaMinutes = toNonNegInt(payload.delta_minutes);
  const deltaAsanas = toNonNegInt(payload.delta_asanas);
  const deltaBreaths = toNonNegInt(payload.delta_breaths);
  const deltaSessions = toNonNegInt(payload.delta_sessions);

  const nextMinutes = current.mindfulMinutesToday + deltaMinutes;
  const nextAsanas = current.asanasCompletedToday + deltaAsanas;
  const nextBreaths = current.breathCyclesToday + deltaBreaths;
  const nextWater =
    payload.water_glasses !== undefined && payload.water_glasses !== null
      ? Math.max(0, Math.min(20, toNonNegInt(payload.water_glasses)))
      : current.waterGlassesToday;
  const nextSessions = current.totalSessions + deltaSessions;

  const prevTodayHist = current.dailyHistory?.[todayKey] || {};
  const nextTodaySessions = toNonNegInt(prevTodayHist.sessions) + deltaSessions;

  const nextMoodLogs = { ...(current.moodLogs || {}) };
  if (typeof payload.mood === 'string' && payload.mood.trim()) {
    nextMoodLogs[todayKey] = payload.mood.trim();
  }

  let nextRemedies = current.dailyRemedies;
  let nextRemediesDone = current.remediesDoneToday;
  if (Array.isArray(payload.daily_remedies)) {
    nextRemedies = normalizeRemediesForToday(payload.daily_remedies, todayKey);
    nextRemediesDone = nextRemedies.filter((r) => Boolean(r?.completed)).length;
  } else if (payload.remedy_id && typeof payload.remedy_completed === 'boolean') {
    if (Array.isArray(nextRemedies)) {
      nextRemedies = nextRemedies.map((r) =>
        r.id === payload.remedy_id
          ? {
              ...r,
              completed: payload.remedy_completed,
              completedDate: payload.remedy_completed ? todayKey : null,
            }
          : r,
      );
      nextRemediesDone = nextRemedies.filter((r) => Boolean(r?.completed)).length;
    } else if (payload.remedy_completed) {
      nextRemediesDone += 1;
    }
  } else if (typeof payload.remedies_done_today === 'number') {
    nextRemediesDone = toNonNegInt(payload.remedies_done_today);
  }

  const todayRec = {
    minutes: nextMinutes,
    asanas: nextAsanas,
    breathCycles: nextBreaths,
    waterGlasses: nextWater,
    sessions: nextTodaySessions,
    remediesDone: nextRemediesDone,
  };

  const activeSet = new Set(current.activeDates || []);
  if (
    hasSnapshotActivity(todayRec) ||
    Boolean(nextMoodLogs[todayKey])
  ) {
    activeSet.add(todayKey);
  } else {
    activeSet.delete(todayKey);
  }

  const nextState = rolloverDailyState(
    {
      ...current,
      version: 2,
      date: todayKey,
      mindfulMinutesToday: nextMinutes,
      asanasCompletedToday: nextAsanas,
      breathCyclesToday: nextBreaths,
      waterGlassesToday: nextWater,
      totalSessions: nextSessions,
      activeDates: Array.from(activeSet),
      dailyHistory: {
        ...(current.dailyHistory || {}),
        [todayKey]: todayRec,
      },
      moodLogs: nextMoodLogs,
      todayMood: nextMoodLogs[todayKey] || null,
      dailyRemedies: nextRemedies,
      remediesDoneToday: nextRemediesDone,
      updatedAt: new Date().toISOString(),
    },
    todayKey,
  );

  saveDailyWellnessState(userId, nextState, true);

  if (userId) {
    const seq = ++pendingCheckinSeq;
    const serverPayload = {
      client_date: todayKey,
      event_type: payload.event_type || 'wellness',
      delta_minutes: deltaMinutes,
      delta_asanas: deltaAsanas,
      delta_breaths: deltaBreaths,
      delta_sessions: deltaSessions,
      ...(payload.water_glasses !== undefined && payload.water_glasses !== null
        ? { water_glasses: nextWater }
        : {}),
      ...(payload.mood ? { mood: payload.mood } : {}),
      ...(payload.remedy_id ? { remedy_id: payload.remedy_id } : {}),
      ...(typeof payload.remedy_completed === 'boolean'
        ? { remedy_completed: payload.remedy_completed }
        : {}),
      ...(typeof payload.log_event === 'boolean' ? { log_event: payload.log_event } : {}),
      ...(payload.note ? { note: payload.note } : {}),
    };
    const serverRes = await postDailyWellnessCheckin(serverPayload);
    if (serverRes?.date === todayKey && Number.isFinite(serverRes.totalSessions) && seq === pendingCheckinSeq) {
      const reconciled = rolloverDailyState({ ...serverRes, version: 2 }, todayKey);
      return saveDailyWellnessState(userId, reconciled, true);
    }
  }

  return nextState;
};
