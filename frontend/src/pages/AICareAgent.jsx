import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles, FileText, Mic, ListChecks, KeyRound, ShieldCheck,
  RefreshCw, ArrowRight, LayoutDashboard, CalendarClock
} from 'lucide-react';
import toast from 'react-hot-toast';

import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { pageTransition } from '../design-system/motion';
import BackButton from '../components/BackButton';

import AgentActivityLog from '../components/agent/AgentActivityLog';
import OpenRouterConfigPanel from '../components/ai_care/OpenRouterConfigPanel';
import DocumentIntelligenceWorkspace from '../components/ai_care/DocumentIntelligenceWorkspace';
import VoiceToActionWorkspace from '../components/ai_care/VoiceToActionWorkspace';
import CareCoordinatorWorkspace from '../components/ai_care/CareCoordinatorWorkspace';

import {
  clearAiCareSession,
  fetchAiCareHealth,
  fetchAiCareOverview,
  getOrCreateCareSessionId,
} from '../api/aiCareClient';

export default function AICareAgent() {
  const { l } = useLanguage();
  const { reducedMotion } = useTheme();

  const [sessionId] = useState(getOrCreateCareSessionId);
  const [activeTab, setActiveTab] = useState('home');
  const [showOpenRouterPanel, setShowOpenRouterPanel] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const [health, setHealth] = useState({ reachable: null, openrouter_configured: false });
  const [agentState, setAgentState] = useState({
    session_id: sessionId,
    mode: 'backend_live',
    openrouter: null,
    plan: null,
    documents: [],
    coordinator: { metrics: {}, tasks: [], reminders: [], suggestions: [] },
    reminders: [],
    activity_logs: [],
  });

  const refreshState = useCallback(
    async (preloadedState = null) => {
      if (preloadedState && preloadedState.session_id) {
        setAgentState(preloadedState);
        return;
      }
      try {
        const overview = await fetchAiCareOverview(sessionId);
        setAgentState(overview);
      } catch {
        // offline fallback gracefully preserves existing snapshot
      }
    },
    [sessionId]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const h = await fetchAiCareHealth();
      if (!mounted) return;
      setHealth(h);
      if (h.reachable) {
        try {
          const overview = await fetchAiCareOverview(sessionId);
          if (mounted && overview) {
            setAgentState(overview);
            if (overview.openrouter && !overview.openrouter.configured) {
              setShowOpenRouterPanel(true);
            }
          }
        } catch {
          // ignore cleanly
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [sessionId]);

  const handleOpenRouterUpdated = (nextCfg) => {
    setAgentState((prev) => ({
      ...prev,
      openrouter: nextCfg,
    }));
    setHealth((prev) => ({
      ...prev,
      openrouter_configured: Boolean(nextCfg?.configured),
    }));
  };

  const handleResetSession = async () => {
    try {
      const cleared = await clearAiCareSession(sessionId);
      setAgentState(cleared);
      toast.success(l('AI Care सत्र रीसेट किया गया।', 'AI Care session reset cleanly.'));
    } catch {
      toast.error('Could not reset session.');
    }
  };

  const openrouterStatus = agentState?.openrouter || {
    provider: 'openrouter',
    configured: Boolean(health.openrouter_configured),
    selected_model: 'openai/gpt-4o-mini',
    model_capabilities: { vision: true, tools: true, structured_output: true, audio: false },
  };

  const metrics = agentState?.coordinator?.metrics || {};
  const documents = agentState?.documents || [];
  const tasks = agentState?.coordinator?.tasks || [];
  const reminders = agentState?.reminders || [];
  const pendingApprovalTasks = tasks.filter((t) => ['pending', 'proposed', 'awaiting_approval'].includes(t.status));

  const tabs = [
    { id: 'home', label: l('AI केयर होम', 'AI Care Home'), icon: LayoutDashboard },
    { id: 'documents', label: l('दस्तावेज़ इंटेलिजेंस', 'Document Intelligence'), icon: FileText },
    { id: 'voice', label: l('वॉइस-टू-एक्शन', 'Voice-to-Action'), icon: Mic },
    { id: 'coordinator', label: l('केयर कोऑर्डिनेटर', 'Care Coordinator'), icon: ListChecks },
  ];

  const motionProps = reducedMotion ? {} : pageTransition;

  return (
    <motion.div
      {...motionProps}
      className="min-h-screen bg-mist text-primary py-6 sm:py-8 px-4 sm:px-6 lg:px-8 safe-bottom-nav"
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* ── COMMAND CENTER HEADER ── */}
        <header className="clean-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <BackButton to="/mitra" label={l('वापस', 'Back')} />
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold border border-border-subtle">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Sanjeevani AI Care • Isolated Multimodal Agent Command Center</span>
                </span>
                {demoMode && (
                  <span className="px-2.5 py-0.5 rounded-full bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border text-xs font-bold">
                    DEMO MODE ACTIVE
                  </span>
                )}
              </div>

              <h1 className="font-serif font-bold text-2xl sm:text-3xl text-primary tracking-tight">
                {l('संजीवनी AI केयर — एजेंटिक कमांड सेंटर', 'Sanjeevani AI Care — Multimodal Agentic Command Center')}
              </h1>
              <p className="text-xs sm:text-sm text-secondary max-w-3xl">
                {l(
                  'मेडिकल दस्तावेज़ विश्लेषण, वॉइस-टू-एक्शन मल्टी-गोल प्लानिंग और स्वायत्त देखभाल समन्वयक — स्वतंत्र OpenRouter LLM व आपकी स्पष्ट सहमति के साथ।',
                  'Medical Document Intelligence, Voice-to-Action orchestration, and Persistent Care Coordination — strictly isolated from the clinical chatbot and powered exclusively by OpenRouter.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowOpenRouterPanel((p) => !p)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  openrouterStatus?.configured
                    ? 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                    : 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  {openrouterStatus?.configured
                    ? `OpenRouter: ${openrouterStatus.selected_model.split('/').pop()}`
                    : l('OpenRouter सेटअप', 'Configure OpenRouter')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDemoMode((p) => !p)}
                aria-pressed={demoMode}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  demoMode
                    ? 'bg-terracotta text-white border-terracotta'
                    : 'bg-surface border-border-strong text-secondary hover:text-primary'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{demoMode ? l('डेमो मोड चालू', 'Demo Mode: ON') : l('प्रस्तुति डेमो मोड', 'Demo Mode')}</span>
              </button>

              <button
                type="button"
                onClick={handleResetSession}
                className="btn-secondary min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                title={l('सत्र साफ़ करें', 'Reset AI Care Session')}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{l('रीसेट', 'Reset')}</span>
              </button>
            </div>
          </div>

          {/* Primary Command Center Navigation Tabs */}
          <nav aria-label="AI Care Modules" className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-surface-secondary border border-border-subtle" role="tablist">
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
                  className={`flex-1 min-w-[155px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold min-h-[44px] cursor-pointer transition-colors ${
                    active ? 'bg-forest text-white shadow-xs' : 'text-secondary hover:text-primary hover:bg-surface'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Safety Boundary Strip */}
          <div className="p-3 rounded-xl bg-surface-secondary/75 border border-border-subtle text-xs text-secondary flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-forest dark:text-sage shrink-0 mt-0.5" />
            <span>
              {l(
                'चिकित्सा सुरक्षा सीमा: AI Care रोग का निदान नहीं करता, दवा नहीं लिखता और बिना आपकी पुष्टि के कोई रिकॉर्ड साझा नहीं करता। आपातकाल में तुरंत 108 पर कॉल करें।',
                'Safety Guardrail: AI Care never diagnoses illness, prescribes medications, alters doses, or executes consequential actions without your approval. Always dial 108 in emergencies.'
              )}
            </span>
          </div>
        </header>

        {/* Expandable OpenRouter Configuration Panel */}
        {(showOpenRouterPanel || !openrouterStatus?.configured) && (
          <OpenRouterConfigPanel
            openrouterStatus={openrouterStatus}
            onConfigUpdated={handleOpenRouterUpdated}
          />
        )}

        {/* ── TAB 1: AI CARE HOME ── */}
        {activeTab === 'home' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-6">
              {/* 3 Multimodal Capability Launch Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('documents')}
                  className="clean-card p-5 text-left space-y-3 hover:border-forest transition-all cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono font-bold text-muted">AGENT 1</span>
                    <h2 className="font-serif font-bold text-base text-primary group-hover:text-forest dark:group-hover:text-sage">
                      {l('मेडिकल दस्तावेज़ विश्लेषण', 'Document Intelligence')}
                    </h2>
                    <p className="text-xs text-secondary leading-relaxed">
                      {l(
                        'PDF व फोटो रिपोर्ट से OCR, पृष्ठ संदर्भ, अनिश्चितता जांच और डॉक्टर प्रश्न बनाएं।',
                        'Upload PDF/image labs or prescriptions for local OCR, page provenance, uncertainty flags & tasks.'
                      )}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-forest dark:text-sage">
                    <span>Open Workspace</span> <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('voice')}
                  className="clean-card p-5 text-left space-y-3 hover:border-forest transition-all cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-forest-subtle text-terracotta flex items-center justify-center">
                    <Mic className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono font-bold text-muted">AGENT 2</span>
                    <h2 className="font-serif font-bold text-base text-primary group-hover:text-forest dark:group-hover:text-sage">
                      {l('वॉइस-टू-एक्शन एजेंट', 'Voice-to-Action Agent')}
                    </h2>
                    <p className="text-xs text-secondary leading-relaxed">
                      {l(
                        'बोलकर या संपादित कर एक ही आदेश से कई लक्ष्य, निर्भरता व अनुमोदित कार्य चलाएं।',
                        'Convert multi-goal Hindi/English speech into decomposed steps, safety checks & verified execution.'
                      )}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-forest dark:text-sage">
                    <span>Open Voice Studio</span> <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('coordinator')}
                  className="clean-card p-5 text-left space-y-3 hover:border-forest transition-all cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center">
                    <ListChecks className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono font-bold text-muted">AGENT 3</span>
                    <h2 className="font-serif font-bold text-base text-primary group-hover:text-forest dark:group-hover:text-sage">
                      {l('केयर कोऑर्डिनेटर', 'Care Coordinator')}
                    </h2>
                    <p className="text-xs text-secondary leading-relaxed">
                      {l(
                        'निरंतर कार्य स्थिति, बकाया समय-सीमा, निर्भरता और अगले कदमों का मूल्यांकन करें।',
                        'Evaluate incomplete tasks, dependency locks, overdue reminders & next recommended actions.'
                      )}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-forest dark:text-sage">
                    <span>Manage Tasks</span> <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>

              {/* Command Center Overview Snapshots */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Pending Approvals & Active Tasks */}
                <section className="clean-card p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
                    <h3 className="font-serif font-bold text-base text-primary">
                      {l('लंबित स्वीकृतियां व कार्य', 'Pending Approvals & Active Tasks')}
                    </h3>
                    <span className="font-mono text-xs text-forest dark:text-sage font-bold">
                      {metrics.completed_tasks || 0}/{metrics.total_tasks || 0} Done
                    </span>
                  </div>

                  {pendingApprovalTasks.length === 0 ? (
                    <p className="text-xs text-muted py-3">
                      {l(
                        'कोई कार्य स्वीकृति के लिए लंबित नहीं है। ऊपर किसी एजेंट से नया वर्कफ़्लो शुरू करें।',
                        'No pending approvals right now. Start via Document Intelligence, Voice-to-Action, or Demo C.'
                      )}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {pendingApprovalTasks.slice(0, 4).map((t) => (
                        <li key={t.task_id} className="p-2.5 rounded-xl bg-surface-secondary/75 border border-border-subtle text-xs flex items-center justify-between gap-2">
                          <span className="font-semibold text-primary truncate">{t.title}</span>
                          <span className="px-2 py-0.5 rounded bg-tier-yellow-bg text-tier-yellow-text text-[10px] font-bold shrink-0">
                            {t.is_blocked ? 'Blocked' : 'Awaiting Approval'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {tasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('coordinator')}
                      className="text-xs font-bold text-forest dark:text-sage hover:underline cursor-pointer"
                    >
                      Open Care Coordinator Queue →
                    </button>
                  )}
                </section>

                {/* Recently Processed Documents & Upcoming Reminders */}
                <div className="space-y-4">
                  <section className="clean-card p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
                      <h3 className="font-serif font-bold text-base text-primary">
                        {l('हाल के दस्तावेज़', 'Recently Processed Documents')}
                      </h3>
                      <span className="font-mono text-xs text-muted">{documents.length}</span>
                    </div>
                    {documents.length === 0 ? (
                      <p className="text-xs text-muted">No documents processed yet.</p>
                    ) : (
                      <ul className="space-y-2">
                        {documents.slice(0, 3).map((d) => (
                          <li key={d.doc_id}>
                            <button
                              type="button"
                              onClick={() => setActiveTab('documents')}
                              className="w-full p-2.5 rounded-xl bg-surface-secondary/75 border border-border-subtle text-left text-xs flex items-center justify-between gap-2 hover:border-forest cursor-pointer"
                            >
                              <span className="font-semibold text-primary truncate">{d.filename}</span>
                              <span className="font-mono text-[11px] text-secondary shrink-0">{d.document_type}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="clean-card p-5 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-border-subtle pb-2">
                      <h3 className="font-serif font-bold text-sm text-primary flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4 text-terracotta" />
                        <span>{l('आगामी इन-ऐप रिमाइंडर', 'Upcoming In-App Reminders')}</span>
                      </h3>
                      <span className="font-mono text-xs text-muted">{reminders.length}</span>
                    </div>
                    {reminders.length === 0 ? (
                      <p className="text-xs text-muted">No pending reminders scheduled.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {reminders.slice(0, 3).map((r) => (
                          <li key={r.reminder_id} className="text-xs flex items-center justify-between gap-2">
                            <span className="text-primary font-semibold truncate">{r.title}</span>
                            <span className="font-mono text-[11px] text-muted shrink-0">{r.remind_at_iso}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            </div>

            {/* Agent Activity Visualization Panel (4 cols) */}
            <div className="lg:col-span-4">
              <AgentActivityLog logs={agentState?.activity_logs || []} />
            </div>
          </div>
        )}

        {/* ── TAB 2: DOCUMENT INTELLIGENCE WORKSPACE ── */}
        {activeTab === 'documents' && (
          <DocumentIntelligenceWorkspace
            sessionId={sessionId}
            documents={documents}
            openrouterStatus={openrouterStatus}
            onStateUpdated={refreshState}
            onOpenSettings={() => setShowOpenRouterPanel(true)}
            onGoToCoordinator={() => setActiveTab('coordinator')}
          />
        )}

        {/* ── TAB 3: VOICE-TO-ACTION WORKSPACE ── */}
        {activeTab === 'voice' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              <VoiceToActionWorkspace
                sessionId={sessionId}
                agentState={agentState}
                openrouterStatus={openrouterStatus}
                demoMode={demoMode}
                onEnableDemoMode={() => setDemoMode(true)}
                onOpenSettings={() => setShowOpenRouterPanel(true)}
                onStateUpdated={refreshState}
              />
            </div>
            <div className="lg:col-span-4">
              <AgentActivityLog logs={agentState?.activity_logs || []} />
            </div>
          </div>
        )}

        {/* ── TAB 4: CARE COORDINATOR WORKSPACE ── */}
        {activeTab === 'coordinator' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              <CareCoordinatorWorkspace
                sessionId={sessionId}
                agentState={agentState}
                openrouterStatus={openrouterStatus}
                demoMode={demoMode}
                onOpenSettings={() => setShowOpenRouterPanel(true)}
                onStateUpdated={refreshState}
              />
            </div>
            <div className="lg:col-span-4">
              <AgentActivityLog logs={agentState?.activity_logs || []} />
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
