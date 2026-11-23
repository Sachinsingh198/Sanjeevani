# Sanjeevani 2.0 — UI Quality Checklist

> **Document type:** Phase 8 of 8 — Quality Assurance Checklist  
> **Date:** November 2025  
> **Purpose:** Use this checklist before and after each implementation phase to verify quality gates are met.  
> **Status legend:** ✅ Pass · ❌ Fail · ⚠️ Partial · 🔲 Not yet tested

---

## How to Use This Checklist

1. Run this checklist **before** beginning implementation (baseline audit).
2. Run it again **after** each Phase (A through G) is complete.
3. Record the date and tester name for each run.
4. A Phase is not complete until all items in that Phase's scope are ✅.
5. P0 failures block release. P1 failures block phase completion.

---

## Section 1 — Responsive Design QA

> Test at each breakpoint using Chrome DevTools device simulator. Use real devices where possible.

### 1.1 — Mobile S: 320px (old iPhone SE, Samsung Galaxy A series)

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| R01 | No horizontal overflow on any page | P0 | 🔲 | Use `document.body.scrollWidth` to detect |
| R02 | Bottom navigation bar visible and not clipped | P0 | 🔲 | All 5 nav items visible |
| R03 | 108 SOS button is visible in bottom nav and ≥ 48px | P0 | 🔲 | Must never be hidden or clipped |
| R04 | Top Navbar shows only logo + user avatar (no hamburger) | P1 | 🔲 | After B1 implementation |
| R05 | Hero section is single-column, text is legible | P1 | 🔲 | No text truncation |
| R06 | Service/feature cards are single-column stacked | P1 | 🔲 | No side-by-side cards at 320px |
| R07 | Buttons are ≥ 48px tall, full-width or near-full-width | P1 | 🔲 | |
| R08 | Form inputs are full-width | P1 | 🔲 | No clipped inputs |
| R09 | Modals fit within viewport width | P1 | 🔲 | No horizontal scroll within modal |
| R10 | Footer is readable and not overflowing | P2 | 🔲 | |

---

### 1.2 — Mobile L: 375px (iPhone 14, standard Android)

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| R11 | All cards render at correct size with proper padding | P1 | 🔲 | |
| R12 | Chat input bar + voice button visible above keyboard | P0 | 🔲 | |
| R13 | PatientDashboard tabs are horizontally scrollable if needed | P1 | 🔲 | No tab text truncation |
| R14 | ASHA Dashboard KPI cards are 2-column grid | P2 | 🔲 | |
| R15 | Wellness Studio section cards are readable | P2 | 🔲 | |
| R16 | Login/Register forms are single-column, full-width | P1 | 🔲 | |
| R17 | Onboarding modal fits within viewport | P1 | 🔲 | No overflow |
| R18 | Drawer (session history) slides up from bottom, full-width | P1 | 🔲 | |
| R19 | Admin data tables have horizontal scroll with fade indicator | P1 | 🔲 | |
| R20 | Screening page camera/upload UI usable on mobile | P1 | 🔲 | |

---

### 1.3 — Tablet: 768px (iPad Mini, Android tablet)

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| R21 | Navigation switches from bottom nav to sidebar or top nav | P1 | 🔲 | |
| R22 | Dashboard KPI cards are 2–3 column grid | P1 | 🔲 | |
| R23 | Chat panel uses split view (sidebar + message area) | P2 | 🔲 | |
| R24 | Service cards are 2-column grid | P2 | 🔲 | |
| R25 | Tables are fully visible or have clear scroll affordance | P1 | 🔲 | |
| R26 | Modal widths are proportional (not edge-to-edge) | P2 | 🔲 | |
| R27 | Hero section uses 2-column layout (text + visual) | P2 | 🔲 | |
| R28 | Forms have balanced left-right layout | P2 | 🔲 | |

---

### 1.4 — Laptop: 1280px

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| R29 | Sidebar nav visible and persistent | P1 | 🔲 | |
| R30 | Dashboard KPI cards are 4-column grid | P2 | 🔲 | |
| R31 | Content max-width is respected (no edge-to-edge text) | P1 | 🔲 | Max ~960px content width |
| R32 | Chat sidebar shows session history alongside messages | P2 | 🔲 | |
| R33 | Admin dashboard charts are readable with correct dimensions | P1 | 🔲 | |
| R34 | Home hero has 2-column layout | P2 | 🔲 | |
| R35 | Hover states are visible (desktop-only) | P2 | 🔲 | |

