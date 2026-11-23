# Redesign Blueprint — Sanjeevani 2.0

> **Document status:** Phase 5 — Page-by-Page Redesign Plan  
> **Important:** This is a blueprint only. No code changes are made in this document.

---

## Page 1: Home (`/`)

### Current Problems
- Information overload: 10+ distinct UI elements above the fold
- Hardcoded Tailwind colors on service cards that bypass brand palette
- Duplicate footer (global + page-level)
- Onboarding modal disabled — zero first-time user guidance
- Interactive triage simulator is confusing for first-time visitors unfamiliar with MTS
- Mountain ridge decoration is barely visible at `opacity-20`

### Redesigned Layout

```
┌─────────────────────────────────────────────────────┐
│ [Navbar — sticky]                                    │
├─────────────────────────────────────────────────────┤
│                                                      │
│  HERO SECTION (full viewport height on mobile)       │
│  ─────────────────────────────────────────────────  │
│  [Institutional badge — 1 line]                     │
│  [H1 — large, Devanagari primary]                   │
│  [H2 — English subtitle, smaller]                   │
│  [Description — 2 lines max]                         │
│  [2 CTAs: Voice (primary) + Chat (secondary)]       │
│  [Trust strip: 3 metrics]                           │
│                                                      │
│  [Right column — Live Consultation Orb]              │
│  (Large orb with state text + language selector)     │
│                                                      │
├─────────────────────────────────────────────────────┤
│  FOUR SERVICES (2×2 on mobile, 4×1 on desktop)     │
│  Each: icon + name + description + action           │
├─────────────────────────────────────────────────────┤
│  TRUST & SAFETY SECTION                             │
│  (Distinct background, 3 trust pillars)             │
├─────────────────────────────────────────────────────┤
│  [Global Footer — from App.jsx only]                │
└─────────────────────────────────────────────────────┘
```

### Visual Hierarchy Changes
- H1 at display size (clamp 2rem → 3rem) for the Devanagari headline
- Remove triage simulator from homepage — it's a technical demo, not a user need
- Replace with a large, animated voice consultation orb that invites interaction
- Service cards use brand palette tokens, not hardcoded Tailwind colors

### Navigation Changes
- Remove Home.jsx footer — use only the global App.jsx footer
- Add "Learn how it works" anchor link on CTA area

### Component Changes
- **Replace triage simulator** with an oversized SanjeevaniOrb (80px) with a text prompt: "Tap to speak your symptoms"
- **Language selector** prominently placed below the orb (HI / EN toggle)
- **Service cards**: use `--color-forest-light` background consistently — no Tailwind default palette

### Interaction Changes
- Voice consultation CTA opens LiveVoiceRoom as full-screen overlay
- Chat CTA navigates to `/login` for unauthenticated users with the destination pre-set

### Responsive Behavior
- Mobile: single column, orb centered, full viewport height hero
- Tablet: 2-column hero (text left, orb right)
- Desktop: same 2-column with wider max-width

### Animation Opportunities
- Orb breathes gently on page load in idle state
- Service card icons scale slightly on hover
- Hero text fades in on page load (300ms stagger)

### Accessibility Improvements
- Enable `OnboardingModal` with progressive steps for first-time visitors
- Language selector uses `<select>` with proper `aria-label`
- All service card links have descriptive `aria-label`

### Why It's Better
- Reduces cognitive load from 15+ elements to 5 key elements
- Voice CTA is immediately discoverable and inviting
- Brand consistency restored by removing hardcoded colors

---

## Page 2: Login (`/login`)

### Current Problems
- 3-language mixing without systematic i18n
- No inline field validation — only toast errors
- Password reset modal lacks focus trap
- Back link says "Home Par Wapas" (Hinglish) inconsistently with the rest of the form

### Redesigned Layout

