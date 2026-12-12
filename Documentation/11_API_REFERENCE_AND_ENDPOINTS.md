# 11. API Reference & Endpoints

Base URL: `http://localhost:8000`  
Documentation UI: `http://localhost:8000/docs` (Swagger) and `http://localhost:8000/redoc` (ReDoc)

---

## 1. System Health

### `GET /health`
Returns application status, active LLM provider, and vector storage configuration.
- **Response `200 OK`**:
  ```json
  {
    "status": "healthy",
    "app_env": "development",
    "default_language": "hi",
    "primary_llm_provider": "groq",
    "collection_name": "sanjeevani_remedies"
  }
  ```

---

## 2. Authentication & OTP Routes (`/auth`)

### `POST /auth/register`
Creates a new citizen, ASHA worker, or administrator account.
- **Request Body**:
  ```json
  {
    "name": "Kamla Devi",
    "phone": "9876543210",
    "password": "strongpassword123",
    "role": "patient",
    "village": "Gopeshwar Ward 4",
    "username": "kamla_gopeshwar",
    "email": "kamla@example.com"
  }
  ```
- **Response `201 Created`**:
  ```json
  {
    "message": "User registered successfully",
    "user_id": 4,
    "role": "patient"
  }
  ```

### `POST /auth/login`
Authenticates via phone, username, or email.
- **Request Body**:
  ```json
  {
    "identifier": "kamla_gopeshwar",
    "password": "strongpassword123"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "access_token": "eyJhbGciOiJIUzI1NiIsIn...",
    "token_type": "bearer",
    "role": "patient",
    "name": "Kamla Devi",
    "village": "Gopeshwar Ward 4"
  }
  ```

### `POST /auth/otp/send`
Dispatches an OTP to email or mobile phone.
- **Request Body**:
  ```json
  {
    "target": "user@example.com",
    "target_type": "email",
    "purpose": "login"
  }
  ```

### `POST /auth/otp/verify`
Validates the OTP and returns verification status.

### `GET /auth/otp/capabilities`, `POST /auth/login-with-otp` & `POST /auth/reset-password-with-otp`
Inspects active zero-cost OTP channels (`email_smtp`, `resend_http`, `brevo_http`, `ntfy_push`, `telegram`, `fast2sms`, `dev_sandbox`), performs passwordless OTP sign-in, and resets passwords via verified OTP.

### `GET /auth/google/config` & `POST /auth/google`
Returns Google OAuth client availability (`GOOGLE_CLIENT_ID`) and signs in/registers users via verified Google ID tokens.

### `GET /auth/me`, `PUT /auth/profile`, `POST /auth/change-password` & `GET /auth/captcha`
Reads or updates the signed-in user's profile (`comorbidities`, `allergies`, `settings_json`, `language_preference`), rotates passwords (`token_version` bump), and issues login/registration CAPTCHA challenges.

---

### `POST /auth/refresh`
Rotates an existing refresh token and issues a new access token + refresh token.
- **Security Features**:
  - Implements RFC 7519 unique `jti` (UUID hex) and `iat` claims, guaranteeing cryptographic uniqueness.
  - Enforces session revocation check against `users_table.token_version` (tokens invalidated on password change or explicit logout).
- **Request Body**:
  ```json
  {
    "refresh_token": "eyJhbGciOiJIUzI1NiIsIn..."
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "access_token": "eyJhbGciOiJIUzI1NiIsIn...",
    "refresh_token": "eyJhbGciOiJIUzI1NiIsIn...",
    "token_type": "bearer"
  }
  ```

---

## 3. Clinical Consultation & Chat Routes (`/chat`)

### `POST /chat/message`
Submits a user message to the LangGraph clinical triage engine. Supports HTTP `AbortSignal` for instantaneous client-side cancellation during voice barge-in.
- **Request Body**:
  ```json
  {
    "conversation_id": "8fa19bc2-3c48-4091-8178-5776d63bb1c3",
    "message": "Doctor saab, 2 din se sar me dard hai aur gala kharab hai",
    "language_hint": "hi",
    "include_audio": true,
    "voice_gender": "female",
    "patient_context": {
      "known_conditions": ["hypertension"]
    }
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "conversation_id": "8fa19bc2-3c48-4091-8178-5776d63bb1c3",
    "reply_text": "नमस्ते! आपके गले में दर्द और सिरदर्द कब से बढ़ रहा है? क्या आपको बुखार या खांसी भी महसूस हो रही है?",
    "spoken_reply_text": "नमस्ते! आपके गले में दर्द और सिरदर्द कब से बढ़ रहा है? क्या आपको बुखार या खांसी भी महसूस हो रही है?",
    "tier": "Green",
    "clinical_flags": ["GREEN_FLAG: Routine/Community level symptoms"],
    "remedies": [],
    "escalation_triggered": false,
    "audio_base64": "//uQxAAAAAAAAAAA...",
    "audio_format": "wav"
  }
  ```

