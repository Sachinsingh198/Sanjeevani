import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles, Mic, MicOff, ArrowRight, ShieldCheck, PhoneCall,
  AlertTriangle, RefreshCw, Compass, Stethoscope, CalendarClock, SlidersHorizontal
} from 'lucide-react';
import toast from 'react-hot-toast';

import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useEmergency } from '../context/EmergencyContext';
import { getEmergencyTelUri } from '../lib/emergencyConfig';
import { pageTransition } from '../design-system/motion';
import BackButton from '../components/BackButton';

import AgentStatus from '../components/agent/AgentStatus';
import AgentPlan from '../components/agent/AgentPlan';
import AgentApprovalPanel from '../components/agent/AgentApprovalPanel';
import AgentTaskList from '../components/agent/AgentTaskList';
import AgentActivityLog from '../components/agent/AgentActivityLog';

import {
  DEMO_SCENARIOS,
  checkCareAgentHealth,
  clearCareAgentSession,
  createCareAgentPlan,
  executeCareAgentPlan,
  fetchCareAgentState,
  getOrCreateCareSessionId,
  performCareTaskAction,
} from '../api/careAgentClient';

const CONTEXT_CONDITIONS = [
  { id: 'severe asthma', hi: 'दमा / सांस की तकलीफ', en: 'Asthma / Breathing' },
  { id: 'dizziness', hi: 'चक्कर आना', en: 'Dizziness' },
  { id: 'ear infection', hi: 'कान में संक्रमण', en: 'Ear Discomfort' },
  { id: 'diabetes', hi: 'मधुमेह', en: 'Diabetes' },
  { id: 'hypertension', hi: 'उच्च रक्तचाप (BP)', en: 'High BP' },
];

