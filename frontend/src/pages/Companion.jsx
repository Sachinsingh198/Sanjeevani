import React, { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import CompanionStoriesTab from '../components/companion/CompanionStoriesTab';
import CompanionSupportTab from '../components/companion/CompanionSupportTab';
import GuestAccessNotice from '../components/GuestAccessNotice';
import DisclaimerBanner from '../design-system/primitives/DisclaimerBanner';
import {
  HeartHandshake, Mic, MicOff, Send, Volume2, VolumeX,
  Sparkles, Heart, PhoneCall, BookOpen, ShieldAlert,
  ArrowLeft, MessageSquare, Home, ArrowRight, Play, Pause, Flame, ChevronRight
} from 'lucide-react';
import { speakCue } from '../lib/audioSynthesizer';
import toast from 'react-hot-toast';
import {
  transcribeAudio,
  startMediaRecorderCapture,
  isMobileAudioDevice,
  stopAllVoiceAudio,
  getMicErrorMessage,
  warmVoiceBackend,
} from '../api/voiceClient';
import StructuredBotMessage from '../components/StructuredBotMessage';
import PageVoiceGuide from '../components/PageVoiceGuide';
import BackButton from '../components/BackButton';
import { getStories, getDailyThought, sendCompanionMessage } from '../api/companionClient';
import { getEmergencyTelUri, DEMO_EMERGENCY_PHONE } from '../lib/emergencyConfig';
import {
  getLocalDateKey,
  getTimeSlotInfo,
  getDailyThoughtFallback,
  loadDailyWellnessState,
  syncDailyStateFromServer,
  recordDailyWellnessAction,
  WELLNESS_UPDATED_EVENT,
} from '../lib/dailyWellnessStore';

/* ── Mood options (6 Concept Collages: Happy, Calm, Anxious, Sad, Stressed, Lonely) ── */
const MOOD_OPTIONS = [
  { id: 'happy',     label: 'Happy',     subHi: 'प्रसन्न',   icon: '😊', bg: 'bg-tier-green-bg text-tier-green-text border-tier-green-border' },
  { id: 'calm',      label: 'Calm',      subHi: 'शांत',     icon: '😌', bg: 'bg-sage-wash text-forest dark:text-sage border-forest/20' },
  { id: 'anxious',   label: 'Anxious',   subHi: 'चिंतित',   icon: '🍃', bg: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border' },
  { id: 'sad',       label: 'Sad',       subHi: 'उदास',     icon: '🌧️', bg: 'bg-info-bg text-info-text border-info/30' },
  { id: 'stressed',  label: 'Stressed',  subHi: 'तनाव',     icon: '⚡', bg: 'bg-tier-red-bg text-tier-red-text border-tier-red-border' },
  { id: 'lonely',    label: 'Lonely',    subHi: 'अकेला',    icon: '🕊️', bg: 'bg-surface-secondary text-primary border-border-subtle' },
];

/* ── Gateway Portals for Hierarchy (Pages inside Page) ─────────────────── */
const SAATHI_PORTALS = [
  {
    id: 'chat',
    slug: 'chat',
    titleHi: 'बातचीत कक्ष',
    titleEn: 'Heart-to-Heart Chat',
    subHi: 'साथी से अपने दिल की बात कहें',
    subEn: 'Speak your heart out with your companion',
    descHi: 'अकेलापन, मन का बोझ या कोई भी चिंता — साथी हमेशा बिना किसी झिझक के सुनने और सांत्वना देने के लिए तैयार है।',
    descEn: 'Loneliness or worries — your companion is always here to listen and comfort you.',
    icon: '💬',
    badgeHi: '24x7 उपलब्ध',
    badgeEn: '24x7 Available',
    badgeColor: 'bg-gold-warm/15 text-gold-warm border-gold-warm/30',
    btnTextHi: 'बातचीत कक्ष में प्रवेश करें →',
    btnTextEn: 'Enter Chat Room →',
    btnColor: 'bg-gold-warm text-primary hover:bg-gold-warm/90',
  },
  {
    id: 'voice',
    slug: 'chat?voice=1',
    titleHi: 'आवाज़ में संवाद',
    titleEn: 'Live Voice Room',
    subHi: 'बिना लिखे सिर्फ बोलकर बातें करें',
    subEn: 'Talk naturally without typing',
    descHi: 'टाइप करने की कोई आवश्यकता नहीं। बस बोलिए और साथी भाषिणी या सर्वम न्यूरल वाणी में आपसे सीधे बात करेगा।',
    descEn: 'No need to type. Just speak and your companion will respond in natural neural voice.',
    icon: '🎙️',
    badgeHi: 'न्यूरल वॉइस AI',
    badgeEn: 'Neural Voice AI',
    badgeColor: 'bg-sage/15 text-sage dark:text-booti-glow border-sage/30',
    btnTextHi: 'बोलकर बात शुरू करें →',
    btnTextEn: 'Start Speaking →',
    btnColor: 'bg-sage text-white hover:bg-sage/90',
  },
  {
    id: 'stories',
    slug: 'stories',
    titleHi: 'पहाड़ी लोक-कहानियां',
    titleEn: 'Pahadi Folk Stories',
    subHi: 'गढ़वाल और कुमाऊं की मिठास भरी प्रेरक कथाएं',
    subEn: 'Inspiring folklore from Garhwal & Kumaon',
    descHi: 'उत्तराखंड की प्राचीन लोक-कहानियां, जो मन को सुकून देती हैं और प्रेरणा से भर देती हैं। ऑडियो में सुनें या पढ़ें।',
    descEn: 'Traditional folk tales that bring calm and warmth. Listen aloud or read.',
    icon: '📖',
    badgeHi: 'ऑडियो वाचन',
    badgeEn: 'Audio Narration',
    badgeColor: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30',
    btnTextHi: 'कहानियां सुनें व पढ़ें →',
    btnTextEn: 'Listen & Read Stories →',
    btnColor: 'bg-purple-600 text-white hover:bg-purple-700',
  },
  {
    id: 'help',
    slug: 'help',
    titleHi: 'सहायता व सुकून',
    titleEn: 'Helpline & Support',
    subHi: 'Tele-MANAS, राष्ट्रीय हेल्पलाइन व 5 मिनट विश्राम',
    subEn: 'Tele-MANAS, National Helpline & 5-min rest',
    descHi: 'मुश्किल समय में तुरंत मदद के लिए 14416 व अन्य आपातकालीन नंबर, और मन को तुरंत शांत करने वाले सरल अभ्यास।',
    descEn: 'Immediate toll-free help at 14416 and simple soothing exercises.',
    icon: '🆘',
    badgeHi: 'टोल-फ्री 14416',
    badgeEn: 'Toll-Free 14416',
    badgeColor: 'bg-emergency/15 text-emergency border-emergency/30',
    btnTextHi: 'सहायता केंद्र देखें →',
    btnTextEn: 'View Help Center →',
    btnColor: 'bg-emergency text-white hover:bg-emergency/90',
  },
];

/* ── Quick-prompt tiles shown on the "ghar" home tab ───────────────────── */
const QUICK_PROMPTS = [
  { icon: '📖', label: 'Kahani Sunao', sub: 'कहानी सुनाओ', prompt: 'Mujhe ek pahadi kahani sunao.' },
  { icon: '☀️', label: 'Subah Ki Baat', sub: 'सुबह की बात', prompt: 'Aaj subah kaise mehsoos ho raha hai mujhe?' },
  { icon: '🌿', label: 'Sukoon Ka Upaay', sub: 'सुकून का उपाय', prompt: 'Mann ko shant karne ke liye koi upaay batao.' },
  { icon: '💌', label: 'Koi Dua', sub: 'कोई दुआ', prompt: 'Mujhe koi achhi baat ya dua sunao.' },
];

/* ── Tabs config ────────────────────────────────────────────────────────── */
const TABS = [
  { id: 'ghar',  icon: '🏠', labelHi: 'मुख्य द्वार', labelEn: 'Home' },
  { id: 'baat',  icon: '💬', labelHi: 'बातचीत कक्ष', labelEn: 'Chat Room' },
  { id: 'kisse', icon: '📖', labelHi: 'कहानियां',     labelEn: 'Stories' },
  { id: 'madad', icon: '🆘', labelHi: 'सहायता',       labelEn: 'Help & Care' },
];

const INITIAL_MESSAGES = [
  {
    sender: 'companion',
    text:
      'Namaste! Swagat hai aapka Sanjeevani Saathi mein.\n\n'
      + 'Main hoon aapka apna dost — hamesha aapke paas hoon sunnae ke liye, baat karne ke liye.\n\n'
      + 'Aaj aapka din kaisa chal raha hai?',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  },
];

export default function Companion() {
  const { user } = useAuth();
  const { l, isHindi, toEnglishDigits } = useLanguage();
  const { reducedMotion, easyMode } = useTheme();
  const { subpage } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // Derive active tab from subpage URL param
  const getTabFromSubpage = (sub) => {
    if (!sub || sub === 'ghar' || sub === 'home') return 'ghar';
    if (sub === 'chat' || sub === 'baat') return 'baat';
    if (sub === 'stories' || sub === 'kisse') return 'kisse';
    if (sub === 'help' || sub === 'madad') return 'madad';
    return 'ghar';
  };

  const activeTab = getTabFromSubpage(subpage);

  const basePath = location.pathname.includes('/companion')
    ? '/mitra/companion'
    : '/mitra/saathi';

  const navigateToTab = (tabId) => {
    if (tabId === 'ghar') {
      navigate(basePath);
    } else {
      const slug = tabId === 'baat' ? 'chat' : tabId === 'kisse' ? 'stories' : 'help';
      navigate(`${basePath}/${slug}`);
    }
  };

  const [clockNow, setClockNow] = useState(() => new Date());
  const clockSlotRef = useRef(getTimeSlotInfo(new Date()).slot);
  const clockDateRef = useRef(getLocalDateKey());
  const timeSlotInfo = getTimeSlotInfo(clockNow);

  const [messages, setMessages]       = useState(INITIAL_MESSAGES);
  const [inputText, setInputText]     = useState('');
  const [selectedMood, setSelectedMood] = useState(() => loadDailyWellnessState(user?.id).todayMood || null);
  const [isListening, setIsListening] = useState(false);
  const [isReplying, setIsReplying]   = useState(false);
  const [stories, setStories]         = useState([]);
  const [dailyThought, setDailyThought] = useState(null);
  const [autoSpeak, setAutoSpeak]     = useState(true);
  const [playingStoryId, setPlayingStoryId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const localState = loadDailyWellnessState(user?.id);
    setSelectedMood(localState.todayMood || null);
    if (user?.id) {
      syncDailyStateFromServer(user.id).then((serverState) => {
        if (!cancelled && serverState) {
          setSelectedMood(serverState.todayMood || null);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    const onWellnessUpdated = (e) => {
      const todayMood = e?.detail?.todayMood ?? loadDailyWellnessState(user?.id).todayMood ?? null;
      setSelectedMood(todayMood);
    };
    window.addEventListener(WELLNESS_UPDATED_EVENT, onWellnessUpdated);

    const ticker = setInterval(() => {
      const now = new Date();
      setClockNow(now);
      const nextDate = getLocalDateKey(now);
      const nextSlot = getTimeSlotInfo(now).slot;

      if (nextDate !== clockDateRef.current || nextSlot !== clockSlotRef.current) {
        clockDateRef.current = nextDate;
        clockSlotRef.current = nextSlot;
        setSelectedMood(loadDailyWellnessState(user?.id, now).todayMood || null);
        getDailyThought(nextDate, now.getHours())
          .then((data) => {
            setDailyThought(data?.thought || getDailyThoughtFallback(now).thought);
          })
          .catch(() => setDailyThought(getDailyThoughtFallback(now).thought));
      }
    }, 60000);

    return () => {
      window.removeEventListener(WELLNESS_UPDATED_EVENT, onWellnessUpdated);
      clearInterval(ticker);
    };
  }, [user?.id]);

  const handlePlayStoryAudio = (story) => {
    if (playingStoryId === story.id) {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      setPlayingStoryId(null);
      toast('कहानी रोकी गई', { icon: '⏸️' });
    } else {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      setPlayingStoryId(story.id);
      speakCue(story.text, 'hi-IN');
      toast.success(`🔊 "${story.title}" शुरू हो रही है`);
    }
  };

  const messagesEndRef = useRef(null);
  const chatInputRef   = useRef(null);
  const recognitionRef = useRef(null);
  const recorderCtrlRef = useRef(null);
  const mediaStreamRef  = useRef(null);

  useEffect(() => () => {
    const ctrl = recorderCtrlRef.current;
    recorderCtrlRef.current = null;
    if (ctrl) {
      try { ctrl.recorder?.stop(); } catch { /* ignore */ }
    }
    if (mediaStreamRef.current) {
      try { mediaStreamRef.current.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeTab]);

  /* Auto-resize textarea — compact starting height for mobile */
  useEffect(() => {
    const textarea = chatInputRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const scrollHeight = textarea.scrollHeight;
    const newHeight = Math.min(Math.max(scrollHeight, 36), 110);
    textarea.style.height = `${newHeight}px`;
  }, [inputText]);

  useEffect(() => {
    getStories()
      .then((data) => { if (data?.stories) setStories(data.stories); })
      .catch(() => setStories([
        {
          id: 'story-1', title: 'Chidiyan Aur Shivram Dada Ki Dosti', duration: '3 min',
          summary: 'Garhwal ke ek akele dada ji aur ek gauraiya chidiya ki dosti ki dil chhoo lene wali kahani.',
          text: 'Gopeshwar ke paas ek gaon me Shivram Dada akele rehte the. Rojana subah ek choti gauraiya unke aangan me aati. Dada muskura kar kehte — "Tu mujhe kabhi akela nahi mehsoos hone deti!" Prakriti hamesha humare sath hoti hai.',
        },
        {
          id: 'story-2', title: 'Mandakini Ke Kinare Ki Shanti', duration: '4 min',
          summary: 'Nadi ki behti dhara se seekhein ki chinta ko kaise pahaadi hawa me behne diya jata hai.',
          text: 'Kedar ghaati me Mandakini nadi hamesha behti rehti hai. Pahaad chahe kitne bhi kathin hon, nadi rasta bana hi leti hai. Apni chintaon ko is behti nadi ke hawale kar dijiye.',
        },
        {
          id: 'story-3', title: 'Badrinath Ki Teetli', duration: '5 min',
          summary: 'Ek choti teetli ki yatra jo Badrinath tak pahunchi aur sabko khushiyaan di.',
          text: 'Badrinath ke paas ek rang birangi teetli rehti thi. Woh roz mandir ke charon taraf udti aur apni taraf se phoolon ka uphar chadhaati. Prakriti ki yeh chhoti si बात bahut badi khushi de sakti hai.',
        },
      ]));

    getDailyThought(getLocalDateKey(), new Date().getHours())
      .then((data) => {
        if (data?.thought) setDailyThought(data.thought);
        else setDailyThought(getDailyThoughtFallback().thought);
      })
      .catch(() => setDailyThought(getDailyThoughtFallback().thought));

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR && !isMobileAudioDevice()) {
      const rec = new SR();
      rec.continuous = false; rec.interimResults = false; rec.lang = 'hi-IN';
      rec.onresult = (e) => {
        const t = e.results[0][0].transcript;
        setInputText(t);
        handleSendMessage(t);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend   = () => setIsListening(false);
      recognitionRef.current = rec;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Voice room auto-trigger when ?voice=1 query param is present
  useEffect(() => {
    if (searchParams.get('voice') === '1' && activeTab === 'baat') {
      const timer = setTimeout(() => {
        if (!isListening && recognitionRef.current && !isMobileAudioDevice()) {
          try {
            recognitionRef.current.start();
            setIsListening(true);
            toast('आपकी आवाज़ सुन रहा हूँ... बोलिए', { icon: '🎙️' });
          } catch {
            // Already listening or unsupported
          }
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [searchParams, activeTab, isListening]);

  const stopCompanionRecording = async () => {
    const ctrl = recorderCtrlRef.current;
    recorderCtrlRef.current = null;
    setIsListening(false);

    let blob = null;
    if (ctrl) {
      try { blob = await ctrl.stop(); } catch { /* ignore */ }
    }
    if (mediaStreamRef.current) {
      try { mediaStreamRef.current.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      mediaStreamRef.current = null;
    }
    if (!blob || blob.size < 150) {
      toast('कोई आवाज़ रिकॉर्ड नहीं हुई। कृपया दोबारा बोलें।', { icon: 'ℹ️' });
      return;
    }
    const loadId = toast.loading('आवाज़ समझ रहे हैं…');
    try {
      const stt = await transcribeAudio(blob);
      toast.dismiss(loadId);
      const text = (stt?.transcript || '').trim();
      if (text) {
        setInputText(text);
        handleSendMessage(text);
      } else {
        toast('कृपया थोड़ा स्पष्ट बोलें।', { icon: 'ℹ️' });
      }
    } catch {
      toast.dismiss(loadId);
      toast.error('आवाज़ पहचानने में समस्या आई। कृपया पुनः प्रयास करें।');
    }
  };

  const handleToggleMic = async () => {
    warmVoiceBackend();
    stopAllVoiceAudio();

    if (isListening) {
      if (recorderCtrlRef.current) {
        await stopCompanionRecording();
        return;
      }
      try { recognitionRef.current?.stop(); } catch { /* ignore */ }
      setIsListening(false);
      return;
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined' && (isMobileAudioDevice() || !recognitionRef.current)) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        mediaStreamRef.current = stream;
        recorderCtrlRef.current = startMediaRecorderCapture(stream, 200);
        setIsListening(true);
        toast('सुन रहा हूँ... बोलकर दोबारा माइक दबाएं', { icon: '🎙️' });
      } catch (err) {
        setIsListening(false);
        toast.error(getMicErrorMessage(err, (hi) => hi));
      }
      return;
    }

    if (!recognitionRef.current) {
      toast.error('Voice input is not supported in this browser. Please type your message.');
      return;
    }
    try {
      recognitionRef.current.start(); setIsListening(true);
      toast('Aapki aawaz sun raha hoon... Kahiye', { icon: '🎙️' });
    } catch { setIsListening(false); }
  };

  const handleSelectMood = (mood) => {
    setSelectedMood(mood.id);
    recordDailyWellnessAction(user?.id || null, {
      event_type: 'mood',
      mood: mood.id,
      log_event: true,
      note: `Daily companion mood check-in: ${mood.label}`,
    });
    handleSendMessage(`Maine abhi mehsoos kiya ki main thoda "${mood.label}" hoon.`, mood.id);
    navigate(`${basePath}/chat`);
  };

  const handleSendMessage = async (textToSend = inputText, overrideMood = selectedMood) => {
    const text = (textToSend || '').trim();
    if (!text) return;

    setMessages((prev) => [...prev, {
      sender: 'user', text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
    setInputText('');
    setIsReplying(true);

    try {
      const historyTurns = messages.slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant', text: m.text,
      }));
      const resData = await sendCompanionMessage({
        message: text,
        user_name: user?.name || 'Aadarniya Mitra',
        language: 'hindi',
        mood: overrideMood,
        history: historyTurns,
      });
      const replyText = resData.reply;
      setMessages((prev) => [...prev, {
        sender: 'companion', text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        emergency: resData.emergency_triggered,
      }]);
      if (autoSpeak) speakCue(replyText, 'hi-IN');
    } catch {
      const fallbacks = [
        'Aapki baat mere dil ko chhoo gayi. Main hamesha yahin hoon aapke liye.',
        'Aap bilkul akele nahi hain. Pahaadon ki hawa aur suraj ki dhoop bhi saath hain.',
        'Sanjeevani Saathi aapke sath hai. Aur kya mann me chal raha hai?',
      ];
      const reply = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      setMessages((prev) => [...prev, {
        sender: 'companion', text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
      if (autoSpeak) speakCue(reply, 'hi-IN');
    } finally {
      setIsReplying(false);
    }
  };

  /* ── RENDER ─────────────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen bg-mist bg-topo-pattern text-primary pb-24 safe-bottom-nav transition-colors duration-300">

      {/* ── Top Bar ──────────────── */}
      <div className="glass-header py-3 px-3.5 sm:px-6">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <BackButton fallback="/mitra" />
            <div className="min-w-0">
              <h1 className="font-serif text-lg sm:text-xl font-bold text-primary flex items-center gap-2 leading-tight">
                <span>{l('संजीवनी साथी', 'Sanjeevani Saathi')}</span>
                <span className="hidden sm:inline-flex text-xs px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage font-bold border border-forest/15">
                  {l('स्नेहिल साथी', 'Companion')}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="tel:14416"
              className="btn-emergency touch-target min-h-[44px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 rounded-2xl whitespace-nowrap"
              title={l('टेली-मानस मानसिक स्वास्थ्य हेल्पलाइन 14416', 'Tele-MANAS Mental Health Helpline 14416')}
            >
              <PhoneCall className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">14416</span>
              <span className="hidden sm:inline">{l('14416 टेली-मानस', '14416 Tele-MANAS')}</span>
            </a>
            <button
              type="button"
              onClick={() => setAutoSpeak(!autoSpeak)}
              className={`min-w-[44px] min-h-[44px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                autoSpeak
                  ? 'bg-forest text-white border-forest shadow-xs'
                  : 'bg-surface text-secondary border-border-subtle hover:text-primary'
              }`}
              title={autoSpeak ? l("आवाज़ चालू है", "Voice On") : l("आवाज़ बंद है", "Voice Muted")}
              aria-label={autoSpeak ? l('आवाज़ चालू', 'Voice On') : l('आवाज़ बंद', 'Voice Off')}
            >
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{autoSpeak ? l('आवाज़ चालू', 'Voice On') : l('आवाज़ बंद', 'Voice Off')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Sub-Nav Tabs ─────────────── */}
      <div className="relative z-10 bg-surface border-b border-border-subtle shadow-2xs">
        <div className="max-w-3xl mx-auto flex">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => navigateToTab(tab.id)}
                className={`flex-1 flex flex-col items-center justify-center gap-1 py-3 transition-colors relative cursor-pointer min-h-[54px] ${
                  active
                    ? 'text-forest dark:text-sage font-bold'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <span className="text-lg leading-none">{tab.icon}</span>
                <span className="text-xs font-bold tracking-wide">{isHindi ? tab.labelHi : tab.labelEn}</span>
                {active && (
                  <span className="absolute bottom-0 left-1/4 right-1/4 h-1 bg-terracotta rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Tab Content ──────────────────────────────────────────────── */}
      <div className="max-w-3xl mx-auto px-3.5 sm:px-6 mt-5 sm:mt-6 space-y-5">
        <GuestAccessNotice compact />

        <DisclaimerBanner
          variant="info"
          compact
          title={l('मन की बात और भावनात्मक सहयोग (चिकित्सीय परामर्श नहीं)', 'Emotional Companion — Not Clinical Therapy or Medical Triage')}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              {l(
                'संजीवनी साथी सुनने, लोक-कथाओं और मानसिक संबल के लिए है। बीमारी या शारीरिक लक्षणों के लिए स्वास्थ्य परामर्श का उपयोग करें।',
                'Saathi is a supportive listening companion. For physical symptoms or medical assessment, please open Health Consultation.'
              )}
            </span>
            <Link
              to="/mitra/chat"
              className="text-xs font-bold text-forest dark:text-sage underline shrink-0 min-h-[44px] inline-flex items-center"
            >
              {l('स्वास्थ्य परामर्श खोलें', 'Health Consultation')}
            </Link>
          </div>
        </DisclaimerBanner>

        <PageVoiceGuide pageKey="companion" compact />

        {activeTab !== 'ghar' && (
          <div className="flex items-center justify-between clean-card p-3.5 sm:p-4 animate-fadeIn">
            <button
              type="button"
              onClick={() => navigate(basePath)}
              className="min-h-[44px] px-2 inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-forest dark:text-sage hover:underline cursor-pointer group rounded-xl"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
              <span>{l('साथी मुख्य द्वार पर लौटें', 'Back to Saathi Hub')}</span>
            </button>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-sage-wash text-forest dark:text-sage border border-forest/15">
              {activeTab === 'baat' ? l('बातचीत कक्ष', 'Chat Room') : activeTab === 'kisse' ? l('पहाड़ी लोक-कहानियां', 'Folk Stories') : l('आपातकालीन मदद', 'Crisis Support')}
            </span>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            PAGE 1: GHAR (साथी मुख्य द्वार / Home Hub)
            ════════════════════════════════════════════════════════ */}
        {activeTab === 'ghar' && (
          <div className="space-y-6 animate-fadeIn">

            {/* ── 24/7 MENTAL HEALTH CRISIS CARD (Tele-MANAS 14416) ── */}
            <div className="p-4 rounded-2xl bg-tier-red-bg border-2 border-tier-red-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#B42824] text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5 sm:mt-0">
                  <PhoneCall className={`w-5 h-5 ${reducedMotion ? '' : 'animate-pulse'}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-emergency">
                      {l('मानसिक स्वास्थ्य संकट या भारी मन? 24/7 निःशुल्क सहायता', 'Mental Health Crisis Support • 24/7 Toll-Free')}
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emergency/15 text-emergency">
                      {l('टोल-फ्री', 'Toll-Free')}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    {l('टेली-मानस (Tele-MANAS) हेल्पलाइन पर मनोवैज्ञानिकों से नि:संकोच बात करें।', 'Talk confidentially to trained mental health counselors anytime.')}
                  </p>
                </div>
              </div>
              <a
                href="tel:14416"
                className="btn-emergency touch-target min-h-[48px] px-5 py-2.5 text-xs font-bold shrink-0 flex items-center justify-center gap-2 rounded-xl shadow-xs self-stretch sm:self-auto"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{l('14416 पर कॉल करें', 'Call 14416 Now')}</span>
              </a>
            </div>

            {/* ── INTERACTIVE VISUAL HERO CARD FOR ACCESSIBILITY & LOW LITERACY ── */}
            <div className="clean-card overflow-hidden">
              {/* Responsive Hero Picture Container */}
              <div className="relative h-56 sm:h-64 w-full overflow-hidden group">
                <img
                  src="/assets/saathi/companion_hero.jpg"
                  alt="संजीवनी साथी - आपका अपना बुजुर्ग साथी"
                  className="w-full h-full object-cover object-center filter brightness-95 contrast-105 group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex flex-col justify-end p-5 sm:p-6">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest text-white text-xs font-bold uppercase tracking-wider mb-2 w-fit shadow-xs">
                    <span>🍵 {l('अपना पहाड़ी साथी', 'Elder Companion')}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl md:text-3xl font-serif font-bold text-white leading-tight">
                    {l('"आओ बेटा, बैठो... मन का बोझ हल्का करो"', '"Come, sit comfortably... lighten your mind"')}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-xl leading-relaxed">
                    {l(
                      'लिखने या पढ़ने की कोई ज़रूरत नहीं! बस माइक दबाएं और दिल की बात बोलें — साथी हमेशा आपके साथ है।',
                      'No typing required — press Talk by Voice and speak freely, or write gently when you feel ready.'
                    )}
                  </p>
                </div>

                {/* 1-Tap Audio Guide Button */}
                <button
                  type="button"
                  onClick={() => speakCue(l('नमस्ते! मैं आपका अपना संजीवनी साथी हूँ। बिना किसी चिंता के माइक दबाकर बोलें या टाइप करें।', 'Namaste! I am your Sanjeevani Saathi. Tap Voice or Chat anytime to talk gently.'), 'hi-IN')}
                  className="min-h-[44px] absolute top-3 right-3 sm:top-4 sm:right-4 z-10 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface/95 hover:bg-surface text-primary text-xs font-bold shadow-md cursor-pointer backdrop-blur-xs"
                  title={l('साथी की आवाज़ में सुनें', 'Listen to companion intro')}
                >
                  <Volume2 className="w-4 h-4 text-forest dark:text-sage" />
                  <span>{l('आवाज़ सुनें', 'Listen Audio')}</span>
                </button>
              </div>

              {/* Accessible Action Bar */}
              <div className="p-4 sm:p-5 bg-surface flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-border-subtle">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className={`w-2.5 h-2.5 rounded-full bg-forest inline-block ${reducedMotion ? '' : 'animate-pulse'}`} />
                  <span className="font-semibold">
                    {l('24x7 निःशुल्क सेवा • बिना किसी झिझक के बात करें', 'Free 24/7 listening companion • Private & calm')}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                  <button
                    onClick={() => navigate(`${basePath}/chat?voice=1`)}
                    className="btn-primary flex-1 sm:flex-initial min-h-[48px] px-5 py-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Mic className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                    <span>{l('बोलकर बात करें', 'Live Voice')}</span>
                  </button>

                  <button
                    onClick={() => navigate(`${basePath}/chat`)}
                    className="btn-secondary flex-1 sm:flex-initial min-h-[48px] px-5 py-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 text-sage" />
                    <span>{l('बातचीत कक्ष', 'Chat Room')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Daily Blessing Banner */}
            {dailyThought && (
              <div className="clean-card p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 border-l-4 border-l-sage">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-sage/10 text-sage flex items-center justify-center shrink-0 text-lg sm:text-xl font-serif">
                    ✨
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                      <p className="text-xs font-bold uppercase text-forest dark:text-sage tracking-wider">{l('आज का विचार', 'Today\'s Reflection')}</p>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage">
                        {l(timeSlotInfo.labelHi, timeSlotInfo.labelEn)}
                      </span>
                    </div>
                    <p className="font-serif italic text-xs sm:text-sm text-primary leading-relaxed">
                      "{dailyThought.quote}"
                    </p>
                    <p className="text-xs text-muted mt-1">
                      <strong className="text-forest dark:text-sage font-medium">{l('सुझाव:', 'Suggestion:')}</strong>{' '}
                      {dailyThought.action}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakCue(`${dailyThought.quote}. ${dailyThought.action}`, 'hi-IN')}
                  className="btn-secondary min-h-[44px] px-4 py-2 text-xs font-bold flex items-center gap-1.5 shrink-0 self-end sm:self-center cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-forest dark:text-sage" />
                  <span>{l('सुनिए', 'Listen')}</span>
                </button>
              </div>
            )}

            {/* Mood Check-In — Screen 5 Design Direction: You're not alone ❤️ */}
            <div className="clean-card p-5 sm:p-6 border border-border-subtle shadow-card space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-lg sm:text-2xl font-bold text-primary flex items-center gap-2">
                    <span>{l('आप अकेले नहीं हैं', "You're not alone")}</span>
                    <span className="text-emergency">❤️</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-muted mt-0.5">
                    {l('बताइए आज आपका मन कैसा महसूस कर रहा है:', "Share how you're feeling today:")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => speakCue('Aap akele nahi hain. Bataiye aaj aapka mann kaisa mehsoos kar raha hai. Saathi aapko sunne ke liye taiyaar hai.', 'hi-IN')}
                  className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs text-forest dark:text-sage font-bold hover:underline cursor-pointer rounded-xl"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{l('सुनें', 'Listen')}</span>
                </button>
              </div>

              {/* 6 Mood Cards in 3x2 Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
                {MOOD_OPTIONS.map((mood) => {
                  const isSel = selectedMood === mood.id;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => handleSelectMood(mood)}
                      aria-pressed={isSel}
                      className={`flex flex-col items-center justify-center gap-1.5 p-3 sm:p-4 rounded-2xl border transition-all cursor-pointer min-h-[88px] sm:min-h-[100px] ${mood.bg} ${
                        isSel ? 'ring-2 ring-forest font-bold shadow-xs' : 'hover:shadow-xs'
                      }`}
                    >
                      <span className="text-2xl sm:text-3xl leading-none">{mood.icon}</span>
                      <span className="text-xs sm:text-sm font-bold text-center leading-tight">
                        {l(mood.subHi, mood.label)}
                      </span>
                      {isSel && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage">
                          {l('आज ✓', 'Today ✓')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Welcoming Prompt Tile */}
              <button
                type="button"
                onClick={() => navigate(`${basePath}/chat`)}
                className="w-full p-4 rounded-2xl bg-surface-secondary hover:bg-surface border border-border-subtle hover:border-sage/40 flex items-center justify-between gap-3 transition-all cursor-pointer group shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-sage-light text-sage flex items-center justify-center shrink-0">
                    <HeartHandshake className="w-5 h-5" />
                  </div>
                  <div className="text-left">
                    <p className="text-xs sm:text-sm font-bold text-primary">
                      {l('मैं हमेशा आपके साथ हूँ।', "I'm here for you.")}
                    </p>
                    <p className="text-xs text-muted">
                      {l('आइए थोड़ी बातचीत करें, मन हल्का होगा।', "Let's talk if you'd like.")}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted group-hover:text-sage group-hover:translate-x-1 transition-all" />
              </button>
            </div>

            {/* ── Hierarchical Gateway Cards (Pages Inside Saathi) ─────────── */}
            <div>
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <div>
                  <h2 className="font-serif text-base sm:text-lg font-bold text-primary flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sage" />
                    {l('साथी के मुख्य कक्ष व विभाग', 'Saathi Dedicated Rooms')}
                  </h2>
                  <p className="text-xs text-muted">
                    {l('अपनी सुविधा अनुसार समर्पित कक्ष में प्रवेश करें:', 'Enter the dedicated room of your choice:')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {SAATHI_PORTALS.map((portal) => (
                  <div
                    key={portal.id}
                    onClick={() => {
                      if (portal.slug.includes('?')) {
                        navigate(`${basePath}/${portal.slug}`);
                      } else {
                        navigate(`${basePath}/${portal.slug}`);
                      }
                    }}
                    className="clean-card-interactive p-4 sm:p-5 flex flex-col justify-between group cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="w-10 h-10 rounded-xl bg-sage/10 text-sage flex items-center justify-center text-xl shrink-0 group-hover:scale-105 transition-transform">
                          {portal.icon}
                        </div>
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-secondary border border-border-subtle text-muted">
                          {isHindi ? portal.badgeHi : portal.badgeEn}
                        </span>
                      </div>
                      <h3 className="font-serif font-bold text-base text-primary mb-1">
                        {isHindi ? portal.titleHi : portal.titleEn}
                      </h3>
                      <p className="text-xs text-muted leading-relaxed mb-4">
                        {isHindi ? portal.descHi : portal.descEn}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-border-subtle flex items-center justify-between">
                      <span className="text-xs font-bold text-sage flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                        <span>{isHindi ? portal.btnTextHi : portal.btnTextEn}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Prompt Tiles */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-serif text-base font-bold text-primary">
                  {l('💬 त्वरित शुरुआत', '💬 Quick Prompts')}
                </h2>
                <button
                  onClick={() => speakCue('Kisi ek tile ko dabaakar turant baat shuru karein.', 'hi-IN')}
                  className="touch-target inline-flex items-center gap-1 text-xs text-sage font-bold hover:underline cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> {l('सुनें', 'Listen')}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.prompt}
                    onClick={() => {
                      handleSendMessage(qp.prompt);
                      navigate(`${basePath}/chat`);
                    }}
                    className="clean-card-interactive flex flex-col items-center justify-center gap-1.5 p-3.5 sm:p-4 text-center cursor-pointer min-h-[96px]"
                  >
                    <span className="text-2xl sm:text-3xl">{qp.icon}</span>
                    <p className="font-bold text-xs text-primary leading-tight">{qp.label}</p>
                    <p className="text-xs text-muted">{qp.sub}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Big CTA */}
            <button
              onClick={() => navigate(`${basePath}/chat`)}
              className="btn-primary w-full min-h-[48px] flex items-center justify-center gap-2.5 p-4 rounded-2xl font-bold text-sm sm:text-base transition-all shadow-xs active:scale-95 cursor-pointer"
            >
              <MessageSquare className="w-5 h-5" />
              <span>{l('साथी से सीधा संवाद शुरू करें →', 'Enter Chat Room →')}</span>
            </button>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            PAGE 2: BAAT KAREIN (बातचीत कक्ष / Dedicated Chat Page)
            ════════════════════════════════════════════════════════ */}
        {activeTab === 'baat' && (
          <div className="animate-fadeIn space-y-4">
            <div className="clean-card overflow-hidden flex flex-col h-[calc(100dvh-200px)] sm:h-[72vh] min-h-[420px]">

              {/* Chat Header */}
              <div className="p-3 sm:p-4 bg-surface-secondary border-b border-border-subtle flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => navigate(basePath)}
                    className="p-2 rounded-xl text-muted hover:text-primary hover:bg-surface cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
                    aria-label={l('साथी हब पर वापस जाएं', 'Back to Saathi Hub')}
                    title={l('साथी हब पर वापस जाएं', 'Back to Saathi Hub')}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="w-9 h-9 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center shadow-xs text-base shrink-0">
                    🤝
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-serif font-bold text-sm text-primary leading-tight truncate">
                      {l('संजीवनी साथी कक्ष', 'Sanjeevani Companion Room')}
                    </h2>
                    <p className="text-xs text-muted flex items-center gap-1.5 mt-0.5">
                      <span className={`w-2 h-2 rounded-full bg-forest inline-block ${reducedMotion ? '' : 'animate-pulse'}`} />
                      <span className="truncate">{l('हमेशा सुनने के लिए उपस्थित', 'Here with listening care')}</span>
                    </p>
                  </div>
                </div>

                {/* Quick actions */}
                <div className="flex items-center gap-2 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSendMessage('Mujhe ek purani sundar kahani sunao.')}
                    className="btn-secondary min-h-[44px] px-3 py-1.5 text-xs cursor-pointer"
                  >
                    📖 {l('कहानी', 'Story')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`${basePath}/help`)}
                    className="btn-emergency min-h-[44px] px-3 py-1.5 text-xs cursor-pointer"
                  >
                    🆘 {l('मदद', 'Help')}
                  </button>
                </div>
              </div>

              {/* Messages Area */}
              <div className="flex-1 p-3 sm:p-5 overflow-y-auto space-y-3.5 bg-mist/30">
                {messages.map((m, idx) => {
                  const isUser = m.sender === 'user' || m.role === 'user';
                  return (
                    <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'} animate-fadeIn`}>
                      {!isUser && (
                        <div className="w-8 h-8 rounded-xl bg-sage/15 text-sage flex items-center justify-center shrink-0 mr-2 mt-1 text-base">🤝</div>
                      )}
                      <div
                        className={`max-w-[88%] sm:max-w-[75%] rounded-2xl p-3.5 sm:p-4 shadow-xs relative ${
                          isUser
                            ? 'bg-sage text-white user-msg-bubble rounded-tr-xs'
                            : 'bg-surface text-primary border border-border-subtle rounded-tl-xs'
                        }`}
                      >
                        {!isUser && (
                          <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-border-subtle">
                            <span className="text-xs font-bold uppercase tracking-wider text-sage">
                              {l('संजीवनी साथी', 'Saathi')}
                            </span>
                            <button
                              type="button"
                              onClick={() => speakCue(m.text, 'hi-IN')}
                              className="text-muted hover:text-primary transition-colors min-w-[44px] min-h-[44px] -my-2 -mr-2 flex items-center justify-center cursor-pointer"
                              title={l('बोलकर सुनाएं', 'Read aloud')}
                              aria-label={l('बोलकर सुनाएं', 'Read aloud')}
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                        {isUser ? (
                          <p className="text-sm whitespace-pre-wrap leading-relaxed text-white dark:text-white font-medium select-text">{m.text}</p>
                        ) : (
                          <StructuredBotMessage text={m.text} />
                        )}
                        <div className={`text-xs mt-1.5 text-right ${isUser ? 'text-white/70' : 'text-muted'}`}>
                          {m.timestamp}
                        </div>
                      </div>
                      {isUser && (
                        <div className="w-8 h-8 rounded-xl bg-sage text-white flex items-center justify-center shrink-0 ml-2 mt-1 text-base">🙂</div>
                      )}
                    </div>
                  );
                })}

                {isReplying && (
                  <div className="flex justify-start">
                    <div className="w-8 h-8 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center shrink-0 mr-2 text-base">🤝</div>
                    <div className="bg-surface p-3 rounded-2xl rounded-tl-xs border border-border-subtle text-xs text-muted flex items-center gap-2">
                      <HeartHandshake className={`w-4 h-4 text-forest dark:text-sage ${reducedMotion ? '' : 'animate-spin'}`} />
                      <span>{l('स्नेह से सोच रहा हूँ...', 'Thinking warmly...')}</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* ── Compact Responsive Mobile Input Bar ────────────────── */}
              <div className="p-3 bg-surface border-t border-border-subtle shrink-0">
                {isListening && (
                  <div className="flex items-center justify-center gap-1.5 mb-2 text-emergency text-xs font-bold animate-pulse">
                    <Mic className="w-3.5 h-3.5" />
                    <span>{l('आपकी आवाज़ सुन रहा हूँ... बोलिए', 'Listening... Please speak')}</span>
                  </div>
                )}
                <form
                  onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
                  className="flex items-end gap-2"
                >
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    className={`p-3 rounded-xl font-bold transition-all shrink-0 cursor-pointer min-h-[48px] min-w-[48px] flex items-center justify-center ${
                      isListening
                        ? 'bg-[#B42824] text-white animate-pulse ring-2 ring-[#B42824]/40'
                        : 'bg-sage/10 text-sage hover:bg-sage/15 border border-sage/20'
                    }`}
                    title={isListening ? l('सुनना बंद करें', 'Stop listening') : l('बोलिए', 'Speak (Mic)')}
                    aria-label="Toggle Voice Input"
                  >
                    {isListening ? <MicOff className="w-5 h-5 text-white" /> : <Mic className="w-5 h-5" />}
                  </button>
                  <textarea
                    ref={chatInputRef}
                    rows={1}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={isListening ? l('आपकी आवाज़ सुन रहा हूँ...', 'Listening...') : l('साथी से बात करें या बोलें...', 'Chat or speak with your companion...')}
                    className="flex-1 min-w-0 bg-surface border border-border-subtle rounded-xl px-4 py-3 text-sm sm:text-base text-primary focus:outline-none focus:ring-2 focus:ring-sage resize-none overflow-y-auto leading-normal min-h-[48px] max-h-[120px]"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || isReplying}
                    className="btn-primary min-h-[48px] min-w-[48px] px-4 py-3 rounded-xl disabled:opacity-40 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer font-bold text-xs"
                    title="Send"
                    aria-label="Send Message"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">{l('भेजें', 'Send')}</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Bottom Return Action */}
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => navigate(basePath)}
                className="min-h-[44px] px-4 inline-flex items-center gap-2 text-xs font-bold text-forest dark:text-sage hover:underline cursor-pointer rounded-xl"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{l('साथी मुख्य द्वार पर वापस जाएं', 'Back to Saathi Hub')}</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'kisse' && (
          <CompanionStoriesTab
            stories={stories}
            playingStoryId={playingStoryId}
            handlePlayStoryAudio={handlePlayStoryAudio}
            handleDiscussStory={(story) => {
              handleSendMessage(`Mujhe yeh kahani sunao: ${story.title}`);
              navigate(`${basePath}/chat`);
            }}
            speakCue={speakCue}
            onBackToHub={() => navigate(basePath)}
            l={l}
            reducedMotion={reducedMotion}
          />
        )}

        {activeTab === 'madad' && (
          <CompanionSupportTab
            demoEmergencyPhone={DEMO_EMERGENCY_PHONE}
            getEmergencyTelUri={getEmergencyTelUri}
            speakCue={speakCue}
            onEnterChat={() => navigate(`${basePath}/chat`)}
            onBackToHub={() => navigate(basePath)}
            l={l}
          />
        )}

      </div>
    </div>
  );
}
