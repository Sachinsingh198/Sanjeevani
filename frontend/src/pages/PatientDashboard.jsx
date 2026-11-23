import React, { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import CountUp from '../components/CountUp';
import { useAuth } from '../context/AuthContext';
import {
  Mic, MessageSquare, Eye, Heart, Leaf, MapPin, Clock, ShieldCheck,
  PhoneCall, Plus, CheckCircle2, ChevronRight,
  ChevronDown, ChevronUp, Sparkles, Navigation,
  Wind, Activity, HeartHandshake, ArrowRight, Hospital,
  Volume2, FileText, Bandage, FileDown, Share2, RefreshCw,
  Bell, QrCode, Trash2, Moon
} from 'lucide-react';
import LiveVoiceRoom from '../components/LiveVoiceRoom';
import NearbyFacilityFinder from '../components/NearbyFacilityFinder';
import JanAushadhiCard from '../components/JanAushadhiCard';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MountainRidge from '../components/MountainRidge';
import SessionHistoryDrawer from '../components/SessionHistoryDrawer';
import SkeletonLoader from '../components/SkeletonLoader';
import ReferralQRModal from '../components/ReferralQRModal';
import FamilyProfileSelector from '../components/FamilyProfileSelector';
import Button from '../design-system/primitives/Button';
import { Card } from '../design-system/primitives/Card';
import Badge from '../design-system/primitives/Badge';
import TierBadge from '../design-system/primitives/TierBadge';
import Dialog, {
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '../design-system/primitives/Dialog';
import { listSessions, deleteSession, clearSessionHistory } from '../lib/sessionStore';
import { getChatHistory, setStoredConversationId } from '../api/client';
import { downloadConsultationReport } from '../api/reportsClient';
import { speakCue, stopCue } from '../lib/audioSynthesizer';
import PageVoiceGuide from '../components/PageVoiceGuide';
import { useLanguage } from '../context/LanguageContext';
import toast from 'react-hot-toast';

const REMEDIES_STORAGE_KEY = 'sanjeevani_patient_remedies_v1';
const ADVISORY_STORAGE_KEY = 'sanjeevani_district_advisory';

const DEFAULT_REMEDIES = [
  { id: 'rem-1', name: 'Tulsi & Adrak Kadha', timing: 'Subah (Morning)', note: 'Drink warm after light breakfast for dry throat', completed: true },
  { id: 'rem-2', name: 'Steam Inhalation with Nilgiri / Pudina', timing: 'Dophar (Afternoon)', note: '5-7 mins deep breathing for airway congestion', completed: false },
  { id: 'rem-3', name: 'Haldi Doodh (Golden Milk) with Kali Mirch', timing: 'Raat (Night)', note: '1 cup warm milk with 1/2 tsp turmeric before sleep', completed: false },
];

export default function PatientDashboard() {
  const { user } = useAuth();
  const { lang, l, isHindi, isEnglish, toEnglishDigits, formatDate } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'hub';

  const setActiveTab = (tab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'hub') {
        next.delete('tab');
      } else {
        next.set('tab', tab);
      }
      return next;
    }, { replace: true });
  };

  const [showLiveRoom, setShowLiveRoom] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [openFirstAidIndex, setOpenFirstAidIndex] = useState(null);

  // Dynamic Consultation History
  const [consultations, setConsultations] = useState([]);
  const [loadingConsultations, setLoadingConsultations] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [selectedReferral, setSelectedReferral] = useState(null);
  const [activeFamilyMember, setActiveFamilyMember] = useState(null);
  const [deleteModalConfig, setDeleteModalConfig] = useState({
    isOpen: false,
    type: 'single',
    targetId: null,
    title: '',
    message: '',
  });

  // Persistent Known Conditions synced with Chat
  const [knownConditions, setKnownConditions] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_conditions');
      if (saved) return JSON.parse(saved);
      const kSaved = localStorage.getItem('sanjeevani_known_conditions');
      if (kSaved) return JSON.parse(kSaved);
    } catch { }
    return ['BP / Hypertension'];
  });

  const toggleCondition = (condition) => {
    setKnownConditions((prev) => {
      const next = prev.includes(condition)
        ? prev.filter((c) => c !== condition)
        : [...prev, condition];
      localStorage.setItem('sanjeevani_conditions', JSON.stringify(next));
      localStorage.setItem('sanjeevani_known_conditions', JSON.stringify(next));
      return next;
    });
    toast.success(l('स्वास्थ्य स्थिति अपडेट हुई! 🌿', 'Health condition updated! 🌿', 'Svasthya sthiti update hui! 🌿'));
  };

  // District Health Advisory
  const [advisory, setAdvisory] = useState('');

  // Daily Herbal & Medicine Schedule
  const [remedies, setRemedies] = useState(() => {
    try {
      const saved = localStorage.getItem(REMEDIES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [newRemedyName, setNewRemedyName] = useState('');
  const [newRemedyTiming, setNewRemedyTiming] = useState('Subah (Morning)');
  const [showAddRemedy, setShowAddRemedy] = useState(false);

  const handlePlayRemedyReminder = (remedy) => {
    const text = isEnglish
      ? `It is time to take your remedy: ${remedy.name}. Please take with warm water or as directed.`
      : isHindi
        ? `${remedy.name} लेने का समय हो गया है! कृपया गुनगुने पानी या निर्देशित मात्रा के साथ लें।`
        : `${remedy.name} lene ka samay ho gaya hai! Kripya gungune paani ya nirdeshit matra ke sath lein.`;
    speakCue(text, isEnglish ? 'en-IN' : 'hi-IN');
    toast.success(
      l(
        `दवा / नुस्खा स्मरण: ${remedy.name} 🔔`,
        `Remedy Reminder: ${remedy.name} 🔔`,
        `Dawa / Kadha Reminder: ${remedy.name} 🔔`
      ),
      { icon: '🌿' }
    );
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([100, 50, 100]);
  };

  const handleLoadSampleRemedies = () => {
    setRemedies(DEFAULT_REMEDIES);
    try {
      localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(DEFAULT_REMEDIES));
    } catch { }
    toast.success('Sample remedies schedule loaded! 🌿');
  };

  const handleLoadSampleConsultations = () => {
    setConsultations([
      { conversationId: 'demo-1', updatedAt: '2026-09-15T09:30:00.000Z', summary: 'Gale me kharash aur sookhi khasi (Dry Cough)', tier: 'Green' },
      { conversationId: 'demo-2', updatedAt: '2026-09-12T14:15:00.000Z', summary: 'Do din se bukhar aur thakan (Mild Fever)', tier: 'Yellow' },
    ]);
    toast.success('Sample consultation records loaded.');
  };

  const refreshConsultations = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const historyData = await getChatHistory();
      if (Array.isArray(historyData) && historyData.length > 0) {
        setConsultations(historyData.map((item) => ({
          conversationId: item.conversation_id,
          summary: item.summary,
          tier: item.tier,
          updatedAt: item.updated_at || item.created_at,
        })));
        toast.success(l('पर्चा इतिहास ताज़ा हो गया! 🔄', 'Prescription history refreshed! 🔄', 'Parcha itihas taaza ho gaya! 🔄'));
        setIsRefreshing(false);
        return;
      }
    } catch (err) {
      console.debug('Failed to fetch backend chat history, falling back to local storage:', err);
    }
    const stored = listSessions();
    setConsultations(stored || []);
    toast.success(l('इतिहास ताज़ा हो गया! 🔄', 'History refreshed! 🔄', 'Itihas taaza ho gaya! 🔄'));
    setIsRefreshing(false);
  }, [l]);

  const handleDeleteConsultation = (conversationId, e) => {
    e?.stopPropagation();
    e?.preventDefault();
    setDeleteModalConfig({
      isOpen: true,
      type: 'single',
      targetId: conversationId,
      title: l('परामर्श हटाएं', 'Delete Consultation', 'Paramarsh hatayein'),
      message: l('क्या आप इस परामर्श रिकॉर्ड को हटाना चाहते हैं?', 'Are you sure you want to delete this consultation record?', 'Kya aap is paramarsh record ko hatana chahte hain?'),
    });
  };

  const handleClearAllConsultations = () => {
    setDeleteModalConfig({
      isOpen: true,
      type: 'all',
      targetId: null,
      title: l('संपूर्ण इतिहास साफ करें', 'Clear All Consultation History', 'Itihas saaf karein'),
      message: l('क्या आप सभी परामर्श इतिहास हटाना चाहते हैं? यह वापस नहीं लाया जा सकता।', 'Are you sure you want to delete all consultation history? This cannot be undone.', 'Kya aap sabhi paramarsh itihas hatana chahte hain?'),
    });
  };

  const handleConfirmDeleteConsultation = async () => {
    if (deleteModalConfig.type === 'single') {
      const conversationId = deleteModalConfig.targetId;
      if (!conversationId) return;
      try {
        await deleteSession(conversationId, user?.id);
        setConsultations((prev) => prev.filter((c) => c.conversationId !== conversationId));
        toast.success(l('परामर्श इतिहास हटा दिया गया 🗑️', 'Consultation deleted 🗑️', 'Paramarsh itihas hata diya gaya 🗑️'));
      } catch (err) {
        console.warn('Failed to delete consultation:', err);
        toast.error(l('परामर्श हटाने में विफल', 'Failed to delete consultation', 'Paramarsh hatane mein vifal'));
      }
    } else if (deleteModalConfig.type === 'all') {
      try {
        await clearSessionHistory(user?.id);
        setConsultations([]);
        toast.success(l('संपूर्ण परामर्श इतिहास साफ कर दिया गया 🗑️', 'All consultation history cleared 🗑️', 'Sampoorn paramarsh itihas saaf kar diya gaya 🗑️'));
      } catch (err) {
        console.warn('Failed to clear consultations:', err);
        toast.error(l('इतिहास साफ करने में विफल', 'Failed to clear history', 'Itihas saaf karne mein vifal'));
      }
    }
    setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }));
  };

  const handleDownloadParcha = async (item, e) => {
    e?.stopPropagation();
    e?.preventDefault();
    setDownloadingId(item.conversationId);
    try {
      await downloadConsultationReport({
        conversationId: item.conversationId,
        tier: item.tier || 'Green',
        consultationSummary: item.summary || 'Consultation Summary',
        format: 'pdf',
      });
      toast.success(l('पर्चा (PDF) डाउनलोड हो गया! 📄', 'Prescription (PDF) downloaded! 📄', 'Parcha (PDF) download ho gaya! 📄'));
    } catch (err) {
      console.warn('Backend PDF download error, attempting browser printable parcha fallback:', err);
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Sanjeevani Health Summary</title>
              <style>
                body { font-family: sans-serif; padding: 24px; color: #1C2826; line-height: 1.5; }
                h1 { color: #1B4D3E; border-bottom: 2px solid #D8DDD8; padding-bottom: 8px; font-size: 20px; }
                .meta { margin: 12px 0; font-size: 13px; color: #4A5D57; }
                .summary { background: #F8F7F2; padding: 16px; border-radius: 8px; margin: 16px 0; font-size: 14px; }
                .footer { margin-top: 32px; font-size: 11px; color: #4A5D57; border-top: 1px solid #D8DDD8; padding-top: 8px; }
              </style>
            </head>
            <body>
              <h1>Sanjeevani 2.0 • Tele-Consultation Summary</h1>
              <div class="meta">
                <strong>Patient:</strong> ${activeFamilyMember?.name || user?.name || 'Citizen'}<br/>
                <strong>Date:</strong> ${item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : 'Recent'}<br/>
                <strong>Triage Tier:</strong> ${item.tier || 'Green'}
              </div>
              <div class="summary">
                <strong>Clinical Notes & Advice:</strong><br/>
                ${item.summary || 'General health consultation.'}
              </div>
              <div class="footer">
                Institute of Technology, Gopeshwar (Chamoli), Uttarakhand • Emergency Helpline: 108
              </div>
              <script>window.print();</script>
            </body>
          </html>
        `);
        printWindow.document.close();
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleShareParcha = (item, e) => {
    e?.stopPropagation();
    e?.preventDefault();
    const shareText = `*Sanjeevani Health Consultation*\nPatient: ${activeFamilyMember?.name || user?.name || 'Citizen'}\nDate: ${item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : 'Recent'}\nTriage Tier: ${item.tier || 'Green'}\n\nSummary:\n${item.summary || 'Consultation record'}\n\nEmergency Helpline: 108`;
    if (navigator.share) {
      navigator.share({
        title: isEnglish ? 'Sanjeevani Consultation Summary' : 'Sanjeevani Consultation Parcha',
        text: shareText,
        url: window.location.origin + '/mitra/chat',
      }).catch(() => { });
    } else {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      window.open(waUrl, '_blank');
    }
  };

  useEffect(() => {
    let active = true;

    async function loadConsultations() {
      setLoadingConsultations(true);
      try {
        const historyData = await getChatHistory();
        if (active && Array.isArray(historyData) && historyData.length > 0) {
          setConsultations(historyData.map((item) => ({
            conversationId: item.conversation_id,
            summary: item.summary,
            tier: item.tier,
            updatedAt: item.updated_at || item.created_at,
          })));
          setLoadingConsultations(false);
          return;
        }
      } catch (err) {
        console.debug('Failed to fetch backend chat history, falling back to local storage:', err);
      }

      if (active) {
        const stored = listSessions();
        if (stored.length > 0) {
          setConsultations(stored);
        } else {
          setConsultations([]);
        }
        setLoadingConsultations(false);
      }
    }

    loadConsultations();

    const storedAdvisory = localStorage.getItem(ADVISORY_STORAGE_KEY);
    if (storedAdvisory) {
      setAdvisory(storedAdvisory);
    }

    return () => { active = false; };
  }, []);

  const handleToggleRemedy = (id) => {
    setRemedies((prev) => {
      const updated = prev.map((r) => (r.id === id ? { ...r, completed: !r.completed } : r));
      localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
    toast.success(l('खुराक ट्रैकर अपडेट हुआ! 🌿', 'Dose tracker updated! 🌿', 'Dose tracker update ho gaya! 🌿'));
  };

  const handleAddRemedy = (e) => {
    e.preventDefault();
    if (!newRemedyName.trim()) return;
    const item = {
      id: `rem-${Date.now()}`,
      name: newRemedyName.trim(),
      timing: newRemedyTiming,
      note: 'Added from prescription / consultation advice',
      completed: false,
    };
    const updated = [...remedies, item];
    setRemedies(updated);
    localStorage.setItem(REMEDIES_STORAGE_KEY, JSON.stringify(updated));
    setNewRemedyName('');
    setShowAddRemedy(false);
    toast.success(l('नया नुस्खा दिनचर्या में जुड़ गया 🌿', 'New remedy added to schedule 🌿', 'Naya nuskha schedule mein jud gaya 🌿'));
  };

  const [tabNarrationEnabled] = useState(() => {
    return localStorage.getItem('sanjeevani_tab_narration') === 'true';
  });
  const [isSpeaking, setIsSpeaking] = useState(false);

  const handleAudioGuide = (text, force = false) => {
    if (!force && !tabNarrationEnabled) return;
    if (isSpeaking) {
      stopCue();
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    speakCue(text, isHindi ? 'hi-IN' : 'en-IN', {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  const firstAidGuides = [
    {
      title: l('उंचाई पर चक्कर या ठंड लगना (हाइपोथर्मिया)', 'High-Altitude Sickness & Hypothermia', 'Uunchai par chakkar ya thand lagna'),
      content: l(
        'चढ़ाई तुरंत रोकें। रोगी को ऊनी कंबल से गर्म और सूखा रखें। अदरक या गुड़ का गुनगुना पेय दें। यदि सांस लेने में कठिनाई हो या होंठ नीले पड़ने लगें (SpO2 < 90%), तो तुरंत 108 पर कॉल करें।',
        'Immediately halt ascent. Keep the patient warm and dry with woolen blankets. Sip warm liquids with ginger or jaggery. If breathing is labored or lips turn pale/blue (SpO2 < 90%), dial 108 for descent support immediately.',
        'Chadhai turant rokein. Mareez ko garam kambal odhayein. Adrak ya gud ka gunguna paani dein. Agar saans lene me takleef ho, toh turant 108 par call karein.'
      ),
      audio: 'Uunchai par chhatpatana ya thand lagne par chadhai turant rokein, garam kambal odhein aur 108 ko call karein.',
    },
    {
      title: l('दस्त और उल्टी में ओआरएस (ORS)', 'ORS Rehydration for Diarrhea & Vomiting', 'Dast aur ulti me ORS ghol'),
      content: l(
        '1 लीटर साफ या उबले पानी में 6 चम्मच चीनी और 1/2 चम्मच नमक मिलाएं। दिनभर छोटे-छोटे घूंट पिलाते रहें। शिशुओं को मां का दूध जारी रखें।',
        'Mix 1 liter of clean/boiled water with 6 level teaspoons of sugar and 1/2 level teaspoon of salt. Give small frequent sips throughout the day. Continue breast milk for infants.',
        '1 liter saaf uble paani me 6 chammach cheeni aur 1/2 chammach namak milayein. Din bhar thoda thoda pilate rahein.'
      ),
      audio: 'Dast ya ulti hone par ek liter uble paani me chhah chammach cheeni aur aadha chammach namak milakar piyen.',
    },
    {
      title: l('पहाड़ी रास्तों पर चोट और रक्तस्राव', 'Bleeding & Cuts on Mountain Terrain', 'Chot lagna aur khoon behna'),
      content: l(
        'साफ कपड़े से 5 मिनट तक बिना हटाए सीधा दबाव बनाएं। अंग को दिल के स्तर से ऊपर उठाएं। खून रुकने पर उबले पानी से धीरे-धीरे धोएं।',
        'Apply firm direct pressure with clean cloth for 5 full minutes without lifting. Elevate limb above heart level. Wash gently with boiled water once bleeding slows.',
        'Saaf kapde se 5 minute tak seedha dabaav banayein. Khoon rukne par gungune paani se saaf karein.'
      ),
      audio: 'Chot lagne par saaf kapde se paanch minute tak dabaav banaye rakhein.',
    },
  ];

  const completedRemediesCount = remedies.filter(r => r.completed).length;

  const tabs = [
    { id: 'hub', label: l('मुख्य सेवा', 'Main Workspace', 'Mukhya Seva'), sub: l('डैशबोर्ड', 'Dashboard', 'Dashboard'), icon: Hospital },
    { id: 'remedies', label: l('दवा व काढ़ा', 'Remedies', 'Dawa Aur Kadha'), sub: l('दिनचर्या', 'Routine', 'Dincharya'), icon: Leaf, badge: `${toEnglishDigits(completedRemediesCount)}/${toEnglishDigits(remedies.length)}` },
    { id: 'history', label: l('पर्चा इतिहास', 'Records', 'Purana Parcha'), sub: l('रिकॉर्ड्स', 'History', 'Paramarsh Itihas'), icon: FileText, badge: `${toEnglishDigits(consultations.length)}` },
    { id: 'facilities', label: l('अस्पताल व केंद्र', 'Facilities', 'Paas Ke Kendra'), sub: l('निकटतम केंद्र', 'Nearby Care', 'Paas Ke Kendra'), icon: MapPin },
    { id: 'firstaid', label: l('प्राथमिक उपचार', 'First-Aid', 'Prathmik Upchar'), sub: l('आपातकालीन गाइड', 'Emergency Guide', 'Aapaatkaal Guide'), icon: Bandage },
  ];

  return (
    <div className="min-h-screen bg-mist text-primary transition-colors duration-200 relative overflow-hidden pb-20 safe-bottom-nav">

      {/* Live Voice Room Modal */}
      {showLiveRoom && <LiveVoiceRoom onClose={() => setShowLiveRoom(false)} />}

      {/* Subtle Mountain Silhouette */}
      <div className="absolute top-8 left-0 right-0 pointer-events-none opacity-20 dark:opacity-10 z-0">
        <MountainRidge tone="pine" className="w-full h-44 object-cover" />
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 relative z-10">

        {/* ── TOP USER BAR (Greeting & Settings) ─────────────────────── */}
        <Card className="p-5 sm:p-6 border border-border-subtle shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-forest-subtle text-forest flex items-center justify-center shrink-0 shadow-2xs">
              <SanjeevaniOrb state="idle" size={42} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                  <Leaf className="w-3.5 h-3.5 text-gold-warm" />
                  {l('नागरिक स्वास्थ्य कार्यक्षेत्र', 'Citizen Health Workspace', 'Citizen Health Workspace')}
                </span>
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-primary mt-0.5">
                {l('नमस्ते', 'Namaste', 'Namaste')}, {activeFamilyMember?.name ? activeFamilyMember.name : (user?.name || l('आदरणीय मित्र', 'Friend', 'Mitra'))} 🙏
              </h1>
              <p className="text-xs text-muted mt-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-gold-warm shrink-0" />
                <span>{user?.village || l('चमोली, उत्तराखंड', 'Chamoli, Uttarakhand', 'Chamoli, Uttarakhand')}</span>
              </p>
            </div>
          </div>

          {/* Comorbidity / Known Conditions Quick Selector */}
          <div className="flex flex-col md:items-end gap-2 border-t md:border-t-0 pt-3 md:pt-0 border-border-subtle">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest">
              <ShieldCheck className="w-4 h-4 text-forest" />
              <span>{l('स्वास्थ्य सुरक्षा प्रोफ़ाइल (Health Safeguards)', 'My Health Profile (Safeguards)', 'Health Safeguards')}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'BP / Hypertension', label: 'BP / Hypertension' },
                { id: 'Gastric Ulcer', label: l('पेट में छाला (Ulcer)', 'Gastric Ulcer', 'Gastric Ulcer') },
                { id: 'Pregnancy', label: l('गर्भावस्था', 'Pregnancy', 'Garbhavastha') },
                { id: 'Diabetes', label: l('मधुमेह (Diabetes)', 'Diabetes', 'Diabetes') },
              ].map((cond) => {
                const isChecked = knownConditions.includes(cond.id);
                return (
                  <button
                    key={cond.id}
                    type="button"
                    onClick={() => toggleCondition(cond.id)}
                    className={`min-h-[48px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                      isChecked
                        ? 'bg-forest text-white shadow-xs'
                        : 'bg-surface-secondary text-primary hover:bg-forest-subtle border border-border-subtle'
                    }`}
                    aria-pressed={isChecked}
                  >
                    <span>{cond.label}</span>
                    <CheckCircle2 className={`w-4 h-4 ${isChecked ? 'opacity-100 text-white' : 'opacity-30'}`} />
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Family Member Profile Selector */}
        <FamilyProfileSelector onProfileChange={setActiveFamilyMember} />

        {/* Page Voice Guide */}
        <PageVoiceGuide pageKey="mitra" />

        {/* ── WORKSPACE TABS STRIP ───────────────────────────────────── */}
        <div className="clean-card p-1.5 border border-border-subtle shadow-card flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tabNarrationEnabled) {
                    handleAudioGuide(`${tab.label} khula`);
                  }
                }}
                className={`flex-1 min-w-[80px] sm:min-w-[130px] py-2.5 px-2 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer min-h-[52px] ${
                  isActive
                    ? 'bg-forest text-white font-bold shadow-xs'
                    : 'text-muted hover:text-primary hover:bg-surface-secondary'
                }`}
                aria-pressed={isActive}
              >
                <div className="relative">
                  <Icon className="w-5 h-5 mb-0.5" />
                  {tab.badge && (
                    <span className={`absolute -top-1.5 -right-3 text-[11px] font-bold px-1.5 py-0.2 rounded-full ${
                      isActive ? 'bg-white text-forest' : 'bg-surface-secondary text-forest border border-border-subtle'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-xs sm:text-sm font-bold tracking-tight text-center leading-tight mt-0.5">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── TAB 1: MAIN WORKSPACE (HUB) ───────────────────────────── */}
        {activeTab === 'hub' && (
          <div className="space-y-6">

            {/* ── 1. HEALTH SCORE & VITALS ── */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary">
                    {l('आपकी स्वास्थ्य स्थिति', 'Your Health Dashboard', 'Aapki Swasthya Sthiti')}
                  </h2>
                  <p className="text-xs sm:text-sm text-muted">
                    {l('आज आपकी सेहत का समग्र विवरण:', "Here's how you're doing today:", 'Aaj aapki sehat ka vivaran:')}
                  </p>
                </div>
                <Badge variant="sage" size="md">
                  {l('स्वस्थ स्थिति', 'Good Condition', 'Swasth Sthiti')}
                </Badge>
              </div>

              {/* Health Score Banner with Sparkline */}
              <Card className="p-5 sm:p-6 border border-border-subtle shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-forest-subtle text-forest flex items-center justify-center shrink-0 border border-forest/20 shadow-xs">
                    <Heart className="w-7 h-7 fill-forest" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">
                      {l('समग्र स्वास्थ्य स्कोर', 'Overall Health Score', 'Health Score')}
                    </span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="font-serif text-3xl sm:text-4xl font-bold text-primary">
                        <CountUp to={87} />
                      </span>
                      <span className="text-sm font-semibold text-muted">/100</span>
                      <span className="text-xs font-bold text-success flex items-center gap-0.5 ml-1">
                        ↑ +2 {l('अंक', 'pts', 'pts')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Gentle Sparkline Visualizer */}
                <div className="w-full md:w-64 h-12 flex items-end gap-1.5 px-2 py-1 bg-surface-secondary rounded-xl border border-border-subtle">
                  {[45, 52, 58, 65, 70, 78, 82, 80, 85, 87].map((val, idx) => (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className="w-full bg-forest rounded-t transition-all"
                        style={{ height: `${val}%`, opacity: 0.4 + (idx * 0.06) }}
                        title={`Day ${idx + 1}: ${val}`}
                      />
                    </div>
                  ))}
                </div>
              </Card>

              {/* 3 Vital Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Blood Pressure */}
                <Card className="p-4 sm:p-5 flex items-center gap-3.5 border border-border-subtle">
                  <div className="w-11 h-11 rounded-xl bg-gold-subtle text-gold-warm flex items-center justify-center shrink-0 border border-gold-warm/20">
                    <Activity className="w-5 h-5 text-gold-warm" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted uppercase tracking-wider">{l('रक्तचाप', 'Blood Pressure', 'Blood Pressure')}</p>
                    <p className="font-serif text-lg sm:text-xl font-bold text-primary">120/80</p>
                    <span className="text-xs font-semibold text-success">{l('सामान्य', 'Normal', 'Normal')}</span>
                  </div>
                </Card>

                {/* Sleep / Vitals */}
                <Card className="p-4 sm:p-5 flex items-center gap-3.5 border border-border-subtle">
                  <div className="w-11 h-11 rounded-xl bg-info/10 text-info flex items-center justify-center shrink-0 border border-info/20">
                    <Moon className="w-5 h-5 text-info" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted uppercase tracking-wider">{l('विश्राम व नींद', 'Sleep', 'Neend')}</p>
                    <p className="font-serif text-lg sm:text-xl font-bold text-primary">7h 30m</p>
                    <span className="text-xs font-semibold text-success">{l('उत्तम', 'Good', 'Uttam')}</span>
                  </div>
                </Card>

                {/* Activity / Vitals */}
                <Card className="p-4 sm:p-5 flex items-center gap-3.5 border border-border-subtle">
                  <div className="w-11 h-11 rounded-xl bg-forest-subtle text-forest flex items-center justify-center shrink-0 border border-forest/20">
                    <Leaf className="w-5 h-5 text-forest" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted uppercase tracking-wider">{l('दैनिक गतिविधि', 'Daily Movement', 'Activity')}</p>
                    <p className="font-serif text-lg sm:text-xl font-bold text-primary">
                      <CountUp to={6200} />
                    </p>
                    <span className="text-xs font-semibold text-success">{l('लक्ष्य अनुरूप', 'On Track', 'On Track')}</span>
                  </div>
                </Card>
              </div>

              {/* Next Scheduled Follow-up Banner */}
              <Card className="p-4 sm:p-5 border border-border-subtle shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-forest-subtle text-forest flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">
                      {l('आगामी स्वास्थ्य फॉलो-अप', 'Your Next Follow-up', 'Next Follow-up')}
                    </span>
                    <h4 className="font-serif text-base sm:text-lg font-bold text-primary">
                      {consultations.length > 0
                        ? `Consultation Follow-up • ${consultations[0].tier || 'Green'} Tier`
                        : 'Thu, 24 Apr • 10:00 AM • Community PHC'}
                    </h4>
                    <p className="text-xs text-muted">
                      {l('डॉक्टर परामर्श समीक्षा एवं काढ़ा खुराक जांच', 'Consultation review & dose checkup', 'Doctor paramarsh samiksha')}
                    </p>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setActiveTab('history')}
                  className="shrink-0"
                >
                  <span>{l('विवरण देखें', 'View Details', 'Details dekhein')}</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Card>
            </div>

            {/* ── 2. PRIMARY HERO CONSULTATION CARD ── */}
            <Card className="p-6 sm:p-8 border border-border-subtle shadow-card relative overflow-hidden space-y-6">
              <div className="max-w-2xl space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest bg-forest-subtle px-3 py-1 rounded-full border border-forest/20">
                  <span>🌿 {l('प्राथमिक स्वास्थ्य परामर्श', 'Primary Consultation', 'Prathmik Paramarsh')}</span>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden sm:inline text-muted">{l('बोलकर या लिखकर बताएं', 'Voice or Text', 'Bolkar ya likhkar')}</span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-primary leading-tight">
                  {l('आज हम आपकी क्या सहायता कर सकते हैं?', 'How can we help you today?', 'Aaj hum aapki kya sahayata karein?')}
                </h2>
                <p className="text-sm sm:text-base text-muted leading-relaxed">
                  {l(
                    'अपनी भाषा में बोलें या लक्षण लिखकर बताएं। डॉ. संजीवनी तुरंत क्लिनिकल ट्रायज, सुरक्षित घरेलू आयुष उपचार और आवश्यकता पड़ने पर अस्पताल रेफरल प्रदान करती है।',
                    'Speak naturally or describe your symptoms. Dr. Sanjeevani provides instant clinical triage, verified AYUSH home remedies, and nearest hospital guidance.',
                    'Apni boli mein bolein ya likhkar batayein. Dr. Sanjeevani turant triage aur AYUSH upchaar pradan karti hai.'
                  )}
                </p>
              </div>

              {/* Prominent Action Pair */}
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-4 pt-2">
                <Button
                  variant="voice-hero"
                  size="lg"
                  onClick={() => setShowLiveRoom(true)}
                  className="shadow-md"
                >
                  <Mic className="w-5 h-5 animate-pulse" />
                  <span>{l('🎙️ संजीवनी से बोलकर बात करें', '🎙️ Speak to Sanjeevani', '🎙️ Sanjeevani se bolkar baat karein')}</span>
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => window.location.href = '/mitra/chat'}
                  className="shadow-2xs"
                >
                  <MessageSquare className="w-5 h-5 text-forest" />
                  <span>{l('लक्षण लिखकर बताएं', 'Describe your symptoms', 'Llakshan likhkar batayein')}</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </Card>

            {/* ── BENTO HEALTHCARE SERVICES GRID (4 Clean Cards) ── */}
            <div>
              <h3 className="font-serif text-xl sm:text-2xl font-bold text-primary mb-3">
                {l('स्वास्थ्य सेवाएं', 'Healthcare Services', 'Swasthya Sevaayein')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                
                {/* 1. Health Screening */}
                <Link
                  to="/mitra/screen"
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between min-h-[160px]"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-info/10 text-info border border-info/20 flex items-center justify-center">
                      <Eye className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('नेत्र व स्वास्थ्य जांच', 'Health Screening', 'Health Screening')}
                      </h4>
                      <p className="text-sm text-muted mt-1 leading-relaxed">
                        {l('पलक व आंख से एनीमिया और पीलिया की गैर-आक्रामक जांच।', 'Non-invasive ocular screening for anemia & jaundice.', 'Anemia aur peeliya ki camera screening.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-forest">
                    <span>{l('जांच शुरू करें', 'Open screening', 'Jaanch karein')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </Link>

                {/* 2. My Health Records */}
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between text-left cursor-pointer min-h-[160px]"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-gold-subtle text-gold-warm border border-gold-warm/20 flex items-center justify-center">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('स्वास्थ्य पर्चा व रिकॉर्ड्स', 'My Health Records', 'Health Records')}
                      </h4>
                      <p className="text-sm text-muted mt-1 leading-relaxed">
                        {l('पिछले परामर्श, डॉक्टर पर्चा और पीडीएफ डाउनलोड।', 'Past consultations, doctor prescriptions & PDF download.', 'Parcha aur PDF download.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-gold-warm">
                    <span>{l('पर्चा देखें', 'View records', 'Records dekhein')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </button>

                {/* 3. Sanjeevani Saathi */}
                <Link
                  to="/mitra/saathi"
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between min-h-[160px]"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-forest-subtle text-forest border border-forest/20 flex items-center justify-center">
                      <HeartHandshake className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('संजीवनी साथी', 'Sanjeevani Saathi', 'Sanjeevani Saathi')}
                      </h4>
                      <p className="text-sm text-muted mt-1 leading-relaxed">
                        {l('बुजुर्गों के लिए स्नेही साथी, लोक-कहानियां व टेली-मानस।', 'Elderly companionship, Pahadi stories & mental support.', 'Buzurgon ke liye sneh-poorna saathi.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-forest">
                    <span>{l('साथी से बात करें', 'Talk to Saathi', 'Saathi se baat karein')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </Link>

                {/* 4. Yoga & Meditation */}
                <Link
                  to="/mitra/wellness"
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between min-h-[160px]"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-forest-subtle text-forest border border-forest/20 flex items-center justify-center">
                      <Wind className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('आरोग्य योग व ध्यान', 'Yoga & Meditation', 'Yoga & Meditation')}
                      </h4>
                      <p className="text-sm text-muted mt-1 leading-relaxed">
                        {l('वैदिक प्राणायाम श्वास पेसर और सिंगिंग बाउल ध्वनि।', 'Vedic breathwork pacer & Himalayan soundscapes.', 'Pranayama pacer aur dhyan.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-forest">
                    <span>{l('स्टूडियो खोलें', 'Open studio', 'Studio kholein')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </Link>

              </div>
            </div>

            {/* ── 24/7 EMERGENCY ASSISTANCE BANNER (108 SOS) ── */}
            <Card className="p-5 sm:p-6 border-2 border-emergency bg-emergency/10 shadow-card flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-center sm:text-left">
                <div className="w-14 h-14 rounded-2xl bg-emergency text-white flex items-center justify-center shrink-0 shadow-xs">
                  <PhoneCall className="w-7 h-7 animate-pulse" />
                </div>
                <div>
                  <h4 className="font-serif font-bold text-lg sm:text-xl text-primary">
                    {l('आपातकालीन चिकित्सा सहायता (108 SOS)', 'Emergency Medical Assistance (108 SOS)', 'Emergency Medical Help (108 SOS)')}
                  </h4>
                  <p className="text-xs sm:text-sm text-muted font-medium mt-1">
                    {l('गंभीर लक्षण, सीने में दर्द या सांस की तकलीफ में बिना देरी 108 डायल करें', 'In acute distress, chest pain or breathlessness, call 108 immediately', 'Gambhir lakshan hone par turant 108 dial karein')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto justify-center">
                <a
                  href="tel:108"
                  className="btn-emergency min-h-[48px] text-base px-6 py-3 font-bold flex items-center justify-center gap-2 shadow-xs"
                >
                  <PhoneCall className="w-5 h-5 animate-pulse" />
                  <span>{l('🚨 108 एम्बुलेंस पर कॉल करें', 'Call 108 Ambulance', '108 Ambulance call karein')}</span>
                </a>
                <a
                  href="tel:104"
                  className="btn-secondary min-h-[48px] text-base px-5 py-3 font-bold flex items-center justify-center gap-2"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>{l('104 स्वास्थ्य सलाह', '104 Medical Advice', '104 Medical advice')}</span>
                </a>
              </div>
            </Card>

            {/* ── RECENT CONSULTATIONS & SCREENING SUMMARY ─────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left (7 cols): Recent Consultations */}
              <Card className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-border-subtle mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-surface-secondary text-forest flex items-center justify-center">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <h4 className="font-serif font-bold text-base text-primary">
                        {l('हाल के परामर्श', 'Recent Consultations', 'Recent Consultations')}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className="text-xs font-semibold text-forest hover:underline cursor-pointer min-h-[36px] px-1"
                    >
                      {l('सभी देखें', 'View all', 'Sabhi dekhein')}
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {consultations.length === 0 ? (
                      <div className="py-8 text-center text-xs text-muted border border-dashed border-border-subtle rounded-xl">
                        {l('कोई पूर्व परामर्श नहीं मिला। नया परामर्श शुरू करें।', 'No prior consultations found. Start a new session.', 'Pehle ka koi consult nahi mila.')}
                      </div>
                    ) : (
                      consultations.slice(0, 3).map((item, idx) => (
                        <div
                          key={item.conversationId || idx}
                          className="p-3.5 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <TierBadge tier={item.tier || 'green'} size="sm" />
                              <span className="text-xs text-muted">
                                {item.updatedAt ? formatDate(item.updatedAt, lang) : l('हाल ही में', 'Recent', 'Recent')}
                              </span>
                            </div>
                            <p className="font-semibold text-primary truncate">{item.summary || 'Clinical Consultation'}</p>
                          </div>
                          <Link
                            to={`/mitra/chat?conv=${encodeURIComponent(item.conversationId)}`}
                            className="px-3 py-1.5 rounded-lg bg-surface border border-border-subtle text-forest hover:bg-surface-secondary font-semibold text-xs shrink-0 flex items-center gap-1 shadow-2xs min-h-[36px]"
                          >
                            <span>{l('खोलें', 'Open', 'Kholein')}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </Card>

              {/* Right (5 cols): Daily Remedies & Hill Advisory */}
              <div className="lg:col-span-5 space-y-4">
                
                {/* Remedies Quick Peek */}
                <Card className="p-5">
                  <div className="flex items-center justify-between pb-3 border-b border-border-subtle mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-surface-secondary text-forest flex items-center justify-center">
                        <Leaf className="w-4 h-4" />
                      </div>
                      <h4 className="font-serif font-bold text-base text-primary">
                        {l('आज की घरेलू दिनचर्या', "Today's Remedies", 'Aaj ki dincharya')}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('remedies')}
                      className="text-xs font-semibold text-forest hover:underline cursor-pointer min-h-[36px] px-1"
                    >
                      {l('शेड्यूल', 'Schedule', 'Schedule')}
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    {remedies.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted border border-dashed border-border-subtle rounded-xl">
                        {l('आज के लिए कोई नुस्खा दर्ज नहीं है।', 'No remedies scheduled.', 'Koi nuskha scheduled nahi.')}
                      </div>
                    ) : (
                      remedies.slice(0, 3).map((r) => (
                        <div
                          key={r.id}
                          onClick={() => handleToggleRemedy(r.id)}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-all min-h-[44px] ${
                            r.completed
                              ? 'bg-forest-subtle/50 border-forest/20 text-muted line-through'
                              : 'bg-surface-secondary border-border-subtle text-primary'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-5 h-5 rounded-md flex items-center justify-center text-white text-xs ${r.completed ? 'bg-forest' : 'border border-border-strong bg-surface'}`}>
                              {r.completed && '✓'}
                            </div>
                            <span className="truncate font-medium">{r.name}</span>
                          </div>
                          <span className="text-xs text-muted shrink-0">{r.timing}</span>
                        </div>
                      ))
                    )}
                  </div>
                </Card>

                {/* Hill Health Advisory */}
                <Card className="p-5 border border-border-subtle shadow-card space-y-2">
                  <div className="flex items-center gap-2 text-gold-warm font-semibold text-xs">
                    <Wind className="w-4 h-4" />
                    <span>{l('पहाड़ी स्वास्थ्य सलाह', 'Hill Region Advisory', 'Pahari swasthya salah')}</span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {advisory || l('चमोली व गोपेश्वर क्षेत्र में सुबह गुनगुना पानी और अदरक-तुलसी काढ़ा लें। ठंड में सीने व सिर को ढककर रखें।', 'In high altitudes, keep warm and hydrated. Take warm herbal decoctions for throat and chest warmth.', 'Chamoli kshetra mein garam paani aur kadha lein.')}
                  </p>
                </Card>

              </div>
            </div>

          </div>
        )}

        {/* ── TAB 2: REMEDIES SCHEDULE (दवा व काढ़ा) ──────────────── */}
        {activeTab === 'remedies' && (
          <Card className="p-6 sm:p-8 border border-border-subtle shadow-card space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-forest-subtle text-forest text-xs font-bold px-3 py-1 rounded-full mb-1 border border-forest/20">
                  <Leaf className="w-3.5 h-3.5" /> {l('आयुष दिनचर्या ट्रैकर', 'AYUSH Routine Tracker', 'AYUSH Routine Tracker')}
                </div>
                <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary flex items-center gap-2">
                  <span>{l('दवा व काढ़ा समय सारणी', 'Remedy & Care Routine', 'Dawa va kadha routine')}</span>
                  <button
                    type="button"
                    onClick={() => handleAudioGuide(l('यह आपकी दैनिक घरेलू औषधि और दवाइयों की समय सारणी है।', 'This is your daily home remedy and medicine schedule.', 'Yeh aapka daily schedule hai.'), true)}
                    className="p-1 text-forest min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                    title={l('ऑडियो सुनें', 'Listen to Audio', 'Audio sunein')}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </h2>
                <p className="text-xs sm:text-sm text-muted">
                  {l('सुबह, दोपहर और रात के समय घरेलू नुस्खे व दवाइयां समय पर लें', 'Take your prescribed remedies and medicines on time', 'Gharelu nuskhe aur dawa samay par lein')}
                </p>
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowAddRemedy(!showAddRemedy)}
                className="self-start sm:self-center"
              >
                <Plus className="w-4 h-4" />
                <span>{l('नया नुस्खा जोड़ें', 'Add Remedy', 'Nuskha jodein')}</span>
              </Button>
            </div>

            {/* Add Remedy Drawer */}
            {showAddRemedy && (
              <form onSubmit={handleAddRemedy} className="p-5 bg-surface-secondary rounded-2xl border border-border-subtle space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-primary mb-1.5 block">{l('औषधि का नाम *', 'Remedy / Medicine Name *', 'Dawa ka naam *')}</label>
                    <input
                      type="text"
                      value={newRemedyName}
                      onChange={(e) => setNewRemedyName(e.target.value)}
                      placeholder={l('जैसे: तुलसी अदरक काढ़ा या गिलोय', 'e.g. Tulsi Ginger Kadha or Giloy', 'Jaise Tulsi Kadha')}
                      className="w-full bg-surface border border-border-subtle rounded-xl px-4 py-2.5 text-sm min-h-[48px]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-primary mb-1.5 block">{l('लेने का समय *', 'Timing *', 'Samay *')}</label>
                    <select
                      value={newRemedyTiming}
                      onChange={(e) => setNewRemedyTiming(e.target.value)}
                      className="w-full bg-surface border border-border-subtle rounded-xl px-4 py-2.5 text-sm min-h-[48px]"
                    >
                      <option value="Subah (Morning)">{l('सुबह (Morning)', 'Morning')}</option>
                      <option value="Dophar (Afternoon)">{l('दोपहर (Afternoon)', 'Afternoon')}</option>
                      <option value="Raat (Night)">{l('रात (Night)', 'Night')}</option>
                      <option value="As Needed">{l('जरूरत पड़ने पर (As Needed)', 'As Needed')}</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <Button type="submit" variant="primary" size="sm">
                    {l('शेड्यूल में जोड़ें', 'Add to Schedule', 'Schedule mein jodein')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAddRemedy(false)}
                  >
                    {l('रद्द करें', 'Cancel', 'Cancel')}
                  </Button>
                </div>
              </form>
            )}

            {/* Remedies Checklist */}
            <div className="space-y-3">
              {remedies.length === 0 ? (
                <div className="py-12 px-4 text-center flex flex-col items-center justify-center bg-surface-secondary rounded-2xl border border-dashed border-border-subtle">
                  <div className="w-12 h-12 rounded-xl bg-surface border border-border-subtle text-forest flex items-center justify-center mb-3">
                    <Leaf className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif font-bold text-base text-primary mb-1">
                    {l('कोई सक्रिय शेड्यूल नहीं है', 'No Active Remedy Schedule', 'Koi active schedule nahi')}
                  </h4>
                  <p className="text-xs text-muted max-w-sm mb-4 leading-relaxed">
                    {l('स्वास्थ्य दिनचर्या के लिए नया नुस्खा जोड़ें या परीक्षण हेतु नमूना लोड करें।', 'Add a new remedy for your daily health routine or load sample schedule.', 'Naya nuskha jodein ya sample schedule load karein.')}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setShowAddRemedy(true)}
                    >
                      <Plus className="w-3.5 h-3.5" /> {l('नुस्खा जोड़ें', 'Add Remedy', 'Nuskha jodein')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleLoadSampleRemedies}
                    >
                      {l('नमूना शेड्यूल लोड करें', 'Load Sample Schedule', 'Sample load karein')}
                    </Button>
                  </div>
                </div>
              ) : (
                remedies.map((remedy) => (
                  <div
                    key={remedy.id}
                    onClick={() => handleToggleRemedy(remedy.id)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 min-h-[52px] ${
                      remedy.completed
                        ? 'bg-forest-subtle/50 border-forest/20'
                        : 'bg-surface border-border-subtle hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                        remedy.completed ? 'bg-forest text-white' : 'border border-border-strong bg-surface-secondary'
                      }`}>
                        {remedy.completed && <CheckCircle2 className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${remedy.completed ? 'line-through text-muted' : 'text-primary'}`}>
                          {remedy.name}
                        </p>
                        <p className="text-xs text-muted mt-0.5">{remedy.timing} • {remedy.note}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayRemedyReminder(remedy);
                        }}
                        className="p-2 rounded-lg text-forest hover:bg-surface-secondary transition-all min-h-[44px] min-w-[44px] flex items-center justify-center"
                        title={l('रिमाइंडर सुनें', 'Play Voice Reminder', 'Voice reminder sunein')}
                      >
                        <Bell className="w-4 h-4" />
                      </button>
                      <span className={`text-xs font-bold px-3 py-1 rounded-md ${
                        remedy.completed ? 'bg-forest text-white' : 'bg-surface-secondary text-muted border border-border-subtle'
                      }`}>
                        {remedy.completed ? l('पूर्ण ✓', 'Completed ✓', 'Poora ✓') : l('शेष', 'Pending', 'Shesh')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        )}

        {/* ── TAB 3: CONSULTATION HISTORY (पर्चा इतिहास) ───────────── */}
        {activeTab === 'history' && (
          <Card className="p-6 sm:p-8 border border-border-subtle shadow-card space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-forest-subtle text-forest text-xs font-bold px-3 py-1 rounded-full mb-1 border border-forest/20">
                  <FileText className="w-3.5 h-3.5" /> {l('पर्चा व रिपोर्ट', 'Consultation Records', 'Parcha & Report')}
                </div>
                <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary flex items-center gap-2">
                  <span>{l('परामर्श इतिहास', 'Consultation History', 'Paramarsh Itihas')}</span>
                  <button
                    type="button"
                    onClick={() => handleAudioGuide(l('आपकी पिछली डॉक्टर बातचीत और पर्चे यहां दर्ज हैं। आप पर्चा डाउनलोड भी कर सकते हैं।', 'All past consultations and prescriptions are stored here.', 'Aapki purani baat-cheet yahan darj hai.'), true)}
                    className="p-1 text-forest min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                    title={l('ऑडियो सुनें', 'Listen to Audio', 'Audio sunein')}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </h2>
                <p className="text-xs sm:text-sm text-muted">
                  {l('डॉ. संजीवनी एआई द्वारा जारी पर्चा, ट्राइएज स्थिति एवं विवरण', 'Prescriptions and triage records from Dr. Sanjeevani AI', 'Dr. Sanjeevani dwara parcha va vivaran')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={refreshConsultations}
                  disabled={isRefreshing}
                  title={l('ताज़ा करें', 'Refresh', 'Taaza karein')}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-forest' : ''}`} />
                  <span>{isRefreshing ? l('ताज़ा हो रहा है...', 'Refreshing...', 'Refreshing...') : l('ताज़ा करें', 'Refresh', 'Refresh')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowHistoryDrawer(true)}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{l('त्वरित सूची', 'Quick Drawer', 'Quick list')}</span>
                </Button>
                {consultations.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleClearAllConsultations}
                    className="text-emergency border-emergency/30 hover:bg-emergency/10"
                    title={l('इतिहास साफ करें', 'Clear History', 'Itihas saaf karein')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{l('इतिहास साफ करें', 'Clear History', 'Saaf karein')}</span>
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => window.location.href = '/mitra/chat'}
                >
                  <span>{l('नया परामर्श', 'New Consultation', 'Naya paramarsh')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-4">
              {loadingConsultations ? (
                <SkeletonLoader variant="card" count={3} />
              ) : consultations.length === 0 ? (
                <div className="py-12 px-6 text-center flex flex-col items-center justify-center bg-surface-secondary rounded-2xl border border-dashed border-border-subtle">
                  <div className="w-12 h-12 rounded-xl bg-surface border border-border-subtle text-forest flex items-center justify-center mb-3">
                    <FileText className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif font-bold text-base text-primary mb-1">
                    {l('कोई पुराना पर्चा नहीं मिला', 'No Consultation History', 'Koi purana parcha nahi mila')}
                  </h4>
                  <p className="text-xs text-muted max-w-sm mb-4 leading-relaxed">
                    {l('एआई डॉक्टर से अपने लक्षणों पर सलाह लें, या इंटरफेस देखने के लिए नमूना परामर्श लोड करें।', 'Consult the AI doctor about your symptoms or load sample records.', 'AI doctor se salaah lein ya sample load karein.')}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => window.location.href = '/mitra/chat'}
                    >
                      <span>{l('नया परामर्श शुरू करें', 'Start Consultation', 'Consult shuru karein')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleLoadSampleConsultations}
                    >
                      {l('नमूना परामर्श लोड करें', 'Load Sample Records', 'Sample load karein')}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {consultations.map((item, idx) => {
                    const isDownloadingThis = downloadingId === item.conversationId;

                    return (
                      <div
                        key={item.conversationId || idx}
                        className="p-4 sm:p-5 rounded-2xl bg-surface-secondary border border-border-subtle hover:border-border-strong transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <TierBadge tier={item.tier || 'green'} size="sm" />
                            {String(item.conversationId).startsWith('demo-') && (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-surface border border-border-subtle text-muted">
                                {l('नमूना डेटा', 'Sample', 'Sample')}
                              </span>
                            )}
                            <span className="text-xs text-muted">
                              {item.updatedAt ? formatDate(item.updatedAt, lang) : l('हाल ही में', 'Recent', 'Recent')}
                            </span>
                          </div>

                          <h4 className="font-serif font-bold text-base text-primary leading-snug">
                            {item.summary || l('डॉ. संजीवनी स्वास्थ्य परामर्श', 'Dr. Sanjeevani Health Consultation', 'Dr. Sanjeevani Health Consultation')}
                          </h4>

                          <p className="text-xs text-muted font-mono">
                            ID: {String(item.conversationId).slice(0, 18)}
                          </p>
                        </div>

                        {/* Action Toolbar */}
                        <div className="flex flex-wrap items-center gap-2 sm:self-center shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border-subtle">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => handleDownloadParcha(item, e)}
                            disabled={isDownloadingThis}
                            title={l('पर्चा डाउनलोड करें', 'Download PDF', 'PDF download')}
                          >
                            {isDownloadingThis ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-forest" />
                            ) : (
                              <FileDown className="w-3.5 h-3.5 text-emergency" />
                            )}
                            <span>{l('पर्चा (PDF)', 'PDF', 'PDF')}</span>
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => handleShareParcha(item, e)}
                            title={l('शेयर करें', 'Share', 'Share')}
                          >
                            <Share2 className="w-3.5 h-3.5 text-forest" />
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setSelectedReferral(item);
                            }}
                            className="text-gold-warm"
                            title={l('क्यूआर पास', 'QR Pass', 'QR Pass')}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>{l('क्यूआर', 'QR', 'QR')}</span>
                          </Button>

                          <Link
                            to={`/mitra/chat?conv=${encodeURIComponent(item.conversationId)}`}
                            onClick={() => setStoredConversationId(item.conversationId)}
                            className="btn-primary text-xs py-2 px-3 rounded-lg"
                          >
                            <span>{l('खोलें', 'Open', 'Kholein')}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => handleDeleteConsultation(item.conversationId, e)}
                            className="text-emergency hover:bg-emergency/10"
                            title={l('हटाएं', 'Delete', 'Hatayein')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* ── TAB 4: NEARBY FACILITIES & JAN AUSHADHI ─────────────── */}
        {activeTab === 'facilities' && (
          <div className="space-y-6">
            <NearbyFacilityFinder onClose={() => setActiveTab('hub')} />
            <JanAushadhiCard />
          </div>
        )}

        {/* ── TAB 5: MOUNTAIN FIRST AID ───────────────────────────── */}
        {activeTab === 'firstaid' && (
          <Card className="p-6 sm:p-8 border border-border-subtle shadow-card space-y-5">
            <div className="border-b border-border-subtle pb-4">
              <div className="inline-flex items-center gap-1.5 bg-forest-subtle text-forest text-xs font-bold px-3 py-1 rounded-full mb-1 border border-forest/20">
                <ShieldCheck className="w-3.5 h-3.5" /> {l('जीवन रक्षक नियम', 'Life-Saving Guidelines', 'Life-Saving Guidelines')}
              </div>
              <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary flex items-center gap-2">
                <span>{l('पहाड़ी प्राथमिक उपचार', 'Mountain Emergency First-Aid', 'Pahari First-Aid')}</span>
                <button
                  type="button"
                  onClick={() => handleAudioGuide(l('पहाड़ में आपात स्थिति होने पर इन प्राथमिक उपचार नियमों को सुनें और अपनाएं।', 'Listen to and follow these emergency first-aid guidelines.', 'First aid niyam sunein.'), true)}
                  className="p-1 text-forest min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                  title={l('ऑडियो सुनें', 'Listen to Audio', 'Audio sunein')}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </h2>
              <p className="text-xs sm:text-sm text-muted">
                {l('अस्पताल पहुंचने तक जरूरी प्राथमिक सहायता', 'Critical first-aid support until medical help arrives', 'Zaroori prathmik sahayata')}
              </p>
            </div>

            <div className="space-y-3">
              {firstAidGuides.map((guide, idx) => {
                const isOpen = openFirstAidIndex === idx;
                return (
                  <div
                    key={idx}
                    className="border border-border-subtle rounded-2xl overflow-hidden bg-surface"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFirstAidIndex(isOpen ? null : idx)}
                      className="w-full text-left p-4 flex items-center justify-between gap-3 bg-surface-secondary text-xs sm:text-sm font-bold text-primary cursor-pointer hover:bg-forest-subtle/50 min-h-[48px]"
                      aria-expanded={isOpen}
                    >
                      <span className="flex items-center gap-2.5">
                        <Bandage className="w-4 h-4 text-forest shrink-0" />
                        <span>{guide.title}</span>
                      </span>
                      {isOpen ? <ChevronUp className="w-4 h-4 text-forest" /> : <ChevronDown className="w-4 h-4 text-muted" />}
                    </button>
                    {isOpen && (
                      <div className="p-4 bg-surface text-xs sm:text-sm text-muted leading-relaxed border-t border-border-subtle space-y-3">
                        <p>{guide.content}</p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAudioGuide(guide.audio || guide.content, true)}
                        >
                          <Volume2 className="w-3.5 h-3.5 text-forest" />
                          <span>{l('नियम सुनें (ऑडियो)', 'Listen to Guide (Audio)', 'Guide sunein')}</span>
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

      </div>

      <SessionHistoryDrawer open={showHistoryDrawer} onClose={() => setShowHistoryDrawer(false)} />

      {/* Referral QR Modal */}
      {selectedReferral && (
        <ReferralQRModal
          isOpen={!!selectedReferral}
          onClose={() => setSelectedReferral(null)}
          consultation={selectedReferral}
          patientName={activeFamilyMember?.name || user?.name}
        />
      )}

      {/* Confirmation Dialog */}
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
              variant="outline"
              onClick={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
              className="flex-1"
            >
              {l('रद्द करें', 'Cancel', 'Cancel')}
            </Button>
            <Button
              variant="emergency"
              onClick={handleConfirmDeleteConsultation}
              className="flex-1"
            >
              {l('हटाएं', 'Delete', 'Hatayein')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
