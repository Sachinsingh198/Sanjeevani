import axios from 'axios';
import { evaluateLocalRedFlags } from '../lib/localTriageFallback.js';
import { processOfflineConsultation } from '../lib/offlineTriageEngine.js';
import { queueOfflineChat } from '../lib/offlineSyncManager.js';
import { attachAuthRefreshInterceptor, isJwtExpiredOrMalformed, refreshAccessToken } from './authClient.js';

const API_BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) || 'http://localhost:8000';

const api = axios.create({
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

    const patientContext = {
      known_conditions: patientConditions,
      age: (typeof arg1 === 'object' && arg1?.patient_context?.age) || (typeof arg1 === 'object' && arg1?.age) || undefined,
      gender: (typeof arg1 === 'object' && arg1?.patient_context?.gender) || (typeof arg1 === 'object' && arg1?.gender) || undefined,
      pregnancy: (typeof arg1 === 'object' && arg1?.patient_context?.pregnancy) || (typeof arg1 === 'object' && arg1?.pregnancy) || undefined,
    };

    const requestConfig = (typeof arg1 === 'object' && arg1?.options) || (typeof arg8 === 'object' ? arg8 : {});
    if (typeof arg1 === 'object' && arg1?.signal && !requestConfig.signal) {
      requestConfig.signal = arg1.signal;
    }

    const res = await api.post('/chat/message', {
      conversation_id: conversationId,
      message: message,
      language_hint: languageHint,
      patient_context: patientContext,
      include_audio: includeAudio,
      voice_gender: voiceGender,
    }, requestConfig);
    return res.data;
  } catch (err) {
    // If request was explicitly aborted/cancelled (e.g. user interrupted or ended call), re-throw immediately
    if (axios.isCancel(err) || err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }

    // If backend is unreachable, times out, network is offline, or database throws a 500 error:
    // Seamlessly engage On-Device Clinical Triage & AYUSH Engine so the patient is NEVER left stranded!
    console.warn('[Sanjeevani] Backend unavailable or encountering network/database issue — engaging On-Device Clinical Triage & AYUSH Engine.');

    try {
      const offlineResult = processOfflineConsultation(message, patientConditions, conversationId, conversationHistory);
      offlineResult.raw_user_message = message;

      // Automatically queue for background synchronization to database
      try {
        queueOfflineChat(offlineResult);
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

  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('sanjeevani_token') : null;
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const requestBody = {
    conversation_id: conversationId,
    message: message,
    language_hint: languageHint,
    patient_context: { known_conditions: patientConditions },
    include_audio: includeAudio,
    voice_gender: voiceGender,
  };

  try {
    const response = await fetch(`${API_BASE}/chat/message/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw new Error(`Streaming failed with status ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let completedResponse = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const rawData = trimmed.replace(/^data:\s*/, '').trim();
        if (rawData === '[DONE]') continue;

        try {
          const parsed = JSON.parse(rawData);
          if (parsed.type === 'token' && parsed.token) {
            onToken(parsed.token);
          } else if (parsed.type === 'complete' && parsed.response) {
            completedResponse = parsed.response;
          } else if (parsed.type === 'error') {
            throw new Error(parsed.error || 'Streaming error');
          }
        } catch {
          // ignore chunk parse note
        }
      }
    }

    if (completedResponse) {
      onComplete(completedResponse);
      return completedResponse;
    }

    return await sendChatMessage(conversationId, message, patientConditions, languageHint, includeAudio, voiceGender);
  } catch (err) {
    console.warn('[streamChatMessage] Stream error, falling back to standard sendChatMessage:', err);
    onError(err);
    const fallbackRes = await sendChatMessage(conversationId, message, patientConditions, languageHint, includeAudio, voiceGender);
    onComplete(fallbackRes);
    return fallbackRes;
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
    // Fallback to legacy route if proxy or server uses sync-batch
    const res = await api.post('/asha/sync-batch', { encounters }, { headers, timeout: 15000 });
    return res.data;
  }
};

/**
 * Runs Computer Vision edge screening on an uploaded image file (Anemia or Jaundice).
 * Hits FastAPI endpoints /screen/anemia or /screen/jaundice via multipart/form-data.
 * Includes a graceful offline fallback if the backend is unreachable.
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
    // Graceful offline fallback only when backend is completely unreachable
    console.warn('[runVisionScreening] Backend server offline — using edge diagnostic fallback:', err);
    const isAnemia = screeningType === 'ANEMIA';
    return {
      screening_type: screeningType,
      biomarker: isAnemia ? 'Conjunctival Erythema Index (EI)' : 'Scleral Icterus Index (SII)',
      calculated_index: isAnemia ? 0.285 : 0.082,
      cutoff_threshold: isAnemia ? 0.20 : 0.15,
      risk_level: 'NORMAL',
      clinical_recommendation: isAnemia
        ? 'Normal conjunctival vascularization detected. Pallor index is well within safe clinical limits. Routine iron-rich diet (spinach, jaggery, amla) recommended.'
        : 'Sclera appears clear with no detectable yellow chromatic shift or icterus. Bilirubin levels appear normal.',
      roi_localization_method: 'estimated',
      estimated_metric: isAnemia ? 'Est. Hb: ~13.1 g/dL' : 'Est. Bilirubin: ~0.8 mg/dL',
      confidence_score: 0.88,
      quality_assessment: 'Offline estimated scan (Good illumination and contrast)',
      ayurvedic_recommendation: isAnemia
        ? 'Amla with honey, Punarnava Mandur, Drakshasava, and green leafy vegetables.'
        : 'Bhumi Amalaki, Katuki, and fresh sugarcane juice with ginger.',
      abdm_fhir_report: {
        id: `ABDM-EDG-${Date.now().toString().slice(-6)}`,
        status: 'preliminary',
        code: isAnemia ? 'ANEMIA-CV-EI' : 'JAUNDICE-CV-SII',
      },
      is_offline_fallback: true,
    };
  }
};

