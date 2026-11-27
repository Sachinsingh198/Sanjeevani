import axios from 'axios';
import { downloadReminderIcs, getOrCreateCareSessionId } from './careAgentClient';

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  'http://localhost:8000';

const aiCareApi = axios.create({
  baseURL: API_BASE,
  timeout: 45000,
});

aiCareApi.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('sanjeevani_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // ignore storage errors cleanly
  }
  return config;
});

export { downloadReminderIcs, getOrCreateCareSessionId };

export async function fetchAiCareHealth() {
  try {
    const res = await aiCareApi.get('/ai-care/health', { timeout: 6000 });
    return { reachable: true, ...res.data };
  } catch {
    return { reachable: false, status: 'offline', openrouter_configured: false };
  }
}

export async function fetchAiCareOverview(sessionId) {
  const res = await aiCareApi.get('/ai-care/overview', { params: { session_id: sessionId } });
  return res.data;
}

export async function clearAiCareSession(sessionId) {
  const res = await aiCareApi.delete('/ai-care/state', { params: { session_id: sessionId } });
  return res.data;
}

// ── OpenRouter Config & Model Catalog ────────────────────────────────────────

export async function fetchOpenRouterConfig() {
  const res = await aiCareApi.get('/ai-care/openrouter/config');
  return res.data;
}

export async function fetchOpenRouterModels() {
  const res = await aiCareApi.get('/ai-care/openrouter/models');
  return res.data;
}

export async function saveOpenRouterConfig({ api_key, selected_model }) {
  const res = await aiCareApi.put('/ai-care/openrouter/config', {
    ...(api_key !== undefined && api_key !== null && api_key !== '' ? { api_key } : {}),
    ...(selected_model ? { selected_model } : {}),
  });
  return res.data;
}

export async function removeOpenRouterKey() {
  const res = await aiCareApi.delete('/ai-care/openrouter/config');
  return res.data;
}

export async function testOpenRouterConnection({ api_key, selected_model } = {}) {
  const res = await aiCareApi.post('/ai-care/openrouter/test', {
    ...(api_key ? { api_key } : {}),
    ...(selected_model ? { selected_model } : {}),
  });
  return res.data;
}

// ── Feature 1: Medical Document Intelligence ─────────────────────────────────

export async function uploadMedicalDocuments(sessionId, files) {
  const formData = new FormData();
  formData.append('session_id', sessionId);
  files.forEach((f) => formData.append('files', f));
  const res = await aiCareApi.post('/ai-care/documents/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

export async function createDemoMedicalDocument(sessionId, scenario = 'lab_report') {
  const res = await aiCareApi.post('/ai-care/documents/demo', { session_id: sessionId, scenario });
  return res.data;
}

export async function updateDocumentReview(docId, payload) {
  const res = await aiCareApi.patch(`/ai-care/documents/${docId}`, payload);
  return res.data;
}

export async function createTasksFromDocument(docId, payload) {
  const res = await aiCareApi.post(`/ai-care/documents/${docId}/create-tasks`, payload);
  return res.data;
}

// ── Feature 2: Voice-to-Action Agent ─────────────────────────────────────────

export async function fetchVoiceDemoCommands() {
  const res = await aiCareApi.get('/ai-care/voice/demo');
  return res.data?.commands || [];
}

export async function transcribeVoiceAudio(sessionId, audioBlobOrFile, language = 'auto') {
  const formData = new FormData();
  formData.append('session_id', sessionId);
  formData.append('language', language);
  formData.append('audio', audioBlobOrFile, audioBlobOrFile.name || 'voice-command.wav');
  const res = await aiCareApi.post('/ai-care/voice/transcribe', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

export async function createVoiceActionPlan(payload) {
  const res = await aiCareApi.post('/ai-care/voice/plan', payload);
  return res.data;
}

// ── Feature 3: Care Coordinator & Execution ──────────────────────────────────

export async function createAiCarePlan(payload) {
  const res = await aiCareApi.post('/ai-care/plan', payload);
  return res.data;
}

export async function executeAiCarePlan(planId, payload) {
  const res = await aiCareApi.post(`/ai-care/plans/${planId}/execute`, payload);
  return res.data;
}

export async function performAiCareTaskAction(taskId, payload) {
  const res = await aiCareApi.post(`/ai-care/tasks/${taskId}/action`, payload);
  return res.data;
}

export async function patchAiCareTask(taskId, payload) {
  const res = await aiCareApi.patch(`/ai-care/tasks/${taskId}`, payload);
  return res.data;
}

export async function createAiCareReminder(payload) {
  const res = await aiCareApi.post('/ai-care/reminders', payload);
  return res.data;
}

export async function evaluateCoordinator(sessionId) {
  const res = await aiCareApi.get('/ai-care/coordinator/evaluate', { params: { session_id: sessionId } });
  return res.data;
}

export async function adaptCoordinatorPlan(payload) {
  const res = await aiCareApi.post('/ai-care/coordinator/adapt', payload);
  return res.data;
}

export async function loadCoordinatorDemo(sessionId) {
  const res = await aiCareApi.post('/ai-care/coordinator/demo', null, { params: { session_id: sessionId } });
  return res.data;
}

export function downloadDocumentSummaryMarkdown(doc) {
  if (!doc) return false;
  try {
    const s = doc.summary || {};
    const lines = [
      `# Sanjeevani AI Care — Verified Document Summary`,
      `- **Document:** ${doc.filename}`,
      `- **Category:** ${doc.document_type} (${Math.round((doc.classification_confidence || 0) * 100)}% confidence)`,
      `- **Pages:** ${doc.page_count}`,
      doc.is_demo ? `- **Mode:** SYNTHETIC DEMO DOCUMENT` : `- **Mode:** Uploaded Patient Document`,
      ``,
      `## Safety Notice`,
      s.safety_notice || 'This summary reflects uploaded document text only and is not a medical diagnosis or prescription.',
      ``,
      `## Verified Extracted Facts`,
      ...(s.facts_verified || []).map((f) => `- ${f}`),
      ``,
      `## Structured Fields`,
      ...(doc.extracted_fields || []).map(
        (f) => `- **${f.label}** (Page ${f.source_page}): ${f.value}${f.unit ? ' ' + f.unit : ''}${f.reference_range ? ' [Ref: ' + f.reference_range + ']' : ''}${f.uncertainty_flag ? ' [NEEDS CONFIRMATION]' : ''}`
      ),
      ``,
      `## Plain-Language Explanation`,
      s.simple_explanation || '',
      ``,
      `## Questions for Your Doctor`,
      ...(s.questions_for_doctor || []).map((q) => `- ${q}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc.filename || 'document').replace(/[^a-z0-9._-]+/gi, '-')}-summary.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
