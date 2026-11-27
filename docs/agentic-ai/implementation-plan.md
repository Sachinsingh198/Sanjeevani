# Sanjeevani AI Care — Multimodal Agentic AI Command Center & OpenRouter Implementation Plan

**Updated:** 2026-11-27  
**Target Module:** Sanjeevani AI Care (`/ai-care`, backward-compatible alias `/care-agent`)  
**Primary Constraints:**
1. Zero disruption or modification to the existing Sanjeevani clinical chatbot, triage engine, screening pipeline, authentication flow, or relational DB schema (`sanjeevani.db` / PostgreSQL).
2. **Exclusive & Independent OpenRouter LLM Infrastructure**: Zero shared keys, clients, env variables, or fallbacks from Groq/Gemini/Sarvam used by existing Sanjeevani services.

---

## 1. Repository Inspection Summary

- **Frontend (`d:\Sanjeevani\frontend`)**: React `19.2.8` + Vite `8.3.0`, React Router `v7.18.3`, Tailwind CSS v4, Framer Motion `13.5.1`, Radix UI Dialog/Tabs/Select/Dropdown/Tooltip, Lucide React, Axios, `@axe-core/playwright` + Playwright. Existing protected chatbot (`pages/Chat.jsx`, `api/client.js`, `components/LiveVoiceRoom.jsx`, `VoiceProviderSwitcher.jsx`) and design tokens (`src/index.css`) live cleanly under `frontend/src/`.
- **Backend (`d:\Sanjeevani\backend`)**: FastAPI (`app/main.py`) with `langgraph==1.2.11`, `langchain-core==1.6.2`, `httpx==0.28.1`, `openai==3.3.0`, `cryptography==50.0.1`, `pillow==12.3.0`, `opencv-python-headless==5.0.0.93`, and local offline OCR **`rapidocr-onnxruntime==1.4.4`** already verified in `.venv`.
- **Gap Identified & Safe Addition**: `pypdf` and `pypdfium2` were absent from `.venv` and cannot parse or render multi-page PDF documents without installation. Adding `pypdf==7.2.0` + `pypdfium2==5.15.2` (zero conflict with `numpy==2.5.3`) enables full deterministic PDF text extraction, per-page rasterization for scanned-PDF OCR fallback via `RapidOCR`, and page thumbnail previews.
- **Earlier Prototype Gap Found**: Existing `app/care_agent/llm.py` previously imported `app.config.settings` (`GROQ_API_KEY`, `GEMINI_API_KEY`, `SARVAM_API_KEY`). That violation will be eliminated completely and replaced with a self-contained **OpenRouter-only** configuration, encryption layer, capability registry, and HTTP/SDK client inside `app/care_agent/`.

---

## 2. Strict Isolation & OpenRouter Independence Boundaries

### Protected Existing Files (Untouched)
- `backend/app/api/chat.py`, `voice.py`, `screen.py`, `auth_api.py`, `asha.py`, `admin_api.py`, `companion.py`, `reports.py`, `activity_api.py`
- `backend/app/agents/*`, `backend/app/core/triage_engine.py`, `backend/app/core/dialogue_manager.py`, `backend/app/core/tts_engine.py`, `backend/app/core/sarvam_*`, `backend/app/core/bhashini_*`
- `backend/app/config.py`, `backend/app/db/schema.py`, `backend/app/db/engine.py`
- `frontend/src/pages/Chat.jsx`, `Screening.jsx`, `WellnessStudio.jsx`, `Companion.jsx`, `Login.jsx`, `Register.jsx`, `api/client.js`, `components/LiveVoiceRoom.jsx`, `components/StructuredBotMessage.jsx`

