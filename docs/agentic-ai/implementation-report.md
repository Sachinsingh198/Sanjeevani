# Sanjeevani AI Care Agent — Implementation & Validation Report

**Date:** 2026-11-26  
**Scope:** Independent Agentic AI Module (**Sanjeevani AI Care Agent**) added alongside the existing Sanjeevani 2.0 application.

---

## 1. Files Created

### Backend (`d:\Sanjeevani\backend\app\care_agent\`)
| File | Purpose |
|---|---|
| `backend/app/care_agent/__init__.py` | Isolated module namespace marker |
| `backend/app/care_agent/schemas.py` | Pydantic models for goal requests, plan stages, task statuses (`pending`, `approved`, `in_progress`, `completed`, `failed`, `cancelled`), action confirmation, and reminders |
| `backend/app/care_agent/knowledge_corpus.json` | Curated public-health educational entries citing WHO, NHS, MedlinePlus, and MoHFW India resources |
| `backend/app/care_agent/safety.py` | Deterministic red-flag emergency override (`108` / `112` / `104` / `14416`), non-diagnostic/non-prescribing checks, and tool call safety validation |
| `backend/app/care_agent/llm.py` | Read-only adapter reading `app.config.settings` for optional goal classification with deterministic offline fallback |
| `backend/app/care_agent/storage.py` | Isolated SQLite WAL-mode persistence (`backend/care_agent.db`) storing plans, tasks, reminders, and activity audit logs |
| `backend/app/care_agent/tools.py` | 5 bounded verified tools (`health_knowledge_retrieval`, `care_task_planner`, `task_management`, `reminder_preparation`, `wellness_recommendation`) |
| `backend/app/care_agent/workflow.py` | Independent LangGraph `StateGraph` (`understand_goal` -> `safety_check` -> `emergency_halt` \| `gather_context` -> `generate_plan`) |
| `backend/app/care_agent/service.py` | Lifecycle service orchestrating plan generation, explicit human approval, sequential tool execution, failure handling, and audit logging |
| `backend/app/care_agent/routes.py` | FastAPI endpoints mounted at `/care-agent/*` (`health`, `demo-scenarios`, `plan`, `plans/{id}/execute`, `tasks/{id}/action`, `tasks/{id}`, `reminders`, `state`) |
| `backend/tests/test_care_agent.py` | 8 automated pytest unit and API integration tests for Care Agent |

### Frontend (`d:\Sanjeevani\frontend\src\`)
| File | Purpose |
|---|---|
| `frontend/src/api/careAgentClient.js` | Isolated HTTP client (`/care-agent/*`), session helper, `.ics` calendar export, and clearly labeled local Demo Simulation fallback |
| `frontend/src/components/agent/AgentStatus.jsx` | 6-stage agent workflow stepper + live status & Demo Mode / LangGraph badge |
| `frontend/src/components/agent/AgentPlan.jsx` | Structured plan panel displaying goal category, context privacy scope, safety notices, matched tools, and step overview |
| `frontend/src/components/agent/AgentApprovalPanel.jsx` | Human-in-the-loop review & confirmation panel (select/skip tasks, edit reminder date/time, optional failure-demo checkbox) |
| `frontend/src/components/agent/AgentTaskList.jsx` | Task progress bar, live status pills, retry/cancel/complete controls, expandable tool outputs (articles, checklists, Wellness links, `.ics` download) |
| `frontend/src/components/agent/AgentActivityLog.jsx` | Transparent chronological audit log (concise stage decisions & tool results; zero raw chain-of-thought) |
| `frontend/src/pages/AICareAgent.jsx` | Dedicated Sanjeevani AI Care Agent workspace with optional browser speech dictation, 5 presentation scenarios, and urgent 108 alert banner |

### Documentation (`d:\Sanjeevani\docs\agentic-ai\`)
- `docs/agentic-ai/implementation-plan.md`
- `docs/agentic-ai/architecture.md`
- `docs/agentic-ai/demo-guide.md`
- `docs/agentic-ai/implementation-report.md`