```
┌─────────────────────────────────────────────────────┐
│ [Navbar]                                             │
├─────────────────────────────────────────────────────┤
│                                                      │
│  [Centered, max-w-md]                               │
│                                                      │
│  [← Back to Home]                                   │
│                                                      │
│  ┌─────────────────────────────────────────────┐    │
│  │  [SanjeevaniOrb — idle, 54px]               │    │
│  │  [H1: "Sanjeevani में प्रवेश करें / Sign In"]│    │
│  │  [Subtitle]                                  │    │
│  │                                              │    │
│  │  [1-Click Demo Fill — Mitra/ASHA/Admin]     │    │
│  │                                              │    │
│  │  [Username/Phone field + voice help button]  │    │
│  │  [Inline error state]                        │    │
│  │  [Password field + show/hide + voice help]  │    │
│  │  [Inline error state]                        │    │
│  │  [Forgot password? — right aligned]          │    │
│  │                                              │    │
│  │  [Sign In button — full width]               │    │
│  │                                              │    │
│  │  [Divider: "या / or"]                        │    │
│  │  [Register link]                             │    │
│  └─────────────────────────────────────────────┘    │
│                                                      │
└─────────────────────────────────────────────────────┘
```

### Critical UX Changes
- **Apply `l()` i18n to ALL copy** — zero hardcoded Hinglish strings
- **Inline error messages** below each field with `role="alert"` and `aria-describedby`
- **Focus trap in password reset modal** using `useRef` + `useEffect` to manage focus cycle
- **Return focus** to "Forgot password?" button when modal closes
- **OTP input**: Replace `type="text"` with 6 individual `type="tel"` digit boxes for tactile UTP entry

### Demo Credentials Box
- Keep the 3-button quick-fill — it's genuinely useful for evaluators
- Restyle using brand tokens: forest green for Mitra, gold for ASHA, indigo for Admin

### Responsive Behavior
- Mobile: same single-column, vertically centered
- Remove MountainRidge decoration on mobile to reduce paint cost

---

## Page 3: Register (`/register`)

### Current Problems
- 11 form fields with no progressive disclosure
- No validation library — raw useState for all fields
- OTP input uses generic text input
- Form is 625 lines — complex multi-step flow in one file

### Redesigned Layout — Multi-Step Flow

```
Step 1: Identity        → Name + Village + District
Step 2: Contact         → Phone (OTP verification) + Email (optional)
Step 3: Account         → Username + Password
Step 4: Confirmation    → Review + Submit
```

Each step shows a **step progress indicator** (1 of 4 dots or numbered steps).

### Component Changes
- Use `React Hook Form` for form management (see tools document)
- Use `Zod` for schema validation
- Inline validation on blur (not on submit)
- OTP input: 6 individual digit boxes
- Username field: debounced availability check with green checkmark or red X indicator

---

## Page 4: Patient Dashboard (`/mitra`)

### Current Problems
- No URL-based tab state → broken back navigation
- 1,448 lines in one component
- 5 tabs with complex logic all loaded eagerly
- History tab and Chat page SessionHistoryDrawer are desynchronized

### Redesigned Layout

```
┌──────────────────────────────────────────────────────┐
│  [Navbar]                                             │
├──────────────────────────────────────────────────────┤
│  [Greeting: "Namaste, {name}!" + date]               │
│  [Family member selector — compact chip row]         │
├──────────────────────────────────────────────────────┤
│  [Tab Bar — URL-based]                               │
│  Hub | Remedies | History | Facilities | First Aid   │
├──────────────────────────────────────────────────────┤
│                                                      │
│  [Tab content — lazy loaded per tab]                │
│                                                      │
└──────────────────────────────────────────────────────┘
```

### Hub Tab (Default)
```
Row 1: 4 quick-action cards (Consult, Screen, Wellness, Saathi)
Row 2: Today's Remedies (top 3, with take/snooze actions)
Row 3: Recent Consultation (last session card)
Row 4: District Health Advisory (if present)
```

### Technical Changes
- Replace `activeTab` state with `useSearchParams` for URL-based tabs
- Split each tab into its own sub-component (`PatientHubTab.jsx`, `PatientRemediesTab.jsx`, etc.)
- Lazy-load tab content with `React.lazy()` and `<Suspense>`
- Synchronize consultation history with Chat page via shared Zustand store

---

## Page 5: Clinical Chat (`/mitra/chat`)

### Current Problems
- 2,284 lines in one component — the largest single responsibility violation
- 15+ features exposed simultaneously to elderly rural users
- Session history sidebar is always either fully open (desktop) or fully hidden (mobile) with no middle ground

