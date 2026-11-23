# UI/UX Audit — Sanjeevani 2.0

> **Document status:** Phase 2 — Professional UI/UX Audit  
> **Methodology:** Evidence-based inspection of all source files, component hierarchy, CSS, and design patterns  
> **Analyst:** Senior UI/UX Design Architect

---

## Audit Summary

Sanjeevani 2.0 has **extraordinary backend intelligence** but its frontend presents a **fragmented, inconsistently assembled UI** that falls short of the standards required for its critical healthcare mission. The design system exists on paper (CSS custom properties are well-defined) but is inconsistently applied. The component architecture is underdeveloped. The pages are monolithic. The UX for the low-literacy, voice-first rural target audience has been partially considered but not fully realized.

The project needs a **systematic, evidence-based redesign** — not a cosmetic refresh.

---

## A. Visual Design Audit

### Visual Hierarchy
**Problem (Medium):** The homepage lacks a clear primary → secondary → tertiary hierarchy. The hero section presents: a badge, a headline, a subheadline, a paragraph, 2 action buttons, 4 quick-access cards, a wellness banner, and 3 trust metrics — all in the "above the fold" zone. Users face cognitive overload before they understand what the product does.

**Problem (High):** The Trust/Safety section at the bottom of the homepage is visually indistinguishable from the services section — same card style, same font size range, no visual separation via color, spacing, or typography weight.

### Typography
**Problem (Medium):** The font pairing strategy is unclear in execution. `font-serif` (Roboto Serif) is used for headings, `font-sans` (Roboto) for body — this is reasonable. But in the login page, the heading `Sanjeevani Login` uses `font-serif` while supporting copy is inconsistently sized. The Devanagari text in Home (`आपका स्वास्थ्य। हमारा संबल। सदैव।`) is correctly handled with letter-spacing: 0, but the font size `clamp(1.75rem, 3.5vw, 2.5rem)` for the h1 is too small for a healthcare app targeting elderly mountain users.

**Problem (Low):** The `text-[10px]` and `text-[11px]` utility classes appear extensively (Login demo credential labels, Home service card subtitles, Navbar badge text). These sizes are below the WCAG minimum for readable text and are functionally inaccessible at standard DPI.

### Color Consistency
**Problem (High):** The design system defines a thorough set of CSS custom properties (`--sage`, `--forest`, `--warm-indigo`, `--gold-warm`, etc.) but Home.jsx bypasses this entirely with hardcoded Tailwind color utilities: `border-emerald-500/20`, `bg-sky-500/15`, `border-amber-500/20`, `border-rose-500/20`. These four service cards use *Tailwind's default color palette* rather than the Himalayan brand palette, creating a jarring visual inconsistency between these cards and the rest of the UI.

**Problem (Medium):** The 108 SOS emergency button in the Navbar uses `btn-emergency` class (correct), but in the Mobile bottom nav it uses `text-emergency bg-emergency/10 border border-emergency/30` — a looser, less prominent styling that dilutes the urgency of the emergency CTA on mobile, which is precisely where it needs to be most prominent.

### Spacing
**Problem (Medium):** Padding values are inconsistently applied. Cards use `p-6`, `p-5`, `p-4`, and `p-3.5` without a documented spacing grid. The home page services section uses `gap-6` while the hero quick-access cards use `gap-3`. The bottom nav uses `px-2 py-1.5` while the top nav uses `px-4 sm:px-6 lg:px-8 py-2.5`. No systematic spacing scale is enforced.

### Modernity & Professionalism
**Problem (Medium):** While the CSS defines a "Himalayan Clinical Sanctuary" design aesthetic, the actual rendered output reads more like a carefully assembled amateur project. The mixture of emoji-heavy text (`🌿`, `⚠️`, `🚨`) in the clinical triage simulator, inline mixed-language labels, and inconsistent card corner radii (20px for `clean-card`, 16px for `tactile-card`, 12px for some inline `rounded-xl` cards) undermine professionalism.

---

## B. Usability Audit

### Navigation
**Problem (High):** Dual navigation systems cause confusion. On mobile, users see both the top Navbar (with hamburger) and the bottom fixed MobileBottomNav. These do not share the same nav items. The bottom nav shows: Home, Consult, Screening, Wellness — while the top hamburger shows: Home, Consultation, Wellness Studio, Companion, Eye Screening, About. There is no single consistent mobile navigation mental model.

**Problem (Critical):** The PatientDashboard (`/mitra`) uses local tab state with 5 tabs (Hub, Remedies, History, Facilities, First Aid), but the tab UI does not update the URL — meaning users cannot deep-link, back-navigate, or share specific tab states. This is broken UX for a healthcare platform where referral links and session history matter.

