# 🎨 Sanjeevani 2.0 — Frontend Client Application

React 19 single-page application built with **Vite** and **Tailwind CSS v4**, engineered for **high accessibility, low-latency voice interaction, and intuitive digital health delivery** for rural Himalayan communities.

---

## 🏔️ Design Philosophy & Regional Accessibility

Traditional medical software is often too complex, English-centric, and cluttered for rural citizens. Sanjeevani's frontend was purposefully designed from the ground up for the socio-cultural realities of **Uttarakhand and Himalayan hill villages**:

1. **Audio-First Conversational Interface**:
   - Rural elders who cannot read or type can engage via **Sanjeevani Live**, an unhurried, natural voice consultation room powered by Sarvam AI.
2. **High Visual Clarity & Tactile Affordances**:
   - Large touch targets, high-contrast typography, clear status badges, and an intuitive font-scaling accessibility bar.
3. **Himalayan Nature Palette & Dhoop High-Contrast Mode (Tailwind v4 Token System)**:
   - Standardized design tokens in [`frontend/src/design-system/tokens.js`](file:///d:/Sanjeevani/frontend/src/design-system/tokens.js) and [`frontend/src/index.css`](file:///d:/Sanjeevani/frontend/src/index.css) with three visual modes: **Himalayan Mist (Light)**, **Night Sanctuary (Dark)**, and **Dhoop Mode (High Contrast)** for intense outdoor mountain sunlight.
   - Hardware-aware `reducedMotion` detection in `ThemeContext.jsx`, font scaling (`0.9x`–`1.4x`), and **Hindi / English / Hinglish** switching in `LanguageContext.jsx`.
4. **Structured Clinical Information Architecture**:
   - Long clinical paragraphs from LLMs or structured consultation summaries are automatically rendered by `StructuredBotMessage.jsx` into scannable visual chunks: **Primary Assessment / Possible Cause**, **Key Symptoms**, **Safety Guidance**, and **AYUSH Remedy Cards**.

---

## 📂 Frontend Directory Structure

```
frontend/
├── index.html                     # Entry HTML document with font imports & PWA metadata
├── vite.config.js                 # Vite & Workbox PWA plugin configuration
├── vercel.json                    # Vercel SPA rewrite rules
├── package.json                   # Dependencies (React 19, Tailwind v4, Framer Motion, Radix, RHF, Zod)
├── public/                        # Static assets, icons, walkthrough videos (videos/), MediaPipe WASM/models & sw-notifications.js
├── tests/                         # Node unit tests (notification-engine.test.mjs, yoga-measurement.mjs)
└── src/
    ├── App.jsx                    # Root router, protected guards, and global notification/SOS shells
    ├── main.jsx                   # DOM root mount, Sentry init, offline listeners & dev SW cleanup
    ├── index.css                  # Global Tailwind v4 directives and semantic design tokens
    ├── design-system/             # Design tokens, motion presets & Radix-backed primitives (/design-system)
    ├── api/                       # Modular API Clients
    │   ├── client.js              # Primary chat API with local triage fallback
    │   ├── authClient.js          # Authentication, JWT refresh, Google OAuth & OTP client
    │   ├── careAgentClient.js     # Sanjeevani AI Care Agent HTTP client
    │   ├── reportsClient.js       # Consultation parcha export (.docx and .pdf)
    │   ├── companionClient.js     # Saathi companion chat and folklore API
    │   ├── screeningClient.js     # Edge CV screening and FHIR JSON reports
    │   └── voiceClient.js         # Web Audio API, mic recording & streaming player
    ├── context/                   # Global State Providers
    │   ├── AuthContext.jsx        # Cold-start resilient auth session & role helpers
    │   ├── ThemeContext.jsx       # Light / Dark / Dhoop High-Contrast & reducedMotion state
    │   ├── LanguageContext.jsx    # UI language ('hi' / 'en' / 'hinglish') & text-scaling context
    │   ├── NotificationContext.jsx # Live scheduled reminder engine, server sync & toast/bell state
    │   └── EmergencyContext.jsx   # Global 108 SOS modal & multi-channel dispatch state
    ├── lib/                       # Pure logic, offline engines & stores
    │   ├── notificationEngine.js  # Grace-window checks, per-occurrence dedup, rollover & API calls
    │   ├── dailyWellnessStore.js  # Midnight-rollover wellness tracker synced to /activity/daily-*
    │   ├── followUpStore.js       # Local follow-up recovery queue
    │   ├── offlineTriageEngine.js # Offline clinical symptom triage & local fallback
    │   └── poseDetection.js       # Yogashala joint angle & posture evaluator
    ├── components/                # Modular Reusable UI Components (ai_care/, wellness/, companion/, chat/, etc.)
    │   ├── Navbar.jsx             # Responsive top bar with NotificationBell, display menu & SOS
    │   ├── NotificationCenter.jsx # Reminder drawer, LiveNotificationBanner, WellnessReminderStrip & ConsultationReminderBar
    │   ├── LiveVoiceRoom.jsx      # Fullscreen voice consultation experience
    │   ├── MedicalVisionModal.jsx # Multimodal camera/photo clinical inspection scanner
    │   ├── StructuredBotMessage.jsx # Structured clinical assessment & remedy cards
    │   ├── EscalationCard.jsx     # High-visibility 108 emergency card
    │   ├── NearbyFacilityFinder.jsx # GPS PHC/CHC distance calculator & locator
    │   ├── VideoGuidePlayer.jsx   # Accessible, reducedMotion-aware HTML5 MP4 walkthrough player
    │   └── ProtectedRoute.jsx     # Role-based route authorization wrapper
    └── pages/                     # Routed Views
        ├── Home.jsx               # Public landing page with voice CTA & triage simulator
        ├── About.jsx              # Mission, team, and clinical disclaimers
        ├── Login.jsx / Register.jsx # Auth flows with RHF+Zod, Google OAuth & free OTP
        ├── Profile.jsx            # Account settings, comorbidities & accessibility preferences
        ├── PatientDashboard.jsx   # Citizen/Patient Mitra hub (/mitra)
        ├── Chat.jsx               # Dr. Sanjeevani AI clinical consultation
        ├── Screening.jsx          # Eye (Anemia/Jaundice), Oral & Skin vision suite
        ├── Companion.jsx          # Sanjeevani Saathi (Elder loneliness companion)
        ├── WellnessStudio.jsx     # Yogashala posture camera, Dhyan Guru & Naad Shanti
        ├── AICareAgent.jsx        # Sanjeevani AI Care Agent command center (/ai-care)
        ├── AshaDashboard.jsx      # Frontline ASHA worker triage queue
        └── AdminDashboard.jsx     # System health, broadcasts and epidemiological surveillance
```

---

## 🚦 Navigation & Route Architecture

All authenticated routes are protected by `ProtectedRoute.jsx` verifying the JWT token and user role:

| Path | Required Role | Description |
|---|:---:|---|
| `/` | *Public* | Home landing page with voice CTA & triage simulator |
| `/about` | *Public* | Platform mission, ethical standards, and regional background |
| `/login`, `/register` | *Public* | Authentication & registration (password, OTP, Google OAuth) |
| `/ai-care`, `/care-agent`, `/mitra/care-agent` | *Public* | Sanjeevani AI Care Agent command center |
| `/design-system` | *Public* | Interactive Himalayan Design System primitive showcase |
| `/mitra` | `patient` / `asha` / `admin` | Citizen portal: daily wellness tracker, remedies, history, nearby facilities |
| `/mitra/chat` | `patient` / `asha` / `admin` | Multi-turn conversational consultation with Dr. Sanjeevani |
| `/mitra/screen` | `patient` / `asha` / `admin` | Edge CV screening for Anemia, Jaundice, Oral, and Skin |
| `/mitra/saathi/:subpage?` | `patient` / `asha` / `admin` | Sanjeevani Saathi village companion & Himalayan folk stories |
| `/mitra/wellness/:section?` | `patient` / `asha` / `admin` | Unified Wellness Studio (also `/mitra/yoga`, `/mitra/meditation`) |
| `/profile` | `patient` / `asha` / `admin` | Profile, comorbidities, language, and accessibility settings |
| `/asha` | `asha` / `admin` | Community health worker dashboard & offline encounter sync |
| `/admin` | `admin` | District CMO command center, broadcasts, surveillance & AI controls |

---

## 🧩 Key Component Walkthrough

### 1. `LiveVoiceRoom.jsx` & `SanjeevaniOrb.jsx`
- **Purpose**: Provides a zero-typing, hands-free conversational voice experience.
- **How it Works**:
  - Uses the browser's `navigator.mediaDevices.getUserMedia` to capture uncompressed audio.
  - Automatically activates when the user speaks, sending audio blobs to `/voice/stt` (Sarvam Saaras v3) with adaptive silence debounce.
  - Features a manual "मैं बोल चुका / चुकी हूँ • I'm Done" button and spoken correction flow (`[CORRECTION]`).
  - Synthesized speech is progressively streamed from `/voice/tts/stream`, causing the orb to oscillate with real-time audio amplitude.

### 2. `StructuredBotMessage.jsx`
- **Purpose**: Prevents "wall-of-text" fatigue for elderly patients.
- **Parsing Strategy**:
  - Prioritizes structured `ConsultationSummary` JSON objects passed from the backend.
  - Softens clinical diagnosis terms to "Sambhavit Karan (Possible Reason)".
  - Renders interactive `RemedyCard` components displaying ingredients, preparation, dosage, precautions, and persistent AI disclaimers.

### 3. `NearbyFacilityFinder.jsx`
- **Purpose**: Directs patients to physical care in the hills.
- **Features**:
  - Uses HTML5 Geolocation API to find nearest Primary Health Centers (PHCs), Community Health Centers (CHCs), and District Hospitals across Chamoli and Uttarakhand.
  - Computes straight-line distance, provides one-tap calling, and opens Google Maps navigation.

### 4. `EscalationCard.jsx`
- **Purpose**: Displays immediately when Red Tier is triggered.
- **Features**:
  - Displays emergency 108 ambulance speed dial with high-contrast pulsing border.
  - Lists immediate first-aid steps (e.g., *Keep patient sitting upright*, *Do not offer solid food*).
  - Disables home remedy suggestions to ensure prompt emergency transport.

### 5. `ConfirmModal.jsx`
- **Purpose**: Replaces unstyled, blocking browser native dialogs (`window.confirm`) with an accessible, in-app themed confirmation experience.
- **Features**:
  - Mounted via `createPortal(..., document.body)` with `z-[100]` to avoid container clipping or lower-z-index parent obstruction.
  - Styled with backdrop blur (`backdrop-blur-xs`), subtle animations (`animate-fadeIn`), dark/light theme tokens, and destructive red iconography.
  - Handles keyboard navigation (`Escape` key to cancel) and clicks outside the modal.
  - Integrated across consultation chat (`Chat.jsx`), drawer history (`SessionHistoryDrawer.jsx`), and patient dashboard (`PatientDashboard.jsx`).

### 6. `FamilySelector.jsx`
- **Purpose**: Enables rapid switching and addition of family members (Self, Elder, Child/Pediatric) during triage consultations.
- **Features**:
  - Automatically customizes clinical parameters (e.g., pediatric thresholds for ages < 12, elder considerations for ages > 60).
  - The "+ Add Family Member" creation dialog uses `createPortal(..., document.body)` with `z-[100]`, completely eliminating stacking bugs where the modal was hidden behind the sticky navbar.
  - Autofocuses inputs and persists member profiles into `familyStore.js`.

### 7. `VideoGuidePlayer.jsx` & Walkthrough Video Guides (`public/videos/`)
- **Purpose**: Improves UI engagement and makes multi-step clinical, screening, and wellness workflows easy to understand visually for first-time visitors, rural elders, and ASHA workers.
- **Included Assets** (compact H.264 MP4 + JPG poster pairs, excluded from Workbox PWA precache in `vite.config.js` so offline bundles stay lightweight):
  - `sanjeevani-overview.mp4` (`12s`): Platform tour rendered in `Home.jsx` (hero live preview toggle & showcase gallery) and `About.jsx`.
  - `voice-consult-guide.mp4` (`9s`): 3-step voice consultation walkthrough in `Home.jsx` and `OnboardingModal.jsx` (Step 1).
  - `screening-capture-guide.mp4` (`9s`): Daylight framing & oval alignment guide in `Home.jsx`, `Screening.jsx`, and `OnboardingModal.jsx` (Step 2).
  - `wellness-pranayama-guide.mp4` (`12s`): 4-2-4-2 breathwork cadence preview in `Home.jsx`, `WellnessStudio.jsx` (Hub sanctuary hero), and `OnboardingModal.jsx` (Step 3).
- **Accessibility & Bandwidth**: Automatically disables autoplay when `reducedMotion` is enabled in `ThemeContext.jsx`, uses `metadata` preload when paused, provides a high-contrast Play/Pause & fullscreen control bar, and falls back cleanly to poster thumbnails on network errors.

---

## 🔊 Audio & Speech Integration (`voiceClient.js`)

The `voiceClient.js` service manages microphone recording, audio format conversion, and streaming playback:

```javascript
// Example: Sending recorded voice blob for Saaras v3 transcription
const result = await transcribeAudio(audioBlob);
// Result: { transcript: "Mere gale me dard ho raha hai", language: "hi-IN" }

// Example: Synthesize speech playback
speakText(cleanText, { language: 'hi', gender: 'female' });
```

---

## 🛠️ Development & Build Commands

Ensure you are inside the `frontend/` directory:

```bash
# Install dependencies
npm install

# Start development server with Hot Module Replacement (HMR)
npm run dev

# Lint codebase for syntax and hook errors
npm run lint

# Compile production bundle
npm run build

# Preview production build locally
npm run preview

# Run Node unit tests for notification scheduling & yoga geometry
node tests/notification-engine.test.mjs
node tests/yoga-measurement.mjs
```

### Live Notification & PWA Reminder Architecture
- **PWA Service Worker (`public/sw-notifications.js`)**: Handled via `vite-plugin-pwa` in production builds (`npm run build`), supporting interactive action buttons (`Taken`, `Snooze 30m`, `Done`) and deep-link acknowledgements.
- **Window-Bounded & Deduplicated Alerts (`NotificationContext.jsx` + `notificationEngine.js`)**:
  - `daily` reminders only trigger within a 30-minute active grace window (`DAILY_DUE_GRACE_MS`); once passed, expired daily tasks automatically roll forward to their next scheduled `time_of_day` slot.
  - Each `next_due_at` occurrence fires at most once (persisted locally and synced via `/notifications/schedules/mark-notified`) and respects user quiet hours.
  - Authenticated startup waits for initial server fetch/sync before evaluating due notifications, and only uploads genuinely unsynced local items (`id == null` or `_dirty`).

---

## 🌐 Network & Cross-Origin Configuration

The frontend connects to the backend at `http://localhost:8000` (or `VITE_API_BASE_URL` environment variable if configured).
- During development, Vite binds to port `5173`.
- Backend CORS middleware is pre-configured to allow connections from `http://localhost:5173`, `http://127.0.0.1:5173`, and local network IP addresses (`192.168.x.x`, `10.x.x.x`) for mobile testing over Wi-Fi.
