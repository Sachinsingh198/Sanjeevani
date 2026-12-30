import axios from 'axios';
import { processOfflineConsultation } from '../lib/offlineTriageEngine.js';
import { queueOfflineChat } from '../lib/offlineSyncManager.js';
import { attachAuthRefreshInterceptor, isJwtExpiredOrMalformed, refreshAccessToken } from './authClient.js';

const API_BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) || 'http://localhost:8000';

export const api = axios.create({
  baseURL: API_BASE,
  // LLM inference + vector search can take up to 20s on cold start.
  // 5s was causing premature timeouts and triggering the offline fallback.
  timeout: 45000,
});

// Automatically pass fresh Bearer token for authenticated patients/staff
api.interceptors.request.use(async (config) => {
  let token = localStorage.getItem('sanjeevani_token');
  if (token && isJwtExpiredOrMalformed(token) && localStorage.getItem('sanjeevani_refresh_token')) {
    try {
      token = await refreshAccessToken();
    } catch {
      // Fall through with existing token; response interceptor handles 401 cleanly
    }
  }
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

attachAuthRefreshInterceptor(api);

/**
 * Returns a stable conversation ID for this browser session.
 * Stored in sessionStorage so it resets on tab close but persists across
 * re-renders within the same session (fixes the core multi-turn bug).
 */
export const getOrCreateConversationId = () => {
  const existing = sessionStorage.getItem('sanjeevani_conv_id');
  if (existing) return existing;
  const newId = 'sj-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  sessionStorage.setItem('sanjeevani_conv_id', newId);
  return newId;
};

/**
 * Generates and stores a brand-new conversation ID, ensuring a fresh chat
 * never inherits prior session memory or checkpoints from sessionStorage.
 */
export const createFreshConversationId = () => {
  const newId = 'sj-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  sessionStorage.setItem('sanjeevani_conv_id', newId);
  return newId;
};

/**
 * Resets the conversation — clears the stored session ID so the next call
 * to getOrCreateConversationId() generates a fresh thread.
 */
export const resetConversationId = () => {
  sessionStorage.removeItem('sanjeevani_conv_id');
};

/**
 * Explicitly sets the active conversation ID.
 */
export const setStoredConversationId = (id) => {
  if (id) {
    sessionStorage.setItem('sanjeevani_conv_id', id);
  }
};

/**
 * NEW: lightweight, fast health probe (short timeout, no fallback logic)
 * used purely to drive the "Connected / Offline demo mode" status pill in
 * the UI so the patient always knows whether they're talking to the real
 * triage engine or the client-side simulation — previously this switch
 * happened silently.
 */
export const checkBackendHealth = async () => {
  try {
    await axios.get(`${API_BASE}/health`, { timeout: 4000 });
    return true;
  } catch {
    // Some deployments may not expose /health — fall back to a cheap root hit
    try {
      await axios.get(API_BASE, { timeout: 4000 });
      return true;
    } catch {
      return false;
    }
  }
};

function newMessageId() {
  return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')
}

function patientDetails(input, conditions) {
  const context = input?.patient_context || input || {}
  return {
    known_conditions: conditions,
    member_id: context.member_id,
    member_name: context.member_name,
    age: context.age === '' ? undefined : context.age,
    gender: context.gender,
    pregnancy: context.pregnancy,
    allergies: Array.isArray(context.allergies) ? context.allergies.filter(Boolean) : [],
    comorbidities: context.comorbidities || undefined,
    blood_group: context.blood_group || undefined,
    village: context.village || undefined,
  }
}

export const sendChatMessage = async (
  arg1,
  arg2,
  arg3 = [],
  arg4 = 'auto',
  arg5 = false,
  arg6 = 'female',
  arg7 = [],
  arg8 = {}
) => {
  let conversationId;
  let message;
  let patientConditions;
  let languageHint;
  let includeAudio;
  let voiceGender;
  let conversationHistory = [];

  try {
    if (typeof arg1 === 'object' && arg1 !== null) {
      conversationId = arg1.conversation_id || arg1.conversationId;
      message = arg1.message || arg1.text || '';
      patientConditions = arg1.patient_context?.known_conditions || arg1.patientConditions || [];
      languageHint = arg1.language_hint || arg1.languageHint || 'auto';
      includeAudio = arg1.include_audio ?? arg1.includeAudio ?? false;
      voiceGender = arg1.voice_gender || arg1.voiceGender || 'female';
      conversationHistory = arg1.conversation_history || arg1.conversationHistory || [];
    } else {
      conversationId = arg1;
      message = arg2;
      patientConditions = arg3 || [];
      languageHint = arg4 || 'auto';
      includeAudio = arg5 || false;
      voiceGender = arg6 || 'female';
      conversationHistory = arg7 || [];
    }

    const patientContext = patientDetails(arg1, patientConditions);
    const requestConfig = (typeof arg1 === 'object' && arg1?.options) || (typeof arg8 === 'object' ? arg8 : {});
    if (typeof arg1 === 'object' && arg1?.signal && !requestConfig.signal) {
      requestConfig.signal = arg1.signal;
    }

    const res = await api.post('/chat/message', {
      conversation_id: conversationId,
      message: message,
      language_hint: languageHint,
      patient_context: patientContext,
      message_id: arg1?.message_id || newMessageId(),
      voice_mode: Boolean(arg1?.voice_mode),
      include_audio: includeAudio,
      voice_gender: voiceGender,
    }, requestConfig);
    return res.data;
  } catch (err) {
    // If request was explicitly aborted/cancelled (e.g. user interrupted or ended call), re-throw immediately
    if (axios.isCancel(err) || err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }

    if (err.response && err.response.status < 500) throw err;
    try {
      const offlineResult = processOfflineConsultation(message, patientConditions, conversationId, conversationHistory, arg1?.patient_context?.age, languageHint);
      offlineResult.raw_user_message = message;

      // Automatically queue for background synchronization to database
      try {
        if (offlineResult.tier === 'Red' && !navigator.onLine) queueOfflineChat(offlineResult, arg1?.patient_context);
      } catch (qErr) {
        console.warn('[OfflineSync] Failed to queue chat encounter:', qErr);
      }

      return offlineResult;
    } catch (offlineErr) {
      console.error('[OfflineTriage] Critical failure in local offline engine:', offlineErr);
      throw err;
    }
  }
};

/**
 * Streams chat responses from the backend via Server-Sent Events (SSE).
 * Calls onToken(chunk) for real-time text emission and onComplete(fullResponse)
 * once the complete clinical triage payload is received.
 */
export const streamChatMessage = async (
  arg1,
  arg2,
  arg3 = [],
  arg4 = 'auto',
  arg5 = false,
  arg6 = 'female',
  callbacks = {}
) => {
  let conversationId;
  let message;
  let patientConditions;
  let languageHint;
  let includeAudio;
  let voiceGender;

  let onToken = callbacks?.onToken || (() => {});
  let onComplete = callbacks?.onComplete || (() => {});
  let onError = callbacks?.onError || (() => {});

  if (typeof arg1 === 'object' && arg1 !== null) {
    conversationId = arg1.conversation_id || arg1.conversationId;
    message = arg1.message || arg1.text || '';
    patientConditions = arg1.patient_context?.known_conditions || arg1.patientConditions || [];
    languageHint = arg1.language_hint || arg1.languageHint || 'auto';
    includeAudio = arg1.include_audio ?? arg1.includeAudio ?? false;
    voiceGender = arg1.voice_gender || arg1.voiceGender || 'female';
    if (arg2 && typeof arg2 === 'object') {
      onToken = arg2.onToken || onToken;
      onComplete = arg2.onComplete || onComplete;
      onError = arg2.onError || onError;
    }
  } else {
    conversationId = arg1;
    message = arg2;
    patientConditions = arg3 || [];
    languageHint = arg4 || 'auto';
    includeAudio = arg5 || false;
    voiceGender = arg6 || 'female';
    if (callbacks && typeof callbacks === 'object') {
      onToken = callbacks.onToken || onToken;
      onComplete = callbacks.onComplete || onComplete;
      onError = callbacks.onError || onError;
    }
  }

  const options = typeof arg2 === 'object' && arg2 ? arg2 : callbacks;
  const signal = arg1?.signal;
  let token = localStorage.getItem('sanjeevani_token');
  if (token && isJwtExpiredOrMalformed(token) && localStorage.getItem('sanjeevani_refresh_token')) {
    token = await refreshAccessToken();
  }
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const requestBody = {
    conversation_id: conversationId,
    message_id: arg1?.message_id || newMessageId(),
    message,
    language_hint: languageHint,
    patient_context: patientDetails(arg1, patientConditions),
    voice_mode: Boolean(arg1?.voice_mode),
    include_audio: includeAudio,
    voice_gender: voiceGender,
  };
  // Only use the legacy endpoint if this deployment has no SSE route.
  // A lost response does not imply that the server failed to save the turn.
  let reader;
  try {
    const response = await fetch(API_BASE + '/chat/message/stream', {
      method: 'POST', headers, body: JSON.stringify(requestBody), signal,
    });
    if ([404, 405].includes(response.status)) {
      const answer = await sendChatMessage({ ...requestBody, signal });
      onComplete(answer);
      return answer;
    }
    if (!response.ok) throw Object.assign(new Error('Chat request failed'), {status: response.status});
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream:true});
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        const event = JSON.parse(data);
        if (event.type === 'emergency') options.onEmergency?.(event);
        if (event.type === 'progress') options.onProgress?.(event.stage);
        if (event.type === 'stream_reset') options.onStreamReset?.();
        if (event.type === 'token') onToken(event.token);
        if (event.type === 'error') throw Object.assign(new Error(event.error), {status:event.status});
        if (event.type === 'complete') {
          onComplete(event.response);
          return event.response;
        }
      }
    }
    throw new Error('Response interrupted. Check your consultation history.');
  } catch (err) {
    if (!signal?.aborted) onError(err);
    throw err;
  } finally {
    await reader?.cancel().catch(() => {});
  }
};