---

### 1.5 — Large Desktop: 1440px+

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| R36 | Content is centered, not stretching full width | P1 | 🔲 | Max content width ~1280px |
| R37 | No awkward whitespace or orphaned elements | P2 | 🔲 | |
| R38 | Charts scale proportionally | P2 | 🔲 | |
| R39 | No font sizes become too small relative to whitespace | P2 | 🔲 | |

---

## Section 2 — Accessibility QA (WCAG 2.2 AA)

> Run axe-core scan: `npx axe http://localhost:5173/<route>` or use browser extension.

### 2.1 — Keyboard Navigation

| # | Check | Criterion | Severity | Result | Notes |
|---|---|---|---|---|---|
| A01 | Tab key reaches all interactive elements in logical order | WCAG 2.4.3 | P0 | 🔲 | |
| A02 | No keyboard trap (Tab never gets stuck) | WCAG 2.1.2 | P0 | 🔲 | |
| A03 | Modal focus trap works (Tab stays within open modal) | WCAG 2.1.2 | P0 | 🔲 | Requires Radix Dialog |
| A04 | Escape key closes modals and dropdowns | WCAG 2.1.2 | P0 | 🔲 | |
| A05 | Dropdown menus navigable with arrow keys | WCAG 2.1.1 | P1 | 🔲 | Requires Radix DropdownMenu |
| A06 | Focus returns to trigger element after modal closes | WCAG 2.4.3 | P0 | 🔲 | |
| A07 | Skip-to-main-content link present and functional | WCAG 2.4.1 | P1 | 🔲 | |
| A08 | Tab order matches visual reading order (left-to-right, top-to-bottom) | WCAG 1.3.2 | P1 | 🔲 | |
| A09 | No `tabindex` values > 0 in codebase | WCAG 2.4.3 | P1 | 🔲 | |
| A10 | Interactive SOS button reachable by keyboard | WCAG 2.1.1 | P0 | 🔲 | |

---

### 2.2 — Focus Visibility

| # | Check | Criterion | Severity | Result | Notes |
|---|---|---|---|---|---|
| A11 | All focused elements have visible focus ring | WCAG 2.4.7 | P0 | 🔲 | 2px minimum ring |
| A12 | Focus ring color contrasts with background (3:1 minimum) | WCAG 1.4.11 | P0 | 🔲 | |
| A13 | No `outline: none` or `outline: 0` without `:focus-visible` replacement | WCAG 2.4.7 | P0 | 🔲 | |
| A14 | Focus ring visible in both light and dark mode | WCAG 2.4.7 | P1 | 🔲 | |

---

### 2.3 — Screen Reader Semantics

| # | Check | Criterion | Severity | Result | Notes |
|---|---|---|---|---|---|
| A15 | All pages have a unique, descriptive `<title>` | WCAG 2.4.2 | P1 | 🔲 | |
| A16 | Page has correct heading hierarchy (h1 → h2 → h3) | WCAG 1.3.1 | P1 | 🔲 | Only one `<h1>` per page |
| A17 | All images have meaningful `alt` text (or `alt=""` if decorative) | WCAG 1.1.1 | P0 | 🔲 | |
| A18 | All icon-only buttons have `aria-label` | WCAG 4.1.2 | P0 | 🔲 | |
| A19 | Decorative SVGs and animations have `aria-hidden="true"` | WCAG 1.1.1 | P1 | 🔲 | Includes SanjeevaniOrb |
| A20 | Form inputs have associated `<label>` elements | WCAG 1.3.1 | P0 | 🔲 | Use `htmlFor` / `aria-labelledby` |
| A21 | Form errors are associated via `aria-describedby` | WCAG 1.3.1 | P0 | 🔲 | |
| A22 | Invalid form fields have `aria-invalid="true"` | WCAG 4.1.2 | P0 | 🔲 | |
| A23 | Loading states use `aria-live="polite"` or `aria-busy="true"` | WCAG 4.1.3 | P1 | 🔲 | |
| A24 | Toast notifications use `role="status"` or `role="alert"` | WCAG 4.1.3 | P1 | 🔲 | |
| A25 | Navigation landmarks: `<nav>`, `<main>`, `<header>`, `<footer>` present | WCAG 1.3.6 | P1 | 🔲 | |
| A26 | Dialog elements use `role="dialog"` and `aria-modal="true"` | WCAG 4.1.2 | P0 | 🔲 | Provided by Radix Dialog |
| A27 | Tab components use correct roles (`tablist`, `tab`, `tabpanel`) | WCAG 4.1.2 | P1 | 🔲 | |
| A28 | SOS button has `aria-label="Emergency: Call 108"` | WCAG 4.1.2 | P0 | 🔲 | |

