# Sanjeevani 2.0 — Implementation Roadmap

> **Document type:** Phase 7 of 8 — Implementation Roadmap  
> **Date:** November 2025  
> **Status:** Audit-phase planning document. No code has been changed yet.  
> **Scope:** Complete redesign implementation across 7 sequential phases.

---

## Overview

This roadmap translates the UI/UX audit findings and design system specification into a concrete, sequenced implementation plan. Each phase is self-contained: it can be shipped, reviewed, and tested before the next phase begins.

**Total estimated effort:** 6–10 weeks (solo developer, part-time)  
**Risk level:** Medium. The existing codebase is well-structured; most changes are surgical additions, not rewrites.  
**Branching strategy:** Each phase should be developed in its own Git branch and merged to `main` only after QA passes.

---

## Priority Framework

| Priority | Meaning |
|---|---|
| P0 — Critical | Broken functionality or severe accessibility violation. Must fix before any other work. |
| P1 — High | Significant usability regression or brand inconsistency. Fix in first sprint. |
| P2 — Medium | Meaningful UX improvement. Fix after P0/P1 are clear. |
| P3 — Low | Polish, animation, edge-case refinement. Fix last. |

---

## Phase A — Foundation (Week 1)

**Goal:** Establish a clean token-based, accessible foundation. Every change here makes all subsequent phases cleaner.

### A1 — Enforce Design Token Usage Across Home.jsx

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/pages/Home.jsx` |
| **Problem** | Service cards use hardcoded Tailwind palette colors: `border-emerald-500/20`, `bg-sky-500/15`, `border-purple-500/20`, `text-rose-400`, etc. This creates inconsistency when theme switches and breaks dark mode. |
| **Fix** | Replace every hardcoded palette color with the brand CSS custom properties already defined in `index.css`: `--color-sage`, `--color-forest`, `--color-warm-indigo`, `--color-gold-warm`, `--color-surface`, etc. |
| **Implementation notes** | Search for all Tailwind class names containing palette color names (emerald, sky, purple, rose, teal, amber, cyan) in Home.jsx and convert each to an equivalent `var(--color-*)` inline style or a Tailwind arbitrary value using the CSS variable. |
| **Expected result** | Home page colors respond correctly to theme toggle; no hardcoded palette colors remain. |
| **Risks** | Low. Colors may shift slightly — QA against design-system.md color table. |
| **Test** | Toggle light/dark/high-contrast; all card borders and icon backgrounds change correctly. |

---

### A2 — Fix Sub-Minimum Font Sizes

| Field | Detail |
|---|---|
| **Priority** | P0 |
| **Affected files** | `frontend/src/pages/Home.jsx`, `frontend/src/components/Navbar.jsx`, `frontend/src/components/MobileBottomNav.jsx`, `frontend/src/pages/Chat.jsx` |
| **Problem** | `text-[10px]` and `text-[9px]` are used for labels, mobile nav labels, and status text. These violate WCAG 1.4.4 and are unreadable on low-DPI screens. |
| **Fix** | Replace every `text-[10px]` with `text-xs` (12px) and every `text-[9px]` with `text-xs`. Adjust surrounding spacing if needed. For mobile nav labels specifically, increase bottom nav height from current size to accommodate `text-xs`. |
| **Implementation notes** | Run a codebase-wide search: `grep -r "text-\[9px\]\|text-\[10px\]" frontend/src/` |
| **Expected result** | All visible text is ≥ 12px. WCAG 1.4.4 satisfied. |
| **Risks** | Low. Labels may require micro layout adjustments. |
| **Test** | Browser zoom at 100%; all text remains legible. |

---

### A3 — Add Focus-Visible Rings to Global CSS Button Classes

| Field | Detail |
|---|---|
| **Priority** | P0 |
| **Affected files** | `frontend/src/index.css` |
| **Problem** | The `.btn-primary`, `.btn-secondary`, `.btn-ghost`, and `.btn-outline` CSS classes in `index.css` do not define `:focus-visible` outlines. Keyboard users cannot see which element is focused. This is a WCAG 2.4.7 violation. |
| **Fix** | Add to each button class in `index.css`: |

```css
.btn-primary:focus-visible,
.btn-secondary:focus-visible,
.btn-ghost:focus-visible,
.btn-outline:focus-visible {
  outline: 2px solid var(--color-sage);
  outline-offset: 2px;
}
```

> [!IMPORTANT]
> Use `:focus-visible` (not `:focus`) to avoid showing the ring on mouse click. The existing `focus:outline-none` Tailwind utilities in JSX must be audited — many should be replaced with `focus-visible:ring-2 focus-visible:ring-[var(--color-sage)]`.

| **Expected result** | Keyboard navigation shows clear focus ring on all interactive elements. |
| **Risks** | Low. |
| **Test** | Tab through Home, Login, Chat pages using only keyboard. |

---

### A4 — Mark Decorative SanjeevaniOrb as aria-hidden

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/components/SanjeevaniOrb.jsx`, all pages that render `<SanjeevaniOrb>` |
| **Problem** | The animated orb SVG is a purely decorative element. Without `aria-hidden="true"`, screen readers attempt to announce it, producing noise. |
| **Fix** | Add `aria-hidden="true"` and `role="presentation"` to the root element of `SanjeevaniOrb.jsx`. Also add `focusable="false"` to any internal `<svg>` elements. |
| **Expected result** | Screen readers skip the orb entirely. |
| **Risks** | None. |
| **Test** | Run axe-core scan; no "Elements must have discernible text" violations on the orb. |

