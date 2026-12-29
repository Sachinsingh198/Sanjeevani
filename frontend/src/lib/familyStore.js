/**
 * Sanjeevani Family Profile Management
 * Scopes household profiles strictly per signed-in user (or isolated guest store)
 * and syncs changes atomically to the user's backend profile (settings_json) when authenticated.
 */
import { updateUserProfile } from '../api/authClient.js';

const STORAGE_PREFIX = 'sanjeevani_family_members';
const ACTIVE_PREFIX = 'sanjeevani_active_family_member';

// Monotonic counter + serial queue so fast edits never trigger out-of-order server overwrites
let _mutationVersion = 0;
let _persistQueue = Promise.resolve();

function readStoredUser() {
  try {
    const raw = localStorage.getItem('sanjeevani_user_profile');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getScopeSuffix(user) {
  const effectiveUser = user || readStoredUser();
  return effectiveUser?.id ? `u_${effectiveUser.id}` : 'guest';
}

function getStorageKey(user) {
  return `${STORAGE_PREFIX}_${getScopeSuffix(user)}`;
}

function getActiveMemberKey(user) {
  return `${ACTIVE_PREFIX}_${getScopeSuffix(user)}`;
}

export function resolveAvatar(member) {
  const ageNum = member?.age;
  const rel = member?.relationship || 'other';
  const gender = member?.gender || 'other';
  if (rel === 'self') return gender === 'female' ? '👩' : gender === 'male' ? '👨' : '👤';
  if ((ageNum != null && ageNum < 12) || rel === 'child') return '👶';
  if (ageNum > 60 || rel === 'elder' || rel === 'parent') return gender === 'female' ? '👵' : '👴';
  return gender === 'female' ? '👩' : gender === 'male' ? '👨' : '👤';
}

export function buildSelfProfile(user) {
  const effectiveUser = user || readStoredUser();
  const base = {
    id: 'self',
    name: effectiveUser?.name || 'Self',
    age: effectiveUser?.age ?? undefined,
    gender: effectiveUser?.gender || 'other',
    relationship: 'self',
    knownConditions: [],
    isSelf: true,
    isPediatric: effectiveUser?.age != null && Number(effectiveUser.age) < 12,
  };
  return { ...base, avatar: resolveAvatar(base) };
}

// Keep export for any legacy references, but never pre-populate fake family members
export const DEFAULT_PROFILES = [];

function parseSettingsObject(settingsRaw) {
  if (!settingsRaw) return {};
  try {
    return JSON.parse(settingsRaw) || {};
  } catch {
    return {};
  }
}

function readSettingsFamilyData(user) {
  // Always inspect latest stored user if passed React state lacks settings_json or is behind local mutations
  const stored = readStoredUser();
  const effectiveUser = (stored?.id && user?.id === stored.id && stored.settings_json && !user.settings_json)
    ? stored
    : (user || stored);
  if (!effectiveUser?.settings_json) return null;
  const parsed = parseSettingsObject(effectiveUser.settings_json);
  if (Array.isArray(parsed?.family_members)) {
    return {
      members: parsed.family_members,
      activeId: parsed.active_family_member_id || null,
      updatedAt: parsed.family_updated_at || 0,
    };
  }
  return null;
}

function updateLocalUserSettingsSnapshot(members, activeId, user) {
  const stored = readStoredUser();
  const effectiveUser = user?.id ? { ...stored, ...user } : stored;
  if (!effectiveUser?.id) return null;

  const baseSettings = parseSettingsObject(stored?.settings_json || effectiveUser?.settings_json);
  const mergedSettings = {
    ...baseSettings,
    family_members: members,
    active_family_member_id: activeId ?? baseSettings.active_family_member_id ?? null,
    family_updated_at: Date.now(),
  };
  const serialized = JSON.stringify(mergedSettings);
  try {
    localStorage.setItem(
      'sanjeevani_user_profile',
      JSON.stringify({ ...effectiveUser, settings_json: serialized })
    );
  } catch {}
  return serialized;
}

function persistFamilyToServer(members, activeId, user, onUserUpdated) {
  const effectiveUser = user || readStoredUser();
  const serializedSettings = updateLocalUserSettingsSnapshot(members, activeId, effectiveUser);
  const hasToken = Boolean(localStorage.getItem('sanjeevani_token'));
  if (!effectiveUser?.id || !hasToken || !serializedSettings) return;

  const version = ++_mutationVersion;
  _persistQueue = _persistQueue
    .catch(() => {})
    .then(async () => {
      try {
        const updatedUser = await updateUserProfile({ settings_json: serializedSettings });
        // Apply response to React state only if no newer local mutation superseded this request
        if (updatedUser && version === _mutationVersion) {
          localStorage.setItem('sanjeevani_user_profile', JSON.stringify(updatedUser));
          onUserUpdated?.(updatedUser);
        }
      } catch (err) {
        console.debug('Family profile server sync skipped:', err?.message || err);
      }
    });
}

export function getFamilyMembers(user = null) {
  try {
    const savedRaw = localStorage.getItem(getStorageKey(user));
    const localList = savedRaw !== null ? JSON.parse(savedRaw) : null;
    const serverData = readSettingsFamilyData(user);

    if (Array.isArray(localList)) {
      // If server has family data and local cache isn't newer, prefer server only when server hasn't been superseded
      if (serverData && localStorage.getItem(`${getStorageKey(user)}_ts`) === null) {
        localStorage.setItem(getStorageKey(user), JSON.stringify(serverData.members));
        if (serverData.activeId) {
          localStorage.setItem(getActiveMemberKey(user), serverData.activeId);
        }
        return serverData.members;
      }
      const localTs = Number(localStorage.getItem(`${getStorageKey(user)}_ts`) || 0);
      if (serverData && serverData.updatedAt > localTs) {
        localStorage.setItem(getStorageKey(user), JSON.stringify(serverData.members));
        localStorage.setItem(`${getStorageKey(user)}_ts`, String(serverData.updatedAt));
        if (serverData.activeId) {
          localStorage.setItem(getActiveMemberKey(user), serverData.activeId);
        }
        return serverData.members;
      }
      return localList;
    }

    if (serverData) {
      localStorage.setItem(getStorageKey(user), JSON.stringify(serverData.members));
      localStorage.setItem(`${getStorageKey(user)}_ts`, String(serverData.updatedAt || Date.now()));
      if (serverData.activeId) {
        localStorage.setItem(getActiveMemberKey(user), serverData.activeId);
      }
      return serverData.members;
    }
  } catch {}

  // Brand-new account or untouched workspace: only show the owner's own profile
  return [buildSelfProfile(user)];
}

export function saveFamilyMember(member, user = null, onUserUpdated = null, options = {}) {
  try {
    const current = getFamilyMembers(user);
    const age = member.age == null || String(member.age).trim() === '' ? undefined : Number(member.age);
    const ageNum = Number.isInteger(age) && age >= 0 && age <= 125 ? age : undefined;
    const normalized = {
      ...member,
      name: (member.name || '').trim() || 'Member',
      age: ageNum,
      gender: member.gender || 'other',
      relationship: member.relationship || 'other',
      knownConditions: Array.isArray(member.knownConditions) ? member.knownConditions : [],
      isPediatric: ageNum != null && ageNum < 12,
    };
    normalized.avatar = member.avatar && member.keepAvatar ? member.avatar : resolveAvatar(normalized);

    const existingIdx = current.findIndex((m) => m.id === normalized.id);
    const targetId = normalized.id || `fam-${Date.now()}`;
    normalized.id = targetId;

    let updated;
    if (existingIdx >= 0) {
      updated = [...current];
      updated[existingIdx] = { ...updated[existingIdx], ...normalized };
    } else {
      updated = [...current, normalized];
    }

    const activeId = options.setActive
      ? targetId
      : (localStorage.getItem(getActiveMemberKey(user)) || updated[0]?.id || null);

    localStorage.setItem(getStorageKey(user), JSON.stringify(updated));
    localStorage.setItem(`${getStorageKey(user)}_ts`, String(Date.now()));
    if (activeId) {
      localStorage.setItem(getActiveMemberKey(user), activeId);
    }

    persistFamilyToServer(updated, activeId, user, onUserUpdated);
    window.dispatchEvent(new Event('sj-member'));
    return updated;
  } catch (e) {
    console.warn('Failed saving family member:', e);
    return getFamilyMembers(user);
  }
}

export function deleteFamilyMember(memberId, user = null, onUserUpdated = null) {
  try {
    const current = getFamilyMembers(user);
    const updated = current.filter((m) => m.id !== memberId);
    localStorage.setItem(getStorageKey(user), JSON.stringify(updated));
    localStorage.setItem(`${getStorageKey(user)}_ts`, String(Date.now()));

    const currentActiveId = localStorage.getItem(getActiveMemberKey(user));
    let nextActiveId = currentActiveId;
    if (!currentActiveId || currentActiveId === memberId) {
      nextActiveId = updated[0]?.id || '';
      if (nextActiveId) {
        localStorage.setItem(getActiveMemberKey(user), nextActiveId);
      } else {
        localStorage.removeItem(getActiveMemberKey(user));
      }
    }

    persistFamilyToServer(updated, nextActiveId || null, user, onUserUpdated);
    window.dispatchEvent(new Event('sj-member'));
    return {
      members: updated,
      activeMember: updated.find((m) => m.id === nextActiveId) || updated[0] || buildSelfProfile(user),
    };
  } catch (e) {
    console.warn('Failed deleting family member:', e);
    const members = getFamilyMembers(user);
    return { members, activeMember: members[0] || buildSelfProfile(user) };
  }
}

export function getActiveFamilyMember(user = null) {
  try {
    const members = getFamilyMembers(user);
    const activeId = localStorage.getItem(getActiveMemberKey(user));
    if (activeId) {
      const found = members.find((m) => m.id === activeId);
      if (found) return found;
    }
    return members[0] || buildSelfProfile(user);
  } catch {
    return buildSelfProfile(user);
  }
}

export function setActiveFamilyMember(id, user = null, onUserUpdated = null) {
  try {
    if (id) {
      localStorage.setItem(getActiveMemberKey(user), id);
    } else {
      localStorage.removeItem(getActiveMemberKey(user));
    }
    const members = getFamilyMembers(user);
    localStorage.setItem(`${getStorageKey(user)}_ts`, String(Date.now()));
    persistFamilyToServer(members, id || null, user, onUserUpdated);
    window.dispatchEvent(new Event('sj-member'));
  } catch {}
}
