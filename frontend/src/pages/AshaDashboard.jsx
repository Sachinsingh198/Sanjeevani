import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useEmergency } from '../context/EmergencyContext';
import FollowUpPanel from '../components/FollowUpPanel';
import SkeletonLoader from '../components/SkeletonLoader';
import CountUp from '../components/CountUp';
import {
  Users, WifiOff, RefreshCw, Plus, CheckCircle, Clock, MapPin,
  UserPlus, Leaf, PhoneCall, AlertTriangle, Search, Filter,
  Activity, Thermometer, Heart, ShieldAlert, Copy, Check, ChevronDown, CheckCircle2,
  User, Bell, Stethoscope, LayoutGrid
} from 'lucide-react';
import toast from 'react-hot-toast';
import { checkBackendHealth, syncAshaBatch } from '../api/client';
import PageVoiceGuide from '../components/PageVoiceGuide';
import BackButton from '../components/BackButton';

const QUEUE_STORAGE_KEY = 'sanjeevani_asha_queue';
const API_BASE = (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL)) || 'http://localhost:8000';

const DEFAULT_PATIENTS = [
  { id: 'REC-101', name: 'Sunita Devi', village: 'Mandal, Chamoli', tier: 'Green', symptom: 'Dry Cough (Hill Cold)', vitals: { spo2: '97', temp: '98.6', pulse: '74' }, synced: true, followedUp: true },
  { id: 'REC-102', name: 'Birendra Rawat', village: 'Gopeshwar Ward 3', tier: 'Yellow', symptom: 'Fever 4 days with mild dehydration', vitals: { spo2: '94', temp: '101.4', pulse: '88' }, synced: true, followedUp: false },
  { id: 'REC-103', name: 'Manorama Negi', village: 'Joshimath Outskirts', tier: 'Red', symptom: 'Acute chest tightness & hypoxia (Needs 108 Referral)', vitals: { spo2: '88', temp: '99.0', pulse: '110' }, synced: true, followedUp: false },
  { id: 'REC-104', name: 'Deepak Joshi', village: 'Pipalkoti', tier: 'Yellow', symptom: 'Severe abdominal pain & persistent vomiting', vitals: { spo2: '96', temp: '100.2', pulse: '92' }, synced: true, followedUp: false },
];

