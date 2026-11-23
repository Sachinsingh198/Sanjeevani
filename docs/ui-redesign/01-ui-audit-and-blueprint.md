# Sanjeevani AI — Comprehensive UI Audit & Redesign Blueprint

**Version:** 2.1  
**Author:** Senior UI/UX Designer, Accessibility Specialist & Frontend Engineer  
**Scope:** Complete frontend architecture redesign across 12 screens and shared design system  
**Target Breakpoints:** 360px, 390px, 768px, 1024px, 1440px  

---

## 1. Complete Frontend Architecture Audit

### 1.1 Routing & Navigation Architecture
- **Router:** React Router v7 (`react-router-dom@7.18.3`) with React Suspense lazy-loaded pages.
- **Route Namespace:**
  - **Public:** `/` (Home), `/about` (About), `/login` (Login), `/register` (Register).
  - **Mitra / Patient:** `/mitra` & `/patient` (Dashboard), `/mitra/chat` & `/patient/chat` (AI Doctor), `/mitra/screen` & `/patient/screen` (Guided Vision Screening), `/mitra/wellness` & `/patient/wellness` (Wellness Studio: Yoga, Pranayama, Meditation), `/mitra/saathi` & `/patient/saathi` (Compassionate Companion).
  - **ASHA Worker:** `/asha` (Field Task & Offline Encounter Portal).
  - **Admin:** `/admin` (Public Health Surveillance, System Config, Broadcasts, User Management, Audit Trail).
  - **Shared Protected:** `/profile` (User Profile, ABHA, Language, Audio Settings).

### 1.2 Component & Dependency Tree
- **Core UI Libraries:** `lucide-react` (icons), `recharts` (surveillance & vital statistics), `framer-motion` (deliberate animations), `react-hot-toast` (feedback notifications), `idb-keyval` (offline IndexedDB queues).
- **Computer Vision & Audio:** `@mediapipe/tasks-vision` (client-side pose detection for yoga), HTML5 MediaDevices (camera/mic), Web Audio API (`audioSynthesizer.js` with harmonic bowls and bell frequencies), SpeechRecognition / Whisper / Bhashini / Sarvam AI integration.
- **State Management:**
  - `AuthContext`: JWT access token persistence, user roles (`patient`, `asha`, `admin`).
  - `LanguageContext`: 3-mode toggle (`en`, `hi`, `hinglish`) + text scaling (`textScale`: 0.9x to 1.4x root rem multiplier).
  - `ThemeContext`: Dark mode and high-contrast sunlight mode.
  - `sessionStore` & `offlineSyncManager`: Local session cache, offline encounter queues.

### 1.3 Existing UX Issues Identified
1. **Palette Inconsistency & Visual Clutter:** Previous iterations experimented with liquid glassmorphism, heavy backdrop filters, and dark navbars that clashed with the earthy, trustworthy Himalayan atmosphere required.
2. **Hero Section Voice Affordance:** The primary voice action on the landing page lacked the prominent, voice-first focus seen in the concept design (large Forest Green pill button with clear mic icon and listening waveform).
3. **Patient Dashboard Information Overload:** Multiple sprawling tabs and tables cluttered the view on mobile viewports; metrics (vitals, health scores, follow-ups) were not structured with Apple Health-style clarity.
4. **Screening Viewport Framing:** The camera screening interface lacked clear framing brackets and a guided 5-step progress indicator to reassure rural users during eye or skin scanning.
5. **Saathi vs. AI Doctor Boundary:** Companion chat occasionally shared visual language with the clinical doctor; it needed its own warm, emotionally grounding aesthetic with clear mood cards ("You're not alone ❤️").
6. **Wellness Studio Navigation:** Yoga, Pranayama, and Meditation were densely packed without breathing room, intuitive session progression, or focused audio controls.
7. **Mobile Bottom Navigation & Safe Areas:** Mobile navigation needed clear distinction for patient roles without interfering with chat composers or safe-area insets.

---

## 2. Design System Architecture

### 2.1 Thematic Palette & Tokens
Aligned with the Sanjeevani UI Reference direction:
- **Forest Green (`#164E41`):** Primary brand anchor, primary action buttons, consultation triggers.
- **Sage (`#DCEEE6`):** Secondary container backgrounds, pill buttons, badge highlights.
- **Warm Ivory (`#F7F5EE`):** Grounding canvas background that replaces harsh pure whites and clinical greys.
- **Amber (`#E4B66B`):** Warm AYUSH remedy accents, clinical alerts, status highlights.
- **Slate (`#243746`):** Deep, legible typography and high-contrast headers.
- **Emergency Crimson (`#C53B36`):** Reserved exclusively for 108 SOS and acute emergency red flags.
- **Surface Pure (`#FFFFFF`):** Card surfaces with soft, calm shadow borders (`rgba(36, 55, 70, 0.08)`).

