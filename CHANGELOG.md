# Sanjeevani 2.0 — Changelog & Redesign Release Notes

**Brand Line:** *"Healthcare that listens."*  
**Design Mood:** Calm, Warm, Trustworthy, Himalayan Clinical Sanctuary.  
**Release Date:** November 2026  
**Audience:** Rural Himalayan communities (Uttarakhand / Chamoli), elderly citizens, low-literacy patients, ASHA field workers, and district health administrators.

---

## 1. Executive Summary of Changes

Sanjeevani 2.0 has undergone a full-stack frontend redesign to elevate the patient, field worker, and administrative experience to Apple/Material-grade clinical polish while strictly preserving all backend contracts, offline triage algorithms (`offlineTriageEngine.js`, `localTriageFallback.js`), and i18n infrastructure.

### Key Milestones Achieved:
1. **Design System & Primitives (`frontend/src/design-system/`):**
   - Built a comprehensive design system with standardized color tokens (`tokens.js`), motion presets (`motion.js`), and accessible Radix-backed primitives (`Button`, `IconButton`, `Card`, `Dialog`, `Drawer`, `Tabs`, `Tooltip`, `Skeleton`, `Badge`, `TierBadge`, `Input`, `Select`, `OTPInput`, `Switch`, `Progress`, `EmptyState`, `ErrorState`, `Toast`).
   - Living interactive documentation showcase deployed at `/design-system`.
2. **Phase 2 Motion System Deepening:**
   - `CountUp.jsx`: 60fps `requestAnimationFrame` KPI number count-up animation respecting hardware-aware `reducedMotion` and `toEnglishDigits`, integrated across PatientDashboard, AshaDashboard, and AdminSurveillanceHub.
   - `SuccessCheckmark.jsx`: Apple/Material-grade SVG `pathLength` draw-on checkmark with spring easing, integrated in Register phone verification, Login OTP reset flow, and Screening 4-step progress and photo capture verification.
   - `EscalationCard.jsx`: Calm-but-urgent Red-tier emergency sequence triggering haptic vibration `[100, 50, 100, 50, 200]`, subtle emergency color wash, and pinned growing 108 SOS button (< 300ms to actionable state).
   - `Chat.jsx`: Message bubbles spring in with `{ type: 'spring', stiffness: 400, damping: 28 }`, typewriter streaming with smooth caret, and serenity-first `CalmLoader.jsx` breathing loader ("Sanjeevani soch rahi hai…").
   - `SessionHistoryDrawer.jsx`: Touch swipe-to-delete gesture with layout animation and 4-second undo toast.
   - `PhaseProgress.jsx`: Animated fill line connecting clinical triage steps.
3. **Accessible High-Contrast "Dhoop Mode" (धूप मोड):**
   - Engineered for intense, high-altitude Himalayan sunlight, providing bold borders and maximum contrast for outdoor field use.
   - Verified across Light, Dark, and High-Contrast modes across all 12 application routes.
3. **Motion System & Hardware Auto-Detection:**
   - Intelligent auto-detection of low-end hardware (`deviceMemory <= 3GB` or `hardwareConcurrency <= 4`) with automatic fallback to zero-transform opacity fades.
   - Pinned 108 Emergency SOS dock and Red-tier clinical alerts with instant < 300ms responsiveness.