export default function AshaDashboard() {
  const { user } = useAuth();
  const { l, isHindi, toEnglishDigits } = useLanguage();
  const { reducedMotion } = useTheme();
  const { openEmergencyModal } = useEmergency();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get('tab') || 'overview';
  const setActiveSection = (tab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'overview') next.delete('tab');
      else next.set('tab', tab);
      return next;
    }, { replace: true });
  };

  const [offlineQueue, setOfflineQueue] = useState(() => {
    try {
      const saved = localStorage.getItem(QUEUE_STORAGE_KEY) || localStorage.getItem('sanjeevani_asha_queue_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_PATIENTS;
    } catch {
      return DEFAULT_PATIENTS;
    }
  });

  const [alerts, setAlerts] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSosCard, setShowSosCard] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [copiedSos, setCopiedSos] = useState(false);

  const patientIntakeSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(2, l('कृपया मरीज़ का नाम लिखें (कम से कम 2 अक्षर)।', 'Please enter patient name (at least 2 characters).')),
        village: z.string().trim().optional(),
        tier: z.enum(['Green', 'Yellow', 'Red']).default('Green'),
        spo2: z
          .string()
          .trim()
          .refine((val) => !val || (!Number.isNaN(Number(val)) && Number(val) >= 50 && Number(val) <= 100), l('SpO2 50 से 100 के बीच होना चाहिए।', 'SpO2 must be between 50 and 100%')),
        temp: z
          .string()
          .trim()
          .refine((val) => !val || (!Number.isNaN(Number(val)) && Number(val) >= 90 && Number(val) <= 108), l('तापमान 90 से 108°F के बीच होना चाहिए।', 'Temp must be between 90 and 108°F')),
        pulse: z
          .string()
          .trim()
          .refine((val) => !val || (!Number.isNaN(Number(val)) && Number(val) >= 30 && Number(val) <= 220), l('नाड़ी 30 से 220 bpm के बीच होनी चाहिए।', 'Pulse must be between 30 and 220 bpm')),
        symptom: z
          .string()
          .trim()
          .min(3, l('कृपया मुख्य लक्षण लिखें।', 'Please describe chief complaint or symptoms.')),
      }),
    [l]
  );

  const {
    register: registerPatient,
    handleSubmit: handlePatientRhfSubmit,
    watch: watchPatient,
    setValue: setPatientValue,
    reset: resetPatientForm,
    formState: { errors: patientErrors },
  } = useForm({
    resolver: zodResolver(patientIntakeSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      village: '',
      symptom: '',
      tier: 'Green',
      spo2: '',
      temp: '',
      pulse: '',
    },
  });

  const watchedTier = watchPatient('tier') || 'Green';
  const watchedSpo2 = watchPatient('spo2') || '';
  const watchedTemp = watchPatient('temp') || '';
  const watchedPulse = watchPatient('pulse') || '';
  const watchedSymptom = watchPatient('symptom') || '';

  useEffect(() => {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(offlineQueue));
    } catch (e) {
      console.warn('Failed to save ASHA offline queue', e);
    }
  }, [offlineQueue]);

  const handleSyncAllRef = useRef(null);

  // Auto-replay queued encounters when connection is restored
  useEffect(() => {
    const handleOnlineAutoSync = () => {
      const pending = offlineQueue.filter((p) => !p.synced);
      if (pending.length > 0) {
        toast('Network wapas aa gaya. Records sync ho rahe hain...', { icon: '🌐' });
        handleSyncAllRef.current?.();
      }
    };
    window.addEventListener('online', handleOnlineAutoSync);
    return () => window.removeEventListener('online', handleOnlineAutoSync);
  }, [offlineQueue]);

  const fetchAlerts = useCallback(async () => {
    try {
      const token = localStorage.getItem('sanjeevani_token') || localStorage.getItem('sanjeevani_access_token');
      if (!token) return;
      const res = await axios.get(`${API_BASE}/asha/alerts`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      });
      const list = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.alerts)
        ? res.data.alerts
        : [];
      setAlerts(list);
    } catch { }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 15000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  const handleAcknowledgeAlert = async (alertId) => {
    const prev = [...alerts];
    setAlerts(cur => cur.map(a => a.id === alertId ? { ...a, acknowledged: true } : a));
    try {
      const token = localStorage.getItem('sanjeevani_token') || localStorage.getItem('sanjeevani_access_token');
      await axios.post(`${API_BASE}/asha/alerts/${alertId}/acknowledge`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Emergency alert marked as handled. 108 dispatch noted. 🚑');
    } catch (err) {
      setAlerts(prev);
      toast.error('Could not acknowledge alert. State restored.');
    }
  };

  const handleLoadSamplePatients = () => {
    setOfflineQueue(DEFAULT_PATIENTS);
    toast.success('Sample patient records loaded for demonstration.');
  };

  const handleSyncAll = async () => {
    if (!navigator.onLine) {
      toast.error('Internet ya server uplabdh nahi hai. Record surakshit hain, network aane par sync karein');
      return;
    }

    setIsSyncing(true);
    try {
      const isOnline = await checkBackendHealth();
      if (!isOnline) {
        toast.error('Internet ya server uplabdh nahi hai. Record surakshit hain, network aane par sync karein');
        return;
      }

      const pending = offlineQueue.filter((p) => !p.synced);
      if (pending.length === 0) {
        toast.success('Koi pending record nahi hai.');
        return;
      }

      const res = await syncAshaBatch(pending);
      const syncedIds = new Set(res.ids || []);
      setOfflineQueue((prev) =>
        prev.map((p) => (syncedIds.has(p.id) ? { ...p, synced: true } : p))
      );
      toast.success(`${res.synced_count || pending.length} records PHC server par safalta-poorvak sync ho gaye! ✨`);
    } catch (err) {
      console.error('[ASHA Sync Error]:', err);
      toast.error('Sync asafal raha. Kripya dobara prayas karein.');
    } finally {
      setIsSyncing(false);
    }
  };
  handleSyncAllRef.current = handleSyncAll;

  const handleMarkFollowedUp = (patientId) => {
    setOfflineQueue((prev) =>
      prev.map((p) => (p.id === patientId ? { ...p, followedUp: true } : p))
    );
    toast.success('Patient check-in recorded as complete! ✨');
  };

  const updateVitalsAndAutoTier = (field, value) => {
    setPatientValue(field, value, { shouldValidate: true, shouldTouch: true });
    const nextSpo2 = field === 'spo2' ? value : watchedSpo2;
    const nextTemp = field === 'temp' ? value : watchedTemp;
    const spo2Num = parseFloat(nextSpo2);
    const tempNum = parseFloat(nextTemp);

    let suggestedTier = 'Green';
    if ((spo2Num && spo2Num < 90) || (tempNum && tempNum >= 103)) {
      suggestedTier = 'Red';
    } else if ((spo2Num && spo2Num < 95) || (tempNum && tempNum >= 100)) {
      suggestedTier = 'Yellow';
    }
    setPatientValue('tier', suggestedTier);
  };

  const classifyEncounterTier = (symptomText = '', spo2 = '', temp = '', selectedTier = 'Green') => {
    const text = (symptomText || '').toLowerCase();
    const spo2Num = parseFloat(spo2);
    const tempNum = parseFloat(temp);

    // Red urgency keywords or critical vitals
    const redKeywords = [
      'chest pain', 'breathing distress', 'saans', 'unconscious', 'behosh',
      'heavy bleeding', 'khoon behna', 'hypoxia', 'seene me dard', 'heart'
    ];
    if (redKeywords.some((k) => text.includes(k)) || (spo2Num && spo2Num < 90) || (tempNum && tempNum >= 103)) {
      return 'Red';
    }

    // Yellow urgency keywords or warning vitals
    const yellowKeywords = [
      '3+ din', '3 din', '4 din', 'din se bukhar', 'severe pain', 'tez dard',
      'dehydration', 'vomiting', 'ulti', 'chakkar'
    ];
    if (yellowKeywords.some((k) => text.includes(k)) || (spo2Num && spo2Num < 95) || (tempNum && tempNum >= 100)) {
      return 'Yellow';
    }

    return selectedTier || 'Green';
  };

  const onAddPatientSubmit = (values) => {
    const classifiedTier = classifyEncounterTier(values.symptom, values.spo2, values.temp, values.tier);
    const newRecord = {
      id: `REC-${100 + offlineQueue.length + 1}`,
      name: values.name.trim(),
      village: (values.village || '').trim() || user?.village || 'Local Ward',
      tier: classifiedTier,
      symptom: values.symptom.trim(),
      vitals: {
        spo2: values.spo2 || '--',
        temp: values.temp || '--',
        pulse: values.pulse || '--',
      },
      synced: false,
      followedUp: false,
    };

    setOfflineQueue((prev) => [newRecord, ...prev]);
    toast.success(`${values.name} ka record darz hua (Tier ${newRecord.tier})`);
    resetPatientForm();
    setShowAddForm(false);
  };

  const pendingCount = offlineQueue.filter((p) => !p.synced).length;
  const priorityCount = offlineQueue.filter((p) => p.tier === 'Red' || p.tier === 'Yellow').length;

  const filteredPatients = useMemo(() => {
    return offlineQueue.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.village.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.symptom.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesTier =
        tierFilter === 'all' ||
        (tierFilter === 'pending' ? !p.synced :
          tierFilter === 'priority' ? (p.tier === 'Red' || p.tier === 'Yellow') :
            tierFilter === 'needsFollowUp' ? (p.tier === 'Red' || p.tier === 'Yellow') && !p.followedUp :
              p.tier === tierFilter);

      return matchesSearch && matchesTier;
    });
  }, [offlineQueue, searchQuery, tierFilter]);

  const handleCopySosDetails = () => {
    const urgentList = offlineQueue.filter(p => p.tier === 'Red' && !p.followedUp);
    const text = `🚨 EMERGENCY DISPATCH (ASHA Field Uplink)\nWorker: ${user?.name || 'ASHA Field'}\nLocation: ${user?.village || 'Chamoli District'}\nUrgent Cases: ${urgentList.length > 0 ? urgentList.map(p => `${p.name} (${p.village}) - ${p.symptom}`).join('; ') : 'Routine SOS standby'}`;
    navigator.clipboard.writeText(text);
    setCopiedSos(true);
    setTimeout(() => setCopiedSos(false), 2000);
    toast.success('Emergency dispatch notes copied to clipboard');
  };

  return (
    <div className="min-h-screen bg-mist bg-topo-pattern text-primary transition-colors duration-200 pb-24 safe-bottom-nav">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 space-y-6">
        <div className="flex items-center justify-between pb-1">
          <BackButton fallback="/mitra" label={l('वापस जाएं', 'Back')} />
          <span className="text-xs text-muted font-semibold hidden sm:inline">
            {l('आशा कार्यकर्ता फील्ड डेस्क', 'ASHA Community Field Desk')}
          </span>
        </div>

        {/* ── Header Command Card ────────────────────────────────────────── */}
        <div className="clean-card p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-1.5 bg-sage-wash text-forest dark:text-sage border border-forest/15 text-xs font-bold px-3.5 py-1 rounded-full uppercase tracking-wider mb-2">
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>{l('आशा सहायिका फील्ड पोर्टल', 'ASHA Field Portal')}</span>
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-primary leading-tight tracking-tight">
                {l('नमस्ते', 'Welcome')}, {user?.name || (isHindi ? 'आशा कार्यकर्ता' : 'ASHA Worker')}
              </h1>
              <p className="text-xs sm:text-sm text-secondary mt-1 flex items-center gap-1.5 font-medium">
                <MapPin className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
                <span>{user?.village || (isHindi ? 'चमोली जिला' : 'Chamoli District')} • {l('ऑफ़लाइन ट्राइएज व ऑटो-सिंक सक्रिय', 'Offline Triage & Auto-Sync Ready')}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowSosCard(!showSosCard)}
                className={`min-h-[48px] flex items-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs transition-colors cursor-pointer ${
                  showSosCard
                    ? 'bg-tier-red-bg text-tier-red-text border border-tier-red-border'
                    : 'btn-emergency'
                }`}
              >
                <PhoneCall className="w-4 h-4" />
                <span>{l('108 कॉल व समन्वय', '108 Call & Notes')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAddForm(!showAddForm)}
                className={`min-h-[48px] flex items-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs transition-colors cursor-pointer ${
                  showAddForm ? 'btn-secondary' : 'btn-primary'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>{l('नया मरीज जोड़ें', 'Add New Patient')}</span>
              </button>

              <button
                type="button"
                onClick={handleSyncAll}
                disabled={isSyncing || pendingCount === 0}
                className="btn-secondary min-h-[48px] flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-2xl disabled:opacity-45 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 text-forest dark:text-sage ${isSyncing && !reducedMotion ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? l('सिंक जारी...', 'Syncing...') : l(`सिंक (${toEnglishDigits(pendingCount)})`, `Sync (${toEnglishDigits(pendingCount)})`)}</span>
              </button>

              <Link
                to="/profile"
                className="btn-secondary min-h-[48px] flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-2xl"
                title={l('आशा प्रोफ़ाइल व फील्ड गतिविधियां', 'ASHA Profile & Field Activities')}
              >
                <User className="w-4 h-4 text-forest dark:text-sage" />
                <span>{l('फील्ड प्रोफ़ाइल', 'Field Profile')}</span>
              </Link>
            </div>
          </div>

          {/* Inline Sync & Connectivity Status Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle">
            <div className={`flex items-center gap-2 text-xs font-semibold ${pendingCount > 0 ? 'text-tier-yellow-text' : 'text-tier-green-text'}`}>
              {pendingCount > 0 ? <WifiOff className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>
                {pendingCount > 0
                  ? l(`${toEnglishDigits(pendingCount)} रिकॉर्ड्स ऑफ़लाइन सुरक्षित हैं (सिंक प्रतीक्षित)`, `${toEnglishDigits(pendingCount)} encounters queued locally for PHC sync`)
                  : l('सभी रिकॉर्ड्स PHC सर्वर पर सिंक हो चुके हैं', 'All local encounters synchronized with PHC server')}
              </span>
            </div>
            <span className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full ${navigator.onLine ? 'bg-tier-green-bg text-tier-green-text' : 'bg-tier-yellow-bg text-tier-yellow-text'}`}>
              {navigator.onLine ? l('ऑनलाइन • ऑटो-अपलिंक सक्रिय', 'Online • Auto-Sync Active') : l('ऑफ़लाइन • लोकल स्टोरेज सुरक्षित', 'Offline • Safe Local Queue')}
            </span>
          </div>
        </div>

        {/* ── Pinned Red-Tier Critical Alerts (Immediately visible below Header) ── */}
        {alerts.filter(a => !a.acknowledged).length > 0 && (
          <div className={`bg-tier-red-bg border-2 border-tier-red-border rounded-2xl p-5 sm:p-6 shadow-sm ${reducedMotion ? '' : 'animate-pulse-gentle'}`}>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl bg-[#B42824] text-white flex items-center justify-center font-bold text-sm shadow-md ${reducedMotion ? '' : 'animate-bounce'}`}>
                  🚨
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-serif font-bold text-base text-tier-red-text">
                      {l('आपातकालीन अलर्ट', 'Emergency Alert')} • {l('तत्काल ध्यान दें', 'Immediate Attention Needed')} ({toEnglishDigits(alerts.filter(a => !a.acknowledged).length)})
                    </h2>
                    <span className="text-xs bg-[#B42824] text-white font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">
                      {l('कार्रवाई आवश्यक', 'Action Required')}
                    </span>
                  </div>
                  <p className="text-xs text-tier-red-text mt-0.5">
                    {l('आपके क्षेत्र में गंभीर लक्षण या कम SpO2 दर्ज हुए हैं। परिवार से संपर्क कर 108 समन्वय करें।', 'Critical hypoxia or severe symptoms reported in your sector. Contact patient and coordinate 108 if needed.')}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {alerts.filter(a => !a.acknowledged).slice(0, 4).map((alert) => (
                <div key={alert.id} className="bg-surface p-4 rounded-xl border border-tier-red-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-primary">{alert.patient_name || (isHindi ? 'नागरिक मरीज़' : 'Citizen Patient')}</span>
                      <span className="text-xs text-muted">• {alert.village || user?.village || (isHindi ? 'स्थानीय क्षेत्र' : 'Local Sector')}</span>
                      {alert.phone && <span className="text-xs font-mono text-muted">• 📞 {toEnglishDigits(alert.phone)}</span>}
                    </div>
                    <p className="text-xs text-tier-red-text font-medium">
                      {l('लक्षण:', 'Symptoms:')} {alert.symptoms}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAcknowledgeAlert(alert.id)}
                    className="min-h-[44px] bg-[#B42824] hover:bg-[#911E1B] text-white font-bold text-xs px-4 py-2 rounded-xl transition-all shadow-xs self-start sm:self-auto cursor-pointer"
                  >
                    {l('संभाल लिया / 108 संपर्क किया ✓', 'Followed Up / 108 Contacted ✓')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 3 KPI Summary Cards ────────────────────────────────────────── */}
        <section aria-labelledby="asha-kpi-heading">
          <h2 id="asha-kpi-heading" className="sr-only">
            {l('फील्ड कार्य सारांश', 'Field Operations Summary')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="clean-card p-5 sm:p-6 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-muted">
                  {l('कुल फील्ड मरीज', 'Total Field Encounters')}
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold text-primary font-serif mt-1">
                  <CountUp to={offlineQueue.length} />
                </h3>
                <span className="text-xs text-tier-green-text font-semibold mt-0.5 block">
                  {l('ऑफ़लाइन लॉग में सुरक्षित', 'Stored in field log')}
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center border border-forest/15">
                <Users className="w-6 h-6" />
              </div>
            </div>

            <div className={`clean-card p-5 sm:p-6 flex items-center justify-between ${
              pendingCount > 0 ? 'border-tier-yellow-border bg-tier-yellow-bg/35' : ''
            }`}>
              <div>
                <span className={`text-xs font-bold uppercase tracking-wider ${pendingCount > 0 ? 'text-tier-yellow-text' : 'text-muted'}`}>
                  {l('सिंक प्रतीक्षित', 'Pending PHC Sync')}
                </span>
                <h3 className={`text-2xl sm:text-3xl font-bold font-serif mt-1 ${pendingCount > 0 ? 'text-tier-yellow-text' : 'text-primary'}`}>
                  <CountUp to={pendingCount} />
                </h3>
                <span className={`text-xs font-semibold mt-0.5 block ${pendingCount > 0 ? 'text-tier-yellow-text' : 'text-tier-green-text'}`}>
                  {pendingCount > 0 ? l('इंटरनेट मिलने पर सिंक करें', 'Awaiting network sync') : l('सभी सिंक पूर्ण', 'Fully synchronized')}
                </span>
              </div>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                pendingCount > 0
                  ? 'bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border'
                  : 'bg-tier-green-bg text-tier-green-text border border-tier-green-border'
              }`}>
                {pendingCount > 0 ? <WifiOff className="w-6 h-6" /> : <CheckCircle className="w-6 h-6" />}
              </div>
            </div>

            <div className={`clean-card p-5 sm:p-6 flex items-center justify-between ${
              priorityCount > 0 ? 'border-tier-red-border bg-tier-red-bg/35' : ''
            }`}>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-tier-red-text">
                  {l('उच्च प्राथमिकता (लाल / पीली)', 'High-Priority Cases')}
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold text-tier-red-text font-serif mt-1">
                  <CountUp to={priorityCount} />
                </h3>
                <span className="text-xs text-muted font-medium mt-0.5 block">
                  {l('फॉलो-अप व पीएचसी संदर्भ', 'Red/Yellow triage urgency')}
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-tier-red-bg text-tier-red-text flex items-center justify-center border border-tier-red-border">
                <AlertTriangle className="w-6 h-6" />
              </div>
            </div>
          </div>
        </section>

        {/* ── Page Voice Guide Banner ────────────────────────────────────────── */}
        <PageVoiceGuide pageKey="asha" compact />

        {/* ── Emergency SOS Coordination Card (Collapsible) ──────────── */}
        {showSosCard && (
          <div className="bg-tier-red-bg border-2 border-tier-red-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 animate-fadeIn">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5 text-tier-red-text">
                <ShieldAlert className="w-6 h-6 shrink-0" />
                <h2 className="font-serif font-bold text-base sm:text-lg text-primary">
                  {l('उत्तराखंड 108 आपातकालीन समन्वय व संदर्भ', '108 Emergency Reference & Coordination')}
                </h2>
              </div>
              <span className="text-xs bg-[#B42824] text-white px-3 py-1 rounded-full font-bold uppercase tracking-wider">
                {l('आपातकालीन हेल्पलाइन', 'Emergency Hotline')}
              </span>
            </div>
            <p className="text-xs text-secondary leading-relaxed">
              {l('लाल श्रेणी के गंभीर मरीजों के लिए तुरंत 108 एम्बुलेंस पर कॉल करें व मरीज़ का विवरण नोट्स से साझा करें।', 'For red-tier critical patients, place a 108 emergency call directly and share the copied clinical summary notes.')}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openEmergencyModal({ source: 'asha_dispatcher', reason: 'ASHA Urgent Patient SOS Dispatch' })}
                className="btn-emergency min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs cursor-pointer"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{l('108 / डेमो आपातकाल कॉल करें', 'Call SOS & Contacts')}</span>
              </button>
              <a
                href="tel:104"
                className="btn-secondary min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{l('104 स्वास्थ्य सलाह', 'Call 104 Health Advice')}</span>
              </a>
              <button
                onClick={handleCopySosDetails}
                className="btn-secondary min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs cursor-pointer"
              >
                {copiedSos ? <Check className="w-4 h-4 text-sage" /> : <Copy className="w-4 h-4 text-muted" />}
                <span>{copiedSos ? l('कॉपी हो गया!', 'Copied!') : l('डिस्पैच नोट्स कॉपी करें', 'Copy Dispatch Notes')}</span>
              </button>
            </div>
          </div>
        )}

        {/* ── Tab Navigation for ASHA Workspace ─────────────────── */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-surface-secondary border border-border-subtle overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors min-h-[44px] cursor-pointer shrink-0 ${
              activeSection === 'overview'
                ? 'bg-forest text-white shadow-xs'
                : 'text-secondary hover:text-primary hover:bg-surface'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{l('फील्ड विहंगावलोकन', 'Overview')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('patients')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors min-h-[44px] cursor-pointer shrink-0 ${
              activeSection === 'patients'
                ? 'bg-forest text-white shadow-xs'
                : 'text-secondary hover:text-primary hover:bg-surface'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{l('मरीज सूची', 'Patients')} ({toEnglishDigits(offlineQueue.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('followups')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors min-h-[44px] cursor-pointer shrink-0 ${
              activeSection === 'followups'
                ? 'bg-forest text-white shadow-xs'
                : 'text-secondary hover:text-primary hover:bg-surface'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>{l('फॉलो-अप केंद्र', 'Follow-up Center')}</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveSection('new'); setShowAddForm(true); }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors min-h-[44px] cursor-pointer shrink-0 ${
              activeSection === 'new'
                ? 'bg-sage-wash text-forest dark:text-sage border border-forest/20'
                : 'text-secondary hover:text-primary hover:bg-surface'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>{l('नया मरीज जोड़ें', 'New Patient')}</span>
          </button>
        </div>

        {/* ── 2-COLUMN ASHA WORKSPACE: FIELD LOG & FOLLOW-UP ────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          {/* LEFT COLUMN: Patient Encounter Form & Offline Field Log (7 cols) */}
          <div className={`${activeSection === 'followups' ? 'hidden' : activeSection === 'patients' || activeSection === 'new' ? 'lg:col-span-12' : 'lg:col-span-7'} space-y-6`}>

            {/* Add Patient Form (RHF + Zod) */}
            {showAddForm && (
              <form onSubmit={handlePatientRhfSubmit(onAddPatientSubmit)} className="clean-card p-5 sm:p-7 space-y-4 animate-fadeIn" noValidate>
                <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                  <h2 className="font-serif font-bold text-base text-primary flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-forest dark:text-sage" /> {l('नया फील्ड मरीज रिकॉर्ड', 'New Field Patient Encounter')}
                  </h2>
                  <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                    watchedTier === 'Red'
                      ? 'bg-tier-red-bg text-tier-red-text border-tier-red-border'
                      : watchedTier === 'Yellow'
                      ? 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border'
                      : 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                  }`}>
                    {l('ऑटो ट्राइएज:', 'Auto Triage:')} Tier {watchedTier}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label htmlFor="asha-patient-name" className="text-xs font-bold uppercase text-primary mb-1.5 block">{l('मरीज का नाम *', 'Patient Name *')}</label>
                    <input
                      id="asha-patient-name"
                      type="text"
                      aria-invalid={Boolean(patientErrors.name)}
                      placeholder={l('जैसे: कमला रावत', 'e.g. Kamala Rawat')}
                      className="w-full bg-surface text-primary border border-border-subtle rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                      {...registerPatient('name')}
                    />
                    {patientErrors.name && (
                      <p role="alert" className="text-xs font-semibold text-emergency mt-1">{patientErrors.name.message}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="asha-patient-village" className="text-xs font-bold uppercase text-primary mb-1.5 block">{l('गाँव / वार्ड', 'Village / Ward')}</label>
                    <input
                      id="asha-patient-village"
                      type="text"
                      placeholder={user?.village || (isHindi ? 'मंडल / वार्ड 3' : 'Mandal / Ward 3')}
                      className="w-full bg-surface text-primary border border-border-subtle rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                      {...registerPatient('village')}
                    />
                  </div>
                  <div>
                    <label htmlFor="asha-patient-tier" className="text-xs font-bold uppercase text-primary mb-1.5 block">{l('ट्राइएज श्रेणी', 'Triage Tier')}</label>
                    <select
                      id="asha-patient-tier"
                      className="w-full bg-surface text-primary border border-border-subtle rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                      {...registerPatient('tier')}
                    >
                      <option value="Green">{l('हरा — सामान्य / घरेलू उपचार', 'Green — Mild / Home Remedies')}</option>
                      <option value="Yellow">{l('पीला — PHC डॉक्टर परामर्श', 'Yellow — PHC Doctor Review')}</option>
                      <option value="Red">{l('लाल — तत्काल अस्पताल रेफरल', 'Red — Urgent / Hospital Referral')}</option>
                    </select>
                  </div>
                </div>

                {/* Vitals Assistant */}
                <div className="bg-surface-secondary p-4 rounded-2xl border border-border-subtle">
                  <span className="text-xs font-bold uppercase text-muted tracking-wider block mb-2.5">
                    {l('फील्ड वाइटल्स सहायक (SpO2 व तापमान से स्वतः जोखिम गणना)', 'Field Vitals Assistant (SpO2 & Temp Auto-Calculates Risk)')}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    {/* SpO2 */}
                    <div className="space-y-1">
                      <span className="text-xs text-muted flex items-center justify-between font-medium">
                        <span className="flex items-center gap-1"><Activity className="w-3.5 h-3.5 text-emergency" /> SpO2 (%)</span>
                        <span className="text-xs text-muted">Normal: 95-100%</span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = parseFloat(watchedSpo2) || 96;
                            updateVitalsAndAutoTier('spo2', String(Math.max(70, cur - 1)));
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-surface hover:bg-border-subtle border border-border-subtle font-bold text-lg flex items-center justify-center cursor-pointer text-primary shrink-0"
                          title="Decrease SpO2"
                          aria-label="Decrease SpO2"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          value={watchedSpo2}
                          onChange={(e) => updateVitalsAndAutoTier('spo2', e.target.value)}
                          placeholder="96"
                          aria-label="SpO2 percentage"
                          className="flex-1 min-w-0 bg-surface border border-border-subtle rounded-xl px-2 py-2.5 text-sm text-center font-bold text-primary min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cur = parseFloat(watchedSpo2) || 96;
                            updateVitalsAndAutoTier('spo2', String(Math.min(100, cur + 1)));
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-surface hover:bg-border-subtle border border-border-subtle font-bold text-lg flex items-center justify-center cursor-pointer text-primary shrink-0"
                          title="Increase SpO2"
                          aria-label="Increase SpO2"
                        >
                          +
                        </button>
                      </div>
                      {patientErrors.spo2 && (
                        <p role="alert" className="text-xs font-semibold text-emergency">{patientErrors.spo2.message}</p>
                      )}
                    </div>

                    {/* Temp (°F) */}
                    <div className="space-y-1">
                      <span className="text-xs text-muted flex items-center justify-between font-medium">
                        <span className="flex items-center gap-1"><Thermometer className="w-3.5 h-3.5 text-amber-gold" /> Temp (°F)</span>
                        <span className="text-xs text-muted">Normal: 98.6°F</span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = parseFloat(watchedTemp) || 98.6;
                            updateVitalsAndAutoTier('temp', (Math.max(94, cur - 0.5)).toFixed(1));
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-surface hover:bg-border-subtle border border-border-subtle font-bold text-lg flex items-center justify-center cursor-pointer text-primary shrink-0"
                          title="Decrease Temp"
                          aria-label="Decrease Temp"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          step="0.1"
                          value={watchedTemp}
                          onChange={(e) => updateVitalsAndAutoTier('temp', e.target.value)}
                          placeholder="98.6"
                          aria-label="Temperature Fahrenheit"
                          className="flex-1 min-w-0 bg-surface border border-border-subtle rounded-xl px-2 py-2.5 text-sm text-center font-bold text-primary min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cur = parseFloat(watchedTemp) || 98.6;
                            updateVitalsAndAutoTier('temp', (Math.min(106, cur + 0.5)).toFixed(1));
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-surface hover:bg-border-subtle border border-border-subtle font-bold text-lg flex items-center justify-center cursor-pointer text-primary shrink-0"
                          title="Increase Temp"
                          aria-label="Increase Temp"
                        >
                          +
                        </button>
                      </div>
                      {patientErrors.temp && (
                        <p role="alert" className="text-xs font-semibold text-emergency">{patientErrors.temp.message}</p>
                      )}
                    </div>

                    {/* Pulse (bpm) */}
                    <div className="space-y-1">
                      <span className="text-xs text-muted flex items-center justify-between font-medium">
                        <span className="flex items-center gap-1"><Heart className="w-3.5 h-3.5 text-forest dark:text-sage" /> Pulse (bpm)</span>
                        <span className="text-xs text-muted">Normal: 60-100</span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = parseFloat(watchedPulse) || 72;
                            setPatientValue('pulse', String(Math.max(40, cur - 2)), { shouldValidate: true });
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-surface hover:bg-border-subtle border border-border-subtle font-bold text-lg flex items-center justify-center cursor-pointer text-primary shrink-0"
                          title="Decrease Pulse"
                          aria-label="Decrease Pulse"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          aria-label="Pulse bpm"
                          placeholder="72"
                          className="flex-1 min-w-0 bg-surface border border-border-subtle rounded-xl px-2 py-2.5 text-sm text-center font-bold text-primary min-h-[44px]"
                          {...registerPatient('pulse')}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cur = parseFloat(watchedPulse) || 72;
                            setPatientValue('pulse', String(Math.min(180, cur + 2)), { shouldValidate: true });
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-surface hover:bg-border-subtle border border-border-subtle font-bold text-lg flex items-center justify-center cursor-pointer text-primary shrink-0"
                          title="Increase Pulse"
                          aria-label="Increase Pulse"
                        >
                          +
                        </button>
                      </div>
                      {patientErrors.pulse && (
                        <p role="alert" className="text-xs font-semibold text-emergency">{patientErrors.pulse.message}</p>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="asha-patient-symptom" className="text-xs font-bold uppercase text-primary mb-1.5 block">{l('तकलीफ या मुख्य लक्षण *', 'Chief Complaint & Symptoms *')}</label>
                  <textarea
                    id="asha-patient-symptom"
                    aria-invalid={Boolean(patientErrors.symptom)}
                    placeholder={l('जैसे: 3 दिन से तेज बुखार है, शरीर दर्द और ठंड लगना', 'e.g. High fever for 3 days, body ache and chills')}
                    rows={2}
                    className="w-full bg-surface text-primary border border-border-subtle rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sage"
                    {...registerPatient('symptom')}
                  />
                  {patientErrors.symptom && (
                    <p role="alert" className="text-xs font-semibold text-emergency mt-1">{patientErrors.symptom.message}</p>
                  )}
                </div>

                {/* Quick symptom presets */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {[
                    { en: 'Cold & Dry Cough', hi: 'सर्दी व सूखी खांसी' },
                    { en: 'Fever > 3 Days', hi: '3 दिन से तेज बुखार' },
                    { en: 'Acute Hypoxia / Breathlessness', hi: 'सांस फूलना / हाइपोक्सिया' },
                    { en: 'Diarrhea & Dehydration', hi: 'दस्त व निर्जलीकरण' },
                    { en: 'Joint Pain / Arthritis', hi: 'जोड़ों का दर्द / गठिया' },
                  ].map((s) => {
                    const label = isHindi ? s.hi : s.en;
                    return (
                      <button
                        type="button"
                        key={s.en}
                        onClick={() =>
                          setPatientValue('symptom', watchedSymptom ? `${watchedSymptom}, ${label}` : label, {
                            shouldValidate: true,
                            shouldTouch: true,
                          })
                        }
                        className="min-h-[44px] text-xs bg-surface-secondary border border-border-subtle hover:bg-sage-wash text-primary px-3.5 py-2 rounded-full transition-colors cursor-pointer"
                      >
                        + {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 pt-3">
                  <button
                    type="submit"
                    className="btn-primary min-h-[48px] text-xs sm:text-sm font-bold px-7 py-3 rounded-xl transition-colors shadow-xs cursor-pointer"
                  >
                    {l('ऑफ़लाइन रिकॉर्ड दर्ज करें', 'Save Field Record (Offline)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="btn-secondary min-h-[48px] text-xs font-semibold px-5 py-3 cursor-pointer"
                  >
                    {l('रद्द करें', 'Cancel')}
                  </button>
                </div>
              </form>
            )}

            {/* Patient Queue & Search/Filter Controls */}
            <div className="clean-card overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-secondary/60">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif font-bold text-base sm:text-lg text-primary">
                      {l(`ऑफ़लाइन फील्ड लॉग (${toEnglishDigits(filteredPatients.length)} / ${toEnglishDigits(offlineQueue.length)})`, `Offline Field Log (${toEnglishDigits(filteredPatients.length)} of ${toEnglishDigits(offlineQueue.length)})`)}
                    </h2>
                    {offlineQueue === DEFAULT_PATIENTS && (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage border border-forest/15">
                        {l('नमूना डेटा', 'Sample Data')}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted font-medium">{l('ब्राउज़र स्टोरेज में स्थानीय रूप से सुरक्षित', 'Auto-persisted to local browser storage')}</span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {/* Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1 bg-surface p-1 rounded-xl border border-border-subtle">
                    {[
                      { id: 'all', label: l('सभी', 'All') },
                      { id: 'pending', label: l(`प्रतीक्षित (${pendingCount})`, `Pending (${pendingCount})`) },
                      { id: 'priority', label: l(`प्राथमिकता (${priorityCount})`, `Priority (${priorityCount})`) },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTierFilter(tab.id)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${tierFilter === tab.id
                          ? 'bg-forest text-white shadow-xs'
                          : 'text-secondary hover:text-primary hover:bg-surface-secondary'
                          }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Search Input */}
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={l('नाम या गाँव...', 'Name or village...')}
                      aria-label={l('मरीज या गांव खोजें', 'Search patient or village')}
                      className="bg-surface border border-border-subtle rounded-xl pl-9 pr-3 py-2 text-xs text-primary focus:outline-none focus:ring-2 focus:ring-forest/30 w-full sm:w-64 min-h-[44px]"
                    />
                  </div>
                </div>
              </div>

              {/* Patient List */}
              <div className="divide-y divide-border-subtle">
                {offlineQueue.length === 0 ? (
                  <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
                    <div className="w-14 h-14 rounded-2xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center mb-3 border border-forest/15">
                      <Users className="w-7 h-7" />
                    </div>
                    <h3 className="font-serif font-bold text-base text-primary mb-1">
                      {l('कोई मरीज़ रिकॉर्ड नहीं है', 'No Patient Records Yet')}
                    </h3>
                    <p className="text-xs text-secondary max-w-sm mb-5 leading-relaxed">
                      {l('गाँव के भ्रमण के दौरान नए मरीज़ का विवरण दर्ज करें, या परीक्षण के लिए नमूना डेटा लोड करें।', 'Record new patient details during field visits, or load sample data for testing.')}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowAddForm(true)}
                        className="btn-primary min-h-[44px] font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> {l('नया मरीज़ जोड़ें', 'Add New Patient')}
                      </button>
                      <button
                        type="button"
                        onClick={handleLoadSamplePatients}
                        className="btn-secondary min-h-[44px] font-bold text-xs px-4 py-2.5 rounded-xl cursor-pointer"
                      >
                        {l('नमूना डेटा लोड करें', 'Load Sample Data')}
                      </button>
                    </div>
                  </div>
                ) : filteredPatients.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted">{l('फ़िल्टर के अनुसार कोई रिकॉर्ड नहीं मिला।', 'No matching records found.')}</div>
                ) : (
                  filteredPatients.map((patient) => (
                    <div key={patient.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface/60 transition-colors">
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-white text-sm font-bold shadow-xs shrink-0 ${patient.tier === 'Red' ? 'bg-[#B42824]' :
                          patient.tier === 'Yellow' ? 'bg-[#9A5B13]' :
                            'bg-forest'
                          }`}>
                          {patient.name.charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-primary text-sm sm:text-base flex flex-wrap items-center gap-2">
                            <span>{patient.name}</span>
                            <span className="text-xs font-normal text-muted">• {patient.village}</span>
                            {patient.followedUp && (
                              <span className="text-xs bg-sage/15 text-sage px-2 py-0.5 rounded-full font-bold">
                                {l('फॉलो-अप पूर्ण ✓', 'Followed Up ✓')}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted mt-0.5 line-clamp-1">
                            {l('लक्षण:', 'Symptoms:')} <span className="font-medium text-primary">{patient.symptom}</span>
                          </div>
                          {patient.vitals && (
                            <div className="flex flex-wrap items-center gap-3 text-xs text-muted mt-1 font-mono">
                              {patient.vitals.spo2 !== '--' && <span>SpO2: <b className="text-primary">{toEnglishDigits(patient.vitals.spo2)}%</b></span>}
                              {patient.vitals.temp !== '--' && <span>Temp: <b className="text-primary">{toEnglishDigits(patient.vitals.temp)}°F</b></span>}
                              {patient.vitals.pulse !== '--' && <span>Pulse: <b className="text-primary">{toEnglishDigits(patient.vitals.pulse)} bpm</b></span>}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 flex-wrap">
                        {/* Action 1: Follow-Up Done Toggle */}
                        <button
                          type="button"
                          onClick={() => handleMarkFollowedUp(patient.id)}
                          className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                            patient.followedUp
                              ? 'bg-forest/15 text-forest dark:bg-sage/20 dark:text-sage border border-forest/30 dark:border-sage/40'
                              : 'bg-surface-secondary text-primary hover:bg-forest/10 hover:text-forest dark:hover:text-sage border border-border-subtle'
                          }`}
                          title={l('फॉलो-अप पूर्ण मार्क करें', 'Mark Follow-up Complete')}
                        >
                          <CheckCircle2 className="w-4 h-4 text-forest dark:text-sage" />
                          <span>{patient.followedUp ? l('फॉलो-अप पूर्ण', 'Done') : l('फॉलो-अप लें', 'Follow Up')}</span>
                        </button>

                        {/* Action 2: 108 Hotline Call */}
                        <button
                          type="button"
                          onClick={() => openEmergencyModal({ source: 'asha_patient_row', reason: `${patient.name}: ${patient.symptom}` })}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-tier-red-bg hover:opacity-90 text-tier-red-text text-xs font-bold border border-tier-red-border transition-all flex items-center gap-1.5 cursor-pointer"
                          title={l('आपातकाल व परिवार कॉल खोलें', 'Open Safe SOS Call')}
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>108</span>
                        </button>

                        {/* Action 3: Triage in Chat */}
                        <Link
                          to={`/mitra/chat?symptom=${encodeURIComponent(patient.symptom)}`}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-forest/10 dark:bg-sage/15 hover:bg-forest/20 text-forest dark:text-sage text-xs font-bold border border-forest/25 dark:border-sage/35 transition-all flex items-center gap-1.5 shadow-2xs"
                          title={l('चैट में ट्राइएज करें', 'Triage in Chat')}
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>{l('ट्राइएज', 'Triage')}</span>
                        </Link>

                        <span className={`text-xs font-bold px-2.5 py-1 rounded-xl border ${
                          patient.tier === 'Red'
                            ? 'bg-[#B42824] text-white border-transparent'
                            : patient.tier === 'Yellow'
                              ? 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border font-bold'
                              : 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                        }`}>
                          Tier {patient.tier}
                        </span>

                        <span className={`inline-flex items-center gap-1 text-xs font-bold px-1.5 ${patient.synced ? 'text-forest dark:text-sage' : 'text-tier-yellow-text'}`}>
                          {patient.synced ? <CheckCircle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                          <span>{patient.synced ? l('सिंक पूर्ण', 'Synced') : l('प्रतीक्षित', 'Pending')}</span>
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: Follow-Up Action Center & Operational Guidance (5 cols) */}
          <div className={`${activeSection === 'patients' || activeSection === 'new' ? 'hidden' : activeSection === 'followups' ? 'lg:col-span-12' : 'lg:col-span-5'} space-y-6`}>

            {/* INTEGRATED FollowUpPanel */}
            <FollowUpPanel
              patients={offlineQueue}
              onMarkFollowedUp={handleMarkFollowedUp}
            />

            {/* ASHA Field Guidance & Connectivity Card */}
            <div className="clean-card p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-forest" />
                <h2 className="font-serif font-bold text-sm text-primary">
                  {l('ऑफ़लाइन फील्ड ट्राइएज प्रोटोकॉल', 'Offline Field Triage Protocol')}
                </h2>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {l('आशा कार्यकर्ता टैबलेट या मोबाइल पर दर्ज रिकॉर्ड बिना इंटरनेट के ब्राउज़र में सुरक्षित रहते हैं।', 'Encounters recorded by ASHA workers on tablets or mobiles remain securely stored offline in browser local storage.')}
              </p>
              <div className="bg-surface-secondary p-3.5 rounded-xl border border-border-subtle text-xs text-secondary space-y-1.5">
                <p>• <strong className="text-tier-red-text">{l('लाल श्रेणी:', 'Red Tier:')}</strong> {l('तुरंत 108 एम्बुलेंस पर कॉल करें या नजदीकी उप-केंद्र भेजें।', 'Immediately call 108 emergency hotline or arrange transfer to nearest health centre.')}</p>
                <p>• <strong className="text-tier-yellow-text">{l('पीली श्रेणी:', 'Yellow Tier:')}</strong> {l('24 घंटे के भीतर PHC डॉक्टर या CHC से परामर्श कराएं।', 'Consult PHC doctor or CHC within 24 hours.')}</p>
                <p>• <strong className="text-forest dark:text-sage">{l('हरी श्रेणी:', 'Green Tier:')}</strong> {l('संजीवनी घरेलू उपचार व दिनचर्या का पालन करें।', 'Follow Sanjeevani home remedies and wellness routine.')}</p>
              </div>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
}