### Isolated AI Care Infrastructure (`backend/app/care_agent/` & `backend/care_agent.db`)
- **Database**: Separate SQLite WAL database `backend/care_agent.db` (configurable via `CARE_AGENT_DB_PATH`). New tables added cleanly:
  - `ai_care_openrouter_config` — Fernet-encrypted user OpenRouter API key + selected model + capability cache.
  - `ai_care_documents` — Validated uploads, page-level OCR/text extracts, document classifications, extracted fields, uncertainty flags, provenance references, summaries, approval states.
  - `ai_care_tasks`, `ai_care_plans`, `ai_care_reminders`, `ai_care_activity_logs` — Upgraded/extended task dependencies (`depends_on`), priority, source, due timestamps, approval status, and execution results while retaining backward compatibility with existing `/care-agent/*` tests.
- **LLM Config Separation**: Zero references to `app.config.settings` or chatbot keys. Uses exclusively user-supplied (or `AI_CARE_OPENROUTER_API_KEY`) OpenRouter key via `https://openrouter.ai/api/v1`. When absent or invalid, live AI-dependent reasoning endpoints return clear `openrouter_config_required` status without falling back to Groq/Gemini/Sarvam.

---

## 3. Feature Modules & Backend Services

1. **`openrouter_service.py` (Independent OpenRouter Client & Key Store)**:
   - Fernet encryption (`cryptography.fernet.Fernet`) backed by `AI_CARE_ENCRYPTION_KEY` or an auto-generated isolated `.ai_care_master.key` alongside `care_agent.db`. Never logs raw keys or puts keys in responses/errors/URLs.
   - Endpoints: `GET /ai-care/openrouter/config`, `PUT /ai-care/openrouter/config`, `DELETE /ai-care/openrouter/config`, `POST /ai-care/openrouter/test`, `GET /ai-care/openrouter/models`.
   - Capability-aware model catalog & validation (`supports_vision`, `supports_tools`, `supports_structured_output`, `supports_audio`, `context_length`) with graceful fallback when a chosen model lacks vision or JSON-schema mode.
2. **`document_intelligence.py` (Feature 1 — Medical Document Intelligence)**:
   - Real multi-stage pipeline with accurate step timestamps:
     `uploaded` -> `validating_file` -> `processing_document` -> `extracting_text_ocr` -> `classifying_document` -> `extracting_structured_fields` -> `reviewing_uncertainties` -> `preparing_summary` -> `proposing_actions`.
   - File validation: PDF, JPG, JPEG, PNG; magic-header check + 10 MB/file limit; multi-file batch upload support.
   - Deterministic processing: `pypdf` native page text + `pypdfium2` page thumbnail/image rendering + `RapidOCR` local OCR (with per-line confidence thresholds flagging unreadable/low-confidence snippets).
   - OpenRouter interpretation: Category classification (`laboratory_report`, `prescription`, `discharge_summary`, `doctors_note`, `imaging_report`, `general_health_document`, `uncertain`), category-specific structured fields with strict **Source Page provenance**, cross-verification against extracted text to detect hallucination/uncertainty, clear distinction between **Extracted Facts** and **Simple-Language Explanation**, and non-medical follow-up task proposals gated behind user review & approval.
3. **`voice_to_action.py` (Feature 2 — Voice-to-Action Agent)**:
   - Accepts live browser speech transcripts + microphone audio capture (`MediaRecorder`) + optional audio upload (`POST /ai-care/voice/transcribe`, explicitly checking if selected OpenRouter model supports audio input and reporting cleanly without falling back to Sanjeevani Sarvam/Bhashini chatbot pipelines).
   - Always provides an editable Hindi / English / Hinglish transcript before planning.
   - Multi-goal extractor & dependency decomposer (Goal 1..N -> sequential dependent tasks -> clarification questions -> deterministic safety check -> explicit approval gate -> verified tool execution).
4. **`coordinator.py` (Feature 3 — Autonomous Care Coordinator)**:
   - Deterministic state evaluator (`POST /ai-care/coordinator/evaluate`): identifies pending/awaiting-approval/blocked-by-dependency/incomplete/overdue tasks (`due_at`), recommends prioritized next action, triggers optional OpenRouter plan adaptation ONLY when requested with user feedback, and manages validated `in_app_pending_reminder` schedules + `.ics` calendar exports without claiming external delivery.