**Problem (High):** The ASHA Dashboard has no tabs at all and is a single long-scrolling page. At 915 lines of JSX, this page packs patient queue, follow-up panel, alert system, add-patient form, sync controls, and SOS card into one visual space with no information architecture.

### Cognitive Load
**Problem (High):** The Clinical Chat page (`/mitra/chat`) at 2,284 lines includes: conversation messages, symptom chips, voice controls, session history sidebar, family member selector, language selector, comorbidity selector, vision modal trigger, Jan Aushadhi modal, voice provider switcher, escalation cards, remedy cards, follow-up banners, and QR modal. This is feature overload in a single view — especially for elderly rural users who need simplicity.

**Problem (Medium):** The Wellness Studio page at 2,694 lines handles: Yoga (MediaPipe pose tracking), Pranayama (5 patterns with animated breathing pacing), Dosha quiz (8 questions), Meditation timer, Companion stories, and an ambient soundscape system — all within a single tabbed component. The tabs exist, but the cognitive weight of discovering all these features is high.

### Clarity of User Actions
**Problem (High):** On the Home page, the primary CTA "Start Voice Consultation" (`btn-voice-hero`) opens the `LiveVoiceRoom` without authentication. This is the correct design for guest access — but the button does not indicate this. After closing the voice room, users are returned to the home page with no hint that they should log in to save their session. The connection between voice consultation and account creation is broken.

**Problem (Medium):** The Login page mixes three languages in a single form:
- Label: `"Username, Gmail, ya Mobile Number"` (Hinglish)
- Placeholder: `"e.g. sachin_singh, name@gmail.com, ya 9876543210"` (Hinglish with English punctuation)
- Back link: `"Home Par Wapas"` (Hinglish)
- Submit button: `"Sign In"` (English)
- Register link: `"Sanjeevani par naye hain? Naya khata banayein (Register)"` (Hinglish)
- Forgot password: `"Password bhool gaye?"` (Hindi)

This linguistic inconsistency suggests the i18n system (`useLanguage`) was not applied to the Login page at all.

### Information Architecture
**Problem (Critical):** The routing structure has 11 legacy redirect routes (`/patient/*` → `/mitra/*`, `/mitra/companion/*` → `/mitra/saathi/*`) that remain in `App.jsx`. These should have been cleaned up — they confuse contributors and may cause navigation edge cases.

**Problem (High):** The AdminDashboard has a sidebar-style tab navigation that works via URL params (`?tab=`), but on mobile it collapses to a hamburger that reveals a vertical menu. This is inconsistent with the rest of the app's mobile patterns and creates a third navigation paradigm.

---

## C. Responsive Design Audit

### Mobile (320px–480px)
**Problem (Critical):** The home page hero grid (`grid-cols-1 lg:grid-cols-12`) collapses to a single column on mobile. This means the right-column triage simulator appears *below* the full hero content — pushing it very far down the page. On a 375px screen, users must scroll past the headline, subheadline, paragraph, 2 CTAs, 4 service cards, wellness banner, and trust metrics *before* seeing the interactive simulator.

**Problem (High):** The 4 quick-access service cards on Home use `grid-cols-2 sm:grid-cols-4`. On a 320px device, the 2-column grid creates cards that are only ~140px wide each — too narrow for the icon + 2 text lines + minimum padding, causing text to overflow or truncate.

**Problem (High):** The MobileBottomNav has 5 items (4 nav items + 108 SOS) in `flex items-center justify-around`. On a 320px screen, each item gets approximately 60px — extremely tight for the 11px font labels + 20px icons + 48px min-height requirement.

### Tablet (768px–1024px)
**Problem (Medium):** The transition from mobile bottom nav to desktop top nav happens at the `md` breakpoint (768px). Between 768px and 900px, the top nav pill navigation may overflow if the user's display name is long, as the nav items do not truncate gracefully.

**Problem (Medium):** PatientDashboard tabs on tablet render at a width where tab labels may truncate at the `md` breakpoint but are not explicitly tested.

### Large Desktop (1440px+)
**Problem (Low):** The `max-w-7xl` and `max-w-6xl` containers cap content width correctly, but on ultra-wide displays (2560px+) the background gradient radial effects (defined on `body`) may not cover the full viewport width, potentially exposing raw `--mist` background color at the edges.

---

## D. Accessibility Audit

### WCAG 2.2 AA Compliance
**Problem (Critical):** The Login page's small text elements (`text-[10px]`, `text-[11px]`) do not meet the WCAG 2.2 minimum contrast ratio for small text (4.5:1). The muted color `#627484` on `#F8F7F2` background yields approximately 3.8:1 contrast — below AA.

