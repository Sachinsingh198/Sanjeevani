# Sanjeevani 2.0 — Motion & Design Guidelines

**Target Environment:** Rural Himalayan Communities (Chamoli / Uttarakhand)  
**Primary Users:** Elderly citizens, low-literacy patients, ASHA field workers, District Medical Officers.  
**Hardware Profile:** Budget Android smartphones (2–3 GB RAM, quad-core processors), 3G / intermittent cellular connectivity, extreme outdoor sunlight.

---

## 1. Core Principles

1. **Safety UX is Sacred:**
   - 108 Emergency SOS and Red-tier alerts must always be immediately visible and reachable with zero animation lag (< 300ms to actionable state).
   - Never hide emergency contacts behind sub-menus or animations that delay user actions.
2. **Rural-First Usability:**
   - Minimum touch target is **48px** (`min-h-[48px]`, `min-w-[48px]`) to support elderly hands and cold-weather glove usage.
   - Body typography must always be >= 16px. Never use hover-only actions. Always pair icons with text labels.
3. **Tri-Theme Architecture:**
   - Every view must look exceptional in:
     - **Light Mode ("Himalayan Dawn"):** Calming alpine mist (`#F7F9F6`) with deep pine forest (`#174B3D`) and terracotta accents (`#9A3F1A`).
     - **Dark Mode ("Night Sanctuary"):** Low-glare obsidian teal (`#081414` / `#132325`) with soothing sage-mint accents (`#99E9CA`).
     - **High-Contrast Mode ("Dhoop Mode / धूप मोड"):** High-visibility stark contrast (`#FFFFFF` / `#000000`) with prominent borders designed for direct sunlight in high-altitude terrain.

---

## 2. Design Tokens & Grid

### 4px Spacing Grid
All paddings, margins, gaps, and heights must align to the 4px baseline grid:
- `gap-1` (4px), `gap-2` (8px), `gap-3` (12px), `gap-4` (16px), `gap-6` (24px), `gap-8` (32px).
- Cards: `p-4 sm:p-6 rounded-2xl` or `rounded-3xl`.
- Minimum Button Height: `min-h-[44px]` (secondary) to `min-h-[48px]` (primary).

### Color Tokens
Always use semantic Tailwind utility classes rather than raw arbitrary hex codes:
- Backgrounds: `bg-mist`, `bg-surface`, `bg-surface-secondary`
- Text: `text-primary`, `text-secondary`, `text-muted`
- Accents: `bg-sage`, `text-sage`, `bg-gold-warm`, `text-gold-warm`
- Clinical Status: `text-success`, `text-warning`, `text-emergency`, `text-info`
- Borders: `border-border-subtle`, `border-border-strong`

---

## 3. Motion System & Physics Presets

The motion tokens are defined in `frontend/src/design-system/motion.js` and should be imported directly. Do not use magic numbers or arbitrary framer-motion transitions.

### Preset Curves & Durations:
```javascript
// Instant: For safety-critical alerts, micro-toggles, and rapid clicks
export const transitionInstant = { duration: 0.09, ease: [0.2, 0, 0, 1] };

// Fast: For button presses, dropdowns, tooltip reveals
export const transitionFast = { duration: 0.18, ease: [0.16, 1, 0.3, 1] };

// Base: Standard page-level transitions, card expansions
export const transitionBase = { duration: 0.26, ease: [0.16, 1, 0.3, 1] };

// Slow: Modal backdrops, sheet slides
export const transitionSlow = { duration: 0.42, ease: [0.16, 1, 0.3, 1] };

// Spring Gentle: For natural UI bouncing (cards, dialogs)
export const springGentle = { type: 'spring', stiffness: 300, damping: 25 };

// Spring Snappy: For active tab pill layoutId transitions
export const springSnappy = { type: 'spring', stiffness: 450, damping: 35 };
```

### Hardware-Aware Reduced Motion
Always test animations with reduced motion enabled:
1. `ThemeContext` automatically detects low-memory devices (`navigator.deviceMemory <= 3` or `hardwareConcurrency <= 4`) or `prefers-reduced-motion: reduce`.
2. When reduced motion is active, transform translations (`translateY`, `scale`) must degrade gracefully to simple opacity fades (`duration: 0.15, opacity: 0 -> 1`).
3. Animate **transform** and **opacity** only. Never animate layout-triggering properties (`width`, `height`, `margin`, `padding`, `top`, `left`).

---

## 4. Primitives & Accessible Component Rules

1. **Modals & Dialogs:**
   - Always use the unified `Dialog` primitive (`frontend/src/design-system/primitives/Dialog.jsx`).
   - Handles focus trapping, ESC key dismiss, body scroll lock, and accessibility roles automatically.
2. **Switches & Form Inputs:**
   - Use `Switch` primitive (`frontend/src/design-system/primitives/Switch.jsx`) for instant-apply settings toggles with `toast.success()`.
   - Never use bare `<input type="checkbox">` for feature switches.
3. **i18n & Language Consistency:**
   - All text rendered on screen must pass through `l(hi, en, hinglish)` or `t()`.
   - Digits must always be wrapped in `toEnglishDigits(num)` to ensure consistent reading across screen readers and international numeric standards.

---

## 5. Verification & Testing Protocol

Before committing any frontend feature:
1. Run `npm --prefix frontend run build` to verify bundle size (< 250 kB gzip for initial chunk).
2. Check Playwright visual captures across 360px, 768px, and 1280px in Light, Dark, and High-Contrast modes (`cd frontend && node run-audit.mjs`).
3. Verify zero serious/critical axe accessibility violations.