---

## 2. Existing Files Modified (Strictly Minimal & Additive)

| Existing File | Modification Made | Reason for Modification |
|---|---|---|
| `backend/app/main.py` | Added import `from app.care_agent import routes as care_agent_routes` and `app.include_router(care_agent_routes.router)` | Expose `/care-agent/*` API endpoints without altering existing routers, lifespan, rate limiter, or DB startup |
| `frontend/src/App.jsx` | Added `React.lazy(() => import('./pages/AICareAgent'))` and `<Route path="/care-agent" ...>` + `<Route path="/mitra/care-agent" ...>` | Register the dedicated AI Care Agent UI routes while leaving every existing route untouched |
| `frontend/src/components/Navbar.jsx` | Added 1 link (`Care Agent` -> `/care-agent`) in citizen/guest links and adjusted desktop nav padding (`px-2.5`) / `2xl:inline` Display label | Provide a clear entry point to the new feature without redesigning navigation or clipping `1280px` desktop header width |
| `frontend/src/pages/PatientDashboard.jsx` | Added 1 launch card linking to `/care-agent` inside the Citizen Health Workspace launchpad | Make Care Agent easily discoverable from the patient portal alongside existing care cards |

**Existing Chatbot & Clinical Core Status:**  
`Chat.jsx`, `api/client.js`, `LiveVoiceRoom.jsx`, `VoiceProviderSwitcher.jsx`, `Screening.jsx`, `WellnessStudio.jsx`, `backend/app/api/chat.py`, `backend/app/agents/graph.py`, `backend/app/agents/nodes/*`, `backend/app/core/triage_engine.py`, `backend/app/db/schema.py`, and `backend/app/core/auth.py` were **not modified**.

---

## 3. Build, Lint & Automated Verification Results

### Frontend Build & Lint (Post Final Edit)
- **`npm run build` (`vite build`)**: **Passed (`exit 0`)** — `2861 modules transformed`, generated `dist/assets/AICareAgent-CeFJLCYy.js` (`75.70 kB`, gzip `21.48 kB`).
- **`npm run lint` (`eslint .`)**: **Passed (`exit 0`, `0 errors`)** — `6` pre-existing warnings (`react-refresh/only-export-components` in `components/ui/*` and `WellnessStudio.jsx:1070`).

### Backend Tests (`pytest` via `backend\.venv\Scripts\python.exe`)
- **`tests/test_care_agent.py`**: **8 passed / 8 total**
  - Goal planning pauses at `waiting_for_approval` with zero premature tool calls.
  - Explicit approval executes all 5 steps and creates validated `in_app_pending_reminder`.
  - Tool failure simulation sets `failed` + `requires_attention`, followed by clean recovery via `retry`.
  - Task cancellation & manual completion update plan completion cleanly.
  - Emergency safety gate halts routine planning (`emergency_alert`) and surfaces `108` helplines.
  - Invalid calendar reminder dates (`2026-02-30`) fail validation honestly; unsafe medication-dose reminder titles are blocked by safety validator.
  - Unindexed knowledge queries refuse to fabricate sources; Wellness recommendations exclude condition conflicts (`severe asthma`, `ear infection`).
  - FastAPI `/care-agent/*` endpoints and existing `/health` return `200 OK` (`400` on invalid reminder date).
- **Existing Triage & Safety Suites Run:**
  - `tests/test_clinical_triage.py`: **11 passed / 11 total**.
  - `tests/test_safety_graph.py`: **10 passed / 10 total**.
  - `tests/test_agent_workflow.py`: **3 passed, 1 failed (`test_workflow_green_tier_routine`)**. Verification showed `test_workflow_green_tier_routine` invokes live Groq (`Active LLM: groq`) for the untouched existing chatbot and asserts ASCII substrings (`["tulsi", "vasa", ...]`) against live model response formatting (unrelated to Care Agent, left untouched per strict chatbot preservation policy).

