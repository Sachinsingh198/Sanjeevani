import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Send, Mic, RefreshCw, AlertTriangle, AlertCircle, RotateCcw,
  Volume2, WifiOff, PhoneCall,
  Sparkles, Stethoscope, Clock, Leaf, Camera, Pill, HeartPulse, Eye, ArrowRight,
  SlidersHorizontal, ShieldCheck, AudioWaveform, X, ChevronDown, User
} from 'lucide-react';
import toast from 'react-hot-toast';
import TierBadge from '../components/TierBadge';
import PhaseProgress from '../components/PhaseProgress';
import CalmLoader from '../components/CalmLoader';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MessageBubble from '../components/chat/MessageBubble';
import GuestAccessNotice from '../components/GuestAccessNotice';
import AudioConsentModal from '../components/AudioConsentModal';
import ReferralQRModal from '../components/ReferralQRModal';
import MedicalVisionModal from '../components/MedicalVisionModal';
import ConfirmModal from '../components/ConfirmModal';
import FamilyProfileSelector from '../components/FamilyProfileSelector';
import FollowUpBanner from '../components/FollowUpBanner';
import LiveVoiceRoom from '../components/LiveVoiceRoom';
import JanAushadhiCard from '../components/JanAushadhiCard';
import VoiceProviderSwitcher from '../components/VoiceProviderSwitcher';
import SessionHistoryDrawer from '../components/SessionHistoryDrawer';
import { BotanicalSprigAccent } from '../components/visuals/HimalayanVisuals';
import { getActiveFamilyMember } from '../lib/familyStore';
import { scheduleFollowUp } from '../lib/followUpStore';
import { useNotifications } from '../context/NotificationContext';
import { useEmergency } from '../context/EmergencyContext';
import {
  sendChatMessage, streamChatMessage, createFreshConversationId, setStoredConversationId, getConversationDetails, checkBackendHealth,
} from '../api/client';
import { deriveContextualQuickReplies } from '../lib/quickReplies';
import {
  speakText,
  transcribeAudio,
  getVoiceProviderConfig,
  getCachedVoiceConfig,
  startMediaRecorderCapture,
  stopAllVoiceAudio,
  getMicErrorMessage,
  warmVoiceBackend,
  isMobileAudioDevice,
} from '../api/voiceClient';
import { downloadConsultationReport } from '../api/reportsClient';
import { listSessions, clearSessionHistory, deleteSession, recordSessionTurn, fetchServerSessions, saveSessionMessages, loadSessionMessages } from '../lib/sessionStore';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { evaluateLocalRedFlags } from '../lib/localTriageFallback';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '../design-system/primitives/Drawer';
import { processOfflineConsultation } from '../lib/offlineTriageEngine';
import { queueOfflineChat } from '../lib/offlineSyncManager';

const getComorbidityOptions = (l) => [
  { label: l ? l('रक्तचाप (BP)', 'Blood Pressure (BP)', 'BP') : 'Blood Pressure (BP)', value: 'hypertension', icon: '❤️' },
  { label: l ? l('अम्लता / पित्त', 'Acidity / GERD', 'Acidity') : 'Acidity / GERD', value: 'Hyperacidity/PepticUlcer', icon: '🫁' },
  { label: l ? l('गर्भावस्था', 'Pregnancy', 'Pregnancy') : 'Pregnancy', value: 'Pregnancy', icon: '🤰' },
  { label: l ? l('मधुमेह', 'Diabetes', 'Diabetes') : 'Diabetes', value: 'diabetes', icon: '💉' },
];

const COMORBIDITY_OPTIONS = [
  { label: 'Blood Pressure (BP)', value: 'hypertension', icon: '❤️' },
  { label: 'Acidity / GERD', value: 'Hyperacidity/PepticUlcer', icon: '🫁' },
  { label: 'Pregnancy', value: 'Pregnancy', icon: '🤰' },
  { label: 'Diabetes', value: 'diabetes', icon: '💉' },
];

const STARTER_SYMPTOM_CHIPS = [
  { label: '🤒 Bukhar aur Thakan (Fever & Fatigue)', text: 'Mujhe bukhar aur badan me thakan ho rahi hai' },
  { label: '🗣️ Gale me Kharash / Khasi (Cough & Cold)', text: 'Mere gale me kharash aur sookhi khasi hai' },
  { label: '🤢 Pet me Gas / Apach (Indigestion)', text: 'Mere pet me gas, bharipan aur apach ho raha hai' },
  { label: '🤕 Sir Dard / Mund Peed (Headache)', text: 'Mere sir me dard (mund peed) ho raha hai' },
  { label: '🦵 Kamar aur Jod Dard (Joint Pain)', text: 'Mere ghutno aur kamar me dard hai' },
  { label: '🔥 Acidity aur Jalan (Heartburn)', text: 'Mujhe khatti dakar aur seene me jalan (angaro) ho rahi hai' },
];

const getQuickSymptoms = (lang) => {
  if (lang === 'en') {
    return [
      { emoji: '🌡️', label: 'Fever', value: 'I have a fever and feel fatigued.' },
      { emoji: '🫁', label: 'Cough', value: 'I have a persistent cough and chest congestion.' },
      { emoji: '🤕', label: 'Stomach Pain', value: 'I am experiencing stomach pain.' },
      { emoji: '😣', label: 'Headache', value: 'I have a headache and feel dizzy.' },
    ];
  }
  if (lang === 'hi') {
    return [
      { emoji: '🌡️', label: 'बुखार', value: 'मुझे बुखार है और थकान लग रही है।' },
      { emoji: '🫁', label: 'खांसी', value: 'मुझे खांसी और सीने में जकड़न है।' },
      { emoji: '🤕', label: 'पेट दर्द', value: 'मेरा पेट दर्द हो रहा है।' },
      { emoji: '😣', label: 'सिर दर्द', value: 'मुझे सिर दर्द और चक्कर आ रहे हैं।' },
    ];
  }
  return [
    { emoji: '🌡️', label: 'Bukhar', value: 'Mujhe bukhar hai aur thakan lag rahi hai.' },
    { emoji: '🫁', label: 'Khansi', value: 'Mujhe khansi aur seene mein dard hai.' },
    { emoji: '🤕', label: 'Pet Dard', value: 'Mera pet dard ho raha hai.' },
    { emoji: '😣', label: 'Sar Dard', value: 'Mujhe sar dard aur chakkar aa rahe hain.' },
  ];
};

const getInitialBotMessage = (lang) => {
  if (lang === 'en') {
    return {
      sender: 'bot',
      text: 'Hello! I am Sanjeevani Assistant — your AI health guidance companion (not a doctor).\n\nPlease share your symptoms by typing or speaking. We will ask a few short questions one step at a time before sharing safe next steps.',
      tier: 'Green',
      remedies: [],
      phase: 'GREETING',
    };
  }
  if (lang === 'hi') {
    return {
      sender: 'bot',
      text: 'नमस्ते! मैं संजीवनी स्वास्थ्य सहायक (AI) हूँ — डॉक्टर नहीं।\n\nआराम से अपने मुख्य लक्षण बोलकर या लिखकर बताएं। हम एक-एक करके कुछ सरल सवाल पूछकर आपको सही अगला कदम सुझाएंगे।',
      tier: 'Green',
      remedies: [],
      phase: 'GREETING',
    };
  }
  return {
    sender: 'bot',
    text: 'Namaste! Main Sanjeevani Health Assistant (AI) hoon — doctor nahi.\n\nAaram se apne mukhya lakshan bolkar ya likhkar batayein. Hum ek-ek karke kuch saral sawal poochhkar sahi agla kadam batayenge.',
    tier: 'Green',
    remedies: [],
    phase: 'GREETING',
  };
};

const CHRONIC_SAFEGUARD_KEYS = new Set([
  'hypertension',
  'hyperacidity/pepticulcer',
  'pregnancy',
  'diabetes',
]);

/* ══════════════════════════════════════════════════════════════════════
   Main Chat Component
   ══════════════════════════════════════════════════════════════════ */
