import FluidSelection from '../components/visuals/FluidSelection';
import Liquid from '../components/visuals/Liquid';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mic, MessageSquare, Eye, Sparkles, HeartHandshake, PhoneCall,
  Building2, Pill, ShieldCheck, Clock, Plus, CheckCircle2, Trash2,
  QrCode, FileText, Volume2, VolumeX, ChevronDown, ChevronUp,
  AlertTriangle, Bandage, ArrowRight, History, Stethoscope, Calendar
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useEmergency } from '../context/EmergencyContext';
import { listSessions, deleteSession, clearSessionHistory, fetchServerSessions } from '../lib/sessionStore';
import { setStoredConversationId } from '../api/client';
import { downloadConsultationReport } from '../api/reportsClient';
import { fetchCurrentBroadcast, updateUserProfile } from '../api/authClient';
import { getActiveFamilyMember } from '../lib/familyStore';
import { speakCue, stopCue } from '../lib/audioSynthesizer';
import {
  getLocalDateKey,
  getTimeSlotInfo,
  loadDailyWellnessState,
  rolloverDailyState,
  syncDailyStateFromServer,
  recordDailyWellnessAction,
  normalizeRemediesForToday,
  remedyMatchesCurrentSlot,
  WELLNESS_UPDATED_EVENT,
} from '../lib/dailyWellnessStore';

const LiveVoiceRoom = React.lazy(() => import('../components/LiveVoiceRoom'));
import NearbyFacilityFinder from '../components/NearbyFacilityFinder';
import JanAushadhiCard from '../components/JanAushadhiCard';
import SessionHistoryDrawer from '../components/SessionHistoryDrawer';
import ReferralQRModal from '../components/ReferralQRModal';
import FamilyProfileSelector from '../components/FamilyProfileSelector';
import FollowUpBanner from '../components/FollowUpBanner';
import { useNotifications } from '../context/NotificationContext';
import PageVoiceGuide from '../components/PageVoiceGuide';
import SkeletonLoader from '../components/SkeletonLoader';

import Button from '../design-system/primitives/Button';
import TierBadge from '../design-system/primitives/TierBadge';
import StatTile from '../design-system/primitives/StatTile';
import DisclaimerBanner from '../design-system/primitives/DisclaimerBanner';
import EmptyState from '../design-system/primitives/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../design-system/primitives/Dialog';

const REMEDIES_STORAGE_KEY = 'sanjeevani_patient_remedies_v1';
const ADVISORY_STORAGE_KEY = 'sanjeevani_district_advisory';

const DEFAULT_REMEDIES = [
  { id: 'rem-1', name: 'Tulsi & Adrak Kadha', timing: 'Subah (Morning)', note: 'Drink warm after light breakfast for dry throat', completed: false },
  { id: 'rem-2', name: 'Steam Inhalation with Nilgiri / Pudina', timing: 'Dophar (Afternoon)', note: '5-7 mins deep breathing for airway congestion', completed: false },
  { id: 'rem-3', name: 'Haldi Doodh with Kali Mirch', timing: 'Raat (Night)', note: '1 cup warm milk with 1/2 tsp turmeric before sleep', completed: false },
];

const COMORBIDITY_OPTIONS = [
  { id: 'diabetes', hi: 'मधुमेह (Diabetes)', en: 'Diabetes' },
  { id: 'hypertension', hi: 'उच्च रक्तचाप (BP)', en: 'High BP' },
  { id: 'asthma', hi: 'दमा / सांस', en: 'Asthma / Respiratory' },
  { id: 'thyroid', hi: 'थायराइड', en: 'Thyroid' },
  { id: 'heart', hi: 'हृदय रोग', en: 'Heart Condition' },
  { id: 'pregnancy', hi: 'गर्भावस्था देखभाल', en: 'Pregnancy Care' },
];

