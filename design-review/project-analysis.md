# Project Analysis — Sanjeevani 2.0

> **Document status:** Phase 1 — Project Understanding & Analysis  
> **Audited on:** November 2026  
> **Analyst:** Senior UI/UX Design Architect

---

## 1. Product Purpose

**Sanjeevani (संजीवनी) 2.0** is an AI-powered, multilingual, offline-tolerant health triage and clinical advisory platform built specifically for rural Himalayan communities — primarily the districts of Chamoli, Pauri, and Tehri Garhwal in Uttarakhand, India.

The platform is a **safety-first, voice-first** digital health bridge that:
- Provides symptom triage using the Manchester Triage System (MTS)
- Delivers validated AYUSH (Ayurveda, Yoga, Unani, Siddha, Homeopathy) home remedies from CCRAS-certified databases
- Offers non-invasive computer vision diagnostics (anemia, jaundice, oral lesions, skin conditions)
- Supports real-time multilingual voice consultation (Hindi, Garhwali, Kumaoni, English)
- Provides elder companionship for socially isolated mountain-dwelling elderly
- Empowers ASHA field workers with offline-first patient triage queues
- Gives district health administrators epidemiological dashboards and system controls

**Mission-critical safety features:**
- LLMs are **strictly prevented** from independently triaging emergencies — a deterministic Manchester Triage engine pre-classifies all inputs
- 108 Ambulance integration on red-tier emergency detection
- 5-layer AYUSH safety gate filtering toxic/banned substances
- Full offline capability via IndexedDB and service workers

---

## 2. Target Users

| User Persona | Description | Primary Need | Technical Literacy |
|---|---|---|---|
| **Rural Citizens (Mitra)** | Village residents in Uttarakhand, often elderly, with limited urban healthcare access | Quick health guidance, home remedies, voice interaction | Low — many are non-literate or Devanagari-only readers |
| **ASHA Field Workers** | Accredited Social Health Activists working in remote areas | Patient triage queue, offline field documentation, follow-up management | Medium — smartphone-familiar but no desktop background |
| **District Health Administrators** | Government health officials overseeing multiple PHCs and community health programs | System telemetry, epidemiological data, LLM provider switching, user management | High — desktop-first users |
| **Mountain Elders (Saathi users)** | Elderly residents whose children have migrated, experiencing social isolation | Companionship, folk stories, Tele-MANAS mental health support | Very Low — voice-first, may need large text |

---

## 3. Core User Journeys

### Journey 1: Citizen Health Consultation
1. Land on Home page → See hero with voice consultation CTA
2. Tap **"Start Voice Consultation"** → LiveVoiceRoom opens
3. Speak symptoms in Hindi/Garhwali → STT transcribes → LangGraph triage evaluates
4. Receive voice response from Dr. Sanjeevani (Sarvam TTS)
5. If green/yellow: receive AYUSH remedy card + follow-up scheduling
6. If red: immediate 108 emergency escalation card shown

### Journey 2: ASHA Worker Field Visit
1. Login as ASHA → Redirect to `/asha` dashboard
2. View patient queue (offline-cached) with Red/Yellow/Green tier badges
3. Add new field encounter with vitals (SpO2, temp, pulse)
4. Sync all records when connectivity restores
5. Download referral slips as PDF

### Journey 3: Vision Screening
1. Navigate to Screening → Select modality (Anemia/Jaundice/Oral/Skin)
2. Grant camera permission or upload photo
3. Backend CV pipeline analyzes → Returns diagnostic overlay + clinical risk rating
4. Download FHIR-compatible report or print referral

### Journey 4: Wellness (Patient)
1. Navigate to Wellness Studio → Choose Yoga, Meditation, or Companion
2. For Yoga: camera pose tracking with MediaPipe → real-time feedback
3. For Meditation: select Pranayama pattern → animated breathing pacing
4. For Saathi: conversational companion in village dialect with folk stories

### Journey 5: Admin Control
1. Login as admin → Redirect to `/admin`
2. View system health, LLM provider status, triage distribution charts
3. Manage users (create ASHA workers, reset passwords)
4. Monitor audit trail and broadcast district health advisories

---

## 4. Existing Pages and Features