---

### A5 — Add `prefers-reduced-motion` Guard to All Framer Motion Animations

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/index.css`, any component using `motion.*` from Framer Motion |
| **Problem** | The CSS file has a `@media (prefers-reduced-motion: reduce)` block but it only targets CSS transitions/animations, not Framer Motion programmatic animations. Users who have enabled reduced motion in their OS settings still see all Framer Motion animations play. |
| **Fix** | Use Framer Motion's `useReducedMotion()` hook in a central location (e.g., a wrapper or the App component) and pass a reduced variant to all animated components, OR configure Framer Motion globally: |

```jsx
// In App.jsx or a MotionConfig wrapper:
import { MotionConfig } from 'framer-motion';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

<MotionConfig reducedMotion="user">
  {/* entire app */}
</MotionConfig>
```

| **Expected result** | Users with reduced-motion OS preference see instant transitions instead of animated ones. |
| **Risks** | Low. Framer Motion's `reducedMotion="user"` is built-in and well-tested. |
| **Test** | Enable reduced motion in OS; verify no animations play. |

---

## Phase B — Core Layout (Week 1–2)

**Goal:** Fix the navigation architecture and global layout problems that affect every page.

### B1 — Consolidate Mobile Navigation

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/components/Navbar.jsx`, `frontend/src/components/MobileBottomNav.jsx`, `frontend/src/App.jsx` |
| **Problem** | On mobile, users see: (1) a top hamburger menu in Navbar that opens a slide-out drawer, AND (2) a bottom navigation bar from MobileBottomNav. The two menus contain different items and compete for the user's attention. This is a confusing dual-navigation anti-pattern. |
| **Fix** | Make the bottom navigation bar the sole mobile navigation. Simplify it to 5 items max: Home, Consult, SOS, Health, Menu. The top Navbar on mobile should collapse to only the logo + a user avatar/profile button on the right (no hamburger). Move the drawer contents (language switcher, theme toggle, AccessibilityBar, logout) into a dedicated Settings page. |
| **Implementation notes** | The 108 SOS button must remain permanently visible in the bottom nav center position. It should be the largest touch target (60px × 60px minimum) with a red background and white icon, elevated above the bar. |
| **Expected result** | Single, clear mobile navigation. No dual-navigation confusion. |
| **Risks** | Medium. Users who rely on the hamburger drawer need features to be discoverable in their new location (Settings page). |
| **Test** | At 375px viewport, verify bottom nav visible, top hamburger gone, all features reachable within 2 taps. |

---

### B2 — Remove Duplicate Footer from Home.jsx

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/pages/Home.jsx`, `frontend/src/App.jsx` |
| **Problem** | Home.jsx renders its own footer component while App.jsx renders a global footer below all routes. On the Home page, two footers appear stacked. |
| **Fix** | Remove the page-level footer from `Home.jsx`. The global footer in `App.jsx` is sufficient. If the Home page footer has unique content (e.g., emergency numbers, mission statement), merge that content into the global footer. |
| **Expected result** | Home page has exactly one footer. |
| **Risks** | Low. Confirm global footer contains all needed content before removing. |
| **Test** | Scroll to bottom of Home page; exactly one footer visible. |

---

### B3 — Fix Language Mixing in Login.jsx

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/pages/Login.jsx` |
| **Problem** | Login.jsx renders static Hindi strings (`"स्वास्थ्य सेवा"`), English strings (`"Select your role"`), and Hinglish mixed strings without passing them through the `l()` localization function. When the user switches to English, Hindi strings remain untranslated. |
| **Fix** | Wrap every user-visible string in Login.jsx with the `l()` function. Add English and Hindi translation keys for all strings. Verify that all 3 role labels (Patient/Mitra, ASHA Worker, Admin) are translated. |
| **Implementation notes** | Check `frontend/src/utils/language.js` or `LanguageContext.jsx` for the translation key format. Add missing keys if they don't exist. |
| **Expected result** | Login page fully translates when language is switched. No static Hindi strings visible in English mode. |
| **Risks** | Low. |
| **Test** | Switch language to English on Login page; verify all text is in English. |

