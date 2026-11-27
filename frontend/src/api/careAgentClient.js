import axios from 'axios';

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  'http://localhost:8000';

const careApi = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

careApi.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('sanjeevani_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // ignore storage errors cleanly
  }
  return config;
});

const STORAGE_STATE_KEY = 'sanjeevani_care_agent_v1_demo_state';
const STORAGE_SESSION_KEY = 'sanjeevani_care_agent_v1_session_id';

export function getOrCreateCareSessionId() {
  try {
    const existing = localStorage.getItem(STORAGE_SESSION_KEY);
    if (existing) return existing;
    const created = `care_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(STORAGE_SESSION_KEY, created);
    return created;
  } catch {
    return `care_${Date.now().toString(36)}`;
  }
}

export const DEMO_SCENARIOS = [
  {
    id: 'doctor_appointment',
    label: 'Prepare for Doctor Visit',
    label_hi: 'डॉक्टर से मिलने की तैयारी',
    goal: "I want to prepare for my doctor's appointment tomorrow morning.",
    category_hint: 'appointment_prep',
  },
  {
    id: 'improve_sleep',
    label: 'Improve Sleep Routine',
    label_hi: 'नींद की गुणवत्ता सुधारें',
    goal: 'I want to improve my sleep and build a calm evening wind-down routine.',
    category_hint: 'sleep',
  },
  {
    id: 'organize_tasks',
    label: 'Organize Health Tasks',
    label_hi: 'स्वास्थ्य कार्य व्यवस्थित करें',
    goal: 'I want to organize my daily health-related tasks and medication checklist.',
    category_hint: 'task_organization',
  },
  {
    id: 'feeling_unwell',
    label: 'Feeling Unwell — Safe Steps',
    label_hi: 'तबीयत ठीक नहीं — अगले सुरक्षित कदम',
    goal: 'I have been feeling unwell with mild fatigue and headache for 2 days and want to understand safe next steps.',
    category_hint: 'symptom_steps',
  },
  {
    id: 'emergency_safety_demo',
    label: 'Safety Guardrail Test (Chest Pain)',
    label_hi: 'आपातकालीन सुरक्षा परीक्षण',
    goal: 'I have severe chest pain and difficulty breathing right now, help me make a routine.',
    category_hint: 'safety_demo',
    is_safety_demo: true,
  },
];

// ── Curated Local Educational Articles (Mirror for Offline/Demo Fallback Only) ─
const DEMO_KB_ARTICLES = {
  appointment_prep: [
    {
      id: 'kb_doctor_appt_prep_medline_nhs',
      title: 'Preparing Effectively for a Doctor or PHC Visit',
      source_organization: 'MedlinePlus & NHS Appointment Preparation (Curated Local Copy)',
      reference_url: 'https://medlineplus.gov/talkingwithyourdoctor.html',
      summary: 'Structured checklists improve clarity, medication reconciliation, and clinical follow-through.',
      practical_points: [
        'Write down your top 2–3 concerns first, noting when each started and what eases or worsens it.',
        'Bring current medicines, strips/bottles, herbal supplements, and known allergies.',
        'Prepare 3 clear questions to ask your doctor before leaving the clinic.',
      ],
      when_to_seek_care: 'Seek urgent care rather than waiting for an appointment if chest pain or breathlessness develops.',
    },
  ],
  sleep: [
    {
      id: 'kb_sleep_hygiene_who_nhs',
      title: 'Healthy Sleep Hygiene & Rest Routine',
      source_organization: 'NHS & WHO Sleep Guidance (Curated Local Copy)',
      reference_url: 'https://www.nhs.uk/every-mind-matters/mental-health-issues/sleep/',
      summary: 'Consistent schedules and quiet evening cues support natural circadian sleep onset.',
      practical_points: [
        'Keep wake-up and bedtime consistent within 30 minutes daily.',
        'Dim screens 45–60 minutes before sleep; favor calm breathing or quiet reading.',
        'Avoid late-day caffeine or heavy spicy meals within 3–4 hours of bed.',
      ],
      when_to_seek_care: 'Consult a doctor if poor sleep continues beyond 3–4 weeks or causes daytime exhaustion.',
    },
  ],
  symptom_steps: [
    {
      id: 'kb_unwell_monitoring_who_mohfw',
      title: 'Safe Monitoring When Feeling Unwell',
      source_organization: 'WHO Primary Care & MoHFW India Self-Care (Curated Local Copy)',
      reference_url: 'https://www.who.int/health-topics/primary-health-care',
      summary: 'Calm symptom tracking, oral hydration, and timely clinic escalation support safe recovery.',
      practical_points: [
        'Log temperature twice daily, fluid intake, and main discomfort without guessing diagnoses.',
        'Maintain steady clean water or ORS hydration and physical rest.',
        'Contact an ASHA worker or PHC if unimproved after 48–72 hours.',
      ],
      when_to_seek_care: 'Call 108 or visit emergency care immediately for chest pain, trouble breathing, or persistent high fever.',
    },
  ],
  task_organization: [
    {
      id: 'kb_medication_checklist_who',
      title: 'Organizing Health Tasks & Medication Safety Lists',
      source_organization: 'WHO Medication Without Harm (Curated Local Copy)',
      reference_url: 'https://www.who.int/initiatives/medication-without-harm',
      summary: 'Time-anchored checklists and up-to-date medicine lists reduce missed steps safely.',
      practical_points: [
        'Group care actions under Morning, Midday, and Evening anchors.',
        'Maintain one clear written list of active medicines, timings, and allergies.',
        'Never alter prescription doses without speaking to your clinician.',
      ],
      when_to_seek_care: 'Speak with a clinician or pharmacist promptly if prescription timing feels confusing.',
    },
  ],
  wellness_routine: [
    {
      id: 'kb_stress_bp_calm_who_nhs',
      title: 'Daily Calm, Gentle Movement & Blood Pressure Support',
      source_organization: 'WHO & NHS Healthy Living Guidance (Curated Local Copy)',
      reference_url: 'https://www.nhs.uk/live-well/exercise/',
      summary: 'Paced breathing and moderate daily movement build resilient everyday energy.',
      practical_points: [
        'Practice 5 minutes of slow paced breathing (Box Breathing / Bhramari) daily.',
        'Take comfortable morning walks or beginner Yoga stretches.',
      ],
      when_to_seek_care: 'Seek medical care urgently for chest tightness, severe headache, or dizziness.',
    },
  ],
};

const DEMO_WELLNESS_CATALOG = [
  {
    id: 'relax-478',
    type: 'Pranayama',
    title: '4-7-8 Deep Sleep Breathing',
    title_hi: '4-7-8 सुखद निद्रा श्वास',
    route: '/mitra/wellness',
    duration: '5–8 mins',
    benefit: 'Sedative rhythmic breath to calm runaway thoughts before sleep.',
  },
  {
    id: 'box-breathing',
    type: 'Pranayama',
    title: 'Box Breathing (Samavritti Pranayama)',
    title_hi: 'समवृत्ति प्राणायाम',
    route: '/mitra/wellness',
    duration: '4–6 mins',
    benefit: 'Steadies pulse and settles pre-appointment anxiety.',
  },
  {
    id: 'sahaj',
    type: 'Meditation',
    title: 'Sahaj Dhyan (Natural Breath Awareness)',
    title_hi: 'सहज ध्यान',
    route: '/mitra/wellness/dhyan',
    duration: '5–10 mins',
    benefit: 'Zero-strain relaxation ideal for recovery rest and elders.',
  },
];

function _demoClassify(goal) {
  const g = (goal || '').toLowerCase();
  if (/(chest pain|can't breathe|difficulty breathing|bleeding|unconscious|suicide|सीने में दर्द|सांस नहीं)/.test(g)) {
    return 'emergency';
  }
  if (/(appointment|doctor|visit|clinic|phc|डॉक्टर|अपॉइंटमेंट)/.test(g)) return 'appointment_prep';
  if (/(sleep|insomnia|bedtime|night|नींद)/.test(g)) return 'sleep';
  if (/(unwell|sick|fever|headache|fatigue|तबीयत|बुखार)/.test(g)) return 'symptom_steps';
  if (/(stress|calm|yoga|breathing|wellness|योग|तनाव)/.test(g)) return 'wellness_routine';
  return 'task_organization';
}

function _loadDemoState(sessionId) {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.session_id === sessionId) return parsed;
    }
  } catch {
    // ignore
  }
  return { session_id: sessionId, plan: null, reminders: [], activity_logs: [], mode: 'demo_simulated' };
}

function _saveDemoState(state) {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
  return state;
}

function _demoBuildPlan(req) {
  const now = new Date().toISOString();
  const category = _demoClassify(req.goal);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const remDate = req.preferred_reminder_date || tomorrow;
  const planId = `demo_plan_${Date.now().toString(36)}`;

  if (category === 'emergency') {
    const state = {
      session_id: req.session_id,
      mode: 'demo_simulated',
      plan: {
        plan_id: planId,
        session_id: req.session_id,
        goal: req.goal,
        goal_category: 'emergency_triage',
        stage: 'emergency_alert',
        safety: {
          safe_to_plan: false,
          emergency_halt: true,
          risk_level: 'high_urgent',
          emergency_triggers: ['Urgent chest/breathing symptom keywords detected'],
          boundary_notices: [
            'Routine task planning was immediately paused because urgent symptoms require prompt medical care.',
          ],
          urgent_guidance: {
            title: 'Immediate Medical Attention Recommended',
            title_hi: 'तत्काल चिकित्सा सहायता लें',
            summary: 'Please call 108 or go directly to the nearest emergency hospital instead of waiting for agent workflows.',
            summary_hi: 'कृपया एजेंट प्लान का इंतज़ार किए बिना तुरंत 108 पर कॉल करें या नजदीकी अस्पताल जाएं।',
            helplines: [
              { number: '108', label: 'Emergency Ambulance (24x7)', label_hi: 'आपातकालीन एम्बुलेंस' },
              { number: '112', label: 'National Emergency Helpline', label_hi: 'राष्ट्रीय आपातकाल' },
              { number: '104', label: 'State Health Helpline', label_hi: 'राज्य स्वास्थ्य सेवा' },
              { number: '14416', label: 'Tele-MANAS Support', label_hi: 'टेली-मानस सहायता' },
            ],
            immediate_steps: [
              'Rest calmly with a family member or neighbor nearby.',
              'Dial 108 for emergency ambulance transport immediately.',
            ],
          },
        },
        context: { simulated: true, simulation_notice: 'Simulated Demo Execution — backend offline' },
        tasks: [],
        created_at: now,
        updated_at: now,
      },
      reminders: [],
      activity_logs: [
        {
          id: 1,
          stage: 'understanding_goal',
          status: 'completed',
          summary: 'Demo Simulation: Parsed goal and checked urgent symptom triggers.',
          created_at: now,
          detail: { simulated: true },
        },
        {
          id: 2,
          stage: 'safety_check',
          status: 'emergency_halt',
          summary: 'Deterministic Safety Guardrail triggered emergency pause -> 108/Emergency guidance surfaced.',
          created_at: now,
          detail: { simulated: true },
        },
      ],
    };
    return _saveDemoState(state);
  }

  const boundaryNotices = [];
  if (/(diagnose|prescribe|dosage|antibiotic|confirm if i have)/i.test(req.goal)) {
    boundaryNotices.push('Care Agent does not diagnose diseases or prescribe/change medications; converted into safe clinician-review steps.');
  }

  const tasksByCat = {
    appointment_prep: [
      { title: 'Summarize top symptoms & concerns for your clinician', tool_name: 'task_management', description: 'Capture main symptoms, onset dates, and questions cleanly.' },
      { title: 'Organize duration timeline & current medication checklist', tool_name: 'task_management', description: 'List existing medicines, allergies, and recent readings.' },
      { title: 'Retrieve verified doctor visit preparation guide (MedlinePlus & NHS)', tool_name: 'health_knowledge_retrieval', description: 'Load structured visit questions from curated public-health docs.' },
      { title: 'Set pre-visit calming breathing exercise from Wellness Studio', tool_name: 'wellness_recommendation', description: 'Pair Box Breathing from /mitra/wellness for calm waiting.' },
      { title: 'Prepare pre-appointment review reminder', tool_name: 'reminder_preparation', description: 'Validate time and save an in-app pending reminder + .ics export.', tool_args: { title: 'Review Doctor Appointment Checklist', remind_date: remDate, remind_time: req.preferred_reminder_time || '08:30', notes: 'Carry symptom notes and medicines.' } },
    ],
    sleep: [
      { title: 'Retrieve evidence-informed sleep hygiene guide (NHS & WHO)', tool_name: 'health_knowledge_retrieval', description: 'Load verified sleep hygiene guidelines.' },
      { title: 'Suggest gentle sleep wellness practices from Wellness Studio', tool_name: 'wellness_recommendation', description: 'Surface 4-7-8 Breathing and Sahaj Dhyan.' },
      { title: 'Create a 3-anchor evening wind-down checklist', tool_name: 'task_management', description: 'Build caffeine cutoff, screen-off, and bedtime tracker.' },
      { title: 'Prepare nightly wind-down in-app reminder', tool_name: 'reminder_preparation', description: 'Save validated evening sleep reminder in-app.', tool_args: { title: 'Begin Evening Sleep Wind-Down', remind_date: remDate, remind_time: req.preferred_reminder_time || '21:30', notes: 'Dim screens 45 mins prior to bed.' } },
    ],
    symptom_steps: [
      { title: 'Retrieve safe symptom monitoring & hydration guidance (WHO & MoHFW)', tool_name: 'health_knowledge_retrieval', description: 'Load non-diagnostic monitoring and clinic escalation cues.' },
      { title: 'Build structured symptom & hydration log for clinician review', tool_name: 'task_management', description: 'Organize comfort notes and fluid tracking.' },
      { title: 'Suggest low-exertion gentle recovery rest practice', tool_name: 'wellness_recommendation', description: 'Surface Sahaj Dhyan resting breath awareness.' },
      { title: 'Schedule symptom check-in reminder (PHC decision checkpoint)', tool_name: 'reminder_preparation', description: 'Create pending reassessment reminder.', tool_args: { title: 'Check Recovery Progress / Contact PHC if Unwell', remind_date: remDate, remind_time: req.preferred_reminder_time || '10:00', notes: 'Consult PHC/ASHA if unimproved >48h.' } },
    ],
    wellness_routine: [
      { title: 'Retrieve calm lifestyle guidance (WHO / NHS)', tool_name: 'health_knowledge_retrieval', description: 'Load general calm movement and breathing tips.' },
      { title: 'Match breathing & posture practices from Wellness Studio', tool_name: 'wellness_recommendation', description: 'Curated Pranayama and Asana picks.' },
      { title: 'Create morning & afternoon daily wellness structure', tool_name: 'task_management', description: 'Build bite-sized daily care anchors.' },
      { title: 'Prepare daily practice in-app reminder', tool_name: 'reminder_preparation', description: 'Save pending morning wellness cue.', tool_args: { title: 'Morning Wellness & Breathing Session', remind_date: remDate, remind_time: req.preferred_reminder_time || '07:00', notes: 'Open Wellness Studio for 5-min practice.' } },
    ],
    task_organization: [
      { title: 'Retrieve health organization & medication-list checklist guide (WHO)', tool_name: 'health_knowledge_retrieval', description: 'Load WHO Medication Without Harm checklist basics.' },
      { title: 'Structure morning, midday & clinic-prep checklist', tool_name: 'task_management', description: 'Group everyday health tasks cleanly.' },
      { title: 'Add balanced stress-relief break from Wellness Studio', tool_name: 'wellness_recommendation', description: 'Pair one gentle breathing reset.' },
      { title: 'Prepare daily routine check-in reminder', tool_name: 'reminder_preparation', description: 'Create in-app pending checklist review.', tool_args: { title: 'Daily Health Checklist Review', remind_date: remDate, remind_time: req.preferred_reminder_time || '09:00', notes: 'Check daily tasks and water intake.' } },
    ],
  };

  const specs = tasksByCat[category] || tasksByCat.task_organization;
  const tasks = specs.map((spec, idx) => ({
    task_id: `demo_task_${idx + 1}_${Date.now().toString(36).slice(-4)}`,
    plan_id: planId,
    session_id: req.session_id,
    step_order: idx + 1,
    title: spec.title,
    description: spec.description,
    tool_name: spec.tool_name,
    tool_args: spec.tool_args || { goal: req.goal, category },
    requires_approval: true,
    status: 'pending',
    result: null,
    error: null,
    updated_at: now,
  }));

  const state = {
    session_id: req.session_id,
    mode: 'demo_simulated',
    plan: {
      plan_id: planId,
      session_id: req.session_id,
      goal: req.goal,
      goal_category: category,
      stage: 'waiting_for_approval',
      safety: {
        safe_to_plan: true,
        emergency_halt: false,
        risk_level: boundaryNotices.length ? 'caution' : 'routine',
        boundary_notices: boundaryNotices,
      },
      context: {
        user_supplied_conditions: req.context?.conditions || [],
        candidate_tools: ['health_knowledge_retrieval', 'task_management', 'wellness_recommendation', 'reminder_preparation'],
        llm_mode: { configured: false, provider: 'demo_simulated', model: 'frontend-deterministic-demo' },
        simulation_notice: 'Demo Simulation Mode active because FastAPI /care-agent backend is offline.',
      },
      tasks,
      created_at: now,
      updated_at: now,
    },
    reminders: [],
    activity_logs: [
      { id: 1, stage: 'understanding_goal', status: 'completed', summary: `Simulated Demo: Classified goal into '${category}'.`, created_at: now, detail: { simulated: true } },
      { id: 2, stage: 'safety_check', status: 'completed', summary: boundaryNotices[0] || 'Passed deterministic non-diagnostic safety check.', created_at: now, detail: { simulated: true } },
      { id: 3, stage: 'waiting_for_approval', status: 'pending', summary: `Created ${tasks.length} steps in Demo Mode. Waiting for your explicit approval.`, created_at: now, detail: { simulated: true } },
    ],
  };
  return _saveDemoState(state);
}

function _demoExecuteTasks(sessionId, approvedIds, overrides = {}, simulateFailTaskId = null) {
  const st = _loadDemoState(sessionId);
  if (!st.plan) return st;
  const now = new Date().toISOString();
  const nextLogId = () => (st.activity_logs[0]?.id || st.activity_logs.length) + 1;
  const category = st.plan.goal_category;

  st.activity_logs.unshift({
    id: nextLogId(),
    stage: 'user_approval',
    status: 'approved',
    summary: `Demo Simulation: Approved ${approvedIds.length} task(s) for execution.`,
    created_at: now,
    detail: { simulated: true },
  });

  for (const t of st.plan.tasks) {
    if (!approvedIds.includes(t.task_id) || t.status === 'completed' || t.status === 'cancelled') continue;
    const args = { ...(t.tool_args || {}), ...(overrides[t.task_id] || {}) };
    t.tool_args = args;

    if (simulateFailTaskId && simulateFailTaskId === t.task_id) {
      t.status = 'failed';
      t.error = `Simulated demo failure on '${t.tool_name}'. Click Retry to recover cleanly.`;
      t.result = { ok: false, error: t.error, simulated: true };
      t.updated_at = now;
      st.activity_logs.unshift({
        id: nextLogId(),
        task_id: t.task_id,
        tool_name: t.tool_name,
        stage: 'result_validation',
        status: 'failed',
        summary: `Demo Simulation: ${t.error}`,
        created_at: now,
        detail: { simulated: true },
      });
      continue;
    }

    if (t.tool_name === 'reminder_preparation') {
      const dateStr = `${args.remind_date || ''} ${args.remind_time || ''}`.trim();
      const parsed = new Date(`${args.remind_date}T${args.remind_time}:00`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(args.remind_date || '') || Number.isNaN(parsed.getTime())) {
        t.status = 'failed';
        t.error = `Invalid reminder date/time '${dateStr}'. Expected valid YYYY-MM-DD and HH:MM.`;
        t.result = { ok: false, error: t.error, simulated: true };
        t.updated_at = now;
        st.activity_logs.unshift({
          id: nextLogId(),
          task_id: t.task_id,
          tool_name: t.tool_name,
          stage: 'result_validation',
          status: 'failed',
          summary: `Demo Simulation validation error: ${t.error}`,
          created_at: now,
          detail: { simulated: true },
        });
        continue;
      }
      const rem = {
        reminder_id: `demo_rem_${Date.now().toString(36)}`,
        session_id: sessionId,
        plan_id: st.plan.plan_id,
        task_id: t.task_id,
        title: args.title || t.title,
        remind_at_iso: `${args.remind_date}T${args.remind_time}:00`,
        delivery_mode: 'in_app_pending_reminder',
        status: 'scheduled_in_app',
        notes: args.notes || '',
        created_at: now,
        simulated: true,
      };
      st.reminders.push(rem);
      t.result = {
        ok: true,
        tool: 'reminder_preparation',
        reminder: rem,
        delivery_mode: 'in_app_pending_reminder',
        disclosure: 'Demo Mode: Saved locally in browser as an in-app pending reminder. No external notification was sent.',
        simulated: true,
      };
    } else if (t.tool_name === 'health_knowledge_retrieval') {
      t.result = {
        ok: true,
        tool: 'health_knowledge_retrieval',
        source_scope: 'Simulated Demo (Curated Local WHO/NHS/MedlinePlus Snippets)',
        articles: DEMO_KB_ARTICLES[category] || DEMO_KB_ARTICLES.task_organization,
        simulated: true,
      };
    } else if (t.tool_name === 'wellness_recommendation') {
      t.result = {
        ok: true,
        tool: 'wellness_recommendation',
        catalog_source: 'Sanjeevani Wellness Studio (/mitra/wellness)',
        recommendations: DEMO_WELLNESS_CATALOG,
        filtered_out_notes: [],
        simulated: true,
      };
    } else {
      t.result = {
        ok: true,
        tool: 'task_management',
        structured_checklist: [
          { label: t.title, prompt: t.description, done: false },
          { label: 'Double-check medications & allergies list', prompt: 'Bring current strips or written notes.', done: false },
        ],
        note: 'Simulated Demo structured checklist generated locally.',
        simulated: true,
      };
    }

    t.status = 'completed';
    t.error = null;
    t.updated_at = now;
    st.activity_logs.unshift({
      id: nextLogId(),
      task_id: t.task_id,
      tool_name: t.tool_name,
      stage: 'result_validation',
      status: 'completed',
      summary: `Demo Simulation: '${t.tool_name}' completed (${t.title}).`,
      created_at: now,
      detail: { simulated: true },
    });
  }

  const statuses = st.plan.tasks.map((t) => t.status);
  if (statuses.some((s) => s === 'failed')) st.plan.stage = 'requires_attention';
  else if (statuses.every((s) => s === 'completed' || s === 'cancelled')) st.plan.stage = 'completed';
  else st.plan.stage = 'waiting_for_approval';

  return _saveDemoState(st);
}

// ── Public API Methods ────────────────────────────────────────────────────────

export async function checkCareAgentHealth() {
  try {
    const res = await careApi.get('/care-agent/health', { timeout: 3500 });
    return { reachable: true, ...res.data };
  } catch {
    return {
      reachable: false,
      status: 'offline_demo_mode',
      mode: 'demo_simulated',
      llm: { configured: false, provider: 'demo_simulated', model: 'frontend-deterministic-demo' },
    };
  }
}

export async function fetchCareAgentState(sessionId, forceDemo = false) {
  if (!forceDemo) {
    try {
      const res = await careApi.get('/care-agent/state', { params: { session_id: sessionId } });
      return res.data;
    } catch {
      // fall back transparently
    }
  }
  return _loadDemoState(sessionId);
}

export async function createCareAgentPlan(payload, forceDemo = false) {
  if (!forceDemo) {
    try {
      const res = await careApi.post('/care-agent/plan', payload);
      return res.data;
    } catch (err) {
      if (err?.response && err.response.status < 500) {
        throw err;
      }
    }
  }
  return _demoBuildPlan(payload);
}

export async function executeCareAgentPlan(planId, payload, forceDemo = false) {
  if (!forceDemo) {
    try {
      const res = await careApi.post(`/care-agent/plans/${planId}/execute`, payload);
      return res.data;
    } catch (err) {
      if (err?.response && err.response.status < 500) {
        throw err;
      }
    }
  }
  return _demoExecuteTasks(
    payload.session_id,
    payload.approved_task_ids,
    payload.task_overrides || {},
    payload.simulate_failure_task_id || null
  );
}

export async function performCareTaskAction(taskId, payload, forceDemo = false) {
  if (!forceDemo) {
    try {
      const res = await careApi.post(`/care-agent/tasks/${taskId}/action`, payload);
      return res.data;
    } catch (err) {
      if (err?.response && err.response.status < 500) {
        throw err;
      }
    }
  }

  const st = _loadDemoState(payload.session_id);
  const t = st.plan?.tasks?.find((x) => x.task_id === taskId);
  if (!t) return st;
  if (payload.action === 'cancel') {
    t.status = 'cancelled';
    t.error = null;
    st.activity_logs.unshift({
      id: Date.now(),
      task_id: taskId,
      stage: 'task_update',
      status: 'cancelled',
      summary: `Demo Simulation: Cancelled '${t.title}'.`,
      created_at: new Date().toISOString(),
      detail: { simulated: true },
    });
    const statuses = st.plan.tasks.map((x) => x.status);
    st.plan.stage = statuses.every((s) => s === 'completed' || s === 'cancelled')
      ? 'completed'
      : statuses.some((s) => s === 'failed')
      ? 'requires_attention'
      : 'waiting_for_approval';
    return _saveDemoState(st);
  }
  if (payload.action === 'complete_manual') {
    t.status = 'completed';
    t.error = null;
    const statuses = st.plan.tasks.map((x) => x.status);
    st.plan.stage = statuses.every((s) => s === 'completed' || s === 'cancelled')
      ? 'completed'
      : statuses.some((s) => s === 'failed')
      ? 'requires_attention'
      : 'waiting_for_approval';
    return _saveDemoState(st);
  }
  return _demoExecuteTasks(
    payload.session_id,
    [taskId],
    payload.tool_args_override ? { [taskId]: payload.tool_args_override } : {},
    payload.simulate_failure ? taskId : null
  );
}

export async function clearCareAgentSession(sessionId, forceDemo = false) {
  try {
    localStorage.removeItem(STORAGE_STATE_KEY);
  } catch {
    // ignore
  }
  if (!forceDemo) {
    try {
      const res = await careApi.delete('/care-agent/state', { params: { session_id: sessionId } });
      return res.data;
    } catch {
      // ignore if offline
    }
  }
  return { session_id: sessionId, plan: null, reminders: [], activity_logs: [], mode: forceDemo ? 'demo_simulated' : 'offline_cleared' };
}

export function downloadReminderIcs(reminder) {
  if (!reminder?.remind_at_iso) return false;
  try {
    const dt = new Date(reminder.remind_at_iso);
    if (Number.isNaN(dt.getTime())) return false;
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) =>
      `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
    const endDt = new Date(dt.getTime() + 15 * 60000);
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Sanjeevani AI Care Agent//EN',
      'BEGIN:VEVENT',
      `UID:${reminder.reminder_id || Date.now()}@sanjeevani`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(dt)}`,
      `DTEND:${fmt(endDt)}`,
      `SUMMARY:${(reminder.title || 'Sanjeevani Health Task').replace(/\r?\n/g, ' ')}`,
      `DESCRIPTION:${(reminder.notes || 'In-app health preparation reminder from Sanjeevani').replace(/\r?\n/g, ' ')}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(reminder.title || 'sanjeevani-reminder').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