| Route | Page/Feature | Access | Description |
|---|---|---|---|
| `/` | Home | Public | Landing page with hero, services overview, triage simulator |
| `/login` | Login | Public | Credential login + OTP password reset |
| `/register` | Register | Public | Multi-step registration with OTP verification |
| `/about` | About | Public | Project mission, architecture overview |
| `/mitra` | Patient Dashboard | Patient/ASHA/Admin | Hub with tabs: Hub, Remedies, History, Facilities, First Aid |
| `/mitra/chat` | Clinical Chat | All roles | AI consultation with text/voice/vision modalities |
| `/mitra/screen` | Screening | All roles | CV-based anemia/jaundice/oral/skin diagnostics |
| `/mitra/wellness` | Wellness Studio | All roles | Yoga (pose tracking), Pranayama, Saathi companion, Dosha quiz |
| `/mitra/saathi` | Companion | All roles | Elder companion with folk stories and Tele-MANAS |
| `/asha` | ASHA Dashboard | ASHA/Admin | Patient queue, sync management, escalation cards |
| `/admin` | Admin Dashboard | Admin only | Tabs: Surveillance, System Config, Broadcast, Users, Audit |
| `/profile` | Profile | Authenticated | Personal settings, ABHA ID, language preferences |

**Components inventory (significant ones):**
- `LiveVoiceRoom.jsx` — Full voice conversation UI with 4-state orb
- `SanjeevaniOrb.jsx` — Animated state indicator (idle/listening/thinking/speaking/emergency)
- `StructuredBotMessage.jsx` — Rich markdown renderer for AI responses
- `EscalationCard.jsx` — Red-tier emergency card
- `RemedyCard.jsx` — AYUSH remedy display
- `MedicalVisionModal.jsx` — Camera-based CV scanning
- `NearbyFacilityFinder.jsx` — GPS-based PHC locator
- `TierDistributionChart.jsx` — Recharts-based triage visualization
- `SessionHistoryDrawer.jsx` — Consultation history slide-in drawer
- `AccessibilityBar.jsx` — Font size, language, high-contrast controls
- `MobileBottomNav.jsx` — Fixed bottom nav for mobile
- `FamilySelector.jsx` / `FamilyProfileSelector.jsx` — Family member switching
- `OnboardingModal.jsx` — First-time user guide
- `PhaseProgress.jsx` — Clinical consultation phase indicator

---

## 5. Frontend Architecture

```
frontend/
├── src/
│   ├── App.jsx              # Router + role-based route guards + lazy loading
│   ├── main.jsx             # React 19 DOM entry point
│   ├── index.css            # Global design system (CSS custom properties + Tailwind v4)
│   ├── App.css              # App-level animations
│   ├── api/                 # Axios HTTP clients (chat, voice, screening, auth, companion, reports)
│   ├── components/
│   │   ├── ui/              # Primitive design system components (Button, Card, Input, Badge)
│   │   └── [feature components]
│   ├── context/             # AuthContext, ThemeContext, LanguageContext
│   ├── lib/                 # Utilities, stores, offline engines
│   ├── pages/               # Route-level page components
│   └── store/               # (Zustand store files if present)
```

**Architecture patterns:**
- **React 19** with hooks throughout; no class components
- **React.lazy() + Suspense** for all page-level code splitting
- **Zustand** for global state (session, family profile stores)
- **TanStack Query** in dependency list but usage extent unclear — likely for server state
- **Axios** for all HTTP with proxy configuration via Vite
- **React Router v7** with nested protected routes
- **Context Providers**: Auth (JWT), Theme (light/dark/high-contrast), Language (hi/en/hinglish)
- **PWA**: vite-plugin-pwa with workbox for offline caching

---

## 6. Current UI Technology Stack

| Layer | Technology | Version |
|---|---|---|
| Framework | React | 19.2.8 |
| Build | Vite | 8.3.0 |
| Styling | Tailwind CSS | v4.3.3 |
| State (global) | Zustand | 5.0.16 |
| Server state | TanStack Query | 5.x |
| Animation | Framer Motion | 13.5.1 |
| Icons | Lucide React | 1.44.0 |
| Notifications | react-hot-toast | 2.6.0 |
| Charts | Recharts | 3.x |
| HTTP | Axios | 1.x |
| Routing | React Router DOM | 7.x |
| Vision | @mediapipe/tasks-vision | 1.0.1 |
| Offline storage | idb-keyval | 6.x |
| Confetti | canvas-confetti | 1.9.4 |
| PWA | vite-plugin-pwa | 1.3.0 |
| Error tracking | @sentry/react | 10.x |
| Fonts | Roboto, Roboto Serif, Noto Sans Devanagari (Google Fonts) |

