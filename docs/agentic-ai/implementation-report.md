# Sanjeevani AI Care — Implementation & Validation Report

**Date:** 2026-11-27  
**Module:** **Sanjeevani AI Care** — Multimodal Agentic AI Command Center (`/ai-care`, aliases `/care-agent`, `/mitra/care-agent`)  
**LLM Isolation Architecture:** Exclusively powered by **OpenRouter** (`https://openrouter.ai/api/v1`) with Fernet server-side API key encryption and zero fallback or coupling to existing clinical chatbot LLM keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `SARVAM_API_KEY`).

---

## 1. Complete Inventory of Created & Modified Files

### New Files Created
| File | Role |
|---|---|
| `backend/app/care_agent/openrouter_service.py` | Isolated OpenRouter configuration manager, Fernet API key encryption/masking, connection test (`/auth/key` + `/models`), model capability registry (`vision`, `tools`, `structured_output`, `audio`), and capability-aware completion calls with HTTP 401/403/429 error handling. |
| `backend/app/care_agent/document_intelligence.py` | Real Medical Document Intelligence pipeline: PDF/JPG/JPEG/PNG validation (extension, magic bytes, 10 MB limit), `pypdf` native text extraction, `pypdfium2` page rendering & thumbnails, `rapidocr_onnxruntime` local OCR with low-confidence line flagging, OpenRouter structured extraction + source provenance verification, uncertainty detection, and Demo A generator. |
| `backend/tests/test_ai_care_openrouter.py` | Automated suite verifying OpenRouter AST/token isolation, encrypted key lifecycle & 200/401/403/429 handling, capability fallbacks, PDF/PNG OCR extraction & provenance flagging, Voice-to-Action gating, Care Coordinator deterministic evaluation, and core `/health` integrity. |
| `frontend/src/api/aiCareClient.js` | Isolated `/ai-care/*` HTTP client with Bearer JWT attachment, OpenRouter config APIs, Document upload/review/task-creation APIs, Voice audio/planning APIs, Care Coordinator APIs, and `.md` summary / `.ics` calendar export utilities. |
| `frontend/src/components/ai_care/OpenRouterConfigPanel.jsx` | Interactive OpenRouter key setup, masked key update/removal, connection tester, curated + custom model selector, live capability badges (`Vision`, `Tools`, `Structured JSON`, `Audio`), and encryption disclosure. |
| `frontend/src/components/ai_care/DocumentIntelligenceWorkspace.jsx` | Dual-panel Document Intelligence workspace: Left page viewer/thumbnails/prev-next/zoom/raw OCR inspector; Right animated pipeline trace, document category, editable fields, provenance page links, uncertainty confirmations, Facts vs. Simple Explanation split, checklist & `.md` export, and Demo A controls. |
| `frontend/src/components/ai_care/VoiceToActionWorkspace.jsx` | Multimodal Voice-to-Action workspace: Web Audio `<canvas>` frequency visualizer, browser SpeechRecognition (`hi-IN`/`en-IN`), audio file upload with model audio capability checks, editable Hindi/English/Hinglish transcript, multi-goal decomposition cards, clarifications, human approval gate, and Demo B scenarios. |
| `frontend/src/components/ai_care/CareCoordinatorWorkspace.jsx` | Persistent Care Coordinator board: deterministic evaluation metrics (`0 LLM calls`), overdue badges, dependency lock checks, next-action recommendation card, task controls (approve/execute/retry/complete/cancel), validated in-app pending reminders + `.ics` export, feedback-based adaptation, and Demo C loader. |
| `docs/agentic-ai/safety-design.md` | Clinical non-diagnostic/non-prescribing safety specification, red-flag emergency override rules, approval gates, and OpenRouter key security controls. |