### Redesigned Layout

```
┌──────────────────────────────────────────────────────┐
│  [Chat Header — compact]                             │
│  [← Back] [Dr. Sanjeevani + AI badge] [⋮ Options]  │
│  [Phase progress indicator — GREETING/INTAKE/etc.]  │
├──────────────────────────────────────────────────────┤
│                                                      │
│  [Message Thread — scrollable]                      │
│  Bot bubbles: left-aligned, --color-surface          │
│  User bubbles: right-aligned, --color-forest         │
│                                                      │
├──────────────────────────────────────────────────────┤
│  [Quick symptom chips — only on empty/greeting state]│
├──────────────────────────────────────────────────────┤
│  [Input Bar]                                         │
│  [🎤 Voice] [Text Input] [📷 Camera] [Send]         │
└──────────────────────────────────────────────────────┘
```

### Progressive Disclosure
- **Advanced features** (voice provider switcher, family selector, comorbidity selector) move to a `⋮` options sheet accessible from the header
- **Session history** becomes a slide-in drawer triggered by a "History" icon in header
- **Jan Aushadhi, QR, referral** features remain accessible but are not in primary view

### Component Splits (from 2284 lines → ~400 lines each)
- `ChatHeader.jsx` — header + phase indicator
- `MessageThread.jsx` — message rendering
- `ChatInputBar.jsx` — text + voice + camera inputs
- `ChatSidebar.jsx` — session history drawer
- `ChatOptionsSheet.jsx` — advanced settings sheet
- `Chat.jsx` — composition root (< 200 lines)

---

## Page 6: Vision Screening (`/mitra/screen`)

### Current Problems
- Multi-step process has no clear visual progress indication beyond button state
- Result display is functional but lacks a clear severity communication hierarchy

### Redesigned Layout

```
┌──────────────────────────────────────────────────────┐
│  [Screening Type Tabs: Anemia | Jaundice | Oral | Skin] │
├──────────────────────────────────────────────────────┤
│                                                      │
│  [Step Indicator: 1. Capture → 2. Analyze → 3. Result]│
│                                                      │
│  Step 1 (Capture):                                  │
│    [Illustrated guide for photo capture]            │
│    [Camera button (primary)] [Upload (secondary)]   │
│    [Camera preview — full-width on mobile]          │
│                                                      │
│  Step 3 (Result):                                   │
│    [Result tier badge — prominent, colored]         │
│    [Annotated image — before/after toggle]          │
│    [Clinical metrics — readable cards]              │
│    [Download FHIR Report] [Refer to PHC]            │
│                                                      │
└──────────────────────────────────────────────────────┘
```

### Visual Hierarchy for Results
- Severity badge: LARGE (h2 size), color-coded (green/yellow/red)
- Metric cards: clean 2-column grid with single value per card
- Clinical note: smaller body text below metrics

---

## Page 7: Wellness Studio (`/mitra/wellness`)

### Current Problems
- 2,694 lines — the largest component in the codebase
- Yoga, Meditation, Companion, and Dosha Quiz are entirely different experiences jammed together

### Redesigned Layout — Split into sub-routes

```
/mitra/wellness               → Wellness Hub (tab selector)
/mitra/wellness/yoga          → Yoga Asana Teacher
/mitra/wellness/dhyan         → Meditation & Pranayama
/mitra/wellness/saathi        → Elder Companion
/mitra/wellness/dosha         → Dosha Quiz
```

### Wellness Hub
```
4 large illustrated cards:
- 🧘 Yogashala (Yoga Teacher)
- 🌬️ Dhyan Guru (Meditation)
- 🤝 Sanjeevani Saathi (Companion)
- 🌿 Prakriti Quiz (Dosha)
```

### Component Splits
- `WellnessHub.jsx` — navigation hub
- `YogaTeacher.jsx` — asana guide with MediaPipe (extracted from WellnessStudio)
- `MeditationTeacher.jsx` — pranayama pacing
- `CompanionPage.jsx` — elder companion chat
- `DoshaQuiz.jsx` — tri-dosha questionnaire

---

