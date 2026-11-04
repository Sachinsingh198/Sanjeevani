import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Mic, MessageSquare, Eye, Heart, Leaf, MapPin, Clock, ShieldCheck,
  PhoneCall, AlertCircle, Plus, CheckCircle2, ChevronRight,
  ShieldAlert, BookOpen, ChevronDown, ChevronUp, Sparkles, Navigation,
  Wind, Activity, HeartHandshake, ArrowRight, Stethoscope, Hospital,
  Volume2, VolumeX, Square, Home, FileText, Bandage, ArrowLeft, FileDown, Share2, RefreshCw, Printer,
  Bell, QrCode, Trash2, Pill, User
} from 'lucide-react';
import LiveVoiceRoom from '../components/LiveVoiceRoom';
import NearbyFacilityFinder from '../components/NearbyFacilityFinder';
import JanAushadhiCard from '../components/JanAushadhiCard';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MountainRidge from '../components/MountainRidge';
import SessionHistoryDrawer from '../components/SessionHistoryDrawer';
import SkeletonLoader from '../components/SkeletonLoader';
import ReferralQRModal from '../components/ReferralQRModal';
import ConfirmModal from '../components/ConfirmModal';
import FamilyProfileSelector from '../components/FamilyProfileSelector';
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
  const [activeTab, setActiveTab] = useState('hub'); // 'hub' | 'remedies' | 'history' | 'facilities' | 'firstaid'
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

  // Persistent Recent Consultations & Screenings
  const [recentConsultations] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_consultations');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { }
    return [
      { id: 1, date: '14 Oct 2026', symptom: 'Bukhar aur Gale me Kharash (Fever & Sore Throat)', tier: 'Green', status: 'Tulsi Adrak Kadha' },
      { id: 2, date: '11 Oct 2026', symptom: 'Kamar Dard aur Thakan (Joint & Back Pain)', tier: 'Green', status: 'Nirgundi Tel Malish' },
    ];
  });

  const [recentScreenings] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_screenings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { }
    return [];
  });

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
    if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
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
                body { font-family: sans-serif; padding: 24px; color: #202C3A; line-height: 1.5; }
                h1 { color: #315C4B; border-bottom: 2px solid #DDE7DD; padding-bottom: 8px; font-size: 20px; }
                .meta { margin: 12px 0; font-size: 13px; color: #566472; }
                .summary { background: #F7F6F0; padding: 16px; border-radius: 8px; margin: 16px 0; font-size: 14px; }
                .footer { margin-top: 32px; font-size: 11px; color: #8493A2; border-top: 1px solid #E9E5D9; padding-top: 8px; }
              </style>
            </head>
            <body>
              <h1>Sanjeevani 2.0 • Tele-Consultation Summary</h1>
              <div class="meta">
                <strong>Patient:</strong> ${activeFamilyMember?.name || user?.name || 'Friend'}<br/>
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

  const [tabNarrationEnabled, setTabNarrationEnabled] = useState(() => {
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
    { id: 'hub', label: l('मुख्य सेवा', 'Main Workspace', 'Mukhya Seva'), sub: l('डैशबोर्ड', 'Dashboard', 'Dashboard'), icon: Home },
    { id: 'remedies', label: l('दवा व काढ़ा', 'Remedies', 'Dawa Aur Kadha'), sub: l('दिनचर्या', 'Routine', 'Dincharya'), icon: Leaf, badge: `${toEnglishDigits(completedRemediesCount)}/${toEnglishDigits(remedies.length)}` },
    { id: 'history', label: l('पर्चा इतिहास', 'Records', 'Purana Parcha'), sub: l('रिकॉर्ड्स', 'History', 'Paramarsh Itihas'), icon: FileText, badge: `${toEnglishDigits(consultations.length)}` },
    { id: 'facilities', label: l('अस्पताल व केंद्र', 'Facilities', 'Paas Ke Kendra'), sub: l('निकटतम केंद्र', 'Nearby Care', 'Paas Ke Kendra'), icon: Hospital },
    { id: 'firstaid', label: l('प्राथमिक उपचार', 'First-Aid', 'Prathmik Upchar'), sub: l('आपातकालीन गाइड', 'Emergency Guide', 'Aapaatkaal Guide'), icon: Bandage },
  ];

  return (
    <div className="min-h-screen bg-mist text-primary transition-colors duration-200 relative overflow-hidden pb-20 safe-bottom-nav">

      {/* Live Voice Room Modal */}
      {showLiveRoom && <LiveVoiceRoom onClose={() => setShowLiveRoom(false)} />}

      {/* Subtle Mountain Silhouette */}
      <div className="absolute top-8 left-0 right-0 pointer-events-none opacity-20 dark:opacity-10 z-0">
        <MountainRidge tone="pine" className="w-full h-40 object-cover" />
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 relative z-10">

        {/* ── TOP USER BAR (Greeting & Settings) ─────────────────────── */}
        <div className="bg-surface rounded-2xl p-5 sm:p-6 border border-border-subtle shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-13 h-13 rounded-xl bg-sage-light text-sage flex items-center justify-center shrink-0">
              <SanjeevaniOrb state="idle" size={38} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sage flex items-center gap-1.5">
                  <Leaf className="w-3.5 h-3.5 text-gold-warm" />
                  {l('नागरिक स्वास्थ्य कार्यक्षेत्र', 'Citizen Health Workspace')}
                </span>
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-primary mt-0.5">
                {l('नमस्ते', 'Namaste')}, {activeFamilyMember?.name ? activeFamilyMember.name : (user?.name || l('आदरणीय मित्र', 'Friend'))} 🙏
              </h1>
              <p className="text-xs text-muted mt-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-gold-warm shrink-0" />
                <span>{user?.village || l('चमोली, उत्तराखंड', 'Chamoli, Uttarakhand')}</span>
              </p>
            </div>
          </div>

          {/* Comorbidity / Known Conditions Quick Selector */}
          <div className="flex flex-col md:items-end gap-2 border-t md:border-t-0 pt-3 md:pt-0 border-border-subtle">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest dark:text-sage">
              <ShieldCheck className="w-4 h-4 text-forest dark:text-sage" />
              <span>{l('स्वास्थ्य सुरक्षा प्रोफ़ाइल (Health Safeguards)', 'My Health Profile (Safeguards)')}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'BP / Hypertension', label: 'BP / Hypertension' },
                { id: 'Gastric Ulcer', label: l('पेट में छाला (Ulcer)', 'Gastric Ulcer') },
                { id: 'Pregnancy', label: l('गर्भावस्था', 'Pregnancy') },
                { id: 'Diabetes', label: l('मधुमेह (Diabetes)', 'Diabetes') },
              ].map((cond) => {
                const isChecked = knownConditions.includes(cond.id);
                return (
                  <button
                    key={cond.id}
                    type="button"
                    onClick={() => toggleCondition(cond.id)}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                      isChecked
                        ? 'bg-forest text-white shadow-xs'
                        : 'bg-surface-secondary text-secondary hover:text-primary hover:bg-black/5 dark:hover:bg-white/5 border border-border-subtle'
                    }`}
                  >
                    <span>{cond.label}</span>
                    <CheckCircle2 className={`w-4 h-4 ${isChecked ? 'opacity-100 text-white' : 'opacity-40'}`} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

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
                className={`flex-1 min-w-[75px] sm:min-w-[120px] py-2.5 px-2 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer min-h-[52px] ${
                  isActive
                    ? 'bg-forest text-white font-bold shadow-xs'
                    : 'text-secondary hover:text-primary hover:bg-surface-secondary'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5 mb-0.5" />
                  {tab.badge && (
                    <span className={`absolute -top-1.5 -right-3 text-[11px] font-bold px-1.5 py-0.2 rounded-full ${
                      isActive ? 'bg-white text-forest' : 'bg-surface-secondary text-forest dark:text-sage border border-border-subtle'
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
          <div className="space-y-6 animate-fadeIn">

            {/* ── PRIMARY HERO CONSULTATION CARD ("How can we help you today?") ── */}
            <div className="clean-card p-6 sm:p-8 border border-border-subtle shadow-card relative overflow-hidden space-y-6">
              <div className="max-w-2xl space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest dark:text-sage bg-surface-secondary px-3 py-1 rounded-full border border-border-subtle">
                  <span>🌿 {l('प्राथमिक स्वास्थ्य परामर्श', 'Primary Consultation')}</span>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden sm:inline text-secondary">{l('बोलकर या लिखकर बताएं', 'Voice or Text')}</span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-primary leading-tight">
                  {l('आज हम आपकी क्या सहायता कर सकते हैं?', 'How can we help you today?')}
                </h2>
                <p className="text-sm sm:text-base text-secondary leading-relaxed">
                  {l(
                    'अपनी भाषा में बोलें या लक्षण लिखकर बताएं। डॉ. संजीवनी तुरंत क्लिनिकल ट्रायज, सुरक्षित घरेलू आयुष उपचार और आवश्यकता पड़ने पर अस्पताल रेफरल प्रदान करती है।',
                    'Speak naturally or describe your symptoms. Dr. Sanjeevani provides instant clinical triage, verified AYUSH home remedies, and nearest hospital guidance.'
                  )}
                </p>
              </div>

              {/* Prominent Action Pair */}
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLiveRoom(true)}
                  className="btn-primary min-h-[52px] text-base sm:text-lg px-7 py-3.5 rounded-xl shadow-card flex items-center justify-center gap-3 cursor-pointer"
                >
                  <Mic className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
                  <span>{l('🎙️ संजीवनी से बोलकर बात करें', '🎙️ Speak to Sanjeevani')}</span>
                </button>

                <Link
                  to="/patient/chat"
                  className="btn-secondary min-h-[52px] text-base px-6 py-3.5 rounded-xl flex items-center justify-center gap-2.5"
                >
                  <MessageSquare className="w-5 h-5 text-forest dark:text-sage" />
                  <span>{l('अपने लक्षण लिखकर बताएं', 'Describe your symptoms')}</span>
                </Link>
              </div>
            </div>

            {/* ── HEALTHCARE SERVICES GRID (4 Clean Cards) ─────────────── */}
            <div>
              <h3 className="font-serif text-xl sm:text-2xl font-bold text-primary mb-3">
                {l('स्वास्थ्य सेवाएं', 'Healthcare Services')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                
                {/* 1. Health Screening */}
                <Link
                  to="/patient/screen"
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest dark:text-sage">
                      <Eye className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('नेत्र व स्वास्थ्य जांच', 'Health Screening')}
                      </h4>
                      <p className="text-sm text-secondary mt-1 leading-relaxed">
                        {l('पलक व आंख से एनीमिया और पीलिया की गैर-आक्रामक जांच।', 'Non-invasive ocular screening for anemia & jaundice.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-forest dark:text-sage">
                    <span>{l('जांच शुरू करें', 'Open screening')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </Link>

                {/* 2. My Health Records */}
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between text-left cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-gold-warm">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('स्वास्थ्य पर्चा व रिकॉर्ड्स', 'My Health Records')}
                      </h4>
                      <p className="text-sm text-secondary mt-1 leading-relaxed">
                        {l('पिछले परामर्श, डॉक्टर पर्चा और पीडीएफ डाउनलोड।', 'Past consultations, doctor prescriptions & PDF download.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-gold-warm">
                    <span>{l('पर्चा देखें', 'View records')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </button>

                {/* 3. Sanjeevani Saathi */}
                <Link
                  to="/mitra/saathi"
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-emergency">
                      <HeartHandshake className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('संजीवनी साथी', 'Sanjeevani Saathi')}
                      </h4>
                      <p className="text-sm text-secondary mt-1 leading-relaxed">
                        {l('बुजुर्गों के लिए स्नेही साथी, लोक-कहानियां व टेली-मानस।', 'Elderly companionship, Pahadi stories & mental support.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-emergency">
                    <span>{l('साथी से बात करें', 'Talk to Saathi')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </Link>

                {/* 4. Yoga & Meditation */}
                <Link
                  to="/mitra/wellness"
                  className="clean-card-interactive p-5 sm:p-6 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest dark:text-sage">
                      <Wind className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                        {l('आरोग्य योग व ध्यान', 'Yoga & Meditation')}
                      </h4>
                      <p className="text-sm text-secondary mt-1 leading-relaxed">
                        {l('वैदिक प्राणायाम श्वास पेसर और सिंगिंग बाउल ध्वनि।', 'Vedic breathwork pacer & Himalayan soundscapes.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border-subtle flex items-center text-sm font-bold text-forest dark:text-sage">
                    <span>{l('स्टूडियो खोलें', 'Open studio')}</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </Link>

              </div>
            </div>

            {/* ── 24/7 EMERGENCY ASSISTANCE SECTION ────────────────────── */}
            <div className="clean-card p-5 sm:p-6 border-2 border-emergency bg-emergency/10 shadow-card flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-center sm:text-left">
                <div className="w-14 h-14 rounded-xl bg-emergency text-white flex items-center justify-center shrink-0 shadow-xs">
                  <PhoneCall className="w-7 h-7 animate-pulse" />
                </div>
                <div>
                  <h4 className="font-serif font-bold text-lg sm:text-xl text-primary">
                    {l('आपातकालीन चिकित्सा सहायता (108 SOS)', 'Emergency Medical Assistance (108 SOS)')}
                  </h4>
                  <p className="text-xs sm:text-sm text-secondary font-medium mt-1">
                    {l('गंभीर लक्षण, सीने में दर्द या सांस की तकलीफ में बिना देरी 108 डायल करें', 'In acute distress, chest pain or breathlessness, call 108 immediately')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto justify-center">
                <a
                  href="tel:108"
                  className="btn-emergency min-h-[48px] text-base px-6 py-3 font-bold flex items-center justify-center gap-2 shadow-xs"
                >
                  <PhoneCall className="w-5 h-5 animate-pulse" />
                  <span>{l('🚨 108 एम्बुलेंस पर कॉल करें', 'Call 108 Ambulance')}</span>
                </a>
                <a
                  href="tel:104"
                  className="btn-secondary min-h-[48px] text-base px-5 py-3 font-bold flex items-center justify-center gap-2"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>{l('104 स्वास्थ्य सलाह', '104 Medical Advice')}</span>
                </a>
              </div>
            </div>

            {/* ── RECENT CONSULTATIONS & SCREENING SUMMARY ─────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left (7 cols): Recent Consultations */}
              <div className="lg:col-span-7 clean-card p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-border-subtle mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-surface-secondary text-sage flex items-center justify-center">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <h4 className="font-serif font-bold text-base text-primary">
                        {l('हाल के परामर्श', 'Recent Consultations')}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className="text-xs font-semibold text-sage hover:underline"
                    >
                      {l('सभी देखें', 'View all')}
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {consultations.length === 0 ? (
                      <div className="py-8 text-center text-xs text-muted border border-dashed border-border-subtle rounded-xl">
                        {l('कोई पूर्व परामर्श नहीं मिला। नया परामर्श शुरू करें।', 'No prior consultations found. Start a new session.')}
                      </div>
                    ) : (
                      consultations.slice(0, 3).map((item, idx) => (
                        <div
                          key={item.conversationId || idx}
                          className="p-3.5 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  item.tier === 'Red'
                                    ? 'bg-rose-soft text-white'
                                    : item.tier === 'Yellow'
                                      ? 'bg-gold-warm text-white'
                                      : 'bg-sage text-white'
                                }`}
                              >
                                {item.tier || 'Green'} Tier
                              </span>
                              <span className="text-[11px] text-muted">
                                {item.updatedAt ? formatDate(item.updatedAt, lang) : l('हाल ही में', 'Recent')}
                              </span>
                            </div>
                            <p className="font-semibold text-primary truncate">{item.summary || 'Clinical Consultation'}</p>
                          </div>
                          <Link
                            to={`/patient/chat?conv=${encodeURIComponent(item.conversationId)}`}
                            className="px-3 py-1.5 rounded-lg bg-surface border border-border-subtle text-sage hover:bg-surface-secondary font-semibold text-xs shrink-0 flex items-center gap-1 shadow-2xs"
                          >
                            <span>{l('खोलें', 'Open')}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Right (5 cols): Daily Remedies & Hill Advisory */}
              <div className="lg:col-span-5 space-y-4">
                
                {/* Remedies Quick Peek */}
                <div className="clean-card p-5">
                  <div className="flex items-center justify-between pb-3 border-b border-border-subtle mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-surface-secondary text-sage flex items-center justify-center">
                        <Leaf className="w-4 h-4" />
                      </div>
                      <h4 className="font-serif font-bold text-base text-primary">
                        {l('आज की घरेलू दिनचर्या', "Today's Remedies")}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('remedies')}
                      className="text-xs font-semibold text-sage hover:underline"
                    >
                      {l('शेड्यूल', 'Schedule')}
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    {remedies.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted border border-dashed border-border-subtle rounded-xl">
                        {l('आज के लिए कोई नुस्खा दर्ज नहीं है।', 'No remedies scheduled.')}
                      </div>
                    ) : (
                      remedies.slice(0, 3).map((r) => (
                        <div
                          key={r.id}
                          onClick={() => handleToggleRemedy(r.id)}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            r.completed
                              ? 'bg-sage-light/30 border-sage/20 text-muted line-through'
                              : 'bg-surface-secondary border-border-subtle text-primary'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-5 h-5 rounded-md flex items-center justify-center text-white text-[10px] ${r.completed ? 'bg-sage' : 'border border-border-strong bg-surface'}`}>
                              {r.completed && '✓'}
                            </div>
                            <span className="truncate font-medium">{r.name}</span>
                          </div>
                          <span className="text-[10px] text-muted shrink-0">{r.timing}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Hill Health Advisory */}
                <div className="bg-surface rounded-2xl p-5 border border-border-subtle shadow-card space-y-2">
                  <div className="flex items-center gap-2 text-gold-warm font-semibold text-xs">
                    <Wind className="w-4 h-4" />
                    <span>{l('पहाड़ी स्वास्थ्य सलाह', 'Hill Region Advisory')}</span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {advisory || l('चमोली व गोपेश्वर क्षेत्र में सुबह गुनगुना पानी और अदरक-तुलसी काढ़ा लें। ठंड में सीने व सिर को ढककर रखें।', 'In high altitudes, keep warm and hydrated. Take warm herbal decoctions for throat and chest warmth.')}
                  </p>
                </div>

              </div>
            </div>

          </div>
        )}

        {/* ── TAB 2: REMEDIES SCHEDULE (दवा व काढ़ा) ──────────────── */}
        {activeTab === 'remedies' && (
          <div className="bg-surface rounded-2xl p-6 sm:p-8 border border-border-subtle shadow-card space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-sage-light text-sage text-xs font-bold px-3 py-1 rounded-full mb-1 border border-sage/20">
                  <Leaf className="w-3.5 h-3.5" /> {l('आयुष दिनचर्या ट्रैकर', 'AYUSH Routine Tracker')}
                </div>
                <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary flex items-center gap-2">
                  <span>{l('दवा व काढ़ा समय सारणी', 'Remedy & Care Routine')}</span>
                  <button
                    type="button"
                    onClick={() => handleAudioGuide(l('यह आपकी दैनिक घरेलू औषधि और दवाइयों की समय सारणी है।', 'This is your daily home remedy and medicine schedule.'), true)}
                    className="p-1 text-sage"
                    title={l('ऑडियो सुनें', 'Listen to Audio')}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </h2>
                <p className="text-xs sm:text-sm text-muted">
                  {l('सुबह, दोपहर और रात के समय घरेलू नुस्खे व दवाइयां समय पर लें', 'Take your prescribed remedies and medicines on time')}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddRemedy(!showAddRemedy)}
                className="btn-primary text-xs py-2.5 px-4 rounded-xl self-start sm:self-center"
              >
                <Plus className="w-4 h-4" />
                <span>{l('नया नुस्खा जोड़ें', 'Add Remedy')}</span>
              </button>
            </div>

            {/* Add Remedy Drawer */}
            {showAddRemedy && (
              <form onSubmit={handleAddRemedy} className="p-5 bg-surface-secondary rounded-xl border border-border-subtle space-y-4 animate-fadeIn">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-primary mb-1.5 block">{l('औषधि का नाम *', 'Remedy / Medicine Name *')}</label>
                    <input
                      type="text"
                      value={newRemedyName}
                      onChange={(e) => setNewRemedyName(e.target.value)}
                      placeholder={l('जैसे: तुलसी अदरक काढ़ा या गिलोय', 'e.g. Tulsi Ginger Kadha or Giloy')}
                      className="w-full bg-surface"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-primary mb-1.5 block">{l('लेने का समय *', 'Timing *')}</label>
                    <select
                      value={newRemedyTiming}
                      onChange={(e) => setNewRemedyTiming(e.target.value)}
                      className="w-full bg-surface"
                    >
                      <option value="Subah">{l('सुबह', 'Morning')}</option>
                      <option value="Dophar">{l('दोपहर', 'Afternoon')}</option>
                      <option value="Raat">{l('रात', 'Night')}</option>
                      <option value="As Needed">{l('जरूरत पड़ने पर', 'As Needed')}</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <button type="submit" className="btn-primary text-xs py-2 px-4 rounded-xl">
                    {l('शेड्यूल में जोड़ें', 'Add to Schedule')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddRemedy(false)}
                    className="btn-secondary text-xs py-2 px-4 rounded-xl"
                  >
                    {l('रद्द करें', 'Cancel')}
                  </button>
                </div>
              </form>
            )}

            {/* Remedies Checklist */}
            <div className="space-y-3">
              {remedies.length === 0 ? (
                <div className="py-12 px-4 text-center flex flex-col items-center justify-center bg-surface-secondary rounded-xl border border-dashed border-border-subtle">
                  <div className="w-12 h-12 rounded-xl bg-surface border border-border-subtle text-sage flex items-center justify-center mb-3">
                    <Leaf className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif font-bold text-base text-primary mb-1">
                    {l('कोई सक्रिय शेड्यूल नहीं है', 'No Active Remedy Schedule')}
                  </h4>
                  <p className="text-xs text-muted max-w-sm mb-4 leading-relaxed">
                    {l('स्वास्थ्य दिनचर्या के लिए नया नुस्खा जोड़ें या परीक्षण हेतु नमूना लोड करें।', 'Add a new remedy for your daily health routine or load sample schedule.')}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowAddRemedy(true)}
                      className="btn-primary text-xs py-2 px-4"
                    >
                      <Plus className="w-3.5 h-3.5" /> {l('नुस्खा जोड़ें', 'Add Remedy')}
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadSampleRemedies}
                      className="btn-secondary text-xs py-2 px-4"
                    >
                      {l('नमूना शेड्यूल लोड करें', 'Load Sample Schedule')}
                    </button>
                  </div>
                </div>
              ) : (
                remedies.map((remedy) => (
                  <div
                    key={remedy.id}
                    onClick={() => handleToggleRemedy(remedy.id)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      remedy.completed
                        ? 'bg-sage-light/20 border-sage/20'
                        : 'bg-surface border-border-subtle hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                        remedy.completed ? 'bg-sage text-white' : 'border border-border-strong bg-surface-secondary'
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
                        className="p-2 rounded-lg text-sage hover:bg-surface-secondary transition-all"
                        title={l('रिमाइंडर सुनें', 'Play Voice Reminder')}
                      >
                        <Bell className="w-4 h-4" />
                      </button>
                      <span className={`text-[11px] font-bold px-3 py-1 rounded-md ${
                        remedy.completed ? 'bg-sage text-white' : 'bg-surface-secondary text-muted border border-border-subtle'
                      }`}>
                        {remedy.completed ? l('पूर्ण ✓', 'Completed ✓') : l('शेष', 'Pending')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ── TAB 3: CONSULTATION HISTORY (पर्चा इतिहास) ───────────── */}
        {activeTab === 'history' && (
          <div className="bg-surface rounded-2xl p-6 sm:p-8 border border-border-subtle shadow-card space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-sage-light text-sage text-xs font-bold px-3 py-1 rounded-full mb-1 border border-sage/20">
                  <FileText className="w-3.5 h-3.5" /> {l('पर्चा व रिपोर्ट', 'Consultation Records')}
                </div>
                <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary flex items-center gap-2">
                  <span>{l('परामर्श इतिहास', 'Consultation History')}</span>
                  <button
                    type="button"
                    onClick={() => handleAudioGuide(l('आपकी पिछली डॉक्टर बातचीत और पर्चे यहां दर्ज हैं। आप पर्चा डाउनलोड भी कर सकते हैं।', 'All past consultations and prescriptions are stored here.'), true)}
                    className="p-1 text-sage"
                    title={l('ऑडियो सुनें', 'Listen to Audio')}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </h2>
                <p className="text-xs sm:text-sm text-muted">
                  {l('डॉ. संजीवनी एआई द्वारा जारी पर्चा, ट्राइएज स्थिति एवं विवरण', 'Prescriptions and triage records from Dr. Sanjeevani AI')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={refreshConsultations}
                  disabled={isRefreshing}
                  className="btn-secondary text-xs py-2 px-3 rounded-xl"
                  title={l('ताज़ा करें', 'Refresh')}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-sage' : ''}`} />
                  <span>{isRefreshing ? l('ताज़ा हो रहा है...', 'Refreshing...') : l('ताज़ा करें', 'Refresh')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(true)}
                  className="btn-secondary text-xs py-2 px-3 rounded-xl"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{l('त्वरित सूची', 'Quick Drawer')}</span>
                </button>
                {consultations.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllConsultations}
                    className="btn-secondary text-xs py-2 px-3 rounded-xl text-rose-soft hover:border-rose-soft/40"
                    title={l('इतिहास साफ करें', 'Clear History')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{l('इतिहास साफ करें', 'Clear History')}</span>
                  </button>
                )}
                <Link
                  to="/mitra/chat"
                  className="btn-primary text-xs py-2 px-4 rounded-xl"
                >
                  <span>{l('नया परामर्श', 'New Consultation')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="space-y-4">
              {loadingConsultations ? (
                <SkeletonLoader variant="card" count={3} />
              ) : consultations.length === 0 ? (
                <div className="py-12 px-6 text-center flex flex-col items-center justify-center bg-surface-secondary rounded-xl border border-dashed border-border-subtle">
                  <div className="w-12 h-12 rounded-xl bg-surface border border-border-subtle text-sage flex items-center justify-center mb-3">
                    <FileText className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif font-bold text-base text-primary mb-1">
                    {l('कोई पुराना पर्चा नहीं मिला', 'No Consultation History')}
                  </h4>
                  <p className="text-xs text-muted max-w-sm mb-4 leading-relaxed">
                    {l('एआई डॉक्टर से अपने लक्षणों पर सलाह लें, या इंटरफेस देखने के लिए नमूना परामर्श लोड करें।', 'Consult the AI doctor about your symptoms or load sample records.')}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Link
                      to="/mitra/chat"
                      className="btn-primary text-xs py-2 px-4 rounded-xl"
                    >
                      <span>{l('नया परामर्श शुरू करें', 'Start Consultation')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={handleLoadSampleConsultations}
                      className="btn-secondary text-xs py-2 px-4 rounded-xl"
                    >
                      {l('नमूना परामर्श लोड करें', 'Load Sample Records')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {consultations.map((item, idx) => {
                    const isRed = item.tier === 'Red';
                    const isYellow = item.tier === 'Yellow';
                    const tierLabel = isRed
                      ? l('तत्काल अस्पताल', 'Urgent Hospital Referral')
                      : isYellow
                        ? l('आशा परामर्श', 'ASHA Consultation')
                        : l('घरेलू देखभाल', 'Self-Care Guidance');
                    const isDownloadingThis = downloadingId === item.conversationId;

                    return (
                      <div
                        key={item.conversationId || idx}
                        className="p-4 sm:p-5 rounded-xl bg-surface-secondary border border-border-subtle hover:border-border-strong transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-md text-white ${
                              isRed ? 'bg-rose-soft' : isYellow ? 'bg-gold-warm' : 'bg-sage'
                            }`}>
                              {tierLabel}
                            </span>
                            {String(item.conversationId).startsWith('demo-') && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-surface border border-border-subtle text-muted">
                                {l('नमूना डेटा', 'Sample')}
                              </span>
                            )}
                            <span className="text-xs text-muted">
                              {item.updatedAt ? formatDate(item.updatedAt, lang) : l('हाल ही में', 'Recent')}
                            </span>
                          </div>

                          <h4 className="font-serif font-bold text-base text-primary leading-snug">
                            {item.summary || l('डॉ. संजीवनी स्वास्थ्य परामर्श', 'Dr. Sanjeevani Health Consultation')}
                          </h4>

                          <p className="text-xs text-muted font-mono">
                            ID: {String(item.conversationId).slice(0, 18)}
                          </p>
                        </div>

                        {/* Action Toolbar */}
                        <div className="flex flex-wrap items-center gap-2 sm:self-center shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border-subtle">
                          <button
                            type="button"
                            onClick={(e) => handleDownloadParcha(item, e)}
                            disabled={isDownloadingThis}
                            className="btn-secondary text-xs py-2 px-3 rounded-lg"
                            title={l('पर्चा डाउनलोड करें', 'Download PDF')}
                          >
                            {isDownloadingThis ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-sage" />
                            ) : (
                              <FileDown className="w-3.5 h-3.5 text-rose-soft" />
                            )}
                            <span>{l('पर्चा (PDF)', 'PDF')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleShareParcha(item, e)}
                            className="btn-secondary text-xs py-2 px-2.5 rounded-lg"
                            title={l('शेयर करें', 'Share')}
                          >
                            <Share2 className="w-3.5 h-3.5 text-sage" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setSelectedReferral(item);
                            }}
                            className="btn-secondary text-xs py-2 px-3 rounded-lg text-gold-warm"
                            title={l('क्यूआर पास', 'QR Pass')}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>{l('क्यूआर', 'QR')}</span>
                          </button>

                          <Link
                            to={`/mitra/chat?conv=${encodeURIComponent(item.conversationId)}`}
                            onClick={() => setStoredConversationId(item.conversationId)}
                            className="btn-primary text-xs py-2 px-3 rounded-lg"
                          >
                            <span>{l('खोलें', 'Open')}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={(e) => handleDeleteConsultation(item.conversationId, e)}
                            className="btn-secondary text-xs py-2 px-2.5 rounded-lg text-rose-soft"
                            title={l('हटाएं', 'Delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── TAB 4: NEARBY FACILITIES & JAN AUSHADHI ─────────────── */}
        {activeTab === 'facilities' && (
          <div className="space-y-6 animate-fadeIn">
            <NearbyFacilityFinder onClose={() => setActiveTab('hub')} />
            <JanAushadhiCard />
          </div>
        )}

        {/* ── TAB 5: MOUNTAIN FIRST AID ───────────────────────────── */}
        {activeTab === 'firstaid' && (
          <div className="bg-surface rounded-2xl p-6 sm:p-8 border border-border-subtle shadow-card space-y-5 animate-fadeIn">
            <div className="border-b border-border-subtle pb-4">
              <div className="inline-flex items-center gap-1.5 bg-sage-light text-sage text-xs font-bold px-3 py-1 rounded-full mb-1 border border-sage/20">
                <ShieldCheck className="w-3.5 h-3.5" /> {l('जीवन रक्षक नियम', 'Life-Saving Guidelines')}
              </div>
              <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary flex items-center gap-2">
                <span>{l('पहाड़ी प्राथमिक उपचार', 'Mountain Emergency First-Aid')}</span>
                <button
                  type="button"
                  onClick={() => handleAudioGuide(l('पहाड़ में आपात स्थिति होने पर इन प्राथमिक उपचार नियमों को सुनें और अपनाएं।', 'Listen to and follow these emergency first-aid guidelines.'), true)}
                  className="p-1 text-sage"
                  title={l('ऑडियो सुनें', 'Listen to Audio')}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </h2>
              <p className="text-xs sm:text-sm text-muted">
                {l('अस्पताल पहुंचने तक जरूरी प्राथमिक सहायता', 'Critical first-aid support until medical help arrives')}
              </p>
            </div>

            <div className="space-y-3">
              {firstAidGuides.map((guide, idx) => {
                const isOpen = openFirstAidIndex === idx;
                return (
                  <div
                    key={idx}
                    className="border border-border-subtle rounded-xl overflow-hidden bg-surface"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFirstAidIndex(isOpen ? null : idx)}
                      className="w-full text-left p-4 flex items-center justify-between gap-3 bg-surface-secondary text-xs sm:text-sm font-bold text-primary cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2.5">
                        <Bandage className="w-4 h-4 text-sage shrink-0" />
                        <span>{guide.title}</span>
                      </span>
                      {isOpen ? <ChevronUp className="w-4 h-4 text-sage" /> : <ChevronDown className="w-4 h-4 text-muted" />}
                    </button>
                    {isOpen && (
                      <div className="p-4 bg-surface text-xs sm:text-sm text-muted leading-relaxed border-t border-border-subtle space-y-3 animate-fadeIn">
                        <p>{guide.content}</p>
                        <button
                          type="button"
                          onClick={() => handleAudioGuide(guide.audio || guide.content, true)}
                          className="btn-secondary text-xs py-1.5 px-3 rounded-lg"
                        >
                          <Volume2 className="w-3.5 h-3.5 text-sage" />
                          <span>{l('नियम सुनें (ऑडियो)', 'Listen to Guide (Audio)')}</span>
                        </button>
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

      {/* Referral QR Modal */}
      {selectedReferral && (
        <ReferralQRModal
          isOpen={!!selectedReferral}
          onClose={() => setSelectedReferral(null)}
          consultation={selectedReferral}
          patientName={activeFamilyMember?.name || user?.name}
        />
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteModalConfig.isOpen}
        onClose={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmDeleteConsultation}
        title={deleteModalConfig.title}
        message={deleteModalConfig.message}
        confirmText={l('हटाएं', 'Delete')}
        cancelText={l('रद्द करें', 'Cancel')}
        isDestructive={true}
      />
    </div>
  );
}
