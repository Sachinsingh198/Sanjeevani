import React from 'react';
import {
  BrainCircuit, Search, ListChecks, ShieldAlert, PlayCircle,
  CheckCircle2, AlertTriangle, Sparkles
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const PIPELINE_STEPS = [
  { id: 'understanding_goal', hi: 'लक्ष्य समझना', en: 'Understand Goal', icon: BrainCircuit },
  { id: 'gathering_context', hi: 'संदर्भ एकत्र', en: 'Gather Context', icon: Search },
  { id: 'creating_plan', hi: 'योजना बनाना', en: 'Create Plan', icon: ListChecks },
  { id: 'waiting_for_approval', hi: 'आपकी सहमति', en: 'Await Approval', icon: ShieldAlert },
  { id: 'executing_approved_tasks', hi: 'कार्य निष्पादन', en: 'Execute Tools', icon: PlayCircle },
  { id: 'completed', hi: 'पूर्ण', en: 'Completed', icon: CheckCircle2 },
];

export default function AgentStatus({ stage = 'idle', mode = 'backend_live', llmInfo = null }) {
  const { l } = useLanguage();

  const stageOrder = [
    'understanding_goal',
    'gathering_context',
    'creating_plan',
    'waiting_for_approval',
    'executing_approved_tasks',
    'completed',
  ];

  const isEmergency = stage === 'emergency_alert';
  const isAttention = stage === 'requires_attention';
  const normalizedIdx = isAttention
    ? stageOrder.indexOf('executing_approved_tasks')
    : stageOrder.indexOf(stage);

  const stageBanner = {
    idle: {
      label: l('नए लक्ष्य के लिए तैयार', 'Ready for your health organization goal'),
      pillClass: 'bg-surface-secondary text-secondary border-border-subtle',
    },
    understanding_goal: {
      label: l('लक्ष्य का विश्लेषण हो रहा है...', 'Understanding your goal...'),
      pillClass: 'bg-info-bg text-info-text border-info-border',
    },
    gathering_context: {
      label: l('संदर्भ व सुरक्षित उपकरण जाँचे जा रहे हैं...', 'Gathering relevant context...'),
      pillClass: 'bg-info-bg text-info-text border-info-border',
    },
    creating_plan: {
      label: l('संरचित योजना तैयार की जा रही है...', 'Creating structured plan...'),
      pillClass: 'bg-info-bg text-info-text border-info-border',
    },
    waiting_for_approval: {
      label: l('आपकी अनुमति की प्रतीक्षा है', 'Waiting for your approval'),
      pillClass: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border',
    },
    executing_approved_tasks: {
      label: l('स्वीकृत कार्य चलाए जा रहे हैं...', 'Executing approved tasks...'),
      pillClass: 'bg-info-bg text-info-text border-info-border',
    },
    completed: {
      label: l('सभी स्वीकृत कार्य पूर्ण हुए', 'Workflow completed'),
      pillClass: 'bg-tier-green-bg text-tier-green-text border-tier-green-border',
    },
    requires_attention: {
      label: l('एक या अधिक कार्य पर ध्यान आवश्यक है', 'Requires attention — check failed step'),
      pillClass: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border',
    },
    emergency_alert: {
      label: l('आपातकाल सुरक्षा रोक सक्रिय — तुरंत 108 सहायता लें', 'Urgent medical escalation triggered — routine planning paused'),
      pillClass: 'bg-tier-red-bg text-tier-red-text border-tier-red-border',
    },
  }[stage] || {
    label: l('सक्रिय', 'Active'),
    pillClass: 'bg-surface-secondary text-secondary border-border-subtle',
  };

  return (
    <section
      aria-label={l('एजेंट कार्यप्रवाह स्थिति', 'Agent workflow status')}
      className="clean-card p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${stageBanner.pillClass}`}
          >
            {isEmergency || isAttention ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{stageBanner.label}</span>
          </span>

          {mode === 'demo_simulated' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border text-xs font-bold">
              {l('डेमो सिमुलेशन मोड (ऑफ़लाइन)', 'DEMO MODE • Deterministic Simulation')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sage-wash text-forest dark:text-sage border border-border-subtle text-xs font-semibold">
              {llmInfo?.configured
                ? `LangGraph + ${llmInfo.provider}`
                : l('LangGraph सत्यापित प्लानर', 'LangGraph Verified Engine')}
            </span>
          )}
        </div>
      </div>

      {/* Responsive Stepper Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {PIPELINE_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isCurrent =
            (stage === step.id) ||
            (isAttention && step.id === 'executing_approved_tasks') ||
            (stage === 'completed' && step.id === 'completed');
          const isDone = normalizedIdx > idx || stage === 'completed';

          let boxClass = 'bg-surface-secondary/50 border-border-subtle text-muted';
          if (isEmergency) {
            boxClass = idx === 0
              ? 'bg-tier-red-bg border-tier-red-border text-tier-red-text font-bold'
              : 'bg-surface-secondary/70 border-border-subtle text-secondary line-through decoration-muted/60';
          } else if (isCurrent) {
            boxClass = isAttention
              ? 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text ring-1 ring-tier-yellow-border font-bold'
              : 'bg-forest text-white border-forest shadow-xs font-bold';
          } else if (isDone) {
            boxClass = 'bg-tier-green-bg border-tier-green-border text-tier-green-text font-semibold';
          }

          return (
            <div
              key={step.id}
              className={`rounded-xl border px-2.5 py-2.5 flex items-center gap-2 text-xs transition-all ${boxClass}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{l(step.hi, step.en)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
