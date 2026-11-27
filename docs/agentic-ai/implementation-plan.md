# Sanjeevani AI Care Agent — Inspection & Implementation Plan

**Created:** 2026-11-26  
**Status:** Ready for Implementation  
**Primary Directive:** Zero regressions or modifications to existing clinical chatbot, screening, voice, auth, or database schemas.

---

## 1. Existing Architecture Relevant to This Feature

### Frontend (`d:\Sanjeevani\frontend`)
- **Framework & Build:** React `19.2.8` with Vite `8.3.0`, React Router `v7.18.3`, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion `13.5.1`, Radix UI primitives (`@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-tabs`), Lucide React icons.
- **Design System & Visual Identity:** Himalayan Clinical Sanctuary tokens in `src/index.css` (`#F7F4EC` warm cream background, `#FFFFFF` elevated cards, `#123B32` deep forest green primary, `#E8EFE8` sage secondary, `#C97A24` soft amber warnings, `#B42824` emergency 108 alerts; `Fraunces` display headings + `Plus Jakarta Sans` UI text + `Noto Sans Devanagari` + `JetBrains Mono`).
- **Routing & Auth:** `src/App.jsx` lazy-loads route pages wrapped in `ErrorBoundary`, `ThemeProvider`, `LanguageProvider`, and `AuthProvider` (`localStorage` key `sanjeevani_token`).
- **Navigation:** `src/components/Navbar.jsx` (desktop bar, display/voice controls popover, role-aware links, mobile slide-down drawer) and `src/components/MobileBottomNav.jsx`.
- **Wellness Content (Read-Only Reference):** `src/pages/WellnessStudio.jsx` and `src/lib/poseDetection.js` contain real curated practices (`PRANAYAMA_PATTERNS`: Anulom Vilom, Box Breathing, Bhramari, 4-7-8 Deep Sleep Breathing, Sahaj Dhyan; `YOGA_ASANAS`: Tadasana, Vrikshasana, Virabhadrasana II, Utkatasana, Bhujangasana; `MARMA_POINTS`: Adhipati, Kshipra, Hridaya, Nabhi, Janu).

### Backend (`d:\Sanjeevani\backend`)
- **Framework:** FastAPI (`app/main.py`) with SlowAPI rate limiting, CORS middleware, and modular routers (`auth_api`, `admin_api`, `chat`, `screen`, `voice`, `reports`, `companion`, `asha`, `activity_api`).
- **Agent Orchestration Availability:** `langgraph` and `langchain-core` are already installed in `backend/.venv` (`backend/requirements.txt`). The existing chatbot uses `app/agents/graph.py` (`sanjeevani_workflow`) and checkpointing into `sessions.db`. **This existing graph will not be touched or imported by Care Agent workflows.**
- **Available LLM Providers & Keys (`app/config.py`):** Settings already declare `GROQ_API_KEY`, `GEMINI_API_KEY`, `SARVAM_API_KEY`, and `PRIMARY_LLM_PROVIDER`. We will access configuration read-only via `app.config.settings` inside an isolated LLM adapter (`care_agent/llm.py`) and fall back cleanly to deterministic planning whenever API keys/connectivity are unavailable.
- **Database (`app/db/schema.py`, `sanjeevani.db`):** Uses SQLAlchemy Core tables (`users`, `otps`, `conversation_index`, `patient_encounters`, `analytics_events`, `activity_logs`, `consultations`). To strictly obey zero schema changes, our new module will use its own **isolated SQLite store (`backend/care_agent.db`)** initialized with WAL mode inside `app/care_agent/storage.py`.
- **Auth Dependency:** `app/core/auth.py` exposes `get_optional_current_user` cleanly for optional JWT binding without altering any auth token or session contracts.

---

## 2. Files to Be Created

### Documentation (`docs/agentic-ai/`)
1. `docs/agentic-ai/implementation-plan.md` — Inspection findings & plan (this document).
2. `docs/agentic-ai/architecture.md` — Detailed workflow, safety guardrails, storage, and tool architecture.
3. `docs/agentic-ai/demo-guide.md` — Live presentation script and failure/safety test walkthrough.
4. `docs/agentic-ai/implementation-report.md` — Final audit of files created/changed, verification, and honest limits/simulations.