/**
 * Submits patient feedback (thumbs up / thumbs down + optional note) for a consultation turn.
 */
export const sendChatFeedback = async ({ conversationId, turnIndex = 1, helpful = true, note = null }) => {
  try {
    const res = await api.post('/chat/feedback', {
      conversation_id: conversationId,
      turn_index: turnIndex,
      helpful: Boolean(helpful),
      note: note || null,
    });
    return res.data;
  } catch (err) {
    console.warn('[sendChatFeedback Error]:', err);
    throw err;
  }
};

/**
 * Calls backend Neural Indian Accent TTS (Bhashini / AI4Bharat / Neural Indic).
 * Returns an audio object URL for seamless HTML5 Audio playback.
 */
export const synthesizeSpeech = async (text, language = 'hi', gender = 'female') => {
  try {
    const res = await api.post('/chat/tts', {
      text: text,
      language: language,
      gender: gender,
    }, {
      responseType: 'blob',
      timeout: 15000,
    });
    return URL.createObjectURL(res.data);
  } catch (err) {
    console.warn('[TTS API Error] Falling back to browser speech synthesis:', err);
    return null;
  }
};

/**
 * Fetches consultation history records from backend.
 */
export const getChatHistory = async (token = null) => {
  const authToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('sanjeevani_token') : null);
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
  const res = await api.get('/chat/history', { headers });
  return res.data;
};