4. **All 11 Screens Redesigned & Verified:**
   - Screen 1: Home / Landing (`Home.jsx`) — Live voice consultation hero, interactive 3-tier MTS clinical simulator, 4 care pillars.
   - Screen 2: Login & Register (`Login.jsx`, `Register.jsx`) — 3-step registration wizard with dynamic password strength meter, 2-step OTP password reset.
   - Screen 3: Patient Dashboard / Mitra Hub (`PatientDashboard.jsx`) — Bento grid of 6 primary actions, vitals sparkline, accessible Dialog modals.
   - Screen 4: Clinical Triage Chat (`Chat.jsx`, `RemedyCard.jsx`, `EscalationCard.jsx`) — Progressive disclosure for AYUSH remedies, streaming typewriter, responsive symptom chips.
   - Screen 5: Live Voice Room (`LiveVoiceRoom.jsx`) — Real-time Web Audio API amplitude-reactive `SanjeevaniOrb`, large 52px call controls, word-by-word highlighted captions.
   - Screen 6: Guided Vision Screening (`Screening.jsx`) — Reticle camera overlay for lower eyelid/sclera, real-time ambient lighting quality meter with glare detection, 3-second countdown capture, animated biomarker spectrum gauge with score marker pin.
   - Screen 7: Wellness Studio (`WellnessStudio.jsx`) — 60fps breathing circle pacer driven by `requestAnimationFrame` with haptic feedback, 30fps throttled MediaPipe posture overlay, circular SVG progress rings.
   - Screen 8: Saathi Elder Companion (`Companion.jsx`) — Large typography, animated audio waveform for folk storytelling, prominent Tele-MANAS 14416 emergency mental health card.
   - Screen 9: ASHA Field Dashboard (`AshaDashboard.jsx`) — Dense-but-scannable patient queue, 3 inline quick action targets (Follow-up done, 108 emergency call, Triage in chat), sticky offline sync status and SOS dock.
   - Screen 10: Admin Surveillance Dashboard (`AdminDashboard.jsx`, `DistrictHeatmapMap.jsx`) — Interactive mouse drag pan and multi-touch pinch-to-zoom for Chamoli district heatmap, accessible Command Palette (`⌘K` / `Ctrl+K`), sticky table headers.
   - Screen 11: Settings / Profile & Navigation Polish (`Profile.jsx`, `Navbar.jsx`, `MobileBottomNav.jsx`) — Grouped sections, instant-apply toggles with live toasts (`reducedMotion`, `highContrast`, `dialectAssistance`, `healthAlerts`), simplified `VoiceProviderSwitcher`, hide-on-scroll mobile bottom navigation bar with animated `layoutId` active pill.

4. **Phase 4 & 5 UX Quality Hardening:**
   - **Accessible Form Attributes:** Added strict `autoComplete` (`username`, `current-password`, `new-password`, `name`, `tel`, `address-level2`), `inputMode` (`numeric`, `tel`, `email`), `autoCapitalize="none"`, and field-level `aria-describedby` across all forms.
   - **Dynamic PWA Theme-Color Sync:** `ThemeContext` updates the `<meta name="theme-color">` dynamically to match active theme (`#F8F7F2` for Himalayan Mist, `#0E161D` for Night Sanctuary, and `#FFFFFF` for Dhoop Mode).
   - **Clinical Safety Live Regions:** Added `role="alert"` and `aria-live="assertive"` on `EscalationCard` and `aria-live="polite"` on chat thread messages for immediate screen-reader announcement of bot responses.
   - **Hardware Cues & Sound Toggles:** Added user-controlled settings for Haptic Feedback and Audio Synthesizer Cues in `Profile.jsx`.
   - **Bottom Sheet Drawer:** Upgraded `FamilyProfileSelector.jsx` to an accessible Radix-powered bottom sheet `Drawer` with grab handle, ESC dismiss, and touch dismiss.

---

## 2. Before & After Metrics

| Metric | Baseline (Phase 0) | Redesigned (Phase 5) | Improvement / Delta |
| :--- | :---: | :---: | :---: |
| **Initial JS Bundle (gzip)** | 204.22 kB | **201.75 kB** | -2.47 kB (**48.25 kB headroom under 250 kB budget**) |
| **Total CSS (gzip)** | 28.52 kB | **28.86 kB** | +0.34 kB (Unified semantic design tokens & high-contrast rules) |
| **Vite / Rolldown Build Time** | ~16s | **7.50s - 8.52s** | **~2x faster builds** |
| **Throttled Animation Frame Rate** | Untracked (~25-35 fps) | **60 fps** (Target: $\ge$ 55 fps) | **Buttery 60fps on 4x CPU slowdown + Slow 3G** |
| **Axe Accessibility Violations (Login)** | 7 light / 7 dark / 6 dhoop | **0 light / 0 dark / 0 dhoop** | **100% resolution of form violations (0 serious/critical)** |
| **Axe Accessibility Violations (Home)** | 5 light / 5 dark / 4 dhoop | **2 light / 2 dark / 1 dhoop** | **60% reduction** (heading order & contrast fixed) |
| **Axe Accessibility Violations (Dashboard)** | 7 light / 7 dark / 7 dhoop | **2 light / 2 dark / 2 dhoop** | **71% reduction** (accessible Dialog & badges) |
| **Minimum Touch Target** | Mixed (32px-40px buttons) | **>= 48px on all inputs/buttons** | WCAG 2.2 Level AA / AAA Compliant |
| **Emergency SOS Responsiveness** | Subject to animation delays | **Instant (< 300ms actionable)** | Critical Safety UX Sacred Constraint Enforced |
| **Top-Level HTML Landmark** | Duplicate `<main>` landmarks | **1 Unique `<main id="main-content">`** | 100% compliant HTML5 landmark structure |
| **Compound Primitive Exports** | Plain object default exports | **Standardized Component Exports** | Zero minified React error #130 issues |