### Browser E2E, Accessibility (`@axe-core/playwright`) & Regression Suites
1. **Care Agent + Chatbot Isolation Script (`verify-care-agent.mjs`)** — **Passed (`exit 0`)**:
   - Verified `/mitra` -> Navbar link -> `/care-agent` workflow: Goal input -> `Plan Health Goal` -> Approval Panel -> Tool Failure Test (`Requires attention`) -> `Retry Task` -> `Workflow completed`.
   - Verified Safety Guardrail Test (`chest pain`) triggers `108` urgent guidance alert (`hasEmergency108: true`).
   - Verified existing chatbot (`/mitra/chat`) sends messages cleanly (`chatIntact: true`, mocked `/chat/message/stream`).
   - Verified responsive mobile `360x740` (`mobOverflow: false`, `pageErrors: []`).
   - `@axe-core/playwright`: `0` critical/serious violations across Plan/Approval (`planAxeCount: 0`), Completed (`completedAxeCount: 0`), Emergency Gate (`emergencyAxeCount: 0`), and `360x740` Mobile (`mobAxeCount: 0`).
2. **Full Platform Regression (`verify-redesign.mjs`, post final edit)** — **Passed (`exit 0`)**:
   - `SUMMARY: {"totalChecks":104,"pageErrors":0,"overflowIssues":0,"brokenImages":0,"criticalAxe":0,"seriousAxe":0}`
   - `INTERACTIVE: {"hinglishValueStored":"hinglish","englishValueStored":"en","loginQuickFillValue":"patient"}`
3. **Phase 5 Clinical & Performance Audit (`run-phase5-verification.mjs`, post final edit)** — **Passed (`exit 0`)**:
   - Login attributes & Axe (`0` critical/serious across light/dark/high-contrast), Clinical Chat `aria-live="polite"`, Eye Biomarker Screening reticle, SOS `108` link, Offline/Online events, `hi`/`en`/`hinglish` rendering, `61 fps` measured under simulated 4x CPU slowdown + Slow 3G (`Initial DOM load: 15525ms`).

---

## 4. Known Limitations & Honest Disclosure of Simulated Capabilities

1. **Reminders Delivery Scope:** The current Sanjeevani platform has no outbound patient SMS/push scheduler service. Therefore, `reminder_preparation` validates date/time strictly (`YYYY-MM-DD HH:MM`), stores records in SQLite (`care_agent.db`), labels every reminder as **`in_app_pending_reminder`**, clearly states no SMS/WhatsApp/push notification was sent, and offers real client-side `.ics` calendar file download.
2. **Health Knowledge Corpus Scope:** Tool 1 (`health_knowledge_retrieval`) queries a curated local `knowledge_corpus.json` (WHO, NHS, MedlinePlus, MoHFW entries) rather than performing live web scraping; unindexed queries report honestly that no verified local source matched.
3. **Offline / Presentation Demo Mode:** When FastAPI (`/care-agent/health`) is unreachable (or toggled on explicitly via **Preview Offline Demo Mode**), `careAgentClient.js` executes deterministic local simulation in browser storage (`sanjeevani_care_agent_v1_*`), displaying a prominent `DEMO MODE • Deterministic Simulation` banner and `Simulated Demo` badges so simulated runs are clearly distinguished from live backend execution.
4. **Test Environment Note:** Playwright E2E tests (`verify-care-agent.mjs`, `verify-redesign.mjs`, `run-phase5-verification.mjs`) ran against the Vite production bundle (`dist/`) with mocked `/auth/me`, `/chat/message/stream`, and offline-simulated Care Agent state, while backend unit + FastAPI HTTP integration tests (`test_care_agent.py`) exercised the real Python LangGraph graph, SQLite store, and FastAPI endpoints directly.
5. **Pre-existing Test Note:** `tests/test_agent_workflow.py::test_workflow_green_tier_routine` fails intermittently depending on live Groq formatting vs its hardcoded ASCII term list in the untouched clinical chatbot test suite and was left untouched so no existing chatbot behavior or test assertions were modified.
