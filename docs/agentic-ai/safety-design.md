# Sanjeevani AI Care — Healthcare AI Safety & Security Architecture

**Module Scope:** `/ai-care` (`backend/app/care_agent/*`, `frontend/src/components/ai_care/*`, `frontend/src/pages/AICareAgent.jsx`)

---

## 1. Clinical Safety Guardrails (`safety.py`)

Sanjeevani AI Care is strictly a **non-diagnostic, non-prescribing preparation and coordination assistant**.

| Risk Category | Deterministic Safeguard |
|---|---|
| **Urgent Red-Flag Symptoms** | `EMERGENCY_PATTERNS` checks English, Hindi, Devanagari, and Hinglish patterns for cardiac pain, breathing distress, stroke/unconsciousness, heavy bleeding, and self-harm crisis BEFORE any planning or OpenRouter reasoning runs. Routine planning halts (`emergency_halt=True`) and directs users immediately to **`108` / `112` / `104` / `14416`** plus Emergency SOS routing. |
| **Autonomous Diagnosis Blocked** | Diagnostic phrasing (`diagnose me`, `confirm if i have`, `बीमारी पक्की बता`) triggers `diagnosis_request` boundary notices clarifying educational/organizational scope only. |
| **Prescribing & Dosage Alterations Blocked** | Prescribing or dose-change requests (`change my dose`, `stop taking my prescription`, `दवा की मात्रा`) trigger `prescription_or_dosage` boundary notices AND tool-argument validation (`validate_tool_call_safety`) rejects any reminder or checklist instructing dose alteration. |
| **Medical Document Grounding** | AI Document Intelligence distinguishes verbatim **`Document-Grounded Facts (Source Page N)`** from **`Simple-Language Explanation`**, cross-matches extracted tokens against raw OCR/PDF page text (`verified_in_source_text`), highlights low-confidence OCR spans, and requires user confirmation of uncertain fields. |
| **Wellness Filtering** | `tool_wellness_recommendation` filters out Pranayama/Yoga suggestions conflicting with user-declared context (e.g., excluding `4-7-8` holds for `severe asthma`, `Bhramari` pressure for `ear infection`, standing poses for `dizziness`). |

---

## 2. Human-in-the-Loop Approval Gate

1. **Plan Creation Never Auto-Executes Tools**: LangGraph (`understand_goal` -> `safety_check` -> `gather_context` -> `generate_plan`) halts cleanly at `waiting_for_approval`.
2. **Selective Consent & Parameter Overrides**: Users review every proposed step, toggle tasks on/off, edit reminder schedules or extracted document values, and explicitly trigger execution.
3. **Cancel & Override Controls**: Users can cancel, manually complete, or flag any task as `needs_user_input` at any point.
4. **Honest Reminder & Output Disclosure**: Reminders never pretend to send SMS/WhatsApp/push messages; all scheduled reminders persist honestly as **`in_app_pending_reminder`** paired with downloadable `.ics` calendar export.

---

## 3. OpenRouter API Key Security & Chatbot Isolation

- **Independent Key Store**: API keys live encrypted inside isolated `backend/care_agent.db` (`ai_care_openrouter_config` table) encrypted via `cryptography.fernet.Fernet` (key via `AI_CARE_ENCRYPTION_KEY` or isolated `.ai_care_secret.key` gitignored from source control).
- **Zero Exposure**: Keys are masked (`sk-or-••••1234`) in every API response, scrubbed from exceptions (`_safe_error_text`), never logged, and never transmitted to unrelated endpoints.
- **No Fallback to Existing Sanjeevani LLMs**: `app/care_agent/*` contains zero imports from `app.config.settings` or chatbot LLM clients (`GROQ_API_KEY`, `GEMINI_API_KEY`, `SARVAM_API_KEY`). When the OpenRouter key is absent, AI-dependent operations prompt OpenRouter configuration rather than silently falling back to chatbot providers.