**Problem (High):** The password reset modal lacks a proper `role="dialog"` with `aria-modal="true"` and `aria-labelledby`. It is conditionally rendered as `{showResetModal && <div>}` without focus trap implementation.

**Problem (High):** The `More` dropdown in the Navbar uses `aria-haspopup="true"` and `aria-expanded` correctly, but on close, focus is not returned to the trigger button — a WCAG 2.1 failure (SC 2.4.3 — Focus Order).

**Problem (High):** The MobileBottomNav bottom bar items use `role` from the `<nav>` wrapper (correct), but the 108 SOS item is an `<a href="tel:108">` element that visually looks identical to nav links — it should be distinguished with an `aria-label="Call 108 emergency ambulance"` and visually differentiated more strongly.

**Problem (Medium):** The SanjeevaniOrb component (animated SVG) has no `aria-hidden="true"` or equivalent. It will be announced by screen readers as meaningless content, interrupting the user's navigation flow.

**Problem (Medium):** Form error states in Login and Register show `toast.error()` notifications rather than inline field-level error messages with `aria-describedby` and `role="alert"`. Screen reader users will not understand which field caused the error.

### Touch Target Sizes
**Problem (Medium):** The `More` dropdown chevron in the Navbar is `w-3.5 h-3.5` — far below the 44px×44px minimum. Though it is part of a larger button, the button itself is `px-3.5 py-1.5` making the touch target approximately 32px height.

### Semantic HTML
**Problem (Medium):** The home page uses multiple `<div>` containers where `<section>`, `<article>`, and `<aside>` elements would be semantically appropriate. The 6-service feature section uses plain `<div className="clean-card">` elements rather than `<article>` elements.

**Problem (Low):** `<h3>` elements are used for service card titles on the homepage without a document outline structure — there is no `<h2>` grouping header above the 6-card grid that would logically group them.

---

## E. Interaction Design Audit

### Button States
**Problem (Medium):** `btn-primary`, `btn-secondary`, and `btn-emergency` CSS classes define hover and active states via CSS pseudo-classes, but no `:focus-visible` state is defined in the custom button CSS — meaning keyboard focus indicators are absent for these common buttons. The `Button.jsx` component does define `focus-visible:ring-2 focus-visible:ring-primary` via Tailwind utilities, but the CSS-class-based buttons used throughout the app do not inherit these.

**Problem (Medium):** Disabled state for buttons uses `disabled:opacity-50` via Tailwind on `Button.jsx`, but the CSS `.btn-primary` class does not define a disabled visual state — when `disabled` attribute is applied to elements using the CSS class (not the component), the visual feedback is absent.

### Loading States
**Problem (High):** The route-level loading fallback (`RouteLoadingFallback`) shows a `SanjeevaniOrb state="thinking"` and a pulsing text `"Sanjeevani loading…"` — this is good. But individual API loading states in pages are inconsistent:
- Chat: shows `CalmLoader` component
- PatientDashboard history: shows `SkeletonLoader` component
- AdminDashboard users: shows `SkeletonLoader` component
- Screening: shows inline spinner and disabled button text
- Some sections: no loading state at all (data appears suddenly)

**Problem (Medium):** The `SkeletonLoader` component exists but its usage is inconsistent — some heavy data-fetching components (AshaDashboard patient list) do not use skeleton loaders.

### Form Validation
**Problem (Critical):** Registration form (`Register.jsx` at 625 lines) uses raw `useState` for 11+ form fields with no validation library. Field validation is done via `toast.error()` on submit — there is no inline validation, no field-level error display, and no progressive disclosure of validation status.

**Problem (High):** OTP input in the password reset flow uses `type="text"` with an `inputMode="numeric"` and manual digit stripping — this is functional but not optimal. It should use `type="tel"` or a proper OTP input component for better mobile keyboard experience.

---

## F. UX Quality Audit

### User Journey Friction
**Problem (High):** The first-time user journey is fragmented. A new rural user landing on the home page sees:
1. A complex hero with a clinical triage simulator (unfamiliar concept)
2. 4 service cards that require login to access
3. Voice consultation that works without login but doesn't save
4. No clear "where to start" guidance
The `OnboardingModal` component exists but is **explicitly disabled** (`const [showOnboarding, setShowOnboarding] = useState(false)`) — meaning first-time users receive zero onboarding guidance.

**Problem (High):** The PatientDashboard "History" tab loads consultation sessions from `listSessions()` but also has a `SessionHistoryDrawer` component in the `Chat.jsx` page. These two history views are not synchronized — users can see different history views in different parts of the app.