export default function AICareAgent() {
  const { lang, l } = useLanguage();
  const { reducedMotion } = useTheme();
  const { openEmergencyModal } = useEmergency();

  const [sessionId] = useState(getOrCreateCareSessionId);
  const [backendStatus, setBackendStatus] = useState({
    reachable: null,
    llm: null,
  });
  const [forceDemoMode, setForceDemoMode] = useState(false);

  const [goalInput, setGoalInput] = useState('');
  const [selectedConditions, setSelectedConditions] = useState([]);
  const [preferredTimeOfDay, setPreferredTimeOfDay] = useState('morning');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');

  const [agentState, setAgentState] = useState({
    session_id: sessionId,
    plan: null,
    reminders: [],
    activity_logs: [],
    mode: 'backend_live',
  });

  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [liveStageOverride, setLiveStageOverride] = useState(null);
  const [showAdvancedContext, setShowAdvancedContext] = useState(false);

  // Safe isolated optional voice dictation via standard browser Web Speech API
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const health = await checkCareAgentHealth();
      if (!mounted) return;
      setBackendStatus(health);
      const st = await fetchCareAgentState(sessionId, !health.reachable);
      if (mounted && st) {
        setAgentState(st);
      }
    })();

    return () => {
      mounted = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, [sessionId]);

  const effectiveDemo = forceDemoMode || backendStatus.reachable === false;
  const activePlan = agentState?.plan || null;
  const currentStage = liveStageOverride || activePlan?.stage || 'idle';

  const toggleCondition = (condId) => {
    setSelectedConditions((prev) =>
      prev.includes(condId) ? prev.filter((c) => c !== condId) : [...prev, condId]
    );
  };

  const toggleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error(
        l(
          'इस ब्राउज़र में सीधा वॉयस टाइपिंग समर्थित नहीं है — कृपया लिखें।',
          'Browser speech recognition is unavailable here; please type your goal.'
        )
      );
      return;
    }

    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setGoalInput((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const handlePlanGoal = async (customGoalText = null) => {
    const goalText = (typeof customGoalText === 'string' ? customGoalText : goalInput).trim();
    if (!goalText || planning) {
      toast.error(l('कृपया अपना स्वास्थ्य लक्ष्य लिखें।', 'Please enter a health goal to organize.'));
      return;
    }

    setPlanning(true);
    setLiveStageOverride('understanding_goal');
    try {
      const payload = {
        goal: goalText,
        session_id: sessionId,
        language: lang === 'hi' ? 'hi' : 'en',
        context: {
          conditions: selectedConditions,
          preferred_time: preferredTimeOfDay,
        },
        preferred_reminder_date: preferredDate || null,
        preferred_reminder_time: preferredTime || null,
      };
      const nextState = await createCareAgentPlan(payload, effectiveDemo);
      setAgentState(nextState);
      setLiveStageOverride(null);

      if (nextState?.plan?.safety?.emergency_halt) {
        toast.error(
          l('तत्काल चिकित्सा सुरक्षा सूचना सक्रिय हुई।', 'Urgent symptom safety check paused routine planning.')
        );
      } else {
        toast.success(
          l('कार्य योजना तैयार है — कृपया अनुमोदन करें।', 'Structured plan created — waiting for your approval.')
        );
      }
    } catch (err) {
      setLiveStageOverride(null);
      toast.error(err?.response?.data?.detail || l('योजना बनाने में त्रुटि हुई।', 'Could not create workflow plan.'));
    } finally {
      setPlanning(false);
    }
  };

  const handleApproveAndExecute = async ({ approvedTaskIds, taskOverrides, simulateFailureTaskId }) => {
    if (!activePlan || executing) return;
    setExecuting(true);
    setLiveStageOverride('executing_approved_tasks');
    try {
      const nextState = await executeCareAgentPlan(
        activePlan.plan_id,
        {
          session_id: sessionId,
          approved_task_ids: approvedTaskIds,
          task_overrides: taskOverrides,
          simulate_failure_task_id: simulateFailureTaskId || null,
        },
        effectiveDemo
      );
      setAgentState(nextState);
      setLiveStageOverride(null);

      const stageAfter = nextState?.plan?.stage;
      if (stageAfter === 'completed') {
        toast.success(l('सभी स्वीकृत कार्य पूर्ण हो गए!', 'All approved tasks completed cleanly.'));
      } else if (stageAfter === 'requires_attention') {
        toast.error(l('एक कार्य विफल रहा — पुनः प्रयास या सुधार करें।', 'A step failed validation and requires attention.'));
      } else {
        toast.success(l('चयनित चरण निष्पादित किए गए।', 'Approved steps executed.'));
      }
    } catch (err) {
      setLiveStageOverride(null);
      toast.error(err?.response?.data?.detail || l('कार्य चलाने में त्रुटि हुई।', 'Failed executing approved tasks.'));
    } finally {
      setExecuting(false);
    }
  };

  const handleTaskAction = async (taskId, action) => {
    try {
      const nextState = await performCareTaskAction(
        taskId,
        { session_id: sessionId, action, simulate_failure: false },
        effectiveDemo
      );
      setAgentState(nextState);
      if (action === 'retry') {
        toast.success(l('कार्य पुनः प्रयास सफल रहा।', 'Task retried successfully.'));
      } else if (action === 'cancel') {
        toast(l('कार्य रद्द किया गया।', 'Task cancelled.'));
      } else if (action === 'complete_manual') {
        toast.success(l('कार्य पूर्ण चिह्नित किया गया।', 'Task marked complete.'));
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('कार्य अपडेट नहीं हो सका।', 'Could not update task.'));
    }
  };

  const handleResetSession = async () => {
    const cleared = await clearCareAgentSession(sessionId, effectiveDemo);
    setAgentState(cleared);
    setGoalInput('');
    setLiveStageOverride(null);
    toast.success(l('नए लक्ष्य के लिए केयर एजेंट रीसेट हो गया।', 'Care Agent workflow reset cleanly.'));
  };

  const emergencyGuidance = activePlan?.safety?.urgent_guidance;

  return (
    <motion.div
      {...(reducedMotion ? {} : pageTransition)}
      className="min-h-screen bg-mist text-primary py-6 sm:py-8 px-4 sm:px-6 lg:px-8 safe-bottom-nav"
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header */}
        <header className="clean-card p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BackButton fallbackTo="/mitra" />
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sage-wash text-forest dark:text-sage border border-forest/15 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{l('स्वास्थ्य कार्य एवं योजना एजेंट', 'Bounded Agentic Health Planner')}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {backendStatus.reachable === true && (
                <button
                  type="button"
                  onClick={() => setForceDemoMode((prev) => !prev)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    forceDemoMode
                      ? 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text'
                      : 'bg-surface-secondary border-border-subtle text-secondary hover:text-primary'
                  }`}
                >
                  {forceDemoMode
                    ? l('डेमो सिमुलेशन सक्रिय (बदलें)', 'Demo Simulation Active (Switch to Live)')
                    : l('डेमो मोड परीक्षण करें', 'Preview Offline Demo Mode')}
                </button>
              )}

              <button
                type="button"
                onClick={handleResetSession}
                className="btn-secondary min-h-[40px] px-3.5 rounded-xl text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{l('नया लक्ष्य', 'New Workflow')}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="font-serif font-bold text-2xl sm:text-4xl text-primary tracking-tight">
                {l('संजीवनी AI केयर एजेंट', 'Sanjeevani AI Care Agent')}
              </h1>
              <p className="text-sm sm:text-base text-secondary max-w-2xl">
                {l(
                  'स्वास्थ्य कार्यों व वेलनेस लक्ष्यों को सुरक्षित चरणों में व्यवस्थित करने वाला आपका सहायक।',
                  'Your assistant for organizing health-related tasks and wellness goals.'
                )}
              </p>
            </div>

            <Link
              to="/mitra/chat"
              className="btn-secondary min-h-[44px] px-4 rounded-xl text-xs shrink-0 self-start lg:self-auto"
            >
              <Stethoscope className="w-4 h-4 text-forest dark:text-sage" />
              <span>{l('लक्षण परामर्श चैटबॉक्स खोलें', 'Open Dr. Sanjeevani Chat')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        {/* Honest Non-Diagnostic Safety Disclosure */}
        <div className="rounded-2xl bg-sage-wash/70 border border-forest/20 p-4 flex items-start gap-3 text-xs sm:text-sm text-primary">
          <ShieldCheck className="w-5 h-5 text-forest dark:text-sage shrink-0 mt-0.5" />
          <div className="space-y-1">
            <strong className="font-bold">
              {l('सुरक्षा व स्वायत्तता सीमाएं:', 'Transparent Safety Guardrails & Human Control:')}
            </strong>
            <span className="text-secondary block leading-relaxed">
              {l(
                'यह एजेंट बीमारी का निदान या दवा तय नहीं करता। हर योजना, चेकलिस्ट और रिमाइंडर आपकी सहमति के बाद ही चलता है; गंभीर लक्षण होने पर यह तुरंत 108 सहायता दिखाता है।',
                'Care Agent never diagnoses diseases, prescribes drugs, or modifies medical records. It plans step-by-step preparation tasks, waits for your explicit approval before running any tool, and pauses immediately for emergency 108 care if urgent symptoms are mentioned.'
              )}
            </span>
          </div>
        </div>

        {/* Agent Live Stage Visualization */}
        <AgentStatus
          stage={currentStage}
          mode={effectiveDemo ? 'demo_simulated' : agentState.mode}
          llmInfo={backendStatus.llm}
        />

        {/* Emergency Override Panel (Highest Priority when Red Flags Appear) */}
        {emergencyGuidance && (
          <section
            role="alert"
            className="rounded-3xl bg-tier-red-bg border-2 border-tier-red-border p-5 sm:p-6 space-y-4 text-tier-red-text"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#B42824] text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="font-serif font-bold text-lg sm:text-xl">
                  {l(emergencyGuidance.title_hi, emergencyGuidance.title)}
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed">
                  {l(emergencyGuidance.summary_hi, emergencyGuidance.summary)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(emergencyGuidance.helplines || []).map((hl) => (
                hl.number === '108' ? (
                  <button
                    key={hl.number}
                    type="button"
                    onClick={() => openEmergencyModal({ source: 'care_agent_emergency', reason: emergencyGuidance.title })}
                    className="min-h-[52px] p-3 rounded-2xl bg-[#B42824] text-white font-bold flex items-center justify-between gap-2 shadow-sm hover:brightness-95 cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PhoneCall className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-mono">{hl.number}</p>
                        <p className="text-xs text-white/90 truncate">{l(hl.label_hi || hl.label, hl.label)}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                ) : (
                  <a
                    key={hl.number}
                    href={getEmergencyTelUri(hl.number)}
                    className="min-h-[52px] p-3 rounded-2xl bg-[#B42824] text-white font-bold flex items-center justify-between gap-2 shadow-sm hover:brightness-95"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PhoneCall className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-mono">{hl.number}</p>
                        <p className="text-xs text-white/90 truncate">{l(hl.label_hi || hl.label, hl.label)}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </a>
                )
              ))}
            </div>

            <ul className="list-disc pl-5 text-xs space-y-1">
              {(emergencyGuidance.immediate_steps || []).map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Main 12-Col Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 8 COLS: Goal Intake -> Plan -> Approval -> Task Tracker */}
          <div className="lg:col-span-8 space-y-6">
            {/* Goal Intake Card */}
            <section
              aria-label={l('स्वास्थ्य लक्ष्य दर्ज करें', 'Goal intake area')}
              className="clean-card p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-serif font-bold text-lg text-primary flex items-center gap-2">
                  <Compass className="w-5 h-5 text-forest dark:text-sage shrink-0" />
                  <span>{l('अपना स्वास्थ्य या देखभाल लक्ष्य बताएं', 'What would you like help organizing?')}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAdvancedContext((p) => !p)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest dark:text-sage hover:underline cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>
                    {showAdvancedContext
                      ? l('वैकल्पिक संदर्भ छुपाएं', 'Hide optional preferences')
                      : l('रिमाइंडर समय व संदर्भ जोड़ें', 'Add reminder time / context')}
                  </span>
                </button>
              </div>

              <div>
                <label htmlFor="care-agent-goal-input" className="sr-only">
                  {l('स्वास्थ्य लक्ष्य लिखें', 'Describe your health goal')}
                </label>
                <textarea
                  id="care-agent-goal-input"
                  rows={3}
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  placeholder={l(
                    'उदाहरण: "मैं कल के डॉक्टर अपॉइंटमेंट की तैयारी करना चाहता हूँ" या "मैं अपनी नींद सुधारना चाहता हूँ"...',
                    'Example: "I want to prepare for my doctor\'s appointment" or "I want to improve my sleep"...'
                  )}
                  className="w-full rounded-2xl bg-surface-secondary border border-border-strong p-3.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-forest dark:focus:ring-sage"
                />
              </div>

              {/* Optional Safe Preferences */}
              {showAdvancedContext && (
                <div className="p-4 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-3 animate-fadeIn">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="care-agent-time-pref" className="block text-xs font-semibold text-secondary mb-1">
                        {l('सुविधाजनक समय', 'Preferred Time Anchor')}
                      </label>
                      <select
                        id="care-agent-time-pref"
                        value={preferredTimeOfDay}
                        onChange={(e) => setPreferredTimeOfDay(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-surface border border-border-strong text-xs text-primary"
                      >
                        <option value="morning">{l('सुबह (Morning)', 'Morning')}</option>
                        <option value="afternoon">{l('दोपहर (Afternoon)', 'Afternoon')}</option>
                        <option value="evening">{l('शाम / रात (Evening)', 'Evening')}</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="care-agent-rem-date" className="block text-xs font-semibold text-secondary mb-1">
                        <CalendarClock className="w-3.5 h-3.5 inline mr-1" />
                        {l('लक्ष्य रिमाइंडर तिथि', 'Target Reminder Date')}
                      </label>
                      <input
                        id="care-agent-rem-date"
                        type="date"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-surface border border-border-strong text-xs text-primary"
                      />
                    </div>
                    <div>
                      <label htmlFor="care-agent-rem-time" className="block text-xs font-semibold text-secondary mb-1">
                        {l('रिमाइंडर समय', 'Target Time')}
                      </label>
                      <input
                        id="care-agent-rem-time"
                        type="time"
                        value={preferredTime}
                        onChange={(e) => setPreferredTime(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-surface border border-border-strong text-xs text-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-secondary mb-1.5">
                      {l('वेलनेस सुझावों को सुरक्षित रखने हेतु वैकल्पिक स्थितियां:', 'Optional comfort filters (used only to keep Wellness picks gentle):')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CONTEXT_CONDITIONS.map((cond) => {
                        const active = selectedConditions.includes(cond.id);
                        return (
                          <button
                            key={cond.id}
                            type="button"
                            onClick={() => toggleCondition(cond.id)}
                            aria-pressed={active}
                            className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                              active
                                ? 'bg-forest text-white border-forest'
                                : 'bg-surface text-secondary border-border-subtle hover:border-border-strong'
                            }`}
                          >
                            {l(cond.hi, cond.en)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Actions Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`min-h-[48px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer border ${
                    listening
                      ? 'bg-[#B42824] text-white border-[#B42824]'
                      : 'bg-surface-secondary text-primary border-border-subtle hover:border-border-strong'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-forest dark:text-sage" />}
                  <span>
                    {listening
                      ? l('बोलना रोकें', 'Stop Voice Input')
                      : l('लक्ष्य बोलकर लिखें (वैकल्पिक)', 'Speak Goal (Optional)')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePlanGoal()}
                  disabled={planning || !goalInput.trim()}
                  className="btn-primary min-h-[48px] px-6 rounded-xl text-sm font-bold shadow-card cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {planning
                      ? l('योजना बन रही है...', 'Creating Structured Plan...')
                      : l('संरचित योजना बनाएं', 'Plan Health Goal')}
                  </span>
                </button>
              </div>

              {/* Presentation & Demo Scenarios */}
              <div className="pt-3 border-t border-border-subtle space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  {l('त्वरित उदाहरण व प्रेजेंटेशन परिदृश्य:', 'Quick Example Goals & Presentation Scenarios:')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {DEMO_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setGoalInput(sc.goal);
                        handlePlanGoal(sc.goal);
                      }}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors text-left ${
                        sc.is_safety_demo
                          ? 'bg-tier-red-bg border-tier-red-border text-tier-red-text hover:brightness-95'
                          : 'bg-surface-secondary/70 border-border-subtle text-primary hover:border-forest/40 hover:bg-sage-wash/50'
                      }`}
                    >
                      {l(sc.label_hi, sc.label)}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Structured Plan Panel */}
            <AgentPlan plan={activePlan} />

            {/* Human-in-the-Loop Approval Panel */}
            <AgentApprovalPanel
              plan={activePlan}
              executing={executing}
              onApproveAndExecute={handleApproveAndExecute}
              onCancelTask={(tid) => handleTaskAction(tid, 'cancel')}
            />

            {/* Persistent Task Tracking & Verified Tool Results */}
            <AgentTaskList
              plan={activePlan}
              reminders={agentState.reminders || []}
              onRetryTask={(tid) => handleTaskAction(tid, 'retry')}
              onCancelTask={(tid) => handleTaskAction(tid, 'cancel')}
              onCompleteManual={(tid) => handleTaskAction(tid, 'complete_manual')}
            />
          </div>

          {/* RIGHT 4 COLS: Activity Ledger + Scope Boundary Summary */}
          <div className="lg:col-span-4 space-y-5">
            <AgentActivityLog logs={agentState.activity_logs || []} />

            <div className="clean-card p-5 space-y-3 text-xs">
              <h3 className="font-serif font-bold text-sm text-primary">
                {l('उपयोग किए जाने वाले टूल्स (5 सत्यापित)', '5 Bounded Care Agent Tools')}
              </h3>
              <ul className="space-y-2 text-secondary">
                <li>
                  <strong className="text-primary">1. Health Knowledge:</strong> Verified WHO, NHS, MedlinePlus &amp; MoHFW local guides.
                </li>
                <li>
                  <strong className="text-primary">2. Care Task Planner:</strong> Turns goals into structured preparation steps.
                </li>
                <li>
                  <strong className="text-primary">3. Task Management:</strong> Isolated SQLite state tracking (pending → completed / failed / cancelled).
                </li>
                <li>
                  <strong className="text-primary">4. Reminder Prep:</strong> Date/time validation, in-app pending reminders &amp; .ics calendar file.
                </li>
                <li>
                  <strong className="text-primary">5. Wellness Studio Match:</strong> Safe links to Pranayama, Dhyan &amp; beginner Yoga routines.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