---

### B4 — Move AccessibilityBar to Settings Page

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/components/Navbar.jsx`, `frontend/src/components/AccessibilityBar.jsx`, new Settings page |
| **Problem** | AccessibilityBar is embedded inside the Navbar, making the Navbar tall and cluttered. Accessibility settings are rarely changed per session and belong in a persistent Settings location. |
| **Fix** | Remove AccessibilityBar from Navbar. Create a Settings page (or expand the existing Profile page) with an Accessibility section containing: font size controls, high-contrast toggle, reduced motion toggle, language selection. |
| **Expected result** | Navbar is clean and focused. Accessibility preferences are always findable in a predictable location. |
| **Risks** | Medium. Discoverability: users who relied on the Navbar location won't know where it went. Add a prominent "Accessibility" link in the user menu. |
| **Test** | Find and change font size within 2 taps from any page. |

---

### B5 — Remove Legacy Redirect Routes from App.jsx

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/App.jsx` |
| **Problem** | App.jsx contains 11 legacy redirect routes (`/patient/*` → `/mitra/*`, `/health-worker/*` → `/asha/*`, etc.). These inflate the route table and create maintenance confusion. |
| **Fix** | Confirm no external links or bookmarks rely on legacy URLs (check README, backend CORS config, any marketing links). Then remove all legacy redirect routes. If any must be preserved for backward compatibility, add a comment explaining why. |
| **Expected result** | App.jsx route table is clean. Only active routes remain. |
| **Risks** | Low if internal only. Medium if external links exist. |
| **Test** | Navigate to `/patient/dashboard` — should 404, not redirect. |

---

## Phase C — Core Pages (Week 2–3)

**Goal:** Fix the most-used pages for the most-common user journeys.

### C1 — Fix PatientDashboard Tab URL State

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/pages/PatientDashboard.jsx` |
| **Problem** | The PatientDashboard uses `useState` for the active tab. When the user navigates away and returns, the tab resets to default. The browser Back button doesn't restore the previous tab. Sharing a URL to a specific tab is impossible. |
| **Fix** | Replace `useState` with `useSearchParams` from React Router DOM: |

```jsx
const [searchParams, setSearchParams] = useSearchParams();
const activeTab = searchParams.get('tab') || 'overview';
const setActiveTab = (tab) => setSearchParams({ tab });
```

| **Expected result** | Tab state is preserved in URL. Browser Back/Forward works correctly per tab. Tabs can be deep-linked. |
| **Risks** | Low. Standard React Router pattern. |
| **Test** | Switch to "Health Records" tab; navigate away; press Back; confirm "Health Records" tab is active. |

---

### C2 — Enable and Improve OnboardingModal

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/pages/Home.jsx` (or wherever `OnboardingModal` is imported), `frontend/src/components/OnboardingModal.jsx` |
| **Problem** | `OnboardingModal` is initialized with `useState(false)` — it never shows. First-time users receive zero guidance on how to use the app. |
| **Fix** | Change the initial state to `true` for first-time users. Use `localStorage` or the user's profile data to detect first-time vs. returning users: |

```jsx
const [showOnboarding, setShowOnboarding] = useState(() => {
  return !localStorage.getItem('sanjeevani_onboarding_complete');
});

const handleOnboardingComplete = () => {
  localStorage.setItem('sanjeevani_onboarding_complete', 'true');
  setShowOnboarding(false);
};
```

Additionally, improve the OnboardingModal content:
- Step 1: Welcome + language selection.
- Step 2: Role explanation (Patient/ASHA/Admin with icon+description).
- Step 3: How to start a voice consultation.
- Step 4: How to reach emergency SOS.

