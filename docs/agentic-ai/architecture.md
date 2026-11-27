# Sanjeevani AI Care — Multimodal Command Center Architecture

**Route:** `/ai-care` (backward-compatible aliases `/care-agent`, `/mitra/care-agent`)  
**API Prefix:** `/ai-care/*` (legacy `/care-agent/*` preserved cleanly)  
**Dedicated LLM Provider:** OpenRouter (`https://openrouter.ai/api/v1`) — strictly independent from clinical chatbot APIs  
**Isolated Persistence:** `backend/care_agent.db` (WAL-mode SQLite, override via `CARE_AGENT_DB_PATH`)

---

## 1. End-to-End Orchestration Workflow

```
USER INPUT (Document PDF/Image | Voice Mic/Audio/Text | Coordinator Feedback)
   │
   ▼
[1. File / Audio / Input Handler & Local Pre-Processing]
   ├── Document: Magic-byte & 10MB validation -> pypdf text / pypdfium2 raster -> RapidOCR local lines
   ├── Voice: Web Speech API + Web Audio canvas + Audio file check -> Editable multilingual transcript
   └── Care Plan: Multi-goal request & session document context check
   │
   ▼
[2. Deterministic Clinical Safety Gate (safety.py)] ── Red-flag symptoms? ──YES──► HALT PLANNING + 108 Urgent Care
   │
  SAFE
   ▼
[3. OpenRouter Exclusive Reasoning Layer (openrouter_service.py)]
   ├── Checks encrypted API key & active model capabilities (vision, tools, structured_output, audio)
   ├── If missing key (non-demo): pauses honestly with openrouter_config_required (NEVER uses Groq/Gemini/Sarvam)
   └── Runs document extraction or multi-goal decomposition cleanly -> Source provenance cross-check
   │
   ▼
[4. Explicit User Review & Approval Gate (`waiting_for_approval`)]
   │  User verifies uncertainties, edits extracted fields/reminder times, approves selected steps
   ▼
[5. Controlled Tool Executor & Validator (tools.py)]
   ├── document_retrieval / document_summarization
   ├── checklist_generation / task_management / task_creation / task_update
   ├── health_knowledge_retrieval (curated WHO / NHS / MedlinePlus / MoHFW local JSON)
   ├── wellness_recommendation / wellness_activity_lookup (/mitra/wellness catalog)
   ├── reminder_preparation (strict YYYY-MM-DD HH:MM -> in_app_pending_reminder + .ics)
   └── summary_generation (.md export / structured brief)
   │
   ▼
[6. Autonomous Care Coordinator & Transparent Activity Log]
   Deterministic state evaluator (0 LLM calls) tracks pending/blocked/overdue tasks & next actions.
```

---

## 2. Isolated Storage Schema (`backend/care_agent.db`)

| Table | Purpose |
|---|---|
| `ai_care_openrouter_config` | Stores Fernet-encrypted OpenRouter API key, masked preview, selected model slug, model capability flags, and last connection test telemetry. |
| `ai_care_documents` | Stores validated document metadata, per-page rendered preview URLs & raw OCR/PDF extracts, real processing stage timestamps, classification, editable extracted fields, provenance verification, uncertainties, and summaries. |
| `agent_plans` | Multi-goal or document-derived workflow plans with safety metadata and stage progression. |
| `agent_tasks` | Persistent task records (`task_id`, `source`, `priority`, `due_at`, `dependencies_json`, `approval_status`, `tool_execution_status`, `status`, `result_json`, `error`, `completed_at`). |
| `agent_reminders` | Validated `in_app_pending_reminder` schedule rows (`remind_at_iso`, `delivery_mode`, `notes`). |
| `agent_activity_logs` | Observable chronological trace of agent decisions, tool executions, and errors (zero chain-of-thought). |

---

## 3. Isolated API Endpoints (`/ai-care/*`)

- **Overview & State:** `GET /ai-care/health`, `GET /ai-care/overview`, `DELETE /ai-care/state`
- **OpenRouter Config:** `GET /ai-care/openrouter/config`, `PUT /ai-care/openrouter/config`, `DELETE /ai-care/openrouter/config`, `POST /ai-care/openrouter/test`, `GET /ai-care/openrouter/models`
- **Medical Document Intelligence:** `POST /ai-care/documents/upload`, `POST /ai-care/documents/demo`, `GET /ai-care/documents`, `GET /ai-care/documents/{doc_id}`, `PATCH /ai-care/documents/{doc_id}`, `POST /ai-care/documents/{doc_id}/create-tasks`
- **Voice-to-Action:** `GET /ai-care/voice/demo`, `POST /ai-care/voice/transcribe`, `POST /ai-care/voice/plan`
- **Care Coordinator & Actions:** `POST /ai-care/plan`, `POST /ai-care/plans/{plan_id}/execute`, `POST /ai-care/tasks/{task_id}/action`, `PATCH /ai-care/tasks/{task_id}`, `POST /ai-care/reminders`, `GET /ai-care/coordinator/evaluate`, `POST /ai-care/coordinator/adapt`, `POST /ai-care/coordinator/demo`