### Upgraded AI Care Module & Documentation Files
- `backend/app/care_agent/llm.py` — Removed all imports of `app.config.settings` / Groq / Gemini / Sarvam; rewired exclusively to `OpenRouterService`.
- `backend/app/care_agent/storage.py` — Extended isolated `care_agent.db` with `ai_care_openrouter_config` and `ai_care_documents` tables plus additive columns on `agent_tasks` (`source`, `priority`, `due_at`, `dependencies_json`, `approval_status`, `tool_execution_status`, `completed_at`).
- `backend/app/care_agent/schemas.py` — Added OpenRouter, Document Intelligence, Voice-to-Action, and Care Coordinator Pydantic contracts while keeping legacy schemas compatible.
- `backend/app/care_agent/safety.py` — Expanded `ALLOWED_CARE_TOOLS` validation and medical safety boundary rules across document/voice/coordinator tools.
- `backend/app/care_agent/tools.py` — Added `document_retrieval`, `document_summarization`, `checklist_generation`, `task_creation`, `task_update`, `wellness_activity_lookup`, and `summary_generation` with unique `step_key` / `depends_on_keys` resolution.
- `backend/app/care_agent/workflow.py` — Upgraded isolated LangGraph `StateGraph` with multi-goal decomposition, document-context checks, clarification questions, and OpenRouter-only goal assistance.
- `backend/app/care_agent/service.py` — Added OpenRouter config/test orchestration, Document Intelligence pipeline, Voice-to-Action audio/planning gating, deterministic Care Coordinator evaluation, Demo A/B/C scenarios, and unified Command Center overview snapshot.
- `backend/app/care_agent/routes.py` — Mounted `/ai-care/*` Command Center FastAPI router alongside backward-compatible `/care-agent/*` router.
- `frontend/src/pages/AICareAgent.jsx` — Transformed into the 4-tab **Sanjeevani AI Care Command Center** (`AI Care Home`, `Document Intelligence`, `Voice-to-Action`, `Care Coordinator`).
- `docs/agentic-ai/implementation-plan.md`, `architecture.md`, `demo-guide.md`, `implementation-report.md` — Updated for the full multimodal architecture and OpenRouter separation.

### Existing Application Files Modified (Minimal Additive Changes Only)
| Existing File | Additive Modification | Reason |
|---|---|---|
| `backend/app/main.py` | Added 1 line: `app.include_router(care_agent_routes.ai_care_router)` | Expose `/ai-care/*` Command Center API endpoints without altering any existing router or lifespan logic. |
| `backend/.gitignore` | Added `care_agent.db*` and `.ai_care_secret.key` | Ensure isolated SQLite database and Fernet key file can never be accidentally committed to Git. |
| `frontend/src/App.jsx` | Added 1 route `<Route path="/ai-care" element={<AICareAgent />} />` while retaining `/care-agent` & `/mitra/care-agent` | Serve Command Center on canonical `/ai-care` URL cleanly. |
| `frontend/src/components/Navbar.jsx` | Updated citizen/guest Care link path to `/ai-care` (`AI Care`) | Link directly to the new AI Care Command Center without redesigning navbar layout. |
| `frontend/src/pages/PatientDashboard.jsx` | Updated Care Agent card link `to="/ai-care"` | Point dashboard entry to `/ai-care`. |

**Protected Existing Chatbot & Core Clinical Files (Untouched):**
`frontend/src/pages/Chat.jsx`, `frontend/src/api/client.js`, `frontend/src/components/LiveVoiceRoom.jsx`, `frontend/src/pages/Screening.jsx`, `frontend/src/pages/WellnessStudio.jsx`, `backend/app/api/chat.py`, `backend/app/api/voice.py`, `backend/app/agents/*`, `backend/app/core/triage_engine.py`, `backend/app/config.py`, `backend/app/db/schema.py`.

---

## 2. Dependencies Added
- Installed `pypdf==7.2.0` and `pypdfium2==5.15.2` inside `backend/.venv` (with zero conflict against `numpy==2.5.3` or existing packages) to support PDF text extraction, per-page raster thumbnails, and OCR fallback on scanned PDFs via already-installed `rapidocr_onnxruntime==1.4.4`.