### 2.2 Typography & Spacing
- **Sans-serif:** `Roboto`, `Noto Sans Devanagari`, system-ui.
- **Serif (Headings):** `Roboto Serif`, `Fraunces`, Georgia.
- **Rem Scaling:** Dynamic root font size scaling via `LanguageContext` ensures all components scale proportionately without breaking layouts.
- **Touch Target Standard:** Minimum 48px touch target on all interactive buttons, pills, inputs, and tabs.

---

## 3. Screen-by-Screen Redesign Blueprint

### Screen 1: Home (Landing Page)
- **Header:** Clean top bar with Sanjeevani lotus orb, brand title, language toggle, and emergency 108 SOS button.
- **Hero Unit:** 
  - Welcoming typography: *"Your Health. Our Care. Always."* (*"आपका स्वास्थ्य। हमारा संबल। सदैव।"*)
  - Clear subhead: *"Talk to your AI doctor, anytime, in your language."*
  - **Prominent Voice Action:** Centered/left-aligned large Forest Green button (`#164E41`) with microphone icon and clear caption: *"Start Voice Consultation"*.
- **Quick Service Discovery Grid (4 Cards):**
  1. *Health Summary* (Personal vital overview & recent checks).
  2. *Book Follow-up* (Scheduled consultations & checkups).
  3. *Wellness Studio* (Yoga, Pranayama, Meditation).
  4. *Saathi* (Emotional companion & daily thoughts).
- **Inspirational Wellness Banner:** *"A healthier you, a happier tomorrow"* featuring serene Himalayan silhouette.
- **Responsive Navigation:** Bottom navigation bar on mobile (Home, Health, Wellness, Profile); clean pill menu on desktop.

### Screen 2: Patient Dashboard
- **Header:** Personalized greeting (*"Namaste, [User]"*), ABHA badge, family member selector.
- **Top Health Overview Card:**
  - Health Score indicator (e.g. 87/100) with gentle trend sparkline and status badge.
- **Vitals & Metrics Grid (3 Responsive Columns):**
  - *Blood Pressure* (e.g. 120/80 Normal).
  - *Sleep / Vitals* (e.g. 7h 30m Restful).
  - *Daily Steps / Activity* (e.g. 6,200 On Track).
- **Next Follow-up Card:**
  - Date, time, scheduled doctor/clinic, and one-tap *"View Details"* or *"Reschedule"* button.
- **Action Modules (Tabs):**
  - Consultations & Prescriptions.
  - Active AYUSH remedies & reminders.
  - Nearby Jan Aushadhi & PHC centers.

### Screen 3: AI Doctor / Chat
- **Top Header:** Return navigation (`< Back`), active family member pill, Dr. Sanjeevani clinical state indicator, audio mute/unmute toggle.
- **Message Area:**
  - Bot Messages: Soft Warm Ivory/Sage cards with clear clinical structure (Observation, Tier Badge, AYUSH Remedies, Next Steps).
  - User Messages: Clean Forest Green bubbles with crisp, accessible white typography.
  - Suggested Quick Reply Pills: e.g. *"Take rest"*, *"Stay hydrated"*, *"Check temperature"*, *"Describe pain"*.
- **Voice-First Input Console:**
  - Large central microphone button (`#164E41`) with dynamic pulsing waveforms.
  - Text input bar for optional typing with camera vision screening attachment and language switch.
  - Clear emergency banner at top if red flag symptoms are identified.

### Screen 4: Guided Screening
- **5-Stage Stepper:**
  1. *Select Modality* (Anemia / Conjunctiva Pallor, Jaundice / Scleral Icterus, Oral Mucosa, Skin).
  2. *Preparation* (Lighting guidance, posture, hygiene).
  3. *Camera Capture* (Live viewport with targeting reticle and face/eye outline).
  4. *Processing* (Edge analysis or offline fallback calculation).
  5. *Results & Disclaimers* (CIELAB index, risk tier, limitations notice, FHIR download).
- **Clear Disclaimers:** *"Preliminary screening only — does not replace certified laboratory blood tests."*

### Screen 5: Saathi / Companion
- **Warm Welcome:** *"You're not alone ❤️"* (*"आप अकेले नहीं हैं"*).
- **Mood Selection Grid (6 Soft Cards):**
  - Happy 😊, Calm 😌, Anxious 🍃, Sad 🌧️, Stressed ⚡, Lonely 🕊️.