Add a "Skip" button and a "Show this again" option in Settings.

| **Expected result** | First-time users are guided through the app. Returning users are not interrupted. |
| **Risks** | Low. LocalStorage is available even offline. |
| **Test** | Clear localStorage; reload; verify modal appears. Complete modal; reload; verify modal does not appear. |

---

### C3 — Split Chat.jsx into Sub-Components

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/pages/Chat.jsx` (2,284 lines), new component files |
| **Problem** | Chat.jsx is a 2,284-line monolithic file. This makes it unmaintainable, causes slow re-renders, and makes it impossible to test individual features. |
| **Fix** | Extract the following into separate component files: |

```
frontend/src/components/chat/
  ChatMessageList.jsx       — Renders message history
  ChatMessageBubble.jsx     — Renders individual message bubble
  ChatInputBar.jsx          — Text input + voice input controls
  ChatVoiceControls.jsx     — Mic button, recording indicator, waveform
  ChatSidebar.jsx           — Session history, settings panel
  ChatHeader.jsx            — Title, model selector, options menu
  useChatSession.js         — Custom hook: session state, message send logic
  useChatVoice.js           — Custom hook: voice recording, transcription
```

| **Implementation notes** | Use React.memo on `ChatMessageBubble` since the list can grow long. Keep `Chat.jsx` as the page-level orchestrator that imports and composes the sub-components. |
| **Expected result** | Chat.jsx is ≤ 200 lines. Each sub-component has a single responsibility. |
| **Risks** | Medium. This is the most complex refactor. Test voice consultation flow thoroughly after. |
| **Test** | Full voice consultation flow: start session → speak → receive AI response → end session. |

---

### C4 — Fix Service Card Hover States on Home.jsx

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/pages/Home.jsx` |
| **Problem** | Service cards have hover effects but no visual affordance (no cursor change, no transition on the card border) that communicates they are clickable. |
| **Fix** | Add to each service card: `cursor-pointer`, `transition-all duration-200`, and a hover border color shift from the current subtle token to a more visible one. Add a Framer Motion `whileHover={{ scale: 1.02 }}` with a `MotionConfig reducedMotion="user"` guard. |
| **Expected result** | Cards clearly communicate interactivity. Hover reveals a crisp border pulse. |
| **Risks** | Low. |
| **Test** | Hover each card; cursor changes; border intensifies. |

---

## Phase D — Secondary Pages (Week 3–4)

**Goal:** Bring secondary pages up to the same quality as core pages.

### D1 — Register.jsx: Multi-Step Form with Validation

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/pages/Register.jsx` |
| **Problem** | Registration form is a single long page with no validation feedback until submission. No progress indicator. No inline errors. No ASHA Worker-specific fields shown conditionally. |
| **Fix** | Implement multi-step form using React Hook Form + Zod: |

**Step 1 — Role Selection:** Patient / ASHA Worker / Admin. Large, visually distinct role cards.

**Step 2 — Personal Info:** Name (required), Phone (required, E.164 format), Language preference (dropdown). Show Devanagari name field if Hindi selected.

**Step 3 — Role-Specific Fields:** Patient: village/district. ASHA: worker ID, district, supervisor name. Admin: organization.

**Step 4 — Account Setup:** Password + confirm password. Password strength indicator.

**Step 5 — Review + Submit.**

Zod schema per step with `.superRefine()` for cross-field rules. Inline error messages below each field using `aria-describedby`. Progress bar at top showing 1 of 5.

| **Expected result** | Registration is clear, validates inline, and doesn't overwhelm users. |
| **Risks** | Medium. Must integrate with existing registration API endpoint. |
| **Test** | Submit step 1 without selection; verify inline error. Submit wrong phone format; verify inline error. Complete full registration flow. |

---

### D2 — AshaDashboard: Add Tab Structure and URL State

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/pages/AshaDashboard.jsx` |
| **Problem** | ASHA dashboard shows all content in a vertical scroll without clear section separation. High-priority items (patients needing follow-up) are buried below stats. |
| **Fix** | Restructure with tabs: |

- **Overview** (default): KPI cards (patients tracked, consultations today, referrals pending), priority action list (patients needing urgent attention, overdue follow-ups).
- **My Patients:** Patient list with search/filter, status badges (stable/follow-up needed/referred).
- **Schedule:** Upcoming visits, completed visits log.
- **Reports:** Monthly summary, referral tracking.