**What is notably missing:**
- No headless component library (Radix UI, Headless UI) — accessibility of custom modals/dropdowns may be incomplete
- No form validation library (React Hook Form + Zod) — forms use raw `useState`
- No dedicated design token manager separate from CSS custom properties

---

## 7. Design Problems Discovered (Initial Scan)

### Critical
- **Inconsistent component abstraction**: The UI `components/ui/` folder has only 4 files (Button, Card, Input, Badge). Most UI patterns are hand-rolled inline in page files, creating massive duplication across 2,284-line Chat.jsx, 1,448-line PatientDashboard.jsx, and 2,694-line WellnessStudio.jsx.
- **Language mixing in UI copy**: Login page mixes Hindi (`"Home Par Wapas"`, `"Password bhool gaye?"`) with English (`"Sign In"`) inconsistently — neither fully Hindi nor fully English. OTP flow is entirely in Hinglish without systematic i18n.
- **Missing focus management in modals**: Password reset modal and other overlays lack proper focus trap and focus restoration on close.

### High
- **Extreme page complexity**: WellnessStudio.jsx is 2,694 lines. Chat.jsx is 2,284 lines. PatientDashboard.jsx is 1,448 lines. These monolithic components are unmanageable and hurt performance.
- **Tab navigation pattern inconsistency**: PatientDashboard uses local `activeTab` state with tabs. AdminDashboard uses URL params (`?tab=`). AshaDashboard has no tabs. No consistent pattern.
- **Bottom nav and top nav duplication**: Both Navbar and MobileBottomNav exist simultaneously on mobile with overlapping routes — cognitive overhead.
- **Home page info density**: The home page packs hero + 4 quick-access cards + wellness banner + trust metrics + 6 service cards + trust section + footer into one scroll. Too much content for the low-literacy rural target audience.
- **Accessibility bar clutters the navbar**: The AccessibilityBar component (font size, language toggle) is embedded inline in both the desktop navbar and the mobile drawer, making it feel like an afterthought rather than an accessible feature.

### Medium
- **Duplicate footer**: App.jsx renders a footer globally, AND Home.jsx renders its own footer — resulting in double footers on the homepage.
- **Hardcoded colors outside design tokens**: Home.jsx uses hardcoded Tailwind utility colors (`border-emerald-500/20`, `bg-sky-500/15`, `border-rose-500/20`) that bypass the design system entirely.
- **MountainRidge component on multiple pages**: The decorative mountain SVG appears on Home, Login, and Register but with different opacities and positioning — no consistent atmospheric layering strategy.
- **Orb size inconsistency**: SanjeevaniOrb appears at size=34 in Navbar, size=36 in Home hero simulator, size=54 in Login, size=60 in route loading fallback — no documented size scale.

### Low
- **Empty `src/store/` directory** may cause confusion for new contributors.
- **`App.css` is separate from `index.css`** but its content is unknown — potential for style conflicts.
- **Legacy redirect routes** (from `/patient/*` to `/mitra/*`) add unnecessary complexity.

---

## 8. Technical Constraints

1. **Target device reality**: Many users will access via entry-level Android smartphones (512MB RAM, slow CPU). The bundle must be lean.
2. **Multilingual text**: Devanagari script requires specific font loading (Noto Sans Devanagari), zero letter-spacing, and adequate line-height (1.6+). Cannot use letter-tracking utilities that break Devanagari.
3. **Offline-first requirement**: Core features must work without network connectivity. PWA, IndexedDB, and local triage fallback must be preserved.
4. **Accessibility mandate**: The user base includes mountain elders with potential visual impairments and low digital literacy. WCAG AA at minimum is not optional.
5. **Voice-first priority**: The microphone interaction and LiveVoiceRoom must remain the primary CTA — do not bury it under navigation complexity.
6. **Touch target minimum**: 48px minimum for all interactive elements due to elderly users and outdoor usage.
7. **No breaking changes to backend APIs**: All `/chat`, `/voice`, `/screen`, `/companion`, `/auth`, `/admin`, `/reports` endpoints must remain intact.
8. **Existing Framer Motion installation**: Can be leveraged without adding GSAP.
9. **Tailwind CSS v4**: Uses the new `@theme` directive and CSS custom properties approach — not the traditional `tailwind.config.js` approach. This is a newer API that must be respected.
10. **React 19**: Can use new React 19 features (Actions, useFormStatus, etc.) if appropriate.
