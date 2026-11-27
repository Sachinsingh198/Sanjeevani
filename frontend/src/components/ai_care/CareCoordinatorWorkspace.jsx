import React, { useState } from 'react';
import {
  ListChecks, Clock, AlertTriangle, CheckCircle2, Lock, Sparkles,
  CalendarPlus, Download, Play, Ban, RefreshCw, MessageSquarePlus, ShieldAlert
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../../context/LanguageContext';
import {
  adaptCoordinatorPlan,
  createAiCareReminder,
  downloadReminderIcs,
  evaluateCoordinator,
  loadCoordinatorDemo,
  performAiCareTaskAction,
} from '../../api/aiCareClient';

export default function CareCoordinatorWorkspace({
  sessionId,
  agentState,
  openrouterStatus,
  demoMode,
  onOpenSettings,
  onStateUpdated,
}) {
  const { l } = useLanguage();
  const [evaluating, setEvaluating] = useState(false);
  const [adapting, setAdapting] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [feedbackInput, setFeedbackInput] = useState('');
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState('');
  const [remTime, setRemTime] = useState('09:00');

  const coordinator = agentState?.coordinator || {};
  const metrics = coordinator?.metrics || {};
  const tasks = coordinator?.tasks || [];
  const reminders = coordinator?.reminders || [];
  const nextAction = coordinator?.next_recommended_action;

  const handleEvaluateDeterministic = async () => {
    setEvaluating(true);
    try {
      const ev = await evaluateCoordinator(sessionId);
      await onStateUpdated?.({ ...agentState, coordinator: ev, reminders: ev.reminders });
      toast.success(
        l(
          'सभी कार्यों की स्थिति व समय-सीमा सत्यापित की गई (0 LLM कॉल)।',
          'Task states, dependencies & overdue checks evaluated deterministically (zero LLM cost).'
        )
      );
    } catch {
      toast.error('Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleLoadDemoC = async () => {
    setLoadingDemo(true);
    try {
      const nextState = await loadCoordinatorDemo(sessionId);
      await onStateUpdated?.(nextState);
      toast.success(l('डेमो C कार्य सूची लोड हुई।', 'Demo C Coordinator backlog loaded!'));
    } catch {
      toast.error('Failed to load Demo C.');
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleTaskAction = async (taskId, action) => {
    try {
      const nextState = await performAiCareTaskAction(taskId, {
        session_id: sessionId,
        action,
      });
      await onStateUpdated?.(nextState);
      toast.success(l('कार्य अद्यतन हुआ।', `Task updated cleanly (${action}).`));
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Task update failed.');
    }
  };

  const handleAdaptPlan = async (e) => {
    e.preventDefault();
    if (!feedbackInput.trim()) return;
    setAdapting(true);
    try {
      const res = await adaptCoordinatorPlan({
        session_id: sessionId,
        feedback: feedbackInput.trim(),
        demo_mode: Boolean(demoMode),
      });
      if (res?.openrouter_config_required) {
        toast.error(res.error);
        onOpenSettings?.();
        return;
      }
      if (res?.state) {
        await onStateUpdated?.(res.state);
      }
      setFeedbackInput('');
      toast.success(res?.recommendation_summary || 'Plan revised with proposed tasks awaiting approval.');
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Plan adaptation blocked or failed.');
    } finally {
      setAdapting(false);
    }
  };

  const handleCreateReminder = async (e) => {
    e.preventDefault();
    if (!remTitle.trim() || !remDate) {
      toast.error(l('शीर्षक व दिनांक दर्ज करें।', 'Enter reminder title and date.'));
      return;
    }
    try {
      const res = await createAiCareReminder({
        session_id: sessionId,
        title: remTitle.trim(),
        remind_date: remDate,
        remind_time: remTime || '09:00',
      });
      setRemTitle('');
      if (res?.state) await onStateUpdated?.(res.state);
      toast.success(l('इन-ऐप रिमाइंडर सहेजा गया।', 'Validated in-app pending reminder saved cleanly.'));
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Invalid reminder.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Deterministic Evaluation Control */}
      <section className="clean-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold">
              <ListChecks className="w-3.5 h-3.5" />
              <span>Feature 3 • Autonomous Care Coordinator</span>
            </span>
            <h2 className="font-serif font-bold text-xl text-primary">
              {l('निरंतर देखभाल समन्वयक व निर्भरता ट्रैकर', 'Persistent Care Coordinator & Task State Evaluator')}
            </h2>
            <p className="text-xs sm:text-sm text-secondary max-w-3xl">
              {l(
                'दस्तावेज़ों, आवाज़ आदेशों व स्वास्थ्य योजनाओं के कार्यों की निर्भरता, बकाया समय-सीमा और प्रगति को शून्य अनावश्यक LLM कॉल के ट्रैक करता है।',
                'Tracks tasks created across Document Intelligence and Voice-to-Action, monitors dependencies and overdue items deterministically, and proposes feedback-based plan adjustments gated behind approval.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleEvaluateDeterministic}
              disabled={evaluating}
              className="btn-primary min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} />
              <span>{l('स्थिति जांचें (0 LLM लागत)', 'Evaluate Task States')}</span>
            </button>
            <button
              type="button"
              onClick={handleLoadDemoC}
              disabled={loadingDemo}
              className="btn-secondary min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-terracotta" />
              <span>{l('डेमो C: कार्य बैकलॉग लोड करें', 'Demo C: Load Backlog')}</span>
            </button>
          </div>
        </div>

        {/* Deterministic Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3 rounded-xl bg-surface-secondary border border-border-subtle">
            <span className="text-[11px] font-bold text-muted block">Total Tasks</span>
            <span className="font-mono text-xl font-extrabold text-primary">{metrics.total_tasks || 0}</span>
          </div>
          <div className="p-3 rounded-xl bg-tier-green-bg/50 border border-tier-green-border">
            <span className="text-[11px] font-bold text-tier-green-text block">Completed</span>
            <span className="font-mono text-xl font-extrabold text-tier-green-text">{metrics.completion_percent || 0}%</span>
          </div>
          <div className="p-3 rounded-xl bg-surface-secondary border border-border-subtle">
            <span className="text-[11px] font-bold text-secondary block">Awaiting Approval</span>
            <span className="font-mono text-xl font-extrabold text-primary">{metrics.awaiting_approval_tasks || 0}</span>
          </div>
          <div className="p-3 rounded-xl bg-surface-secondary border border-border-subtle">
            <span className="text-[11px] font-bold text-secondary block">Dependency Blocked</span>
            <span className="font-mono text-xl font-extrabold text-primary">{metrics.blocked_tasks || 0}</span>
          </div>
          <div className="p-3 rounded-xl bg-tier-yellow-bg/60 border border-tier-yellow-border">
            <span className="text-[11px] font-bold text-tier-yellow-text block">Overdue Items</span>
            <span className="font-mono text-xl font-extrabold text-tier-yellow-text">
              {(metrics.overdue_tasks || 0) + (metrics.overdue_reminders || 0)}
            </span>
          </div>
        </div>

        {/* Next Recommended Action Banner */}
        {nextAction && (
          <div className="p-4 rounded-2xl bg-forest-subtle/60 border border-forest/25 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono font-bold uppercase text-forest dark:text-sage">
                Deterministic Next Recommendation
              </span>
              <h3 className="text-sm font-bold text-primary">{nextAction.title}</h3>
              <p className="text-xs text-secondary">{nextAction.reason}</p>
            </div>
            {nextAction.task_id && (
              <button
                type="button"
                onClick={() => handleTaskAction(nextAction.task_id, nextAction.type === 'retry_or_fix' ? 'retry' : 'execute')}
                className="btn-primary min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{l('अनुमोदन व चलाएं', 'Approve & Run Next')}</span>
              </button>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Persistent Tasks List (7 cols) */}
        <div className="lg:col-span-7 clean-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <h3 className="font-serif font-bold text-base text-primary">
              {l('सक्रिय एवं लंबित कार्य', 'Persistent Session Tasks')}
            </h3>
            <span className="text-xs font-mono text-muted">{tasks.length} items</span>
          </div>

          {tasks.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center">
              {l(
                'अभी कोई कार्य नहीं है। डॉक्यूमेंट इंटेलिजेंस, वॉइस-टू-एक्शन या Demo C से शुरुआत करें।',
                'No persistent tasks yet. Create follow-up tasks from Document Intelligence, Voice-to-Action, or click Demo C above.'
              )}
            </p>
          ) : (
            <div className="space-y-3">
              {tasks.map((t) => (
                <div
                  key={t.task_id}
                  className={`p-4 rounded-2xl border space-y-2.5 ${
                    t.is_overdue
                      ? 'border-tier-yellow-border bg-tier-yellow-bg/20'
                      : t.status === 'failed'
                      ? 'border-tier-red-border bg-tier-red-bg/25'
                      : 'border-border-subtle bg-surface'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-surface-secondary border border-border-subtle text-primary font-bold uppercase">
                          {t.status}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-surface-secondary text-secondary">{t.source}</span>
                        <span className="px-2 py-0.5 rounded bg-surface-secondary text-secondary">priority: {t.priority}</span>
                        {t.is_blocked && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-tier-yellow-bg text-tier-yellow-text font-bold">
                            <Lock className="w-3 h-3" /> Blocked by dependency
                          </span>
                        )}
                        {t.is_overdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-tier-red-bg text-tier-red-text font-bold">
                            <Clock className="w-3 h-3" /> OVERDUE
                          </span>
                        )}
                      </div>
                      <h4 className={`text-sm font-bold ${t.status === 'cancelled' ? 'line-through text-muted' : 'text-primary'}`}>
                        {t.title}
                      </h4>
                      <p className="text-xs text-secondary">{t.description}</p>
                      {t.due_at && (
                        <p className="text-[11px] font-mono text-muted">Due: {t.due_at}</p>
                      )}
                      {t.error && (
                        <p className="text-xs text-tier-red-text flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {t.error}
                        </p>
                      )}
                    </div>
                  </div>

                  {t.status !== 'completed' && t.status !== 'cancelled' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={t.is_blocked}
                        onClick={() => handleTaskAction(t.task_id, t.status === 'failed' ? 'retry' : 'execute')}
                        className="btn-primary px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>{t.status === 'failed' ? 'Retry' : 'Approve & Execute'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTaskAction(t.task_id, 'complete_manual')}
                        className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Done
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTaskAction(t.task_id, 'cancel')}
                        className="px-3 py-1.5 rounded-lg border border-border-subtle text-xs font-semibold text-muted hover:text-tier-red-text inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Ban className="w-3 h-3" /> Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Plan Adaptation Feedback Box (OpenRouter / Demo C) */}
          <form onSubmit={handleAdaptPlan} className="pt-4 border-t border-border-subtle space-y-2">
            <label htmlFor="coordinator-feedback" className="text-xs font-bold text-primary flex items-center gap-1.5">
              <MessageSquarePlus className="w-4 h-4 text-forest dark:text-sage" />
              <span>
                {l(
                  'प्रतिक्रिया से कार्य योजना बदलें (OpenRouter / Demo C)',
                  'Adapt Coordinator Plan Based on Your Feedback'
                )}
              </span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="coordinator-feedback"
                type="text"
                value={feedbackInput}
                onChange={(e) => setFeedbackInput(e.target.value)}
                placeholder={l(
                  'उदा: मेरा अपॉइंटमेंट शुक्रवार सुबह तक टल गया है, नया रिमाइंडर जोड़ें...',
                  'e.g. Clinic visit moved to Friday evening, reschedule prep tasks...'
                )}
                className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-border-strong bg-surface text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={adapting}
                className="btn-secondary min-h-[42px] px-4 rounded-xl text-xs font-bold cursor-pointer shrink-0"
              >
                {adapting ? 'Adapting...' : !openrouterStatus?.configured && !demoMode ? 'Adapt (Configure Key)' : 'Propose Adaptation'}
              </button>
            </div>
          </form>
        </div>

        {/* Reminders Manager (5 cols) */}
        <div className="lg:col-span-5 clean-card p-5 space-y-4">
          <div className="space-y-1 border-b border-border-subtle pb-3">
            <h3 className="font-serif font-bold text-base text-primary flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-terracotta" />
              <span>{l('अनुमोदित इन-ऐप रिमाइंडर', 'Validated Pending Reminders')}</span>
            </h3>
            <p className="text-[11px] text-muted">
              {l(
                'ईमानदार सूचना: यह केवल इन-ऐप रिमाइंडर व .ics फ़ाइल सहेजता है — कोई बाहरी SMS/Push नहीं भेजता।',
                'Honest disclosure: stored as in-app pending reminders (+ .ics export) — zero fabricated SMS/push delivery.'
              )}
            </p>
          </div>

          <form onSubmit={handleCreateReminder} className="space-y-2.5 p-3.5 rounded-2xl bg-surface-secondary/65 border border-border-subtle">
            <input
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder={l('रिमाइंडर शीर्षक (उदा. डॉक्टर रिपोर्ट तैयार रखें)', 'Reminder title...')}
              className="w-full min-h-[40px] px-3 rounded-xl border border-border-strong bg-surface text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                aria-label="Reminder date"
                className="min-h-[40px] px-2.5 rounded-xl border border-border-strong bg-surface text-xs"
              />
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                aria-label="Reminder time"
                className="min-h-[40px] px-2.5 rounded-xl border border-border-strong bg-surface text-xs"
              />
            </div>
            <button type="submit" className="btn-primary w-full min-h-[40px] rounded-xl text-xs font-bold cursor-pointer">
              {l('सत्यापित रिमाइंडर सहेजें', 'Save Validated Reminder')}
            </button>
          </form>

          {reminders.length === 0 ? (
            <p className="text-xs text-muted text-center py-4">No pending reminders scheduled.</p>
          ) : (
            <div className="space-y-2.5">
              {reminders.map((rem) => (
                <div
                  key={rem.reminder_id}
                  className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                    rem.is_overdue ? 'border-tier-yellow-border bg-tier-yellow-bg/25' : 'border-border-subtle bg-surface'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <strong className="text-primary">{rem.title}</strong>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sage-wash text-forest dark:text-sage shrink-0">
                      in_app_pending
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-secondary">
                    {rem.remind_at_iso} {rem.is_overdue ? '• OVERDUE' : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => downloadReminderIcs(rem)}
                    className="inline-flex items-center gap-1 font-bold text-forest dark:text-sage hover:underline cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Export .ics Calendar Event
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="p-3 rounded-xl bg-info-bg border border-info-border text-[11px] text-info-text flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Coordinator never alters prescriptions or diagnoses illness. Always contact a clinician for medical decisions.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