export default function Chat() {
  const { lang, setLang, l, t, isHindi, isEnglish, isHinglish, toEnglishDigits, formatDate, textScale, setTextScale } = useLanguage();
  const { reducedMotion } = useTheme();
  const { openEmergencyModal } = useEmergency();
  const { scheduleReminder } = useNotifications();
  const [searchParams] = useSearchParams();
  const convQueryParam = searchParams.get('conv');
  const followupQueryParam = searchParams.get('followup');
  const voiceQueryParam = searchParams.get('voice') === 'true';

  /* State */
  const conversationIdRef = useRef(null);
  if (!conversationIdRef.current) {
    conversationIdRef.current = convQueryParam || createFreshConversationId();
  }
  const [messages, setMessages] = useState(() => [getInitialBotMessage(lang)]);
  const [inputText, setInputText] = useState(() =>
    followupQueryParam ? `Follow-up regarding "${followupQueryParam}": ` : ''
  );
  const [isListening, setIsListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lastFailedText, setLastFailedText] = useState('');
  const activeAbortRef = useRef(null);
  const [showVisionModal, setShowVisionModal] = useState(false);
  const [visionModalScanType, setVisionModalScanType] = useState('auto');
  const [showLiveRoom, setShowLiveRoom] = useState(voiceQueryParam);
  const [showJanAushadhiModal, setShowJanAushadhiModal] = useState(false);
  const [currentFamilyMember, setCurrentFamilyMember] = useState(getActiveFamilyMember);
  const [knownConditions, setKnownConditions] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_conditions') || localStorage.getItem('sanjeevani_known_conditions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((c) => CHRONIC_SAFEGUARD_KEYS.has(c));
      }
    } catch { }
    return [];
  });
  const [currentPhase, setCurrentPhase] = useState('GREETING');
  const [error, setError] = useState(null);
  const [detectedLanguage, setDetectedLanguage] = useState(lang === 'en' ? 'english' : 'hindi');
  const chatScanLanguage = useMemo(() => {
    const hasConversationTurns = messages.length > 1;
    if (hasConversationTurns) {
      const low = String(detectedLanguage || '').toLowerCase();
      if (low === 'hindi' || low === 'hi') return 'hi';
      if (low === 'hinglish') return 'hinglish';
      if (low === 'garhwali' || low === 'garh') return 'garhwali';
      if (messages.slice(1).some((m) => /[\u0900-\u097F]/.test(m.text || ''))) return 'hi';
      if (low === 'english' || low === 'en') return 'en';
    }
    return lang === 'en' ? 'en' : lang === 'hinglish' ? 'hinglish' : lang === 'garhwali' ? 'garhwali' : 'hi';
  }, [messages, detectedLanguage, lang]);
  const [sttLangOverride] = useState(null);
  const [mobileContextOpen, setMobileContextOpen] = useState(false);
  const [showVoiceStudioModal, setShowVoiceStudioModal] = useState(false);
  const [voiceConfig, setVoiceConfig] = useState(() => getCachedVoiceConfig());

  /* Persist only canonical chronic health safeguards across sessions (never transient acute symptoms) */
  useEffect(() => {
    try {
      const persistent = (knownConditions || []).filter((c) => CHRONIC_SAFEGUARD_KEYS.has(c));
      localStorage.setItem('sanjeevani_conditions', JSON.stringify(persistent));
      localStorage.setItem('sanjeevani_known_conditions', JSON.stringify(persistent));
    } catch { }
  }, [knownConditions]);

  const [correctingIdx, setCorrectingIdx] = useState(null);
  const [correctionText, setCorrectionText] = useState('');
  const [backendOnline, setBackendOnline] = useState(null);
  const [speakingMsgIdx, setSpeakingMsgIdx] = useState(null);
  const [downloadingIdx, setDownloadingIdx] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);


  const [showConsentModal, setShowConsentModal] = useState(false);
  const [qrModalData, setQrModalData] = useState(null);
  const [deleteModalConfig, setDeleteModalConfig] = useState({
    isOpen: false,
    type: 'single',
    targetId: null,
    title: '',
    message: '',
  });

  /* Refs */
  const chatEndRef = useRef(null);
  const latestBotRef = useRef(null);
  const chatScrollRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const recorderCtrlRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const stopSpeakingRef = useRef(null);

  /* User scroll handler: detect if user scrolled up to read earlier messages */
  const handleScroll = useCallback((e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    // If user is within 140px of bottom, consider them "at bottom" for auto-scroll
    const atBottom = scrollHeight - scrollTop - clientHeight < 140;
    isNearBottomRef.current = atBottom;
    setShowScrollBottom(!atBottom && scrollHeight > clientHeight + 60);
  }, []);

  /* Auto-scroll: keep start of rich remedy/clinical cards visible on phones instead of scrolling past them */
  useEffect(() => {
    const lastMsg = messages[messages.length - 1];
    const isRichBotCard =
      !loading &&
      messages.length > 1 &&
      lastMsg &&
      lastMsg.sender === 'bot' &&
      !lastMsg.isLiveStreaming &&
      ((lastMsg.remedies && lastMsg.remedies.length > 0) ||
        lastMsg.phase === 'CONCLUDED' ||
        (lastMsg.text && lastMsg.text.length > 260));

    if (isRichBotCard && latestBotRef.current) {
      latestBotRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (isNearBottomRef.current) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading]);
  useEffect(() => {
    if (!isMobileAudioDevice()) inputRef.current?.focus();
  }, []);

  /* Auto-resize textarea height to accommodate multiline text */
  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const scrollHeight = textarea.scrollHeight;
    const minH = isMobileAudioDevice() ? 32 : 38;
    const newHeight = Math.min(Math.max(scrollHeight, minH), 104);
    textarea.style.height = `${newHeight}px`;
  }, [inputText]);

  /* Backend health + non-blocking cold-start prewarm */
  useEffect(() => {
    let ok = true;
    warmVoiceBackend();
    checkBackendHealth().then(v => { if (ok) setBackendOnline(v); });
    return () => { ok = false; };
  }, []);

  /* Cleanup TTS and MediaRecorder on unmount */
  useEffect(() => () => {
    stopSpeakingRef.current?.();
    const ctrl = recorderCtrlRef.current;
    recorderCtrlRef.current = null;
    if (ctrl) {
      try { ctrl.recorder?.stop(); } catch { /* ignore */ }
    }
    if (mediaStreamRef.current) {
      try { mediaStreamRef.current.getTracks().forEach(t => t.stop()); } catch { /* ignore */ }
      mediaStreamRef.current = null;
    }
  }, []);

  /* ── Mobile Virtual Keyboard Accommodation ──────────────────────── */
  /* App.jsx keeps the chat root synchronized with visualViewport.height,
     while Chat.jsx tracks keyboard presence to tighten header/composer spacing
     and keep the latest message tucked right above the input while typing. */
  const chatContainerRef = useRef(null);
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const handleResize = () => {
      const keyboardLikelyOpen = window.innerWidth < 1024 && vv.height < window.screen.height * 0.78;
      setIsKeyboardOpen(keyboardLikelyOpen);
      if (keyboardLikelyOpen && isNearBottomRef.current) {
        setTimeout(() => {
          chatEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
        }, 60);
      }
    };

    vv.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      vv.removeEventListener('resize', handleResize);
    };
  }, []);

  /* Load session history scoped per user */
  const { user } = useAuth();
  const prevUserIdRef = useRef(user?.id);
  useEffect(() => {
    const prevUid = prevUserIdRef.current;
    prevUserIdRef.current = user?.id;
    if (prevUid !== undefined && prevUid !== user?.id && !convQueryParam) {
      conversationIdRef.current = createFreshConversationId();
      setMessages([getInitialBotMessage(lang)]);
      setCurrentPhase('GREETING');
      setVisionModalScanType('auto');
      setDetectedLanguage(lang === 'en' ? 'english' : lang === 'hinglish' ? 'hinglish' : lang === 'garhwali' ? 'garhwali' : 'hindi');
      setError(null);
    }
  }, [user?.id, convQueryParam, lang]);
  const refreshSessions = useCallback(() => {
    fetchServerSessions(user?.id).then(res => {
      if (Array.isArray(res)) setSessions(res);
      else setSessions(listSessions(user?.id));
    }).catch(() => {
      setSessions(listSessions(user?.id));
    });
  }, [user]);

  useEffect(() => {
    refreshSessions();
    getVoiceProviderConfig()
      .then((cfg) => {
        if (cfg) setVoiceConfig(cfg);
      })
      .catch(() => { });
    const onVoiceChange = (e) => {
      if (e.detail) setVoiceConfig(e.detail);
      else setVoiceConfig(getCachedVoiceConfig());
    };
    window.addEventListener('sanjeevani:voice-config-changed', onVoiceChange);
    return () => window.removeEventListener('sanjeevani:voice-config-changed', onVoiceChange);
  }, [user, refreshSessions]);

  const handleFamilyMemberChange = useCallback((member) => {
    setCurrentFamilyMember(member);
    if (member?.knownConditions?.length) {
      setKnownConditions(prev => Array.from(new Set([...prev, ...member.knownConditions])));
    }
  }, []);

  const handleVisionScanComplete = useCallback((scanResult) => {
    if (!scanResult) return;
    const isMedicine =
      scanResult.scan_type === 'prescription_medicine' ||
      scanResult.detected_category === 'medicine_strip' ||
      scanResult.detected_category === 'prescription';
    const baseUserLabel = isMedicine
      ? l('दवा पर्ची / स्ट्रिप की फोटो भेजी गई', 'Uploaded medicine strip/Rx photo for inspection', 'Dawa strip ki photo bheji gayi')
      : l('त्वचा / शरीर लक्षण की फोटो भेजी गई', 'Uploaded skin/body photo for visual inspection', 'Twacha ya body ki photo bheji gayi');
    const userMsg = {
      sender: 'user',
      text: scanResult.user_question ? `${baseUserLabel} — "${scanResult.user_question}"` : baseUserLabel,
      image: scanResult.image_url,
      isDocument: true,
    };

    const resolvedTier = scanResult.recommended_tier || 'Green';
    const resolvedPhase = scanResult.phase || (resolvedTier === 'Red' ? 'EMERGENCY' : 'CONSULTATION');
    const resolvedRemedies = resolvedPhase === 'CONCLUDED' && Array.isArray(scanResult.remedies) ? scanResult.remedies : [];
    const resolvedSummary = resolvedPhase === 'CONCLUDED' ? (scanResult.consultation_summary || null) : null;
    if (scanResult.detected_language) setDetectedLanguage(scanResult.detected_language);

    const botMsg = {
      sender: 'bot',
      conversation_id: conversationIdRef.current,
      text: scanResult.reply_text || scanResult.plain_language_summary || scanResult.key_findings || '',
      tier: resolvedTier,
      phase: resolvedPhase,
      visionAnalysis: scanResult,
      remedies: resolvedRemedies,
      consultation_summary: resolvedSummary,
      flags: scanResult.safety_warnings || [],
      quick_replies: Array.isArray(scanResult.quick_replies) ? scanResult.quick_replies : [],
    };
    setMessages(prev => {
      const nextMsgs = [...prev, userMsg, botMsg];
      recordSessionTurn({
        conversationId: conversationIdRef.current,
        summary: scanResult.classification_label || scanResult.title || (isMedicine ? 'Medicine Strip Observation' : 'Visual Observation'),
        tier: resolvedTier,
        userId: user?.id,
        messages: nextMsgs,
      });
      return nextMsgs;
    });
    setCurrentPhase(resolvedPhase);
    setVisionModalScanType('auto');
    refreshSessions();
  }, [l, user?.id, refreshSessions]);


  const handleFollowUpEscalation = useCallback((followUpData) => {
    const alertMsg = {
      sender: 'bot',
      text: l(
        `ध्यान दें: 24 घंटे बाद भी ${followUpData.condition || 'लक्षण'} में सुधार नहीं हुआ है। यह स्थिति बिगड़ सकती है। कृपया तुरंत 104 या नजदीकी प्राथमिक स्वास्थ्य केंद्र (PHC) से संपर्क करें।`,
        `Attention: No improvement in ${followUpData.condition || 'symptoms'} after 24 hours. Condition may escalate. Please consult a PHC doctor or call 104 immediately.`,
        `Dhyan dein: 24 ghante baad bhi ${followUpData.condition || 'lakshan'} me sudhar nahi hua hai. Kripya turant 104 ya PHC doctor se sampark karein.`
      ),
      tier: 'Amber',
      flags: ['PROACTIVE_FOLLOWUP_WORSENED: Symptoms unresolved after 24h follow-up check-in'],
      phase: 'EMERGENCY',
      remedies: [],
    };
    setMessages(p => [...p, alertMsg]);
    setCurrentPhase('EMERGENCY');
  }, [l]);

  /* ── Handlers ─────────────────────────────────────────────────── */
  const toggleCondition = useCallback(v => {
    setKnownConditions(p => p.includes(v) ? p.filter(c => c !== v) : [...p, v]);
  }, []);

  const handleSelectSession = useCallback(async (session) => {
    if (!session?.conversationId) return;
    try {
      setStoredConversationId(session.conversationId);
      conversationIdRef.current = session.conversationId;
      setVisionModalScanType('auto');
      setError(null);

      // 1. Immediately check and render local cached conversation history
      const localCached = loadSessionMessages(session.conversationId);
      if (localCached && Array.isArray(localCached) && localCached.length > 0) {
        setMessages(localCached);
        const lastBot = [...localCached].reverse().find(m => m.sender === 'bot');
        if (lastBot?.phase) setCurrentPhase(lastBot.phase);
        else setCurrentPhase('CONCLUDED');
      }

      // 2. Fetch server-side consultation details
      const detail = await getConversationDetails(session.conversationId).catch(() => null);

      if (detail && Array.isArray(detail.turns) && detail.turns.length > 0) {
        const latestLang = detail.turns[detail.turns.length - 1]?.detected_language;
        if (latestLang) setDetectedLanguage(latestLang);
        const restored = [getInitialBotMessage(lang)];

        detail.turns.forEach((turn) => {
          const rawUser = turn.raw_user_message;
          if (rawUser) {
            const isScan = /मेडिकल स्कैन|medical scan|scan photo|skin rash/i.test(rawUser);
            // Re-bind image preview from local cache if available
            const localUserMatch = localCached?.find(
              m => m.sender === 'user' && (m.text === rawUser || (isScan && m.image))
            );
            restored.push({
              sender: 'user',
              text: rawUser,
              image: localUserMatch?.image || (isScan ? turn.image_url : null),
              isDocument: isScan,
            });
          }

          if (turn.final_reply_text) {
            const isVision = (
              turn.final_reply_text.includes('Visual Skin') ||
              turn.final_reply_text.includes('Medical scan') ||
              turn.final_reply_text.includes('Findings:') ||
              /मेडिकल स्कैन|medical scan/i.test(rawUser || '')
            );

            const localBotMatch = localCached?.find(
              m => m.sender === 'bot' && m.text === turn.final_reply_text
            );

            const restoredPhase = turn.dialogue_phase || detail.phase || (isVision ? 'CONSULTATION' : 'CONCLUDED');
            const restoredRemedies = restoredPhase === 'CONCLUDED'
              ? (Array.isArray(turn.remedies_served) && turn.remedies_served.length > 0
                  ? turn.remedies_served
                  : (detail.remedies || []))
              : [];
            restored.push({
              sender: 'bot',
              text: turn.final_reply_text,
              spoken_text: turn.final_reply_text,
              tier: turn.tier || session.tier || 'Green',
              flags: Array.isArray(turn.flags) ? turn.flags : [],
              remedies: restoredRemedies,
              phase: restoredPhase,
              visionAnalysis: localBotMatch?.visionAnalysis || (isVision ? (detail.vision_analysis || {
                title: l('तस्वीर का दृश्य अवलोकन', 'Visual Medical Observation', 'Photo Visual Observation'),
                plain_language_summary: turn.final_reply_text,
                recommended_tier: turn.tier || 'Green',
              }) : null),
            });
          }
        });

        setMessages(restored);
        saveSessionMessages(session.conversationId, restored, user?.id);

        const latestTurn = detail.turns[detail.turns.length - 1];
        setCurrentPhase(latestTurn?.dialogue_phase || detail.phase || 'CONCLUDED');
        toast.success(l(`सत्र ${session.conversationId.slice(0, 8)} लोड हुआ`, `Session ${session.conversationId.slice(0, 8)} loaded`, `Session ${session.conversationId.slice(0, 8)} load hua`));
      } else if (!localCached && detail && (detail.final_recommendation || detail.final_reply_text || detail.summary)) {
        const replyText = detail.final_recommendation || detail.final_reply_text || detail.summary;
        const isVision = detail.vision_analysis || replyText.includes('Visual Skin') || replyText.includes('Medical scan');
        const restoredPhase = detail.phase || (isVision ? 'CONSULTATION' : 'CONCLUDED');
        const fallbackMsgs = [
          getInitialBotMessage(lang),
          {
            sender: 'bot',
            text: replyText,
            tier: detail.tier || session.tier || 'Green',
            flags: detail.flags || [],
            remedies: restoredPhase === 'CONCLUDED' ? (detail.remedies || []) : [],
            phase: restoredPhase,
            visionAnalysis: detail.vision_analysis || (isVision ? {
              title: l('तस्वीर का दृश्य अवलोकन', 'Visual Medical Observation', 'Photo Visual Observation'),
              plain_language_summary: replyText,
              recommended_tier: detail.tier || 'Green',
            } : null),
          }
        ];
        setMessages(fallbackMsgs);
        saveSessionMessages(session.conversationId, fallbackMsgs, user?.id);
        setCurrentPhase(detail.phase || 'CONCLUDED');
        toast.success(l(`सत्र ${session.conversationId.slice(0, 8)} लोड हुआ`, `Session ${session.conversationId.slice(0, 8)} loaded`, `Session ${session.conversationId.slice(0, 8)} load hua`));
      } else if (!localCached) {
        setMessages([
          getInitialBotMessage(lang),
          {
            sender: 'bot',
            text: isEnglish
              ? `Previous consultation summary: ${session.summary}`
              : isHindi
                ? `पिछला परामर्श सारांश: ${session.summary}`
                : `Pichla paramarsh sanchhipt: ${session.summary}`,
            tier: session.tier || 'Green',
            remedies: [],
            phase: 'CONCLUDED'
          }
        ]);
        setCurrentPhase('CONCLUDED');
      }
    } catch (err) {
      console.warn('Failed to load session details:', err);
    }
  }, [lang, isEnglish, isHindi, l, user]);

  /* Restore session from URL query param, or start clean isolated session when leaving ?conv= */
  const prevConvParamRef = useRef(convQueryParam);
  useEffect(() => {
    const prevConv = prevConvParamRef.current;
    prevConvParamRef.current = convQueryParam;
    if (convQueryParam) {
      handleSelectSession({ conversationId: convQueryParam });
    } else if (prevConv) {
      conversationIdRef.current = createFreshConversationId();
      setMessages([getInitialBotMessage(lang)]);
      setCurrentPhase('GREETING');
      setVisionModalScanType('auto');
      setDetectedLanguage(lang === 'en' ? 'english' : lang === 'hinglish' ? 'hinglish' : lang === 'garhwali' ? 'garhwali' : 'hindi');
      setError(null);
    }
  }, [convQueryParam, handleSelectSession, lang]);

  const handleNewSession = useCallback(() => {
    conversationIdRef.current = createFreshConversationId();
    setMessages([getInitialBotMessage(lang)]);
    setCurrentPhase('GREETING');
    setVisionModalScanType('auto');
    setDetectedLanguage(lang === 'en' ? 'english' : lang === 'hinglish' ? 'hinglish' : lang === 'garhwali' ? 'garhwali' : 'hindi');
    setKnownConditions([]);
    setError(null);
    inputRef.current?.focus();
    refreshSessions();
    toast.success(l('नया परामर्श सत्र शुरू हुआ', 'New consultation started', 'Naya paramarsh session shuru hua'));
  }, [lang, l, refreshSessions]);

  const handleDeleteSession = useCallback((conversationId, e) => {
    e?.stopPropagation();
    e?.preventDefault();
    setDeleteModalConfig({
      isOpen: true,
      type: 'single',
      targetId: conversationId,
      title: l('परामर्श हटाएं', 'Delete Consultation'),
      message: l('क्या आप इस परामर्श को हटाना चाहते हैं?', 'Are you sure you want to delete this consultation?'),
    });
  }, [l]);

  const handleClearHistory = useCallback(() => {
    setDeleteModalConfig({
      isOpen: true,
      type: 'all',
      targetId: null,
      title: l('संपूर्ण इतिहास साफ करें', 'Clear All Consultation History'),
      message: l('क्या आप सभी परामर्श इतिहास हटाना चाहते हैं? यह वापस नहीं लाया जा सकता।', 'Are you sure you want to delete all consultation history? This cannot be undone.'),
    });
  }, [l]);

  const handleConfirmDelete = useCallback(async () => {
    if (deleteModalConfig.type === 'single') {
      const conversationId = deleteModalConfig.targetId;
      if (!conversationId) return;
      try {
        await deleteSession(conversationId, user?.id);
        setSessions((prev) => prev.filter((s) => s.conversationId !== conversationId));
        if (conversationIdRef.current === conversationId) {
          handleNewSession();
        }
        toast.success(l('परामर्श हटा दिया गया 🗑️', 'Consultation deleted 🗑️'));
      } catch (err) {
        console.warn('Failed to delete session:', err);
        toast.error(l('सत्र हटाने में विफल', 'Failed to delete session'));
      }
    } else if (deleteModalConfig.type === 'all') {
      try {
        await clearSessionHistory(user?.id);
        setSessions([]);
        handleNewSession();
        toast.success(l('संपूर्ण बातचीत इतिहास साफ कर दिया गया 🗑️', 'All consultation history cleared 🗑️'));
      } catch (err) {
        console.warn('Failed to clear session history:', err);
        toast.error(l('इतिहास साफ करने में विफल', 'Failed to clear history'));
      }
    }
  }, [deleteModalConfig, user, handleNewSession, l]);

  /* Fallback to browser SpeechRecognition if MediaRecorder is unavailable */
  const fallbackToWebSpeech = useCallback(() => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      toast.error(l('आपके ब्राउज़र में आवाज़ रिकॉर्डिंग उपलब्ध नहीं है।', 'Voice recording is unavailable in this browser.'));
      setIsListening(false);
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new SR();
    const effectiveLang = sttLangOverride || (detectedLanguage === 'english' ? 'en-IN' : 'hi-IN');
    r.lang = effectiveLang;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = e => {
      setInputText(e.results[0][0].transcript);
      setIsListening(false);
      toast.success(l('आवाज़ पहचानी गई', 'Voice recognized'));
    };
    r.onerror = (err) => {
      setIsListening(false);
      if (err?.error === 'not-allowed') {
        toast.error(getMicErrorMessage({ name: 'NotAllowedError' }, l));
      }
    };
    r.onend = () => setIsListening(false);
    recognitionRef.current = r;
    try {
      r.start();
      setIsListening(true);
      toast(l(`सुन रहा हूँ... (${effectiveLang === 'en-IN' ? 'English' : 'हिंदी'})`, `Listening... (${effectiveLang === 'en-IN' ? 'English' : 'Hindi'})`), { icon: '🎙️' });
    } catch {
      setIsListening(false);
    }
  }, [detectedLanguage, sttLangOverride, l]);

  const stopAndTranscribeRecording = useCallback(async () => {
    const ctrl = recorderCtrlRef.current;
    recorderCtrlRef.current = null;
    setIsListening(false);

    let audioBlob = null;
    if (ctrl) {
      try {
        audioBlob = await ctrl.stop();
      } catch { /* ignore */ }
    }

    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      } catch { /* ignore */ }
      mediaStreamRef.current = null;
    }

    if (!ctrl) return;

    if (!audioBlob || audioBlob.size < 150) {
      toast(l('कोई आवाज़ रिकॉर्ड नहीं हुई। कृपया माइक के पास थोड़ा ज़ोर से बोलें।', 'No audio captured. Please speak closer to the mic and try again.'), { icon: 'ℹ️' });
      return;
    }

    const loadingToast = toast.loading(l('आवाज़ समझ रहे हैं (Sarvam AI)...', 'Transcribing voice (Sarvam AI)...'));
    try {
      const data = await transcribeAudio(audioBlob);
      toast.dismiss(loadingToast);
      if (data?.transcript && data.transcript.trim()) {
        setInputText(data.transcript.trim());
        toast.success(l('आवाज़ पहचानी गई', 'Voice recognized'));
      } else {
        toast(l('कृपया थोड़ा स्पष्ट या ज़ोर से बोलें।', 'Could not hear words clearly — please try speaking again.'), { icon: 'ℹ️' });
      }
    } catch (err) {
      toast.dismiss(loadingToast);
      console.warn('[Chat STT error]:', err);
      toast.error(
        err?.code === 'ECONNABORTED'
          ? l('आवाज़ सर्वर जागने में समय लगा। कृपया 1 बार पुनः बोलकर प्रयास करें।', 'Voice server was waking up and timed out. Please speak again.')
          : l('आवाज़ पहचानने में समस्या आई। कृपया पुनः बोलें या टाइप करें।', 'Could not transcribe audio right now. Please try again or type.')
      );
    }
  }, [l]);

  const startRecordingStream = useCallback(async () => {
    warmVoiceBackend();
    stopSpeakingRef.current?.();
    stopAllVoiceAudio();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      fallbackToWebSpeech();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
      recorderCtrlRef.current = startMediaRecorderCapture(stream, 200);
      setIsListening(true);
      toast(l('सुन रहा हूँ... बोलकर दोबारा माइक दबाएं', 'Listening... tap mic again when done'), { icon: '🎙️' });
    } catch (err) {
      console.warn('[Microphone getUserMedia error]:', err);
      setIsListening(false);
      toast.error(getMicErrorMessage(err, l));
    }
  }, [fallbackToWebSpeech, l]);

  const toggleListening = useCallback(async () => {
    if (isListening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* ignore */ }
      }
      await stopAndTranscribeRecording();
      return;
    }

    const consent = localStorage.getItem('sanjeevani_audio_consent');
    if (consent !== 'granted') {
      setShowConsentModal(true);
      return;
    }

    startRecordingStream();
  }, [isListening, startRecordingStream, stopAndTranscribeRecording]);

  const handleConsentGranted = useCallback(() => {
    localStorage.setItem('sanjeevani_audio_consent', 'granted');
    setShowConsentModal(false);
    toast.success('आवाज़ सहमति दर्ज हुई! बोलिए 🎙️');
    startRecordingStream();
  }, [startRecordingStream]);

  const handleConsentDeclined = useCallback(() => {
    setShowConsentModal(false);
    toast('लिखित परामर्श जारी रखें।', { icon: '⌨️' });
    inputRef.current?.focus();
  }, []);

  const readAloud = useCallback((text, idx, spokenText) => {
    stopSpeakingRef.current?.();
    const candidateText = (spokenText || text || '')
      .replace(/[*_#`~>\[\]]/g, ' ')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    stopSpeakingRef.current = speakText(candidateText, {
      language: detectedLanguage === 'english' || lang === 'en' ? 'en' : 'hi',
      onStart: () => setSpeakingMsgIdx(idx),
      onEnd: () => setSpeakingMsgIdx(cur => cur === idx ? null : cur),
    });
  }, [detectedLanguage, lang]);

  const handleDownloadReport = useCallback(async (msg, idx, format = 'docx') => {
    setDownloadingIdx(`${idx}-${format}`);
    try {
      await downloadConsultationReport({
        conversationId: conversationIdRef.current,
        tier: msg.tier,
        flags: msg.flags ?? [],
        remedies: msg.remedies ?? [],
        consultationSummary: msg.text,
        format,
      });
      toast.success(l(`डॉक्टर के लिए पर्चा डाउनलोड हो गया (${format.toUpperCase()})`, `Prescription downloaded successfully (${format.toUpperCase()})`, `Doctor ke liye parcha download ho gaya (${format.toUpperCase()})`));
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('पर्चा तैयार नहीं हो सका।', 'Failed to generate prescription.', 'Parcha taiyar nahi ho saka.'));
    } finally { setDownloadingIdx(null); }
  }, [l]);

  const inferPhase = response => {
    if (response.phase === 'GUARDRAIL_BLOCKED' || response.guardrail_blocked) return 'GUARDRAIL_BLOCKED';
    if (response.phase === 'EMERGENCY' || response.escalation_triggered || response.tier === 'Red') return 'EMERGENCY';
    if (response.phase === 'CONCLUDED' || response.remedies?.length > 0) return 'CONCLUDED';
    if (response.phase === 'CONSULTATION') return 'CONSULTATION';
    if (response.phase === 'GREETING') return 'GREETING';
    return currentPhase;
  };

  const lastUserText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender === 'user' || messages[i].role === 'user') return messages[i].text;
    }
    return '';
  }, [messages]);

  const lastBotIdx = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender === 'bot') return i;
    }
    return -1;
  }, [messages]);

  const lastBotMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender === 'bot') return messages[i];
    }
    return null;
  }, [messages]);

  const contextualQuickReplies = useMemo(() => {
    if (loading || !lastBotMessage) return [];
    const showDuringConsult =
      currentPhase === 'CONSULTATION' ||
      (lastBotMessage.visionAnalysis && lastBotMessage.phase !== 'CONCLUDED' && currentPhase !== 'EMERGENCY');
    if (!showDuringConsult) return [];
    return deriveContextualQuickReplies(lastBotMessage, lang, detectedLanguage);
  }, [currentPhase, loading, lastBotMessage, lang, detectedLanguage]);

  const cancelActiveRequest = useCallback(() => {
    if (activeAbortRef.current) {
      try {
        activeAbortRef.current.abort();
      } catch { /* ignore */ }
      activeAbortRef.current = null;
    }
    setLoading(false);
  }, []);

  const sendText = useCallback(async rawText => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;
    setInputText('');
    setError(null);
    setLastFailedText('');
    isNearBottomRef.current = true;
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' }), 50);
    setMessages(p => [...p, { sender: 'user', text: trimmed, timestamp: new Date().toISOString() }]);
    setLoading(true);

    const controller = new AbortController();
    activeAbortRef.current = controller;
    let timeoutHandle = null;

    try {
      let streamedText = '';
      let placeholderAdded = false;

      // Enforce client-side timeout (~45s) aligned with axios timeout
      const timeoutPromise = new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => {
          controller.abort();
          reject(new Error(l('उत्तर आने में 45 सेकंड से अधिक समय लगा। कृपया पुनः प्रयास करें।', 'Response timed out after 45 seconds. Please retry.')));
        }, 45000);
      });

      const streamingPromise = streamChatMessage(
        {
          conversation_id: conversationIdRef.current,
          message: trimmed,
          signal: controller.signal,
          patient_context: {
            known_conditions: knownConditions,
            age: currentFamilyMember?.age,
            gender: currentFamilyMember?.gender,
          },
          language_hint: /\b(?:hindi|devanagari)\b/i.test(trimmed)
            ? 'hi'
            : /\b(?:garhwali|pahadi)\b/i.test(trimmed)
              ? 'garhwali'
              : /\b(?:english|angrezi)\b/i.test(trimmed)
                ? 'en'
                : lang === 'en'
                  ? 'en'
                  : lang === 'hinglish'
                    ? 'hinglish'
                    : 'hi',

          include_audio: false,
          voice_gender: 'female',
        },
        null,
        [],
        'auto',
        false,
        'female',
        {
          signal: controller.signal,
          onToken: (chunk) => {
            streamedText += chunk;
            setMessages(p => {
              const last = p[p.length - 1];
              if (last && last.sender === 'bot' && last.isLiveStreaming) {
                const updated = [...p];
                updated[updated.length - 1] = {
                  ...last,
                  text: streamedText,
                };
                return updated;
              } else if (!placeholderAdded) {
                placeholderAdded = true;
                return [
                  ...p,
                  {
                    sender: 'bot',
                    text: streamedText,
                    isLiveStreaming: true,
                    tier: 'Green',
                    phase: 'CONSULTATION',
                    remedies: [],
                  }
                ];
              }
              return p;
            });
          },
          onComplete: () => {
            // handled below when Promise resolves
          },
          onError: (streamErr) => {
            console.warn('[ChatStream fallback note]:', streamErr);
          },
        }
      );

      const res = await Promise.race([streamingPromise, timeoutPromise]);

      if (res.detected_language) setDetectedLanguage(res.detected_language);
      const phase = (res.phase !== undefined && res.phase !== null && res.phase !== '') ? res.phase : inferPhase(res);
      setCurrentPhase(phase);

      if (Array.isArray(res.detected_conditions) && res.detected_conditions.length > 0) {
        setKnownConditions(prev => {
          const updated = Array.from(new Set([...prev, ...res.detected_conditions]));
          const persistent = updated.filter((c) => CHRONIC_SAFEGUARD_KEYS.has(c));
          try {
            localStorage.setItem('sanjeevani_conditions', JSON.stringify(persistent));
            localStorage.setItem('sanjeevani_known_conditions', JSON.stringify(persistent));
          } catch { }
          if (user?.id && localStorage.getItem('sanjeevani_token') && persistent.length > 0) {
            import('../api/authClient').then(({ updateUserProfile }) => {
              updateUserProfile({ comorbidities: persistent.join(', ') }).catch(() => {});
            }).catch(() => {});
          }
          return updated;
        });
      }

      const finalBotMsg = {
        sender: 'bot',
        conversation_id: conversationIdRef.current,
        text: res.reply_text,
        spoken_text: res.spoken_reply_text || res.reply_text,
        tier: res.tier,
        flags: res.flags ?? [],
        remedies: res.remedies ?? [],
        blocked_remedies: res.blocked_remedies ?? [],
        detected_conditions: res.detected_conditions ?? [],
        symptom_profile: res.symptom_profile ?? null,
        escalation: res.escalation_triggered,
        phase,
        consultation_summary: res.consultation_summary,
        requestImageUpload: Boolean(res.request_image_upload),
        suggestedScanType: res.suggested_scan_type || null,
        quick_replies: Array.isArray(res.quick_replies) ? res.quick_replies : [],
        is_offline_fallback: Boolean(res.is_offline_fallback),
        isLiveStreaming: false,
      };

      setMessages(p => {
        const last = p[p.length - 1];
        let nextMsgs;
        if (last && last.sender === 'bot' && last.isLiveStreaming) {
          const updated = [...p];
          updated[updated.length - 1] = finalBotMsg;
          nextMsgs = updated;
        } else {
          nextMsgs = [...p, finalBotMsg];
        }
        recordSessionTurn({
          conversationId: conversationIdRef.current,
          summary: trimmed,
          tier: res.tier,
          userId: user?.id,
          messages: nextMsgs,
        });
        return nextMsgs;
      });

      refreshSessions();

      // Persist concluded or escalated consultations to localStorage under sanjeevani_consultations
      if (phase === 'CONCLUDED' || phase === 'EMERGENCY' || res.escalation_triggered || res.tier === 'Red') {
        try {
          const stored = JSON.parse(localStorage.getItem('sanjeevani_consultations') || '[]');
          const firstUserSymptom = messages.find(m => m.sender === 'user' || m.role === 'user')?.text || trimmed;
          const newEntry = {
            id: Date.now(),
            date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
            symptom: firstUserSymptom,
            tier: res.tier || (phase === 'EMERGENCY' ? 'Red' : 'Green'),
            status: res.remedies?.length
              ? res.remedies[0].remedy_name
              : (res.tier === 'Red' || phase === 'EMERGENCY' ? '108 Emergency Alert' : 'PHC Referral'),
          };
          localStorage.setItem('sanjeevani_consultations', JSON.stringify([newEntry, ...stored.filter(item => item.id !== newEntry.id)].slice(0, 20)));
        } catch (e) {
          console.warn('Failed to sync consultation to localStorage:', e);
        }
      }

      if (phase === 'EMERGENCY' || res.escalation_triggered || res.tier === 'Red') {
        openEmergencyModal({
          source: 'chat_red_triage_auto',
          reason: trimmed,
          flags: Array.isArray(res.flags) ? res.flags : ['Red-tier emergency detected in consultation'],
          autoTriggered: true,
        });
      }

      if (phase === 'CONCLUDED' && res.remedies?.length > 0) {
        const fuCondition = res.consultation_summary?.condition || trimmed;
        const createdFu = scheduleFollowUp({
          conversationId: conversationIdRef.current,
          condition: fuCondition,
          tier: res.tier,
          patientName: currentFamilyMember?.name || 'Self',
          queryText: trimmed,
        });
        scheduleReminder({
          client_uid: createdFu?.id || `fu-${conversationIdRef.current}`,
          category: 'followup',
          title: `Health Check-In: ${fuCondition}`,
          body: trimmed
            ? `How is "${trimmed.slice(0, 90)}" feeling now?`
            : `How are your symptoms for ${fuCondition} progressing?`,
          schedule_kind: 'once',
          delay_minutes: 24 * 60,
          target_url: `/mitra/chat?conv=${encodeURIComponent(conversationIdRef.current)}&followup=${encodeURIComponent(fuCondition)}`,
          meta: {
            conversationId: conversationIdRef.current,
            condition: fuCondition,
            queryText: trimmed,
            followUpId: createdFu?.id,
          },
        });
      }
    } catch (err) {
      if (err?.name === 'AbortError' || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        setMessages(p => p.filter(m => !m.isLiveStreaming));
        setLastFailedText(trimmed);
        setError(l('संदेश बीच में रोका गया। आप चाहें तो पुनः भेज सकते हैं।', 'Request cancelled. You can retry whenever ready.'));
        return;
      }
      setLastFailedText(trimmed);
      setError(err?.response?.data?.detail ?? err.message ?? 'Connection error');
      // Deliberately conservative fail-safe check to prevent emergency downgrade during network dropouts; not a full triage replacement.
      const fallbackCheck = evaluateLocalRedFlags(trimmed);
      if (fallbackCheck.isRed) {
        setCurrentPhase('EMERGENCY');
        openEmergencyModal({
          source: 'chat_offline_red_auto',
          reason: trimmed,
          flags: [fallbackCheck.flag || 'Emergency symptom keyword detected'],
          autoTriggered: true,
        });
        setMessages(p => {
          const filtered = p.filter(m => !m.isLiveStreaming);
          const nextEmergencyMsgs = [...filtered, {
            sender: 'bot',
            text: l(
              'चेतावनी: आपातकालीन लक्षण पहचाने गए हैं। नेटवर्क उपलब्ध न होने के कारण कृपया तुरंत 108 एम्बुलेंस को कॉल करें।',
              'Warning: Emergency symptoms detected. Network unavailable, please call 108 ambulance immediately.'
            ),
            tier: 'Red',
            flags: [fallbackCheck.flag || 'CLIENT_FALLBACK_FLAG: possible emergency — network unavailable, please call 108'],
            remedies: [],
            escalation: true,
            phase: 'EMERGENCY',
            is_offline_fallback: true,
          }];
          recordSessionTurn({
            conversationId: conversationIdRef.current,
            summary: trimmed,
            tier: 'Red',
            userId: user?.id,
            messages: nextEmergencyMsgs,
          });
          return nextEmergencyMsgs;
        });
      } else {
        const offlineRes = processOfflineConsultation(trimmed, knownConditions, conversationIdRef.current, messages);
        const resolvedPhase = offlineRes.phase || 'CONCLUDED';
        setCurrentPhase(resolvedPhase);
        setMessages(p => {
          const filtered = p.filter(m => !m.isLiveStreaming);
          const nextOfflineMsgs = [...filtered, {
            sender: 'bot',
            text: offlineRes.reply_text,
            tier: offlineRes.tier,
            flags: offlineRes.flags || [],
            remedies: offlineRes.remedies || [],
            escalation: offlineRes.escalation_triggered,
            phase: resolvedPhase,
            consultation_summary: offlineRes.consultation_summary,
            is_offline_fallback: true,
          }];
          recordSessionTurn({
            conversationId: conversationIdRef.current,
            summary: trimmed,
            tier: offlineRes.tier,
            userId: user?.id,
            messages: nextOfflineMsgs,
          });
          return nextOfflineMsgs;
        });
        refreshSessions();
        try {
          queueOfflineChat(offlineRes);
        } catch (qErr) {
          console.warn('[OfflineSync] Failed to queue chat encounter:', qErr);
        }
      }
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      activeAbortRef.current = null;
      setLoading(false);
      if (!isMobileAudioDevice()) inputRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, knownConditions, currentPhase, refreshSessions, messages]);

  const handleCorrectionSubmit = useCallback((e) => {
    e?.preventDefault();
    if (!correctionText.trim()) return;
    const corrected = correctionText.trim();
    setCorrectingIdx(null);
    sendText(`[CORRECTION] ${corrected}`);
  }, [correctionText, sendText]);

  const handleSend = useCallback(e => { e?.preventDefault(); sendText(inputText); }, [inputText, sendText]);
  const handleKeyDown = useCallback(e => { if (e.key === 'Enter' && !e.shiftKey) handleSend(e); }, [handleSend]);

  /* ── Derived UI ──────────────────────────────────────────────── */
  const isEmptyChat = messages.length === 1 && messages[0].sender === 'bot';

  const orbState = loading ? 'thinking'
    : isListening ? 'listening'
      : speakingMsgIdx !== null ? 'speaking'
        : currentPhase === 'EMERGENCY' ? 'emergency'
          : 'idle';

  const stateLabel = { idle: 'Taiyar hoon', listening: 'Sun raha hoon…', thinking: 'Soch raha hoon…', speaking: 'Bol raha hoon…', emergency: 'Tatkal!' }[orbState] || '';
  const stateColor = { idle: '#5A7855', listening: '#D4A359', thinking: '#6B8DB5', speaking: '#8ED14C', emergency: '#B85042' }[orbState] || '#5A7855';

  const latestSymptomProfile = messages[messages.length - 1]?.symptom_profile || null;
  const activeTier = messages.slice().reverse().find(m => m.tier)?.tier || 'Green';

  const getPhaseDescription = () => {
    switch (currentPhase) {
      case 'GREETING':
        return l('स्वागत एवं प्रारंभिक लक्षण intake', 'Welcome & initial symptom intake', 'Swagat aur initial intake');
      case 'CONSULTATION':
        return messages.length <= 2
          ? l('लक्षण अवधि व तीव्रता निर्धारण', 'Symptom characterization & duration', 'Lakshan avadhi aur tivrata nirdharan')
          : l('संबंधित लक्षण व नैदानिक मूल्यांकन', 'Associated symptoms & clinical safety assessment', 'Sambandhit lakshan aur safety assessment');
      case 'CONCLUDED':
        return l('सत्यापित आयुष नुस्खे व सलाह प्रस्तुत', 'Verified AYUSH remedy & clinical advice delivered', 'Satyapit upchar aur salah');
      case 'EMERGENCY':
        return l('आपातकालीन 108 अस्पताल रेफरल', 'Immediate 108 hospital escalation', 'Apatkaleen 108 hospital referral');
      default:
        return l('नैदानिक परामर्श प्रगति पर', 'Clinical consultation in progress', 'Paramarsh pragati par');
    }
  };

  const activeVoicePrimary = voiceConfig?.primary || voiceConfig?.provider || 'bhashini';
  const activeVoiceLabel =
    activeVoicePrimary === 'sarvam'
      ? `Sarvam • ${voiceConfig?.sarvam_speaker ? voiceConfig.sarvam_speaker.charAt(0).toUpperCase() + voiceConfig.sarvam_speaker.slice(1) : 'Meera'}`
      : `Bhashini • ${voiceConfig?.bhashini_gender === 'male' ? l('पुरुष', 'Male') : l('महिला', 'Female')}`;

  /* Reusable Clinical Context Cards (Shared between Desktop Rail & Mobile Sheet) */
  const renderClinicalContextCards = () => (
    <div className="space-y-4">
      {/* 1. Patient & Family Context */}
      <div className="clean-card p-4 sm:p-5">
        <FamilyProfileSelector onProfileChange={handleFamilyMemberChange} />
      </div>

      {/* 2. Consultation Stage & Triage Stepper */}
      <div className="clean-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif font-bold text-sm text-primary flex items-center gap-1.5">
            <Stethoscope className="w-4 h-4 text-forest dark:text-sage" />
            <span>{l('परामर्श प्रगति', 'Consultation Progress')}</span>
          </h3>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-forest-subtle text-forest dark:text-sage border border-border-subtle uppercase tracking-wider">
            {currentPhase}
          </span>
        </div>

        <PhaseProgress
          currentPhase={currentPhase}
          turnCount={messages.length}
          symptomProfile={latestSymptomProfile}
        />

        <p className="text-xs text-secondary leading-relaxed bg-surface-secondary p-3 rounded-xl border border-border-subtle">
          {getPhaseDescription()}
        </p>
      </div>

      {/* 3. Pre-existing Conditions & NetworkX Safety Shield */}
      <div className="clean-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif font-bold text-sm text-primary flex items-center gap-1.5">
            <HeartPulse className="w-4 h-4 text-terracotta" />
            <span>{l('स्वास्थ्य प्रोफ़ाइल व सुरक्षा', 'Health Safeguards')}</span>
          </h3>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-surface-secondary border border-border-subtle text-secondary">
            {knownConditions.length} {l('सक्रिय', 'Active')}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {getComorbidityOptions(l).map((opt) => {
            const on = knownConditions.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleCondition(opt.value)}
                aria-pressed={on}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl font-semibold transition-all text-xs border cursor-pointer ${
                  on
                    ? 'bg-forest text-white border-forest shadow-2xs'
                    : 'bg-surface-secondary text-secondary hover:text-primary border-border-subtle'
                }`}
              >
                <span>{opt.icon}</span>
                <span>{on ? '✓ ' : ''}{opt.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-muted leading-relaxed bg-surface-secondary p-3 rounded-xl border border-border-subtle flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-tier-green-text shrink-0 mt-0.5" />
          <span>
            {l(
              'सक्रिय स्थितियां नेटवर्क-एक्स सुरक्षा ग्राफ द्वारा अनुचित जड़ी-बूटियों को स्वतः हटा देती हैं।',
              'Active conditions automatically filter out contraindicated herbs via the NetworkX Safety Graph.'
            )}
          </span>
        </p>
      </div>

      {/* 4. Audio Engine & Model Preferences */}
      <div className="clean-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif font-bold text-sm text-primary flex items-center gap-1.5">
            <AudioWaveform className="w-4 h-4 text-forest dark:text-sage" />
            <span>{l('आवाज़ और ऑडियो मॉडल', 'Audio Engine & Voice')}</span>
          </h3>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-tier-green-bg text-tier-green-text border border-tier-green-border">
            {activeVoicePrimary === 'sarvam' ? 'Sarvam' : 'Bhashini'}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-primary truncate">{activeVoiceLabel}</p>
            <p className="text-xs text-muted truncate">
              {activeVoicePrimary === 'sarvam'
                ? l('बुलबुल v3 न्यूरल वाणी सक्रिय', 'Bulbul v3 Neural HD Active')
                : l('भाषिणी इंडिक राष्ट्रीय वाणी सक्रिय', 'Bhashini Indic Coqui Active')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileContextOpen(false);
              setShowVoiceStudioModal(true);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-forest text-white hover:bg-forest-hover text-xs font-bold shrink-0 cursor-pointer transition-colors"
          >
            {l('मॉडल बदलें', 'Change')}
          </button>
        </div>

        <Link
          to="/mitra/screen"
          className="flex items-center justify-between p-3 rounded-xl bg-surface-secondary hover:bg-forest-subtle text-primary border border-border-subtle transition-all text-xs font-semibold group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-surface text-terracotta border border-border-subtle flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold">{l('प्रारंभिक नेत्र जांच', 'Preliminary Eye Check')}</div>
              <div className="text-xs text-muted">{l('एनीमिया व पीलिया परीक्षण', 'Anemia & jaundice scan')}</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-muted group-hover:text-forest dark:group-hover:text-sage group-hover:translate-x-0.5 transition-all" />
        </Link>

        {sessions.length > 0 && (
          <div className="pt-2 border-t border-border-subtle space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-muted">
              <span>{l('हाल के सत्र', 'Recent Consults')}</span>
              <button
                type="button"
                onClick={() => {
                  setMobileContextOpen(false);
                  setShowHistoryDrawer(true);
                }}
                className="text-forest dark:text-sage hover:underline cursor-pointer"
              >
                {l('सभी देखें', 'View All')} ({sessions.length})
              </button>
            </div>
            <div className="space-y-1">
              {sessions.slice(0, 3).map((s) => (
                <button
                  key={s.conversationId}
                  type="button"
                  onClick={() => {
                    handleSelectSession(s);
                    setMobileContextOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-surface-secondary text-xs flex items-center gap-2 cursor-pointer text-secondary hover:text-primary transition-colors min-h-[44px]"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      s.tier === 'Red' ? 'bg-[#B42824]' : s.tier === 'Yellow' ? 'bg-[#C97A24]' : 'bg-[#1E6B47]'
                    }`}
                  />
                  <span className="truncate flex-1 font-medium">{s.summary || 'Consultation'}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => openEmergencyModal({ source: 'chat_rail_sos', reason: `Consultation (${currentPhase}) Emergency SOS` })}
            className="btn-emergency min-h-[44px] text-xs py-2 px-3 rounded-xl cursor-pointer"
            title="Open Safe Emergency & Family Call Layer"
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
            <span>108 SOS</span>
          </button>
          <a
            href="tel:104"
            className="btn-secondary min-h-[44px] text-xs py-2 px-3 rounded-xl"
            title="104 National Health Helpline"
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
            <span>104 Advice</span>
          </a>
        </div>
      </div>
    </div>
  );

  /* ══════════════════════════════════════════════════════════════
     RENDER — Modern Split Clinical Consultation Studio
     ════════════════════════════════════════════════════════════ */
  return (
    <div
      ref={chatContainerRef}
      className="max-w-[1380px] mx-auto px-0 sm:px-4 lg:px-6 pt-0 sm:pt-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:pb-3 h-full flex-1 w-full overflow-hidden flex flex-col min-h-0"
      style={{ fontSize: `${textScale}rem` }}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 grid-rows-[minmax(0,1fr)] gap-4 h-full overflow-hidden flex-1 min-h-0">

        {/* ════════════════════════════════════════════════════════
            LEFT / PRIMARY CONVERSATION STUDIO (8 COLS)
            ════════════════════════════════════════════════════ */}
        <div className="lg:col-span-8 flex flex-col h-full bg-surface rounded-none sm:rounded-3xl border-0 sm:border border-border-subtle shadow-none sm:shadow-card overflow-hidden relative min-h-0">

          {/* Calm Unified Consultation Header Bar (Frosted Glass + Status Indicator) */}
          <header className={`px-2.5 sm:px-5 ${(isKeyboardOpen || isComposerFocused) ? 'py-1 sm:py-3' : 'py-1.5 sm:py-3'} border-b border-border-subtle flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 bg-surface/92 backdrop-blur-md z-10`}>
            {/* Left: Doctor Avatar, Active Patient, Live Stage */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileContextOpen(true)}
                className="lg:hidden min-h-[44px] min-w-[44px] h-11 w-11 rounded-xl bg-surface-secondary/90 hover:bg-forest-subtle border border-border-subtle text-primary flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                aria-label={l('मरीज व सुरक्षा पैनल खोलें', 'Open patient & safety panel')}
                title={l('मरीज प्रोफ़ाइल व सुरक्षा', 'Patient profile & safeguards')}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowLiveRoom(true)}
                className="relative min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage"
                aria-label={l('लाइव आवाज़ कक्ष शुरू करें', 'Start live voice room')}
                title={l('लाइव आवाज़ कक्ष शुरू करें', 'Start live voice consultation')}
              >
                <SanjeevaniOrb
                  state={isListening ? 'listening' : loading ? 'thinking' : speakingMsgIdx !== null ? 'speaking' : 'idle'}
                  size={28}
                />
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="font-serif font-bold text-sm sm:text-base text-primary truncate leading-tight">
                    {l('संजीवनी सहायक (AI)', 'Sanjeevani Assistant')}
                  </h1>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      loading
                        ? `bg-amber-gold ${reducedMotion ? '' : 'animate-pulse'}`
                        : backendOnline === false
                          ? 'bg-tier-yellow-accent'
                          : 'bg-tier-green-accent'
                    }`}
                    title={loading ? 'Thinking' : backendOnline === false ? 'Offline Mode' : 'Assistant Online'}
                  />
                  {currentFamilyMember?.name && (
                    <button
                      type="button"
                      onClick={() => setMobileContextOpen(true)}
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold border border-forest/15 dark:border-sage/25 truncate max-w-[140px] cursor-pointer lg:pointer-events-none"
                    >
                      <User className="w-3 h-3 shrink-0" />
                      <span className="truncate">{currentFamilyMember.name}</span>
                    </button>
                  )}
                  {activeTier !== 'Green' && (
                    <div className="hidden sm:inline-flex shrink-0">
                      <TierBadge tier={activeTier} size="sm" />
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted truncate leading-tight mt-0.5 hidden sm:block">
                  {getPhaseDescription()}
                </p>
              </div>
            </div>

            {/* Right Toolbar: Desktop Audio Switcher + Live Voice Call + History + Reset */}
            <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0">
              <VoiceProviderSwitcher
                mode="compact"
                onCustomize={() => setShowVoiceStudioModal(true)}
                className="hidden md:flex"
              />

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowLiveRoom(true)}
                  className="btn-primary min-h-[44px] text-xs px-3.5 rounded-xl cursor-pointer"
                  title={l('हाथ-मुक्त लाइव आवाज़ कॉल', 'Hands-free Live Voice Call')}
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">{l('लाइव कॉल', 'Live Voice')}</span>
                  <span className="sm:hidden">{l('बोलें', 'Voice')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(true)}
                  className="btn-secondary min-h-[44px] min-w-[44px] p-0 rounded-xl cursor-pointer shrink-0 bg-surface-secondary/70 border-border-subtle"
                  aria-label={l('परामर्श इतिहास खोलें', 'Open session history')}
                  title={l('परामर्श इतिहास', 'Session History')}
                >
                  <Clock className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleNewSession}
                  className="btn-secondary min-h-[44px] min-w-[44px] p-0 rounded-xl cursor-pointer shrink-0 bg-surface-secondary/70 border-border-subtle"
                  aria-label={l('नया परामर्श सत्र शुरू करें', 'Start new session')}
                  title={l('नया सत्र शुरू करें', 'New Consultation')}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Main Scrollable Stage: Consultation Studio Launchpad OR Live Thread */}
          <div
            ref={chatScrollRef}
            onScroll={handleScroll}
            aria-live="polite"
            aria-relevant="additions text"
            className="flex-1 overflow-y-auto px-2.5 sm:px-6 py-2.5 sm:py-5 min-h-0 relative overscroll-contain bg-mist/40 bg-topo-pattern bg-[radial-gradient(ellipse_at_top,rgba(31,81,67,0.06),transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(78,227,168,0.07),transparent_65%)]"
          >
            {/* Status Banners placed inside scrollable flow so they never pin over mobile chat space */}
            {backendOnline === false && (
              <div className="max-w-3xl mx-auto mb-2.5 bg-tier-yellow-bg border border-tier-yellow-border rounded-xl px-3 py-2 flex items-start gap-2 text-xs text-tier-yellow-text animate-fadeIn">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <strong className="font-bold mr-1">{l('ऑफ़लाइन मोड सक्रिय:', 'Offline Mode:')}</strong>
                  <span>
                    {l('सर्वर उपलब्ध न होने के कारण स्थानीय सलाह चल रही है।', 'Using on-device offline guidance.')}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="max-w-3xl mx-auto mb-2.5 bg-tier-red-bg border border-tier-red-border rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-tier-red-text animate-fadeIn">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words leading-snug">
                    <strong className="font-bold mr-1">{l('सूचना:', 'Notice:')}</strong>
                    {error}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {lastFailedText && !loading && (
                    <button
                      type="button"
                      onClick={() => sendText(lastFailedText)}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-surface text-primary border border-tier-red-border hover:bg-surface-secondary font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>{l('दोबारा भेजें', 'Retry')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-black/5 flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label={l('सूचना बंद करें', 'Dismiss notice')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <FollowUpBanner onEscalate={handleFollowUpEscalation} />
            {isEmptyChat ? (
              <div className="max-w-3xl mx-auto py-1 sm:py-4 space-y-3.5 sm:space-y-5 animate-fadeIn">
                <GuestAccessNotice compact />
                {/* Serene AI Companion Hero */}
                <div className="rounded-2xl sm:rounded-3xl bg-surface/85 dark:bg-surface/90 border border-border-subtle p-3.5 sm:p-6 shadow-xs space-y-2 sm:space-y-3 backdrop-blur-sm">
                  <div className="flex items-start gap-3 sm:gap-4">
                    <div className="shrink-0 hidden sm:flex items-center justify-center p-1.5 rounded-2xl bg-sage-wash border border-forest/15 dark:border-sage/20">
                      <SanjeevaniOrb state="idle" size={44} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold border border-forest/15 dark:border-sage/25">
                          <BotanicalSprigAccent className="w-3.5 h-3.5" />
                          <span>{l('हिमालयी क्लिनिकल व आयुष परामर्श', 'Himalayan Clinical & AYUSH Consult')}</span>
                        </span>
                        {knownConditions.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-tier-green-bg text-tier-green-text border border-tier-green-border text-xs font-bold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{knownConditions.length} {l('सुरक्षा नियम सक्रिय', 'Safety Guards Active')}</span>
                          </span>
                        )}
                      </div>

                      <h2 className="font-serif text-lg sm:text-2xl font-bold text-primary tracking-tight leading-snug">
                        {l(
                          `नमस्ते${user?.name ? `, ${user.name}` : ''} — आज आपकी सेहत कैसी है?`,
                          `Hello${user?.name ? `, ${user.name}` : ''} — how are you feeling today?`,
                          `Namaste${user?.name ? `, ${user.name}` : ''} — aaj aapki sehat kaisi hai?`
                        )}
                      </h2>
                      <p className="hidden sm:block text-xs sm:text-sm text-secondary leading-relaxed">
                        {l(
                          'बोलकर अपनी तकलीफ बताएं, दवा पर्चा/चकत्ते की तस्वीर अपलोड करें, या नीचे सामान्य लक्षण चुनें। आपकी स्वास्थ्य स्थिति के अनुसार सुरक्षित आयुष सलाह व आपातकालीन जांच तुरंत मिलेगी।',
                          'Describe symptoms in your own language, scan a medicine strip or skin photo, or start from a clinical pathway below.'
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Primary Entry Modes Bento */}
                <div className="grid grid-cols-2 gap-2 sm:gap-3.5">
                  <button
                    type="button"
                    onClick={() => setShowLiveRoom(true)}
                    className="clean-card-interactive p-3 sm:p-4 text-left flex flex-col justify-between gap-2.5 cursor-pointer group hover:-translate-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-terracotta text-white flex items-center justify-center shadow-xs shrink-0">
                        <Mic className="w-4 h-4 sm:w-5 sm:h-5" />
                      </span>
                      <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-secondary text-secondary border border-border-subtle">
                        <Volume2 className="w-3 h-3 text-forest dark:text-sage" />
                        <span>{activeVoiceLabel}</span>
                      </span>
                    </div>
                    <div>
                      <h3 className="font-serif font-bold text-xs sm:text-base text-primary group-hover:text-forest dark:group-hover:text-sage leading-snug">
                        {l('बोलकर परामर्श लें', 'Hands-Free Voice')}
                      </h3>
                      <p className="hidden sm:block text-xs text-muted mt-1 leading-relaxed">
                        {l('बिना टाइप किए हिंदी, गढ़वाली या अंग्रेजी में बात करें।', 'Speak naturally with Sarvam or Bhashini Indic voice.')}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setVisionModalScanType('auto'); setShowVisionModal(true); }}
                    className="clean-card-interactive p-3 sm:p-4 text-left flex flex-col justify-between gap-2.5 cursor-pointer group hover:-translate-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-info-bg text-info-text border border-info-border flex items-center justify-center shrink-0">
                        <Camera className="w-4 h-4 sm:w-5 sm:h-5" />
                      </span>
                      <span className="hidden sm:inline-block text-xs font-bold px-2.5 py-0.5 rounded-full bg-info-bg text-info-text border border-info-border">
                        {l('प्रारंभिक स्कैन', 'Photo Check')}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-serif font-bold text-xs sm:text-base text-primary group-hover:text-forest dark:group-hover:text-sage leading-snug">
                        {l('फोटो / दवा स्कैन', 'Scan Rx or Skin')}
                      </h3>
                      <p className="hidden sm:block text-xs text-muted mt-1 leading-relaxed">
                        {l('दवा की स्ट्रिप, पर्चा या त्वचा के लक्षण की जांच करें।', 'Analyze medicine strips, prescriptions, or skin photos.')}
                      </p>
                    </div>
                  </button>
                </div>

                {/* 2x2 Structured Symptom Pathways Grid (Compact 2-Col on Phone too) */}
                <div className="space-y-1.5 sm:space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted">
                      {l('त्वरित स्वास्थ्य मार्ग', 'Common Guided Topics')}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        sendText(
                          isEnglish
                            ? 'I have a sudden fever, body fatigue and severe headache'
                            : 'मुझे तेज़ बुखार, बदन दर्द और सिर में दर्द (मुंड पीड़) हो रहा है'
                        )
                      }
                      className="clean-card-interactive p-2.5 sm:p-3.5 text-left flex items-center sm:items-start gap-2 sm:gap-3 cursor-pointer group min-h-[52px] sm:min-h-[74px]"
                    >
                      <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-tier-red-bg text-tier-red-text border border-tier-red-border flex items-center justify-center shrink-0">
                        <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-serif font-bold text-xs sm:text-sm text-primary group-hover:text-forest dark:group-hover:text-sage truncate">
                            {l('बुखार व सिर दर्द', 'Fever & Headache')}
                          </h4>
                          <span className="hidden sm:inline-block text-xs font-bold px-2 py-0.5 rounded-full bg-tier-red-bg text-tier-red-text shrink-0">
                            Quick Check
                          </span>
                        </div>
                        <p className="hidden sm:block text-xs text-muted mt-0.5 line-clamp-1">
                          {l('बुखार और खतरे के संकेतों की जांच', 'Check fever & warning signs')}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        sendText(
                          isEnglish
                            ? 'Please suggest AYUSH home remedy for dry cough and throat congestion'
                            : 'गले में खराश और सूखी खांसी के लिए सुरक्षित घरेलू देखभाल बताएं'
                        )
                      }
                      className="clean-card-interactive p-2.5 sm:p-3.5 text-left flex items-center sm:items-start gap-2 sm:gap-3 cursor-pointer group min-h-[52px] sm:min-h-[74px]"
                    >
                      <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-tier-green-bg text-tier-green-text border border-tier-green-border flex items-center justify-center shrink-0">
                        <Leaf className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-serif font-bold text-xs sm:text-sm text-primary group-hover:text-forest dark:group-hover:text-sage truncate">
                            {l('खांसी व गला', 'Cough & Throat')}
                          </h4>
                          <span className="hidden sm:inline-block text-xs font-bold px-2 py-0.5 rounded-full bg-tier-green-bg text-tier-green-text shrink-0">
                            Home Care
                          </span>
                        </div>
                        <p className="hidden sm:block text-xs text-muted mt-0.5 line-clamp-1">
                          {l('पारंपरिक काढ़ा और आराम निर्देश', 'Traditional supportive home care')}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        sendText(
                          isEnglish
                            ? 'My blood pressure is fluctuating and I feel anxious'
                            : 'मेरा बीपी घट-बढ़ रहा है और घबराहट हो रही है'
                        )
                      }
                      className="clean-card-interactive p-2.5 sm:p-3.5 text-left flex items-center sm:items-start gap-2 sm:gap-3 cursor-pointer group min-h-[52px] sm:min-h-[74px]"
                    >
                      <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border flex items-center justify-center shrink-0">
                        <HeartPulse className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-serif font-bold text-xs sm:text-sm text-primary group-hover:text-forest dark:group-hover:text-sage truncate">
                            {l('बीपी व घबराहट', 'BP & Calm')}
                          </h4>
                          <span className="hidden sm:inline-block text-xs font-bold px-2 py-0.5 rounded-full bg-tier-yellow-bg text-tier-yellow-text shrink-0">
                            BP & Calm
                          </span>
                        </div>
                        <p className="hidden sm:block text-xs text-muted mt-0.5 line-clamp-1">
                          {l('रक्तचाप सुरक्षा व शांत श्वास सलाह', 'BP precautions & calm guidance')}
                        </p>
                      </div>
                    </button>

                    <Link
                      to="/mitra/screen"
                      className="clean-card-interactive p-2.5 sm:p-3.5 text-left flex items-center sm:items-start gap-2 sm:gap-3 group min-h-[52px] sm:min-h-[74px]"
                    >
                      <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-info-bg text-info-text border border-info-border flex items-center justify-center shrink-0">
                        <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-serif font-bold text-xs sm:text-sm text-primary group-hover:text-forest dark:group-hover:text-sage truncate">
                            {l('नेत्र स्कैन जांच', 'Eye Screening')}
                          </h4>
                          <span className="hidden sm:inline-block text-xs font-bold px-2 py-0.5 rounded-full bg-info-bg text-info-text shrink-0">
                            Preliminary
                          </span>
                        </div>
                        <p className="hidden sm:block text-xs text-muted mt-0.5 line-clamp-1">
                          {l('बिना सुई के पलक-स्कैन द्वारा प्रारंभिक जांच', 'Preliminary camera health check')}
                        </p>
                      </div>
                    </Link>
                  </div>
                </div>

                {/* Common Symptom Tap Chips */}
                <div className="space-y-1.5 sm:space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">
                    {l('एक क्लिक में लक्षण चुनें:', 'Tap a common symptom:')}
                  </p>
                  <div className="flex flex-wrap gap-1.5 sm:gap-2">
                    {getQuickSymptoms(lang).map((sym, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        onClick={() => sendText(sym.value)}
                        disabled={loading}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-surface border border-border-subtle hover:border-forest text-xs font-semibold text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                      >
                        <span>{sym.emoji}</span>
                        <span>{sym.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto w-full space-y-3 sm:space-y-4 pb-3 sm:pb-6">
                {messages.map((msg, idx) => (
                  <div key={idx} ref={idx === lastBotIdx ? latestBotRef : undefined} className="scroll-mt-2">
                    <MessageBubble
                      msg={msg}
                      conversationId={conversationIdRef.current}
                      turnIndex={idx}
                      patientMember={currentFamilyMember}
                      voiceEngineLabel={activeVoiceLabel}
                      onOpenVoiceStudio={() => setShowVoiceStudioModal(true)}
                      isSpeaking={speakingMsgIdx === idx}
                      isDownloading={downloadingIdx?.startsWith(`${idx}-`)}
                      downloadingFormat={downloadingIdx?.replace(`${idx}-`, '')}
                      isLatestBot={idx === lastBotIdx}
                      currentPhase={currentPhase}
                      isCorrecting={correctingIdx === idx}
                      correctionText={correctionText}
                      onStartCorrection={() => {
                        setCorrectionText(lastUserText);
                        setCorrectingIdx(idx);
                      }}
                      onCancelCorrection={() => setCorrectingIdx(null)}
                      onCorrectionChange={setCorrectionText}
                      onSubmitCorrection={handleCorrectionSubmit}
                      onReadAloud={() => readAloud(msg.text, idx, msg.spoken_text || msg.spoken_reply_text)}
                      onStopSpeaking={() => {
                        stopSpeakingRef.current?.();
                        setSpeakingMsgIdx(null);
                      }}
                      onDownloadReport={(format) => handleDownloadReport(msg, idx, format)}
                      onShowReferralQR={(data) => setQrModalData(data)}
                      onOpenJanAushadhi={() => setShowJanAushadhiModal(true)}
                      onQuickFollowUp={(q) => sendText(q)}
                      onRequestPhotoUpload={(suggestedType) => {
                        setVisionModalScanType(suggestedType || 'auto');
                        setShowVisionModal(true);
                      }}
                    />
                  </div>
                ))}
                {loading && (
                  <div className="py-2">
                    <CalmLoader onCancel={cancelActiveRequest} />
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            )}
            {!isEmptyChat && showScrollBottom && (
              <button
                type="button"
                onClick={() => {
                  isNearBottomRef.current = true;
                  setShowScrollBottom(false);
                  chatEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'end' });
                }}
                className="sticky bottom-2 ml-auto flex items-center justify-center min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-surface-elevated border border-border-strong text-forest dark:text-sage shadow-elevated hover:scale-105 transition-transform cursor-pointer z-20"
                aria-label={l('नीचे नवीनतम संदेश पर जाएं', 'Scroll to latest message')}
                title={l('नवीनतम संदेश देखें', 'Jump to latest')}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Grounded Unified Multimodal Composer (Sleek Floating Dock) */}
          <div className="shrink-0 px-2.5 sm:px-5 py-1.5 sm:py-2.5 bg-surface/95 backdrop-blur-md border-t border-border-subtle z-10 space-y-1.5 sm:space-y-2">
            {/* Dynamic Question-Driven Quick Replies during Consultation */}
            {!isEmptyChat && contextualQuickReplies.length > 0 && (
              <div
                data-testid="contextual-quick-replies"
                className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 no-scrollbar max-w-3xl mx-auto"
              >
                <span className="text-xs font-bold text-muted uppercase tracking-wider shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-secondary border border-border-subtle">
                  <Sparkles className="w-3 h-3 text-forest dark:text-sage" />
                  <span className="hidden sm:inline">{l('सुझाए गए उत्तर:', 'Suggested:')}</span>
                </span>
                {contextualQuickReplies.map((pill, pIdx) => (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => sendText(pill)}
                    disabled={loading}
                    className="min-h-[44px] shrink-0 text-xs px-3.5 py-1.5 rounded-full bg-surface hover:bg-sage-wash text-forest dark:text-sage border border-forest/20 dark:border-sage/30 shadow-2xs active:scale-95 transition-all font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {pill}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="max-w-3xl mx-auto rounded-2xl bg-surface-secondary/75 dark:bg-surface-elevated/70 border border-border-strong focus-within:border-forest dark:focus-within:border-sage focus-within:ring-2 focus-within:ring-forest/15 dark:focus-within:ring-sage/20 p-1.5 sm:p-2.5 transition-all space-y-1 sm:space-y-1.5 shadow-2xs"
            >
              <textarea
                ref={inputRef}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={() => {
                  setIsComposerFocused(true);
                  if (isNearBottomRef.current) {
                    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'end' }), 140);
                  }
                }}
                onBlur={() => setIsComposerFocused(false)}
                aria-label={l('स्वास्थ्य लक्षण या प्रश्न लिखें', 'Describe symptoms or ask Sanjeevani Assistant')}
                placeholder={
                  isListening
                    ? l('सुन रहा हूँ… कृपया बोलें', 'Listening… please speak')
                    : l('लक्षण लिखें या बोलकर बताएं…', 'Type symptoms or tap Speak…')
                }
                rows={1}
                disabled={loading}
                className="w-full px-2 py-1 text-sm sm:text-base bg-transparent text-primary placeholder:text-muted focus:outline-none resize-none leading-snug font-medium min-h-[44px]"
              />

              <div className="flex items-center justify-between gap-1.5 sm:gap-2 pt-1 border-t border-border-subtle">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleListening}
                    className={`min-h-[44px] min-w-[44px] px-3 sm:px-3.5 rounded-xl inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer text-xs font-bold ${
                      isListening
                        ? `bg-emergency text-white ${reducedMotion ? '' : 'animate-pulse'}`
                        : 'bg-forest text-white hover:bg-forest-hover'
                    }`}
                    title={isListening ? l('सुनना बंद करें', 'Stop listening') : l('बोलकर लक्षण दर्ज करें', 'Dictate symptoms')}
                  >
                    {isListening ? (
                      <>
                        {!reducedMotion && <span className="w-2 h-2 bg-white rounded-full animate-ping" />}
                        <span>{l('सुन रहे...', 'Listening...')}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4 shrink-0" />
                        <span>{l('बोलें', 'Speak')}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setVisionModalScanType('auto'); setShowVisionModal(true); }}
                    disabled={loading}
                    className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-surface border border-border-subtle hover:border-border-strong text-secondary hover:text-primary inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-xs font-semibold"
                    aria-label={l('फोटो या दवा पर्ची स्कैन करें', 'Scan Rx or rash photo')}
                    title={l('दवा पर्ची या त्वचा फोटो स्कैन करें', 'Scan Rx or rash photo')}
                  >
                    <Camera className="w-4 h-4 shrink-0 text-forest dark:text-sage" />
                    <span className="hidden sm:inline">{l('फोटो / पर्ची', 'Photo / Rx')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowVoiceStudioModal(true)}
                    className="hidden sm:inline-flex min-h-[44px] px-3 rounded-xl bg-surface border border-border-subtle hover:border-border-strong text-secondary hover:text-primary items-center gap-1.5 transition-colors cursor-pointer text-xs font-semibold"
                    title={l('सर्वम / भाषिणी ऑडियो मॉडल बदलें', 'Select Sarvam or Bhashini audio model')}
                  >
                    <AudioWaveform className="w-4 h-4 text-forest dark:text-sage shrink-0" />
                    <span className="hidden md:inline truncate max-w-[140px]">{activeVoiceLabel}</span>
                  </button>
                </div>

                {loading ? (
                  <button
                    type="button"
                    onClick={cancelActiveRequest}
                    className="btn-secondary min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 font-bold text-xs sm:text-sm text-tier-red-text border-tier-red-border"
                  >
                    <X className="w-4 h-4 shrink-0" />
                    <span>{l('रोकें', 'Cancel')}</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="btn-primary min-h-[44px] min-w-[44px] px-4 sm:px-5 rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 font-bold text-xs sm:text-sm"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>{l('भेजें', 'Send')}</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════
            RIGHT CLINICAL CONTEXT RAIL (Desktop >= lg, 4 Cols)
            ════════════════════════════════════════════════════ */}
        <aside
          aria-label={l('मरीज व नैदानिक संदर्भ', 'Patient & Clinical Context')}
          className="hidden lg:block lg:col-span-4 h-full overflow-y-auto no-scrollbar pr-0.5"
        >
          {renderClinicalContextCards()}
        </aside>
      </div>

      {/* Mobile & Tablet Clinical Dossier Bottom Drawer */}
      <Drawer open={mobileContextOpen} onOpenChange={setMobileContextOpen}>
        <DrawerContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
          <DrawerHeader>
            <DrawerTitle>{l('मरीज प्रोफ़ाइल, सुरक्षा व ऑडियो मॉडल', 'Patient Profile, Safeguards & Audio')}</DrawerTitle>
            <DrawerDescription>
              {l('परामर्श सदस्य चुनें, स्वास्थ्य स्थिति अपडेट करें या ऑडियो मॉडल बदलें।', 'Switch patient profile, toggle safety conditions, or select Sarvam/Bhashini audio models.')}
            </DrawerDescription>
          </DrawerHeader>
          <div className="pt-2 pb-4">
            {renderClinicalContextCards()}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Audio Engine & Model Studio Modal (Sarvam AI vs Bhashini AI Full Customization) */}
      <Dialog open={showVoiceStudioModal} onOpenChange={setShowVoiceStudioModal}>
        <DialogContent className="block max-w-3xl w-[95vw] max-h-[88dvh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader className="pb-2">
            <DialogTitle>{l('ऑडियो इंजन व वाणी मॉडल स्टूडियो', 'Voice Engine & Audio Model Studio')}</DialogTitle>
            <DialogDescription>
              {l(
                'परामर्श सुनने के लिए अपनी सुविधा अनुसार सर्वम AI या भाषिणी AI मॉडल व आवाज़ चुनें और लाइव परीक्षण करें।',
                'Switch smoothly between Sarvam Bulbul HD voices and Bhashini national models with live audio preview.'
              )}
            </DialogDescription>
          </DialogHeader>
          <VoiceProviderSwitcher mode="settings-card" defaultExpanded={true} />
        </DialogContent>
      </Dialog>

      {/* Session History Drawer */}
      <SessionHistoryDrawer
        open={showHistoryDrawer}
        onClose={() => setShowHistoryDrawer(false)}
        onSelectSession={(s) => {
          handleSelectSession(s);
          setShowHistoryDrawer(false);
        }}
      />

      {/* Audio Privacy Consent Modal */}
      <AudioConsentModal
        isOpen={showConsentModal}
        onConsent={handleConsentGranted}
        onDecline={handleConsentDeclined}
      />

      {/* Referral QR Pass Modal */}
      {qrModalData && (
        <ReferralQRModal
          isOpen={!!qrModalData}
          onClose={() => setQrModalData(null)}
          consultation={qrModalData}
          patientName={user?.name || 'Aapka Naam'}
        />
      )}

      {/* Medical Vision Multimodal Scanner Modal */}
      <MedicalVisionModal
        isOpen={showVisionModal}
        initialScanType={visionModalScanType}
        preferredLanguage={chatScanLanguage}
        onClose={() => { setShowVisionModal(false); setVisionModalScanType('auto'); }}
        conversationId={conversationIdRef.current}
        patientContext={{
          known_conditions: knownConditions,
          age: user?.age || currentFamilyMember?.age,
          gender: user?.gender || currentFamilyMember?.gender,
        }}
        onScanComplete={handleVisionScanComplete}
      />

      {/* Live Hands-Free Voice Consultation Room */}
      {showLiveRoom && <LiveVoiceRoom onClose={() => setShowLiveRoom(false)} />}

      {/* Accessible Jan Aushadhi Generic Medicine Estimator Dialog */}
      <Dialog open={showJanAushadhiModal} onOpenChange={setShowJanAushadhiModal}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader className="pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-forest-subtle text-forest dark:text-sage flex items-center justify-center shrink-0">
                <Pill className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle>
                  {l('जन औषधि केंद्र — सस्ती जेनेरिक दवा विकल्प', 'Jan Aushadhi Generic Medicine Finder')}
                </DialogTitle>
                <DialogDescription>
                  {l('ब्रांडेड बनाम जन औषधि जेनेरिक दवाओं के अनुमानित मूल्य की तुलना करें।', 'Compare branded medicines with Jan Aushadhi affordable generic pricing.')}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="pt-2">
            <JanAushadhiCard />
          </div>
        </DialogContent>
      </Dialog>

      {/* In-app Deletion Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteModalConfig.isOpen}
        onClose={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmDelete}
        title={deleteModalConfig.title}
        message={deleteModalConfig.message}
        confirmText={l('हटाएं', 'Delete')}
        cancelText={l('रद्द करें', 'Cancel')}
        isDestructive={true}
      />
    </div>
  );
}

