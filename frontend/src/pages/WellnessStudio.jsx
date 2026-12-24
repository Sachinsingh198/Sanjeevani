import {useJournal} from '../journey/JournalProvider'
import Retreat from '../sanctuary/Retreat';
import { useTheme } from '../context/ThemeContext';
import Liquid from '../components/visuals/Liquid';
import React, { useState, useEffect, useEffectEvent, useRef } from 'react';
import { useSearchParams, useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Sparkles, Wind, Activity, Music, Play, Pause, RotateCcw,
  Volume2, VolumeX, Camera, CameraOff, Flame, Trophy, Clock,
  CheckCircle2, AlertCircle, Heart, Leaf, Shield, Award,
  ChevronRight, RefreshCw, Eye, ArrowRight, Sun, Moon, Mountain,
  Droplet, Coffee, Compass, Check, Sliders, Bell, ArrowLeft
} from 'lucide-react';
import { YOGA_ASANAS } from '../lib/poseDetection';
import YogaCoach, { YogaFigure } from '../components/wellness/YogaCoach';
import '../components/studio.css';
import {
  playSingingBowl, playTempleBell, playMeditationChime, playWaterDrop, playHapticPulse,
  ambientSoundscape, speakCue, stopCue
} from '../lib/audioSynthesizer';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {
  getLocalDateKey,
  getTimeSlotInfo,
  loadDailyWellnessState,
  rolloverDailyState,
  syncDailyStateFromServer,
  recordDailyWellnessAction,
  WELLNESS_UPDATED_EVENT,
} from '../lib/dailyWellnessStore';
import MountainRidge from '../components/MountainRidge';
import { WellnessReminderStrip } from '../components/NotificationCenter';
import PageVoiceGuide from '../components/PageVoiceGuide';
import BackButton from '../components/BackButton';
import VideoGuidePlayer from '../components/VideoGuidePlayer';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import toast from 'react-hot-toast';

// ── PRANAYAMA PRESETS ────────────────────────────────────────────────────────
import { PRANAYAMA_PATTERNS, DOSHA_QUESTIONS, MARMA_POINTS, HIMALAYAN_HERBS, TEA_RECIPES, WELLNESS_JOURNEYS, WELLNESS_PILLARS } from '../components/wellness/wellnessData';

