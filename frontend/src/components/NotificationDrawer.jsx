import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, CheckCircle2, Clock, Pause, Play, Plus, Send, Smartphone, Trash2, X } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { useLanguage } from '../context/LanguageContext';
import { isScheduleDue } from '../lib/notificationEngine';
import toast from 'react-hot-toast';
import { CATEGORY_META, defaultDatetimeLocalPlusHours } from '../lib/reminderPresentation';
import * as Dialog from '@radix-ui/react-dialog';

function formatDueRelative(isoStr, isHindi, nowMs) {
  if (!isoStr) return '';
  const dueMs = new Date(isoStr).getTime();
  if (!Number.isFinite(dueMs)) return '';
  const diffMin = Math.round((dueMs - nowMs) / 60000);
  const dt = new Date(dueMs);
  const timeFmt = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateFmt = dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
  if (diffMin <= 0) {
    const overdue = Math.abs(diffMin);
    if (overdue < 1) return isHindi ? `अभी देय (${timeFmt})` : `Due now (${timeFmt})`;
    return isHindi ? `${overdue} मि. से लंबित` : `Due ${overdue}m ago`;
  }
  if (diffMin < 60) {
    return isHindi ? `${diffMin} मिनट में (${timeFmt})` : `In ${diffMin}m (${timeFmt})`;
  }
  return `${dateFmt}, ${timeFmt}`;
}