---

### 2.4 — Color Contrast

| # | Check | Criterion | Severity | Result | Notes |
|---|---|---|---|---|---|
| A29 | Body text: contrast ratio ≥ 4.5:1 against background | WCAG 1.4.3 | P0 | 🔲 | Use https://webaim.org/resources/contrastchecker/ |
| A30 | Large text (≥18px or ≥14px bold): contrast ratio ≥ 3:1 | WCAG 1.4.3 | P0 | 🔲 | |
| A31 | Secondary text (muted, placeholder): contrast ratio ≥ 4.5:1 | WCAG 1.4.3 | P1 | 🔲 | Current risk area |
| A32 | UI components (buttons, inputs, borders): contrast ≥ 3:1 | WCAG 1.4.11 | P1 | 🔲 | |
| A33 | Badge text on badge background: contrast ≥ 4.5:1 | WCAG 1.4.3 | P1 | 🔲 | |
| A34 | Error state text: contrast ≥ 4.5:1 on white/surface | WCAG 1.4.3 | P0 | 🔲 | |
| A35 | All contrast ratios verified in both light AND dark mode | WCAG 1.4.3 | P1 | 🔲 | |
| A36 | High-contrast mode: all elements remain legible | WCAG 1.4.3 | P1 | 🔲 | The app has a high-contrast CSS class |

---

### 2.5 — Touch Targets

| # | Check | Criterion | Severity | Result | Notes |
|---|---|---|---|---|---|
| A37 | All mobile interactive elements: tap target ≥ 48×48px | WCAG 2.5.5 | P1 | 🔲 | |
| A38 | SOS button tap target ≥ 60×60px | P0 | P0 | 🔲 | Safety-critical |
| A39 | Nav items in bottom nav: ≥ 48px height | P1 | P1 | 🔲 | |
| A40 | Form submit buttons: ≥ 48px height on mobile | P1 | P1 | 🔲 | |

---

### 2.6 — Motion & Animation Sensitivity

| # | Check | Criterion | Severity | Result | Notes |
|---|---|---|---|---|---|
| A41 | `prefers-reduced-motion: reduce` disables all CSS animations | WCAG 2.3.3 | P0 | 🔲 | Check `@media (prefers-reduced-motion: reduce)` in index.css |
| A42 | `MotionConfig reducedMotion="user"` applied to Framer Motion | WCAG 2.3.3 | P0 | 🔲 | Wraps entire app in App.jsx |
| A43 | No animation loops indefinitely (or loop has pause control) | WCAG 2.2.2 | P1 | 🔲 | Includes SanjeevaniOrb rotation |
| A44 | No content flashes more than 3 times per second | WCAG 2.3.1 | P0 | 🔲 | |

---

### 2.7 — Language and Internationalization

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| A45 | `<html lang="...">` reflects current language | P1 | 🔲 | Switch to `lang="hi"` when Hindi active |
| A46 | Devanagari text: letter-spacing is 0 (not adjusted) | P0 | 🔲 | CSS must not apply letter-spacing to Devanagari |
| A47 | Hindi text uses Noto Sans Devanagari font | P1 | 🔲 | |
| A48 | All UI strings go through `l()` function (no hardcoded English/Hindi) | P1 | 🔲 | Especially Login.jsx |
| A49 | Language switch persists across sessions (localStorage) | P2 | 🔲 | |

---

## Section 3 — Interaction QA

### 3.1 — Button States

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| I01 | Primary buttons: distinct hover, active, focus-visible, disabled states | P1 | 🔲 | |
| I02 | Secondary buttons: distinct hover, active, focus-visible, disabled states | P1 | 🔲 | |
| I03 | Ghost buttons: distinct hover, active, focus-visible, disabled states | P1 | 🔲 | |
| I04 | Disabled buttons: `disabled` attribute set, not just styled | P1 | 🔲 | Styled-only disabled is not accessible |
| I05 | Loading buttons show spinner + hide label (or show "Loading...") | P1 | 🔲 | |
| I06 | Loading buttons are disabled during loading | P1 | 🔲 | |
| I07 | SOS button: distinct pressed state (visual + haptic where available) | P0 | 🔲 | |