**Problem (Medium):** The `PageVoiceGuide` component appears on multiple pages (PatientDashboard, AshaDashboard, AdminDashboard) but its integration appears to be a floating voice button — without understanding its exact design, its positioning and discoverability are unclear.

### Confusing Terminology
**Problem (Medium):** The product uses "Mitra" to refer to patient citizens — a culturally appropriate choice. But the UI mixes "Mitra", "Patient", "Citizen", and "User" inconsistently. The route is `/mitra`, the role is `patient`, the tab label says "Mitra" in some places and "Home" in others.

**Problem (Medium):** "Sanjeevani Saathi" (companion) and "Sanjeevani Live" (voice consultation) are distinct features but their naming and navigation placement don't clearly communicate the difference to a new user.

---

## Complete Audit Table

| Page/Component | Problem | Severity | Why it matters | Proposed solution |
|---|---|---|---|---|
| Home — hero | Information overload above fold | High | Low-literacy rural users need 1-2 clear actions, not 10+ elements | Simplify hero to: headline + 2 CTAs + trust indicators only |
| Home — service cards | Hardcoded Tailwind colors bypass design system | High | Visual inconsistency undermines trust | Replace with brand palette tokens |
| Home — footer duplication | App.jsx + Home.jsx both render footers | Medium | Duplicate content, broken visual rhythm | Remove Home.jsx footer, use global footer only |
| Home — onboarding disabled | `showOnboarding` defaults to `false` | High | First-time users receive zero guidance | Enable and redesign onboarding flow |
| Login — language mixing | 3 languages in one form without i18n | Critical | Alienates users who speak only one language | Apply `l()` i18n function to all Login copy |
| Login — form errors | Only toast errors, no inline validation | High | Screen reader users miss errors; usability failure | Add inline field errors with `aria-describedby` |
| Login — focus management | Password reset modal lacks focus trap | High | Keyboard users get lost | Add focus trap with `focus-trap-react` or native approach |
| Navbar — mobile duplication | Both top nav + bottom nav on mobile | High | Cognitive confusion; competing navigation systems | Consolidate: bottom nav only on mobile, top nav only on desktop |
| Navbar — tiny text | `text-[9px]` for role badge | Medium | Below WCAG minimum readability | Raise to minimum `text-xs` (12px) |
| PatientDashboard — no URL tabs | Tab state not in URL | Critical | No deep-linking, broken back navigation | Use URL params for tab state |
| PatientDashboard — 1448 lines | Monolithic component | High | Unmaintainable, slow to parse, hard to test | Split into sub-components per tab |
| Chat — feature overload | 15+ features in one view | High | Cognitive overload for elderly rural users | Progressive disclosure of advanced features |
| Chat — 2284 lines | Monolithic component | High | Unmaintainable | Split into sub-components |
| AshaDashboard — no tabs | Flat long-scroll page | Medium | Poor information architecture | Introduce tab structure for queue/alerts/follow-up |
| AdminDashboard — third nav pattern | Mobile sidebar hamburger inconsistency | Medium | Third navigation paradigm on mobile | Align with app-wide mobile nav pattern |
| WellnessStudio — 2694 lines | Largest monolithic component | High | Performance and maintainability | Split Yoga, Meditation, Companion, Dosha into separate files |
| Screening — no step progress | Multi-step process with no indicator beyond `activeStep` | Medium | Users don't know how many steps remain | Add visual step progress indicator |
| Register — no form library | 11 field form with raw useState | Critical | No validation, no error display, poor UX | Implement React Hook Form + Zod |
| MobileBottomNav — 5 items in 320px | Too many items on smallest screens | High | Touch targets too small, text truncates | Reduce to 4 max, increase icon/label contrast |
| All pages — `text-[10px]` | Illegible small text | High | WCAG contrast failure, elderly user failure | Minimum text-xs (12px) everywhere |
| SanjeevaniOrb — no aria-hidden | Decorative SVG announced by screen readers | Medium | Accessibility regression | Add `aria-hidden="true"` to all decorative Orb instances |
| All custom buttons — no :focus-visible | CSS button classes missing focus ring | High | Keyboard navigation failure | Add `focus-visible:ring` to CSS button classes |
| App.jsx — 11 legacy redirects | Unnecessary routing complexity | Low | Developer confusion, potential edge cases | Remove after confirming no production links rely on them |
| Body background | Fixed radial gradient with `background-attachment: fixed` | Low | Known performance issue on mobile Safari | Use CSS layer or container-based gradient instead |