## Page 8: ASHA Dashboard (`/asha`)

### Current Problems
- Flat, unstructured long-scroll page at 915 lines
- No clear primary action hierarchy — alerts, queue, follow-up, sync all compete equally

### Redesigned Layout

```
┌──────────────────────────────────────────────────────┐
│  [Header: "Field Portal" + sync status chip]        │
│  [Tab Bar: Queue | Follow-Up | Alerts | Reports]    │
├──────────────────────────────────────────────────────┤
│  [Search + Filter bar]                              │
├──────────────────────────────────────────────────────┤
│  [Patient Queue Cards]                              │
│  Priority: Red → Yellow → Green                     │
│  Each card: Name + Village + Vitals + Tier badge    │
│  Swipe to follow-up / dismiss                       │
├──────────────────────────────────────────────────────┤
│  [FAB: + Add Patient]                               │
└──────────────────────────────────────────────────────┘
```

### Key UX Improvements
- **Red-tier patients always at top** regardless of entry order
- **FAB (Floating Action Button)** for adding new patient encounter
- **Tab-based architecture** with URL params for navigation
- **Swipe actions** on patient cards for quick follow-up marking

---

## Page 9: Admin Dashboard (`/admin`)

### Current Problems
- Mobile sidebar hamburger creates a third navigation paradigm
- Tabs use URL params (good) but mobile rendering is inconsistent

### Redesigned Layout

```
Desktop:
┌──────────────────────────────────────────────────────┐
│ [Left Sidebar — fixed, 240px]  │  [Main content area]│
│ Surveillance                   │                     │
│ System Config                  │                     │
│ Broadcast                      │                     │
│ Users                          │                     │
│ Audit Trail                    │                     │
│ [User card at bottom]          │                     │
└──────────────────────────────────────────────────────┘

Mobile:
┌──────────────────────────────────────────────────────┐
│ [Horizontal scrollable tab bar]                      │
│ 📡Surv | ⚙️Config | 📢Broad | 👥Users | 📋Audit     │
├──────────────────────────────────────────────────────┤
│ [Active tab content]                                 │
└──────────────────────────────────────────────────────┘
```

---

## Page 10: Profile (`/profile`)

### Current Design (Unknown detail — needs deeper inspection)
Based on the route structure and feature set, the profile page likely handles:
- Personal details editing (name, village, phone)
- ABHA ID management
- Language/accessibility preferences
- Health conditions (comorbidities)
- Password change

### Redesigned Layout

```
[Profile Header — avatar initial + name + role badge]
[Section: Personal Details]
  Name, Village, Phone, Email (all editable inline)
[Section: Health Profile]
  Known conditions chips (interactive toggle)
  ABHA ID field
[Section: Preferences]
  Language (HI/EN toggle)
  Text size slider
  High-contrast toggle
  Dark mode toggle
[Section: Account Security]
  Change password button → modal
[Section: Danger Zone]
  Delete account (destructive, requires confirmation)
```

---

## Component Redesigns

### SanjeevaniOrb — Enhanced
- Add subtle text label alongside orb in voice sessions: "Waiting… / Listening… / Thinking… / Speaking…"
- Add `aria-label` dynamically: `aria-label={currentStateLabel}`
- Increase size on voice consultation pages (100px → 120px)

### MobileBottomNav — Simplified
- Reduce to exactly **4 items max** on mobile: Home, Consult, Wellness, 108 SOS
- 108 SOS button: visually distinct (emergency red pill, not square icon)
- Remove redundant items — the top nav (mobile drawer) handles the extras

### Navbar — Cleaned Up
- **Remove AccessibilityBar from navbar** — move to dedicated Settings page
- Keep: Logo, Nav pills (desktop), 108 SOS, Theme toggle, User pill, Mobile hamburger
- Language toggle: Move to a prominent position on mobile (top of hamburger menu)

### OnboardingModal — Enabled & Redesigned
- Enable by default for first-time unauthenticated visitors
- 3 screens max: "What is Sanjeevani?" → "How to consult?" → "Emergency: Call 108"
- Each screen: large illustration/icon + 1 sentence + Next/Skip button
- Track completion in localStorage so it only shows once