### `GET /chat/history/{conversation_id}`
Returns all stored conversational turns for a specific session.

### `POST /chat/message/stream`, `POST /chat/feedback`, `POST /chat/sync-offline` & `POST /chat/scan-medical-image`
Streams consultation tokens via SSE, logs user feedback, drains offline consultation queues, and performs multimodal medical vision scanning grounded by Medical Vision MCP.

### `GET /chat/history`, `DELETE /chat/history/{conversation_id}` & `DELETE /chat/history`
Lists or deletes consultation sessions for the signed-in user.

---

## 4. Voice & Speech Routes (`/voice`)

### `GET /voice/provider`
Retrieves the active Primary Voice Provider, automatic first fallback, available models, speaker personas, and backend credentials readiness.
- **Response `200 OK`**:
  ```json
  {
    "provider": "sarvam",
    "primary": "sarvam",
    "fallback": "bhashini",
    "offline_fallback": "neural_indic",
    "sarvam_configured": true,
    "bhashini_configured": true,
    "sarvam_model": "bulbul:v3",
    "sarvam_speaker": "meera",
    "bhashini_model": "ai4bharat/indic-tts-coqui-indo_aryan-gpu--t4",
    "bhashini_gender": "female",
    "status": "ready"
  }
  ```

### `POST /voice/provider`
Switches the active primary voice provider between `sarvam` and `bhashini`, sets active model/speaker selections, and purges stale audio cache.
- **Request Body**:
  ```json
  {
    "provider": "bhashini",
    "bhashini_gender": "female",
    "clear_cache": true
  }
  ```

### `POST /voice/stt`
Transcribes spoken audio into text using the active primary provider (**Sarvam Saaras:v3** or **Bhashini ASR**) with mutual automatic failover.
- **Request**: `multipart/form-data` with `file: UploadFile` (`audio/webm`, `audio/wav`, `audio/mp3`, `audio/ogg`).
  - Automatically sanitizes browser container parameter tags (e.g. `audio/webm;codecs=opus` is sanitized to `audio/webm`).
- **Response `200 OK`**:
  ```json
  {
    "transcript": "नमस्ते डॉक्टर साहब, मुझे दो दिन से खांसी है",
    "language_code": "hi-IN",
    "confidence": 0.94,
    "provider": "sarvam"
  }
  ```

### `POST /voice/tts`
Synthesizes speech from text and returns a base64 audio payload using active provider with offline Edge-TTS backup.
- **Request Body**:
  ```json
  {
    "text": "नमस्ते! कृपया आराम करें और पर्याप्त पानी पिएं।",
    "language": "hi",
    "gender": "female"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "audio_base64": "//uQxAAAAAAAAAAA...",
    "format": "mp3",
    "language": "hi",
    "provider": "sarvam"
  }
  ```

### `GET /voice/tts/stream` & `POST /voice/tts/stream`
Progressively streams audio chunks with `Content-Type: audio/mpeg` and `Transfer-Encoding: chunked` for sub-500ms initial playback.

### `GET /voice/tts/health`
Returns provider readiness and current speaker diagnostics for health check probes and monitoring.

---

## 5. Edge Vision Screening Routes (`/screen`)

All vision endpoints accept `multipart/form-data` with `file: UploadFile` (JPG, PNG, WEBP).

| Endpoint | Target Condition | Key Output Metrics |
|---|---|---|
| `POST /screen/anemia` | Conjunctival Pallor | Estimated Hemoglobin ($Hb\text{ g/dL}$), Status (*Normal, Mild, Moderate, Severe*) |
| `POST /screen/jaundice` | Scleral Icterus | Estimated Bilirubin ($\text{mg/dL}$), Icterus Level |
| `POST /screen/oral` | Oral Mucosa | Leukoplakia/Erythroplakia pre-cancerous risk overlay |
| `POST /screen/skin` | Cutaneous Lesions | Tinea (ringworm) margin & Eczema erythema index |