Use `useSearchParams` for tab state. Use Framer Motion AnimatePresence for tab content transitions.

| **Expected result** | ASHA workers see their most important information immediately. Navigation is predictable. |
| **Risks** | Low. Structural change only; data fetching logic unchanged. |
| **Test** | Log in as ASHA worker; verify priority patients are visible on Overview without scrolling. |

---

### D3 — WellnessStudio.jsx: Split into Sub-Routes

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/pages/WellnessStudio.jsx` (2,694 lines), `frontend/src/App.jsx` |
| **Problem** | WellnessStudio.jsx is a 2,694-line monolith. It contains yoga, meditation, breathing exercises, and mental wellness content in a single component. This prevents lazy loading and makes individual sections untestable. |
| **Fix** | Split into sub-routes: |

```
/wellness                 → WellnessStudio.jsx (layout + tab nav)
/wellness/yoga            → WellnessYoga.jsx
/wellness/meditation      → WellnessMeditation.jsx
/wellness/breathing       → WellnessBreathing.jsx
/wellness/mental          → WellnessMental.jsx
```

Each sub-route is lazy loaded with `React.lazy()` + `<Suspense>`. Add `<Outlet>` to the WellnessStudio layout component.

| **Expected result** | WellnessStudio layout is ≤ 150 lines. Each section loads on demand. Bundle size reduced. |
| **Risks** | Medium. Must update all internal navigation links within WellnessStudio. |
| **Test** | Each sub-route loads independently. Direct navigation to `/wellness/yoga` works. |

---

### D4 — AdminDashboard: Improve Data Table UX

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/pages/AdminDashboard.jsx` |
| **Problem** | Admin data tables are unsorted, unfiltered, and have no pagination. On small screens, tables overflow horizontally without affordance. |
| **Fix** | Add to all data tables: sortable column headers (click to sort ascending/descending with sort direction indicator), search/filter input above the table, pagination (10 rows per page default, configurable), horizontal scroll container on mobile with `overflow-x-auto` and a visual fade-out on the right edge to indicate scrollability. |
| **Expected result** | Admin can find any record quickly. Tables don't overflow on mobile. |
| **Risks** | Low. |
| **Test** | At 375px: table is scrollable, fade indicator visible. Sort by name column; rows reorder correctly. |

---

## Phase E — Interactions & Animation (Week 4–5)

**Goal:** Add the motion design system defined in design-system.md.

### E1 — Add AnimatePresence to All Modals and Drawers

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | `frontend/src/components/ConfirmModal.jsx`, `frontend/src/components/SessionHistoryDrawer.jsx`, `frontend/src/components/MedicalVisionModal.jsx`, any other modal/drawer components |
| **Problem** | Modals and drawers appear/disappear instantly with no transition, making the UI feel abrupt and cheap. |
| **Fix** | Wrap each modal's conditional render with Framer Motion `<AnimatePresence>`. Add entry/exit variants: |

```jsx
// Modal entry/exit
const modalVariants = {
  hidden: { opacity: 0, scale: 0.95, y: 10 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
  exit: { opacity: 0, scale: 0.95, y: 10, transition: { duration: 0.15 } }
};

// Drawer entry/exit (from bottom on mobile, from right on desktop)
const drawerVariants = {
  hidden: { x: '100%' },
  visible: { x: 0, transition: { duration: 0.3, ease: [0.32, 0.72, 0, 1] } },
  exit: { x: '100%', transition: { duration: 0.25 } }
};
```

| **Expected result** | Modals fade+scale in/out. Drawers slide in/out. Transitions feel polished. |
| **Risks** | Low. Must ensure `AnimatePresence` wraps the conditional render, not the motion component. |
| **Test** | Open and close each modal/drawer; transitions play smoothly. With reduced motion enabled, transitions are instant. |

---

### E2 — Standardize Loading States with SkeletonLoader

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Affected files** | All dashboard pages, Chat.jsx, PatientDashboard.jsx |
| **Problem** | Some components show a spinner, some show "Loading...", some show nothing during data fetch. Inconsistent loading feedback. |
| **Fix** | Use the existing `SkeletonLoader.jsx` component universally. Create skeleton variants for: |

- Dashboard KPI cards: 4-card skeleton grid.
- Patient list: 5-row skeleton table.
- Chat message history: 3-bubble skeleton.
- Chart: Rectangular skeleton block at chart dimensions.

Trigger skeleton with TanStack Query's `isLoading` state. Never show spinners in the main content area (spinners are for inline actions only, e.g., button loading state).

