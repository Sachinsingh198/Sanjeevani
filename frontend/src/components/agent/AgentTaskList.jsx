import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2, Clock, Loader2, XCircle, Ban, RotateCcw,
  BookOpen, CalendarPlus, Sparkles, ArrowRight, ChevronDown, ChevronUp, ExternalLink
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { downloadReminderIcs } from '../../api/careAgentClient';

const STATUS_BADGE = {
  pending: { hi: 'लंबित', en: 'Pending', cls: 'bg-surface-secondary text-secondary border-border-subtle', icon: Clock },
  approved: { hi: 'स्वीकृत', en: 'Approved', cls: 'bg-info-bg text-info-text border-info-border', icon: CheckCircle2 },
  in_progress: { hi: 'चालू', en: 'In Progress', cls: 'bg-info-bg text-info-text border-info-border', icon: Loader2 },
  completed: { hi: 'पूर्ण', en: 'Completed', cls: 'bg-tier-green-bg text-tier-green-text border-tier-green-border', icon: CheckCircle2 },
  failed: { hi: 'विफल', en: 'Failed', cls: 'bg-tier-red-bg text-tier-red-text border-tier-red-border', icon: XCircle },
  cancelled: { hi: 'रद्द', en: 'Cancelled', cls: 'bg-surface-secondary text-muted border-border-subtle', icon: Ban },
};