- **Sample Response `200 OK`**:
  ```json
  {
    "condition": "anemia",
    "metric_name": "Hemoglobin (Hb)",
    "estimated_value": 9.4,
    "unit": "g/dL",
    "status": "Moderate Pallor",
    "confidence": 0.88,
    "clinical_insight": "Conjunctival pallor suggests moderate microcytic anemia.",
    "overlay_base64": "data:image/jpeg;base64,...",
    "requires_doctor_visit": true
  }
  ```

---

## 6. Village Companion Routes (`/companion`)

### `POST /companion/chat`
Converses with Sanjeevani Saathi, providing emotional validation for rural elders.
- **Request Body**:
  ```json
  {
    "message": "Ghar par sab shaant hai, akelepan lagta hai",
    "user_name": "Shivram Dada",
    "language": "hindi",
    "mood": "lonely"
  }
  ```

### `GET /companion/stories`
Returns curated comforting Himalayan folk tales (*Pahadi Kisse*).

### `GET /companion/daily-thought`
Returns an uplifting daily blessing and wellness affirmation.

---

## 7. Administrative Routes (`/admin`)

### `GET /admin/metrics` / `GET /admin/stats` & `GET /admin/analytics/summary`
Returns system performance diagnostics, triage breakdown, active sessions, and hardware metrics.
- **Requires Header**: `Authorization: Bearer <admin_jwt>`

### `GET/POST /admin/config`, `POST /admin/config/reset`, `GET/POST/DELETE /admin/broadcast` & `GET/POST /admin/surveillance/*`
Manages runtime AI/voice configuration, publishes persistent CMO district health advisories, and serves Chamoli district surveillance heatmaps, outbreak alerts, and field dispatch actions.

---

## 8. Live Notification & Reminder Routes (`/notifications`)

Implemented in [`backend/app/api/notifications.py`](file:///d:/Sanjeevani/backend/app/api/notifications.py):

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/notifications/schedules` | Lists user schedules after rolling forward expired daily occurrences past their 30-min grace window |
| `POST` | `/notifications/schedules` | Creates or updates a reminder schedule (`medicine`, `yoga`, `meditation`, `followup`) |
| `POST` | `/notifications/schedules/sync` | Syncs offline/guest schedules without regressing completed or newer server rows |
| `PATCH` / `DELETE` | `/notifications/schedules/{id}` | Updates (with rollover on resume) or deletes a reminder |
| `POST` | `/notifications/schedules/{id}/ack` | Marks `taken`, `done`, `snooze`, `better`, `same`, `worse`, or `dismiss` |
| `POST` | `/notifications/schedules/mark-notified` | Records `last_notified_at` after browser/PWA delivery to prevent duplicate alerts across devices |
| `GET` / `PUT` | `/notifications/preferences` | Reads or saves `ntfy_topic`, `push_enabled`, `quiet_start`, `quiet_end`, and `timezone_offset_minutes` |
| `POST` | `/notifications/test-push` & `/notifications/dispatch-due` | Sends test push or dispatches due alerts within active windows and outside quiet hours |

---

## 9. Activity, Daily Wellness, ASHA, Reports, AI Care & MCP Routes

| Group | Endpoints | Purpose |
|---|---|---|
| **Activity & Wellness** | `GET /activity/my`, `/activity/asha`, `/activity/admin`, `POST /activity/log`, `GET /activity/daily-state`, `POST /activity/daily-checkin` | Role-scoped audit trail & server-synced daily wellness tracker with midnight rollover |
| **Emergency SOS** | `GET /activity/emergency-config`, `POST /activity/emergency-dispatch` | Safe demo 108 routing & free ntfy/Telegram/Email emergency dispatch |
| **ASHA Operations** | `POST /asha/sync-batch`, `POST /asha/encounters/sync`, `GET /asha/encounters`, `GET /asha/alerts`, `POST /asha/alerts/{id}/acknowledge` | Offline field encounter sync & Red-tier alert acknowledgement |
| **Reports** | `POST /reports/consultation-summary`, `POST /reports/consultation-summary.pdf` | Generates downloadable `.docx` and `.pdf` consultation summaries |
| **AI Care Agent** | `GET /ai-care/overview`, `POST /ai-care/plan`, `POST /ai-care/documents/upload`, `POST /ai-care/voice/plan`, `POST /ai-care/reminders`, `/ai-care/openrouter/*` (also mounted at `/care-agent/*`) | Document intelligence, voice-to-action care planning, coordinator tracking & OpenRouter configuration |
| **Medical Vision MCP** | `GET /mcp/tools`, `POST /mcp` | JSON-RPC Medical Vision MCP server (`lookup_medicine_rxnav`, `lookup_openfda_drug_label`, interaction & triage tools) |