| **Expected result** | All data-loading states have shape-matching skeletons. No blank white flashes. |
| **Risks** | Low. |
| **Test** | Throttle network to "Slow 3G" in DevTools; verify skeleton appears before data. |

---

### E3 — Add Focus Traps to Modals Using Radix UI Dialog

| Field | Detail |
|---|---|
| **Priority** | P0 |
| **Affected files** | `frontend/src/components/ConfirmModal.jsx`, `frontend/src/components/MedicalVisionModal.jsx`, other modals |
| **Problem** | When a modal is open, pressing Tab moves focus behind the modal to the page below. Screen reader users can interact with obscured page content. This is a critical WCAG 2.1 success criterion 1.3.2 violation. |
| **Fix** | Replace custom modal implementations with `@radix-ui/react-dialog`. Radix Dialog provides: automatic focus trap, focus restoration on close, Escape key dismissal, `aria-modal`, `aria-labelledby`, `aria-describedby`. |
| **New dependency** | `npm install @radix-ui/react-dialog` |
| **Expected result** | Tab key cycles only within open modal. Escape closes modal. Focus returns to trigger button on close. |
| **Risks** | Medium. Must restyle Radix Dialog's default styles to match the Sanjeevani design system. |
| **Test** | Open modal; Tab 10 times; focus stays within modal. Press Escape; modal closes; focus returns to trigger. |

---

### E4 — Add Page Transition Animations

| Field | Detail |
|---|---|
| **Priority** | P3 |
| **Affected files** | `frontend/src/App.jsx`, individual page components |
| **Problem** | Route changes are instant. No visual continuity between pages. |
| **Fix** | Wrap each page component in a `<motion.div>` with entry animation: |

```jsx
// Wrap in App.jsx around <Outlet> or on each page
<AnimatePresence mode="wait">
  <motion.div
    key={location.pathname}
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.2 }}
  >
    {children}
  </motion.div>
</AnimatePresence>
```

| **Expected result** | Navigation between pages has a subtle fade+slide transition. |
| **Risks** | Low. Keep duration ≤ 200ms to avoid feeling sluggish. |
| **Test** | Navigate between Home → Chat → Dashboard; transitions are smooth. |

---

## Phase F — Accessibility (Week 5–6)

**Goal:** Achieve WCAG 2.2 AA compliance on all core user journeys.

### F1 — Replace Custom Dropdown Menus with Radix DropdownMenu

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/components/Navbar.jsx`, any component with custom dropdown |
| **Problem** | The language switcher and user menu in Navbar are custom divs with click handlers. They are not keyboard accessible (no arrow key navigation) and are not announced to screen readers as menus. |
| **Fix** | Replace with `@radix-ui/react-dropdown-menu`. Provides: keyboard navigation (arrow keys), role="menu" and role="menuitem", Escape to close, automatic portal mounting, focus management. |
| **New dependency** | `npm install @radix-ui/react-dropdown-menu` |
| **Expected result** | Language switcher and user menu are fully keyboard-navigable. Screen readers announce "menu" on open. |
| **Risks** | Low. |
| **Test** | Tab to language button; press Enter; arrow keys navigate options; Enter selects; Escape closes. |

---

### F2 — Add ARIA Labels to All Icon-Only Buttons

| Field | Detail |
|---|---|
| **Priority** | P0 |
| **Affected files** | `frontend/src/components/Navbar.jsx`, `frontend/src/components/MobileBottomNav.jsx`, `frontend/src/pages/Chat.jsx`, throughout |
| **Problem** | Icon-only buttons (mic button, SOS button, settings gear, back arrow, close X) have no `aria-label`. Screen readers announce them as "button" with no additional context. |
| **Fix** | Add `aria-label` to every icon-only button. Labels should be in the current user language. Use the `l()` function: |

```jsx
<button aria-label={l('Open voice consultation')}>
  <MicIcon />
</button>

<button aria-label={l('Emergency SOS - Call 108')}>
  <PhoneIcon />
</button>
```

| **Expected result** | All buttons have meaningful screen reader labels. |
| **Risks** | Low. Must ensure translated strings are added to language files. |
| **Test** | Run axe-core scan; zero "Buttons must have discernible text" violations. |

---

### F3 — Fix Form Error Handling with aria-describedby

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/pages/Login.jsx`, `frontend/src/pages/Register.jsx`, `frontend/src/pages/Screening.jsx` |
| **Problem** | Form validation errors appear as text below inputs but are not programmatically associated with their inputs. Screen readers do not announce the error when focus moves to the invalid field. |
| **Fix** | For every form field with potential validation errors: |