5. **Isolated LangGraph Workflow (`workflow.py`) + Bounded Tools (`tools.py`)**:
   - Dedicated `StateGraph`: `input_handler` -> `goal_extractor` -> `context_retriever` -> `safety_validator` -> `[emergency_halt | plan_generator]` -> gated at `approval_gate` -> controlled tool executor -> result validator -> state persistence.
   - Bounded tools: `document_retrieval`, `document_summarization`, `checklist_generation`, `task_creation`, `task_update`, `reminder_preparation`, `wellness_activity_lookup`, `health_knowledge_retrieval`, `report_summary_export`. Strict schema & safety checks on every tool call.

---

## 4. Command Center Frontend (`/ai-care`)

- **Navigation & Routing**: Minimal additive update in `App.jsx` (`/ai-care` primary route + `/care-agent` & `/mitra/care-agent` preserved), `Navbar.jsx`, and `PatientDashboard.jsx` launch card.
- **Modular Frontend Pages/Components (`frontend/src/components/ai_care/` + `frontend/src/pages/AICareAgent.jsx`)**:
  - **OpenRouter Settings Modal / Bar**: Mask/save/update/remove API key, test live OpenRouter connection, pick model with live capability pills (`Vision`, `Tools`, `JSON`, `Audio`), and honest security notice.
  - **Command Center Home**: Overview cards for the 3 capabilities, active task progress, agent workflow timeline, pending approvals, recent processed documents, upcoming reminders (with explicit in-app disclosure), and explicit Presentation Demo Mode toggle.
  - **Document Intelligence Workspace**: Dual-panel layout — Left panel with interactive uploaded PDF/image viewer, page thumbnails, prev/next page navigation, zoom in/out; Right panel with truthful live pipeline stages, classification, confidence/uncertainty highlights, user field editor/confirmations, verified-vs-AI summary split, checklist generator, summary export, and one-click approved task creation (plus Demo A synthetic lab/prescription showcase).
  - **Voice-to-Action Workspace**: Live mic recorder with Web Audio canvas frequency visualizer, browser Web Speech STT (Hindi/English), editable multi-language transcript, structured multi-goal decomposition cards with dependencies, clarification prompts, approval gate, and execution results (plus Demo B).
  - **Care Coordinator Workspace**: Persistent tasks list, dependency indicators, overdue badges, completion metrics, deterministic next-action card, feedback adaptation input, reminder manager & `.ics` download (plus Demo C).
  - **Agent Activity Timeline**: Animated, accessible timeline of verifiable decisions, tool names, approval state, errors, and outputs (zero raw chain-of-thought).

---

## 5. Testing & Documentation Plan

- **Tests**:
  - `backend/tests/test_ai_care_openrouter.py`: OpenRouter key encryption/masking/removal, mocked valid/invalid(401)/revoked(403)/rate-limited(429) responses, model capability limitations, zero cross-use of chatbot keys, PDF & image document upload/validation/OCR/error/uncertainty/provenance/task creation, multi-goal voice-to-action decomposition/approval/tool execution/failure recovery, Care Coordinator deterministic evaluation & overdue detection, safety red-flag halts, and existing `/health` + chatbot isolation checks.
  - Retain & re-run `backend/tests/test_care_agent.py` cleanly.
  - Frontend: `npm run lint`, `npm run build`, Playwright Chrome E2E verification across `/ai-care` tabs (Home, OpenRouter config, Document upload/Demo A, Voice-to-Action/Demo B, Coordinator/Demo C, responsive mobile layout, zero console/page errors, plus live check that `/mitra/chat` continues functioning).
- **Documentation (`docs/agentic-ai/`)**:
  - `architecture.md`, `demo-guide.md`, `safety-design.md`, and `implementation-report.md`.
