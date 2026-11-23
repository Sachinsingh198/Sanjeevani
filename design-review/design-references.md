# Design References — Sanjeevani 2.0

> **Document status:** Phase 3 — Design Research & Visual Inspiration  
> **Methodology:** Curated references relevant to Sanjeevani's specific domain: healthcare, voice-first interfaces, rural/accessibility-first design, multilingual products, and Indian health tech.  
> **Note:** Browser access was not available for live page inspection during this audit. References are based on documented design knowledge, published case studies, and design system documentation. URLs are provided for user verification.

---

## Research Approach

Sanjeevani is not a typical SaaS product. Its design references must come from:
1. **Healthcare and clinical interfaces** — where information hierarchy and safety communication matter most
2. **Voice-first and conversational interfaces** — the primary interaction mode
3. **Accessibility-first and low-literacy design** — the target user population
4. **Indian digital health products** — cultural and linguistic context
5. **Rural/offline-first mobile applications** — technical context

Blindly borrowing from Dribbble's trending "glassmorphism healthcare dashboard" would be entirely inappropriate for Sanjeevani's context. The references below are chosen deliberately.

---

## Reference 1: NHSUK Design System (NHS, UK)

**URL:** https://design-system.service.gov.uk / https://service-manual.nhs.uk/design-system  
**Category:** Clinical UI Design System

### What makes it effective
- Brutal prioritization of readability over decoration — healthcare is not a place for visual gimmicks
- Typography at scale: minimum 16px body text, clear heading hierarchy
- Explicit "Do / Don't" guidance for clinical components
- Color system entirely in service of meaning: green (safe), amber (caution), red (critical), blue (information) — never decorative
- Error handling is a first-class citizen — every component documents its error state
- Mobile-first with large touch targets by default

### Design patterns to adapt
- **Action link pattern**: Clear, text-based action links with arrow indicators — replace Sanjeevani's vague `hover:underline` link pattern
- **Summary lists**: For displaying clinical data (vitals, remedy schedules) in a scannable table format
- **Warning callout**: NHS warning callout (yellow banner with exclamation) pattern for the yellow-tier triage notifications
- **Tag/badge components**: Simple, high-contrast status indicators for triage tiers
- **Error summary pattern**: Top-of-form error list that links to individual fields — critical for Sanjeevani's registration and login flows

### What NOT to copy
- The NHS design system is very conservative and austere — Sanjeevani needs warmth and cultural resonance, not clinical coldness
- NHS color palette (blue-heavy) is wrong for Sanjeevani's Himalayan green identity

---

## Reference 2: Aarogya Setu Design Language

**URL:** https://www.aarogyasetu.gov.in  
**Category:** Indian Government Health App

### What makes it effective
- Localization-first: fully bilingual Hindi/English with no loss of information
- Status indicators using universally understood colors
- Offline-compatible architecture reflected in UI states
- Simple onboarding targeting low-tech Indian smartphone users
- Prominent emergency contact integration

### Design patterns to adapt
- **Language toggle placement**: Prominent, top-level language toggle — Sanjeevani's accessibility bar buries this
- **Status color system**: Three-state health status (green/yellow/red) with both color and icon indicators — good model for MTS triage display
- **Minimal registration flow**: Step-indicator with minimal required fields per step

### What NOT to copy
- Aarogya Setu's visual design is dated (2020) and functional rather than beautiful
- The app does not handle voice-first interaction
- Government-aesthetic neutrality is not what Sanjeevani needs

---

## Reference 3: Calm App (iOS/Android)

**URL:** https://www.calm.com  
**Category:** Wellness, Voice-First, Emotional Design

### What makes it effective
- Typography at large scale — readable, calming, unhurried
- Color palette derives meaning from nature: deep blues, soft greens, warm ambers — no synthetic neons
- Animation is purposeful: breathing exercises use slow, smooth SVG animations that communicate rhythm
- Empty states are encouraging rather than technical
- The orb/circle visualization for breathing is the design precedent for Sanjeevani's existing breathing pacing UI
- Sound/audio integration is communicated visually without cluttering the interface

### Design patterns to adapt
- **Breathing pacing animation**: Smooth, physics-based SVG animation for Pranayama pacing — Sanjeevani's current implementation could be refined
- **Session card design**: Clean, image+text cards for Yoga asanas and meditation sessions
- **Progress indicator**: Circular progress rings for session completion — works for Wellness Studio
- **Typography at scale**: Large, airy type with generous line-height — reduces cognitive load for elderly users
- **Ambient color shifts**: Background color gently shifts based on current session type (meditation = deep blue, yoga = warm green)

### What NOT to copy
- Calm's target audience is English-speaking, urban, tech-savvy — Sanjeevani's is rural, multilingual, low-literacy
- Calm's minimal navigation assumes user familiarity — Sanjeevani's first-time users need more guidance
- Calm's paid subscription model means premium UX signals that may feel inappropriate for a free rural health tool

---

## Reference 4: Loom App (Voice Recording Interface)

**URL:** https://www.loom.com  
**Category:** Voice/Video Interface, Real-Time State Design

### What makes it effective
- The recording orb animation system (idle/recording/processing/done) is well-established
- State transitions are communicated through both animation and color — no ambiguity
- Cancel/stop interaction is instantly discoverable
- Minimal interface when in recording mode — clears everything except the core action

