import Daily from '../journey/Daily'
import {useJournal} from '../journey/JournalProvider'
import '../components/studio.css';
import React, { useState, useEffect, useEffectEvent, useRef } from 'react';
import { Link, useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  HeartHandshake, Mic, MicOff, Send, Volume2, VolumeX,
  Sparkles, Heart, PhoneCall, BookOpen, ShieldAlert,
  ArrowLeft, MessageSquare, Home, ArrowRight, Play, Pause, Flame, ChevronRight
} from 'lucide-react';
import { speakCue, stopCue } from '../lib/audioSynthesizer';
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
import { getEmergencyTelUri } from '../lib/emergencyConfig';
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
  { id: 'happy',     label: 'Happy',     subHi: 'प्रसन्न',   icon: '😊', bg: 'bg-amber-50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-900/40' },
  { id: 'calm',      label: 'Calm',      subHi: 'शांत',     icon: '😌', bg: 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/40' },
  { id: 'anxious',   label: 'Anxious',   subHi: 'चिंतित',   icon: '🍃', bg: 'bg-orange-50 dark:bg-orange-950/20 text-orange-900 dark:text-orange-300 border-orange-200 dark:border-orange-900/40' },
  { id: 'sad',       label: 'Sad',       subHi: 'उदास',     icon: '🌧️', bg: 'bg-blue-50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300 border-blue-200 dark:border-blue-900/40' },
  { id: 'stressed',  label: 'Stressed',  subHi: 'तनाव',     icon: '⚡', bg: 'bg-rose-50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-300 border-rose-200 dark:border-rose-900/40' },
  { id: 'lonely',    label: 'Lonely',    subHi: 'अकेला',    icon: '🕊️', bg: 'bg-stone-50 dark:bg-stone-900/30 text-stone-900 dark:text-stone-300 border-stone-200 dark:border-stone-800' },
];

const TABS = [
  ['ghar', Home, 'मुख्य', 'Home'], ['baat', MessageSquare, 'बातचीत', 'Chat'],
  ['kisse', BookOpen, 'कहानियाँ', 'Stories'], ['madad', HeartHandshake, 'सहायता', 'Help'],
];