/**
 * Fetches detailed state of a single past consultation session.
 */
export const getConversationDetails = async (conversationId, token = null) => {
  const authToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('sanjeevani_token') : null);
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
  const res = await api.get(`/chat/history/${conversationId}`, { headers });
  return res.data;
};

/**
 * Deletes a single consultation session record from the backend.
 */
export const deleteConversation = async (conversationId, token = null) => {
  const authToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('sanjeevani_token') : null);
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
  const res = await api.delete(`/chat/history/${conversationId}`, { headers });
  return res.data;
};

/**
 * Clears all consultation history for the authenticated user from the backend.
 */
export const clearAllChatHistory = async (token = null) => {
  const authToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('sanjeevani_token') : null);
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
  const res = await api.delete('/chat/history', { headers });
  return res.data;
};

/**
 * Analyzes medicine strips, prescriptions, skin lesions, or external body-part photos
 * using the Multimodal Vision + Medical Vision MCP pipeline.
 */
export const scanMedicalImage = async (
  file,
  scanType = 'auto',
  languageHint = 'hi',
  conversationId = null,
  userQuestion = '',
  patientContext = null
) => {
  const effectiveConvId =
    conversationId && String(conversationId).trim() && String(conversationId).trim() !== 'default_conv'
      ? String(conversationId).trim()
      : createFreshConversationId();
  const formData = new FormData();
  formData.append('file', file);
  formData.append('scan_type', scanType || 'auto');
  formData.append('language_hint', languageHint);
  formData.append('conversation_id', effectiveConvId);
  if (userQuestion && userQuestion.trim()) {
    formData.append('user_question', userQuestion.trim());
  }
  if (patientContext && typeof patientContext === 'object') {
    formData.append('patient_context_json', JSON.stringify(patientContext));
  }

  const res = await api.post('/chat/scan-medical-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return res.data;
};
/**
 * Synchronizes batch encounters from ASHA workers to the health center backend.
 */
export const syncAshaBatch = async (encounters, token = null) => {
  const authToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('sanjeevani_token') || localStorage.getItem('sanjeevani_access_token')) : null);
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
  try {
    const res = await api.post('/asha/encounters/sync', { encounters }, { headers, timeout: 15000 });
    return res.data;
  } catch (err) {
    if (![404, 405].includes(err.response?.status)) throw err;
    const res = await api.post('/asha/sync-batch', { encounters }, { headers, timeout: 15000 });
    return res.data;
  }
};

/**
 * Runs Computer Vision edge screening on an uploaded image file (Anemia or Jaundice).
 * Hits FastAPI endpoints /screen/anemia or /screen/jaundice via multipart/form-data.
 * Propagates unavailable measurements to the caller.
 */
export const runVisionScreening = async (screeningType, imageFile) => {
  const formData = new FormData();
  formData.append('file', imageFile);

  const endpoint = screeningType === 'JAUNDICE' ? '/screen/jaundice' : '/screen/anemia';

  try {
    const res = await api.post(endpoint, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 25000,
    });
    return res.data;
  } catch (err) {
    if (err.response) {
      const message = err.response.data?.detail || 'Computer vision screening analysis failed.';
      throw new Error(message, { cause: err });
    }
    throw new Error('Screening service unavailable. Reconnect and retry.', { cause: err });
  }
};