- **Interactive Prompt Tile:** *"I'm here for you. Let's talk if you'd like."*
- **Dedicated Portals:**
  - Heart-to-Heart Chat & Live Voice.
  - Pahadi Folk Stories (Audio & Text).
  - Daily Inspiring Thoughts.
  - Tele-MANAS 14416 Helpline Support.

### Screen 6: Wellness Studio
- **Hero Banner:** *"Breathe. Balance. Be Well."*
- **Segmented Control:** [ Yoga ] [ Pranayama ] [ Meditation ].
- **Yoga Routine Cards:**
  - Beginner, Intermediate, and Gentle Hill Yoga with durations, difficulty, and MediaPipe posture tracker toggle.
- **Pranayama Breathwork:**
  - Visual breathing pacer (Inhale, Hold, Exhale, Hold) with audio chime cues.
- **Meditation (Dhyan Guru):**
  - Soundscape generator (Singing Bowls, Temple Bells, Pine Wind, River Streams).

### Screen 7: ASHA Field Dashboard
- **Header:** Field Worker ID, sync status pill (Online / Offline Queued), quick batch sync button.
- **Today's Priorities:**
  - Urgent cases count (Red Tier 108 SOS), follow-ups due today, pending sync records.
- **Search & Patient Filter Bar:** Search by name, village, or ABHA ID.
- **Patient Encounters Queue:**
  - Patient cards with vitals (SpO2, Temp, Pulse), tier badge, sync indicator, and follow-up action.
- **Add Encounter Modal / Form:** Fast, touch-friendly vital intake with offline storage.

### Screen 8: Admin Dashboard
- **Sidebar Navigation:** Collapsible sidebar with Surveillance, Analytics, Users, ASHA Workers, Broadcasts, System Health, Audit Trail.
- **Surveillance View:**
  - Epidemiological alert map, disease heatmaps, triage distribution pie/bar charts.
- **User & ASHA Management:**
  - Clean table with search, role filter, password reset, and status toggles.
- **System Telemetry:**
  - Microservice uptime, latency, DB connections, and broadcast announcement manager.

### Supporting Pages: Login, Register, Profile, About
- **Login & Register:** Warm Ivory card layout, prominent demo role fill buttons, 2-step OTP flows, clear validation feedback.
- **Profile:** Health profile, ABHA linking, TTS voice speed preferences, language preferences.
- **About:** Mission statement, team credits (IT Gopeshwar), architecture pillars.

---

## 4. Implementation Plan & Milestones

1. **Phase 1: Design Tokens & CSS Architecture**
   - Update `frontend/src/index.css` with the authentic `#164E41`, `#DCEEE6`, `#F7F5EE`, `#E4B66B`, `#243746` palette.
   - Refine `.btn-primary`, `.btn-secondary`, `.clean-card`, `.prompt-card`, and responsive utilities.
2. **Phase 2: Navigation & Core App Shell**
   - Enhance `Navbar.jsx` with the streamlined branding, refined dropdown, and responsive mobile bottom nav.
   - Refine `AccessibilityBar.jsx` for seamless font scaling and sunlight high-contrast toggle.
3. **Phase 3: Home & Patient Dashboard**
   - Redesign `Home.jsx` with the hero layout, prominent voice button, and quick service cards.
   - Redesign `PatientDashboard.jsx` with Apple Health-inspired metrics, follow-up banner, and clean tabs.
4. **Phase 4: AI Doctor / Chat**
   - Redesign `Chat.jsx` conversation layout, suggested reply chips, and voice-first waveform mic.
5. **Phase 5: Guided Vision Screening**
   - Redesign `Screening.jsx` with progressive 5-stage stepper, camera framing reticle, and transparent medical limitations.
6. **Phase 6: Saathi (Companion)**
   - Redesign `Companion.jsx` with the *"You're not alone"* headline, 6 mood tiles, and warm conversational portal.
7. **Phase 7: Wellness Studio**
   - Redesign `WellnessStudio.jsx` with clean tabs ([Yoga], [Pranayama], [Meditation]), hero banner, and routine cards.
8. **Phase 8: ASHA & Admin Dashboards**
   - Refine `AshaDashboard.jsx` task prioritization and sync queue.
   - Refine `AdminDashboard.jsx` sidebar and surveillance cards.
9. **Phase 9: Supporting Pages & Final Verification**
   - Polish `Login.jsx`, `Register.jsx`, `Profile.jsx`, and `About.jsx`.
   - Run production build and verify all routes and integrations.