export default function Companion() {
  const { user } = useAuth();
  const { l, lang, isHindi, toEnglishDigits } = useLanguage();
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
  useEffect(()=>{ window.scrollTo({top:0,behavior:'instant'}); },[activeTab]);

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

  const {data:journal,save:saveJournal,add:addJournal}=useJournal()
  const [memory,editMemory]=useState(journal.saathiNote||'')
  const [useMemory,includeMemory]=useState(false)
  const [clockNow, setClockNow] = useState(() => new Date());
  const clockSlotRef = useRef(getTimeSlotInfo(new Date()).slot);
  const clockDateRef = useRef(getLocalDateKey());
  const timeSlotInfo = getTimeSlotInfo(clockNow);

  const [messages, setMessages]       = useState(() => [{
    sender: 'companion', locale: lang === 'en' ? 'en-IN' : 'hi-IN',
    text: l('नमस्ते! आज आपका दिन कैसा रहा?', 'Welcome to Saathi. How has your day been?'),
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }]);
  const [inputText, setInputText]     = useState('');
  const [selectedMood, setSelectedMood] = useState(() => loadDailyWellnessState(user?.id).todayMood || null);
  const [isListening, setIsListening] = useState(false);
  const sendingRef = useRef(false);
  const [sendError, setSendError] = useState(false);
  const [isReplying, setIsReplying]   = useState(false);
  const [stories, setStories]         = useState([]);
  const [dailyThought, setDailyThought] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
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
      stopCue();
      setPlayingStoryId(null);
      toast(l('कहानी रोकी गई','Story stopped'), { icon: '⏸️' });
    } else {
      stopCue();
      setPlayingStoryId(story.id);
      speakCue(story.text, 'hi-IN', {onEnd:()=>setPlayingStoryId(null)});
      toast.success(`🔊 "${story.title}" शुरू हो रही है`);
    }
  };

  const messagesEndRef = useRef(null);
  const chatInputRef   = useRef(null);
  const recognitionRef = useRef(null);
  const recorderCtrlRef = useRef(null);
  const mediaStreamRef  = useRef(null);
  const micSession = useRef(0);

  useEffect(() => () => {
    stopCue();
    setPlayingStoryId(null);
    micSession.current++;
    setIsListening(false);
    const ctrl = recorderCtrlRef.current;
    recorderCtrlRef.current = null;
    if (ctrl) {
      try { ctrl.recorder?.stop(); } catch { /* ignore */ }
    }
    if (mediaStreamRef.current) {
      try { mediaStreamRef.current.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      mediaStreamRef.current = null;
    }
  }, [activeTab]);

  useEffect(() => {
    const list = messagesEndRef.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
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
      .then(data => {
        if (!Array.isArray(data?.stories) || !data.stories.length) throw new Error('No stories');
        setStories(data.stories);
      })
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

  }, []);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || isMobileAudioDevice() || activeTab !== 'baat') return;
    const rec = new SR();
    rec.lang = lang === 'en' ? 'en-IN' : 'hi-IN';
    rec.onresult = e => setInputText(e.results[0][0].transcript);
    rec.onerror = rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    return () => {
      rec.onresult = rec.onend = rec.onerror = null;
      rec.abort();
      recognitionRef.current = null;
      setIsListening(false);
    };
  }, [activeTab, lang]);

  const startDictation = useEffectEvent(() => { if (!isListening) handleToggleMic(); });

  // Voice room auto-trigger when ?voice=1 query param is present
  useEffect(() => {
    if (searchParams.get('voice') === '1' && activeTab === 'baat') {
      const timer = setTimeout(()=>startDictation(),500);
      return () => clearTimeout(timer);
    }
  }, [searchParams, activeTab]);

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
        const session = micSession.current;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (session !== micSession.current) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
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
    addJournal({kind:'mood',title:mood.label,detail:mood.id});
    recordDailyWellnessAction(user?.id || null, {
      event_type: 'mood',
      mood: mood.id,
      log_event: true,
      note: `Daily companion mood check-in: ${mood.label}`,
    });
  };

  const draftMessage = text => {
    setInputText(text);
    navigateToTab('baat');
  };

  const readReplies = useRef(false);
  useEffect(() => {
    readReplies.current = autoSpeak && activeTab==='baat';
    return () => {readReplies.current=false};
  },[activeTab,autoSpeak]);
  const handleSendMessage = async (textToSend = inputText, overrideMood = selectedMood) => {
    const text = (textToSend || '').trim();
    if (!text || sendingRef.current) return;
    sendingRef.current = true;
    setSendError(false);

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
        language: lang === 'en' ? 'english' : lang === 'garh' ? 'garhwali' : 'hindi',
        mood: overrideMood,
        history: useMemory&&journal.saathiNote?[{role:'user',text:journal.saathiNote},...historyTurns.slice(-5)]:historyTurns,
      });
      const replyText = resData.reply?.trim();
      if (!replyText) throw new Error('Missing reply');
      setMessages((prev) => [...prev, {
        sender: 'companion', text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        emergency: resData.emergency_triggered, preset: resData.source === 'preset', locale: lang === 'en' ? 'en-IN' : 'hi-IN',
      }]);
      if (readReplies.current) speakCue(replyText, lang === 'en' ? 'en-IN' : 'hi-IN');
    } catch {
      setMessages(prev => prev.slice(0, -1));
      setInputText(text);
      setSendError(true);
    } finally {
      sendingRef.current = false;
      setIsReplying(false);
    }
  };

  /* ── RENDER ─────────────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen bg-mist bg-topo-pattern text-primary safe-bottom-nav transition-colors duration-300">

      <div className="practice-shell saathi-home">
        <div className="studio-row">
          <div className="studio-inline"><BackButton fallback="/mitra"/><h1>{l('संजीवनी साथी','Sanjeevani Saathi')}</h1></div>
          <div className="studio-inline">
            <a href="tel:14416" className="studio-text support-link"><PhoneCall size={17}/>Tele-MANAS · 14416</a>
            <button type="button" className="studio-btn" aria-pressed={autoSpeak}
              onClick={()=>{if(autoSpeak) {stopCue();stopAllVoiceAudio()} setAutoSpeak(!autoSpeak)}}>
              {autoSpeak?<Volume2 size={17}/>:<VolumeX size={17}/>}{l('जवाब सुनें','Read replies')}
            </button>
          </div>
        </div>
        <nav className="studio-tabs" aria-label={l('साथी','Saathi')}>
          {TABS.map(([id,Icon,hi,en])=><button key={id} aria-current={id===activeTab?'page':undefined} onClick={()=>navigateToTab(id)}>
            <Icon size={18}/>{l(hi,en)}
          </button>)}
        </nav>
        <div key={activeTab} className="saathi-page">
        {activeTab === 'ghar' && <div className="studio-stack">
          <Daily/>
          <section className="saathi-welcome">
            <div className="studio-stack">
              <h2>{l('आज मन में क्या है?', 'What’s on your mind?')}</h2>
              <p>{l('साथी एक एआई है। अपनी बात लिखें या बोलें।','Saathi is an AI companion. Type a message or speak at your own pace.')}</p>
              <div className="studio-inline">
                <button className="studio-btn primary" onClick={()=>navigateToTab('baat')}><MessageSquare size={17}/>{l('बात करें','Start chat')}</button>
                <button className="studio-btn" onClick={()=>navigate(basePath+'/chat?voice=1')}><Mic size={17}/>{l('बोलें','Use voice')}</button>
              </div>
            </div>
            <img src="/assets/saathi/companion_hero.jpg" alt=""/>
          </section>
          <details className="studio-card">
            <summary>{l('मेरी पसंद और हालचाल','My preferences and check-ins')}</summary>
            <label>{l('मेरी पसंद','How would you like Saathi to respond?')}
              <textarea className="w-full p-3 rounded-xl border" maxLength={280} value={memory} onChange={e=>editMemory(e.target.value)}/></label>
            <div className="studio-row">
              <button className="studio-btn" onClick={async()=>{if(await saveJournal(d=>({...d,saathiNote:memory.trim()}))){includeMemory(false);toast.success(l('सहेजा','Saved on device'))}}}>Save on device</button>
              <button className="studio-btn" onClick={()=>{saveJournal(d=>({...d,saathiNote:''}));editMemory('');includeMemory(false)}}>Forget</button>
            </div>
            {journal.saathiNote&&<label><input type="checkbox" checked={useMemory} onChange={e=>includeMemory(e.target.checked)}/> Include saved preference with messages this session</label>}
            {journal.events.filter(e=>e.kind==='mood').slice(0,7).map(e=><p key={e.id}>{new Date(e.at).toLocaleDateString()} · {e.title}</p>)}
          </details>
          <section className="studio-card studio-stack">
            <h2>{l('आज कैसा महसूस हो रहा है?', 'How are you feeling today?')}</h2>
            <p className="studio-small">{l('मूड सेव करने के लिए एक विकल्प चुनें।','Choose a mood to log it in your wellness activity.')}</p>
            <div className="mood-choices">{MOOD_OPTIONS.map(m=>
              <button className={m.bg} key={m.id} aria-pressed={selectedMood===m.id} onClick={()=>handleSelectMood(m)}>
                <span aria-hidden="true">{m.icon}</span>{l(m.subHi,m.label)}
              </button>)}</div>
            {selectedMood && <div className="studio-row">
              <p role="status">{l('आज का मूड दर्ज हुआ।','Mood logged for today.')}</p>
              <button className="studio-text" onClick={()=>draftMessage(l('मैं अपने मन की बात करना चाहता हूँ।','I’d like to talk about how I’m feeling today.'))}>{l('इस पर बात करें','Talk about it')}<ArrowRight size={16}/></button>
            </div>}
          </section>
          <div className="practice-pair">
            <button className="saathi-story" onClick={()=>navigateToTab('kisse')}>
              <img src="/assets/saathi/storytelling.jpg" alt=""/>
              <span><strong>{l('पहाड़ी कहानियाँ','Stories from the hills')}</strong>{l('पढ़ें या सुनें','Read or listen')} ↗</span>
            </button>
            <div className="studio-card studio-stack">
              <h2>{l('बात कैसे शुरू करें?', 'A conversation starter')}</h2>
              {[l('आज के दिन के बारे में बात करें।','Let’s talk about my day.'),l('मन को शांत करना है।','I need a quiet moment.'),l('मुझे एक अच्छी बात सुनाएँ।','Tell me something uplifting.')].map(text=>
                <button key={text} className="studio-text" onClick={()=>draftMessage(text)}>{text}<ArrowRight size={16}/></button>)}
            </div>
          </div>
          {dailyThought && <div className="studio-card studio-stack">
            <div className="studio-row"><strong>{l(timeSlotInfo.labelHi,timeSlotInfo.labelEn)}</strong>
              <button className="studio-text" onClick={()=>speakCue(dailyThought.quote+'. '+dailyThought.action,'hi-IN')}><Volume2 size={16}/>{l('सुनें','Listen')}</button>
            </div><p>{dailyThought.quote}</p><p>{dailyThought.action}</p>
          </div>}
          <PageVoiceGuide pageKey="companion"/>
        </div>}

        {activeTab === 'baat' && (
          <div className="animate-fadeIn space-y-4">
            <div className="saathi-chat clean-card overflow-hidden flex flex-col">

              <div className="studio-row chat-intro">
                <strong>{l('साथी से बातचीत','Chat with Saathi')}</strong>
                <span>{l('एआई साथी','AI companion')}</span>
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
                              {m.preset ? l('साथी का सहेजा संदेश', 'Saved Saathi message') : l('संजीवनी साथी', 'Saathi')}
                            </span>
                            <button
                              onClick={() => speakCue(m.text, m.locale || 'hi-IN')}
                              className="text-muted hover:text-primary transition-colors p-1 cursor-pointer"
                              title={l('बोलकर सुनाएं', 'Read aloud')}
                              aria-label="Speak aloud"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        {isUser ? (
                          <p className="text-base whitespace-pre-wrap leading-relaxed text-white dark:text-white font-medium select-text">{m.text}</p>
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
                    <div className="w-8 h-8 rounded-xl bg-sage/15 text-sage flex items-center justify-center shrink-0 mr-2 text-base">🤝</div>
                    <div className="bg-surface p-3 rounded-2xl rounded-tl-xs border border-border-subtle text-xs text-muted flex items-center gap-2">
                      <span aria-hidden="true" className="saathi-typing"><i /><i /><i /></span>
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
                {sendError && <p role="alert" className="mb-2 text-sm text-secondary">{l('साथी से संपर्क नहीं हुआ। संदेश सुरक्षित है, दोबारा भेजें।', 'Couldn’t reach Saathi. Your message is ready to send again.')}</p>}
                <form
                  onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
                  className="flex items-end gap-2"
                >
                  <button
                    type="button"
                    disabled={isReplying}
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
                    disabled={isReplying}
                    aria-label={l('साथी को संदेश', 'Message Saathi')}
                    ref={chatInputRef}
                    rows={1}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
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
                className="inline-flex items-center gap-2 text-xs font-bold text-muted hover:text-gold-warm cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{l('← साथी मुख्य द्वार पर वापस जाएं', 'Back to Saathi')}</span>
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            PAGE 3: KISSE (पहाड़ी लोक-कहानियां / Dedicated Stories Page)
            ════════════════════════════════════════════════════════ */}
        {activeTab === 'kisse' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-sage" />
                  {l('पहाड़ी लोक-कथाएं', 'Pahadi Folk Stories')}
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  {l('उत्तराखंड की मीठी लोक-कथाएं — आवाज़ में सुनें या पढ़ें', 'Inspiring folklore from Garhwal & Kumaon — listen aloud or read')}
                </p>
              </div>
              <button
                onClick={() => speakCue('Yahaan pahaadi lok-kathayein hain. Har kahani ke paas suniye ka button hai, use dabakar aaram se sunein.', 'hi-IN')}
                className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-sage" /> <span>{l('गाइड सुनें', 'Audio Guide')}</span>
              </button>
            </div>

            {!stories.length && <p className="studio-note">{l('अभी कोई कहानी उपलब्ध नहीं है।','No stories available right now.')}</p>}
            {/* Stories Grid */}
            <div className="space-y-4">
              {stories.map((story) => {
                const isPlaying = playingStoryId === story.id;
                return (
                  <div
                    key={story.id}
                    className={`clean-card overflow-hidden transition-all border border-border-subtle ${
                      isPlaying ? 'ring-2 ring-forest shadow-card' : ''
                    }`}
                  >
                    <div className="studio-row p-3">
                      <button className="studio-btn" onClick={()=>draftMessage(l('एक नया अंत सोचें · ','Imagine another ending to ')+story.title)}>{l('नया अंत','Change the ending')}</button>
                      <button className="studio-btn" onClick={()=>draftMessage(l('इस कहानी पर बात करें · ','Let’s reflect on the story ')+story.title)}>{l('चर्चा करें','Discuss')}</button>
                    </div>
                    {/* Story cover */}
                    <div className="bg-surface-secondary p-4 sm:p-5 border-b border-border-subtle">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-forest/15 text-forest flex items-center justify-center text-2xl shrink-0">
                          📖
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-xs bg-forest/10 text-forest px-2.5 py-0.5 rounded-full font-bold uppercase">
                              {story.category || 'Lok Katha'}
                            </span>
                            <span className="text-xs text-muted">⏱ {story.duration}</span>
                            {isPlaying && (
                              <span className="text-xs bg-forest text-white font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 shadow-xs">
                                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                                {l('🔊 वाचन जारी है', '🔊 Playing Aloud')}
                              </span>
                            )}
                          </div>
                          <h3 className="font-serif font-bold text-lg sm:text-xl text-primary leading-tight">
                            {story.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
                            {story.summary}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Story text preview & Audio Waveform */}
                    <div className="p-4 sm:p-6 space-y-4">
                      {/* Active Waveform Visualizer */}
                      {isPlaying && (
                        <div className="flex items-center justify-between gap-3 p-3.5 bg-forest/10 border border-forest/20 rounded-2xl animate-fadeIn">
                          <div className="flex items-center gap-1.5">
                            <Volume2 className="w-4 h-4 text-forest animate-pulse" />
                            <span className="text-xs font-bold text-forest">
                              {l('आवाज़ तरंग (Audio Waveform)', 'Audio Waveform')}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 h-8 px-2">
                            {[10, 22, 32, 16, 28, 12, 24, 32, 18, 14, 30, 20, 26, 12, 22].map((h, i) => (
                              <span
                                key={i}
                                className="w-1 bg-forest rounded-full transition-all duration-300"
                                style={{
                                  height: `${h}px`,
                                  opacity: 0.6 + (i % 3) * 0.2,
                                  animation: `pulse 0.8s ease-in-out infinite ${(i % 4) * 0.15}s`
                                }}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-mono font-bold text-forest">
                            {story.duration}
                          </span>
                        </div>
                      )}

                      <details className="studio-note">
                        <summary>{l('कहानी पढ़ें','Read story')}</summary>
                        <p className="mt-3 font-serif text-lg leading-relaxed">{story.text}</p>
                      </details>

                      {/* Action buttons with 48px touch targets */}
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <button
                          onClick={() => handlePlayStoryAudio(story)}
                          className={`min-h-[48px] p-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            isPlaying
                              ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                              : 'btn-primary'
                          }`}
                        >
                          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Volume2 className="w-4 h-4" />}
                          <span>{isPlaying ? l('रोकें', 'Pause') : l('सुनें (Listen Aloud)', 'Listen Aloud')}</span>
                        </button>
                        <button
                          onClick={() => {
                            draftMessage(l('इस कहानी के बारे में बात करें','Let’s discuss this story')+' · '+story.title);
                          }}
                          className="btn-secondary min-h-[48px] p-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4 text-forest" />
                          <span>{l('इस पर बात करें', 'Discuss with Saathi')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Return Action */}
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => navigate(basePath)}
                className="touch-target inline-flex items-center gap-2 text-xs font-bold text-sage hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{l('← साथी मुख्य द्वार पर वापस जाएं', '← Back to Saathi Hub')}</span>
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            PAGE 4: MADAD (सहायता व सुकून / Dedicated Help Page)
            ════════════════════════════════════════════════════════ */}
        {activeTab === 'madad' && (
          <div className="space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-emergency" />
                  {l('सहायता व सुकून', 'Helpline & Support')}
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  {l('सहायता सेवा या वेबसाइट चुनें।', 'Choose a support service or visit its website.')}
                </p>
              </div>
              <button
                onClick={() => speakCue(l('सहायता सेवा चुनें।','Choose a support service.'), lang==='en'?'en-IN':'hi-IN')}
                className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-sage" /> <span>{l('सुनें', 'Listen')}</span>
              </button>
            </div>

            {/* SOS Helpline Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {[
                { icon: '🧠', number: '14416', name: 'Tele-MANAS', sub: 'मानसिक स्वास्थ्य परामर्श • Toll-Free • 24/7', speak: 'Tele MANAS helpline. Mann ki takleef ke liye call karein.' },
                { icon:'🌸', url:'https://www.vandrevalafoundation.com/', number:l('वेबसाइट खोलें','Open website'), name:'Vandrevala Foundation', sub:l('संपर्क विकल्प','Support options') },
                { icon: '👵', number: '14567', name: 'Elderline Helpline', sub: 'वरिष्ठ नागरिकों हेतु विशेष सहारा', speak: 'Buzurgon ke liye helpline. Akelepe ya mansik pareshani mein madad milegi.' },
              ].map((h) => (
                <a
                  key={h.number}
                  href={h.url || getEmergencyTelUri(h.number)}
                  className="clean-card p-4 sm:p-5 flex items-center gap-4 hover:border-emergency/40 transition-all cursor-pointer group"
                  rel="noreferrer"
                >
                  <div className="w-12 h-12 rounded-xl bg-emergency/10 text-emergency flex items-center justify-center text-2xl shrink-0 group-hover:scale-105 transition-transform">
                    {h.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-serif font-bold text-base text-primary leading-tight">{h.name}</p>
                    <p className="text-sm font-bold text-emergency mt-0.5">{h.number}</p>
                    <p className="text-xs text-muted mt-0.5 truncate">{h.sub}</p>
                  </div>
                  {h.url?<ArrowRight size={18}/>:<PhoneCall className="w-5 h-5 text-emergency shrink-0" />}
                </a>
              ))}
            </div>

            {/* Self-Care Reminder */}
            <div className="clean-card p-5 space-y-4">
              <h3 className="font-serif font-bold text-base text-primary flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sage" />
                {l('अपना ख्याल रखें • 5 सरल अभ्यास', 'Self-Care Rituals • 5 Simple Practices')}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { icon: '🌬️', label: 'गहरी सांस लें', sub: '5 बार नाक से धीमी सांस', action: 'Aankhein band karein. Naak se gehri saans len. Yahi 5 baar karein.' },
                  { icon: '🚶', label: 'थोड़ा टहलें', sub: '5 मिनट खुली हवा में घूमें', action: 'Ghar se bahar 5 minute ke liye chalein. Taza hawa mein aram milega.' },
                  { icon: '🍵', label: 'गुनगुनी चाय', sub: 'आराम से बैठ कर पिएं', action: 'Garm chai piyein aur sukoon se baithein. Yeh bhi ek upchar hai.' },
                  { icon: '🙏', label: 'प्रार्थना व ध्यान', sub: 'मन को शांत करें', action: 'Thodi der pooja mein baith kar mann shaant karein.' },
                  { icon: '💤', label: 'विश्राम करें', sub: 'आंखें बंद कर लेटें', action: 'Aankhein band karein. Sone ki koshish karein. Thaka hua mann zyada darta hai.' },
                  { icon: '🤝', label: 'साथी से कहें', sub: 'मन की कोई भी बात', action: 'Kisi apne ko bulayein ya call karein. Baat karna hi ilaj hai.' },
                ].map((tip) => (
                  <button
                    key={tip.label}
                    onClick={() => speakCue(tip.action, 'hi-IN')}
                    className="clean-card-interactive flex flex-col items-center gap-1.5 p-3.5 text-center cursor-pointer min-h-[96px]"
                  >
                    <span className="text-2xl">{tip.icon}</span>
                    <span className="text-xs font-bold text-primary">{tip.label}</span>
                    <span className="text-xs text-muted">{tip.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Saathi CTA */}
            <button
              onClick={() => navigate(`${basePath}/chat`)}
              className="btn-primary w-full min-h-[48px] flex items-center justify-center gap-3 p-4 rounded-2xl font-bold text-sm sm:text-base transition-all shadow-xs active:scale-95 cursor-pointer"
            >
              <MessageSquare className="w-5 h-5" />
              <span>{l('साथी से बात करें →', 'Speak to Saathi →')}</span>
            </button>

            {/* Bottom Return Action */}
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => navigate(basePath)}
                className="inline-flex items-center gap-2 text-xs font-bold text-gold-warm hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{l('← साथी मुख्य द्वार पर वापस जाएं', '← Back to Saathi Hub')}</span>
              </button>
            </div>
          </div>
        )}

        </div>
      </div>
    </div>
  );
}