### Design patterns to adapt
- **Recording state chip**: The floating recording indicator pattern — a small persistent UI element showing current recording duration
- **Cancel affordance**: Swipe-to-cancel gesture + visible "stop" button — improves on Sanjeevani's current LiveVoiceRoom close pattern
- **State label text**: Brief, action-oriented labels ("Listening…", "Processing…", "Speaking…") next to the orb — Sanjeevani currently shows no text state label alongside the orb

### What NOT to copy
- Loom is a video product — the full-screen recording overlay would be wrong for voice-only consultation
- Loom's minimalist pro aesthetic is inappropriate for rural elderly users who need more visual guidance

---

## Reference 5: Medisafe (Medication Management App)

**URL:** https://www.medisafe.com  
**Category:** Healthcare Utility, Daily Health Habit Tracking

### What makes it effective
- Medication schedule with clear time-of-day indicators (morning/afternoon/evening icons)
- Reminder checkoff interaction is satisfying and clear
- Color-coded dosage cards — green for completed, gray for upcoming, red for missed
- Simple data entry for adding medications — the form is progressive and not overwhelming

### Design patterns to adapt
- **Daily remedy/medicine schedule card**: For Sanjeevani's PatientDashboard "Remedies" tab — use time-slot icons + completion checkboxes
- **Completion state transition**: The satisfying animation when marking a remedy as taken
- **Reminder prompt card**: "Take Tulsi Kadha now" card with snooze + confirm actions

### What NOT to copy
- Medisafe's design is Western and pharmaceutical-centric — Sanjeevani's remedies are AYUSH herbal, requiring different iconography
- Medisafe does not handle multilingual RTL or Devanagari — no lessons there

---

## Reference 6: Figma Design Tokens Specification (Figma)

**URL:** https://www.figma.com/best-practices/tokens-variables-and-styles  
**Category:** Design System Architecture

### What makes it effective
- Systematic token naming: `color.brand.primary`, `color.semantic.success`, `spacing.4`, etc.
- Separation of base tokens → semantic tokens → component tokens
- Dark mode is a property of semantic tokens, not of base colors
- Scales are mathematically derived (4px base, 4-8-12-16-24-32-48-64 spacing)

### Design patterns to adapt
- Sanjeevani's CSS custom properties already follow a good pattern but need a semantic layer
- Rename tokens to be more systematically semantic: `--color-action-primary`, `--color-feedback-success`, etc.
- Establish a strict spacing scale using multiples of 4px
- Document the token system in `design-system.md`

---

## Reference 7: Healtheon Design System (Fictional Composite Reference)

This is a **synthesized composite reference** from multiple published healthtech design systems including: Sprout Health (Australia), 1mg (India), Netmeds (India), and Practo (India).

### Common patterns from Indian health tech products that work
- **Regional language badge/pill**: A small toggle showing current language (HI / EN) — prominent in top-right
- **Call-to-action hierarchy**: Voice first, chat second, text search third — Sanjeevani already does this correctly
- **Trust signals**: Doctor/AI credibility badges with recognized system references (AYUSH Ministry, CCRAS) — currently present but could be more prominent
- **Emergency CTA always visible**: 108 button that persists in top-right — currently implemented

### Common patterns that do NOT work for rural users
- Dense data tables — replace with card-based views
- Multi-column layouts on mobile — single column always
- Small icons without text labels — icon + label always
- Hover-only interactions — no hover on touch devices
- Modals triggered by tiny links — large, explicit modal triggers only

---

## Reference 8: Duolingo (Language/Learning App with Low-Literacy UX)

**URL:** https://www.duolingo.com  
**Category:** Accessibility, Low-Literacy Design, Gamification, Localization

### What makes it effective
- Designed for users of all literacy levels in 40+ languages
- Mascot character (Duo) provides emotional connection and personalization — analogous to the Sanjeevani Orb
- Heavy use of iconography to reduce reading load
- Progress feedback is immediate, visual, and rewarding
- Onboarding is progressive — one concept at a time, never overwhelming
- The app feels encouraging, not clinical

### Design patterns to adapt
- **Mascot-based personality**: The Sanjeevani Orb should have a stronger personality — give it subtle expressions at different states
- **Progressive onboarding**: One step at a time, not a modal with 8 items
- **Completion celebration**: Canvas-confetti (already installed!) on positive triage completion
- **Icon-first interaction**: For the target rural audience, reduce reading dependency with larger, clearer icons

### What NOT to copy
- Duolingo's gamification (streaks, XP, gems) — inappropriate for a healthcare context
- Duolingo's color palette (neon green, bright UI) — wrong for Sanjeevani's Himalayan identity

---

## Summary: Design Principles Extracted from Research

| Principle | Source | Application to Sanjeevani |
|---|---|---|
| **Safety = clarity** | NHS Design System | Never use decorative elements near clinical triage indicators |
| **Language is content** | Aarogya Setu | Apply i18n systematically to every string; never hardcode mixed-language text |
| **Motion serves function** | Calm App | Animate breathing/orb states; never animate for decoration |
| **State must be legible** | Loom | Every voice state (idle/listening/thinking/speaking) needs text + color + animation |
| **Schedule = habit** | Medisafe | Remedy schedule UI should follow proven daily-habit design patterns |
| **Tokens not values** | Figma | Enforce design token usage; eliminate hardcoded colors |
| **Cultural resonance** | Indian health apps | Devanagari-first, warm palette, AYUSH imagery |
| **Literacy-independent** | Duolingo | Icon + label always; progressive disclosure; never rely on reading alone |