---

## 3. Build, Lint & Automated Verification Results

- **Frontend ESLint (`npm run lint`)**: **Passed (`exit 0`)** — `0` errors (`7` pre-existing warnings in `LiveVoiceRoom.jsx:364`, `components/ui/*`, `WellnessStudio.jsx:1070`; zero warnings in any AI Care file).
- **Frontend Production Build (`vite build`)**: **Passed (`exit 0`)** — `2871 modules transformed`, built in `5.99s` (`AICareAgent-BotZXazo.js` generated cleanly alongside existing chunks).
- **Backend Automated Pytest (`43 passed, 4 warnings in 65.93s`)** across:
  - `tests/test_ai_care_openrouter.py` (AST/token isolation proof, Fernet encryption/masking, 200/401/403/429 connection tests, model capability fallbacks & audio capability checks, PDF & PNG validation/OCR/provenance/tasks, Voice-to-Action OpenRouter gating, Care Coordinator deterministic evaluation & Demo A/C)
  - `tests/test_care_agent.py` (8 existing Care Agent compatibility tests)
  - `tests/test_clinical_triage.py` (11 tests)
  - `tests/test_safety_graph.py` (11 tests)
  - `tests/test_captcha_and_emergency.py` (3 tests)
  - `tests/test_google_auth_and_auto_emergency.py` (5 tests)
  *(Note: External OpenRouter HTTP API calls were mocked via `unittest.mock.patch` inside `test_ai_care_openrouter.py` for offline deterministic verification.)*
- **Live Chrome Playwright E2E Verification (`6/6 checks passed`, `exit 0`)** against `http://localhost:5173` and `http://127.0.0.1:8000`:
  1. `/ai-care` Command Center Home & Independent OpenRouter panel rendered cleanly.
  2. Document Intelligence Demo A dual-panel preview, uncertainty flags, confirmation & task creation worked end-to-end.
  3. Care Coordinator Demo C backlog, `OVERDUE` & `Blocked by dependency` detection, and deterministic `Evaluate Task States` (`0 LLM calls`) verified.
  4. Voice-to-Action Demo B multi-goal decomposition, approval panel & verified workflow completion passed.
  5. Responsive mobile layout (`375x812`) rendered with zero horizontal overflow (`scrollWidth <= clientWidth + 4`).
  6. Existing clinical chatbot route (`/mitra/chat`) remained fully operational with zero uncaught page errors.

---

## 4. Real vs. Simulated Capabilities & Honest Limitations

- **Real Implemented Functionality**: PDF/JPG/JPEG/PNG validation, local offline OCR (`RapidOCR`), native PDF text & page image rasterization (`pypdf` + `pypdfium2`), Fernet-encrypted OpenRouter API key storage, OpenRouter model selection & capability degradation, deterministic healthcare red-flag interruption, persistent LangGraph planning + task dependency/overdue state evaluator in WAL SQLite (`care_agent.db`), `.md` document summary export, `.ics` calendar download, and live Web Audio waveform capture + browser SpeechRecognition.
- **Honestly Scoped / Simulated Parts**:
  - **OpenRouter Network Dependency**: Live AI classification, structured extraction, voice audio file transcription (on audio-capable models like `google/gemini-2.0-flash-001`), and Voice-to-Action / Feedback adaptation require the user's own valid OpenRouter key. When absent, non-demo AI actions pause cleanly with configuration prompts rather than silently using Groq/Gemini/Sarvam.
  - **Reminders**: Stored strictly as **`in_app_pending_reminder`** with downloadable `.ics` calendar events; zero outbound SMS, WhatsApp, email, or OS notifications are fabricated.
  - **Demo A / B / C Scenarios**: Explicitly badged `DEMO MODE` / `Synthetic Sample` synthetic workflows for reliable live presentations.
