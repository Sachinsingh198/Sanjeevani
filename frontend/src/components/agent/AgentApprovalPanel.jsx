import React, { useState, useEffect } from 'react';
import { ShieldCheck, CheckSquare, Square, Play, CalendarClock, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function AgentApprovalPanel({
  plan,
  executing = false,
  onApproveAndExecute,
  onCancelTask,
}) {
  const { l } = useLanguage();
  const pendingTasks = (plan?.tasks || []).filter((t) => t.status === 'pending' || t.status === 'approved');

  const [selectedIds, setSelectedIds] = useState([]);
  const [reminderEdits, setReminderEdits] = useState({});
  const [simulateFailureOnFirst, setSimulateFailureOnFirst] = useState(false);

  useEffect(() => {
    setSelectedIds(pendingTasks.map((t) => t.task_id));
    const initEdits = {};
    pendingTasks.forEach((t) => {
      if (t.tool_name === 'reminder_preparation') {
        initEdits[t.task_id] = {
          title: t.tool_args?.title || t.title,
          remind_date: t.tool_args?.remind_date || '',
          remind_time: t.tool_args?.remind_time || '09:00',
        };
      }
    });
    setReminderEdits(initEdits);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.plan_id, pendingTasks.length]);

  if (!plan || (plan.safety && plan.safety.emergency_halt) || pendingTasks.length === 0) {
    return null;
  }

  const toggleTask = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmitApproval = () => {
    if (selectedIds.length === 0) return;
    const overrides = {};
    selectedIds.forEach((id) => {
      if (reminderEdits[id]) {
        overrides[id] = reminderEdits[id];
      }
    });
    const simulateFailureTaskId = simulateFailureOnFirst ? selectedIds[0] : null;
    onApproveAndExecute({
      approvedTaskIds: selectedIds,
      taskOverrides: overrides,
      simulateFailureTaskId,
    });
  };

  return (
    <section
      aria-label={l('उपयोगकर्ता अनुमोदन पैनल', 'Action confirmation and approval panel')}
      className="clean-card p-5 sm:p-6 border-2 border-forest/35 dark:border-sage/40 bg-forest-subtle/35 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-forest text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif font-bold text-base sm:text-lg text-primary">
              {l('कार्य चलाने से पहले आपकी सहमति आवश्यक है', 'Review & Approve Planned Actions')}
            </h2>
            <p className="text-xs sm:text-sm text-secondary">
              {l(
                'संजीवनी केयर एजेंट आपकी अनुमति के बिना कोई कार्य या रिमाइंडर नहीं चलाता। जिन चरणों को आप चाहते हैं उन्हें चुनें।',
                'Care Agent never runs tools autonomously. Review each step below, adjust reminder timing if needed, and confirm.'
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {pendingTasks.map((task) => {
          const checked = selectedIds.includes(task.task_id);
          const isReminder = task.tool_name === 'reminder_preparation';
          const editVal = reminderEdits[task.task_id];

          return (
            <div
              key={task.task_id}
              className={`rounded-2xl border p-3.5 transition-colors bg-surface ${
                checked ? 'border-forest dark:border-sage' : 'border-border-subtle opacity-80'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleTask(task.task_id)}
                  aria-pressed={checked}
                  className="flex items-start gap-2.5 text-left flex-1 min-h-[44px] cursor-pointer"
                >
                  {checked ? (
                    <CheckSquare className="w-5 h-5 text-forest dark:text-sage shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-5 h-5 text-muted shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-primary">{task.title}</p>
                    <p className="text-xs text-secondary mt-0.5">{task.description}</p>
                    <span className="inline-block mt-1 font-mono text-xs text-muted">
                      Tool: {task.tool_name}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onCancelTask(task.task_id)}
                  className="btn-secondary min-h-[40px] px-3 rounded-xl text-xs shrink-0 cursor-pointer"
                >
                  {l('हटाएं', 'Skip')}
                </button>
              </div>

              {isReminder && editVal && checked && (
                <div className="mt-3 pt-3 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-1">
                    <label htmlFor={`rem-date-${task.task_id}`} className="block text-xs font-semibold text-secondary mb-1">
                      <CalendarClock className="w-3.5 h-3.5 inline mr-1" />
                      {l('रिमाइंडर तिथि', 'Date (YYYY-MM-DD)')}
                    </label>
                    <input
                      id={`rem-date-${task.task_id}`}
                      type="date"
                      value={editVal.remind_date}
                      onChange={(e) =>
                        setReminderEdits((prev) => ({
                          ...prev,
                          [task.task_id]: { ...prev[task.task_id], remind_date: e.target.value },
                        }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-surface-secondary border border-border-strong text-xs text-primary"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label htmlFor={`rem-time-${task.task_id}`} className="block text-xs font-semibold text-secondary mb-1">
                      {l('समय', 'Time (HH:MM)')}
                    </label>
                    <input
                      id={`rem-time-${task.task_id}`}
                      type="time"
                      value={editVal.remind_time}
                      onChange={(e) =>
                        setReminderEdits((prev) => ({
                          ...prev,
                          [task.task_id]: { ...prev[task.task_id], remind_time: e.target.value },
                        }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-surface-secondary border border-border-strong text-xs text-primary"
                    />
                  </div>
                  <div className="sm:col-span-1 flex items-end">
                    <p className="text-xs text-muted leading-snug">
                      {l(
                        'इन-ऐप रिमाइंडर + कैलेंडर .ics सहेजा जाएगा (SMS नहीं)।',
                        'Saves as an in-app pending reminder + downloadable .ics file.'
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Presentation Test Option + Primary Approval Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border-subtle">
        <label className="inline-flex items-center gap-2 text-xs text-secondary cursor-pointer select-none min-h-[40px]">
          <input
            type="checkbox"
            checked={simulateFailureOnFirst}
            onChange={(e) => setSimulateFailureOnFirst(e.target.checked)}
            className="w-4 h-4 accent-[#9A3F1A]"
          />
          <AlertTriangle className="w-3.5 h-3.5 text-terracotta shrink-0" />
          <span>
            {l('परीक्षण: पहले चरण में टूल त्रुटि हैंडलिंग दिखाएं', 'Demo option: test tool failure & retry handling on first step')}
          </span>
        </label>

        <button
          type="button"
          onClick={handleSubmitApproval}
          disabled={executing || selectedIds.length === 0}
          className="btn-primary min-h-[48px] px-5 rounded-xl text-sm font-bold shadow-card cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Play className="w-4 h-4 shrink-0" />
          <span>
            {executing
              ? l('निष्पादन हो रहा है...', 'Executing Selected Tools...')
              : l(`चयनित ${selectedIds.length} कार्य स्वीकृत करें व चलाएं`, `Approve & Execute (${selectedIds.length})`)}
          </span>
        </button>
      </div>
    </section>
  );
}