export default function WellnessStudio({ defaultTab = 'hub' }) {
  const { section } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { lang, l, isHindi, toEnglishDigits } = useLanguage();

  const basePath = '/mitra/wellness';

  // Support both /mitra/wellness/:section and query string ?tab=...
  const rawParam = section || searchParams.get('tab') || defaultTab || 'hub';
  const normalizedInitial = rawParam === 'dhyan' ? 'pranayama' : rawParam;
  
  const VALID_TABS = ['hub', 'flow', 'pranayama', 'dosha', 'marma', 'herbs', 'sound', 'yoga'];
  const activeTab = VALID_TABS.includes(normalizedInitial) ? normalizedInitial : 'hub';

  const handleNavigateToPillar = (pillarId) => {
    if (pillarId === 'hub') {
      navigate(basePath);
    } else {
      navigate(`${basePath}/${pillarId}`);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const handleTabChange = handleNavigateToPillar;

  // Instantly scroll to top whenever tab changes to prevent feeling trapped on same scroll offset
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  // Mobile Swipe Gesture Navigation
  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  const handleTouchStart = (e) => {
    if (activeTab==='yoga' || e.target.closest('input,select,button,video')) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;
    if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      const currentIndex = VALID_TABS.indexOf(activeTab);
      if (deltaX < 0 && currentIndex < VALID_TABS.length - 1) {
        handleNavigateToPillar(VALID_TABS[currentIndex + 1]);
        if (navigator.vibrate) navigator.vibrate(25);
      } else if (deltaX > 0 && currentIndex > 0) {
        handleNavigateToPillar(VALID_TABS[currentIndex - 1]);
        if (navigator.vibrate) navigator.vibrate(25);
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  // ── UNIFIED WELLNESS STATS & HYDRATION (REAL DAILY + DB PERSISTED) ──────────
  const { user } = useAuth();
  const userId = user?.id || null;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const [clockNow, setClockNow] = useState(() => new Date());
  const timeSlotInfo = getTimeSlotInfo(clockNow);

  const [wellnessStats, setWellnessStats] = useState(() => loadDailyWellnessState(userId));
  const wellnessStatsRef = useRef(wellnessStats);
  wellnessStatsRef.current = wellnessStats;

  useEffect(() => {
    let cancelled = false;
    setWellnessStats(loadDailyWellnessState(userId));
    if (userId) {
      syncDailyStateFromServer(userId).then((serverState) => {
        if (!cancelled && serverState) {
          setWellnessStats(serverState);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    const onExternalUpdate = (e) => {
      if (e?.detail && typeof e.detail === 'object') {
        setWellnessStats(rolloverDailyState(e.detail, getLocalDateKey()));
      } else {
        setWellnessStats(loadDailyWellnessState(userIdRef.current));
      }
    };
    window.addEventListener(WELLNESS_UPDATED_EVENT, onExternalUpdate);

    const clockTicker = setInterval(() => {
      const now = new Date();
      setClockNow(now);
      const todayKey = getLocalDateKey(now);
      if (wellnessStatsRef.current?.date && wellnessStatsRef.current.date !== todayKey) {
        const rolled = rolloverDailyState(wellnessStatsRef.current, todayKey);
        setWellnessStats(rolled);
        if (userIdRef.current) {
          syncDailyStateFromServer(userIdRef.current, now).then((synced) => {
            if (synced) setWellnessStats(synced);
          });
        }
      }
    }, 60000);

    return () => {
      window.removeEventListener(WELLNESS_UPDATED_EVENT, onExternalUpdate);
      clearInterval(clockTicker);
    };
  }, []);

  const recordWellnessAction = (actionPayload) => {
    recordDailyWellnessAction(userIdRef.current, actionPayload).then((nextState) => {
      if (nextState) setWellnessStats(nextState);
    });
  };

  const handleDrinkWater = (glassIndex) => {
    playWaterDrop();
    const current = wellnessStatsRef.current?.waterGlassesToday || 0;
    const nextCount = glassIndex < current ? glassIndex : Math.min(8, glassIndex + 1);
    recordWellnessAction({
      event_type: 'hydration',
      water_glasses: nextCount,
      log_event: nextCount > current,
      note: `${nextCount}/8 mountain water glasses`,
    });
    if (nextCount === 8) {
      toast.success('शानदार! आज का 2 लीटर हिमालयी जल लक्ष्य पूरा हुआ!', { icon: '💧' });
      playTempleBell(980, 3);
    } else {
      toast(`जल ग्रहण: ${nextCount}/8 गिलास`, { icon: '💧' });
    }
  };

  // ── AMBIENT SOUND ENGINE ───────────────────────────────────────────────────
  const [ambientTrack, setAmbientTrack] = useState('off');

  const toggleAmbientSound = (track) => {
    if (ambientTrack === track) {
      ambientSoundscape.stop();
      setAmbientTrack('off');
      toast('Soundscape paused', { icon: '🔇' });
    } else {
      ambientSoundscape.start(track);
      setAmbientTrack(track);
      const names = {
        river: 'Alaknanda River Stream',
        om: '136.1Hz Cosmic Om Drone',
        bowls: 'Tibetan Singing Bowls',
        bells: 'Pahadi Temple Bells',
        wind: 'Himalayan Pine Wind',
      };
      toast(`Playing ${names[track] || track}`, { icon: '🎶' });
    }
  };

  useEffect(() => {
    return () => {
      ambientSoundscape.stop();
    };
  }, []);

  // ── SACRED PRANAYAMA MANDALA ENGINE ────────────────────────────────────────
  const [selectedPranayama, setSelectedPranayama] = useState(PRANAYAMA_PATTERNS[0]);
  const [isBreathingActive, setIsBreathingActive] = useState(false);
  const [breathPhase, setBreathPhase] = useState('idle'); // 'inhale' | 'hold-in' | 'exhale' | 'hold-out'
  const [phaseSecondsLeft, setPhaseSecondsLeft] = useState(0);
  const { reducedMotion, saveData } = useTheme();
  const still = reducedMotion || saveData;
  const [chimes, setChimes] = useState(true);
  const [breathCyclesDone, setBreathCyclesDone] = useState(0);
  const mandala = useRef(null);
  const clock = useRef({ index: 0, elapsed: 0, cycles: 0 });


  const [voiceGuideEnabled, setVoiceGuideEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_meditation_voice_guide');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const voiceGuideRef = useRef(voiceGuideEnabled);
  voiceGuideRef.current = voiceGuideEnabled;

  const currentLang = lang || 'hi';
  const langRef = useRef(currentLang);
  langRef.current = currentLang;

  const triggerPhaseHaptic = (phase) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        if (phase === 'inhale') {
          navigator.vibrate([40, 30, 40]);
        } else if (phase === 'hold-in') {
          navigator.vibrate(30);
        } else if (phase === 'exhale') {
          navigator.vibrate(60);
        } else {
          navigator.vibrate([20, 20]);
        }
      }
    } catch {}
    if (chimes) playHapticPulse();
  };

  const toggleVoiceGuide = () => {
    const next = !voiceGuideEnabled;
    setVoiceGuideEnabled(next);
    try {
      localStorage.setItem('sanjeevani_meditation_voice_guide', JSON.stringify(next));
    } catch {}
    if (next) speakCue(l('बोलकर निर्देश चालू', 'Voice guidance enabled'), lang === 'en' ? 'en-IN' : 'hi-IN');
    else stopCue();
  };

  const announceBreathPhase = (phase, lang) => {
    if (!voiceGuideRef.current) return;
    const isEn = lang === 'en';
    let text = '';
    if (phase === 'inhale') {
      text = isEn ? 'Breathe in' : 'सांस अंदर लें';
    } else if (phase === 'hold-in') {
      text = isEn ? 'Hold' : 'सांस रोकें';
    } else if (phase === 'exhale') {
      text = isEn ? 'Breathe out' : 'सांस बाहर छोड़ें';
    } else if (phase === 'hold-out') {
      text = isEn ? 'Relax' : 'विश्राम करें';
    }
    if (text) {
      speakCue(text, isEn ? 'en-IN' : 'hi-IN');
    }
  };

  const resetBreath = () => {
    setIsBreathingActive(false);
    stopCue();
    setBreathCyclesDone(0);
    setBreathPhase('idle');
    setPhaseSecondsLeft(0);
    clock.current = { index: 0, elapsed: 0, cycles: 0 };
    mandala.current?.style.removeProperty('--breath-size');
    mandala.current?.style.removeProperty('--breath-offset');
  };

  const beginPhase = useEffectEvent((phase, completed) => {
    setBreathPhase(phase);
    triggerPhaseHaptic(phase);
    if (chimes) playMeditationChime(phase);
    if (voiceGuideEnabled) announceBreathPhase(phase, lang);
    if (!completed) return;
    const cycles = ++clock.current.cycles;
    setBreathCyclesDone(cycles);
    if (cycles % 5 === 0) {
      if (chimes) playTempleBell(852, 4);
      toast.success(l(`${cycles} चक्र पूरे हुए`, `${cycles} cycles completed`));
    }
    const nextBreaths = (wellnessStatsRef.current?.breathCyclesToday || 0) + 1;
    recordWellnessAction({
      event_type: 'pranayama', delta_breaths: 1,
      delta_minutes: nextBreaths % 4 === 0 ? 1 : 0,
      delta_sessions: nextBreaths % 5 === 1 ? 1 : 0,
      log_event: nextBreaths % 5 === 1,
      note: 'Pranayama breathing round',
    });
  });

  // One monotonic clock drives the ring, spoken cues and completed rounds.
  useEffect(() => {
    if (!isBreathingActive || activeTab !== 'pranayama') return;
    const p = selectedPranayama;
    const steps = [
      ['inhale', p.inhaleSec], ['hold-in', p.holdInSec],
      ['exhale', p.exhaleSec], ['hold-out', p.holdOutSec],
    ].filter(([, seconds]) => seconds > 0);
    const state = clock.current;
    let last = performance.now();
    let frame, timer, previousSecond;
    const pause = () => {
      if (document.hidden) setIsBreathingActive(false);
    };
    const tick = () => {
      if (document.hidden) return pause();
      const now = performance.now();
      state.elapsed += now - last;
      last = now;
      let [phase, seconds] = steps[state.index];
      if (state.elapsed >= seconds * 1000) {
        // Don't count phantom rounds after a stalled browser.
        state.elapsed = Math.min(100, state.elapsed - seconds * 1000);
        state.index = (state.index + 1) % steps.length;
        [phase, seconds] = steps[state.index];
        beginPhase(phase, state.index === 0);
      }
      const remaining = Math.ceil(seconds - state.elapsed / 1000);
      if (remaining !== previousSecond) setPhaseSecondsLeft(remaining);
      previousSecond = remaining;
      const progress = still ? 1 - remaining / seconds : state.elapsed / (seconds * 1000);
      const fullness = phase === 'inhale' ? progress : phase === 'exhale' ? 1 - progress : phase === 'hold-in' ? 1 : 0;
      mandala.current?.style.setProperty('--breath-size', still ? '1' : String(.92 + .22 * fullness));
      mandala.current?.style.setProperty('--breath-offset', String(440 * progress));
      if (still) timer = setTimeout(tick, 150);
      else frame = requestAnimationFrame(tick);
    };
    if (!state.elapsed) beginPhase(steps[state.index][0], false);
    document.addEventListener('visibilitychange', pause);
    tick();
    return () => {
      document.removeEventListener('visibilitychange', pause);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      stopCue();
    };
  }, [isBreathingActive, selectedPranayama, still, activeTab]);

  useEffect(() => {
    if (activeTab !== 'pranayama') setIsBreathingActive(false);
  }, [activeTab]);

  // Compute mandala scale & aura based on breath phase
  const getMandalaVisuals = () => {
    switch (breathPhase) {
      case 'inhale':
        return {
          scale: 'scale-115 sm:scale-120',
          glow: 'from-emerald-400/40 via-teal-300/30 to-sage/50',
          borderColor: 'border-emerald-400',
          label: l('श्वास अंदर लें', 'Inhale Deeply'),
          sub: l('धीमी और गहरी सांस अंदर भरें', 'Fill your lungs with pure prana'),
        };
      case 'hold-in':
        return {
          scale: 'scale-115 sm:scale-120',
          glow: 'from-amber-400/40 via-gold-warm/40 to-amber-500/50',
          borderColor: 'border-gold-warm',
          label: l('सांस रोकें', 'Hold Still'),
          sub: l('श्वास भीतर रोककर शांत रहें', 'Retain the sacred stillness inside'),
        };
      case 'exhale':
        return {
          scale: 'scale-90 sm:scale-95',
          glow: 'from-indigo-400/30 via-slate-400/20 to-sky-500/40',
          borderColor: 'border-indigo-400',
          label: l('धीरे-धीरे सांस छोड़ें', 'Exhale Calmly'),
          sub: l('तनाव और चिंता को बाहर छोड़ें', 'Release all tension down to the earth'),
        };
      case 'hold-out':
        return {
          scale: 'scale-90',
          glow: 'from-purple-400/20 via-pink-400/20 to-indigo-500/30',
          borderColor: 'border-purple-400',
          label: l('विश्राम करें', 'Rest & Hold'),
          sub: l('श्वास बाहर रोककर पूर्ण शांति महसूस करें', 'Rest in pure awareness'),
        };
      default:
        return {
          scale: 'scale-100',
          glow: 'from-sage/20 via-gold-warm/15 to-sage/30',
          borderColor: 'border-[#5b8257]',
          label: l('तैयार रहें', 'Ready to Begin'),
          sub: l('प्रारंभ करें बटन दबाकर श्वास साधना शुरू करें', 'Press Start to begin guided sacred breathing'),
        };
    }
  };

  const mandalaVisuals = getMandalaVisuals();

  // ── TRI-DOSHA BALANCE SCANNER STATE ────────────────────────────────────────
  const [doshaAnswers, setDoshaAnswers] = useState({});
  const [doshaResult, setDoshaResult] = useState(null);

  const handleSelectDoshaOption = (questionId, doshaType) => {
    playHapticPulse();
    const nextAnswers = { ...doshaAnswers, [questionId]: doshaType };
    setDoshaAnswers(nextAnswers);

    const totalAns = Object.keys(nextAnswers).length;
    let counts = { vata: 0, pitta: 0, kapha: 0 };
    Object.values(nextAnswers).forEach((d) => counts[d]++);

    const vataPct = Math.round((counts.vata / Math.max(1, totalAns)) * 100);
    const pittaPct = Math.round((counts.pitta / Math.max(1, totalAns)) * 100);
    const kaphaPct = 100 - vataPct - pittaPct;

    let dominant = 'vata';
    if (counts.pitta > counts.vata && counts.pitta >= counts.kapha) dominant = 'pitta';
    else if (counts.kapha > counts.vata && counts.kapha > counts.pitta) dominant = 'kapha';

    setDoshaResult({
      vataPct,
      pittaPct,
      kaphaPct,
      dominant,
      isComplete: totalAns === DOSHA_QUESTIONS.length,
    });

    if (totalAns === DOSHA_QUESTIONS.length) {
      playTempleBell(852, 3);
      toast.success('दोष परीक्षण पूर्ण हुआ! नीचे अपनी व्यक्तिगत औषधि देखें।', { icon: '🌿' });
    }
  };

  const resetDosha = () => {
    setDoshaAnswers({});
    setDoshaResult(null);
  };

  // ── MARMA ACUPRESSURE STATE ────────────────────────────────────────────────
  const [selectedMarma, setSelectedMarma] = useState(MARMA_POINTS[0]);
  const [marmaPressing, setMarmaPressing] = useState(false);
  const [marmaTimeLeft, setMarmaTimeLeft] = useState(selectedMarma.idealHoldSec);

  useEffect(() => {
    setMarmaTimeLeft(selectedMarma.idealHoldSec);
    setMarmaPressing(false);
  }, [selectedMarma]);

  useEffect(() => {
    let timer = null;
    if (marmaPressing) {
      playHapticPulse();
      timer = setInterval(() => {
        setMarmaTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setMarmaPressing(false);
            playTempleBell(852, 4);
            toast.success(`${selectedMarma.name} मर्म उद्दीपन सफल रहा!`, { icon: '✨' });
            recordWellnessAction({
              event_type: 'marma',
              delta_minutes: 1,
              delta_sessions: 1,
              log_event: true,
              note: 'Marma acupressure hold',
            });
            return selectedMarma.idealHoldSec;
          }
          if (prev % 5 === 0) playHapticPulse();
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [marmaPressing, selectedMarma]);

  // ── ALPINE TEA BREW KETTLE TIMER STATE ─────────────────────────────────────
  const [selectedTea, setSelectedTea] = useState(TEA_RECIPES[0]);
  const [teaBrewing, setTeaBrewing] = useState(false);
  const [teaSecondsLeft, setTeaSecondsLeft] = useState(selectedTea.steepSeconds);

  useEffect(() => {
    setTeaSecondsLeft(selectedTea.steepSeconds);
    setTeaBrewing(false);
  }, [selectedTea]);

  useEffect(() => {
    let teaTimer = null;
    if (teaBrewing) {
      playWaterDrop();
      teaTimer = setInterval(() => {
        setTeaSecondsLeft((prev) => {
          if (prev <= 1) {
            clearInterval(teaTimer);
            setTeaBrewing(false);
            playTempleBell(740, 4);
            recordWellnessAction({
              event_type: 'tea',
              delta_sessions: 1,
              log_event: true,
              note: `${selectedTea.title} herbal decoction brewed`,
            });
            toast.success(`आपकी ${selectedTea.title} पककर तैयार है! आनंद लें।`, { icon: '☕' });
            return selectedTea.steepSeconds;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (teaTimer) clearInterval(teaTimer);
    };
  }, [teaBrewing, selectedTea]);

  // ── YOGASHALA AI STATE ─────────────────────────────────────────────────────
  const [selectedAsana, setSelectedAsana] = useState(YOGA_ASANAS[0]);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const {data:practiceJournal,add:logPractice}=useJournal()
  const completePose = () => {
    logPractice({kind:'practice',poseId:selectedAsana.id,title:selectedAsana.name,detail:selectedAsana.targetHoldsSec+' s'})
    setShowCompletionModal(true);
    playMeditationChime('start');
    recordWellnessAction({event_type:'yoga',delta_asanas:1,delta_sessions:1,
      log_event:true,note:selectedAsana.name+' tracked hold · '+selectedAsana.targetHoldsSec+'s'});
  };
  const practice = {
    yoga:[l('योग सीखें','Yoga coach'),l('पाँच आसन, चित्र और कैमरा मार्गदर्शन','Five illustrated poses with optional camera feedback')],
    pranayama:[l('प्राणायाम','Guided breathing'),l('अपनी गति और शांत दृश्य चुनें','Choose a rhythm and a calming landscape')],
    flow:[l('दैनिक अभ्यास','Daily routines'),l('चरण दर चरण अभ्यास','Follow a sequence of practices')],
    sound:[l('प्रकृति की ध्वनियाँ','Soundscapes'),l('नदी, घंटियाँ और जंगल','River, bells and forest sounds')],
    marma:[l('मर्म बिंदु','Marma points'),l('शरीर का पारंपरिक मानचित्र','Explore the traditional body map')],
    herbs:[l('हर्बल चाय','Herbal teas'),l('सामग्री और टाइमर','Ingredients and brewing timer')],
    dosha:[l('दोष प्रश्नावली','Dosha questionnaire'),l('परंपरागत आत्मचिंतन','Traditional self-reflection exercise')],
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="min-h-screen bg-mist text-primary transition-colors duration-300 relative pb-24 safe-bottom-nav select-text"
    >
      {/* Background Mountain Contours */}
      <div className="absolute top-0 left-0 right-0 pointer-events-none opacity-20 dark:opacity-10 z-0">
        <MountainRidge tone="pine" className="w-full h-44 object-cover" />
      </div>

      <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 relative z-10 space-y-5">
        {activeTab === 'hub' && (<div className="studio-stack wellness-home">
          <div className="studio-row">
            <div className="studio-inline"><BackButton fallback="/mitra"/><h1>{l('आरोग्यशाला','Wellness studio')}</h1></div>
            <button className="studio-btn" onClick={()=>handleTabChange('flow')}>{l('दैनिक अभ्यास','Daily routines')} <ArrowRight size={16}/></button>
          </div>
          <div className="practice-pair">
            {['yoga','pranayama'].map(id=><button className={'practice-feature '+id} key={id} onClick={()=>handleTabChange(id)}>
              <span><strong>{practice[id][0]}</strong>{practice[id][1]}<b>{l('शुरू करें','Get started')} <ArrowRight size={16}/></b></span>
              {id==='yoga'?<YogaFigure/>:<img alt="" src="/assets/wellness/pranayama_hero.jpg"/>}
            </button>)}
          </div>
          <h2>{l('अन्य अभ्यास','More practices')}</h2>
          <div className="practice-options">
            {['sound','herbs','marma','dosha'].map(id=>{
              const pillar=WELLNESS_PILLARS.find(p=>p.id===id);
              const Icon=pillar.icon;
              return <button key={id} className="studio-card" onClick={()=>handleTabChange(id)}>
                <span className={'practice-icon '+id}><Icon size={24}/></span>
                <span><strong>{practice[id][0]}</strong>{practice[id][1]}</span>
                <ChevronRight size={18}/>
              </button>;
            })}
          </div>
          <div className="studio-card studio-stack">
            <div className="studio-row">
              <h2>{l('आज की गतिविधि','Today’s activity')}</h2>
                {/* Mindful Minutes, Cycles & Daily Streak Progress Rings */}
                <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                  {/* Mindful Minutes Ring */}
                  <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
                    <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                        <circle
                          cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                          strokeDasharray={88}
                          strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.mindfulMinutesToday / 15))}
                          strokeLinecap="round"
                          className="text-forest transition-all duration-700"
                        />
                      </svg>
                      <Clock className="w-3.5 h-3.5 text-forest absolute" />
                    </div>
                    <div>
                      <span className="text-[11px] text-muted uppercase font-bold block leading-none">{l('सजग समय', 'Mindful')}</span>
                      <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                        {wellnessStats.mindfulMinutesToday}/15 {l('मि', 'm')}
                      </span>
                    </div>
                  </div>

                  {/* Breath Cycles Ring */}
                  <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
                    <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                        <circle
                          cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                          strokeDasharray={88}
                          strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.breathCyclesToday / 30))}
                          strokeLinecap="round"
                          className="text-warning transition-all duration-700"
                        />
                      </svg>
                      <Activity className="w-3.5 h-3.5 text-warning absolute" />
                    </div>
                    <div>
                      <span className="text-[11px] text-muted uppercase font-bold block leading-none">{l('श्वास चक्र', 'Breaths')}</span>
                      <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                        {wellnessStats.breathCyclesToday}/30
                      </span>
                    </div>
                  </div>

                  {/* Daily Streak Ring */}
                  <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
                    <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                        <circle
                          cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                          strokeDasharray={88}
                          strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.streakDays / 7))}
                          strokeLinecap="round"
                          className="text-orange-500 transition-all duration-700"
                        />
                      </svg>
                      <Flame className="w-3.5 h-3.5 text-orange-500 absolute" />
                    </div>
                    <div>
                      <span className="text-[11px] text-muted uppercase font-bold block leading-none">{l('साधना क्रम', 'Streak')}</span>
                      <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                        {wellnessStats.streakDays} {l('दिन', wellnessStats.streakDays === 1 ? 'Day' : 'Days')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Interactive Himalayan Spring Water Tracker */}
              <div className="hydration flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <Liquid level={wellnessStats.waterGlassesToday / 8} />
                <div className="flex items-center gap-2">
                  <Droplet className="w-4 h-4 text-sky-500 animate-bounce" />
                  <span className="text-xs font-bold text-primary">
                    {l('दैनिक जल साधना:', 'Water today')}
                  </span>
                  <span className="text-xs font-semibold text-muted">
                    {wellnessStats.waterGlassesToday}/8 {l('गिलास', 'Glasses')} ({wellnessStats.waterGlassesToday * 250}ml)
                  </span>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
                    const filled = idx < wellnessStats.waterGlassesToday;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleDrinkWater(idx)}
                        title={`Glass ${idx + 1}`}
                        className={`w-7 h-8 sm:w-8 sm:h-9 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer ${
                          filled
                            ? 'bg-[#0369A1] text-white border-[#075985] shadow-xs scale-105'
                            : 'bg-surface-secondary border-border-strong text-secondary hover:border-info'
                        }`}
                      >
                        <Droplet className={`w-3.5 h-3.5 ${filled ? 'fill-current' : ''}`} />
                        <span className="text-xs font-bold mt-0.5">{idx + 1}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      recordWellnessAction({
                        event_type: 'hydration',
                        water_glasses: 0,
                        log_event: false,
                      });
                      toast(l('जल गणना रीसेट की गई', 'Hydration reset for today'), { icon: '💧' });
                    }}
                    className="text-xs text-muted hover:text-primary px-1 py-1 rounded-md cursor-pointer"
                    aria-label={l('जल ट्रैकर रीसेट करें', 'Reset water log')}
                    title={l('जल ट्रैकर रीसेट करें', 'Reset water log')}
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Real 7-Day Consistency & Active Time Slot Strip */}
              <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sage/15 text-sage dark:text-booti-glow">
                    {isHindi ? timeSlotInfo.badgeHi : timeSlotInfo.badgeEn}
                  </span>
                  <span className="text-xs text-muted">
                    {l('पिछले 7 दिनों की निरंतरता', '7-Day Practice Log')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {(wellnessStats.last7Days || []).map((dayItem) => (
                    <div
                      key={dayItem.date}
                      title={`${dayItem.date}: ${dayItem.minutes}m • ${dayItem.breathCycles} breaths • ${dayItem.waterGlasses} glasses`}
                      className={`px-2 py-1 rounded-lg border text-center min-w-[36px] transition-all ${
                        dayItem.isToday
                          ? 'border-sage bg-sage/12 text-primary font-bold'
                          : dayItem.active
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-border-subtle bg-surface-secondary/70 text-muted'
                      }`}
                    >
                      <span className="block text-[10px] leading-tight">
                        {isHindi ? dayItem.dayShortHi : dayItem.dayShortEn}
                      </span>
                      <span
                        className={`mt-1 mx-auto block w-2 h-2 rounded-full ${
                          dayItem.active ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700'
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Page Voice Guide Banner */}
            <PageVoiceGuide pageKey="wellness" />

            <details className="studio-card">
              <summary>{l('साँस का वीडियो देखें','Watch the breathing guide')}</summary>
              <VideoGuidePlayer src="/videos/wellness-pranayama-guide.mp4" poster="/videos/wellness-pranayama-guide-poster.jpg" title={practice.pranayama[0]} showControlsBar/>
            </details>
            {/* Persistent Soundtrack Bar */}
            <div className="bg-gradient-to-r from-sage/10 via-[#D4A359]/10 to-sage/10 dark:from-sage/20 dark:via-card dark:to-sage/20 border border-sage/30 rounded-2xl p-2.5 sm:p-3 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-2 shrink-0">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${ambientTrack !== 'off' ? 'bg-sage text-white animate-pulse' : 'bg-gray-200 dark:bg-gray-800 text-gray-500'}`}>
                  <Music className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs uppercase font-bold tracking-wider text-sage dark:text-booti-glow block leading-none">
                    {l('हिमालयी नाद संगीत', 'Himalayan Soundscape')}
                  </span>
                  <span className="text-xs font-bold text-primary">
                    {ambientTrack === 'river' ? l('अलकनंदा धारा (शांत नाद)', 'Alaknanda Stream (Pink Noise)') : ambientTrack === 'om' ? l('136.1Hz ब्रह्मांडीय ॐ', '136.1Hz Cosmic Om') : ambientTrack === 'bowls' ? l('तिब्बती गायन पात्र', 'Tibetan Bowls') : ambientTrack === 'bells' ? l('मंदिर घंटियां', 'Temple Bells') : ambientTrack === 'wind' ? l('चीड़ वन वायु', 'Pine Wind') : l('ध्वनि बंद', 'Acoustics Off')}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => toggleAmbientSound('river')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${ambientTrack === 'river' ? 'bg-forest text-white shadow-xs' : 'bg-surface text-secondary border border-border-subtle hover:bg-forest-subtle'}`}
                >
                  🌊 {l('अलकनंदा', 'Stream')}
                </button>
                <button
                  onClick={() => toggleAmbientSound('om')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${ambientTrack === 'om' ? 'bg-[#9A3F1A] text-white shadow-xs' : 'bg-surface text-secondary border border-border-subtle hover:bg-tier-yellow-bg'}`}
                >
                  🕉️ 136Hz ॐ
                </button>
                <button
                  onClick={() => toggleAmbientSound('bowls')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${ambientTrack === 'bowls' ? 'bg-forest text-white shadow-xs' : 'bg-surface text-secondary border border-border-subtle hover:bg-forest-subtle'}`}
                >
                  🥣 {l('कांस्य पात्र', 'Bowls')}
                </button>
                {ambientTrack !== 'off' && (
                  <button
                    onClick={() => toggleAmbientSound(ambientTrack)}
                    className="p-1.5 text-tier-red-text hover:bg-tier-red-bg rounded-xl cursor-pointer"
                    aria-label={l('ध्वनि बंद करें', 'Mute Soundscape')}
                    title={l('ध्वनि बंद करें', 'Mute Soundscape')}
                  >
                    <VolumeX className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>


          </div>
        )}

        {activeTab !== 'hub' && activeTab !== 'pranayama' && <div className="studio-row">
          <button className="studio-text" onClick={()=>handleTabChange('hub')}><ArrowLeft size={17}/>{l('आरोग्यशाला','Wellness studio')}</button>
          <select className="studio-select" aria-label={l('अभ्यास बदलें','Switch practice')} value={activeTab} onChange={e=>handleTabChange(e.target.value)}>
            {Object.entries(practice).map(([id,[title]])=><option value={id} key={id}>{title}</option>)}
          </select>
        </div>}

        {activeTab === 'pranayama' && (
          <div className="animate-fadeIn max-w-xl mx-auto space-y-2">
            
            {/* Minimal Distraction-Free Header Bar */}
            <div className="flex items-center justify-between gap-2 bg-[#111A24] border border-[#1E2E40] px-3.5 py-2 rounded-2xl shadow-md">
              <button
                type="button"
                onClick={() => handleTabChange('hub')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-300 hover:text-white transition-colors cursor-pointer group shrink-0"
                title="आरोग्यशाला हब पर वापस जाएं"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-400 group-hover:-translate-x-1 transition-transform" />
                <span>{l('आरोग्यशाला हब', 'Wellness Hub')}</span>
              </button>

              {/* Minimal Rhythm Switcher (Right) */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {PRANAYAMA_PATTERNS.map((p) => {
                  const isSel = selectedPranayama.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPranayama(p);
                        resetBreath();
                      }}
                      className={`px-2 py-1 rounded-lg text-xs sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        isSel
                          ? 'bg-[#5b8257] text-white shadow-xs'
                          : 'bg-[#182332] text-gray-400 hover:text-gray-200 border border-[#26374a]'
                      }`}
                      title={p.benefits}
                    >
                      {isHindi ? p.hindiName.split(' ')[0] : p.name.split(' ')[0]} ({p.inhaleSec}-{p.holdInSec}-{p.exhaleSec})
                    </button>
                  );
                })}
              </div>
            </div>

            <WellnessReminderStrip
              category="meditation"
              defaultTime="20:30"
              defaultTitle={l('दैनिक ध्यान व प्राणायाम सत्र', 'Daily Meditation & Pranayama')}
              defaultBody={l('अनुलोम-विलोम व श्वास ध्यान का समय हो गया है।', 'Time for peaceful breathing and meditation.')}
              dark={true}
            />

            {/* DEDICATED IMMERSIVE SACRED BREATHING MANDALA CARD (MATCHING USER'S IMAGE) */}
            <div className="sj-breathe bg-[#111A24] border border-[#1E2E40] rounded-3xl p-4 sm:p-6 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden">
              <Retreat phase={breathPhase} active={isBreathingActive} cycles={breathCyclesDone}/>
              
              {/* Subtle dynamic background aura */}
              <div className={`absolute w-64 h-64 sm:w-80 sm:h-80 rounded-full bg-gradient-to-tr ${mandalaVisuals.glow} blur-3xl opacity-35 transition-all duration-1000 pointer-events-none`} />

              {/* Top Controls: Spoken Voice Guide Toggle Pill */}
              <div className="relative z-10 mb-2 flex flex-wrap items-center justify-center gap-2">
                <button type="button" aria-pressed={chimes} onClick={() => setChimes(on => !on)}
                  className="min-h-11 rounded-full border border-white/30 px-3 text-xs text-white">
                  {chimes ? l('घंटी चालू', 'Chimes on') : l('घंटी बंद', 'Chimes off')}
                </button>
                <button aria-pressed={voiceGuideEnabled}
                  type="button"
                  onClick={toggleVoiceGuide}
                  className={`min-h-11 px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    voiceGuideEnabled
                      ? 'bg-[#5b8257]/25 border-[#5b8257]/50 text-emerald-300 hover:bg-[#5b8257]/35'
                      : 'bg-gray-800/80 border-gray-700 text-gray-400 hover:text-gray-200'
                  }`}
                  title={l('आँखें बंद होने पर बोलकर निर्देश सुनने के लिए टॉगल करें', 'Toggle spoken voice instructions for closed eyes practice')}
                >
                  <Volume2 className={`w-3.5 h-3.5 ${voiceGuideEnabled ? 'text-emerald-400 animate-pulse' : 'text-gray-500'}`} />
                  <span>
                    {voiceGuideEnabled ? l('बोलकर निर्देश चालू', 'Voice on') : l('बोलकर निर्देश बंद', 'Voice off')}
                  </span>
                </button>
              </div>

              <div ref={mandala} className="relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center my-2 sm:my-3">
                <svg aria-hidden="true" viewBox="0 0 200 200" className="absolute inset-0 w-full h-full"
                  style={{ transform: 'scale(var(--breath-size, 1))' }}>
                  {Array.from({length: 12}, (_, i) => (
                    <ellipse key={i} transform={`rotate(${i * 30} 100 100)`} cx="100" cy="67" rx="32" ry="62"
                      fill="#99eddd" fillOpacity=".05" stroke={i % 2 ? '#f4d790' : '#9de6da'} strokeOpacity=".6" />
                  ))}
                </svg>

                {/* Dark circular border ring enclosing inner disc */}
                <div className="absolute w-40 h-40 sm:w-46 sm:h-46 rounded-full border-[6px] border-[#182635] shadow-2xl pointer-events-none" />

                {/* Circular Stroke Progress Countdown Ring */}
                <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
                  <circle
                    cx="50%"
                    cy="50%"
                    r="70"
                    fill="none"
                    stroke="#182635"
                    strokeWidth="4"
                  />
                  {breathPhase !== 'idle' && (
                    <circle
                      cx="50%"
                      cy="50%"
                      r="70"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeDasharray={440}
                      strokeDashoffset="var(--breath-offset, 0)"
                      strokeLinecap="round"
                      className={`transition-none ${
                        breathPhase === 'inhale'
                          ? 'text-emerald-400'
                          : breathPhase === 'hold-in'
                          ? 'text-amber-400'
                          : breathPhase === 'exhale'
                          ? 'text-sky-400'
                          : 'text-indigo-400'
                      }`}
                    />
                  )}
                </svg>

                <div style={{transform:'scale(var(--breath-size, 1))'}}
                  className="w-28 h-28 sm:w-30 sm:h-30 rounded-full shadow-2xl flex flex-col items-center justify-center z-10 bg-[#215b52] border border-[#94cdb6] text-white"
                >
                  <span className="text-xs sm:text-xs font-bold uppercase tracking-wider text-white/90">
                    {breathPhase === 'inhale'
                      ? l('श्वास लें', 'Inhale')
                      : breathPhase === 'hold-in'
                      ? l('रोकें', 'Hold')
                      : breathPhase === 'exhale'
                      ? l('श्वास छोड़ें', 'Exhale')
                      : breathPhase === 'hold-out'
                      ? l('विश्राम', 'Rest')
                      : l('आरंभ', 'Begin')}
                  </span>

                  <span className="text-3xl sm:text-4xl font-serif font-extrabold my-0.5 leading-none text-white drop-shadow-sm select-none">
                    ॐ
                  </span>

                  <span className="text-xs sm:text-xs font-semibold text-white/90">
                    {isBreathingActive ? `${phaseSecondsLeft}s • ${l('चक्र', 'Cycle')}: ${breathCyclesDone}` : `${l('चक्र', 'Cycle')}: ${breathCyclesDone}`}
                  </span>
                </div>
              </div>

              {/* Subtitle & Phase Cue */}
              <h3 className="text-base sm:text-lg font-serif font-bold text-white mb-0.5">
                <span role="status">{isBreathingActive ? mandalaVisuals.label : breathPhase === 'idle' ? l('तैयार रहें', 'Ready') : l('रुका हुआ', 'Paused')}</span>
                {breathPhase !== 'idle' && <span className="tabular-nums"> · {phaseSecondsLeft}s</span>}
              </h3>
              <p className="text-xs text-gray-300 dark:text-gray-400 max-w-sm mb-4 leading-normal">
                {isBreathingActive
                  ? (voiceGuideEnabled
                      ? l('अपनी आँखें बंद रखें • बोलकर निर्देश दिए जा रहे हैं', 'Keep eyes closed • Spoken guidance active')
                      : mandalaVisuals.sub)
                  : breathPhase === 'idle' ? l('शुरू करने के लिए बटन दबाएं', 'Press Start to begin guided breathing')
                  : l('तैयार होने पर जारी रखें', 'Resume when you feel ready')}
              </p>

              {/* Bottom Action Controls: Big Green Button + Reset Button (MATCHING USER'S IMAGE) */}
              <div className="flex items-center justify-center gap-3 w-full max-w-sm mb-2">
                {!isBreathingActive ? (
                  <button
                    type="button"
                    onClick={() => setIsBreathingActive(true)}
                    className="flex-1 bg-[#5b8257] hover:bg-[#4d7049] text-white py-3 px-5 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                    <span>{breathPhase === 'idle' ? l('प्राणायाम शुरू करें', 'Start Breathwork') : l('जारी रखें', 'Resume')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsBreathingActive(false)}
                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white py-3 px-5 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                    <span>{l('विश्राम दें', 'Pause')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    resetBreath();
                  }}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#182332] hover:bg-[#203044] border border-[#26374a] text-gray-300 hover:text-white flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
                  aria-label={l('रोकें और रीसेट करें', 'Stop and reset')} title={l('रोकें और रीसेट करें', 'Stop and reset')}
                >
                  <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>

              {/* Compact Ambient Acoustic Soundscapes */}
              <div className="pt-2.5 mt-2 border-t border-[#1E2E40] w-full flex items-center justify-center gap-2 flex-wrap text-xs">
                <span className="text-xs sm:text-xs text-gray-400 font-semibold flex items-center gap-1">
                  <Music className="w-3 h-3 text-sage" /> {l('नाद तरंग:', 'Soundscapes:')}
                </span>
                <button
                  type="button"
                  onClick={() => toggleAmbientSound('river')}
                  className={`px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold transition-all cursor-pointer ${
                    ambientTrack === 'river'
                      ? 'bg-sage text-white'
                      : 'bg-[#182332] text-gray-300 hover:bg-[#223247] border border-[#26374a]'
                  }`}
                >
                  🌊 {l('अलकनंदा', 'Alaknanda')}
                </button>
                <button
                  type="button"
                  onClick={() => toggleAmbientSound('om')}
                  className={`px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold transition-all cursor-pointer ${
                    ambientTrack === 'om'
                      ? 'bg-[#9A3F1A] text-white'
                      : 'bg-[#182332] text-gray-300 hover:bg-[#223247] border border-[#26374a]'
                  }`}
                >
                  🕉️ 136Hz {l('ॐ', 'Om')}
                </button>
                <button
                  type="button"
                  onClick={() => playSingingBowl(216, 4)}
                  className="px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold bg-[#182332] text-gray-300 hover:bg-[#223247] border border-[#26374a] transition-all cursor-pointer"
                >
                  🥣 {l('कांस्य कटोरा', 'Singing Bowl')}
                </button>
                {ambientTrack !== 'off' && (
                  <button
                    type="button"
                    onClick={() => toggleAmbientSound(ambientTrack)}
                    className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                    title={l('ध्वनि बंद करें', 'Mute audio')}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 2: TRI-DOSHA BALANCE SCANNER (INTERACTIVE DIAL)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'dosha' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-surface border border-gray-200 dark:border-gray-800 rounded-3xl p-5 sm:p-8 shadow-xs">
              <div className="max-w-xl mx-auto text-center space-y-2 mb-6">
                <div className="w-12 h-12 rounded-2xl bg-gold-warm/20 text-gold-warm mx-auto flex items-center justify-center">
                  <Compass className="w-6 h-6" />
                </div>
                <h3 className="font-serif font-bold text-xl text-primary">
                  {l('त्रि-दोष संतुलन परीक्षण', 'Tri-Dosha Balance Scanner')}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300">
                  {l('प्रत्येक लक्षण के लिए विकल्प चुनें और अपने वात-पित्त-कफ संतुलन को जानें।', 'Touch the dial for each symptom to discover your current Vata-Pitta-Kapha bio-energy balance and Himalayan remedies.')}
                </p>
              </div>

              {/* 4 Interactive Touch Dials */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {DOSHA_QUESTIONS.map((q, qIdx) => (
                  <div key={q.id} className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-sage block">
                      {l(`प्रश्न ${qIdx + 1} / 4`, `Question ${qIdx + 1} of 4`)}
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-primary">
                      {isHindi ? q.questionHi : q.questionEn}
                    </h4>

                    <div className="space-y-1.5 pt-1">
                      {q.options.map((opt, optIdx) => {
                        const isChosen = doshaAnswers[q.id] === opt.dosha;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => handleSelectDoshaOption(q.id, opt.dosha)}
                            className={`w-full text-left p-2.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center justify-between ${
                              isChosen
                                ? 'bg-sage text-white border-sage shadow-xs'
                                : 'bg-white dark:bg-surface border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-sage/50'
                            }`}
                          >
                            <span>{isHindi ? opt.labelHi : opt.labelEn}</span>
                            {isChosen && <Check className="w-4 h-4 shrink-0 ml-2" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* REAL-TIME ANIMATED DOSHA BALANCE METER */}
              {doshaResult && (
                <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-serif font-bold text-base text-primary">
                        {l('आपका प्रकृतिक संतुलन', 'Your Bio-Energy Profile')}
                      </h4>
                      <span className="text-xs text-gray-500">
                        {l('प्रमुख दोष:', 'Dominant Dosha:')} <strong className="text-sage uppercase">{doshaResult.dominant}</strong>
                      </span>
                    </div>
                    <button
                      onClick={resetDosha}
                      className="text-xs text-gray-400 hover:text-gray-600 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> {l('पुनः जांचें', 'Re-scan')}
                    </button>
                  </div>

                  {/* Multi-Colored Segmented Meter */}
                  <div className="space-y-1.5">
                    <div className="h-4 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden flex">
                      <div
                        style={{ width: `${doshaResult.vataPct}%` }}
                        className="bg-sky-500 transition-all duration-500"
                        title={`Vata ${doshaResult.vataPct}%`}
                      />
                      <div
                        style={{ width: `${doshaResult.pittaPct}%` }}
                        className="bg-amber-500 transition-all duration-500"
                        title={`Pitta ${doshaResult.pittaPct}%`}
                      />
                      <div
                        style={{ width: `${doshaResult.kaphaPct}%` }}
                        className="bg-emerald-500 transition-all duration-500"
                        title={`Kapha ${doshaResult.kaphaPct}%`}
                      />
                    </div>
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-sky-500">{l('वात', 'Vata')}: {doshaResult.vataPct}%</span>
                      <span className="text-amber-500">{l('पित्त', 'Pitta')}: {doshaResult.pittaPct}%</span>
                      <span className="text-emerald-500">{l('कफ', 'Kapha')}: {doshaResult.kaphaPct}%</span>
                    </div>
                  </div>

                  {/* Tailored Ayurvedic Wisdom Card */}
                  <div className="bg-sage/10 border border-sage/30 rounded-2xl p-4 flex items-start gap-3">
                    <Leaf className="w-5 h-5 text-sage shrink-0 mt-0.5" />
                    <div className="text-xs text-primary space-y-1">
                      <strong className="font-bold text-sage block">
                        {doshaResult.dominant === 'vata'
                          ? l('वात शमन मार्गदर्शन', 'Vata Grounding Protocol')
                          : doshaResult.dominant === 'pitta'
                          ? l('पित्त शमन मार्गदर्शन', 'Pitta Cooling Protocol')
                          : l('कफ जागरण मार्गदर्शन', 'Kapha Energizing Protocol')}
                      </strong>
                      <p className="text-gray-600 dark:text-gray-300">
                        {doshaResult.dominant === 'vata'
                          ? l('गुनगुने तिल के तेल से मालिश (अभ्यंग), गरम ताजा भोजन लें और ठंडी हवा से बचें। तुलसी-अदरक काढ़े का सेवन करें और अनुलोम-विलोम करें।', 'Warm sesame oil self-massage (Abhyanga), warm cooked grains, avoid chilly dry winds, and drink Tulsi-Ginger infusion. Practice Anulom-Vilom.')
                          : doshaResult.dominant === 'pitta'
                          ? l('बुरांश पंखुड़ियों की चाय जैसे शीतल पेय और मीठे फल लें। अत्यधिक मिर्च-मसालों से बचें। भ्रामरी प्राणायाम और ध्यान करें।', 'Cooling drinks like Buransh petal tea, sweet fruits, avoid excessive spicy chilies. Practice Bhramari pranayama and meditation.')
                          : l('तिमूर और काली मिर्च से बने गरम पेय लें, गांव की पगडंडियों पर तेज चलें और भारी चिकने भोजन से बचें। कपालभाति का अभ्यास करें।', 'Warm spiced drinks with Timur and black pepper, brisk walking on village trails, avoid heavy oily dairy foods. Practice vigorous Kapalabhati.')}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 3: HIMALAYAN MARMA ACUPRESSURE STUDIO
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'marma' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Marma Point List */}
              <div className="lg:col-span-5 space-y-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500 block">
                  {l('हिमालयी मर्म बिंदु चुनें:', 'Select Himalayan Marma Point:')}
                </span>
                <div className="space-y-2">
                  {MARMA_POINTS.map((m) => {
                    const isSelected = selectedMarma.id === m.id;
                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedMarma(m)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sage text-white border-sage shadow-xs'
                            : 'bg-white dark:bg-surface border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200 hover:border-sage/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-serif font-bold text-sm">{isHindi ? m.nameHi : m.name}</h4>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                            {isHindi ? m.locationHi : m.location}
                          </span>
                        </div>
                        <span className={`text-xs block mt-0.5 ${isSelected ? 'text-white/80' : 'text-gold-warm'}`}>
                          {isHindi ? m.categoryHi : m.category}
                        </span>
                        <p className={`text-xs mt-1 line-clamp-2 ${isSelected ? 'text-white/80' : 'text-gray-500'}`}>
                          {isHindi ? m.benefitsHi : m.benefits}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TACTILE 30-SECOND PRESSURE COACH */}
              <div className="lg:col-span-7 bg-white dark:bg-surface border border-gray-200 dark:border-gray-800 rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center shadow-xs relative overflow-hidden min-h-[460px]">
                <div className="max-w-md mx-auto space-y-2 mb-6">
                  <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-1 rounded-full bg-sage/15 text-sage">
                    {isHindi ? selectedMarma.locationHi : selectedMarma.location}
                  </span>
                  <h3 className="font-serif font-bold text-xl text-primary">
                    {isHindi ? selectedMarma.nameHi : selectedMarma.name}
                  </h3>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {isHindi ? selectedMarma.instructionHi : selectedMarma.instruction}
                  </p>
                </div>

                {/* Tactile Pressure Orb with Pulse Rings */}
                <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center mb-6">
                  {marmaPressing && (
                    <>
                      <div className="absolute inset-0 rounded-full border-2 border-sage/40 animate-ripple pointer-events-none" />
                      <div className="absolute inset-4 rounded-full border border-gold-warm/40 animate-ping pointer-events-none" />
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (!marmaPressing) {
                        setMarmaPressing(true);
                      } else {
                        setMarmaPressing(false);
                      }
                    }}
                    className={`w-44 h-44 sm:w-48 sm:h-48 rounded-full shadow-xl flex flex-col items-center justify-center transition-all cursor-pointer ${
                      marmaPressing
                        ? 'bg-gradient-to-tr from-sage via-emerald-600 to-teal-500 text-white scale-105 shadow-emerald-500/30'
                        : 'bg-gradient-to-tr from-gold-warm via-amber-500 to-sage text-primary hover:scale-102 shadow-amber-500/20'
                    }`}
                  >
                    <Heart className={`w-8 h-8 mb-1 ${marmaPressing ? 'animate-pulse text-white' : 'text-primary'}`} />
                    <span className="text-2xl font-serif font-bold">
                      {marmaPressing ? `${marmaTimeLeft}s` : l('दबाकर रखें', 'Press & Hold')}
                    </span>
                    <span className="text-xs font-bold uppercase opacity-85 mt-1">
                      {marmaPressing ? l('गहरी सांस लें', 'Breathe Deeply') : l('उत्तेजित करने के लिए स्पर्श करें', 'Tap to Stimulate')}
                    </span>
                  </button>
                </div>

                {/* Key Benefits Card */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-3.5 max-w-sm text-left flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-sage shrink-0 mt-0.5" />
                  <div className="text-xs text-gray-600 dark:text-gray-300">
                    <strong className="text-primary block font-bold">{l('चिकित्सीय लाभ:', 'Clinical Benefit:')}</strong>
                    {isHindi ? selectedMarma.benefitsHi : selectedMarma.benefits}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 4: ALPINE HERBARIUM & LIVE TEA BREW KETTLE
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'herbs' && (
          <div className="space-y-6">

            {/* ── ALPINE HERBAL BREW VISUAL HERO CARD ── */}
            <div className="relative rounded-3xl overflow-hidden shadow-md border border-amber-500/30 bg-gradient-to-br from-amber-950/90 via-[#1E2A43] to-primary text-white">
              <div className="relative h-60 sm:h-72 w-full overflow-hidden group">
                <img
                  src="/assets/wellness/herbal_brew.jpg"
                  alt={l('हिमालयी पारंपरिक चाय व काढ़ा', 'Himalayan Traditional Tea and Decoction')}
                  className="w-full h-full object-cover object-center filter brightness-95 contrast-105 group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex flex-col justify-end p-4 sm:p-6">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-600/90 text-white text-xs sm:text-xs font-extrabold uppercase tracking-wider mb-1.5 w-fit shadow-md">
                    <span>{l('🫖 पहाड़ी रसोई काढ़ा', '🫖 Mountain Hearth Brew')}</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl md:text-3xl font-serif font-bold text-white leading-tight drop-shadow-md">
                    {isHindi ? selectedTea.hindiTitle : selectedTea.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-xl leading-relaxed drop-shadow-sm">
                    {isHindi ? (selectedTea.benefitsHi || selectedTea.benefits) : selectedTea.benefits}
                  </p>
                </div>

                {/* 1-Tap Voice Guide Button for Illiterate Users */}
                <button
                  onClick={() => speakCue(selectedTea.spokenGuide || `${selectedTea.title}. ${selectedTea.benefits}`, 'hi-IN')}
                  className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-lg active:scale-95 transition-all cursor-pointer"
                  title={l('पूरी चाय विधि आवाज़ में सुनें', 'Listen to full recipe audio')}
                >
                  <Volume2 className="w-4 h-4 animate-bounce" />
                  <span>{l('🔊 विधि सुनें', '🔊 Listen Guide')}</span>
                </button>
              </div>

              {/* 4-Step Visual Brewing Pictograms for Low-Literacy / Illiterate Users */}
              <div className="p-3.5 sm:p-4 bg-white dark:bg-surface text-primary dark:text-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-t border-amber-500/20 text-center">
                <div className="p-2 sm:p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">💧</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('1. पानी उबालें', '1. Boil Water')}</span>
                  <span className="text-xs text-muted">{l('1 कप पानी', '1 Cup Water')}</span>
                </div>
                <div className="p-2 sm:p-2.5 rounded-xl bg-sage/10 border border-sage/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">🌿</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('2. जड़ी-बूटी डालें', '2. Add Herbs')}</span>
                  <span className="text-xs text-muted">{l('पत्ती व अदरक', 'Leaves & Ginger')}</span>
                </div>
                <div className="p-2 sm:p-2.5 rounded-xl bg-gold-warm/10 border border-gold-warm/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">⏱️</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('3. धीमी आंच पर ढकें', '3. Simmer & Cover')}</span>
                  <span className="text-xs text-muted">{l('1-2 मिनट भाप', '1-2 Min Steam')}</span>
                </div>
                <div className="p-2 sm:p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">☕</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('4. गुनगुना पिएं', '4. Sip Warm')}</span>
                  <span className="text-xs text-muted">{l('सुकून का घूंट', 'Sip of Peace')}</span>
                </div>
              </div>
            </div>
            
            {/* Live Tea Brew Steeping Assistant */}
            <div className="bg-gradient-to-r from-amber-500/10 via-gold-warm/10 to-sage/10 dark:from-[#131E2B] dark:to-[#131E2B] border border-gold-warm/30 rounded-3xl p-5 sm:p-7 shadow-xs">
              <div className="space-y-4">
                
                {/* Recipe Selection Tabs */}
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-muted block mb-2">
                    {l('काढ़ा या चाय का प्रकार चुनें:', 'Select Tea or Decoction Recipe:')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {TEA_RECIPES.map((recipe) => (
                      <button
                        key={recipe.id}
                        onClick={() => setSelectedTea(recipe)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] ${
                          selectedTea.id === recipe.id
                            ? 'bg-[#9A3F1A] text-white shadow-xs ring-2 ring-terracotta/40 font-extrabold'
                            : 'bg-surface border border-border-subtle text-secondary hover:border-terracotta/50'
                        }`}
                      >
                        {isHindi ? recipe.hindiTitle : recipe.title}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Active Recipe Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-gray-200/60 dark:border-gray-800">
                  <div>
                    <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                      {isHindi ? selectedTea.hindiTitle : selectedTea.title}
                    </h4>
                    <p className="text-xs text-muted dark:text-muted mt-0.5">
                      {isHindi ? (selectedTea.benefitsHi || selectedTea.benefits) : selectedTea.benefits}
                    </p>
                  </div>
                  <button
                    onClick={() => speakCue(selectedTea.spokenGuide || selectedTea.benefits, 'hi-IN')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gold-warm/15 hover:bg-gold-warm/25 text-gold-warm font-bold text-xs w-fit cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" /> <span>{l('विधि सुनें', 'Listen')}</span>
                  </button>
                </div>

                {/* Interactive Ingredients Badges (Tap to Speak for Illiterate Users) */}
                <div>
                  <span className="text-xs font-bold text-muted block mb-1.5">
                    {l('आवश्यक सामग्री (किसी भी जड़ी-बूटी को सुनकर जानें):', 'Required Ingredients (Tap any herb to listen):')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedTea.herbs.map((h, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => speakCue(`${h}: Is chai mein ${h} daal kar gunguna ubaalein.`, 'hi-IN')}
                        className="bg-sage/15 hover:bg-sage/25 text-sage dark:text-booti-glow px-3 py-1.5 rounded-xl text-xs font-bold border border-sage/30 flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                      >
                        <span>🌿</span>
                        <span>{h}</span>
                        <Volume2 className="w-3 h-3 opacity-70" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Steeping Controls */}
                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-gray-200/60 dark:border-gray-800">
                  <button
                    onClick={() => setTeaBrewing(!teaBrewing)}
                    className={`px-5 py-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-md transition-all active:scale-95 min-h-[44px] ${
                      teaBrewing ? 'bg-amber-500 text-white animate-pulse' : 'bg-sage text-white hover:bg-sage/90'
                    }`}
                  >
                    {teaBrewing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                    <span>{teaBrewing ? l(`उबाल आ रहा है (${teaSecondsLeft}s)`, `Steeping (${teaSecondsLeft}s)`) : l(`काढ़ा पकाना शुरू करें (${selectedTea.steepSeconds}s)`, `Start Brew (${selectedTea.steepSeconds}s)`)}</span>
                  </button>

                  <button
                    onClick={() => {
                      handleDrinkWater(wellnessStats.waterGlassesToday);
                      toast.success(l('चाय पीकर जल साधना में दर्ज किया गया!', 'Tea logged to hydration log!'), { icon: '☕' });
                    }}
                    className="px-4 py-3 bg-white dark:bg-surface border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-300 hover:bg-gold-warm/20 flex items-center gap-1.5 cursor-pointer active:scale-95 min-h-[44px]"
                  >
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>{l('कप पिएं', 'Log Cup')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Alpine Herbarium Cards with Audio Guidance */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-primary">
                    {l('हिमालयी जड़ी-बूटी ज्ञान', 'Sacred Himalayan Herbarium')}
                  </h3>
                  <p className="text-xs text-muted dark:text-muted">
                    {l('किसी भी जड़ी-बूटी के स्पीकर बटन को दबाकर उसकी उपयोगिता सुनें:', 'Tap speaker icon on any herb to listen to its benefits:')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {HIMALAYAN_HERBS.map((herb) => (
                  <div
                    key={herb.id}
                    className="bg-white dark:bg-surface border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-2.5 shadow-xs hover:border-sage transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xl">{herb.icon || '🌿'}</span>
                        <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sage/15 text-sage dark:text-booti-glow">
                          {isHindi ? herb.tagHi : herb.tag}
                        </span>
                      </div>
                      <button
                        onClick={() => speakCue(herb.hindiSpoken || `${herb.name}. ${herb.benefit}. Pahaadi vidhi: ${herb.recipe}`, 'hi-IN')}
                        className="p-1.5 rounded-xl bg-gold-warm/15 hover:bg-gold-warm/25 text-gold-warm transition-all cursor-pointer"
                        title={l('जड़ी-बूटी की जानकारी सुनें', 'Listen to herb details')}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <h4 className="font-serif font-bold text-sm sm:text-base text-primary">{isHindi ? herb.nameHi : herb.name}</h4>
                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
                        {isHindi ? herb.benefitHi : herb.benefit}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-100 dark:border-gray-800 text-xs space-y-1">
                      <div className="text-gold-warm font-semibold">
                        🍵 <strong>{l('पहाड़ी विधि:', 'Pahadi Method:')}</strong> {isHindi ? herb.recipeHi : herb.recipe}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 5: MULTI-TRACK SOUND SANCTUARY MIXER
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'sound' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-surface border border-gray-200 dark:border-gray-800 rounded-3xl p-6 sm:p-8 shadow-xs">
              <div className="max-w-xl mx-auto text-center space-y-2 mb-6">
                <div className="w-12 h-12 rounded-2xl bg-gold-warm/20 text-gold-warm mx-auto flex items-center justify-center">
                  <Music className="w-6 h-6" />
                </div>
                <h3 className="font-serif font-bold text-xl text-primary">
                  {l('ध्वनि चिकित्सा मिक्सर', 'Vedic Naad Sanctuary Console')}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300">
                  {l('बिना इंटरनेट के सीधे आपके ब्राउज़र में निर्मित शुद्ध ध्वनिक आवृत्तियाँ।', 'Pure acoustic harmonic frequencies generated directly in your browser without internet streaming.')}
                </p>
              </div>

              {/* 5 Sound Generators Console */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                
                {/* 1. Alaknanda Stream */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🌊</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('अलकनंदा जलधारा', 'Alaknanda Stream')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('पहाड़ी नदी की शांतिदायक कल-कल ध्वनि।', 'Low-pass filtered pink noise mimicking mountain waters.')}</p>
                  </div>
                  <button
                    onClick={() => toggleAmbientSound('river')}
                    className={`w-full py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${ambientTrack === 'river' ? 'bg-red-500 text-white' : 'bg-sage text-white hover:bg-sage/90'}`}
                  >
                    {ambientTrack === 'river' ? l('जलधारा बंद करें', 'Stop Stream') : l('जलधारा चलाएं', 'Play Stream')}
                  </button>
                </div>

                {/* 2. 136.1Hz Cosmic Om */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🕉️</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">136.1Hz {l('ब्रह्मांडीय ॐ', 'Cosmic Om')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('मानसिक शांति और ध्यान के लिए ॐ नाद।', 'Sanskrit planetary tuning frequency for somatic calm.')}</p>
                  </div>
                  <button
                    onClick={() => toggleAmbientSound('om')}
                    className={`w-full py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${ambientTrack === 'om' ? 'bg-[#B42824] text-white' : 'bg-[#9A3F1A] text-white hover:bg-[#823415]'}`}
                  >
                    {ambientTrack === 'om' ? l('ध्वनि बंद करें', 'Stop Drone') : l('निरंतर ॐ', 'Continuous Om')}
                  </button>
                </div>

                {/* 3. Singing Bowls */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🥣</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('तिब्बती कांस्य कटोरा', 'Tibetan Singing Bowl')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('216Hz अनाहत चक्र आवृत्ति।', '216Hz Anahata frequency with acoustic overtones.')}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => playSingingBowl(216, 5.0)}
                      className="flex-1 bg-forest text-white py-2 rounded-xl text-xs font-bold hover:bg-forest-hover cursor-pointer"
                    >
                      {l('एक बार बजाएं', 'Strike Once')}
                    </button>
                    <button
                      onClick={() => toggleAmbientSound('bowls')}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer ${ambientTrack === 'bowls' ? 'bg-[#B42824] text-white' : 'bg-forest-subtle text-forest dark:text-sage'}`}
                    >
                      {ambientTrack === 'bowls' ? l('रोकें', 'Stop') : l('लूप पर चलाएं', 'Loop')}
                    </button>
                  </div>
                </div>

                {/* 4. Pahadi Temple Bells */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🔔</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('पीतल की मंदिर घंटी', 'Brass Temple Bell')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('मानसिक स्पष्टता और चेतना जागृति हेतु घंटी ध्वनि।', 'Pure brass bell chime for awakening mental clarity.')}</p>
                  </div>
                  <button
                    onClick={() => playTempleBell(852, 4.0)}
                    className="w-full bg-[#9A3F1A] text-white py-2 rounded-xl text-xs font-bold hover:bg-[#823415] cursor-pointer"
                  >
                    {l('घंटी बजाएं', 'Ring Bell')}
                  </button>
                </div>

                {/* 5. Himalayan Pine Wind */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🌲</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('देवदार की हवा', 'Alpine Pine Wind')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('अनिद्रा और तनाव मुक्ति के लिए मंद बयार।', 'Soft rustling pine needle breeze for insomnia.')}</p>
                  </div>
                  <button
                    onClick={() => toggleAmbientSound('wind')}
                    className={`w-full py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${ambientTrack === 'wind' ? 'bg-red-500 text-white' : 'bg-sage text-white hover:bg-sage/90'}`}
                  >
                    {ambientTrack === 'wind' ? l('हवा बंद करें', 'Stop Wind') : l('हवा चलाएं', 'Play Breeze')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 6: YOGASHALA (POSTURE CAMERA AI & ASANAS)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'yoga' && <div className="studio-stack">
          <details className="studio-card"><summary>{l('अभ्यास इतिहास','Practice history')} · {practiceJournal.events.filter(e=>e.poseId).length}</summary>
          {practiceJournal.events.filter(e=>e.poseId).slice(0,12).map(e=><p key={e.id}>{new Date(e.at).toLocaleDateString()} · {e.title} · {e.detail}</p>)}</details>
          <YogaCoach key={selectedAsana.id} pose={selectedAsana} choose={setSelectedAsana} complete={completePose}/>
            <WellnessReminderStrip
              category="yoga"
              defaultTime="06:30"
              defaultTitle={l('दैनिक योग और आसन अभ्यास', 'Daily Yoga & Posture Practice')}
              defaultBody={l('ताड़ासन व दैनिक योग सत्र का समय हो गया है।', 'Time for your daily guided yoga & stretching session.')}
            />
        </div>}

        {activeTab === 'flow' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[...WELLNESS_JOURNEYS]
                .sort((a, b) =>
                  a.id === timeSlotInfo.recommendedJourneyId
                    ? -1
                    : b.id === timeSlotInfo.recommendedJourneyId
                      ? 1
                      : 0,
                )
                .map((journey) => {
                  const Icon = journey.icon;
                  const isRecommendedNow = journey.id === timeSlotInfo.recommendedJourneyId;
                  return (
                  <div
                    key={journey.id}
                    className={`bg-white dark:bg-surface rounded-3xl p-5 flex flex-col justify-between shadow-xs transition-all ${
                      isRecommendedNow
                        ? 'border-2 border-sage ring-2 ring-sage/20'
                        : 'border border-gray-200 dark:border-gray-800 hover:border-sage'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3 gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold uppercase tracking-wider bg-sage/15 text-sage dark:text-booti-glow px-2.5 py-1 rounded-full">
                            {isHindi ? journey.badgeHi : journey.badge}
                          </span>
                          {isRecommendedNow && (
                            <span className="text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                              {l('अभी उपयुक्त', 'Recommended Now')}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold text-gray-500 flex items-center gap-1 shrink-0">
                          <Clock className="w-3.5 h-3.5" /> {journey.duration}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 rounded-2xl bg-gold-warm/20 text-gold-warm flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="font-serif font-bold text-base text-primary">
                          {isHindi ? journey.titleHi : journey.title}
                        </h3>
                      </div>

                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-2 leading-relaxed">
                        {isHindi ? journey.descriptionHi : journey.description}
                      </p>

                      <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                        <span className="text-xs uppercase font-bold text-gray-400 block">{l('दैनिक अभ्यास क्रम:', 'Himalayan Protocol:')}</span>
                        {journey.steps.map((st, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-xs text-primary dark:text-muted">
                            <span className="w-4 h-4 rounded-full bg-sage/20 text-sage text-xs font-bold flex items-center justify-center">
                              {idx + 1}
                            </span>
                            <span>{isHindi ? st.titleHi : st.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        const firstStep = journey.steps[0];
                        handleTabChange(firstStep.type);
                        toast.success(`Starting ${isHindi ? journey.titleHi : journey.title}!`);
                      }}
                      className="mt-5 w-full bg-sage hover:bg-sage/90 text-white py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{l('यह अभ्यास शुरू करें', 'Start Journey')}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Sub-view Footer: Back to Hub */}
        {activeTab !== 'hub' && (
          <div className="pt-6 border-t border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <p className="text-xs text-muted">
              {l('सत्र समाप्त हुआ? अन्य अभ्यासों के लिए आरोग्यशाला हब पर लौटें।', 'Session complete? Return to the Wellness Hub for more practices.')}
            </p>
            <button
              onClick={() => handleTabChange('hub')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sage/10 hover:bg-sage/20 text-sage dark:text-booti-glow font-bold text-xs sm:text-sm transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{l('← आरोग्यशाला हब पर वापस जाएं', '← Back to Wellness Hub')}</span>
            </button>
          </div>
        )}

      </div>

      {/* Accessible Yoga Completion Dialog */}
      <Dialog open={showCompletionModal} onOpenChange={setShowCompletionModal}>
        <DialogContent className="max-w-sm text-center p-6 sm:p-8 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-tier-green-bg text-tier-green-text border border-tier-green-border mx-auto flex items-center justify-center">
            <Trophy className="w-8 h-8" />
          </div>
          <DialogHeader className="text-center sm:text-center">
            <DialogTitle>{l('अभ्यास पूर्ण हुआ!', 'Session Complete!')}</DialogTitle>
            <DialogDescription>
              {l(
                `आपने सफलतापूर्वक ${isHindi ? (selectedAsana.hindiName ? selectedAsana.hindiName.replace(/\s*\(.*?\)/, '') : selectedAsana.name) : selectedAsana.name.replace(/\s*\(.*?\)/, '')} का ${selectedAsana.targetHoldsSec} सेकंड तक अभ्यास किया।`,
                `The camera counted ${selectedAsana.name.replace(/\s*\(.*?\)/, '')} for ${selectedAsana.targetHoldsSec} seconds.`
              )}
            </DialogDescription>
          </DialogHeader>
          <button
            type="button"
            onClick={() => setShowCompletionModal(false)}
            className="btn-primary w-full py-3 rounded-xl font-bold text-sm cursor-pointer min-h-[48px]"
          >
            {l('जारी रखें', 'Continue')}
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