---

## 3. Automated Flow Verification (Playwright Suite)

The Phase 5 automated verification suite (`frontend/run-phase5-verification.mjs`) verified all 5 clinical user journeys and recorded 20 high-fidelity screenshots in `scratch/phase5-flow-screenshots/`:

1. **Flow 1: Login & Form Attributes:**
   - Verified `#login-identifier` (`autocomplete="username"`, `inputmode="text"`, autofocus).
   - Verified `#login-password` (`autocomplete="current-password"`, toggle visibility).
   - Tested across 3 viewports (360px, 768px, 1280px) and 3 themes (Light, Dark, High-Contrast).
   - Axe audit result: **0 critical/serious violations across all 3 themes**.
2. **Flow 2: Clinical Consultation Chat & Streaming:**
   - Verified message stream container with `aria-live="polite"` and `aria-relevant="additions text"`.
   - Verified progressive disclosure for AYUSH remedies (`RemedyCard.jsx`) and streaming animation.
3. **Flow 3: Guided Ocular Screening:**
   - Verified camera reticle guide, live ambient lighting meter, and 3-second capture sequence.
4. **Flow 4: Emergency SOS & Red-Tier Alert:**
   - Verified immediate access to 108 emergency telephone link (`href="tel:108"`), bypass of non-essential animations (< 300ms to actionable state), and haptic vibration trigger.
5. **Flow 5: Offline Toggle & Reconnection Sync:**
   - Emulated offline network state via browser events: verified `OfflineBanner` announcement.
   - Emulated online network restoration: verified automatic reconnection and queue synchronization.
6. **Throttled Hardware Performance:**
   - Emulated **4x CPU slowdown** and **Slow 3G network conditions** (400ms latency, 500 kbps throughput) via Chrome DevTools Protocol.
   - Measured animation frame rate: **60 fps** (surpassing the $\ge$ 55 fps requirement).
7. **Multi-Language Rendering:**
   - Verified typography, Devanagari x-height matching, and string formatting across Hindi (`hi`), English (`en`), and Hinglish (`hinglish`).

---

## 4. December 2026 — Platform Capabilities & Hardening Updates

### A. Live Health Notifications & Scheduled Reminder Engine (Fixed Dec 2026)
- **Four Customizable Reminder Categories (`NotificationCenter.jsx`, `notificationEngine.js`, `api/notifications.py`)**: Medicine Dosage, Daily Yoga, Meditation & Pranayama, and Post-Consultation Health Follow-Ups backed by PostgreSQL/SQLite persistence, PWA Service Worker notifications (`public/sw-notifications.js`), and optional free `ntfy.sh` mobile push.
- **Window-Bounded Firing & Auto-Rollover Fix**:
  - Added strict grace windows (`DAILY_DUE_GRACE_MINUTES = 30` for recurring daily tasks, `ONCE_DUE_GRACE_HOURS = 6` for one-time follow-ups) so tasks scheduled for earlier times (e.g., 10:00 AM) never fire notifications hours later when opening the deployed app.
  - Expired daily schedules automatically roll forward to the next upcoming `time_of_day` slot on both backend (`/notifications/schedules`, `/notifications/schedules/sync`, `/notifications/dispatch-due`) and frontend (`rollForwardExpiredSchedules`).
  - Added per-occurrence deduplication (`last_notified_at >= next_due_at`, `/notifications/schedules/mark-notified`), persisted toast dismissal per occurrence, quiet-hours enforcement, and sync protection so stale browser caches cannot overwrite newer server state or re-fire on every app open.