export default function PatientDashboard() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const { lang, l, toEnglishDigits } = useLanguage();
  const { openEmergencyModal } = useEmergency();

  const [activeTab, setActiveTab] = useState(() => {
    try {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab && ['overview', 'remedies', 'facilities', 'firstaid'].includes(tab)) return tab;
    } catch {}
    return 'overview';
  }); // overview | remedies | facilities | firstaid
  const { scheduleReminder, schedules, openDrawer } = useNotifications();
  const [showLiveRoom, setShowLiveRoom] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [selectedReferral, setSelectedReferral] = useState(null);
  const [activeFamilyMember, setActiveFamilyMember] = useState(getActiveFamilyMember);

  // Real local/server consultation history
  const [consultations, setConsultations] = useState([]);
  const [loadingConsults, setLoadingConsults] = useState(true);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [historyCollapsed, setHistoryCollapsed] = useState(false);

  // Active Conditions
  const [knownConditions, setKnownConditions] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_conditions') || localStorage.getItem('sanjeevani_known_conditions');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Daily Remedies Checklist (automatically resets completed checkmarks on new calendar day)
  const [remedies, setRemedies] = useState(() => {
    try {
      const saved = localStorage.getItem(REMEDIES_STORAGE_KEY);
      if (!saved) return [];
      return normalizeRemediesForToday(JSON.parse(saved), getLocalDateKey()) || [];
    } catch {
      return [];
    }
  });
  const [showAddRemedy, setShowAddRemedy] = useState(false);
  const [newRemedyName, setNewRemedyName] = useState('');
  const [newRemedyTiming, setNewRemedyTiming] = useState('Subah (Morning)');
  const [newRemedyAlertTime, setNewRemedyAlertTime] = useState('08:00');
  const [newRemedyNotify, setNewRemedyNotify] = useState(true);

  // District Advisory
  const [advisory, setAdvisory] = useState(() => {
    try {
      return localStorage.getItem(ADVISORY_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  // Real live clock + DB-synced daily wellness summary (midnight rollover, real streak & 7-day history)
  const [clockNow, setClockNow] = useState(() => new Date());
  const [dailyWellness, setDailyWellness] = useState(() => loadDailyWellnessState(user?.id));
  const timeSlotInfo = getTimeSlotInfo(clockNow);
  const wellnessSummary = useMemo(
    () => ({
      streakDays: dailyWellness?.streakDays || 0,
      totalSessions: dailyWellness?.totalSessions || 0,
      last7Days: dailyWellness?.last7Days || [],
      todayMood: dailyWellness?.todayMood || null,
      waterGlassesToday: dailyWellness?.waterGlassesToday || 0,
      mindfulMinutesToday: dailyWellness?.mindfulMinutesToday || 0,
    }),
    [dailyWellness],
  );

  useEffect(() => {
    let cancelled = false;
    const todayKey = getLocalDateKey();
    setDailyWellness(loadDailyWellnessState(user?.id));
    setRemedies((prev) => {
      const normalized = normalizeRemediesForToday(prev, todayKey);
      return normalized || prev;
    });

    if (user?.id) {
      syncDailyStateFromServer(user.id).then((serverState) => {
        if (cancelled || !serverState) return;
        setDailyWellness(serverState);
        if (Array.isArray(serverState.dailyRemedies) && serverState.dailyRemedies.length > 0) {
          const normalized = normalizeRemediesForToday(serverState.dailyRemedies, getLocalDateKey());
          setRemedies(normalized);
          try {
            localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(normalized));
          } catch {}
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    const onWellnessUpdated = (e) => {
      if (e?.detail && typeof e.detail === 'object') {
        setDailyWellness(rolloverDailyState(e.detail, getLocalDateKey()));
      } else {
        setDailyWellness(loadDailyWellnessState(user?.id));
      }
    };
    window.addEventListener(WELLNESS_UPDATED_EVENT, onWellnessUpdated);

    const ticker = setInterval(() => {
      const now = new Date();
      setClockNow(now);
      const todayKey = getLocalDateKey(now);
      setDailyWellness((prev) => {
        if (prev?.date && prev.date !== todayKey) {
          return rolloverDailyState(prev, todayKey);
        }
        return prev;
      });
      setRemedies((prev) => {
        const hasStale = prev.some((r) => r?.completed && r?.completedDate !== todayKey);
        if (!hasStale) return prev;
        const normalized = normalizeRemediesForToday(prev, todayKey);
        try {
          localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(normalized));
        } catch {}
        return normalized;
      });
    }, 60000);

    return () => {
      window.removeEventListener(WELLNESS_UPDATED_EVENT, onWellnessUpdated);
      clearInterval(ticker);
    };
  }, [user?.id]);

  // Delete Confirm Modal
  const [deleteModalConfig, setDeleteModalConfig] = useState({
    isOpen: false,
    type: 'single',
    targetId: null,
    title: '',
    message: '',
  });

  // First Aid Accordion
  const [openFirstAidIndex, setOpenFirstAidIndex] = useState(0);
  const [isReadingFirstAid, setIsReadingFirstAid] = useState(false);

  const loadConsultations = useCallback(async () => {
    setLoadingConsults(true);
    try {
      const local = listSessions(user?.id);
      setConsultations(local || []);
      const remote = await fetchServerSessions(user?.id).catch(() => null);
      if (remote && remote.length > 0) {
        setConsultations(remote);
      }
    } finally {
      setLoadingConsults(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadConsultations();
    fetchCurrentBroadcast()
      .then((res) => {
        const msg = res?.broadcast?.message || res?.message;
        if (msg) {
          setAdvisory(msg);
          localStorage.setItem(ADVISORY_STORAGE_KEY, msg);
        }
      })
      .catch(() => {});
    return () => stopCue();
  }, [loadConsultations]);

  // Hydrate knownConditions & daily_remedies from backend DB profile (user.comorbidities / settings_json)
  useEffect(() => {
    if (!user?.id) return;
    if (typeof user.comorbidities === 'string' && user.comorbidities.trim()) {
      const serverConds = user.comorbidities.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (serverConds.length > 0) {
        setKnownConditions((prev) => Array.from(new Set([...prev, ...serverConds])));
      }
    }
    if (user.settings_json) {
      try {
        const parsed = JSON.parse(user.settings_json);
        if (Array.isArray(parsed?.daily_remedies) && parsed.daily_remedies.length > 0) {
          const normalized = normalizeRemediesForToday(parsed.daily_remedies, getLocalDateKey());
          setRemedies(normalized);
          localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(normalized));
        }
      } catch {}
    }
  }, [user?.id, user?.comorbidities, user?.settings_json]);

  const syncDashboardDataToServer = useCallback((nextConditions = null, nextRemedies = null) => {
    if (!user?.id || !localStorage.getItem('sanjeevani_token')) return;
    const payload = {};
    if (nextConditions !== null) {
      payload.comorbidities = nextConditions.join(', ');
    }
    if (nextRemedies !== null) {
      // Send only daily_remedies; backend merges cleanly into settings_json without overwriting wellness_tracker
      payload.settings_json = JSON.stringify({ daily_remedies: nextRemedies });
    }
    if (Object.keys(payload).length > 0) {
      updateUserProfile(payload).then((updated) => updated && updateUser(updated)).catch(() => {});
    }
  }, [user, updateUser]);

  const toggleCondition = (condId) => {
    setKnownConditions((prev) => {
      const next = prev.includes(condId) ? prev.filter((c) => c !== condId) : [...prev, condId];
      try {
        localStorage.setItem('sanjeevani_conditions', JSON.stringify(next));
        localStorage.setItem('sanjeevani_known_conditions', JSON.stringify(next));
      } catch {}
      syncDashboardDataToServer(next, null);
      return next;
    });
  };

  const handleLoadSampleRemedies = () => {
    const starter = DEFAULT_REMEDIES.map((r) => ({ ...r, completed: false, completedDate: null }));
    setRemedies(starter);
    try {
      localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(starter));
    } catch {}
    syncDashboardDataToServer(null, starter);
    toast.success(l('उदाहरण आयुष दिनचर्या जोड़ी गई!', 'Sample remedy schedule added!'));
  };

  const handleToggleRemedy = (id) => {
    const todayKey = getLocalDateKey();
    let toggledItem = null;
    let nextCompleted = false;

    setRemedies((prev) => {
      const updated = prev.map((r) => {
        if (r.id !== id) return r;
        const wasDoneToday = Boolean(r.completed) && (!r.completedDate || r.completedDate === todayKey);
        nextCompleted = !wasDoneToday;
        toggledItem = {
          ...r,
          completed: nextCompleted,
          completedDate: nextCompleted ? todayKey : null,
        };
        return toggledItem;
      });
      try {
        localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      recordDailyWellnessAction(user?.id || null, {
        event_type: 'remedy',
        remedy_id: id,
        remedy_completed: nextCompleted,
        daily_remedies: updated,
        log_event: nextCompleted,
        note: toggledItem ? `Remedy check-in: ${toggledItem.name}` : 'Daily remedy check-in',
      }).then((nextState) => {
        if (nextState) setDailyWellness(nextState);
      });
      return updated;
    });
    toast.success(l('खुराक स्थिति अपडेट हुई!', 'Remedy check-in updated!'));
  };

  const handleAddRemedy = (e) => {
    e.preventDefault();
    if (!newRemedyName.trim()) return;
    const item = {
      id: `rem-${Date.now()}`,
      name: newRemedyName.trim(),
      timing: newRemedyTiming,
      alertTime: newRemedyNotify ? newRemedyAlertTime : null,
      note: l('डॉ. संजीवनी या स्वयं की देखभाल सूची से जोड़ा गया', 'Added to daily recovery schedule'),
      completed: false,
    };
    const updated = [item, ...remedies];
    setRemedies(updated);
    try {
      localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(updated));
    } catch {}
    syncDashboardDataToServer(null, updated);
    if (newRemedyNotify && newRemedyAlertTime) {
      scheduleReminder({
        client_uid: `med-${item.id}`,
        category: 'medicine',
        title: item.name,
        body: `${newRemedyTiming} — ${l('दवा / नुस्खा लेने का समय हो गया है।', 'Time to take your scheduled dosage.')}`,
        schedule_kind: 'daily',
        time_of_day: newRemedyAlertTime,
        meta: { remedyId: item.id, timingLabel: newRemedyTiming },
      });
    }
    setNewRemedyName('');
    setShowAddRemedy(false);
    toast.success(
      newRemedyNotify
        ? l(`नुस्खा जोड़ा गया व ${newRemedyAlertTime} का लाइव अलर्ट सेट हुआ!`, `Added with daily live alert at ${newRemedyAlertTime}!`)
        : l('नया नुस्खा दिनचर्या में जुड़ गया!', 'Added to your daily care list!')
    );
  };

  const handleResumeConsultation = (item) => {
    setStoredConversationId(item.conversationId);
    navigate(`/mitra/chat?conv=${encodeURIComponent(item.conversationId)}`);
  };

  const handleDownloadPdf = async (item) => {
    try {
      await downloadConsultationReport({
        conversationId: item.conversationId,
        tier: item.tier || 'Green',
        consultationSummary: item.summary || 'Consultation Summary',
        format: 'pdf',
      });
      toast.success(l('PDF पर्चा डाउनलोड हो रहा है!', 'Downloading PDF summary...'));
    } catch {
      toast.error(l('PDF डाउनलोड विफल रहा।', 'Could not download PDF report.'));
    }
  };

  const handleConfirmDeleteConsultation = async () => {
    if (deleteModalConfig.type === 'all') {
      await clearSessionHistory(user?.id);
      setConsultations([]);
      toast.success(l('परामर्श इतिहास साफ हो गया।', 'Consultation history cleared.'));
    } else if (deleteModalConfig.targetId) {
      await deleteSession(deleteModalConfig.targetId, user?.id);
      setConsultations((prev) => prev.filter((c) => c.conversationId !== deleteModalConfig.targetId));
      toast.success(l('परामर्श हटाया गया।', 'Consultation deleted.'));
    }
    setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }));
  };

  const handleAudioGuide = (text, play = true) => {
    if (!play || isReadingFirstAid) {
      stopCue();
      setIsReadingFirstAid(false);
      return;
    }
    setIsReadingFirstAid(true);
    speakCue(text, lang === 'en' ? 'en-IN' : 'hi-IN', {
      onEnd: () => setIsReadingFirstAid(false),
    });
  };

  const todayDateKey = getLocalDateKey(clockNow);
  const completedRemedyCount = remedies.filter(
    (r) => Boolean(r.completed) && (!r.completedDate || r.completedDate === todayDateKey),
  ).length;

  const firstAidGuides = [
    {
      title: l('सांप या कीट दंश (पहाड़ी क्षेत्र प्राथमिक सहायता)', 'Snakebite / Venomous Bite First-Aid'),
      content: l(
        'शांत रहें, अंग को दिल के स्तर से नीचे स्थिर रखें। घाव को काटें या चूसें नहीं। तुरंत 108 पर कॉल करें और नजदीकी CHC पहुंचें जहां एंटी-वेनम उपलब्ध हो।',
        'Keep the person calm and immobilize the bitten limb below heart level. Do not cut, suck, or apply tight tourniquets. Immediately dial 108 for emergency anti-venom care.'
      ),
    },
    {
      title: l('अत्यधिक ठंड या बर्फीली जलन (Cold Injury / Hypothermia)', 'Mountain Cold Exposure & Hypothermia'),
      content: l(
        'गीले कपड़े बदलकर सूखे ऊनी कपड़े पहनाएं। अंगों को सीधे आग से या तेज़ रगड़ से गर्म न करें — हल्के गुनगुने पानी और शरीर की गर्मी से धीरे-धीरे तापमान बढ़ाएं।',
        'Move indoors, remove wet layers, and wrap in dry blankets. Do not rub frozen skin vigorously or expose directly to intense fire; warm gradually with body heat and lukewarm drinks if alert.'
      ),
    },
    {
      title: l('गंभीर चोट व रक्तस्राव रोकना', 'Severe Bleeding & Wound Stabilization'),
      content: l(
        'साफ सूती कपड़े या पट्टी से घाव पर सीधे और लगातार दबाव डालें। यदि संभव हो तो चोट वाले हिस्से को ऊपर उठाएं और एम्बुलेंस (108) पहुंचने तक दबाव न छोड़ें।',
        'Apply steady firm direct pressure using a clean dry cloth. Elevate the injured limb if no fracture is suspected and maintain pressure until 108 medical responders arrive.'
      ),
    },
    {
      title: l('सीने में दर्द या अचानक बेहोशी', 'Acute Chest Pain or Sudden Fainting'),
      content: l(
        'व्यक्ति को अर्ध-बैठी या आरामदायक स्थिति में लिटाएं, तंग कपड़े ढीले करें। पानी या भारी भोजन न दें — तुरंत 108 पर आपातकालीन सहायता बुलाएं।',
        'Help the person rest in a semi-reclined position, loosen tight clothing, avoid giving food or liquid if drowsy, and call 108 immediately.'
      ),
    },
  ];

  const greetingHour = clockNow.getHours();
  const greetingText =
    greetingHour < 12
      ? l('सुप्रभात', 'Good morning')
      : greetingHour < 17
      ? l('नमस्कार', 'Good afternoon')
      : l('शुभ संध्या', 'Good evening');

  const displayName = activeFamilyMember?.name && activeFamilyMember.name !== 'Self'
    ? activeFamilyMember.name
    : user?.name || l('मित्र', 'Friend');

  return (
    <div className="min-h-screen bg-mist bg-topo-pattern text-primary pb-24 safe-bottom-nav">
      {showLiveRoom && (
        <React.Suspense fallback={
          <button type="button" role="button" className="fixed bottom-24 z-50 left-1/2 -translate-x-1/2 rounded-xl bg-card text-primary shadow-lg p-4"
            onClick={() => setShowLiveRoom(false)}>
            {l('आवाज़ कक्ष खुल रहा है… रद्द करें', 'Opening voice room… Cancel')}
          </button>
        }>
          <LiveVoiceRoom onClose={() => setShowLiveRoom(false)} />
        </React.Suspense>
      )}

      <div
        className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6"
      >


        {/* District Advisory Banner (Only renders if genuine broadcast exists) */}
        {advisory && (
          <DisclaimerBanner
            variant="warning"
            title={l('जिला स्वास्थ्य चेतावनी • District Health Advisory', 'District CMO Health Advisory')}
          >
            {advisory}
          </DisclaimerBanner>
        )}

        {/* Proactive 24h Follow-Up Reminder */}
        <FollowUpBanner onEscalate={() => navigate('/mitra/chat')} />

        {/* ── HERO CARE LAUNCHPAD ── */}
        <section className="flow-panel ocean clean-card p-6 sm:p-8 space-y-6">
        <Liquid />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sage-wash text-forest dark:text-sage border border-forest/15">
                  {l('व्यक्तिगत स्वास्थ्य कार्यक्षेत्र', 'My health')}
                </span>
                {activeFamilyMember?.isPediatric && (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-info-bg text-info-text border border-info-border">
                    {l('शिशु सुरक्षा मोड सक्रिय', 'Pediatric Safety Active')}
                  </span>
                )}
              </div>

              <h1 className="font-serif font-bold text-2xl sm:text-4xl text-primary tracking-tight">
                {greetingText}, {displayName}
              </h1>
              <p className="text-sm sm:text-base text-secondary max-w-2xl">
                {l(
                  'आज आपकी तबीयत कैसी है? बोलकर या लिखकर डॉक्टर परामर्श शुरू करें, अथवा प्राथमिक जांच चुनें।',
                  'Choose a family member, then start a consultation or review their care.'
                )}
              </p>
            </div>

            {/* Family Switcher */}
            <div className="w-full lg:w-auto lg:min-w-[300px]">
              <FamilyProfileSelector onProfileChange={setActiveFamilyMember} />
            </div>
          </div>

          {/* Unmistakable Dual Primary Consultation Actions */}
          <div className="care-actions grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            <button
              type="button"
              onClick={() => navigate('/mitra/chat')}
              className="btn-primary min-h-[60px] p-4 sm:px-6 rounded-2xl flex items-center justify-between gap-4 text-left cursor-pointer shadow-card"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-bold text-white">
                    {l('डॉ. संजीवनी से परामर्श लें', 'Chat with Sanjeevani AI')}
                  </p>
                  <p className="text-xs text-white/80 truncate">
                    {l('लक्षण लिखें, फोटो स्कैन करें व सलाह पाएं', 'Symptom triage chat, Rx vision scan & remedies')}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-white shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setShowLiveRoom(true)}
              className="btn-accent min-h-[60px] p-4 sm:px-6 rounded-2xl flex items-center justify-between gap-4 text-left cursor-pointer shadow-card"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-bold text-white">
                    {l('बोलकर बात करें (Live Voice)', 'Start a voice call')}
                  </p>
                  <p className="text-xs text-white/90 truncate">
                    {l('बिना टाइप किए हिंदी या गढ़वाली में आवाज़ संवाद', 'Hands-free natural voice consultation room')}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-white shrink-0" />
            </button>
          </div>

          {/* 4 Quick Care Destinations */}
          <div className="care-links grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Link
              to="/mitra/screen"
              className="p-4 rounded-2xl bg-surface-secondary/70 border border-border-subtle hover:border-border-strong transition-all flex items-center gap-3 min-h-[68px]"
            >
              <div className="w-10 h-10 rounded-xl bg-info-bg text-info-text flex items-center justify-center shrink-0">
                <Eye className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-primary truncate">{l('नेत्र/त्वचा जांच', 'Vision Screen')}</p>
                <p className="text-xs text-muted truncate">{l('एनीमिया व पीलिया', 'Anemia, Jaundice')}</p>
              </div>
            </Link>

            <Link
              to="/mitra/wellness"
              className="p-4 rounded-2xl bg-surface-secondary/70 border border-border-subtle hover:border-border-strong transition-all flex items-center gap-3 min-h-[68px]"
            >
              <div className="w-10 h-10 rounded-xl bg-tier-green-bg text-tier-green-text flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-primary truncate">{l('योग व प्राणायाम', 'Wellness Studio')}</p>
                <p className="text-xs text-muted truncate">{l('श्वास व दोष संतुलन', 'Pranayama, Yoga AI')}</p>
              </div>
            </Link>

            <Link
              to="/mitra/saathi"
              className="p-4 rounded-2xl bg-surface-secondary/70 border border-border-subtle hover:border-border-strong transition-all flex items-center gap-3 min-h-[68px]"
            >
              <div className="w-10 h-10 rounded-xl bg-tier-yellow-bg text-tier-yellow-text flex items-center justify-center shrink-0">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-primary truncate">{l('संजीवनी साथी', 'Saathi Care')}</p>
                <p className="text-xs text-muted truncate">{l('मन व कहानी साथी', 'Mood & Stories')}</p>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => openEmergencyModal({ source: 'mitra_dashboard', reason: 'Dashboard Emergency SOS' })}
              className="p-4 rounded-2xl bg-tier-red-bg border border-tier-red-border hover:brightness-95 transition-all flex items-center gap-3 min-h-[68px] text-left cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-[#B42824] text-white flex items-center justify-center shrink-0">
                <PhoneCall className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-tier-red-text truncate">{toEnglishDigits('108')} {l('आपातकाल', 'Emergency')}</p>
                <p className="text-xs text-tier-red-text/80 truncate">{l('डेमो कॉल व परिवार अलर्ट', 'Safe SOS & Family Call')}</p>
              </div>
            </button>
          </div>

          {/* Dedicated Entry for Independent Sanjeevani AI Care Agent */}
          <Link
            to="/ai-care"
            className="p-4 rounded-2xl bg-forest-subtle border border-forest/20 hover:border-forest/45 transition-all flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-forest text-white flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-primary truncate">
                  {l('संजीवनी AI केयर एजेंट — स्वास्थ्य कार्य व अपॉइंटमेंट योजनाकार', 'Plan your care')}
                </p>
                <p className="text-xs text-secondary truncate">
                  {l(
                    'डॉक्टर अपॉइंटमेंट तैयारी, नींद सुधार, स्वास्थ्य चेकलिस्ट व रिमाइंडर चरणबद्ध ढंग से बनाएं',
                    'Prepare for appointments, make a checklist or set reminders.'
                  )}
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-forest dark:text-sage shrink-0" />
          </Link>
        </section>

        <PageVoiceGuide pageKey="mitra" />
        {/* ── REAL ACTIVITY SNAPSHOT (Honest Tracked Data Only) ── */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatTile
            icon={Stethoscope}
            label={l('सहेजे गए परामर्श', 'Saved Consultations')}
            value={consultations.length}
            meta={consultations.length > 0 ? l('इतिहास व QR उपलब्ध', 'History & QR ready') : l('अभी कोई सत्र दर्ज नहीं', 'Start your first check')}
            tone="forest"
            onClick={() => setActiveTab('overview')}
          />
          <StatTile
            icon={CheckCircle2}
            label={l('दैनिक देखभाल कार्य', 'Daily Care Checklist')}
            value={remedies.length > 0 ? `${toEnglishDigits(completedRemedyCount)}/${toEnglishDigits(remedies.length)}` : '0/0'}
            meta={remedies.length > 0 ? l('आज पूर्ण की गई खुराक', 'Doses checked today') : l('उपचार सूची जोड़ें', 'Add remedies to track')}
            tone="success"
            onClick={() => setActiveTab('remedies')}
          />
          <StatTile
            icon={Sparkles}
            label={l('वेलनेस अभ्यास सत्र', 'Wellness Sessions')}
            value={wellnessSummary.totalSessions || 0}
            meta={
              wellnessSummary.streakDays > 0
                ? `${toEnglishDigits(wellnessSummary.streakDays)} ${l('दिन स्ट्रीक', 'day streak')}`
                : l('प्राणायाम से शुरुआत करें', 'Begin Pranayama practice')
            }
            tone="terracotta"
            onClick={() => navigate('/mitra/wellness')}
          />
          <StatTile
            icon={ShieldCheck}
            label={l('स्वास्थ्य सावधानियां', 'Safety Flags')}
            value={knownConditions.length}
            meta={knownConditions.length > 0 ? l('परामर्श में स्वतः सुरक्षित', 'Applied in consults') : l('कोई शर्त चिह्नित नहीं', 'Tap below to set')}
            tone="info"
          />
        </section>

        {/* ── REAL 7-DAY CONSISTENCY & LIVE TIME-OF-DAY TRACKER ── */}
        <section className="clean-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-forest/10 text-forest dark:bg-sage/20 dark:text-sage">
                {lang === 'hi' ? timeSlotInfo.badgeHi : timeSlotInfo.badgeEn}
              </span>
              {wellnessSummary.todayMood && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-secondary border border-border-subtle text-secondary capitalize">
                  {l('आज का भाव:', "Today's Mood:")} {wellnessSummary.todayMood}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-semibold text-primary">
              {wellnessSummary.streakDays > 0
                ? `${toEnglishDigits(wellnessSummary.streakDays)} ${l('दिनों की निरंतर साधना', wellnessSummary.streakDays === 1 ? 'Day Active Streak' : 'Days Active Streak')}`
                : l('आज पहला स्वास्थ्य कदम दर्ज करें (जल, प्राणायाम, या नुस्खा)', 'Log your first daily check-in today (hydration, pranayama, or remedy)')}
            </p>
            <p className="text-xs text-muted">
              {l(
                `आज: ${toEnglishDigits(wellnessSummary.mindfulMinutesToday)} मि. साधना • ${toEnglishDigits(wellnessSummary.waterGlassesToday)}/8 गिलास जल`,
                `Today: ${wellnessSummary.mindfulMinutesToday}m mindful practice • ${wellnessSummary.waterGlassesToday}/8 glasses hydration`,
              )}
            </p>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2 py-1">
            {(wellnessSummary.last7Days || []).map((dayItem) => (
              <div
                key={dayItem.date}
                title={`${dayItem.date}: ${dayItem.minutes}m • ${dayItem.remediesDone || 0} remedies • ${dayItem.waterGlasses} water`}
                className={`py-2 rounded-xl border text-center min-w-0 transition-colors ${
                  dayItem.isToday
                    ? 'border-forest dark:border-sage bg-forest/10 dark:bg-sage/15 text-primary font-bold'
                    : dayItem.active
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-border-subtle bg-surface-secondary/60 text-muted'
                }`}
              >
                <span className="block text-[10px] leading-tight">
                  {lang === 'hi' ? dayItem.dayShortHi : dayItem.dayShortEn}
                </span>
                <span className="block text-xs font-mono text-primary">{dayItem.dayNum}</span>
                <span
                  className={`mt-1 mx-auto block w-2 h-2 rounded-full ${
                    dayItem.active ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700'
                  }`}
                />
              </div>
            ))}
          </div>
        </section>

        {/* ── WORKSPACE TABS ── */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-surface-secondary border border-border-subtle" role="tablist">
            {[
              { id: 'overview', label: l('परामर्श इतिहास व सावधानियां', 'Consultations & Profile'), icon: History },
              { id: 'remedies', label: l('दैनिक नुस्खे व दवाई', 'Daily Remedies'), icon: Pill },
              { id: 'facilities', label: l('अस्पताल व जन औषधि', 'Hospitals & Jan Aushadhi'), icon: Building2 },
              { id: 'firstaid', label: l('प्राथमिक चिकित्सा', 'First-Aid Guide'), icon: Bandage },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] cursor-pointer transition-colors ${
                    active ? 'bg-forest text-white shadow-xs' : 'text-secondary hover:text-primary hover:bg-surface'
                  }`}
                >
                  {active && <FluidSelection group="PatientDashboard" />}
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <Button variant="secondary" size="sm" leftIcon={Clock} onClick={() => setShowHistoryDrawer(true)}>
            {l('सभी सत्र ड्रॉअर', 'Session Drawer')}
          </Button>
        </div>

        {/* ── TAB CONTENT: OVERVIEW & HISTORY ── */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Past Consultations List (7 cols) */}
            <div className="lg:col-span-7 clean-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div>
                  <h2 className="font-serif font-bold text-lg text-primary flex items-center gap-2">
                    <span>{l('पिछले डॉक्टर परामर्श', 'Recent Health Consultations')}</span>
                    {consultations.length > 0 && (
                      <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface-secondary border border-border-subtle text-muted">
                        {toEnglishDigits(consultations.length)}
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-muted">
                    {l('पर्चा PDF डाउनलोड करें, PHC QR दिखाएं या बातचीत जारी रखें', 'Resume consultation, view PHC Referral QR, or download PDF')}
                  </p>
                </div>

                {consultations.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setHistoryCollapsed((p) => !p)}
                      aria-expanded={!historyCollapsed}
                    >
                      {historyCollapsed ? (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>{l('खोलें', 'Show')}</span>
                        </>
                      ) : (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>{l('समेटें', 'Collapse')}</span>
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDeleteModalConfig({
                          isOpen: true,
                          type: 'all',
                          targetId: null,
                          title: l('सभी परामर्श हटाएं?', 'Clear all history?'),
                          message: l('यह आपके डिवाइस से सहेजे गए सभी परामर्श हटा देगा।', 'This removes all saved consultation summaries from history.'),
                        })
                      }
                      className="text-tier-red-text"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{l('सब साफ करें', 'Clear')}</span>
                    </Button>
                  </div>
                )}
              </div>

              {loadingConsults ? (
                <SkeletonLoader variant="list-item" count={2} />
              ) : historyCollapsed ? (
                <div className="p-3.5 rounded-2xl bg-surface-secondary/55 border border-border-subtle flex items-center justify-between gap-3 text-xs text-secondary">
                  <span>
                    {l(
                      `${toEnglishDigits(consultations.length)} पिछले परामर्श संक्षिप्त किए गए हैं।`,
                      `${toEnglishDigits(consultations.length)} past consultation(s) collapsed for compact view.`
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHistoryCollapsed(false)}
                    className="font-bold text-forest dark:text-sage hover:underline cursor-pointer shrink-0"
                  >
                    {l('सूची देखें', 'Expand List')}
                  </button>
                </div>
              ) : consultations.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title={l('अभी कोई परामर्श इतिहास नहीं है', 'No Consultations Recorded Yet')}
                  description={l(
                    'डॉ. संजीवनी से अपनी स्वास्थ्य समस्या पूछें — आपका सारांश और PHC QR पास यहीं सुरक्षित रहेगा।',
                    'Start a chat or voice consultation with Dr. Sanjeevani. Your summary and QR pass will be saved here.'
                  )}
                  actionLabel={l('पहला परामर्श शुरू करें', 'Start First Consultation')}
                  onAction={() => navigate('/mitra/chat')}
                />
              ) : (
                <div className="space-y-3">
                  {(showAllHistory ? consultations : consultations.slice(0, 2)).map((c) => (
                    <div key={c.conversationId} className="p-4 rounded-2xl bg-surface-secondary/60 border border-border-subtle space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <TierBadge tier={c.tier || 'Green'} size="sm" />
                        <span className="text-xs font-mono text-muted flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {c.updatedAt
                            ? toEnglishDigits(new Date(c.updatedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))
                            : ''}
                        </span>
                      </div>
                      {c.summary?.length > 84 ? <details className="text-sm text-primary">
                        <summary className="cursor-pointer py-2 font-medium break-words">
                          {c.summary?.slice(0, 84) || l('स्वास्थ्य परामर्श', 'Health consultation')}{c.summary?.length > 84 && '…'}
                        </summary>
                        <p className="whitespace-pre-line break-words text-secondary leading-relaxed">{c.summary || l('सारांश उपलब्ध नहीं है', 'No summary available')}</p>
                      </details> : <p className="text-sm break-words text-primary">{c.summary || l('स्वास्थ्य परामर्श', 'Health consultation')}</p>}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button size="sm" variant="primary" onClick={() => handleResumeConsultation(c)}>
                          {l('जारी रखें', 'Open Chat')}
                        </Button>
                        <Button size="sm" variant="secondary" leftIcon={QrCode} onClick={() => setSelectedReferral(c)}>
                          {l('PHC QR पास', 'QR Pass')}
                        </Button>
                        <Button size="sm" variant="secondary" leftIcon={FileText} onClick={() => handleDownloadPdf(c)}>
                          PDF
                        </Button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteModalConfig({
                              isOpen: true,
                              type: 'single',
                              targetId: c.conversationId,
                              title: l('यह परामर्श हटाएं?', 'Delete Consultation?'),
                              message: l('इस सत्र का रिकॉर्ड स्थायी रूप से हट जाएगा।', 'This consultation summary will be deleted permanently.'),
                            })
                          }
                          className="ml-auto p-2 rounded-xl text-muted hover:text-tier-red-text hover:bg-tier-red-bg cursor-pointer"
                          aria-label={l('हटाएं', 'Delete')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {consultations.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setShowAllHistory((prev) => !prev)}
                      className="btn-secondary w-full min-h-[44px] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {showAllHistory ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>{l('कम दिखाएं (Show Less)', 'Show Less')}</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>
                            {l(
                              `और दिखाएं (+${toEnglishDigits(consultations.length - 2)} पुराने परामर्श)`,
                              `Show More (${toEnglishDigits(consultations.length - 2)} more)`
                            )}
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Medical Safeguards & Conditions Selector (5 cols) */}
            <div className="lg:col-span-5 clean-card p-5 sm:p-6 space-y-4">
              <div className="space-y-1 border-b border-border-subtle pb-3">
                <h2 className="font-serif font-bold text-lg text-primary">
                  {l('व्यक्तिगत स्वास्थ्य सावधानियां', 'Medical Safeguards & Conditions')}
                </h2>
                <p className="text-xs text-secondary">
                  {l(
                    'चयनित स्थितियों के अनुसार डॉ. संजीवनी सुरक्षित जड़ी-बूटियां व चेतावनी देगी।',
                    'Selected conditions automatically adjust herbal & medication safety warnings during consultations.'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {COMORBIDITY_OPTIONS.map((opt) => {
                  const active = knownConditions.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleCondition(opt.id)}
                      className={`p-3 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 min-h-[46px] cursor-pointer transition-colors ${
                        active
                          ? 'bg-forest text-white border-forest'
                          : 'bg-surface-secondary/70 text-primary border-border-subtle hover:border-border-strong'
                      }`}
                    >
                      <span>{l(opt.hi, opt.en)}</span>
                      {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <DisclaimerBanner variant="info">
                {l('अधिक विवरण (रक्त समूह, एलर्जी) के लिए प्रोफ़ाइल पेज देखें।', 'Edit allergies, blood group & ABHA ID in your Profile.')}
              </DisclaimerBanner>
            </div>
          </div>
        )}

        {/* ── TAB CONTENT: DAILY REMEDIES CHECKLIST ── */}
        {activeTab === 'remedies' && (
          <div className="clean-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <h2 className="font-serif font-bold text-lg text-primary">
                  {l('दैनिक आयुष देखभाल व खुराक सूची', 'Daily Home Care & Remedy Tracker')}
                </h2>
                <p className="text-xs text-secondary">
                  {l('अपने काढ़े, भाप और घरेलू उपचार का समय चिह्नित करें', 'Track prescribed herbal drinks, steam therapy, and daily doses')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {remedies.length === 0 && (
                  <Button variant="secondary" size="sm" onClick={handleLoadSampleRemedies}>
                    {l('नमूना सूची लोड करें', 'Load Sample Routine')}
                  </Button>
                )}
                <Button variant="primary" size="sm" leftIcon={Plus} onClick={() => setShowAddRemedy((p) => !p)}>
                  {l('नया जोड़ें', 'Add Item')}
                </Button>
              </div>
            </div>

            {showAddRemedy && (
              <form onSubmit={handleAddRemedy} className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-bold text-muted mb-1">
                      {l('नुस्खा / दवा का नाम', 'Remedy / Medicine Name')}
                    </label>
                    <input
                      type="text"
                      value={newRemedyName}
                      onChange={(e) => setNewRemedyName(e.target.value)}
                      placeholder={l('जैसे: तुलसी काढ़ा', 'e.g., Tulsi Kadha')}
                      className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface text-xs text-primary"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-muted mb-1">
                      {l('समय अवधि', 'Schedule Slot')}
                    </label>
                    <select
                      value={newRemedyTiming}
                      onChange={(e) => setNewRemedyTiming(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface text-xs text-primary"
                    >
                      <option value="Subah (Morning)">Subah (Morning)</option>
                      <option value="Dophar (Afternoon)">Dophar (Afternoon)</option>
                      <option value="Shaam (Evening)">Shaam (Evening)</option>
                      <option value="Raat (Night)">Raat (Night)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-muted mb-1">
                      {l('दैनिक अलर्ट समय', 'Exact Live Alert Time')}
                    </label>
                    <input
                      type="time"
                      value={newRemedyAlertTime}
                      onChange={(e) => setNewRemedyAlertTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface text-xs font-semibold text-primary"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRemedyNotify}
                      onChange={(e) => setNewRemedyNotify(e.target.checked)}
                      className="rounded border-border-subtle"
                    />
                    <span>{l('रोज़ लाइव नोटिफिकेशन अलर्ट भेजें', 'Send daily live dosage notification')}</span>
                  </label>
                  <button type="submit" className="btn-primary px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
                    {l('सूची व अलर्ट जोड़ें', 'Save Remedy & Alert')}
                  </button>
                </div>
              </form>
            )}

            {remedies.length === 0 ? (
              <EmptyState
                icon={Pill}
                title={l('कोई दैनिक उपचार सूची नहीं है', 'No Remedies Scheduled Yet')}
                description={l(
                  'परामर्श में सुझाए गए नुस्खे यहाँ जोड़ें या नीचे बटन से मानक मौसमी देखभाल सूची शुरू करें।',
                  'Add your own remedies or load a seasonal respiratory home-care starter list.'
                )}
                actionLabel={l('नमूना देखभाल सूची जोड़ें', 'Add Starter Remedies')}
                onAction={handleLoadSampleRemedies}
              />
            ) : (
              <div className="space-y-3">
                {remedies.map((rem) => {
                  const activeAlert = schedules.find((s) => s.client_uid === `med-${rem.id}` && s.status === 'active');
                  const alertTime = activeAlert?.time_of_day || rem.alertTime || '';
                  const isDueNow = !rem.completed && remedyMatchesCurrentSlot(rem.timing, clockNow.getHours());
                  return (
                    <div
                      key={rem.id}
                      className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                        rem.completed
                          ? 'bg-tier-green-bg/60 border-tier-green-border'
                          : isDueNow
                            ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/60'
                            : 'bg-surface-secondary/50 border-border-subtle'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className={`text-sm font-bold ${rem.completed ? 'line-through text-muted' : 'text-primary'}`}>
                            {rem.name}
                          </p>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-surface border border-border-subtle text-secondary">
                            {rem.timing}
                          </span>
                          {isDueNow && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                              {l('अभी का समय', 'Due Now')}
                            </span>
                          )}
                          {alertTime && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              🔔 {alertTime}
                            </span>
                          )}
                        </div>
                        {rem.note && <p className="text-xs text-secondary mt-1">{rem.note}</p>}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="time"
                          defaultValue={alertTime || '08:00'}
                          aria-label={`Set live alert time for ${rem.name}`}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            scheduleReminder({
                              client_uid: `med-${rem.id}`,
                              category: 'medicine',
                              title: rem.name,
                              body: `${rem.timing} — ${l('दवा लेने का समय हो गया है।', 'Time to take your scheduled dosage.')}`,
                              schedule_kind: 'daily',
                              time_of_day: val,
                              meta: { remedyId: rem.id, timingLabel: rem.timing },
                            });
                            toast.success(l(`${rem.name} का अलर्ट ${val} पर सेट हुआ!`, `Live alert for ${rem.name} set to ${val}!`));
                          }}
                          className="px-2 py-1.5 rounded-xl border border-border-subtle bg-surface text-xs font-semibold text-primary"
                        />
                        <button
                          type="button"
                          onClick={openDrawer}
                          className="px-2.5 py-2 rounded-xl text-xs font-semibold bg-surface border border-border-subtle text-secondary hover:text-primary cursor-pointer"
                          title={l('सभी अलर्ट देखें', 'Manage all reminders')}
                        >
                          🔔
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleRemedy(rem.id)}
                          className={`px-4 py-2 rounded-xl text-xs font-bold min-h-[42px] shrink-0 cursor-pointer transition-colors ${
                            rem.completed
                              ? 'bg-tier-green-bg text-tier-green-text border border-tier-green-border'
                              : 'btn-primary'
                          }`}
                        >
                          {rem.completed ? l('पूर्ण ✓', 'Done ✓') : l('पूर्ण करें', 'Mark Done')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB CONTENT: FACILITIES & JAN AUSHADHI ── */}
        {activeTab === 'facilities' && (
          <div className="space-y-6">
            <NearbyFacilityFinder onClose={() => setActiveTab('overview')} />
            <JanAushadhiCard />
          </div>
        )}

        {/* ── TAB CONTENT: MOUNTAIN FIRST-AID ── */}
        {activeTab === 'firstaid' && (
          <div className="clean-card p-5 sm:p-6 space-y-4">
            <div className="border-b border-border-subtle pb-3">
              <h2 className="font-serif font-bold text-lg text-primary">
                {l('पहाड़ी आपातकालीन प्राथमिक चिकित्सा मार्गदर्शिका', 'Mountain Emergency First-Aid Guides')}
              </h2>
              <p className="text-xs text-secondary">
                {l('अस्पताल पहुंचने तक आवश्यक सुरक्षा कदम', 'Critical stabilization steps until clinical help arrives')}
              </p>
            </div>

            <div className="space-y-3">
              {firstAidGuides.map((guide, idx) => {
                const isOpen = openFirstAidIndex === idx;
                return (
                  <div key={guide.title} className="rounded-2xl border border-border-subtle overflow-hidden bg-surface">
                    <button
                      type="button"
                      onClick={() => setOpenFirstAidIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full text-left p-4 flex items-center justify-between gap-3 bg-surface-secondary/70 hover:bg-surface-secondary text-sm font-bold text-primary cursor-pointer min-h-[50px]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Bandage className="w-4 h-4 text-forest dark:text-sage shrink-0" />
                        <span>{guide.title}</span>
                      </span>
                      {isOpen ? <ChevronUp className="w-4 h-4 text-forest dark:text-sage" /> : <ChevronDown className="w-4 h-4 text-muted" />}
                    </button>
                    {isOpen && (
                      <div className="p-4 space-y-3 border-t border-border-subtle text-sm text-secondary leading-relaxed">
                        <p>{guide.content}</p>
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={isReadingFirstAid ? VolumeX : Volume2}
                          onClick={() => handleAudioGuide(guide.content, !isReadingFirstAid)}
                        >
                          {isReadingFirstAid ? l('आवाज़ रोकें', 'Stop Audio') : l('नियम सुनें (ऑडियो)', 'Listen Aloud')}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <SessionHistoryDrawer open={showHistoryDrawer} onClose={() => setShowHistoryDrawer(false)} />

      {selectedReferral && (
        <ReferralQRModal
          isOpen={!!selectedReferral}
          onClose={() => setSelectedReferral(null)}
          consultation={selectedReferral}
          patientName={activeFamilyMember?.name || user?.name}
        />
      )}

      <Dialog
        open={deleteModalConfig.isOpen}
        onOpenChange={(isOpen) => setDeleteModalConfig((prev) => ({ ...prev, isOpen }))}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{deleteModalConfig.title}</DialogTitle>
            <DialogDescription>{deleteModalConfig.message}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
              className="flex-1"
            >
              {l('रद्द करें', 'Cancel')}
            </Button>
            <Button
              variant="emergency"
              onClick={handleConfirmDeleteConsultation}
              className="flex-1"
            >
              {l('हटाएं', 'Delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