```jsx
<input
  id="phone"
  aria-describedby={error ? "phone-error" : undefined}
  aria-invalid={!!error}
/>
{error && (
  <p id="phone-error" role="alert" className="text-xs text-red-500 mt-1">
    {error.message}
  </p>
)}
```

Use React Hook Form's `register` function and `formState.errors` to populate `aria-invalid` and `aria-describedby`.

| **Expected result** | Screen readers announce form errors when focus reaches invalid fields. |
| **Risks** | Low. |
| **Test** | Submit empty Login form; focus moves to first error field; screen reader announces error. |

---

### F4 — Verify Color Contrast on All Text

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/index.css`, various components |
| **Problem** | Several UI elements have insufficient contrast: ghost button text on dark backgrounds, placeholder text, secondary text on `--color-surface-elevated` backgrounds, badge text on colored backgrounds. |
| **Fix** | Use the browser's built-in contrast checker or the axe-core `color-contrast` rule to identify all failing pairs. Adjust CSS custom property values in `index.css` to meet 4.5:1 for body text and 3:1 for large text (≥18px or ≥14px bold). |
| **Known suspects** | `--color-text-secondary` on `--color-surface`, badge text colors, Navbar links in light mode. |
| **Expected result** | Zero color contrast violations in axe-core scan. |
| **Risks** | Low. Color adjustments are safe. |
| **Test** | Run Lighthouse accessibility audit; color contrast score 100. |

---

### F5 — Ensure Touch Targets are ≥ 48×48px

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Affected files** | `frontend/src/components/MobileBottomNav.jsx`, `frontend/src/components/Navbar.jsx`, throughout |
| **Problem** | Several icon buttons on mobile are smaller than 48×48px. The WCAG 2.5.5 (AAA) guideline recommends 44×44px minimum; Google Material guidelines recommend 48×48px for touch targets. |
| **Fix** | Add minimum size to all interactive elements on mobile. The simplest approach is a utility class in `index.css`: |

```css
@media (max-width: 1024px) {
  button, a[role="button"], [role="menuitem"] {
    min-height: 48px;
    min-width: 48px;
  }
}
```

For icon-only buttons, add padding to increase the tap target without changing visual size:
```jsx
<button className="p-3 -m-1"> {/* 24px icon + 12px padding each side = 48px total */}
  <MicIcon size={24} />
</button>
```

| **Expected result** | All interactive elements on mobile are ≥ 48×48px tap target. |
| **Risks** | Low. |
| **Test** | Use Chrome DevTools mobile simulator; inspect button sizes; all ≥ 48px. |

---

## Phase G — Visual QA and Performance (Week 6+)

**Goal:** Verify the redesign meets quality standards before release.

### G1 — Automated Accessibility Scan with axe-core + Playwright

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **New dependencies** | `npm install -D playwright @playwright/test @axe-core/playwright` |
| **Fix** | Create `frontend/tests/accessibility.spec.js`: |

```js
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const routes = ['/', '/login', '/register', '/chat', '/mitra/dashboard', '/asha/dashboard'];