---

### 3.2 — Form Validation and Submission

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| I08 | Inline validation errors appear immediately on field blur | P1 | 🔲 | Not only on submit |
| I09 | Inline errors are visible below the field, in red, with error icon | P1 | 🔲 | |
| I10 | Submit button disabled until form is valid | P1 | 🔲 | Prevents accidental submission |
| I11 | Submit button shows loading state during API call | P1 | 🔲 | |
| I12 | Success state shown after successful form submission | P1 | 🔲 | |
| I13 | Error state shown after failed API call (not just console.error) | P0 | 🔲 | |
| I14 | Form state is preserved if user navigates away and back (where appropriate) | P2 | 🔲 | |
| I15 | Multi-step form: Back button preserves previous step data | P1 | 🔲 | For Register.jsx |
| I16 | Password field has show/hide toggle | P2 | 🔲 | |

---

### 3.3 — Loading States

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| I17 | Dashboard data: skeleton loader shown during fetch | P1 | 🔲 | |
| I18 | Chat history: skeleton shown during fetch | P1 | 🔲 | |
| I19 | Charts: skeleton shown before data loads | P1 | 🔲 | |
| I20 | Patient list: skeleton rows shown during fetch | P1 | 🔲 | |
| I21 | No blank white flashes (spinner or skeleton always visible) | P1 | 🔲 | |
| I22 | AI response: typing indicator (animated dots) during generation | P1 | 🔲 | |
| I23 | Voice recording: visual waveform or pulse animation while recording | P1 | 🔲 | |

---

### 3.4 — Error States

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| I24 | Network error: user-visible error message (not just console) | P0 | 🔲 | |
| I25 | 404 route: custom 404 page (not blank) | P1 | 🔲 | |
| I26 | API error: toast or inline error explains what went wrong | P0 | 🔲 | |
| I27 | Offline mode: app shows offline indicator, queued actions visible | P1 | 🔲 | App is PWA; check service worker |
| I28 | Voice recognition failure: fallback to text input, user notified | P1 | 🔲 | |
| I29 | Image upload failure: error message, retry button | P1 | 🔲 | For CV screening |

---

### 3.5 — Modal and Drawer Interactions

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| I30 | Clicking outside modal closes it (or shows confirm if data would be lost) | P1 | 🔲 | |
| I31 | Escape key closes modal | P1 | 🔲 | |
| I32 | Modal has visible close button | P1 | 🔲 | |
| I33 | Drawer has visible close button and swipe-to-dismiss on mobile | P1 | 🔲 | |
| I34 | Confirm dialog requires explicit confirmation before destructive action | P0 | 🔲 | Especially logout, delete |
| I35 | Modal open/close has animation (fade+scale in, fade+scale out) | P2 | 🔲 | |

---

## Section 4 — Visual Consistency QA

### 4.1 — Design Token Compliance

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| V01 | No hardcoded Tailwind palette colors (emerald, sky, purple, rose, etc.) in JSX | P1 | 🔲 | Search: `grep -r "text-emerald\|bg-sky\|text-purple\|border-rose" frontend/src/` |
| V02 | All text colors use CSS custom properties or semantic Tailwind tokens | P1 | 🔲 | |
| V03 | All background colors use CSS custom properties | P1 | 🔲 | |
| V04 | All border colors use CSS custom properties | P1 | 🔲 | |

---

### 4.2 — Typography

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| V05 | No `text-[9px]` or `text-[10px]` classes anywhere in codebase | P0 | 🔲 | Minimum is `text-xs` (12px) |
| V06 | Body text is at least `text-sm` (14px) | P1 | 🔲 | |
| V07 | Heading hierarchy is consistent across pages | P1 | 🔲 | |
| V08 | Font weights are consistent (400 body, 500 labels, 600 headings, 700 display) | P2 | 🔲 | |
| V09 | Line-height is comfortable (≥ 1.5 for body text) | P2 | 🔲 | |
| V10 | Devanagari text has zero letter-spacing | P0 | 🔲 | |

---

