import Workflow from '../sanctuary/Workflow';
import { enableLiveSpeaker } from '../api/liveSpeaker';
import './consultation.css';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { ReviewTurn } from '../journey/ConsultTools';
import { useJournal } from '../journey/JournalProvider';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Send, Mic, RefreshCw, User, AlertTriangle, RotateCcw, Square, ArrowLeft,
  Volume2, VolumeX, WifiOff, PhoneCall, Thermometer,
  Sparkles, Stethoscope, Clock, Leaf, Pill, HeartPulse, Eye, ArrowRight,
  SlidersHorizontal, ShieldCheck, AudioWaveform, X, ChevronDown, Camera, HeartHandshake
} from 'lucide-react';
import { messageArrival } from '../design-system/motion';
import toast from 'react-hot-toast';
import TierBadge from '../components/TierBadge';
import PhaseProgress from '../components/PhaseProgress';
import CalmLoader from '../components/CalmLoader';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MessageBubble from '../components/chat/MessageBubble';
import AudioConsentModal from '../components/AudioConsentModal';
import ReferralQRModal from '../components/ReferralQRModal';
import MedicalVisionModal from '../components/MedicalVisionModal';
import ConfirmModal from '../components/ConfirmModal';
import FamilyProfileSelector from '../components/FamilyProfileSelector';
import FollowUpBanner from '../components/FollowUpBanner';
const LiveVoiceRoom = React.lazy(() => import('../components/LiveVoiceRoom'));
import JanAushadhiCard from '../components/JanAushadhiCard';
import VoiceProviderSwitcher from '../components/VoiceProviderSwitcher';
import SessionHistoryDrawer from '../components/SessionHistoryDrawer';
import { getActiveFamilyMember } from '../lib/familyStore';
import { scheduleFollowUp } from '../lib/followUpStore';
import { useNotifications } from '../context/NotificationContext';
import { useEmergency } from '../context/EmergencyContext';
import {
  streamChatMessage, createFreshConversationId, setStoredConversationId, getConversationDetails, checkBackendHealth,
} from '../api/client';
import { deriveContextualQuickReplies } from '../lib/quickReplies';
import {
  speakText,
  transcribeAudio,
  getVoiceProviderConfig,
  getCachedVoiceConfig,
  getActiveVoiceSettings,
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

const getInitialBotMessage = (lang) => ({
  sender: 'bot', tier: 'NOT_ASSESSED', remedies: [], phase: 'GREETING',
  conversation_mode: 'GENERAL', consultation_status: 'NOT_STARTED',
  text: lang === 'en' ? 'Hello! What would you like to talk about?'
    : lang === 'hi' ? 'नमस्ते! आज किस बारे में बात करें?' : 'Namaste! Aaj kis baare mein baat karein?',
});

const CHRONIC_SAFEGUARD_KEYS = new Set([
  'hypertension',
  'hyperacidity/pepticulcer',
  'pregnancy',
  'diabetes',
]);

const isPersistentSafeguard = (val) => CHRONIC_SAFEGUARD_KEYS.has(String(val || '').trim().toLowerCase());

/* ══════════════════════════════════════════════════════════════════════
   Main Chat Component
   ══════════════════════════════════════════════════════════════════ */
export default function Chat() {
  const { user } = useAuth();
  const { lang, setLang, l, t, isHindi, isEnglish, isHinglish, toEnglishDigits, formatDate, textScale, setTextScale } = useLanguage();
  const { openEmergencyModal } = useEmergency();
  const { scheduleReminder } = useNotifications();
  const [searchParams] = useSearchParams();
  const { scope, data: journal, draft, save: saveJournal } = useJournal();
  const convQueryParam = searchParams.get('conv');
  const followupQueryParam = searchParams.get('followup');

  /* State */
  const conversationIdRef = useRef(null);
  if (!conversationIdRef.current) {
    conversationIdRef.current = createFreshConversationId();
  }
  const [messages, setMessages] = useState(() => [getInitialBotMessage(lang)]);
  const [inputText, setInputText] = useState(() =>
    draft || (followupQueryParam ? `Follow-up regarding "${followupQueryParam}": ` : '')
  );
  const [isListening, setIsListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [coldStartSlow, setColdStartSlow] = useState(false);
  const [trace, setTrace] = useState(null);
  const [progress, setProgress] = useState(null);
  const [showVisionModal, setShowVisionModal] = useState(false);
  const [visionModalScanType, setVisionModalScanType] = useState('auto');
  const [droppedVisionFile, setDroppedVisionFile] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [showLiveRoom, setShowLiveRoom] = useState(() => searchParams.get('live') === 'true');
  const [currentFamilyMember, setCurrentFamilyMember] = useState(getActiveFamilyMember);
  const activeTurn = useRef(null);
  const transcription = useRef(null);
  useEffect(() => {
    if (!loading) {
      setColdStartSlow(false);
      return;
    }
    const timer = setTimeout(() => setColdStartSlow(true), 5000);
    return () => clearTimeout(timer);
  }, [loading]);
  useEffect(() => () => {
    activeTurn.current?.abort();
    transcription.current?.abort();
  }, [user?.id, convQueryParam, currentFamilyMember?.id]);
  const [showJanAushadhiModal, setShowJanAushadhiModal] = useState(false);
  const [knownConditions, setKnownConditions] = useState(() => {
    const initial = currentFamilyMember?.knownConditions || [];
    if (currentFamilyMember?.id !== 'self') return initial;
    const merged = [...initial];
    try {
      const saved = localStorage.getItem('sanjeevani_conditions:' + user?.id);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) merged.push(...parsed.filter(isPersistentSafeguard));
      }
    } catch { }
    if (user?.comorbidities) {
      String(user.comorbidities).split(/[,;\n]+/).forEach((c) => {
        const clean = c.trim();
        if (clean) merged.push(clean);
      });
    }
    return [...new Set(merged)];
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
    return lang === 'en' ? 'en' : lang === 'hinglish' ? 'hinglish' : ['garh','garhwali'].includes(lang) ? 'garhwali' : 'hi';
  }, [messages, detectedLanguage, lang]);
  const [mobileContextOpen, setMobileContextOpen] = useState(false);
  const [showVoiceStudioModal, setShowVoiceStudioModal] = useState(false);
  const [voiceConfig, setVoiceConfig] = useState(() => getCachedVoiceConfig());

  /* Persist canonical chronic health safeguards across sessions (case-insensitive match) */
  useEffect(() => {
    if (currentFamilyMember?.id !== "self" || !user?.id) return;
    try {
      const persistent = (knownConditions || []).filter(isPersistentSafeguard);
      localStorage.setItem('sanjeevani_conditions:' + user.id, JSON.stringify(persistent));
    } catch { }
  }, [knownConditions, currentFamilyMember, user?.id]);

  const [correctingIdx, setCorrectingIdx] = useState(null);
  const [correctionText, setCorrectionText] = useState('');
  const [backendOnline, setBackendOnline] = useState(null);
  const [speakingMsgIdx, setSpeakingMsgIdx] = useState(null);
  const [downloadingIdx, setDownloadingIdx] = useState(null);
  const [accountSessions, setSessions] = useState([]);
  const sessions = accountSessions.filter(s => s.memberId === currentFamilyMember?.id);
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

    if (isRichBotCard && latestBotRef.current && (isNearBottomRef.current || lastMsg.tier === 'Red')) {
      latestBotRef.current.scrollIntoView({ behavior: 'instant', block: 'start' });
      return;
    }

    if (isNearBottomRef.current) {
      chatEndRef.current?.scrollIntoView({ behavior: 'instant' });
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
    const minH = 44;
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
    const onSync = event => { if (event.detail?.totalSynced) refreshSessions(); };
    window.addEventListener('sanjeevani-sync-completed', onSync);
    window.addEventListener('sanjeevani:voice-config-changed', onVoiceChange);
    return () => {
      window.removeEventListener('sanjeevani-sync-completed', onSync);
      window.removeEventListener('sanjeevani:voice-config-changed', onVoiceChange);
    };
  }, [user, refreshSessions]);

  const handleFamilyMemberChange = useCallback((member) => {
    if (member?.id !== currentFamilyMember?.id) {
      activeTurn.current?.abort();
      transcription.current?.abort();
      conversationIdRef.current = createFreshConversationId();
      setMessages([getInitialBotMessage(lang)]);
      setKnownConditions(member?.knownConditions || []);
      setCurrentPhase('GREETING');
      setError(null);
    } else if (member?.knownConditions?.length) {
      setKnownConditions(prev => [...new Set([...prev, ...member.knownConditions])]);
    }
    setCurrentFamilyMember(member);
  }, [currentFamilyMember?.id, lang]);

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
        memberId: currentFamilyMember?.id,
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
  }, [l, user?.id, refreshSessions, currentFamilyMember?.id]);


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

  const restoreRequest = useRef(0);
  const handleSelectSession = useCallback(async (session) => {
    setTrace(null);
    if (!session?.conversationId) return;
    try {
      activeTurn.current?.abort();
      transcription.current?.abort();
      const restoreId = ++restoreRequest.current;
      const pendingId = createFreshConversationId();
      conversationIdRef.current = pendingId;
      setVisionModalScanType('auto');
      setError(null);
      setMessages([getInitialBotMessage(lang)]);
      setCurrentPhase('GREETING');
      const cached = listSessions(user?.id).find(s => s.conversationId === session.conversationId);
      const detail = await getConversationDetails(session.conversationId).catch(() => null);
      if (restoreRequest.current !== restoreId || conversationIdRef.current !== pendingId || activeTurn.current) return;
      const memberId = detail?.member_id || cached?.memberId || session.memberId;
      if (memberId && memberId !== currentFamilyMember?.id) {
        setError(l('इस बातचीत के लिए सही सदस्य चुनें।', 'Switch to the matching family member to open this chat.'));
        return;
      }
      if (!memberId && currentFamilyMember?.id !== 'self') {
        setError(l('पुराने रिकॉर्ड में सदस्य की जानकारी नहीं है।', 'This older record has no family profile.'));
        return;
      }
      if (!detail && !cached && !session.summary) {
        setError(l('बातचीत उपलब्ध नहीं है।', 'Could not load this consultation.'));
        return;
      }
      if (memberId) {
        setStoredConversationId(session.conversationId);
        conversationIdRef.current = session.conversationId;
      } else {
        setError(l('पुराना रिकॉर्ड • सदस्य अज्ञात। नया संदेश अलग रहेगा।', 'Older record · member unknown. New messages start a separate chat.'));
      }
      const localCached = loadSessionMessages(session.conversationId, user?.id);
      if (localCached?.length) {
        setMessages(localCached);
        const lastBot = [...localCached].reverse().find(m => m.sender === 'bot');
        setCurrentPhase(lastBot?.phase || 'CONCLUDED');
      }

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
              tier: turn.tier || session.tier || 'NOT_ASSESSED',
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

        // Keep historical cards visible without restarting a closed consultation.
        if (['CANCELLED', 'PAUSED'].includes(detail.consultation_status)) {
          const paused = detail.consultation_status === 'PAUSED';
          restored.push({
            sender: 'bot', phase: 'GREETING', tier: 'NOT_ASSESSED', conversation_mode: 'GENERAL',
            consultation_status: detail.consultation_status,
            text: paused ? l('परामर्श रुका हुआ है।', 'This consultation is paused.')
              : l('परामर्श समाप्त हो चुका है।', 'This consultation has ended.'),
            quick_replies: paused ? [l('परामर्श जारी', 'Resume consultation'), l('परामर्श बंद', 'End consultation')] : [],
          });
        } else if (detail.consultation_status === 'ACTIVE') {
          restored.at(-1).consultation_status = 'ACTIVE';
        }
        setMessages(restored);
        saveSessionMessages(session.conversationId, restored, user?.id);

        setCurrentPhase(restored.at(-1)?.phase || detail.phase || 'CONCLUDED');
      } else if (!localCached && detail && (detail.final_recommendation || detail.final_reply_text || detail.summary)) {
        const replyText = detail.final_recommendation || detail.final_reply_text || detail.summary;
        const isVision = detail.vision_analysis || replyText.includes('Visual Skin') || replyText.includes('Medical scan');
        const restoredPhase = detail.phase || (isVision ? 'CONSULTATION' : 'CONCLUDED');
        const fallbackMsgs = [
          getInitialBotMessage(lang),
          {
            sender: 'bot',
            text: replyText,
            tier: detail.tier || session.tier || 'NOT_ASSESSED',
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
            tier: session.tier || 'NOT_ASSESSED',
            remedies: [],
            phase: 'CONCLUDED'
          }
        ]);
        setCurrentPhase('CONCLUDED');
      }
    } catch (err) {
      console.warn('Failed to load session details:', err);
    }
  }, [lang, isEnglish, isHindi, l, user, currentFamilyMember?.id]);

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
    setTrace(null);
    activeTurn.current?.abort();
    transcription.current?.abort();
    conversationIdRef.current = createFreshConversationId();
    setMessages([getInitialBotMessage(lang)]);
    setCurrentPhase('GREETING');
    setVisionModalScanType('auto');
    setDetectedLanguage(lang === 'en' ? 'english' : lang === 'hinglish' ? 'hinglish' : lang === 'garhwali' ? 'garhwali' : 'hindi');
    setKnownConditions(currentFamilyMember?.knownConditions || []);
    setError(null);
    inputRef.current?.focus();
    refreshSessions();
  }, [lang, refreshSessions, currentFamilyMember]);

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
      message: l('क्या आप सभी परामर्श इतिहास हटाना चाहते हैं? यह वापस नहीं लाया जा सकता।', 'Delete consultation history for every family profile on this account? This cannot be undone.'),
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
    const effectiveLang = detectedLanguage === 'english' ? 'en-IN' : 'hi-IN';
    r.lang = effectiveLang;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = e => {
      setInputText(e.results[0][0].transcript);
      setIsListening(false);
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
    } catch {
      setIsListening(false);
    }
  }, [detectedLanguage, l]);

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

    const loadingToast = toast.loading(l('आवाज़ समझ रहे हैं…', 'Transcribing voice…'));
    transcription.current?.abort();
    const controller = new AbortController();
    transcription.current = controller;
    try {
      const data = await transcribeAudio(audioBlob, { language: lang, signal:controller.signal });
      toast.dismiss(loadingToast);
      if (data?.transcript && data.transcript.trim()) {
        setInputText(data.transcript.trim());
      } else {
        toast(l('कृपया थोड़ा स्पष्ट या ज़ोर से बोलें।', 'Could not hear words clearly — please try speaking again.'), { icon: 'ℹ️' });
      }
    } catch (err) {
      toast.dismiss(loadingToast);
      if (controller.signal.aborted) return;
      toast.error(
        err?.code === 'ECONNABORTED'
          ? l('आवाज़ सर्वर जागने में समय लगा। कृपया 1 बार पुनः बोलकर प्रयास करें।', 'Voice server was waking up and timed out. Please speak again.')
          : l('आवाज़ पहचानने में समस्या आई। कृपया पुनः बोलें या टाइप करें।', 'Could not transcribe audio right now. Please try again or type.')
      );
    }
  }, [l, lang]);

  const startRecordingStream = useCallback(async () => {
    transcription.current?.abort();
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
    const activeVoice = getActiveVoiceSettings({
      provider: voiceConfig?.primary || voiceConfig?.provider,
      model: (voiceConfig?.primary || voiceConfig?.provider) === 'sarvam' ? voiceConfig?.sarvam_model : voiceConfig?.bhashini_model,
      speaker: (voiceConfig?.primary || voiceConfig?.provider) === 'sarvam' ? voiceConfig?.sarvam_speaker : undefined,
      gender: (voiceConfig?.primary || voiceConfig?.provider) === 'bhashini' ? voiceConfig?.bhashini_gender : undefined,
      tts_speed: voiceConfig?.tts_speed,
    });

    stopSpeakingRef.current = speakText(candidateText, {
      language: detectedLanguage === 'english' || lang === 'en' ? 'en' : 'hi',
      provider: activeVoice.provider,
      model: activeVoice.model,
      speaker: activeVoice.speaker,
      gender: activeVoice.gender,
      onStart: () => setSpeakingMsgIdx(idx),
      onEnd: () => setSpeakingMsgIdx(cur => cur === idx ? null : cur),
      onError: () => {
        setSpeakingMsgIdx(cur => cur === idx ? null : cur);
        toast.error(l('आवाज़ चलाने में समस्या आई। कृपया पुनः प्रयास करें।', 'Could not play audio right now. Please try again.'));
      },
    });
  }, [detectedLanguage, lang, voiceConfig, l]);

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
    if (!showDuringConsult && !lastBotMessage.quick_replies?.length) return [];
    return deriveContextualQuickReplies(lastBotMessage, lang, detectedLanguage);
  }, [currentPhase, loading, lastBotMessage, lang, detectedLanguage]);

  const isSelfMember = currentFamilyMember?.id === 'self';
  const profileAllergies = isSelfMember && user?.allergies
    ? String(user.allergies).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)
    : [];
  const patientContext = {
    member_id: currentFamilyMember?.id,
    member_name: isSelfMember ? undefined : currentFamilyMember?.name,
    known_conditions: knownConditions,
    age: currentFamilyMember?.age ?? (isSelfMember ? user?.age : undefined),
    gender: currentFamilyMember?.gender ?? (isSelfMember ? user?.gender : undefined),
    pregnancy: currentFamilyMember?.pregnancy ?? (knownConditions.some((c) => String(c).toLowerCase() === 'pregnancy') ? true : undefined),
    allergies: profileAllergies,
    comorbidities: isSelfMember ? (user?.comorbidities || undefined) : undefined,
    blood_group: isSelfMember ? (user?.blood_group || undefined) : undefined,
    village: currentFamilyMember?.village || user?.village || undefined,
  };
  const sendText = useCallback(async (rawText, voice = null) => {
    const trimmed = rawText.trim();
    if (!trimmed || activeTurn.current) return;
    restoreRequest.current++;
    setInputText(''); setError(null);
    isNearBottomRef.current = true;
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'instant' }), 50);
    setMessages(p => [...p, { sender: 'user', text: trimmed, timestamp: new Date().toISOString() }]);
    setLoading(true);
    setProgress(null);
    const start = performance.now();
    const events = [];
    const record = (name,reply) => {
      if (events.at(-1)?.name === name) return;
      events.push({name,ms:performance.now()-start});
      setTrace({events:[...events],language:reply?.detected_language,
        sources:[...new Set((reply?.remedies || []).map(r => r.source).filter(v=>typeof v==='string'))]});
    };
    record(voice ? 'voice':'typed');

    const controller = new AbortController();
    activeTurn.current = controller;
    const cancel = () => controller.abort();
    voice?.signal?.addEventListener('abort', cancel, {once:true});
    const timeout = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), 45000);
    let urgent = false;
    const showUrgency = event => {
      if (urgent || controller.signal.aborted) return;
      urgent = true;
      record('urgent');
      voice?.onEmergency?.();
      setCurrentPhase('EMERGENCY');
      openEmergencyModal({
        source: voice ? 'live_voice_red_auto' : 'chat_red_triage_auto',
        reason: trimmed, flags: event.flags || [], autoTriggered:true,
      });
    };
    // Surface local danger before token refresh or a stalled network request.
    const local = processOfflineConsultation(trimmed, knownConditions, conversationIdRef.current,
      messages, patientContext.age, lang);
    if (local.escalation_triggered) showUrgency(local);
    try {
      let streamedText = '';
      const res = await streamChatMessage(
        {
          signal: controller.signal,
          voice_mode: Boolean(voice),
          conversation_id: conversationIdRef.current,
          message: trimmed,
          patient_context: patientContext,
          language_hint: voice?.language || (/\b(?:hindi|devanagari)\b/i.test(trimmed)
            ? 'hi'
            : /\b(?:garhwali|pahadi)\b/i.test(trimmed)
              ? 'garhwali'
              : /\b(?:english|angrezi)\b/i.test(trimmed)
                ? 'en'
                : lang === 'en'
                  ? 'en'
                  : ['garh','garhwali'].includes(lang) ? 'garhwali'
                  : lang === 'hinglish'
                    ? 'hinglish'
                    : 'hi'),

          include_audio: false,
          voice_gender: 'female',
        },
        null,
        [],
        'auto',
        false,
        'female',
        {
          onEmergency: showUrgency,
          onProgress: stage => {
            if (!controller.signal.aborted) { setProgress(stage); record(stage); }
          },
          onStreamReset: () => {
            if (controller.signal.aborted) return;
            streamedText = '';
            voice?.onPartial?.('');
            setMessages(p => {
              const last = p[p.length - 1];
              if (last && last.sender === 'bot' && last.isLiveStreaming) {
                const updated = [...p];
                updated[updated.length - 1] = { ...last, text: '' };
                return updated;
              }
              return p;
            });
          },
          onToken: (chunk) => {
            if (controller.signal.aborted || urgent) return;
            streamedText += chunk;
            voice?.onPartial?.(streamedText);
            setMessages(p => {
              const last = p[p.length - 1];
              if (last && last.sender === 'bot' && last.isLiveStreaming) {
                const updated = [...p];
                updated[updated.length - 1] = {
                  ...last,
                  text: streamedText,
                };
                return updated;
              } else {
                return [
                  ...p,
                  {
                    sender: 'bot',
                    text: streamedText,
                    isLiveStreaming: true,
                    tier: urgent ? 'Red' : undefined,
                    phase: urgent ? 'EMERGENCY' : 'GREETING',
                    remedies: [],
                  }
                ];
              }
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

      if (controller.signal.aborted) return;
      if (urgent && res.tier !== 'Red' && !res.escalation_triggered && res.phase !== 'EMERGENCY') {
        // Never replace an announced emergency with a routine reply.
        throw new Error('Emergency assessment conflict');
      }
      record(res.is_offline_fallback ? 'offline':'reply',res);
      if (res.conversation_id && res.conversation_id !== conversationIdRef.current) {
        conversationIdRef.current = res.conversation_id;
        setStoredConversationId(res.conversation_id);
      }

      if (res.detected_language) setDetectedLanguage(res.detected_language);
      const phase = (res.phase !== undefined && res.phase !== null && res.phase !== '') ? res.phase : inferPhase(res);
      setCurrentPhase(phase);

      // Inferred conditions stay within the consultation. Only explicit profile
      // choices can become durable personal safeguards.
      const finalBotMsg = {
        sender: 'bot',
        conversation_id: conversationIdRef.current,
        text: res.reply_text,
        conversation_mode: res.conversation_mode,
        consultation_status: res.consultation_status,
        detected_language: res.detected_language,
        clinical_turn: res.clinical_turn,
        safety_assessment: res.safety_assessment,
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
        if (res.clinical_turn ?? (res.tier !== 'NOT_ASSESSED' && phase !== 'GREETING')) recordSessionTurn({
          conversationId: conversationIdRef.current,
          summary: trimmed,
          memberId: currentFamilyMember?.id,
          tier: res.tier,
          userId: user?.id,
          messages: nextMsgs,
        });
        return nextMsgs;
      });

      refreshSessions();
      setLiveAnnouncement(
        (res.tier === 'Red' ? 'Emergency alert. ' : '') + String(res.reply_text || '').replace(/[*_#`]/g, '').slice(0, 260)
      );

      if (phase === 'CONCLUDED' || phase === 'EMERGENCY' || res.escalation_triggered || res.tier === 'Red') {
        const conversationId = conversationIdRef.current;
        const record = { id: crypto.randomUUID(), kind: 'consult', conversationId, at: new Date().toISOString(),
          title: res.symptom_profile?.chief_complaint || res.consultation_summary?.condition || trimmed,
          source: l('परामर्श सारांश · पुष्टि करें', 'Consultation summary · verify details') };
        // Keep emergency actions independent of storage latency.
        void saveJournal(d => d.events.some(e => e.kind === 'consult' && e.conversationId === conversationId)
          ? d : { ...d, events: [record, ...d.events] });
      }

      if (phase === 'EMERGENCY' || res.escalation_triggered || res.tier === 'Red') {
        showUrgency(res);
      }

      if (phase === 'CONCLUDED' && res.remedies?.length > 0) {
        const fuCondition = res.consultation_summary?.condition || trimmed;
        const createdFu = scheduleFollowUp({
          scope,
          conversationId: conversationIdRef.current,
          condition: fuCondition,
          tier: res.tier,
          patientName: currentFamilyMember?.name || 'Self',
          queryText: trimmed,
        });
        scheduleReminder({
          client_uid: createdFu?.id || `fu-${conversationIdRef.current}`,
          category: 'followup',
          title: l('तबीयत जाँचें','Health check-in'),
          body: l('अपनी योजना खोलें।','Open your recovery plan.'),
          schedule_kind: 'once',
          delay_minutes: 24 * 60,
          target_url: '/care/recovery',
          meta: {
            conversationId: conversationIdRef.current,
            followUpId: createdFu?.id,
          },
        });
      }
      return res;
    } catch (err) {
      setMessages(items => items.filter(item => !item.isLiveStreaming));
      if (controller.signal.aborted && controller.signal.reason?.name !== 'TimeoutError') return;
      if (err.status === 409 && !urgent) {
        setError(l('संदेश पहले ही भेजा गया। इतिहास देखें।', 'Already sent. Check history before resending.'));
        return;
      }
      const offline = local;
      // Never downgrade an emergency already received over SSE.
      if (urgent && !offline.escalation_triggered) {
        Object.assign(offline, { tier: 'Red', phase: 'EMERGENCY', conversation_mode: 'EMERGENCY',
          escalation_triggered: true, clinical_turn: true, requires_immediate_doctor: true,
          safety_assessment: 'emergency', consultation_status: 'COMPLETED',
          reply_text: l('तुरंत 108 पर कॉल करें।', 'Call 108 for emergency help now.') });
        offline.spoken_reply_text = offline.reply_text;
      }
      record('offline',offline);
      setCurrentPhase(offline.phase);
      setMessages(items => [...items.filter(m => !m.isLiveStreaming),
        { ...offline, sender: 'bot', text: offline.reply_text, spoken_text: offline.spoken_reply_text }]);
      if (!navigator.onLine && offline.escalation_triggered) {
        const saved = queueOfflineChat({ ...offline, raw_user_message: trimmed }, patientContext);
        if (!saved) setError(l('फ़ोन पर रिपोर्ट नहीं सहेजी गई। सीधे कॉल करें।','Could not save the report on this device. Call directly.'));
      }
      return offline;
    } finally {
      clearTimeout(timeout);
      voice?.signal?.removeEventListener('abort', cancel);
      if (activeTurn.current === controller) {
        if (!['reply','offline'].includes(events.at(-1).name)) record('cancelled');
        activeTurn.current = null;
        setLoading(false);
        if (!voice && !isMobileAudioDevice()) inputRef.current?.focus();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, knownConditions, currentPhase, refreshSessions, messages, currentFamilyMember, lang, user, scope]);

  const handleCorrectionSubmit = useCallback((e) => {
    e?.preventDefault();
    if (!correctionText.trim()) return;
    const corrected = correctionText.trim();
    setCorrectingIdx(null);
    sendText(`[CORRECTION] ${corrected}`);
  }, [correctionText, sendText]);

  const handleStopGenerating = useCallback(() => {
    const ctrl = activeTurn.current;
    if (!ctrl) return;
    ctrl.abort(new DOMException('Stopped by user', 'UserStopped'));
    setMessages((prev) =>
      prev.map((m) =>
        m.isLiveStreaming
          ? {
              ...m,
              isLiveStreaming: false,
              text: m.text?.trim() ? `${m.text.trim()}\n\n_${l('(उत्तर रोक दिया गया)', '(Stopped)')}_` : m.text,
            }
          : m
      ).filter((m) => !(m.sender === 'bot' && !m.text?.trim()))
    );
    activeTurn.current = null;
    setLoading(false);
  }, [l]);

  const handleOpenVisionWithFile = useCallback((file, scanType = 'auto') => {
    if (!file || !file.type?.startsWith('image/')) return;
    setVisionModalScanType(scanType);
    setDroppedVisionFile(file);
    setShowVisionModal(true);
  }, []);

  const handleComposerPaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type?.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleOpenVisionWithFile(file, 'auto');
          return;
        }
      }
    }
  }, [handleOpenVisionWithFile]);

  const handleComposerDrop = useCallback((e) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type?.startsWith('image/')) {
      handleOpenVisionWithFile(file, 'auto');
    }
  }, [handleOpenVisionWithFile]);

  const handleEditUserMessage = useCallback((text) => {
    setInputText(String(text || ''));
    inputRef.current?.focus();
  }, []);

  const handleSend = useCallback(e => { e?.preventDefault(); sendText(inputText); }, [inputText, sendText]);
  const handleKeyDown = useCallback(e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) handleSend(e); }, [handleSend]);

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
  const activeTier = lastBotMessage?.tier || 'NOT_ASSESSED';
  const clinical = lastBotMessage?.conversation_mode
    ? ['CLINICAL', 'EMERGENCY'].includes(lastBotMessage.conversation_mode)
    : ['CONSULTATION', 'CONCLUDED', 'EMERGENCY'].includes(currentPhase);

  const getPhaseDescription = () => {
    switch (currentPhase) {
      case 'GUARDRAIL_BLOCKED':
      case 'GREETING':
        return l('सेहत और खुशहाली की बातें', 'Health and wellness companion');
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
      <div className="consult-family">
        <FamilyProfileSelector onProfileChange={handleFamilyMemberChange} />
      </div>

      {clinical && <>
      <div className="clean-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif font-bold text-sm text-primary flex items-center gap-1.5">
            <Stethoscope className="w-4 h-4 text-forest dark:text-sage" />
            <span>{l('परामर्श प्रगति', 'Progress')}</span>
          </h3>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-forest-subtle text-forest dark:text-sage border border-border-subtle uppercase tracking-wider">
            {currentPhase}
          </span>
        </div>

        <PhaseProgress
          currentPhase={currentPhase}
          turnCount={messages.filter(m => m.clinical_turn).length}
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
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl font-semibold transition-all text-xs border cursor-pointer ${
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
              'Select any conditions that apply to the person in this chat.'
            )}
          </span>
        </p>
      </div>

      </>}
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
              <div className="font-bold">{l('नेत्र बायोमार्कर जांच', 'Eye Biomarker Scan')}</div>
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
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-surface-secondary text-xs flex items-center gap-2 cursor-pointer text-secondary hover:text-primary transition-colors min-h-[38px]"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      s.tier === 'NOT_ASSESSED' ? 'bg-gray-400' : s.tier === 'Red' ? 'bg-[#B42824]' : s.tier === 'Yellow' ? 'bg-[#C97A24]' : 'bg-[#1E6B47]'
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
        <a
          href="tel:14416"
          className="flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs font-semibold text-secondary hover:text-primary transition-colors"
          title="Tele-MANAS mental health support"
        >
          <HeartHandshake className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
          <span>{l('मानसिक सहायता: Tele-MANAS 14416', 'Talk to a person: Tele-MANAS 14416')}</span>
        </a>
      </div>
    </div>
  );

  /* ══════════════════════════════════════════════════════════════
     RENDER — Modern Split Clinical Consultation Studio
     ════════════════════════════════════════════════════════════ */
  return (
    <div
      ref={chatContainerRef}
      className="consult-room max-w-[1520px] mx-auto px-0 sm:px-4 lg:px-6 pt-0 sm:pt-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:pb-3 h-full flex-1 w-full overflow-hidden flex flex-col min-h-0"
      style={{ fontSize: `${textScale}rem` }}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,25%)] grid-rows-[minmax(0,1fr)] gap-4 h-full overflow-hidden flex-1 min-h-0">

        {/* ════════════════════════════════════════════════════════
            LEFT / PRIMARY CONVERSATION STUDIO (8 COLS)
            ════════════════════════════════════════════════════ */}
        <div className="consult-thread flex min-w-0 flex-col h-full bg-surface rounded-none sm:rounded-3xl border-0 sm:border border-border-subtle shadow-none sm:shadow-card overflow-hidden relative min-h-0">

          {/* Calm Unified Consultation Header Bar (Frosted Glass + Status Indicator) */}
          <header className={`px-2.5 sm:px-5 ${(isKeyboardOpen || isComposerFocused) ? 'py-1 sm:py-3' : 'py-1.5 sm:py-3'} border-b border-border-subtle flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 bg-surface/92 backdrop-blur-md z-10`}>
            {/* Left: Mobile Back + Patient Panel, Doctor Avatar, Active Patient */}
            <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
              <Link
                to="/mitra"
                className="lg:hidden size-11 rounded-xl bg-surface-secondary/90 hover:bg-forest-subtle border border-border-subtle text-primary flex items-center justify-center shrink-0 transition-colors"
                aria-label={l('मेरा स्वास्थ्य पर वापस जाएं', 'Back to My Health')}
                title={l('वापस जाएं', 'Back')}
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileContextOpen(true)}
                className="lg:hidden size-11 rounded-xl bg-surface-secondary/90 hover:bg-forest-subtle border border-border-subtle text-primary flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                aria-label={l('मरीज व सुरक्षा पैनल खोलें', 'Open patient & safety panel')}
                title={l('मरीज प्रोफ़ाइल व सुरक्षा', 'Patient profile & safeguards')}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <span className="doctor-mark hidden md:grid"><Stethoscope size={22}/></span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="font-sans font-bold text-sm sm:text-lg text-primary leading-tight">
                    {l('संजीवनी AI', 'Sanjeevani AI')}
                  </h1>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      loading
                        ? 'bg-amber-gold animate-pulse'
                        : backendOnline === false
                          ? 'bg-tier-yellow-accent'
                          : 'bg-tier-green-accent'
                    }`}
                    title={loading ? 'Thinking' : backendOnline === false ? 'Offline Mode' : 'Sanjeevani Online'}
                  />
                  {currentFamilyMember?.name && (
                    <button
                      type="button"
                      onClick={() => setMobileContextOpen(true)}
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold border border-forest/15 dark:border-sage/25 truncate max-w-[140px] cursor-pointer lg:hidden"
                    >
                      <User className="w-3 h-3 shrink-0" />
                      <span className="truncate">{currentFamilyMember.name}</span>
                    </button>
                  )}
                  {clinical && ['Yellow', 'Red'].includes(activeTier) && (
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
                className="hidden xl:flex"
              />

              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={loading} onClick={() => { enableLiveSpeaker(); setShowLiveRoom(true); }}
                  className={`${searchParams.get('voice') === 'true' ? 'btn-primary voice-invite' : 'btn-secondary'} min-h-12 text-sm px-2 sm:px-3 rounded-xl cursor-pointer`}
                  title={l('हाथ-मुक्त लाइव आवाज़ कॉल', 'Hands-free Live Voice Call')}
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{l('लाइव कॉल', 'Live Voice')}</span>
                  <span className="sm:hidden">{l('लाइव', 'Live')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(true)}
                  className="btn-secondary size-12 p-0 rounded-xl cursor-pointer shrink-0 bg-surface-secondary/70 border-border-subtle"
                  aria-label={l('परामर्श इतिहास खोलें', 'Open session history')}
                  title={l('परामर्श इतिहास', 'Session History')}
                >
                  <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleNewSession}
                  className="btn-secondary size-12 p-0 rounded-xl cursor-pointer shrink-0 bg-surface-secondary/70 border-border-subtle"
                  aria-label={l('नया परामर्श सत्र शुरू करें', 'Start new session')}
                  title={l('नया सत्र शुरू करें', 'New Consultation')}
                >
                  <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Dedicated screen-reader announcement region for completed replies (avoids streaming spam) */}
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {liveAnnouncement}
          </div>

          {/* Main Scrollable Stage: Consultation Studio Launchpad OR Live Thread */}
          <div
            ref={chatScrollRef}
            onScroll={handleScroll}
            className="chat-stage flex-1 overflow-y-auto px-3 sm:px-6 py-3 sm:py-6 min-h-0 relative overscroll-contain"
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
              <div className="max-w-3xl mx-auto mb-2.5 bg-tier-red-bg border border-tier-red-border rounded-xl px-3 py-2 flex items-start justify-between gap-2 text-xs text-tier-red-text animate-fadeIn">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words leading-snug">
                    <strong className="font-bold mr-1">{l('सूचना:', 'Notice:')}</strong>
                    {error}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
                  aria-label={l('सूचना बंद करें', 'Dismiss notice')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <FollowUpBanner onEscalate={handleFollowUpEscalation} />
            {isEmptyChat ? (
              <div className="consult-start max-w-3xl mx-auto">
                <section className="chat-welcome rounded-2xl sm:rounded-3xl border border-border-subtle p-4 sm:px-8 sm:py-6">
                  <SanjeevaniOrb size={96} className="consult-orb" />
                  <h2 className="font-serif font-semibold text-2xl sm:text-4xl text-primary tracking-tight leading-tight">
                    {l('आज किस बारे में बात करें?', 'What would you like to talk about?', 'Aaj kis baare mein baat karein?')}
                  </h2>
                  <p className="mt-2 max-w-lg text-base text-secondary leading-relaxed">
                    {l('मैं संजीवनी हूँ। लक्षण चुनें, बोलकर बताएं या फोटो भेजें।',
                       'I’m Sanjeevani. Tap a common symptom below, speak naturally, or share a photo.')}
                  </p>

                  {/* Proactive Personalization Context Bar */}
                  <button
                    type="button"
                    onClick={() => setMobileContextOpen(true)}
                    className="mt-4 inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/90 border border-border-subtle text-xs font-semibold text-secondary hover:text-primary hover:border-forest cursor-pointer transition-colors"
                    title={l('मरीज प्रोफ़ाइल व स्वास्थ्य स्थितियां बदलें', 'Change patient profile & active safeguards')}
                  >
                    <User className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
                    <span>
                      {l('परामर्श:', 'For:')} <strong className="text-primary">{currentFamilyMember?.name || user?.name || l('स्वयं', 'Self')}</strong>
                      {patientContext.age != null ? ` • ${patientContext.age}y` : ''}
                      {knownConditions.length > 0 ? ` • ${knownConditions.length} ${l('सुरक्षा स्थिति', 'active safeguard(s)')}` : ''}
                      {profileAllergies.length > 0 ? ` • ${profileAllergies.length} ${l('एलर्जी', 'allergy')}` : ''}
                    </span>
                    <span className="text-forest dark:text-sage underline ml-1">{l('बदलें', 'Edit')}</span>
                  </button>
                </section>

                <div className="consult-topics">
                  {[
                    { icon: Thermometer, label: l('बुखार व थकान', 'Fever & fatigue'), text: l('मुझे बुखार और थकान हो रही है।', 'I have a fever and fatigue.') },
                    { icon: Stethoscope, label: l('खांसी / गले में खराश', 'Cough or sore throat'), text: l('मुझे खांसी और गले में खराश है।', 'I have a cough and sore throat.') },
                    { icon: HeartPulse, label: l('गैस / एसिडिटी', 'Stomach gas / acidity'), text: l('मेरे पेट में गैस और एसिडिटी हो रही है।', 'I have stomach gas and acidity.') },
                    { icon: Pill, label: l('दवा की पट्टी पढ़ें', 'Read medicine strip'), action: () => { setVisionModalScanType('prescription_medicine'); setShowVisionModal(true); } },
                    { icon: Camera, label: l('त्वचा / चोट फोटो जांच', 'Scan skin / rash photo'), action: () => { setVisionModalScanType('symptom_skin'); setShowVisionModal(true); } },
                    { icon: Leaf, label: l('अच्छी नींद के उपाय', 'Better sleep tips'), text: l('अच्छी नींद कैसे लें?', 'How can I improve my sleep quality?') },
                  ].map((item) => {
                    const StarterIcon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => (item.action ? item.action() : sendText(item.text))}
                      >
                        <StarterIcon size={20} />
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <div className="jr-row justify-center">
                  <Link className="btn-secondary p-3" to="/care/community?service=review">{l('डॉक्टर से समीक्षा', 'Request clinician review')}</Link>
                  <Link className="btn-secondary p-3" to="/care/body">{l('शरीर का नक्शा', 'Body map')}</Link>
                  <Link className="btn-secondary p-3" to="/mitra/screen">{l('आंखों की जांच', 'Eye screening')}</Link>
                  <Link className="btn-secondary p-3" to="/care/memory">{l('मेरी जानकारी', 'Health memory')} ({journal.facts.length})</Link>
                  <Link className="btn-secondary p-3" to="/ai-care">{l('देखभाल योजना', 'Plan care')}</Link>
                </div>
              </div>
            ) : (
              <div aria-busy={loading} className="consult-log max-w-3xl mx-auto w-full space-y-3 sm:space-y-4 pb-3 sm:pb-6">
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
                      onEditUserMessage={loading ? null : handleEditUserMessage}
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
                    {idx === lastBotIdx && !loading && msg.sender === 'bot' && msg.text && !msg.isLiveStreaming && msg.tier !== 'Red' && !msg.escalation && (
                      <ReviewTurn msg={msg} question={lastUserText} onAsk={sendText}/>
                    )}
                  </div>
                ))}
                {loading && !messages.at(-1)?.isLiveStreaming && (
                  <div role="status" className="py-2">
                    <CalmLoader label={coldStartSlow
                      ? l('संजीवनी सर्वर जुड़ रहा है (पहला उत्तर ~30 सेकंड ले सकता है) — ऑफ़लाइन सुरक्षा नियम सक्रिय हैं…', 'Connecting to Sanjeevani engine (first reply can take ~30s on wake) — offline safety checks stay active…')
                      : progress === 'generating'
                        ? l('उत्तर तैयार हो रहा है…', 'Preparing your reply…')
                        : progress === 'triage_node'
                          ? l('जानकारी जाँची जा रही है…', 'Checking your information…')
                          : l('संजीवनी आपका संदेश पढ़ रही है…', 'Sanjeevani is reviewing your message…')} />
                  </div>
                )}
                <Workflow trace={trace}/>
                <div ref={chatEndRef} />
              </div>
            )}
            {!isEmptyChat && showScrollBottom && (
              <button
                type="button"
                onClick={() => {
                  isNearBottomRef.current = true;
                  setShowScrollBottom(false);
                  chatEndRef.current?.scrollIntoView({ behavior: 'instant', block: 'end' });
                }}
                className="sticky bottom-2 ml-auto flex items-center justify-center w-9 h-9 rounded-full bg-surface-elevated border border-border-strong text-forest dark:text-sage shadow-elevated hover:scale-105 transition-transform cursor-pointer z-20"
                aria-label={l('नीचे नवीनतम संदेश पर जाएं', 'Scroll to latest message')}
                title={l('नवीनतम संदेश देखें', 'Jump to latest')}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Grounded Unified Multimodal Composer (Sleek Floating Dock) */}
          <div className="consult-dock shrink-0 px-3 sm:px-6 py-2 sm:py-3 bg-surface border-t border-border-subtle z-10 space-y-2">
            {!loading && lastBotMessage?.consultation_status === 'ACTIVE' && (
              <div className="symptom-row" aria-label={l('परामर्श', 'Consultation controls')}>
                <button type="button" onClick={() => sendText(l('परामर्श रोकें', 'Pause consultation'))}>{l('रुकें', 'Pause')}</button>
                <button type="button" onClick={() => sendText(l('परामर्श बंद', 'End consultation'))}>{l('समाप्त करें', 'End consultation')}</button>
              </div>
            )}
            {!isEmptyChat && contextualQuickReplies.length > 0 && (
              <div
                data-testid="contextual-quick-replies"
                className="flex items-center gap-2 overflow-x-auto pb-1 max-w-3xl mx-auto"
              >
                <span className="text-[11px] sm:text-xs font-bold text-muted uppercase tracking-wider shrink-0 inline-flex items-center gap-1 px-2 py-0.5 sm:py-1 rounded-full bg-surface-secondary border border-border-subtle">
                  <Sparkles className="w-3 h-3 text-forest dark:text-sage" />
                  <span className="hidden sm:inline">{l('सुझाए गए उत्तर:', 'Suggested:')}</span>
                </span>
                {contextualQuickReplies.map((pill, pIdx) => (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => sendText(pill)}
                    disabled={loading}
                    className="min-h-12 shrink-0 text-sm px-3 sm:px-3.5 py-1 rounded-full bg-surface hover:bg-sage-wash text-forest dark:text-sage border border-forest/20 dark:border-sage/30 shadow-2xs hover:-translate-y-0.5 active:scale-95 transition-all font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {pill}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSend}
              onDragOver={(e) => {
                if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleComposerDrop}
              className={`consult-composer max-w-3xl mx-auto rounded-2xl bg-surface border ${
                isDraggingFile ? 'border-dashed border-2 border-forest bg-sage-wash/40' : 'border-border-strong'
              } focus-within:border-sage focus-within:ring-2 focus-within:ring-sage/25 p-2 shadow-xs transition-colors`}
            >
              <textarea
                ref={inputRef}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                onPaste={handleComposerPaste}
                onFocus={() => {
                  setIsComposerFocused(true);
                  if (isNearBottomRef.current) {
                    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'instant', block: 'end' }), 140);
                  }
                }}
                onBlur={() => setIsComposerFocused(false)}
                aria-label={l('संजीवनी को संदेश लिखें', 'Message Sanjeevani AI')}
                placeholder={
                  isDraggingFile
                    ? l('फोटो यहाँ छोड़ें…', 'Drop medical photo here…')
                    : isListening
                      ? l('सुन रहा हूँ… कृपया बोलें', 'Listening… please speak')
                      : l('अपनी बात लिखें या फोटो पेस्ट करें…', 'Write a message or paste a photo…')
                }
                rows={1}
                readOnly={loading}
                className="chat-input block w-full min-h-11 px-2 py-2 text-base bg-transparent text-primary placeholder:text-muted focus:outline-none resize-none leading-snug"
              />

              <div className="flex items-center justify-between gap-1 flex-wrap pt-2 border-t border-border-subtle">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={toggleListening}
                    className={`min-h-12 px-2 sm:px-3 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-sm font-bold border border-border-subtle ${
                      isListening
                        ? 'bg-[#B42824] text-white animate-pulse'
                        : 'bg-surface-secondary text-primary hover:bg-sage-wash'
                    }`}
                    title={isListening ? l('सुनना बंद करें', 'Stop listening') : l('बोलकर संदेश दें', 'Dictate message')}
                  >
                    {isListening ? (
                      <>
                        <span className="w-2 h-2 bg-white rounded-full animate-ping" />
                        <span>{l('सुन रहे...', 'Listening...')}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        <span>{l('बोलें', 'Speak')}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setDroppedVisionFile(null); setVisionModalScanType('auto'); setShowVisionModal(true); }}
                    disabled={loading}
                    className="min-h-12 min-w-12 px-2 sm:px-3 rounded-xl bg-surface-secondary border border-border-subtle hover:bg-sage-wash text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer text-sm font-semibold"
                    title={l('दवा पर्ची या त्वचा फोटो स्कैन करें', 'Scan Rx or rash photo')}
                  >
                    <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-forest dark:text-sage" />
                    <span>{l('फोटो', 'Photo')}</span>
                  </button>
                </div>

                {loading ? (
                  <button
                    type="button"
                    onClick={handleStopGenerating}
                    aria-label={l('उत्तर रोकें', 'Stop generating')}
                    className="btn-secondary ml-auto min-h-12 px-3 sm:px-4 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 font-bold text-sm border-tier-red-border text-tier-red-text"
                  >
                    <Square aria-hidden="true" className="size-3.5 fill-current shrink-0" />
                    <span>{l('रोकें', 'Stop')}</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    aria-label={l('भेजें', 'Send')}
                    className="btn-primary ml-auto min-h-12 px-3 sm:px-5 rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 font-bold text-sm"
                  >
                    <Send aria-hidden="true" className="size-4 shrink-0" />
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
          className="consult-info hidden lg:block h-full overflow-y-auto pr-0.5"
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
        memberId={currentFamilyMember?.id}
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
          patientName={currentFamilyMember?.name || user?.name}
        />
      )}

      {/* Medical Vision Multimodal Scanner Modal */}
      <MedicalVisionModal
        isOpen={showVisionModal}
        initialScanType={visionModalScanType}
        initialFile={droppedVisionFile}
        preferredLanguage={chatScanLanguage}
        onClose={() => { setShowVisionModal(false); setVisionModalScanType('auto'); setDroppedVisionFile(null); }}
        conversationId={conversationIdRef.current}
        patientContext={patientContext}
        onScanComplete={handleVisionScanComplete}
      />

      {/* Live Hands-Free Voice Consultation Room */}
      {showLiveRoom && (
        <React.Suspense fallback={
          <button type="button" role="button" className="fixed bottom-24 z-50 left-1/2 -translate-x-1/2 rounded-xl bg-card text-primary shadow-lg p-4"
            onClick={() => setShowLiveRoom(false)}>
            {l('आवाज़ कक्ष खुल रहा है… रद्द करें', 'Opening voice room… Cancel')}
          </button>
        }>
          <LiveVoiceRoom trace={trace} progress={loading ? progress : null}
            onTurn={sendText}
            onClose={() => setShowLiveRoom(false)}
            onOpenPhoto={() => {
              setShowLiveRoom(false);
              setDroppedVisionFile(null);
              setVisionModalScanType('auto');
              setShowVisionModal(true);
            }}
          />
        </React.Suspense>
      )}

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
