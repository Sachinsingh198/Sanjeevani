import React from 'react';
import {
  Target, ShieldCheck, Wrench, BookOpen, CalendarClock, HeartPulse, ListChecks
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const CATEGORY_LABELS = {
  appointment_prep: { hi: 'डॉक्टर अपॉइंटमेंट तैयारी', en: 'Doctor Appointment Prep' },
  sleep: { hi: 'नींद एवं विश्राम दिनचर्या', en: 'Sleep & Rest Hygiene' },
  symptom_steps: { hi: 'सुरक्षित लक्षण निगरानी', en: 'Safe Symptom Tracking' },
  task_organization: { hi: 'स्वास्थ्य कार्य प्रबंधन', en: 'Health Task Organization' },
  wellness_routine: { hi: 'दैनिक वेलनेस व श्वास अभ्यास', en: 'Daily Wellness Routine' },
};

const TOOL_LABELS = {
  health_knowledge_retrieval: { hi: 'स्वास्थ्य ज्ञान खोज', en: 'Health Knowledge (WHO/NHS)', icon: BookOpen },
  care_task_planner: { hi: 'कार्य योजनाकार', en: 'Care Task Planner', icon: ListChecks },
  task_management: { hi: 'चेकलिस्ट संगठन', en: 'Checklist Organizer', icon: ListChecks },
  reminder_preparation: { hi: 'रिमाइंडर तैयारी', en: 'Reminder Prep (.ics + In-App)', icon: CalendarClock },
  wellness_recommendation: { hi: 'वेलनेस सुझाव', en: 'Wellness Studio Match', icon: HeartPulse },
};

export default function AgentPlan({ plan }) {
  const { l } = useLanguage();
  if (!plan) return null;

  const catInfo = CATEGORY_LABELS[plan.goal_category] || {
    hi: plan.goal_category,
    en: plan.goal_category,
  };
  const context = plan.context || {};
  const safety = plan.safety || {};
  const candidateTools = context.candidate_tools || [];
  const tasks = plan.tasks || [];

  return (
    <section
      aria-label={l('एजेंट कार्य योजना', 'Agent structured plan')}
      className="clean-card p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold border border-border-subtle">
              <Target className="w-3.5 h-3.5 shrink-0" />
              <span>{l(catInfo.hi, catInfo.en)}</span>
            </span>
            <span className="text-xs font-mono text-muted">{plan.plan_id}</span>
          </div>
          <h2 className="font-serif font-bold text-lg sm:text-xl text-primary">
            {l('लक्ष्य:', 'Goal:')} {plan.goal}
          </h2>
          {context.goal_summary && (
            <p className="text-xs sm:text-sm text-secondary leading-relaxed">{context.goal_summary}</p>
          )}
        </div>
      </div>

      {/* Safety Guardrail Notices */}
      {(safety.boundary_notices || []).length > 0 && (
        <div className="rounded-2xl bg-tier-yellow-bg border border-tier-yellow-border p-3.5 flex items-start gap-2.5 text-xs text-tier-yellow-text">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <strong className="font-bold block">{l('सुरक्षा सीमा सूचना', 'Healthcare Guardrail Notice')}</strong>
            {(safety.boundary_notices || []).map((notice, i) => (
              <p key={i}>{notice}</p>
            ))}
          </div>
        </div>
      )}

      {/* Context & Tools Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-2">
          <p className="text-xs font-bold text-primary flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-forest dark:text-sage" />
            <span>{l('संदर्भ व गोपनीयता दायरा', 'Gathered Context & Scope')}</span>
          </p>
          <p className="text-xs text-secondary leading-relaxed">
            {context.privacy_scope ||
              l(
                'केवल न्यूनतम स्वास्थ्य लक्ष्य विवरण का उपयोग — किसी निजी मेडिकल रिकॉर्ड या चैट इतिहास में बदलाव नहीं।',
                'Minimum goal details only; existing medical chat and clinical screening records stay untouched.'
              )}
          </p>
          {(context.user_supplied_conditions || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {context.user_supplied_conditions.map((cond) => (
                <span key={cond} className="px-2 py-0.5 rounded-full bg-surface text-xs font-semibold text-primary border border-border-subtle">
                  {cond}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-2">
          <p className="text-xs font-bold text-primary flex items-center gap-1.5">
            <Wrench className="w-4 h-4 text-terracotta" />
            <span>{l('चयनित सत्यापित टूल्स', 'Tools Selected by Agent')}</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {candidateTools.map((toolKey) => {
              const info = TOOL_LABELS[toolKey] || { hi: toolKey, en: toolKey, icon: Wrench };
              const TIcon = info.icon;
              return (
                <span
                  key={toolKey}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-border-subtle text-xs font-semibold text-primary"
                >
                  <TIcon className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
                  <span>{l(info.hi, info.en)}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Planned Step Overview */}
      {tasks.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
            {l(`प्रस्तावित चरण (${tasks.length})`, `Planned Workflow Steps (${tasks.length})`)}
          </h3>
          <ol className="space-y-2">
            {tasks.map((task) => (
              <li
                key={task.task_id}
                className="flex items-start justify-between gap-3 p-3 rounded-xl bg-surface-secondary/45 border border-border-subtle text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-forest text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
                    {task.step_order}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-primary">{task.title}</p>
                    <p className="text-secondary mt-0.5">{task.description}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs px-2 py-0.5 rounded-md bg-surface border border-border-subtle text-muted">
                  {task.tool_name}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
