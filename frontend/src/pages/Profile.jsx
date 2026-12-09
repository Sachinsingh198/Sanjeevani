import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  updateUserProfile,
  changeUserPassword,
  fetchMyActivity,
  fetchAshaActivity
} from '../api/authClient';
import toast from 'react-hot-toast';
import {
  User, Shield, Activity, KeyRound, Lock, Phone, Mail, MapPin,
  AlertTriangle, CheckCircle2, Globe, Volume2, Moon, Sun, Save,
  RefreshCw, Smartphone, Stethoscope, Sparkles, Eye, LogOut, BadgeCheck
} from 'lucide-react';
import VoiceProviderSwitcher from '../components/VoiceProviderSwitcher';
import Switch from '../design-system/primitives/Switch';
import Button from '../design-system/primitives/Button';
import Input from '../design-system/primitives/Input';
import PageHeader from '../design-system/primitives/PageHeader';
import SkeletonLoader from '../components/SkeletonLoader';
import {
  getPersistedAppSettings,
  savePersistedAppSettings,
  setVoiceProviderConfig,
  TTS_SPEED_STORAGE_KEY
} from '../api/voiceClient';

const COMMON_CONDITIONS = [
  { id: 'hypertension', hi: 'उच्च रक्तचाप (BP)', en: 'Hypertension' },
  { id: 'diabetes', hi: 'मधुमेह (Diabetes)', en: 'Type 2 Diabetes' },
  { id: 'asthma', hi: 'दमा / सांस की समस्या', en: 'Asthma / Respiratory' },
  { id: 'joint_pain', hi: 'जोड़ों का दर्द', en: 'Joint Pain / Arthritis' },
  { id: 'thyroid', hi: 'थायराइड', en: 'Thyroid' },
  { id: 'acidity', hi: 'अम्लता / पित्त', en: 'Acidity / GERD' },
];

const CORE_LANGUAGES = [
  { code: 'hi', native: 'हिन्दी', nameEn: 'Hindi' },
  { code: 'en', native: 'English', nameEn: 'English' },
  { code: 'hinglish', native: 'Hinglish', nameEn: 'Hinglish' },
  { code: 'garh', native: 'गढ़वाळी', nameEn: 'Garhwali' },
  { code: 'ku', native: 'कुमाऊँनी', nameEn: 'Kumaoni' },
];

const INDIC_LANGUAGES = [
  { code: 'as', native: 'অসমীয়া', nameEn: 'Assamese' },
  { code: 'bn', native: 'বাংলা', nameEn: 'Bengali' },
  { code: 'gu', native: 'ગુજરાતી', nameEn: 'Gujarati' },
  { code: 'kn', native: 'ಕನ್ನಡ', nameEn: 'Kannada' },
  { code: 'ml', native: 'മലയാളം', nameEn: 'Malayalam' },
  { code: 'mr', native: 'मराठी', nameEn: 'Marathi' },
  { code: 'ne', native: 'नेपाली', nameEn: 'Nepali' },
  { code: 'or', native: 'ଓଡ଼ିଆ', nameEn: 'Odia' },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', nameEn: 'Punjabi' },
  { code: 'sa', native: 'संस्कृतम्', nameEn: 'Sanskrit' },
  { code: 'ta', native: 'தமிழ்', nameEn: 'Tamil' },
  { code: 'te', native: 'తెలుగు', nameEn: 'Telugu' },
  { code: 'ur', native: 'اردو', nameEn: 'Urdu' },
];

