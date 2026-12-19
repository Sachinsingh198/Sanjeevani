import axios from 'axios';
import { evaluateLocalRedFlags } from '../lib/localTriageFallback.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const companionApi = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

companionApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('sanjeevani_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const getStories = async () => {
  const res = await companionApi.get('/companion/stories');
  return res.data;
};

const formatLocalDateParam = (now = new Date()) => {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getDailyThought = async (clientDate = null, clientHour = null) => {
  const now = new Date();
  const res = await companionApi.get('/companion/daily-thought', {
    params: {
      client_date: clientDate || formatLocalDateParam(now),
      client_hour: typeof clientHour === 'number' ? clientHour : now.getHours(),
    },
  });
  return res.data;
};

export const sendCompanionMessage = async (payload) => {
  const risk = evaluateLocalRedFlags(payload.message);
  if (risk.isRed || risk.kind === 'possible') {
    return {
      reply: payload.language === 'english'
        ? 'If this is happening now, call 108 immediately. Ask someone nearby to stay and help.'
        : 'अगर अभी ऐसा हो रहा है तो तुरंत 108 पर कॉल करें। पास के किसी व्यक्ति से मदद लें।',
      emergency_triggered: true, source: 'preset',
    };
  }
  const res = await companionApi.post('/companion/chat', payload);
  return res.data;
};

export default companionApi;