### Backend (`backend/app/care_agent/`)
1. `backend/app/care_agent/__init__.py`
2. `backend/app/care_agent/schemas.py` — Pydantic request/response contracts (Goal intake, Plan steps, Task states, Tool results, Activity logs, Reminders).
3. `backend/app/care_agent/knowledge_corpus.json` — Isolated curated public health knowledge entries referencing reputable non-diagnostic educational guidance (WHO, NHS, MedlinePlus, MoHFW/ICMR).
4. `backend/app/care_agent/safety.py` — Deterministic clinical safety gate (urgent symptom escalation to `108`/`104`/`14416`, blocking autonomous diagnosis/prescribing/dosage/record mutation, PII/chain-of-thought scrubbing).
5. `backend/app/care_agent/llm.py` — Isolated optional structured-goal interpreter reading `app.config.settings` read-only with deterministic fallback.
6. `backend/app/care_agent/storage.py` — Isolated SQLite persistence (`care_agent.db` WAL mode) for plans, tasks (`pending`, `approved`, `in_progress`, `completed`, `failed`, `cancelled`), in-app pending reminders, and audit activity logs.
7. `backend/app/care_agent/tools.py` — 5 bounded, verified tools (`health_knowledge_retrieval`, `care_task_planner`, `task_management`, `reminder_preparation`, `wellness_recommendation`) with explicit input validation and transparent error returns.
8. `backend/app/care_agent/workflow.py` — Isolated LangGraph `StateGraph` implementing bounded agent stages (`understand_goal` -> `safety_check` -> `gather_context` -> `generate_plan` awaiting user approval) plus controlled tool execution runner after user approval.
9. `backend/app/care_agent/service.py` — Orchestration facade managing lifecycle transitions (`plan`, `approve_and_execute`, `execute_task`, `update_task`, `create_reminder`, `get_state`, `clear_session`).
10. `backend/app/care_agent/routes.py` — FastAPI router at `/care-agent/*` (`GET /care-agent/health`, `POST /care-agent/plan`, `POST /care-agent/plans/{plan_id}/execute`, `POST /care-agent/tasks/{task_id}/action`, `PATCH /care-agent/tasks/{task_id}`, `POST /care-agent/reminders`, `GET /care-agent/state`, `GET /care-agent/demo-scenarios`).
11. `backend/tests/test_care_agent.py` — Pytest suite covering goal understanding, plan generation, approval gating, tool execution, task state lifecycle, failed/invalid tool handling, and emergency safety gating.

### Frontend (`frontend/src/`)
1. `frontend/src/api/careAgentClient.js` — Isolated API client + transparent offline/demo deterministic engine (`DEMO MODE` badge, strictly labeled simulated tool outputs, local isolated `sanjeevani_care_agent_v1_*` storage).
2. `frontend/src/components/agent/AgentStatus.jsx` — Agent workflow pipeline indicator (`Understanding goal` -> `Gathering info` -> `Creating plan` -> `Waiting for approval` -> `Executing approved tasks` -> `Completed` / `Requires attention`).
3. `frontend/src/components/agent/AgentPlan.jsx` — Goal summary, categorized steps, retrieved knowledge/wellness previews, and step-by-step metadata.
4. `frontend/src/components/agent/AgentApprovalPanel.jsx` — Interactive consent gate where the user reviews, selects/deselects individual tasks, edits reminder schedule inputs, and explicitly approves execution.
5. `frontend/src/components/agent/AgentTaskList.jsx` — Persistent task tracker with live progress bar and controls (`pending`, `approved`, `in_progress`, `completed`, `failed`, `cancelled`, retry/cancel).
6. `frontend/src/components/agent/AgentActivityLog.jsx` — Transparent chronological log of decisions, tools invoked, validated outputs, errors, and user-attention notices (zero raw chain-of-thought).
7. `frontend/src/pages/AICareAgent.jsx` — Dedicated Himalayan Sanctuary workspace with goal intake (text + safe optional Web Speech API dictation reuse), quick presentation scenarios, emergency triage alert state, safety guardrail banner, Plan/Approval/Tasks/Activity panels, and `.ics` calendar export for approved pending reminders.

---

## 3. Existing Files Requiring Minimal Modification (Strictly Additive)

1. `backend/app/main.py` — Mount `care_agent.routes.router` via 2 additive lines (`from app.care_agent import routes as care_agent_routes` + `app.include_router(care_agent_routes.router)`). Zero modifications to existing middleware, lifespan, or routers.
2. `frontend/src/App.jsx` — Add lazy import for `AICareAgent` and additive `<Route path="/care-agent" ...>` & `<Route path="/mitra/care-agent" ...>`. Zero changes to any existing route.
3. `frontend/src/components/Navbar.jsx` — Append 1 link (`Care Agent` -> `/care-agent`) to citizen/guest navigation links and mobile drawer without altering existing links or behavior.
4. `frontend/src/pages/PatientDashboard.jsx` — Add 1 non-intrusive card linking to `/care-agent` inside existing dashboard workspace without removing or editing existing cards.

