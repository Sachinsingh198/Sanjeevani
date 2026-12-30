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
  return { CHAT: 'sj-chat-v2/' + account, SCREENING: 'sj-scans-v2/' + account };
}

const API_BASE = (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL)) || 'http://localhost:8000';

function readQueue(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn(`[SyncManager] Failed to read ${key}:`, e);
    return [];
  }
}

function writeQueue(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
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
  if (queue.some(item => item.turn_id === turnId)) return;
  queue.push({
    ...consultation,
    member_id: patient?.member_id ?? consultation.member_id,
    member_name: patient?.member_name ?? consultation.member_name,
    village: patient?.village ?? consultation.village,
    turn_id: turnId,
    queued_at: new Date().toISOString(),
    synced: false,
  });

  writeQueue(queueKeys().CHAT, queue);
  notifyQueueChanged();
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

export async function syncAllPendingData() {
  if (isSyncing || typeof navigator === 'undefined' || !navigator.onLine) {
    return { success: false, syncedCount: 0, reason: 'Offline or sync in progress' };
  }

  const keys = queueKeys();
  isSyncing = true;
  let totalSynced = 0;

  try {
    // 1. Verify backend health before bursting sync
    try {
      await axios.get(`${API_BASE}/health`, { timeout: 3500 });
    } catch {
      console.warn('[SyncManager] Backend health check failed. Postponing sync.');
      isSyncing = false;
      return { success: false, syncedCount: 0, reason: 'Backend unreachable' };
    }

    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('sanjeevani_token') : null;
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

    // 2. Sync Offline Chat Consultations
    if (queueKeys().CHAT !== keys.CHAT || !token) return { success:false, syncedCount:0 };
    const pendingChats = readQueue(keys.CHAT).filter(c => !c.synced);
    if (pendingChats.length > 0) {
      try {
        const payload = {
          consultations: pendingChats.map(c => ({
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
          }))
        };

        const res = await axios.post(`${API_BASE}/chat/sync-offline`, payload, {
          headers: authHeaders,
          timeout: 10000,
        });

        if (res.data && res.data.synced_count > 0) {
          totalSynced += res.data.synced_count;
          const accepted = new Set(res.data.synced_turn_ids || []);
          // Only legacy queue entries lack IDs. Never clear a later turn added mid-upload.
          const legacy = new Map(pendingChats.filter(c => !c.turn_id).map(c => [c.conversation_id, c.queued_at]));
          const left = readQueue(keys.CHAT).filter(c => c.turn_id
            ? !accepted.has(c.turn_id)
            : !res.data.synced_ids?.includes(c.conversation_id) || legacy.get(c.conversation_id) !== c.queued_at);
          writeQueue(keys.CHAT, left);
        }
      } catch {
        return { success:false, syncedCount:0, reason:'Upload failed' };
      }
    }

    // No upload endpoint exists for offline screenings. Retain local records
    // until a server can acknowledge individual uploads.

    // Field logs are managed by the unlocked ASHA journal.
    // 4. Dispatch Event on Completion
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sanjeevani-sync-completed', {
        detail: { totalSynced, timestamp: new Date().toISOString() },
      }));
      notifyQueueChanged();
    }

    return { success: true, syncedCount: totalSynced };
  } catch (err) {
    console.error('[SyncManager] General sync failure:', err);
    return { success: false, syncedCount: totalSynced, error: err.message };
  } finally {
    isSyncing = false;
  }
}

// ── Auto-Sync Listeners Initialization ────────────────────────────────────────

let initialized = false;

export function initOfflineSyncListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const handleOnline = () => {
    console.log('[SyncManager] Network connectivity restored. Initiating automatic database sync...');
    setTimeout(() => {
      syncAllPendingData().then(result => {
        if (result.success && result.syncedCount > 0) {
          console.log(`[SyncManager] Successfully synced ${result.syncedCount} records to database!`);
        }
      });
    }, 1500);
  };

  window.addEventListener('online', handleOnline);

  // Periodically check if online with pending records
  setInterval(() => {
    const counts = getPendingSyncCounts();
    if ((counts.chat || counts.asha) && navigator.onLine && !isSyncing) {
      syncAllPendingData();
    }
  }, 30000);
}
