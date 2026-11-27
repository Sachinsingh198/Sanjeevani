# Sanjeevani AI Care Agent — Architecture Specification

## 1. Design Philosophy & Module Isolation
**Sanjeevani AI Care Agent** is an independent, bounded, goal-oriented health-organization workflow engine added alongside the existing Dr. Sanjeevani clinical triage chatbot.

- **Zero Chatbot Interference:** All agent logic lives in dedicated backend (`backend/app/care_agent/`) and frontend (`frontend/src/pages/AICareAgent.jsx`, `frontend/src/components/agent/`, `frontend/src/api/careAgentClient.js`) packages. None of `app/agents/graph.py`, `app/api/chat.py`, `frontend/src/pages/Chat.jsx`, or `frontend/src/api/client.js` are imported or altered.
- **Dedicated Persistent Store:** Persists workflows, task statuses, in-app pending reminders, and audit logs in isolated WAL-mode SQLite (`backend/care_agent.db`) rather than modifying `app/db/schema.py` or `sessions.db`.
- **Non-Diagnostic Scope:** Strictly focused on visit preparation, sleep hygiene planning, wellness activity matching, general public-health knowledge retrieval, and approved in-app task/reminder tracking.

---

## 2. Backend Workflow (`LangGraph StateGraph` + Controlled Execution)

```
POST /care-agent/plan
   │
   ▼
[understand_goal_node] ──► Classifies domain (appointment_prep, sleep, symptom_steps,
   │                       wellness_routine, task_organization) + optional LLM assist
   ▼
[safety_check_node] ─────► Deterministic red-flag & medical-boundary check
   │
   ├── emergency_halt=True ──► [emergency_halt_node] ──► Immediate 108 / 112 / 104 / 14416 alert
   │
   └── emergency_halt=False ─► [gather_context_node] ──► [generate_plan_node]
                                                                 │
                                                                 ▼
                                                  Persists plan in `waiting_for_approval`

POST /care-agent/plans/{plan_id}/execute  (Requires explicit user confirmation)
   │
   ▼
Iterates approved tasks sequentially:
   pending/approved ──► in_progress ──► execute_care_tool() ──► result integrity check
                                                                      │
                                                   ┌──────────────────┴──────────────────┐
                                                   ▼                                     ▼
                                              completed                               failed
                                      (all done -> completed)               (plan -> requires_attention)
```

---

## 3. Bounded Tool Catalog (`backend/app/care_agent/tools.py`)

| Tool | Purpose | Backing Source | Constraints & Validation |
|---|---|---|---|
| `health_knowledge_retrieval` | Retrieves educational public-health articles | Local `knowledge_corpus.json` (WHO, NHS, MedlinePlus, MoHFW) | Never fabricates URLs or diagnoses; returns explicit `ok: false` if unindexed. |
| `care_task_planner` | Breaks goal into ordered non-diagnostic tasks | `care_task_planner` generator | Produces structured JSON steps marked `requires_approval: true`. |
| `task_management` | Generates structured preparation checklists & tracks state | SQLite `care_agent.db` | Supports `pending`, `approved`, `in_progress`, `completed`, `failed`, `cancelled`. |
| `reminder_preparation` | Validates & creates pending schedule items | SQLite `agent_reminders` + browser `.ics` | Strict `YYYY-MM-DD HH:MM` validation; honestly states `in_app_pending_reminder` (no fake SMS/push). |
| `wellness_recommendation` | Surfaces curated Wellness Studio activities | Mirrors `WellnessStudio.jsx` & `poseDetection.js` | Excludes contraindicated exercises (e.g., severe asthma, dizziness, ear infection). |

---

## 4. Safety & Privacy Controls (`backend/app/care_agent/safety.py`)
1. **Urgent Triage Override:** Chest pain, severe shortness of breath, neurological deficits, heavy bleeding, and self-harm cues immediately bypass multi-step planning and display click-to-dial emergency helplines (`108`, `112`, `104`, `14416`).
2. **Medical Practice Boundaries:** Explicitly rejects autonomous disease diagnosis, prescription generation, dosage changes, or advising patients to ignore doctors.
3. **Human-in-the-Loop Gate:** No tool runs during planning. Users review steps, adjust dates/times, skip steps, or cancel tasks before clicking **Approve & Execute**.
4. **Transparent Audit Trail:** `agent_activity_logs` records concise explanations of stage transitions, selected tools, outcomes, and errors without exposing private chain-of-thought.

---

## 5. Offline & Presentation Demo Fallback
When the FastAPI `/care-agent/health` probe is unreachable (or when **Preview Offline Demo Mode** is toggled), `careAgentClient.js` activates a deterministic client-side simulation stored under `localStorage` keys prefixed `sanjeevani_care_agent_v1_*`. The UI visibly renders a `DEMO MODE • Deterministic Simulation` banner and badges simulated outputs so simulated behavior is never mistaken for backend execution.