export default function Profile() {
  const { user, updateUser, isAdmin, isAsha, isPatient, logout } = useAuth();
  const { theme, toggleTheme, highContrast, toggleHighContrast, reducedMotion, toggleReducedMotion, easyMode, toggleEasyMode } = useTheme();
  const { language, setLanguage, l, toEnglishDigits, textScale, setTextScale } = useLanguage();

  const [activeTab, setActiveTab] = useState('personal');

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    username: user?.username || '',
    email: user?.email || '',
    phone: user?.phone || '',
    age: user?.age || '',
    gender: user?.gender || 'Not Specified',
    blood_group: user?.blood_group || '',
    village: user?.village || '',
    district: user?.district || 'Chamoli',
    state: user?.state || 'Uttarakhand',
    emergency_contact_name: user?.emergency_contact_name || '',
    emergency_contact_phone: user?.emergency_contact_phone || '',
    language_preference: user?.language_preference || language || 'hi',
    comorbidities: user?.comorbidities || '',
    allergies: user?.allergies || '',
    worker_id: user?.worker_id || '',
    assigned_phc: user?.assigned_phc || '',
    abha_id: user?.abha_id || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const rawSettingsJson = user?.settings_json;
  const parsedSettings = useMemo(() => {
    try {
      return rawSettingsJson ? JSON.parse(rawSettingsJson) : {};
    } catch {
      return {};
    }
  }, [rawSettingsJson]);

  const [ttsSpeed, setTtsSpeed] = useState(() => {
    try {
      return localStorage.getItem(TTS_SPEED_STORAGE_KEY) || localStorage.getItem('sanjeevani_tts_speed') || '1.0';
    } catch {
      return '1.0';
    }
  });
  const [dialectAssistance, setDialectAssistance] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_dialect_assistance');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [healthAlerts, setHealthAlerts] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_health_alerts');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Sync persisted app settings
  useEffect(() => {
    let active = true;
    getPersistedAppSettings()
      .then((cfg) => {
        if (active && cfg) {
          if (cfg.tts_speed) setTtsSpeed(cfg.tts_speed.toString());
          if (cfg.dialect_assistance !== undefined) setDialectAssistance(Boolean(cfg.dialect_assistance));
          if (cfg.health_alerts !== undefined) setHealthAlerts(Boolean(cfg.health_alerts));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (parsedSettings && Object.keys(parsedSettings).length > 0) {
      if (parsedSettings.tts_speed) setTtsSpeed(parsedSettings.tts_speed.toString());
      if (parsedSettings.dialect_assistance !== undefined) setDialectAssistance(Boolean(parsedSettings.dialect_assistance));
      if (parsedSettings.health_alerts !== undefined) setHealthAlerts(Boolean(parsedSettings.health_alerts));
    }
  }, [parsedSettings]);

  // Password Change
  const [changingPassword, setChangingPassword] = useState(false);
  const passwordSchema = useMemo(
    () =>
      z
        .object({
          oldPassword: z.string().min(1, l('वर्तमान पासवर्ड दर्ज करें।', 'Enter your current password.')),
          newPassword: z.string().min(6, l('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'New password must be at least 6 characters.')),
          confirmPassword: z.string().min(1, l('नए पासवर्ड की पुष्टि करें।', 'Confirm your new password.')),
        })
        .refine((vals) => vals.newPassword === vals.confirmPassword, {
          message: l('नया पासवर्ड और पुष्टि पासवर्ड मेल नहीं खाते।', 'New passwords do not match.'),
          path: ['confirmPassword'],
        }),
    [l]
  );
  const {
    register: registerPwd,
    handleSubmit: handlePwdRhfSubmit,
    reset: resetPwdForm,
    formState: { errors: pwdErrors },
  } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { oldPassword: '', newPassword: '', confirmPassword: '' },
  });

  // Activity Log
  const [activities, setActivities] = useState([]);
  const [activityTotal, setActivityTotal] = useState(0);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [activityFilter, setActivityFilter] = useState('ALL');
  const [ashaScope, setAshaScope] = useState('my');

  useEffect(() => {
    if (user) {
      setProfileForm((prev) => ({
        ...prev,
        name: user.name || '',
        username: user.username || '',
        email: user.email || '',
        phone: user.phone || '',
        age: user.age || '',
        gender: user.gender || 'Not Specified',
        blood_group: user.blood_group || '',
        village: user.village || '',
        district: user.district || 'Chamoli',
        state: user.state || 'Uttarakhand',
        emergency_contact_name: user.emergency_contact_name || '',
        emergency_contact_phone: user.emergency_contact_phone || '',
        language_preference: user.language_preference || language || 'hi',
        comorbidities: user.comorbidities || '',
        allergies: user.allergies || '',
        worker_id: user.worker_id || '',
        assigned_phc: user.assigned_phc || '',
        abha_id: user.abha_id || '',
      }));
    }
  }, [user, language]);

  const loadActivities = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const params = activityFilter !== 'ALL' ? { action: activityFilter } : {};
      const res = isAsha && ashaScope === 'village'
        ? await fetchAshaActivity(params)
        : await fetchMyActivity(params);
      setActivities(res.activities || []);
      setActivityTotal(res.total || 0);
    } catch {
      toast.error(l('गतिविधि इतिहास लोड करने में समस्या आई।', 'Failed to load activity log.'));
    } finally {
      setLoadingActivity(false);
    }
  }, [activityFilter, isAsha, ashaScope, l]);

  useEffect(() => {
    if (activeTab === 'activity') {
      loadActivities();
    }
  }, [activeTab, loadActivities]);

  const completionPercentage = useMemo(() => {
    const fields = [
      profileForm.name,
      profileForm.phone,
      profileForm.village,
      profileForm.age,
      profileForm.gender && profileForm.gender !== 'Not Specified',
      profileForm.blood_group,
      isPatient
        ? (profileForm.abha_id || profileForm.emergency_contact_phone)
        : (profileForm.worker_id || profileForm.assigned_phc),
    ];
    const filled = fields.filter(Boolean).length;
    return Math.round((filled / fields.length) * 100);
  }, [profileForm, isPatient]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = {
        name: profileForm.name.trim(),
        username: profileForm.username.trim() || null,
        email: profileForm.email.trim() || null,
        village: profileForm.village.trim(),
        age: profileForm.age ? parseInt(profileForm.age, 10) : null,
        gender: profileForm.gender,
        district: profileForm.district.trim(),
        state: profileForm.state.trim(),
        blood_group: profileForm.blood_group.trim() || null,
        emergency_contact_name: profileForm.emergency_contact_name.trim() || null,
        emergency_contact_phone: profileForm.emergency_contact_phone.trim() || null,
        language_preference: profileForm.language_preference,
        comorbidities: profileForm.comorbidities.trim() || null,
        allergies: profileForm.allergies.trim() || null,
        worker_id: profileForm.worker_id.trim() || null,
        assigned_phc: profileForm.assigned_phc.trim() || null,
        abha_id: profileForm.abha_id.trim() || null,
      };
      const updated = await updateUserProfile(payload);
      updateUser(updated);
      toast.success(l('प्रोफ़ाइल विवरण सुरक्षित कर लिया गया!', 'Profile details saved successfully!'));
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('प्रोफ़ाइल अपडेट करने में त्रुटि हुई।', 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSettingsSave = async () => {
    setSavingSettings(true);
    try {
      const parsedSpeed = parseFloat(ttsSpeed) || 1.0;
      const newSettings = {
        ...parsedSettings,
        tts_speed: parsedSpeed,
        dialect_assistance: dialectAssistance,
        health_alerts: healthAlerts,
        language_preference: profileForm.language_preference,
      };

      localStorage.setItem(TTS_SPEED_STORAGE_KEY, ttsSpeed.toString());
      localStorage.setItem('sanjeevani_tts_speed', ttsSpeed.toString());
      localStorage.setItem('sanjeevani_dialect_assistance', dialectAssistance.toString());
      localStorage.setItem('sanjeevani_health_alerts', healthAlerts.toString());

      await savePersistedAppSettings(newSettings).catch(() => {});
      await setVoiceProviderConfig({ tts_speed: parsedSpeed }).catch(() => {});

      if (user) {
        try {
          const updated = await updateUserProfile({
            settings_json: JSON.stringify(newSettings),
            language_preference: profileForm.language_preference,
          });
          updateUser(updated);
        } catch {}
      }
      toast.success(l('आवाज़ व भाषा सेटिंग्स सुरक्षित कर ली गई हैं!', 'Audio & language preferences saved!'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePasswordChange = async (values) => {
    setChangingPassword(true);
    try {
      const res = await changeUserPassword(values.oldPassword, values.newPassword);
      toast.success(res.message || l('पासवर्ड बदल दिया गया!', 'Password updated successfully!'));
      resetPwdForm();
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('पासवर्ड बदलने में त्रुटि हुई।', 'Failed to update password.'));
    } finally {
      setChangingPassword(false);
    }
  };

  const toggleCondition = (condition) => {
    const current = profileForm.comorbidities
      ? profileForm.comorbidities.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const updated = current.includes(condition)
      ? current.filter((c) => c !== condition)
      : [...current, condition];
    setProfileForm({ ...profileForm, comorbidities: updated.join(', ') });
  };

  const roleBack = isAdmin ? '/admin' : isAsha ? '/asha' : '/mitra';
  const roleLabel = isAdmin ? l('जिला प्रशासक (CMO)', 'District Admin') : isAsha ? l('आशा कार्यकर्ता', 'ASHA Worker') : l('नागरिक / मित्र', 'Citizen / Mitra');

  const tabs = [
    { id: 'personal', label: l('व्यक्तिगत विवरण', 'Personal Details'), icon: User },
    { id: 'health_or_role', label: isPatient ? l('स्वास्थ्य व सुरक्षा', 'Health Safeguards') : l('कार्यक्षेत्र व सुरक्षा', 'Field Credentials'), icon: Shield },
    { id: 'settings', label: l('आवाज़, भाषा व सुगमता', 'Voice & Display'), icon: Globe },
    { id: 'activity', label: l('गतिविधि इतिहास', 'Activity Log'), icon: Activity },
  ];

  const getActionBadge = (action) => {
    if (action === 'EMERGENCY_SOS') return 'bg-tier-red-bg text-tier-red-text border-tier-red-border';
    if (action === 'ASHA_SYNC') return 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border';
    if (action === 'LOGIN' || action === 'WELLNESS') return 'bg-tier-green-bg text-tier-green-text border-tier-green-border';
    return 'bg-info-bg text-info-text border-info-border';
  };

  return (
    <div className="min-h-screen bg-mist text-primary py-6 sm:py-8 px-4 sm:px-6 lg:px-8 safe-bottom-nav">
      <div className="max-w-5xl mx-auto space-y-6">
        <PageHeader
          backTo={roleBack}
          eyebrow={roleLabel}
          title={profileForm.name || l('मेरी प्रोफ़ाइल', 'My Profile')}
          subtitle={l('अपना व्यक्तिगत, स्वास्थ्य एवं आवाज़ प्राथमिकता विवरण संभालें।', 'Manage personal identity, medical safeguards, accessibility settings, and account security.')}
          actions={
            <Button variant="emergency" size="sm" leftIcon={LogOut} onClick={logout}>
              {l('लॉग आउट', 'Sign Out')}
            </Button>
          }
        />

        {/* Identity Summary Strip */}
        <div className="clean-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-forest text-white flex items-center justify-center text-xl font-serif font-bold shrink-0">
              {(profileForm.name || 'U')[0].toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif font-bold text-lg text-primary">{profileForm.name || 'User'}</h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {roleLabel}
                </span>
              </div>
              <p className="text-xs text-secondary mt-0.5">
                {profileForm.village || 'Chamoli'}, {profileForm.district || 'Chamoli'} •{' '}
                {String(profileForm.phone || '').startsWith('g_')
                  ? l('Google से जुड़ा खाता', 'Linked via Google')
                  : profileForm.phone}
              </p>
            </div>
          </div>

          <div className="sm:w-56 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-muted">{l('प्रोफ़ाइल पूर्णता', 'Profile Completion')}</span>
              <span className="font-mono text-forest dark:text-sage">{toEnglishDigits(completionPercentage)}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-secondary overflow-hidden border border-border-subtle">
              <div className="h-full bg-forest rounded-full transition-all" style={{ width: `${completionPercentage}%` }} />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-surface-secondary border border-border-subtle" role="tablist">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] cursor-pointer transition-colors ${
                  active ? 'bg-forest text-white shadow-xs' : 'text-secondary hover:text-primary hover:bg-surface'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── TAB 1: PERSONAL DETAILS ── */}
        {activeTab === 'personal' && (
          <form onSubmit={handleProfileSave} className="clean-card p-6 space-y-5">
            <h2 className="font-serif font-bold text-lg text-primary border-b border-border-subtle pb-3">
              {l('बुनियादी पहचान एवं पता', 'Basic Identity & Address')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={l('पूरा नाम', 'Full Name')}
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                leftIcon={User}
              />
              <Input
                label={l('उपयोगकर्ता नाम (Username)', 'Username')}
                value={profileForm.username}
                onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
                leftIcon={Smartphone}
              />
              <Input
                label={l('मोबाइल नंबर', 'Phone Number')}
                value={
                  String(profileForm.phone || '').startsWith('g_')
                    ? l('Google से लिंक (फ़ोन नहीं)', 'Linked via Google')
                    : profileForm.phone
                }
                disabled
                leftIcon={Phone}
              />
              <Input
                label={l('ईमेल', 'Email')}
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                leftIcon={Mail}
              />
              <Input
                label={l('आयु (वर्ष)', 'Age (Years)')}
                type="number"
                value={profileForm.age}
                onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}
              />
              <div>
                <label htmlFor="profile-gender" className="block text-xs sm:text-sm font-semibold text-primary mb-1.5">
                  {l('लिंग (Gender)', 'Gender')}
                </label>
                <select
                  id="profile-gender"
                  aria-label={l('लिंग (Gender)', 'Gender')}
                  value={profileForm.gender}
                  onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-border-strong bg-surface text-sm text-primary"
                >
                  <option value="Not Specified">{l('अनिर्दिष्ट', 'Not Specified')}</option>
                  <option value="Female">{l('महिला', 'Female')}</option>
                  <option value="Male">{l('पुरुष', 'Male')}</option>
                  <option value="Other">{l('अन्य', 'Other')}</option>
                </select>
              </div>
              <Input
                label={l('गांव / कस्बा', 'Village / Town')}
                value={profileForm.village}
                onChange={(e) => setProfileForm({ ...profileForm, village: e.target.value })}
                leftIcon={MapPin}
              />
              <Input
                label={l('जिला एवं राज्य', 'District')}
                value={profileForm.district}
                onChange={(e) => setProfileForm({ ...profileForm, district: e.target.value })}
              />
            </div>

            <div className="flex justify-end pt-2 border-t border-border-subtle">
              <Button type="submit" variant="primary" leftIcon={Save} isLoading={savingProfile}>
                {l('प्रोफ़ाइल सुरक्षित करें', 'Save Profile')}
              </Button>
            </div>
          </form>
        )}

        {/* ── TAB 2: HEALTH SAFEGUARDS OR WORKER ROLE + PASSWORD ── */}
        {activeTab === 'health_or_role' && (
          <div className="space-y-6">
            <form onSubmit={handleProfileSave} className="clean-card p-6 space-y-5">
              <h2 className="font-serif font-bold text-lg text-primary border-b border-border-subtle pb-3">
                {isPatient
                  ? l('चिकित्सकीय सुरक्षा एवं आपातकालीन संपर्क', 'Clinical Safeguards & Emergency Contact')
                  : l('फील्ड कार्यकर्ता विवरण व पहचान', 'Assigned Health Centre & Worker Credentials')}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label={l('रक्त समूह (Blood Group)', 'Blood Group')}
                  value={profileForm.blood_group}
                  onChange={(e) => setProfileForm({ ...profileForm, blood_group: e.target.value })}
                  placeholder="O+, B+, AB+"
                />
                {isPatient ? (
                  <Input
                    label={l('ABHA स्वास्थ्य आईडी (वैकल्पिक)', 'ABHA Health ID (Optional)')}
                    value={profileForm.abha_id}
                    onChange={(e) => setProfileForm({ ...profileForm, abha_id: e.target.value })}
                    placeholder="14-digit ABHA number"
                  />
                ) : (
                  <>
                    <Input
                      label={l('कार्यकर्ता आईडी (Worker ID)', 'Worker / Staff ID')}
                      value={profileForm.worker_id}
                      onChange={(e) => setProfileForm({ ...profileForm, worker_id: e.target.value })}
                    />
                    <Input
                      label={l('संबद्ध PHC / CHC केंद्र', 'Assigned PHC / CHC')}
                      value={profileForm.assigned_phc}
                      onChange={(e) => setProfileForm({ ...profileForm, assigned_phc: e.target.value })}
                    />
                  </>
                )}

                <Input
                  label={l('आपातकालीन संपर्क व्यक्ति', 'Emergency Contact Name')}
                  value={profileForm.emergency_contact_name}
                  onChange={(e) => setProfileForm({ ...profileForm, emergency_contact_name: e.target.value })}
                />
                <Input
                  label={l('आपातकालीन संपर्क फ़ोन', 'Emergency Contact Phone')}
                  value={profileForm.emergency_contact_phone}
                  onChange={(e) => setProfileForm({ ...profileForm, emergency_contact_phone: e.target.value })}
                />
              </div>

              {isPatient && (
                <div className="space-y-3 pt-2">
                  <label className="text-xs sm:text-sm font-semibold text-primary block">
                    {l('ज्ञात दीर्घकालिक स्थितियां (Comorbidities)', 'Pre-existing Health Conditions')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {COMMON_CONDITIONS.map((cond) => {
                      const active = profileForm.comorbidities.includes(cond.en);
                      return (
                        <button
                          key={cond.id}
                          type="button"
                          onClick={() => toggleCondition(cond.en)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold border min-h-[44px] cursor-pointer transition-colors ${
                            active
                              ? 'bg-forest text-white border-forest'
                              : 'bg-surface-secondary text-primary border-border-subtle hover:border-border-strong'
                          }`}
                        >
                          {l(cond.hi, cond.en)}
                        </button>
                      );
                    })}
                  </div>
                  <Input
                    label={l('एलर्जी या अन्य नोट्स', 'Known Allergies / Drug Notes')}
                    value={profileForm.allergies}
                    onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                    placeholder={l('जैसे: पेनिसिलिन, धूल एलर्जी...', 'e.g. Sulfa drugs, dust allergy...')}
                  />
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-border-subtle">
                <Button type="submit" variant="primary" leftIcon={Save} isLoading={savingProfile}>
                  {l('सुरक्षा विवरण सेव करें', 'Save Safeguards')}
                </Button>
              </div>
            </form>

            {/* Change Password Card */}
            <form onSubmit={handlePwdRhfSubmit(handlePasswordChange)} className="clean-card p-6 space-y-4" noValidate>
              <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
                <KeyRound className="w-5 h-5 text-terracotta" />
                <h2 className="font-serif font-bold text-lg text-primary">
                  {l('पासवर्ड बदलें (Account Security)', 'Change Account Password')}
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label={l('वर्तमान पासवर्ड', 'Current Password')}
                  type="password"
                  leftIcon={Lock}
                  error={pwdErrors.oldPassword?.message || ''}
                  {...registerPwd('oldPassword')}
                />
                <Input
                  label={l('नया पासवर्ड', 'New Password')}
                  type="password"
                  leftIcon={Lock}
                  error={pwdErrors.newPassword?.message || ''}
                  {...registerPwd('newPassword')}
                />
                <Input
                  label={l('पासवर्ड पुष्टि करें', 'Confirm New Password')}
                  type="password"
                  leftIcon={Lock}
                  error={pwdErrors.confirmPassword?.message || ''}
                  {...registerPwd('confirmPassword')}
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="secondary" isLoading={changingPassword}>
                  {l('पासवर्ड अपडेट करें', 'Update Password')}
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* ── TAB 3: VOICE, LANGUAGE & ACCESSIBILITY ── */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Theme & Accessibility */}
            <div className="clean-card p-6 space-y-5">
              <h2 className="font-serif font-bold text-lg text-primary border-b border-border-subtle pb-3">
                {l('प्रदर्शन व सुगमता नियंत्रण', 'Display & Accessibility Controls')}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-sage-wash border border-forest/20 flex items-center justify-between gap-3 md:col-span-2">
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-5 h-5 text-forest dark:text-sage shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-primary">{l('आसान मोड (Easy Mode — बड़े बटन और सरल लेआउट)', 'Easy Mode (Larger Text, Simplified View)')}</p>
                      <p className="text-xs text-secondary">{l('वरिष्ठ नागरिकों व कम साक्षरता वाले उपयोगकर्ताओं के लिए स्पष्ट बटन व कम तकनीकी विवरण', 'Ideal for older adults or low-literacy users — hides secondary cards and increases touch targets')}</p>
                    </div>
                  </div>
                  <Switch checked={easyMode} onChange={toggleEasyMode} aria-label={l('आसान मोड टॉगल करें', 'Toggle Easy Mode')} />
                </div>

                <div className="p-4 rounded-2xl bg-surface-secondary flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {theme === 'dark' ? <Moon className="w-5 h-5 text-sage" /> : <Sun className="w-5 h-5 text-terracotta" />}
                    <div>
                      <p className="text-sm font-bold text-primary">{l('रात्रि मोड (Dark Mode)', 'Night Sanctuary Theme')}</p>
                      <p className="text-xs text-secondary">{l('कम रोशनी में आंखों को आराम', 'Reduces glare in dark rooms')}</p>
                    </div>
                  </div>
                  <Switch checked={theme === 'dark'} onChange={toggleTheme} aria-label="Toggle dark mode" />
                </div>

                <div className="p-4 rounded-2xl bg-surface-secondary flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Eye className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    <div>
                      <p className="text-sm font-bold text-primary">{l('धूप मोड (High Contrast)', 'Sunlight High Contrast')}</p>
                      <p className="text-xs text-secondary">{l('तेज़ धूप में स्पष्ट पठनीयता', 'Maximum contrast outdoors')}</p>
                    </div>
                  </div>
                  <Switch checked={highContrast} onChange={toggleHighContrast} aria-label="Toggle high contrast mode" />
                </div>

                <div className="p-4 rounded-2xl bg-surface-secondary flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-5 h-5 text-forest dark:text-sage" />
                    <div>
                      <p className="text-sm font-bold text-primary">{l('सरल एनीमेशन (Reduced Motion)', 'Reduce Motion')}</p>
                      <p className="text-xs text-secondary">{l('धीमे फ़ोन व शांत दृश्य हेतु', 'Calmer transitions on budget devices')}</p>
                    </div>
                  </div>
                  <Switch checked={reducedMotion} onChange={toggleReducedMotion} aria-label="Toggle reduced motion" />
                </div>

                <div className="p-4 rounded-2xl bg-surface-secondary flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-primary">{l('अक्षर का आकार', 'Text Size Scale')}</p>
                    <p className="text-xs text-secondary">{toEnglishDigits(textScale.toFixed(1))}x ({l('0.9x से 1.4x', '0.9x to 1.4x')})</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => setTextScale(Math.max(0.9, +(textScale - 0.1).toFixed(1)))}>A-</Button>
                    <Button size="sm" variant="secondary" onClick={() => setTextScale(Math.min(1.4, +(textScale + 0.1).toFixed(1)))}>A+</Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Language Picker */}
            <div className="clean-card p-6 space-y-5">
              <h2 className="font-serif font-bold text-lg text-primary border-b border-border-subtle pb-3">
                {l('पसंदीदा भाषा व बोली', 'Interface & Consultation Language')}
              </h2>

              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  {l('प्रमुख क्षेत्रीय व संवादात्मक भाषाएं', 'Primary & Regional Languages')}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {CORE_LANGUAGES.map((langItem) => {
                    const selected = profileForm.language_preference === langItem.code;
                    return (
                      <button
                        key={langItem.code}
                        type="button"
                        onClick={() => {
                          setProfileForm({ ...profileForm, language_preference: langItem.code });
                          if (['hi', 'en', 'hinglish', 'garh'].includes(langItem.code)) {
                            setLanguage(langItem.code);
                          }
                        }}
                        className={`p-3 rounded-xl border text-center cursor-pointer transition-all min-h-[58px] ${
                          selected
                            ? 'bg-forest text-white border-forest shadow-xs'
                            : 'bg-surface-secondary text-primary border-border-subtle hover:border-border-strong'
                        }`}
                      >
                        <div className="text-sm font-bold">{langItem.native}</div>
                        <div className={`text-xs ${selected ? 'text-white/80' : 'text-muted'}`}>{langItem.nameEn}</div>
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs font-bold uppercase tracking-wider text-muted pt-3">
                  {l('अन्य भारतीय भाषाएं (Bhashini / Voice Engine)', 'Additional Indic Voice Languages')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {INDIC_LANGUAGES.map((langItem) => {
                    const selected = profileForm.language_preference === langItem.code;
                    return (
                      <button
                        key={langItem.code}
                        type="button"
                        onClick={() => setProfileForm({ ...profileForm, language_preference: langItem.code })}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          selected ? 'bg-forest text-white border-forest' : 'bg-surface border-border-subtle text-secondary hover:text-primary'
                        }`}
                      >
                        {langItem.native} ({langItem.nameEn})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Voice Speed & Provider */}
              <div className="pt-4 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-primary block mb-2">
                    {l('आवाज़ बोलने की गति (Voice Speed)', 'Audio Narration Speed')}
                  </label>
                  <div className="flex gap-2">
                    {[
                      { val: '0.85', label: l('धीमी (0.85x)', 'Slow') },
                      { val: '1.0', label: l('सामान्य (1.0x)', 'Normal') },
                      { val: '1.15', label: l('तेज़ (1.15x)', 'Fast') },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setTtsSpeed(opt.val)}
                        className={`flex-1 py-2.5 rounded-xl text-xs font-bold border min-h-[44px] cursor-pointer ${
                          ttsSpeed === opt.val ? 'bg-forest text-white border-forest' : 'bg-surface-secondary text-primary border-border-subtle'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-end justify-end">
                  <Button variant="primary" leftIcon={Save} isLoading={savingSettings} onClick={handleSettingsSave}>
                    {l('आवाज़ व भाषा प्राथमिकता सेव करें', 'Save Audio Preferences')}
                  </Button>
                </div>
              </div>
            </div>

            <div className="clean-card p-6">
              <VoiceProviderSwitcher mode="settings-card" defaultExpanded={true} />
            </div>
          </div>
        )}

        {/* ── TAB 4: ACTIVITY LOG ── */}
        {activeTab === 'activity' && (
          <div className="clean-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <h2 className="font-serif font-bold text-lg text-primary">
                  {l('हाल की स्वास्थ्य एवं खाता गतिविधि', 'Recent Account & Care Activity')}
                </h2>
                <p className="text-xs text-muted">
                  {l(`कुल ${toEnglishDigits(activityTotal)} लॉग दर्ज`, `${toEnglishDigits(activityTotal)} activity records logged`)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isAsha && (
                  <div className="flex bg-surface-secondary rounded-xl p-1 border border-border-subtle">
                    <button
                      type="button"
                      onClick={() => setAshaScope('my')}
                      className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${ashaScope === 'my' ? 'bg-forest text-white' : 'text-secondary'}`}
                    >
                      {l('मेरा', 'Mine')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAshaScope('village')}
                      className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${ashaScope === 'village' ? 'bg-forest text-white' : 'text-secondary'}`}
                    >
                      {l('गाँव', 'Village')}
                    </button>
                  </div>
                )}

                <select
                  aria-label={l('गतिविधि फ़िल्टर', 'Filter activity events')}
                  value={activityFilter}
                  onChange={(e) => setActivityFilter(e.target.value)}
                  className="h-11 min-h-[44px] px-3 rounded-xl border border-border-subtle bg-surface text-xs font-semibold text-primary"
                >
                  <option value="ALL">{l('सभी गतिविधि', 'All Events')}</option>
                  <option value="CONSULTATION">{l('परामर्श', 'Consultations')}</option>
                  <option value="SCREENING">{l('स्क्रीनिंग', 'Screenings')}</option>
                  <option value="EMERGENCY_SOS">{l('108 SOS अलर्ट', 'Emergency SOS')}</option>
                  <option value="LOGIN">{l('लॉगिन', 'Logins')}</option>
                </select>

                <Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={loadActivities}>
                  {l('रीफ्रेश', 'Refresh')}
                </Button>
              </div>
            </div>

            {loadingActivity ? (
              <SkeletonLoader variant="list-item" count={4} />
            ) : activities.length === 0 ? (
              <p className="text-sm text-secondary text-center py-10">
                {l('इस श्रेणी में अभी कोई गतिविधि दर्ज नहीं है।', 'No activity events recorded for this filter yet.')}
              </p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {activities.map((item, idx) => (
                  <div key={item.id || idx} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <span className={`inline-block text-xs font-bold px-2.5 py-0.5 rounded-full border ${getActionBadge(item.action)}`}>
                        {item.action}
                      </span>
                      <p className="text-sm text-primary font-medium">{item.description || item.details || 'Activity logged'}</p>
                    </div>
                    <span className="text-xs font-mono text-muted shrink-0">
                      {item.created_at ? toEnglishDigits(new Date(item.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })) : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