export default function NotificationDrawer() {
  const {
    schedules,
    dueCount,
    permission,
    prefs,
    drawerOpen,
    closeDrawer,
    requestPermission,
    scheduleReminder,
    updateReminder,
    removeReminder,
    acknowledgeReminder,
    savePreferences,
    sendTestNotification,
    nowTick,
  } = useNotifications();

  const { isHindi, l } = useLanguage();
  const navigate = useNavigate();

  const [category, setCategory] = useState('medicine');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [timeOfDay, setTimeOfDay] = useState('08:00');
  const [followupMode, setFollowupMode] = useState('delay'); // 'delay' | 'exact'
  const [followupDelayMin, setFollowupDelayMin] = useState(360);
  const [followupExactDt, setFollowupExactDt] = useState(() => defaultDatetimeLocalPlusHours(6));
  const [ntfyTopic, setNtfyTopic] = useState(prefs?.ntfy_topic || '');
  const [showPushSettings, setShowPushSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterCat, setFilterCat] = useState('all');

  useEffect(() => {
    setNtfyTopic(prefs?.ntfy_topic || '');
  }, [prefs?.ntfy_topic]);

  if (!drawerOpen) return null;

  const handleCategoryPick = (cat) => {
    setCategory(cat);
    if (cat === 'yoga') {
      if (!title) setTitle(l('दैनिक योग सत्र', 'Daily Yoga Session'));
      setTimeOfDay('06:30');
    } else if (cat === 'meditation') {
      if (!title) setTitle(l('प्रातः/संध्या ध्यान व प्राणायाम', 'Daily Meditation & Pranayama'));
      setTimeOfDay('20:30');
    } else if (cat === 'followup') {
      if (!title) setTitle(l('स्वास्थ्य स्थिति जाँच', 'Health Progress Follow-Up'));
    } else {
      setTimeOfDay('08:00');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const defaultTitle =
      category === 'yoga'
        ? 'Daily Yoga Session'
        : category === 'meditation'
          ? 'Daily Meditation & Pranayama'
          : category === 'followup'
            ? 'Health Check-In on Previous Consultation'
            : 'Medicine Dosage Reminder';
    const finalTitle = (title || defaultTitle).trim();
    const finalBody =
      (body || '').trim() ||
      (category === 'medicine'
        ? l('कृपया निर्धारित समय पर अपनी औषधि / काढ़ा लें।', 'Time to take your scheduled medicine or herbal remedy.')
        : category === 'yoga'
          ? l('15 मिनट का योग व स्ट्रेचिंग सत्र शुरू करें।', 'Time for your guided yoga and posture practice.')
          : category === 'meditation'
            ? l('श्वास-ध्यान व अनुलोम-विलोम का समय हो गया है।', 'Take a few peaceful minutes for Pranayama & Dhyan.')
            : l('पिछली समस्या में अब आपकी तबीयत कैसी है?', 'How are you feeling now compared to your earlier consultation?'));

    setSaving(true);
    try {
      if (permission === 'default') {
        await requestPermission();
      }
      await scheduleReminder({
        category,
        title: finalTitle,
        body: finalBody,
        schedule_kind: category === 'followup' ? 'once' : 'daily',
        time_of_day: category === 'followup' ? null : timeOfDay,
        delay_minutes: category === 'followup' && followupMode === 'delay' ? Number(followupDelayMin) : null,
        next_due_at:
          category === 'followup' && followupMode === 'exact' && followupExactDt
            ? new Date(followupExactDt).toISOString()
            : null,
        meta:
          category === 'followup'
            ? { queryText: finalBody, condition: finalTitle }
            : {},
      });
      setTitle('');
      setBody('');
      toast.success(l('लाइव रिमाइंडर सेट हो गया!', 'Live reminder scheduled!'));
    } catch {
      toast.error(l('रिमाइंडर सहेजने में त्रुटि हुई।', 'Could not save reminder.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNtfy = async () => {
    const clean = (ntfyTopic || '').trim();
    if (clean && !/^[a-zA-Z0-9_-]{4,120}$/.test(clean)) {
      toast.error(l('टॉपिक में कम से कम 4 अक्षर/अंक (- या _) हों।', 'Topic must be 4-120 chars using letters, numbers, - or _'));
      return;
    }
    try {
      await savePreferences({ ntfy_topic: clean, push_enabled: true });
      toast.success(l('मोबाइल पुश सेटिंग सहेजी गई।', 'Mobile push settings saved!'));
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('सेटिंग सहेजने में समस्या', 'Failed saving preferences'));
    }
  };

  const generatePrivateTopic = () => {
    const rand = `sanjeevani-${Math.random().toString(36).slice(2, 10)}`;
    setNtfyTopic(rand);
  };

  const handleTestAlert = async () => {
    const res = await sendTestNotification();
    if (res.browserDelivered) {
      toast.success(l('लाइव ब्राउज़र सूचना भेजी गई!', 'Live browser notification delivered!'));
    } else if (res.permission === 'denied') {
      toast.error(l('ब्राउज़र में नोटिफिकेशन ब्लॉक हैं — साइट सेटिंग से अनुमति दें।', 'Notifications are blocked in browser site settings.'));
    } else {
      toast(l('इन-ऐप अलर्ट सक्रिय है; ओएस अलर्ट हेतु अनुमति दें।', 'In-app alerts active; allow browser permission for OS alerts.'));
    }
    if (res.remoteResult?.delivered) {
      toast.success(`ntfy.sh push sent to ${res.remoteResult.topic}`);
    }
  };

  const filtered = schedules.filter((s) => filterCat === 'all' || s.category === filterCat);

  return (
    <Dialog.Root open={drawerOpen} onOpenChange={open => { if (!open) closeDrawer(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-xs" />
        <Dialog.Content aria-describedby={undefined}
          onCloseAutoFocus={event => {
            const trigger = document.querySelector('[data-testid="navbar-notification-bell"]');
            if (trigger) { event.preventDefault(); trigger.focus(); }
          }}
          className="fixed inset-y-0 right-0 z-[91] w-full max-w-lg bg-surface border-l border-border-subtle shadow-2xl flex flex-col text-primary">
        {/* Top Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-3 bg-surface-secondary/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-forest text-white flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Dialog.Title className="font-serif font-bold text-base text-primary truncate">
                  {l('लाइव स्वास्थ्य रिमाइंडर', 'Live Health Reminders')}
                </Dialog.Title>
                {dueCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                    {dueCount} {l('देय', 'due')}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted truncate">
                {l('दवा खुराक • योग • ध्यान • स्वास्थ्य हालचाल', 'Medicine • Yoga • Meditation • Follow-ups')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            className="w-11 h-11 rounded-xl bg-surface border border-border-subtle flex items-center justify-center text-secondary hover:text-primary cursor-pointer"
            aria-label={l('रिमाइंडर बंद करें', 'Close notifications panel')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* OS Browser Notification Permission & Test Bar */}
          <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle flex flex-wrap items-center justify-between gap-2.5">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-primary flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-forest dark:text-sage" />
                <span>
                  {permission === 'granted'
                    ? l('लाइव ब्राउज़र / फोन सूचनाएँ चालू हैं', 'Live Browser / PWA Alerts Enabled')
                    : permission === 'denied'
                      ? l('ब्राउज़र सूचनाएँ ब्लॉक हैं (इन-ऐप अलर्ट चालू)', 'OS Alerts Blocked (In-App Alerts Active)')
                      : l('रीयल-टाइम सूचनाएँ चालू करें', 'Enable Real-Time Device Alerts')}
                </span>
              </p>
              <p className="text-[11px] text-muted">
                {l('दवा और योग के समय मोबाइल/डेस्कटॉप अलर्ट पाएं', 'Receive live alerts for doses, yoga, meditation & check-ins')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {permission !== 'granted' && permission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={requestPermission}
                  className="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {l('अनुमति दें', 'Allow Alerts')}
                </button>
              )}
              <button
                type="button"
                onClick={handleTestAlert}
                className="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3 h-3" />
                <span>{l('टेस्ट अलर्ट', 'Test Alert')}</span>
              </button>
            </div>
          </div>

          {/* Add New Custom Reminder Form */}
          <form onSubmit={handleCreate} className="p-4 rounded-2xl border border-border-subtle bg-surface space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-forest dark:text-sage" />
                <span>{l('नया समय-बद्ध रिमाइंडर जोड़ें', 'Schedule New Reminder')}</span>
              </span>
            </div>

            {/* Category Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {Object.entries(CATEGORY_META).map(([key, meta]) => {
                const Icon = meta.icon;
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCategoryPick(key)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${active
                      ? 'bg-forest text-white border-forest shadow-xs'
                      : 'bg-surface-secondary/50 text-secondary border-border-subtle hover:border-border-strong'
                      }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{isHindi ? meta.labelHi : meta.labelEn.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-muted mb-1">
                  {category === 'medicine'
                    ? l('दवा / औषधि का नाम', 'Medicine / Remedy Name')
                    : category === 'followup'
                      ? l('किस लक्षण / सवाल के लिए?', 'Symptom / Query Topic')
                      : l('शीर्षक', 'Reminder Title')}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    category === 'medicine'
                      ? 'Tulsi Kadha / Paracetamol 500mg'
                      : category === 'yoga'
                        ? 'Morning Yoga & Stretching'
                        : category === 'meditation'
                          ? 'Anulom Vilom & Dhyan'
                          : 'Fever & throat soreness check-in'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-secondary/40 text-xs text-primary focus:outline-none focus:border-forest"
                />
              </div>

              {category !== 'followup' ? (
                <div>
                  <label className="block text-[11px] font-bold text-muted mb-1">
                    {l('दैनिक समय (आपका चुना समय)', 'Daily Alert Time')}
                  </label>
                  <input
                    type="time"
                    value={timeOfDay}
                    onChange={(e) => setTimeOfDay(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-secondary/40 text-xs font-semibold text-primary focus:outline-none focus:border-forest"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-muted mb-1">
                    {l('कब हालचाल पूछें?', 'Ask Health Status At')}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={followupMode === 'exact' ? 'exact' : String(followupDelayMin)}
                      onChange={(e) => {
                        if (e.target.value === 'exact') {
                          setFollowupMode('exact');
                        } else {
                          setFollowupMode('delay');
                          setFollowupDelayMin(Number(e.target.value));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-secondary/40 text-xs font-semibold text-primary focus:outline-none focus:border-forest"
                    >
                      <option value="5">5 mins (Quick test)</option>
                      <option value="120">2 hours later</option>
                      <option value="360">6 hours later</option>
                      <option value="720">12 hours later</option>
                      <option value="1440">24 hours later</option>
                      <option value="2880">48 hours later</option>
                      <option value="exact">Pick exact date & time</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {category === 'followup' && followupMode === 'exact' && (
              <div>
                <label className="block text-[11px] font-bold text-muted mb-1">
                  {l('सटीक तारीख और समय चुनें', 'Exact Check-In Date & Time')}
                </label>
                <input
                  type="datetime-local"
                  value={followupExactDt}
                  onChange={(e) => setFollowupExactDt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-secondary/40 text-xs text-primary focus:outline-none focus:border-forest"
                />
              </div>
            )}

            <div>
              <input
                type="text"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  category === 'medicine'
                    ? l('खुराक / निर्देश (जैसे: खाने के बाद 1 चम्मच गुनगुने पानी से)', 'Dosage / note (e.g. 1 tab after breakfast)')
                    : category === 'followup'
                      ? l('पिछले प्रश्न का विवरण', 'Previous query note (optional)')
                      : l('नोट या लक्ष्य (जैसे: 15 मिनट)', 'Note or target duration (e.g. 15 mins)')
                }
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-secondary/40 text-xs text-primary focus:outline-none focus:border-forest"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{saving ? l('सहेज रहे हैं...', 'Saving...') : l('रिमाइंडर सक्रिय करें', 'Set Live Reminder')}</span>
            </button>
          </form>

          {/* Filter Tabs + Scheduled Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                {l('आपके निर्धारित रिमाइंडर', 'Your Scheduled Reminders')} ({filtered.length})
              </h3>
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {['all', 'medicine', 'yoga', 'meditation', 'followup'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilterCat(f)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${filterCat === f
                      ? 'bg-forest text-white'
                      : 'bg-surface-secondary text-muted hover:text-primary'
                      }`}
                  >
                    {f === 'all' ? l('सभी', 'All') : (isHindi ? CATEGORY_META[f].labelHi : CATEGORY_META[f].labelEn.split(' ')[0])}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="p-6 text-center rounded-2xl border border-dashed border-border-subtle text-xs text-muted">
                {l(
                  'अभी कोई रिमाइंडर सेट नहीं है। ऊपर से दवा, योग, ध्यान या स्वास्थ्य जाँच समय सेट करें।',
                  'No reminders scheduled yet. Add a medicine, yoga, meditation, or follow-up reminder above.'
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.map((item) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.medicine;
                  const Icon = meta.icon;
                  const dueNow = isScheduleDue(item, nowTick);
                  return (
                    <div
                      key={item.client_uid || item.id}
                      className={`p-3 rounded-2xl border transition-all ${dueNow
                        ? 'bg-rose-500/5 border-rose-500/40'
                        : 'bg-surface border-border-subtle'
                        }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${meta.accent}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-primary truncate">{item.title}</p>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${item.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : item.status === 'paused'
                                  ? 'bg-gray-500/15 text-gray-500'
                                  : dueNow
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-surface-secondary text-secondary'
                                }`}
                            >
                              {item.status === 'completed'
                                ? l('पूर्ण', 'Done')
                                : item.status === 'paused'
                                  ? l('रोका गया', 'Paused')
                                  : formatDueRelative(item.next_due_at, isHindi, nowTick)}
                            </span>
                          </div>
                          <p className="text-[11px] text-secondary mt-0.5 line-clamp-2">{item.body}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {item.time_of_day && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-surface-secondary text-muted">
                                <Clock className="w-2.5 h-2.5" />
                                {item.time_of_day} {item.schedule_kind === 'daily' ? l('दैनिक', 'Daily') : ''}
                              </span>
                            )}
                            {item.status === 'active' && (
                              <button
                                type="button"
                                onClick={() =>
                                  acknowledgeReminder(
                                    item.id || item.client_uid,
                                    item.category === 'medicine' ? 'taken' : 'done'
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {item.category === 'medicine' ? l('दवा ली', 'Taken') : l('पूर्ण', 'Done')}
                              </button>
                            )}
                            {item.target_url && (
                              <button
                                type="button"
                                onClick={() => {
                                  closeDrawer();
                                  navigate(item.target_url);
                                }}
                                className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-surface-secondary text-forest dark:text-sage cursor-pointer"
                              >
                                {l('खोलें →', 'Open →')}
                              </button>
                            )}
                            {item.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateReminder(item.id || item.client_uid, {
                                    status: item.status === 'paused' ? 'active' : 'paused',
                                  })
                                }
                                className="p-1 rounded-md text-muted hover:text-primary cursor-pointer"
                                title={item.status === 'paused' ? 'Resume' : 'Pause'}
                              >
                                {item.status === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeReminder(item.id || item.client_uid)}
                              className="p-1 rounded-md text-muted hover:text-rose-600 cursor-pointer ml-auto"
                              title="Delete reminder"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Optional Free Mobile Background Push (ntfy.sh) */}
          <div className="rounded-2xl border border-border-subtle bg-surface-secondary/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPushSettings((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-primary cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-forest dark:text-sage" />
                <span>{l('फ़ोन बैकग्राउंड पुश अलर्ट (निःशुल्क ntfy.sh)', 'Phone Background Push (Free ntfy.sh)')}</span>
              </span>
              <span className="text-[11px] text-muted">{showPushSettings ? '▲' : '▼'}</span>
            </button>

            {showPushSettings && (
              <div className="px-4 pb-4 space-y-2.5 border-t border-border-subtle pt-3 text-xs">
                <p className="text-[11px] text-secondary leading-relaxed">
                  {l(
                    'ब्राउज़र बंद होने पर भी फ़ोन पर अलर्ट पाने के लिए निःशुल्क ntfy ऐप इंस्टॉल करें, नीचे एक निजी टॉपिक नाम जोड़ें और ऐप में उसी टॉपिक को सब्सक्राइब करें।',
                    'To receive alerts on Android/iOS even when the browser is closed, install the free ntfy app, subscribe to a private topic below, and save it here.'
                  )}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={ntfyTopic}
                    onChange={(e) => setNtfyTopic(e.target.value)}
                    placeholder="e.g. sanjeevani-myname-2026"
                    className="flex-1 px-3 py-2 rounded-xl border border-border-subtle bg-surface text-xs text-primary focus:outline-none focus:border-forest"
                  />
                  <button
                    type="button"
                    onClick={generatePrivateTopic}
                    className="btn-secondary px-2.5 py-2 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {l('नया बनाएं', 'Generate')}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveNtfy}
                    className="btn-primary px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    {l('सेव करें', 'Save Topic')}
                  </button>
                  <button
                    type="button"
                    onClick={handleTestAlert}
                    className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    {l('टेस्ट पुश भेजें', 'Send Test Push')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
