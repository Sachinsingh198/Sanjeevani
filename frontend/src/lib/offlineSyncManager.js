/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SANJEEVANI 2.0 — OFFLINE SYNC MANAGER
 * 
 * Manages persistent offline queues and automatic background synchronization
 * as soon as network connectivity is restored.
 * 
 * Queues:
 * - Offline Chat Consultations
 * - Offline CV Screenings
 * Field logs sync separately from the unlocked ASHA journal.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import axios from 'axios';

// Never assign legacy, unowned queues to the next person who signs in.
function queueKeys() {
  let account = 'guest';
  try { account = JSON.parse(localStorage.getItem('sanjeevani_user_profile') || 'null')?.id || 'guest'; }
  catch { /* Ignore incomplete profiles. */ }
  return { account, CHAT: 'sj-chat-v2/' + account, SCREENING: 'sj-scans-v2/' + account };
}

const API_BASE = (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL)) || 'http://localhost:8000';

function readQueue(key) {
  try {
    const raw = localStorage.getItem(key);
    const rows = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows : [];
  } catch (e) {
    console.warn(`[SyncManager] Failed to read ${key}:`, e);
    return [];
  }
}

function writeQueue(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (e) {
    console.warn(`[SyncManager] Failed to write ${key}:`, e);
  }
}

// ── Public Queue Registration APIs ───────────────────────────────────────────

export function queueOfflineChat(consultation, patient = {}) {
  if (!consultation || !consultation.conversation_id) return;
  const queue = readQueue(queueKeys().CHAT);
  
  // Several offline turns can belong to one consultation. Retries retain the same ID.
  const turnId = consultation.turn_id || crypto.randomUUID();
  if (queue.some(item => item.turn_id === turnId)) return true;
  queue.push({
    ...consultation,
    member_id: patient?.member_id ?? consultation.member_id,
    member_name: patient?.member_name ?? consultation.member_name,
    village: patient?.village ?? consultation.village,
    turn_id: turnId,
    queued_at: new Date().toISOString(),
    synced: false,
  });

  const saved = writeQueue(queueKeys().CHAT, queue);
  notifyQueueChanged();
  return saved;
}

export function queueOfflineScreening(screening) {
  if (!screening) return;
  const queue = readQueue(queueKeys().SCREENING);
  const record = {
    ...screening,
    id: `SCREEN-OFFLINE-${Date.now()}`,
    queued_at: new Date().toISOString(),
    synced: false,
  };
  queue.push(record);
  writeQueue(queueKeys().SCREENING, queue);
  notifyQueueChanged();
}

export function discardPending(kind) {
  if (!['CHAT', 'SCREENING'].includes(kind)) return;
  writeQueue(queueKeys()[kind], []);
  notifyQueueChanged();
}

export function clearAllOfflineQueues() {
  writeQueue(queueKeys().CHAT, []);
  writeQueue(queueKeys().SCREENING, []);
  notifyQueueChanged();
}

export function getPendingSyncCounts() {
  const chats = readQueue(queueKeys().CHAT).filter(c => !c.synced);
  const screenings = readQueue(queueKeys().SCREENING).filter(s => !s.synced);

  return {
    chat: chats.length,
    urgent: chats.filter(c => c.tier === "Red" || c.escalation_triggered).length,
    screening: screenings.length,
    asha: 0,
    total: chats.length + screenings.length,
  };
}

function notifyQueueChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sanjeevani-queue-changed', {
      detail: getPendingSyncCounts(),
    }));
  }
}

// ── Bi-directional Synchronization Engine ─────────────────────────────────────

let isSyncing = false;

function toTurn(c) {
  return {
    conversation_id: c.conversation_id,
    turn_id: c.turn_id,
    member_id: c.member_id,
    member_name: c.member_name,
    village: c.village,
    reply_text: c.reply_text || '',
    detected_language: c.detected_language || 'hindi',
    flags: c.flags || [],
    summary: c.consultation_summary?.condition || c.reply_text?.slice(0, 120) || 'Offline Consultation',
    tier: c.tier || 'Green',
    user_message: c.raw_user_message || '',
    created_at: c.offline_cached_at || c.queued_at,
  };
}

export async function syncAllPendingData() {
  const keys = queueKeys();
  const pending = readQueue(keys.CHAT).filter(c => !c.synced);
  const failure = reason => ({ success:false, syncedCount:0, reason });
  if (!pending.length) return { success:true, syncedCount:0 };
  if (isSyncing || !navigator.onLine) return failure('offline');
  const token = localStorage.getItem('sanjeevani_token');
  if (keys.account === 'guest' || !token) return failure('account');

  const sameAccount = () => queueKeys().CHAT === keys.CHAT;
  let total = 0;
  let reason;
  async function upload(batch) {
    if (!sameAccount() || token !== localStorage.getItem('sanjeevani_token')) return 'account';
    let receipt;
    try {
      // Allow a cold server to wake without requiring a separate health request.
      const response = await axios.post(API_BASE + '/chat/sync-offline', {
        account_id: keys.account, consultations: batch.map(toTurn),
      }, { headers: { Authorization: 'Bearer ' + token }, timeout: 55000 });
      receipt = response.data;
    } catch (error) {
      const status = error.response?.status;
      if ([401, 403].includes(status)) return 'account';
      if (![409, 413, 422].includes(status)) return 'network';
      // Isolate rejected turns without changing their patient or generating fresh IDs.
      if (batch.length === 1) {
        reason = 'rejected';
        return;
      }
      const mid = Math.floor(batch.length / 2);
      return (await upload(batch.slice(0, mid))) || upload(batch.slice(mid));
    }
    if (!sameAccount() || String(receipt?.account_id) !== String(keys.account)) return 'account';
    const accepted = new Set(receipt.synced_turn_ids || []);
    const confirmed = new Set(batch.filter(c => c.turn_id && accepted.has(c.turn_id)).map(c => c.turn_id));
    const legacy = new Set(batch.filter(c => !c.turn_id && receipt.synced_ids?.includes(c.conversation_id))
      .map(c => JSON.stringify(c)));
    const current = readQueue(keys.CHAT);
    const left = current.filter(c => c.turn_id ? !confirmed.has(c.turn_id) : !legacy.has(JSON.stringify(c)));
    if (current.length !== left.length) {
      if (!writeQueue(keys.CHAT, left)) return 'storage';
      total += current.length - left.length;
    }
    if (confirmed.size + legacy.size < batch.length) reason = 'rejected';
  }

  isSyncing = true;
  try {
    for (let offset = 0; offset < pending.length; offset += 20) {
      const stop = await upload(pending.slice(offset, offset + 20));
      if (stop) { reason = stop; break; }
    }
  } catch {
    reason = 'network';
  } finally {
    isSyncing = false;
  }
  if (!sameAccount()) return failure('account');
  notifyQueueChanged();
  if (total) window.dispatchEvent(new CustomEvent('sanjeevani-sync-completed', {
    detail: { totalSynced:total, timestamp:new Date().toISOString() },
  }));
  if (reason) window.dispatchEvent(new CustomEvent('sanjeevani-sync-pending', {detail:reason}));
  return {success:!reason, syncedCount:total, reason};
}

let initialized = false;
export function initOfflineSyncListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  const retry = () => {
    if (!isSyncing && navigator.onLine && getPendingSyncCounts().chat) syncAllPendingData();
  };
  window.addEventListener('online', retry);
  window.addEventListener('focus', retry);
  window.addEventListener('storage', e => {
    if (!e.key || e.key.startsWith('sj-') || e.key === 'sanjeevani_user_profile') notifyQueueChanged();
  });
  setInterval(retry, 30000);
}