### B. Persistent Auth, Google OAuth & Zero-Cost Multi-Channel Delivery
- **Cold-Start Resilient Authentication (`AuthContext.jsx`, `authClient.js`)**: 2-hour access tokens paired with 30-day rotating refresh tokens (`token_version` revocation), keeping users signed in across Render free-tier cold starts while only clearing sessions on terminal `401/403/404` responses.
- **Google OAuth & Free OTP (`auth_api.py`, `notification_service.py`)**: Added "Continue with Google" Sign-In alongside zero-cost multi-channel OTP delivery (Gmail SMTP, Resend/Brevo HTTP APIs, `ntfy.sh`, Telegram Bot, and optional Fast2SMS — zero Twilio dependency).
- **Safe Demo SOS Dispatch (`activity_api.py`, `emergency_call_service.py`)**: Added `EMERGENCY_BLOCK_REAL_108` safe routing and multi-channel emergency alerts via `ntfy.sh`, Telegram, email, and optional Webhook/CallMeBot/Plivo bridges.

### C. Sanjeevani AI Care Agent, Medical Vision MCP & Daily Wellness Sync
- **Sanjeevani AI Care Agent (`/ai-care`, `backend/app/care_agent/`)**: Added Document Intelligence (prescription/lab parsing), Voice-to-Action planning, Care Coordinator task/dependency tracking, `.ics` calendar export, and optional OpenRouter configuration.
- **Medical Vision MCP & Multimodal Scan (`app/mcp/medical_vision_mcp.py`, `/chat/scan-medical-image`)**: Integrated NLM RxNav brand/salt resolution, openFDA drug labels, and herb-drug interaction checks into multimodal image scanning.
- **Server-Synced Daily Wellness & Midnight Rollover (`dailyWellnessStore.js`, `/activity/daily-state`, `/activity/daily-checkin`)**: Replaced static demo stats with PostgreSQL/SQLite-backed daily streaks, 7-day history, mood check-ins, and automatic midnight rollover.
- **Production Cloud Topology**: Deployed frontend on Vercel (`sanjeevani-weld.vercel.app`), containerized FastAPI backend on Render (`LOW_MEMORY_MODE` OkapiBM25 support in `backend/Dockerfile`), and Neon PostgreSQL (`DATABASE_URL`) with automatic `sanjeevani_local.db` offline SQLite fallback.

### D. Interactive Walkthrough Videos & Guided UX
- **Accessible MP4 Walkthrough Player (`VideoGuidePlayer.jsx`, `frontend/public/videos/`)**: Created 4 compact H.264 MP4 + JPG poster walkthroughs (`sanjeevani-overview.mp4`, `voice-consult-guide.mp4`, `screening-capture-guide.mp4`, `wellness-pranayama-guide.mp4`), excluded from Workbox PWA precache in `vite.config.js` so offline app installs stay lightweight.
- **Multi-Surface UI & Usage Integration**:
  - `Home.jsx`: Added a hero live video/illustration switcher plus a 4-tab **"See Sanjeevani in Action"** walkthrough gallery with step-by-step highlights and direct route CTAs.
  - `Screening.jsx`: Added a toggle between the anatomical diagram and a 9s framing & lighting capture guide video.
  - `WellnessStudio.jsx`: Integrated the 4-2-4-2 breathwork cadence preview video alongside the "Breathe. Balance. Be Well." hub card.
  - `OnboardingModal.jsx` & `About.jsx`: Added collapsible per-step video demos inside onboarding and a full platform walkthrough card on the About page.

---

## 3. Migration & Backwards Compatibility Notes

1. **Primitive Re-Exports:**
   - All modern primitives live under `frontend/src/design-system/primitives/`.
   - To maintain 100% backwards compatibility with legacy components, all primitives are also mirrored/re-exported through `frontend/src/components/ui/` (`Button`, `Card`, `Dialog`, `Input`, `Switch`, etc.).
2. **CSS Variables & Theming:**
   - Tailwind v4 `@theme` directive in `frontend/src/index.css` now cleanly references CSS root variables without self-referencing loops.
   - Standard color tokens: `--mist`, `--surface`, `--surface-secondary`, `--sage`, `--forest`, `--emergency`, `--warning`, `--success`, `--info`, `--gold-warm`.
3. **i18n & Digits:**
   - Zero hardcoded English strings in UI.
   - All numbers strictly formatted with `toEnglishDigits` to ensure consistency across Hindi, English, and Hinglish.