export default function AgentTaskList({
  plan,
  reminders = [],
  onRetryTask,
  onCancelTask,
  onCompleteManual,
}) {
  const { l } = useLanguage();
  const [expandedTaskId, setExpandedTaskId] = useState(null);
  const [checkedSubItems, setCheckedSubItems] = useState({});

  const tasks = plan?.tasks || [];
  if (!plan || tasks.length === 0) return null;

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const activeCount = tasks.filter((t) => t.status !== 'cancelled').length || 1;
  const pct = Math.round((completedCount / activeCount) * 100);

  const toggleSubItem = (taskId, idx) => {
    const key = `${taskId}:${idx}`;
    setCheckedSubItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section
      aria-label={l('कार्य ट्रैकिंग सूची', 'Task progress tracker')}
      className="clean-card p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif font-bold text-lg text-primary">
            {l('कार्य प्रगति व टूल परिणाम', 'Task Tracker & Verified Outputs')}
          </h2>
          <p className="text-xs sm:text-sm text-secondary">
            {l(
              `${completedCount} / ${tasks.length} कार्य पूर्ण • प्रत्येक टूल का सत्यापित परिणाम नीचे देखें`,
              `${completedCount} of ${tasks.length} tasks completed • Expand any task to inspect validated outputs`
            )}
          </p>
        </div>
        <div className="sm:w-52 space-y-1">
          <div className="flex justify-between text-xs font-bold">
            <span className="text-muted">{l('प्रगति', 'Progress')}</span>
            <span className="font-mono text-forest dark:text-sage">{pct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-surface-secondary border border-border-subtle overflow-hidden">
            <div
              className="h-full bg-forest dark:bg-sage rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Task Rows */}
      <div className="space-y-3">
        {tasks.map((task) => {
          const st = STATUS_BADGE[task.status] || STATUS_BADGE.pending;
          const StIcon = st.icon;
          const isOpen = expandedTaskId === task.task_id || task.status === 'completed' || task.status === 'failed';
          const res = task.result;

          return (
            <div
              key={task.task_id}
              className={`rounded-2xl border p-4 space-y-3 transition-all ${
                task.status === 'failed'
                  ? 'border-tier-red-border bg-tier-red-bg/30'
                  : task.status === 'completed'
                  ? 'border-tier-green-border/70 bg-surface'
                  : 'border-border-subtle bg-surface'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-surface-secondary border border-border-subtle font-mono text-xs font-bold text-primary flex items-center justify-center shrink-0">
                    {task.step_order}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`text-sm font-bold ${task.status === 'cancelled' ? 'line-through text-muted' : 'text-primary'}`}>
                        {task.title}
                      </h3>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-bold ${st.cls}`}>
                        <StIcon className={`w-3.5 h-3.5 ${task.status === 'in_progress' ? 'animate-spin' : ''}`} />
                        <span>{l(st.hi, st.en)}</span>
                      </span>
                      {res?.simulated && (
                        <span className="px-2 py-0.5 rounded-full bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border text-xs font-bold">
                          Simulated Demo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-secondary mt-0.5">{task.description}</p>
                  </div>
                </div>

                {/* Task Controls */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {task.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => onRetryTask(task.task_id)}
                      className="btn-accent min-h-[40px] px-3 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{l('पुनः प्रयास करें', 'Retry Task')}</span>
                    </button>
                  )}
                  {(task.status === 'pending' || task.status === 'failed') && (
                    <button
                      type="button"
                      onClick={() => onCompleteManual(task.task_id)}
                      className="btn-secondary min-h-[40px] px-3 rounded-xl text-xs cursor-pointer"
                    >
                      {l('स्वयं पूर्ण करें', 'Mark Done')}
                    </button>
                  )}
                  {task.status !== 'completed' && task.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onCancelTask(task.task_id)}
                      className="btn-ghost min-h-[40px] px-2.5 rounded-xl text-xs text-muted hover:text-tier-red-text cursor-pointer"
                    >
                      {l('रद्द', 'Cancel')}
                    </button>
                  )}
                  {res && (
                    <button
                      type="button"
                      onClick={() => setExpandedTaskId(expandedTaskId === task.task_id ? null : task.task_id)}
                      className="btn-ghost min-h-[40px] px-2 rounded-xl text-xs cursor-pointer"
                      aria-label={isOpen ? 'Collapse task output' : 'Expand task output'}
                    >
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Error Banner */}
              {task.error && (
                <div className="rounded-xl bg-tier-red-bg border border-tier-red-border p-3 text-xs text-tier-red-text font-medium">
                  <strong>{l('त्रुटि विवरण:', 'Failure Detail:')}</strong> {task.error}
                </div>
              )}

              {/* Validated Output Renderers */}
              {isOpen && res && res.ok && (
                <div className="pt-2 border-t border-border-subtle space-y-3 text-xs">
                  {/* Tool 1: Health Knowledge Articles */}
                  {res.tool === 'health_knowledge_retrieval' && Array.isArray(res.articles) && (
                    <div className="space-y-2.5">
                      <p className="font-bold text-primary flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-forest dark:text-sage" />
                        <span>{res.source_scope || 'Curated Public-Health Knowledge'}</span>
                      </p>
                      {res.articles.map((art) => (
                        <div key={art.id} className="p-3.5 rounded-xl bg-surface-secondary/70 border border-border-subtle space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-sm text-primary">{art.title}</span>
                            <span className="px-2 py-0.5 rounded-full bg-info-bg text-info-text border border-info-border font-semibold">
                              {art.source_organization}
                            </span>
                          </div>
                          <p className="text-secondary">{art.summary}</p>
                          <ul className="list-disc pl-5 space-y-1 text-primary">
                            {(art.practical_points || []).map((pt, i) => (
                              <li key={i}>{pt}</li>
                            ))}
                          </ul>
                          {art.when_to_seek_care && (
                            <p className="text-tier-yellow-text bg-tier-yellow-bg border border-tier-yellow-border rounded-lg p-2 font-medium">
                              <strong>When to see a doctor:</strong> {art.when_to_seek_care}
                            </p>
                          )}
                          {art.reference_url && (
                            <a
                              href={art.reference_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-forest dark:text-sage font-bold hover:underline"
                            >
                              <span>Official Reference Source</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tool 3: Interactive Preparation Checklist */}
                  {res.tool === 'task_management' && Array.isArray(res.structured_checklist) && (
                    <div className="space-y-2">
                      <p className="font-bold text-primary">
                        {l('तैयारी चेकलिस्ट (पूर्ण होने पर टिक करें):', 'Actionable Checklist (check items off as you prepare):')}
                      </p>
                      <div className="space-y-1.5">
                        {res.structured_checklist.map((item, idx) => {
                          const checked = Boolean(checkedSubItems[`${task.task_id}:${idx}`]);
                          return (
                            <label
                              key={idx}
                              className="flex items-start gap-2.5 p-2.5 rounded-xl bg-surface-secondary/60 border border-border-subtle cursor-pointer hover:bg-surface-secondary"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSubItem(task.task_id, idx)}
                                className="w-4 h-4 mt-0.5 accent-[#123B32]"
                              />
                              <div>
                                <p className={`font-semibold ${checked ? 'line-through text-muted' : 'text-primary'}`}>
                                  {item.label}
                                </p>
                                <p className="text-secondary mt-0.5">{item.prompt}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Tool 5: Wellness Studio Recommendations */}
                  {res.tool === 'wellness_recommendation' && Array.isArray(res.recommendations) && (
                    <div className="space-y-2">
                      <p className="font-bold text-primary flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-forest dark:text-sage" />
                        <span>{l('संजीवनी वेलनेस स्टूडियो सुझाव:', 'Matched Sanjeevani Wellness Studio Activities:')}</span>
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {res.recommendations.map((rec) => (
                          <div key={rec.id} className="p-3 rounded-xl bg-surface-secondary/70 border border-border-subtle flex flex-col justify-between gap-2">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-primary">{rec.title}</span>
                                <span className="text-xs font-mono text-muted">{rec.duration}</span>
                              </div>
                              <p className="text-secondary mt-1">{rec.benefit}</p>
                            </div>
                            <Link
                              to={rec.route || '/mitra/wellness'}
                              className="inline-flex items-center gap-1 font-bold text-forest dark:text-sage hover:underline"
                            >
                              <span>{l('वेलनेस स्टूडियो में खोलें', 'Open in Wellness Studio')}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tool 4: Validated In-App Pending Reminder */}
                  {res.tool === 'reminder_preparation' && res.reminder && (
                    <div className="p-3.5 rounded-xl bg-sage-wash/70 border border-forest/20 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-primary flex items-center gap-1.5">
                          <CalendarPlus className="w-4 h-4 text-forest dark:text-sage" />
                          <span>{res.reminder.title}</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-surface text-xs font-mono font-bold text-primary border border-border-subtle">
                          {res.reminder.remind_at_iso?.replace('T', ' ').slice(0, 16)}
                        </span>
                      </div>
                      <p className="text-secondary">{res.disclosure}</p>
                      <button
                        type="button"
                        onClick={() => downloadReminderIcs(res.reminder)}
                        className="btn-secondary min-h-[38px] px-3 rounded-lg text-xs cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>{l('डिवाइस कैलेंडर (.ics) डाउनलोड करें', 'Download Calendar File (.ics)')}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Saved Pending Reminders Summary Strip */}
      {reminders.length > 0 && (
        <div className="pt-3 border-t border-border-subtle space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
            {l(`इन-ऐप लंबित रिमाइंडर (${reminders.length})`, `In-App Pending Reminders (${reminders.length})`)}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {reminders.map((rem) => (
              <div key={rem.reminder_id} className="p-3 rounded-xl bg-surface-secondary/70 border border-border-subtle flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-primary truncate">{rem.title}</p>
                  <p className="text-muted font-mono">{rem.remind_at_iso?.replace('T', ' ').slice(0, 16)} • In-App Pending</p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadReminderIcs(rem)}
                  className="btn-secondary h-9 px-2.5 rounded-lg text-xs shrink-0 cursor-pointer"
                >
                  .ics
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