for (const route of routes) {
  test(`${route} has no axe violations`, async ({ page }) => {
    await page.goto(`http://localhost:5173${route}`);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}
```

Run with: `npx playwright test tests/accessibility.spec.js`

| **Expected result** | Zero accessibility violations on all major routes. |
| **Target** | 0 violations on critical routes; ≤ 2 minor violations on secondary routes. |

---

### G2 — Responsive QA at All Breakpoints

| Field | Detail |
|---|---|
| **Priority** | P1 |
| **Process** | Using Chrome DevTools device simulator, test every page at: 320px (old iPhone SE), 375px (iPhone 14), 768px (iPad), 1024px (iPad Pro landscape), 1280px (small laptop), 1440px (standard desktop). |
| **For each page, verify** | No horizontal overflow, no text truncation that cuts off meaning, bottom nav visible on mobile, top nav visible on desktop, all CTAs tappable, images not distorted, font sizes legible. |
| **Document results** | Use `ui-quality-checklist.md` to track pass/fail per page per breakpoint. |

---

### G3 — Lighthouse CI Audit

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Process** | Run `npx lighthouse http://localhost:5173 --output=json --output-path=./lighthouse-report.json --only-categories=performance,accessibility,best-practices,seo` for the Home page, Login page, and Chat page. |
| **Targets** | Performance ≥ 85, Accessibility ≥ 95, Best Practices ≥ 90, SEO ≥ 80. |
| **Known risks** | LCP likely affected by hero animation. FID/INP may be affected by Chat.jsx size. |

---

### G4 — Bundle Size Check

| Field | Detail |
|---|---|
| **Priority** | P2 |
| **Process** | Run `npm run build` and check dist output sizes. Use `npx vite-bundle-visualizer` to identify largest chunks. |
| **Targets** | Main bundle ≤ 500KB gzipped. Each lazy-loaded route chunk ≤ 100KB gzipped. |
| **Known risk** | Framer Motion adds ~50KB gzipped. Recharts adds ~80KB. Both are already in the project. Radix UI adds ~15KB per package. |
| **Mitigation** | Ensure all Radix UI imports are specific (e.g., `@radix-ui/react-dialog`) not from a barrel file. |

---

### G5 — Functionality Regression Testing

| Field | Detail |
|---|---|
| **Priority** | P0 |
| **Process** | Manually test each core user journey after every phase: |

| Journey | Steps | Expected Result |
|---|---|---|
| Voice consultation | Login as Patient → Chat → Tap mic → Speak → Receive response | AI responds; transcript shown |
| SOS call | Any page → Tap 108 button → Confirm dialog | Call initiated (or confirm dialog shown) |
| CV screening | Screening page → Upload image → Submit | Analysis result shown |
| ASHA patient sync | Login as ASHA → Dashboard → Sync → View patient list | Patient list updates |
| Admin dashboard | Login as Admin → Dashboard → View all charts | All charts render with data |
| Language switch | Navbar → Language → Switch to Hindi | All UI text changes to Hindi |
| Theme toggle | Navbar → Theme → Toggle dark | All surfaces respond to dark mode |
| Registration | /register → Complete multi-step form | Account created; redirected to home |

---

## Dependency Installation Summary

Install these at the start of Phase C (or earlier if needed):

```bash
# Phase E/F — Accessible UI primitives
npm install @radix-ui/react-dialog @radix-ui/react-dropdown-menu @radix-ui/react-tabs @radix-ui/react-tooltip @radix-ui/react-select

# Phase D — Form validation
npm install react-hook-form zod @hookform/resolvers

# Phase G — Testing
npm install -D playwright @playwright/test @axe-core/playwright
```

No new CSS frameworks, icon sets, or animation libraries. The existing stack (Tailwind CSS v4, Framer Motion, Lucide React, Recharts) is sufficient.

---

## Summary Timeline

| Phase | Focus | Estimated Duration | Priority Work |
|---|---|---|---|
| A | Foundation (tokens, font sizes, focus rings, aria-hidden) | 2–3 days | P0 accessibility fixes |
| B | Core layout (mobile nav, duplicate footer, login i18n) | 3–4 days | Navigation architecture |
| C | Core pages (dashboard tabs, onboarding, chat split) | 5–7 days | Main user journeys |
| D | Secondary pages (register, ASHA, wellness, admin) | 5–7 days | Supporting journeys |
| E | Interactions & animation (AnimatePresence, skeletons, page transitions) | 3–4 days | Motion design system |
| F | Accessibility (Radix primitives, ARIA labels, contrast, touch targets) | 4–5 days | WCAG AA compliance |
| G | Visual QA & performance (axe-core, Lighthouse, Playwright, bundle) | 3–4 days | Quality gate |

**Total:** ~6–8 weeks at steady part-time pace.

---

## Risk Register

| Risk | Probability | Impact | Mitigation |
|---|---|---|---|
| Chat.jsx refactor breaks voice consultation | Medium | High | Implement incrementally; keep old code in a branch; test voice at every step |
| Radix UI styling conflicts with existing CSS | Low | Medium | Radix uses CSS custom properties for styling; override with Tailwind utilities |
| Multi-step registration breaks existing API | Low | High | Test against backend API after each step; check request payload format unchanged |
| axe-core reveals more violations than expected | Medium | Medium | Prioritize P0 violations; track P1+ in backlog |
| Framer Motion `MotionConfig` breaks existing animations | Low | Low | Test on Home page orb and hero first |

---

*Document prepared as part of the Sanjeevani 2.0 UI/UX Redesign Initiative. No application code has been modified during the production of this document.*