### 4.3 — Spacing and Layout

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| V11 | Consistent padding within cards (p-4 or p-6, never mixed) | P2 | 🔲 | |
| V12 | Consistent gap between cards in grids (gap-4 or gap-6, not mixed) | P2 | 🔲 | |
| V13 | Consistent section spacing (py-12 to py-20 on Home page sections) | P2 | 🔲 | |
| V14 | No `margin: auto` conflicts with Flexbox/Grid alignment | P2 | 🔲 | |

---

### 4.4 — Border Radius

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| V15 | Buttons use consistent border-radius (`rounded-lg` = 8px) | P2 | 🔲 | |
| V16 | Cards use consistent border-radius (`rounded-xl` = 12px) | P2 | 🔲 | |
| V17 | Inputs use consistent border-radius (`rounded-lg` = 8px) | P2 | 🔲 | |
| V18 | Modals use consistent border-radius (`rounded-2xl` = 16px) | P2 | 🔲 | |

---

### 4.5 — Dark Mode

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| V19 | Dark mode works on Home page (all sections) | P1 | 🔲 | |
| V20 | Dark mode works on Login and Register pages | P1 | 🔲 | |
| V21 | Dark mode works on PatientDashboard | P1 | 🔲 | |
| V22 | Dark mode works on Chat page | P1 | 🔲 | |
| V23 | Dark mode works on ASHA Dashboard | P1 | 🔲 | |
| V24 | Dark mode works on Admin Dashboard | P1 | 🔲 | |
| V25 | Dark mode works on Wellness Studio | P1 | 🔲 | |
| V26 | Dark mode works on modals and drawers | P1 | 🔲 | |
| V27 | No hardcoded white (#fff) or black (#000) in components | P1 | 🔲 | |
| V28 | Images and illustrations look acceptable in dark mode | P2 | 🔲 | |

---

### 4.6 — High-Contrast Mode

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| V29 | High-contrast mode works on all core pages | P1 | 🔲 | |
| V30 | No decorative elements are distracting in high-contrast mode | P2 | 🔲 | |

---

## Section 5 — Performance QA

### 5.1 — Bundle Size

| # | Check | Target | Severity | Result | Notes |
|---|---|---|---|---|---|
| P01 | Vite build completes without errors | No errors | P0 | 🔲 | `npm run build` |
| P02 | Main bundle (index.js) size after gzip | ≤ 500KB | P1 | 🔲 | Check `dist/assets/` |
| P03 | Largest lazy-loaded route chunk size after gzip | ≤ 150KB | P1 | 🔲 | |
| P04 | WellnessStudio chunk size (after phase D3 split) | ≤ 100KB | P2 | 🔲 | |
| P05 | Chat chunk size (after phase C3 split) | ≤ 100KB | P2 | 🔲 | |

---

### 5.2 — Loading Performance

| # | Check | Target | Severity | Result | Notes |
|---|---|---|---|---|---|
| P06 | Lighthouse Performance score (Home page) | ≥ 85 | P1 | 🔲 | |
| P07 | Lighthouse Performance score (Chat page) | ≥ 80 | P1 | 🔲 | |
| P08 | LCP (Largest Contentful Paint) on Home page | ≤ 2.5s | P1 | 🔲 | |
| P09 | CLS (Cumulative Layout Shift) on all pages | ≤ 0.1 | P1 | 🔲 | Skeleton loaders help |
| P10 | Google Fonts load without blocking render | Preloaded | P1 | 🔲 | Check `<link rel="preload">` in index.html |

---

### 5.3 — Runtime Performance

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| P11 | No unnecessary re-renders in Chat component during typing | P1 | 🔲 | Use React DevTools Profiler |
| P12 | PatientDashboard tabs switch without full re-render | P1 | 🔲 | |
| P13 | Admin dashboard charts render without janking animation | P1 | 🔲 | |
| P14 | `background-attachment: fixed` removed on mobile (causes paint storms) | P1 | 🔲 | Check index.css |
| P15 | Scroll performance on long pages (Chat, Admin) is smooth (60fps) | P1 | 🔲 | Test on mid-range Android |

---

### 5.4 — PWA and Offline

| # | Check | Severity | Result | Notes |
|---|---|---|---|---|
| P16 | App is installable as PWA (manifest.json present) | P1 | 🔲 | |
| P17 | Service worker caches core assets for offline use | P1 | 🔲 | |
| P18 | Offline indicator appears when connection lost | P1 | 🔲 | |
| P19 | Previously loaded pages render offline (from cache) | P1 | 🔲 | |

---

## Section 6 — Functionality Preservation Checklist

> These tests must pass after EVERY implementation phase. Run as smoke tests.

| # | Feature | Test Steps | Expected Result | Severity | Result |
|---|---|---|---|---|---|
| F01 | Voice consultation | Login as Patient → Chat → Tap mic → Speak | AI response received; transcript shown | P0 | 🔲 |
| F02 | 108 SOS | Any page → Tap SOS → Confirm dialog | Dialog appears; call initiated | P0 | 🔲 |
| F03 | CV/health screening | /screening → Upload image → Submit | Analysis result shown | P0 | 🔲 |
| F04 | ASHA patient sync | Login as ASHA → Dashboard → Sync | Patient list updates | P0 | 🔲 |
| F05 | Admin dashboard | Login as Admin → /admin/dashboard | All charts render with data | P0 | 🔲 |
| F06 | Language switch — Hindi | Navbar → Language → हिंदी | All UI text switches to Hindi | P1 | 🔲 |
| F07 | Language switch — English | Navbar → Language → English | All UI text switches to English | P1 | 🔲 |
| F08 | Theme — dark mode | Navbar → Theme toggle | All surfaces switch to dark | P1 | 🔲 |
| F09 | Theme — light mode | Navbar → Theme toggle back | All surfaces switch to light | P1 | 🔲 |
| F10 | High-contrast mode | Navbar → Accessibility → High contrast | All surfaces switch to high-contrast | P1 | 🔲 |
| F11 | Patient registration | /register → Complete all steps | Account created; redirected to home | P0 | 🔲 |
| F12 | Patient login | /login → Enter credentials → Login | Redirected to PatientDashboard | P0 | 🔲 |
| F13 | ASHA worker login | /login → Select ASHA → Enter credentials | Redirected to AshaDashboard | P0 | 🔲 |
| F14 | Admin login | /login → Select Admin → Enter credentials | Redirected to AdminDashboard | P0 | 🔲 |
| F15 | Logout | User menu → Logout | Session cleared; redirected to /login | P0 | 🔲 |
| F16 | Companion / AI companion | /companion → Start conversation | Companion responds | P1 | 🔲 |
| F17 | Wellness Studio navigation | /wellness → Navigate sections | All sections load | P1 | 🔲 |
| F18 | Session history | Chat → Open session history drawer | Previous sessions listed | P1 | 🔲 |
| F19 | Medical vision modal | Chat → Attach image → Open medical vision | Modal opens; image analyzed | P1 | 🔲 |
| F20 | Onboarding modal | Clear localStorage → Load Home | Onboarding modal appears | P1 | 🔲 |

---

## QA Run Log

Use this table to record each QA session:

| Run # | Date | Tester | Phase | Scope | Critical Failures | P1 Failures | Sign-off |
|---|---|---|---|---|---|---|---|
| 1 | | | Baseline | All sections | | | |
| 2 | | | Phase A | S1–S2, S4.2, S6 | | | |
| 3 | | | Phase B | S1, S4, S6 | | | |
| 4 | | | Phase C | S1, S3, S4, S6 | | | |
| 5 | | | Phase D | S1, S3, S4, S6 | | | |
| 6 | | | Phase E | S3.3–3.5, S4.1, S6 | | | |
| 7 | | | Phase F | S2 (full), S6 | | | |
| 8 | | | Phase G | S5 (full), S2, S6 | | | |
| 9 | | | Final | All sections | 0 | ≤ 5 | |

---

## Sign-Off Criteria

The redesign is considered complete and ready for release when:

- [ ] All **P0** items are ✅ (zero failures)
- [ ] All **P1** items are ✅ or formally accepted as deferred with a tracking issue
- [ ] Lighthouse Accessibility score ≥ 95 on Home, Login, Chat
- [ ] axe-core scan returns zero violations on Home, Login, Chat, PatientDashboard
- [ ] All 20 functionality preservation checks are ✅
- [ ] Responsive QA passes at all 5 breakpoints for all core pages
- [ ] A final design review is completed and approved

---

*Document prepared as part of the Sanjeevani 2.0 UI/UX Redesign Initiative. No application code has been modified during the production of this document.*