**Files Explicitly Protected (Untouched):**
- `frontend/src/pages/Chat.jsx`, `frontend/src/api/client.js`, `frontend/src/components/LiveVoiceRoom.jsx`, `frontend/src/pages/Screening.jsx`, `frontend/src/pages/WellnessStudio.jsx`
- `backend/app/api/chat.py`, `backend/app/agents/graph.py`, `backend/app/agents/nodes/*`, `backend/app/core/triage_engine.py`, `backend/app/db/schema.py`, `backend/app/core/auth.py`

---

## 4. Isolation Strategy

- **Runtime & Storage Isolation:** Separate SQLite database `care_agent.db`, separate router prefix `/care-agent`, separate LangGraph `StateGraph` instance (`care_agent_workflow`), separate frontend API file (`careAgentClient.js`), and isolated browser storage key prefix (`sanjeevani_care_agent_v1_*`).
- **Zero Chatbot Coupling:** Neither backend `care_agent` nor frontend `AICareAgent` imports `chat.py`, `sanjeevani_workflow`, `client.js`, or `StructuredBotMessage`. Optional voice dictation uses standard browser Web Speech API fallback cleanly rather than altering `voiceClient.js` or `LiveVoiceRoom.jsx`.
- **Fail-Safe Startup:** `app.main` mounts `care_agent` cleanly without touching `lifespan`; if `care_agent` fails in isolation, core endpoints continue running unaffected.

---

## 5. Proposed Agent Architecture

```
USER GOAL (Goal Intake + Optional Context)
   │
   ▼
[1. Goal Understanding] ── parses domain (sleep, appointment_prep, symptom_steps,
   │                       task_organization, wellness_routine), language & cues
   ▼
[2. Deterministic Safety Gate] ── Red-flag emergency? ──YES──► HALT PLANNING + 108/112/14416 Urgent Care
   │
  NO (checks sensitive action / medical-decision blocks)
   ▼
[3. Structured Context Gathering] ── merges safe user preferences + tool suitability
   ▼
[4. Bounded Plan Generation (LangGraph)] ── Care Task Planner builds structured JSON plan
   │                                         + saves initial `pending` tasks in SQLite
   ▼
[5. Explicit User Approval Gate (`waiting_for_approval`)] ── user reviews steps & clicks Approve
   │
   ▼
[6. Controlled Tool Execution & Result Validation]
   ├── Tool 1: Health Knowledge Retrieval (WHO / NHS / MedlinePlus / MoHFW curated JSON)
   ├── Tool 2: Care Task Planner (structured checklists & step ordering)
   ├── Tool 3: Task Management (SQLite state transitions: in_progress → completed/failed/cancelled)
   ├── Tool 4: Reminder Preparation (strict datetime validation → in_app_pending_reminder + .ics export)
   └── Tool 5: Wellness Recommendation (curated Wellness Studio practices & /mitra/wellness links)
   │
   ▼
[7. Transparent Activity Log & Completion / Requires-Attention Report]
```

---

## 6. Safety Strategy

- **No Autonomous Diagnosis or Prescribing:** System rejects diagnosis/prescription/dosage change intent (`sensitive_action_blocked`), stating educational scope only.
- **Urgent Symptom Override (`safety.py`):** Deterministic multilingual regex patterns (English, Hindi, Hinglish, Devanagari) inspect every input before planning; acute emergencies bypass routine workflows and present immediate `108` ambulance / `104` health helpline / `14416` Tele-MANAS guidance.
- **No Fabricated Tool Calls or Notifications:** Reminders save explicitly as `in_app_pending_reminder` with clear disclosure that no external push/SMS was transmitted. Demo simulation mode displays a clear banner and labels every simulated tool result.
- **Human-in-the-Loop Approval:** State transitions pause at `waiting_for_approval`; execution runs only on tasks explicitly confirmed by the user.

---

## 7. Testing Strategy

1. **Backend (`pytest`):** Existing tests (`test_clinical_triage.py`, `test_safety_graph.py`) + new `tests/test_care_agent.py` verifying goal parsing, plan structure, approval enforcement, real tool execution, invalid reminder date failure handling, task cancellation/retry, and red-flag safety interruption.
2. **Frontend Build & Lint:** `npm run build` and `npm run lint` (0 errors).
3. **Browser E2E & Accessibility (`Playwright` + `@axe-core/playwright`):** Verify `/care-agent` end-to-end across desktop (`1280x800`) and mobile (`360x740`), both with mocked live API responses AND offline Demo Mode + simulated failure scenario, confirming `0` console/page errors, `0` critical/serious Axe issues, and intact `/mitra/chat` chatbot + existing routes.
