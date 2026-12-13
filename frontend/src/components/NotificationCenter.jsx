import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, X, AlertTriangle } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { useLanguage } from '../context/LanguageContext';
import { NOTIFICATION_CATEGORIES } from '../lib/notificationEngine';
import toast from 'react-hot-toast';
import { CATEGORY_META, defaultDatetimeLocalPlusHours } from '../lib/reminderPresentation';
export function LiveNotificationBanner() {
  const { visibleDueToasts, acknowledgeReminder, snoozeToastLocally, openDrawer } = useNotifications();
  const { isHindi, l } = useLanguage();
  const navigate = useNavigate();

  if (!visibleDueToasts || visibleDueToasts.length === 0) return null;

  const activeItem = visibleDueToasts[0];
  const meta = CATEGORY_META[activeItem.category] || CATEGORY_META.medicine;
  const Icon = meta.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="live-notification-banner"
      className="fixed bottom-4 right-3 left-3 sm:left-auto sm:w-[400px] z-[80] rounded-2xl bg-surface border-2 border-forest/40 dark:border-sage/40 shadow-2xl p-4 animate-fadeIn text-primary"
    >
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${meta.accent}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${meta.badge}`}>
              {isHindi ? meta.labelHi : meta.labelEn}
            </span>
            <div className="flex items-center gap-1">
              {visibleDueToasts.length > 1 && (
                <button
                  type="button"
                  onClick={openDrawer}
                  className="text-[11px] font-bold text-forest dark:text-sage underline cursor-pointer"
                >
                  +{visibleDueToasts.length - 1} {l('और', 'more')}
                </button>
              )}
              <button
                type="button"
                onClick={() => snoozeToastLocally(activeItem)}
                aria-label="Hide alert toast"
                className="p-1 rounded-lg text-muted hover:text-primary hover:bg-surface-secondary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <h4 className="font-serif font-bold text-sm text-primary mt-1 leading-snug">
            {activeItem.title}
          </h4>
          <p className="text-xs text-secondary mt-0.5 leading-relaxed">
            {activeItem.body}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 mt-3">
            {activeItem.category === 'followup' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    acknowledgeReminder(activeItem.id || activeItem.client_uid, 'better');
                    toast.success(l('बहुत अच्छा! आगे भी ध्यान रखें।', 'Glad you feel better! Check-in saved.'));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                >
                  {l('बेहतर हूँ ✓', 'Feeling Better ✓')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const query = activeItem.meta?.queryText || activeItem.meta?.condition || activeItem.title;
                    const conv = activeItem.meta?.conversationId || '';
                    acknowledgeReminder(activeItem.id || activeItem.client_uid, 'same');
                    navigate(
                      `/mitra/chat?followup=${encodeURIComponent(query)}${conv ? `&conv=${encodeURIComponent(conv)}` : ''}`
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-bold cursor-pointer"
                >
                  {l('वही स्थिति • फिर पूछें', 'Same • Re-consult')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const query = activeItem.meta?.queryText || activeItem.meta?.condition || activeItem.title;
                    acknowledgeReminder(activeItem.id || activeItem.client_uid, 'worse');
                    navigate(`/mitra/chat?followup=${encodeURIComponent(`Symptoms worsened for: ${query}`)}&urgent=1`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>{l('तबीयत बिगड़ी', 'Worse')}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    acknowledgeReminder(
                      activeItem.id || activeItem.client_uid,
                      activeItem.category === 'medicine' ? 'taken' : 'done'
                    );
                    toast.success(l('रिमाइंडर पूर्ण चिह्नित किया गया।', 'Marked completed!'));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-forest text-white text-xs font-bold hover:opacity-90 cursor-pointer"
                >
                  {activeItem.category === 'medicine'
                    ? l('दवा ली ✓', 'Taken ✓')
                    : l('अभ्यास पूर्ण ✓', 'Done ✓')}
                </button>
                {(activeItem.category === 'yoga' || activeItem.category === 'meditation') && (
                  <button
                    type="button"
                    onClick={() => {
                      snoozeToastLocally(activeItem);
                      navigate(
                        activeItem.target_url ||
                        NOTIFICATION_CATEGORIES[activeItem.category].defaultUrl
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-sage-wash text-forest dark:text-sage text-xs font-bold cursor-pointer"
                  >
                    {l('अभी शुरू करें →', 'Open Session →')}
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => {
                acknowledgeReminder(activeItem.id || activeItem.client_uid, 'snooze', { snoozeMinutes: 30 });
                toast(l('30 मिनट के लिए टाला गया', 'Snoozed for 30 minutes'));
              }}
              className="px-2.5 py-1.5 rounded-lg bg-surface-secondary border border-border-subtle text-xs font-semibold text-secondary hover:text-primary cursor-pointer"
            >
              {l('30 मि. बाद', 'Snooze 30m')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NotificationBell() {
  const { dueCount, openDrawer } = useNotifications();
  const { isHindi } = useLanguage();

  return (
    <button
      type="button"
      onClick={openDrawer}
      aria-label={isHindi ? 'स्वास्थ्य सूचनाएँ खोलें' : 'Open health notifications'}
      data-testid="navbar-notification-bell"
      className="relative min-w-[40px] min-h-[40px] h-10 w-10 rounded-xl bg-surface border border-border-subtle hover:border-border-strong flex items-center justify-center text-primary cursor-pointer transition-colors"
    >
      <Bell className={`w-4 h-4 ${dueCount > 0 ? 'text-rose-600 animate-pulse' : 'text-forest dark:text-sage'}`} />
      {dueCount > 0 && (
        <span
          data-testid="notification-badge-count"
          className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs"
        >
          {dueCount > 9 ? '9+' : dueCount}
        </span>
      )}
    </button>
  );
}

export function WellnessReminderStrip({ category = 'yoga', defaultTitle, defaultBody, defaultTime = '06:30', dark = false }) {
  const { schedules, permission, requestPermission, scheduleReminder, openDrawer } = useNotifications();
  const { isHindi, l } = useLanguage();

  const existing = schedules.find((s) => s.category === category && s.status === 'active');
  const [timeVal, setTimeVal] = useState(existing?.time_of_day || defaultTime);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existing?.time_of_day) {
      setTimeVal(existing.time_of_day);
    }
  }, [existing?.time_of_day]);

  const handleSave = async () => {
    setSaving(true);
    try {
      if (permission === 'default') await requestPermission();
      await scheduleReminder({
        client_uid: existing?.client_uid || `daily-${category}`,
        category,
        title: defaultTitle,
        body: defaultBody,
        schedule_kind: 'daily',
        time_of_day: timeVal,
      });
      toast.success(
        isHindi
          ? `दैनिक ${category === 'yoga' ? 'योग' : 'ध्यान'} अलर्ट ${timeVal} पर सेट हो गया!`
          : `Daily ${category} alert set for ${timeVal}!`
      );
    } catch {
      toast.error(l('अलर्ट सहेजने में त्रुटि', 'Could not save reminder'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border bg-surface border-border-subtle text-primary shadow-xs"
    >
      <div className="flex items-center gap-2 min-w-0">
        <BellRing className="w-4 h-4 shrink-0 text-forest dark:text-sage" />
        <div className="min-w-0">
          <p className="text-xs font-bold truncate">
            {existing
              ? l(`दैनिक रिमाइंडर: ${existing.time_of_day || timeVal}`, `Daily Alert: ${existing.time_of_day || timeVal}`)
              : l(
                `दैनिक ${category === 'yoga' ? 'योग' : 'ध्यान'} समय चुनें`,
                `Set Daily ${category === 'yoga' ? 'Yoga' : 'Meditation'} Reminder`
              )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <input
          type="time"
          value={timeVal}
          onChange={(e) => setTimeVal(e.target.value)}
          aria-label={`Daily ${category} reminder time`}
          className="px-2 py-1 rounded-lg border text-xs font-semibold bg-surface-secondary border-border-subtle text-primary"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-3 py-1.5 rounded-lg bg-forest text-white text-xs font-bold hover:opacity-90 cursor-pointer"
        >
          {saving ? '...' : existing ? l('अपडेट', 'Update') : l('सेट करें', 'Set Alert')}
        </button>
        <button
          type="button"
          onClick={openDrawer}
          className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer bg-surface-secondary border-border-subtle text-secondary hover:text-primary"
        >
          {l('सभी', 'All')}
        </button>
      </div>
    </div>
  );
}

export function ConsultationReminderBar({
  conversationId,
  condition = 'Health Recovery',
  remedies = [],
  queryText = '',
}) {
  const { permission, requestPermission, scheduleReminder, openDrawer } = useNotifications();
  const { isHindi, l } = useLanguage();

  const primaryRemedy = remedies?.[0];
  const [medTime, setMedTime] = useState('08:00');
  const [followDelayMin, setFollowDelayMin] = useState('360');
  const [customFollowDt, setCustomFollowDt] = useState(() => defaultDatetimeLocalPlusHours(6));
  const [medSaved, setMedSaved] = useState(false);
  const [followSaved, setFollowSaved] = useState(false);

  const handleSaveMedicine = async () => {
    if (!primaryRemedy) return;
    if (permission === 'default') await requestPermission();
    await scheduleReminder({
      client_uid: `med-${conversationId || 'chat'}-${(primaryRemedy.remedy_name || 'dose').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
      category: 'medicine',
      title: primaryRemedy.remedy_name || 'Ayurvedic Remedy',
      body: primaryRemedy.dosage || primaryRemedy.remedy_text?.slice(0, 120) || l('समय पर अपनी औषधि लें।', 'Time to take your recommended remedy.'),
      schedule_kind: 'daily',
      time_of_day: medTime,
      meta: { conversationId, condition },
    });
    setMedSaved(true);
    toast.success(
      isHindi ? `दवा का अलर्ट रोज़ ${medTime} बजे के लिए सेट हो गया!` : `Daily medicine alert set for ${medTime}!`
    );
  };

  const handleSaveFollowUp = async (delayValue = followDelayMin) => {
    if (permission === 'default') await requestPermission();
    const isCustom = delayValue === 'custom';
    const uid = `fu-${conversationId || Date.now()}`;
    await scheduleReminder({
      client_uid: uid,
      category: 'followup',
      title: l(`हालचाल जाँच: ${condition}`, `Health Check-In: ${condition}`),
      body: queryText
        ? l(`आपने पूछा था: "${queryText}" — अब आपकी तबीयत कैसी है?`, `Follow-up on "${queryText}" — how are you feeling now?`)
        : l('पिछले परामर्श के बाद अब आप कैसा महसूस कर रहे हैं?', 'How is your health progressing since your last consultation?'),
      schedule_kind: 'once',
      delay_minutes: isCustom ? null : Number(delayValue),
      next_due_at: isCustom && customFollowDt ? new Date(customFollowDt).toISOString() : null,
      meta: { conversationId, condition, queryText, followUpId: uid },
    });
    setFollowSaved(true);
    toast.success(l('स्वास्थ्य हालचाल रिमाइंडर सेट हो गया!', 'Health follow-up alert scheduled!'));
  };

  return (
    <div className="mt-2.5 p-3 rounded-2xl bg-surface-secondary/75 border border-border-subtle space-y-2.5 text-primary">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-forest dark:text-sage flex items-center gap-1.5">
          <BellRing className="w-3.5 h-3.5" />
          <span>{l('लाइव दवा व हालचाल रिमाइंडर सेट करें', 'Schedule Live Reminders')}</span>
        </span>
        <button
          type="button"
          onClick={openDrawer}
          className="text-[11px] font-semibold text-muted hover:text-primary underline cursor-pointer"
        >
          {l('सभी रिमाइंडर देखें', 'Manage All')}
        </button>
      </div>

      {primaryRemedy && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-surface p-2 rounded-xl border border-border-subtle">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">💊 {primaryRemedy.remedy_name}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="time"
              value={medTime}
              onChange={(e) => {
                setMedTime(e.target.value);
                setMedSaved(false);
              }}
              aria-label="Medicine reminder time"
              className="px-2 py-1 rounded-lg border border-border-subtle bg-surface-secondary text-xs font-semibold text-primary"
            />
            <button
              type="button"
              onClick={handleSaveMedicine}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${medSaved ? 'bg-emerald-600 text-white' : 'bg-forest text-white hover:opacity-90'
                }`}
            >
              {medSaved ? l('सेट ✓', 'Set ✓') : l('दवा अलर्ट', 'Set Dose')}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 bg-surface p-2 rounded-xl border border-border-subtle">
        <span className="text-xs font-semibold text-secondary">
          🩺 {l('स्वास्थ्य जाँच कब पूछें?', 'Check on your health in:')}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={followDelayMin}
            onChange={(e) => {
              setFollowDelayMin(e.target.value);
              setFollowSaved(false);
            }}
            aria-label="Follow-up delay"
            className="px-2 py-1 rounded-lg border border-border-subtle bg-surface-secondary text-xs font-semibold text-primary"
          >
            <option value="5">5 min (Quick)</option>
            <option value="120">2 hours</option>
            <option value="360">6 hours</option>
            <option value="720">12 hours</option>
            <option value="1440">24 hours</option>
            <option value="custom">Custom time</option>
          </select>
          {followDelayMin === 'custom' && (
            <input
              type="datetime-local"
              value={customFollowDt}
              onChange={(e) => {
                setCustomFollowDt(e.target.value);
                setFollowSaved(false);
              }}
              className="px-2 py-1 rounded-lg border border-border-subtle bg-surface-secondary text-xs text-primary"
            />
          )}
          <button
            type="button"
            onClick={() => handleSaveFollowUp(followDelayMin)}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${followSaved ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white hover:opacity-90'
              }`}
          >
            {followSaved ? l('निर्धारित ✓', 'Scheduled ✓') : l('अलर्ट सेट करें', 'Remind Me')}
          </button>
        </div>
      </div>
    </div>
  );
}

const NotificationDrawer = React.lazy(() => import('./NotificationDrawer'));

export default function NotificationCenter() {
  const { drawerOpen, closeDrawer } = useNotifications();
  const { l } = useLanguage();
  const [opened, setOpened] = useState(false);
  // Keep unfinished reminders intact across close and reopen.
  useEffect(() => {
    if (drawerOpen) setOpened(true);
  }, [drawerOpen]);
  if (!opened && !drawerOpen) return null;
  return (
    <React.Suspense fallback={drawerOpen && (
      <button type="button" onClick={closeDrawer} className="fixed top-20 right-4 z-[90] rounded-xl bg-card text-primary p-4 shadow-xl">
        {l('रिमाइंडर खुल रहे हैं… रद्द करें', 'Opening reminders… Cancel')}
      </button>
    )}>
      <NotificationDrawer />
    </React.Suspense>
  );
}
