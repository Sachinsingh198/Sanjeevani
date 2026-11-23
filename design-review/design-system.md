# Design System — Sanjeevani 2.0

> **Document status:** Phase 4 — Design Direction & System  
> **Design identity:** "Himalayan Clinical Sanctuary"  
> **Philosophy:** Warm trust, clinical clarity, cultural rootedness

---

## 1. Design Philosophy

### Visual Identity
Sanjeevani serves communities at the foot of the Himalayas — a world of pine forests, misty valleys, golden sunlight, and terracotta earth. The visual identity draws from this landscape:
- **Himalayan Pine Forest green** as the primary brand color — the color of healing herbs, of nature, of life
- **Mountain mist warm white** as the canvas — not clinical pure white, but the creamy warmth of fog in a valley
- **Gold-warm accent** for trust signals, AYUSH medicinal wisdom, and heritage — the color of turmeric, of sunlight through mist
- **Deep indigo-navy** for authority and structure (admin, navigation headers)
- **Earth red** for emergency — not aggressive neon, but the warm crimson of urgency

### Design Personality
**Calm. Clear. Caring. Culturally rooted.**

Not a Silicon Valley health app. Not a Western telemedicine portal. A village doctor's clinic that has been digitized — warm, unhurried, multilingual, deeply humane.

### UX Principles
1. **Voice first, text second** — the orb is the most important UI element
2. **Clarity over decoration** — every visual element serves a purpose
3. **Legibility at all sizes** — minimum 14px for body, 12px absolute minimum
4. **Safety signals are sacred** — triage tier colors are NEVER decorative
5. **Cultural respect** — Devanagari is not an afterthought; it is a first-class script
6. **Progressive disclosure** — show less, reveal on demand
7. **Touch everywhere** — 48px minimum, 56px preferred for primary actions

### Anti-Patterns (What to Avoid)
- ❌ Neon colors unrelated to the Himalayan palette
- ❌ Heavy glassmorphism on critical information (blur obscures text legibility)
- ❌ Dense multi-column data tables on mobile
- ❌ Hover-only interactions
- ❌ Small icons without text labels
- ❌ Animations on triage status indicators (only on the Orb)
- ❌ Gradients on text
- ❌ Dark backgrounds in the primary patient-facing app (maintain warm white as primary)

---

## 2. Color System

### Brand Palette — "Himalayan Sanctuary"

```css
/* Primary brand: Himalayan Pine Forest */
--color-forest:         #164E41;   /* Primary buttons, active states, logo */
--color-forest-deep:    #0D352C;   /* Hover on primary, pressed states */
--color-forest-light:   #E6F2ED;   /* Subtle backgrounds, chips, badges */
--color-forest-subtle:  #F0F7F4;   /* Very light hover areas */

/* Accent: Warm Gold (AYUSH / Heritage) */
--color-gold:           #B87326;   /* Accent indicators, ASHA role badge */
--color-gold-light:     #FDF6EC;   /* Gold background chips */
--color-gold-deep:      #9B5F1D;   /* Gold hover */

/* Structure: Deep Indigo (Navigation / Admin) */
--color-indigo:         #202D3A;   /* Nav header, admin surfaces */
--color-indigo-light:   #2C3D50;   /* Indigo hover */

/* Canvas & Surfaces */
--color-canvas:         #F8F7F2;   /* Page background — warm mist */
--color-surface:        #FFFFFF;   /* Card surfaces */
--color-surface-raised: #F1EFE8;   /* Slightly elevated secondary surface */
--color-surface-high:   #FFFFFF;   /* Modals, dropdowns (elevated) */

/* Semantic — Emergency */
--color-emergency:      #C53B36;   /* 108 SOS, red-tier triage */
--color-emergency-bg:   #FDF0EF;   /* Red-tier card background */
--color-emergency-border: #E8837E; /* Red-tier border */
--color-emergency-text: #96231F;   /* Red-tier body text */

/* Semantic — Warning (Yellow Tier) */
--color-warning:        #D9822B;   /* Yellow-tier triage, urgent */
--color-warning-bg:     #FEF8ED;   /* Yellow-tier background */
--color-warning-border: #F3C375;   /* Yellow-tier border */
--color-warning-text:   #87500B;   /* Yellow-tier text */

/* Semantic — Success (Green Tier) */
--color-success:        #237A5B;   /* Green-tier, confirmations */
--color-success-bg:     #EEF8F3;   /* Green-tier background */
--color-success-border: #87CDB0;   /* Green-tier border */
--color-success-text:   #16563E;   /* Green-tier text */

/* Semantic — Information */
--color-info:           #2B6C8C;   /* Info banners */
--color-info-bg:        #EEF6FA;   /* Info background */
--color-info-border:    #92C6DE;   /* Info border */
--color-info-text:      #1B5675;   /* Info text */
```

### Text Palette (WCAG 2.2 AA Certified)

```css
--color-text-primary:   #1C2B36;   /* 12.8:1 against canvas — headings, labels */
--color-text-secondary: #485A6A;   /* 7.1:1 — body text, descriptions */
--color-text-muted:     #627484;   /* 4.6:1 — captions, timestamps, placeholders */
--color-text-disabled:  #9BAAB5;   /* 2.8:1 — disabled states only */
```

### Border Palette

```css
--color-border-subtle:  rgba(28, 43, 54, 0.12);  /* Default card borders */
--color-border-medium:  rgba(28, 43, 54, 0.20);  /* Input borders */
--color-border-strong:  rgba(28, 43, 54, 0.26);  /* Focused borders, dividers */
--color-border-brand:   rgba(22, 78, 65, 0.35);  /* Brand-colored borders on hover */
```

### Dark Mode Palette

```css
.dark {
  --color-canvas:         #0E161D;
  --color-surface:        #16222C;
  --color-surface-raised: #1E2D3A;
  --color-surface-high:   #243442;
  
  --color-forest:         #45A284;
  --color-forest-deep:    #164E41;
  --color-forest-light:   rgba(69, 162, 132, 0.18);
  
  --color-gold:           #E5A85A;
  --color-gold-light:     rgba(229, 168, 90, 0.16);
  
  --color-text-primary:   #F4F6F8;
  --color-text-secondary: #B4C2CF;
  --color-text-muted:     #8E9FA4;
  
  --color-emergency:      #E0534E;
  --color-warning:        #FFB356;
  --color-success:        #65CCA6;
}
```

---

## 3. Typography

### Font Stack

```css
--font-primary: 'Roboto', system-ui, -apple-system, sans-serif;
--font-serif: 'Roboto Serif', Georgia, serif;
--font-devanagari: 'Noto Sans Devanagari', 'Mukta', system-ui, sans-serif;
--font-mono: 'Roboto Mono', 'SF Mono', Consolas, monospace;
```

### Type Scale

| Token | Size | Line Height | Weight | Usage |
|---|---|---|---|---|
| `--text-display` | clamp(2rem, 4vw, 3rem) | 1.1 | 700 | Hero headlines |
| `--text-h1` | clamp(1.75rem, 3.5vw, 2.5rem) | 1.2 | 700 | Page titles |
| `--text-h2` | clamp(1.35rem, 2.5vw, 1.85rem) | 1.25 | 700 | Section headings |
| `--text-h3` | clamp(1.1rem, 2vw, 1.35rem) | 1.3 | 600 | Card titles |
| `--text-h4` | 1.05rem | 1.35 | 600 | Sub-section labels |
| `--text-body-lg` | 1rem | 1.65 | 400 | Important body text |
| `--text-body` | 0.9375rem | 1.6 | 400 | Standard body text |
| `--text-body-sm` | 0.875rem | 1.55 | 400 | Secondary descriptions |
| `--text-caption` | 0.8125rem | 1.5 | 400 | Timestamps, metadata |
| `--text-label` | 0.75rem | 1.4 | 600 | Form labels, uppercase tags |
| `--text-xs` | 0.6875rem | 1.4 | 500 | Badges, tiny indicators (MINIMUM) |

> [!IMPORTANT]
> `text-[10px]` and `text-[9px]` are **banned** in the redesigned system. The absolute minimum is 11px (`text-xs` at 12px preferred). These micro-sizes fail WCAG contrast and are unreadable for elderly users.

### Devanagari Rules

```css
/* Applied to all Hindi/Garhwali text */
:lang(hi), :lang(garh), [lang="hi"], [lang="garh"] {
  letter-spacing: 0 !important;   /* Critical — tracking breaks Devanagari */
  line-height: 1.65;              /* More generous than Latin */
  font-family: var(--font-devanagari), var(--font-primary);
}
```

---

## 4. Spacing System

Based on a **4px base unit** (1 unit = 4px):

| Token | Value | Tailwind | Usage |
|---|---|---|---|
| `space-1` | 4px | `p-1` | Icon padding, micro gaps |
| `space-2` | 8px | `p-2` | Tight internal padding |
| `space-3` | 12px | `p-3` | Compact element padding |
| `space-4` | 16px | `p-4` | Standard element padding |
| `space-5` | 20px | `p-5` | Card internal padding (mobile) |
| `space-6` | 24px | `p-6` | Card internal padding (desktop) |
| `space-8` | 32px | `p-8` | Section padding |
| `space-10` | 40px | `p-10` | Large section padding |
| `space-12` | 48px | `p-12` | Hero padding |
| `space-16` | 64px | `p-16` | Major section breaks |
| `space-20` | 80px | `p-20` | Full-screen section padding |

**Gap scale:** `gap-2` (8px), `gap-3` (12px), `gap-4` (16px), `gap-5` (20px), `gap-6` (24px)

**Section spacing:** `py-12` (mobile), `py-16` (tablet), `py-20` (desktop)

---

## 5. Border Radius Scale

| Token | Value | Usage |
|---|---|---|
| `radius-sm` | 8px (`rounded-lg`) | Badges, small chips, tiny buttons |
| `radius-md` | 12px (`rounded-xl`) | Inputs, selects, small cards |
| `radius-lg` | 16px (`rounded-2xl`) | Standard cards, modals |
| `radius-xl` | 20px (`rounded-[20px]`) | Feature cards, drawers |
| `radius-2xl` | 24px (`rounded-3xl`) | Hero cards, login card |
| `radius-pill` | 9999px (`rounded-full`) | Buttons (all), nav pills, chips, tags |

---

## 6. Shadows & Elevation

```css
/* 5-level elevation system */
--shadow-0:   none;                                                            /* Flat */
--shadow-1:   0 1px 2px rgba(28,43,54,0.04), 0 1px 3px rgba(28,43,54,0.03); /* Chips, badges */
--shadow-2:   0 2px 8px rgba(28,43,54,0.06), 0 1px 3px rgba(28,43,54,0.04); /* Cards (default) */
--shadow-3:   0 8px 24px rgba(28,43,54,0.09), 0 2px 8px rgba(28,43,54,0.05);/* Cards (hover) */
--shadow-4:   0 16px 40px rgba(28,43,54,0.12), 0 4px 12px rgba(28,43,54,0.07);/* Modals, drawers */
--shadow-5:   0 24px 64px rgba(28,43,54,0.18), 0 8px 24px rgba(28,43,54,0.1);/* Elevated modals */
```

---

## 7. Layout System

### Container Widths

| Context | Max Width | Tailwind |
|---|---|---|
| Narrow content (forms, auth) | 448px | `max-w-md` |
| Standard content | 672px | `max-w-2xl` |
| Wide content (dashboard) | 896px | `max-w-4xl` |
| Full app (page layout) | 1152px | `max-w-5xl` |
| Max app (admin, homepage) | 1280px | `max-w-6xl` |

### Grid Systems

```
Mobile (< 768px):  Single column, full-width
Tablet (768–1024): 2-column grid for cards
Desktop (1024+):   3-column for feature cards, 12-column for dashboards
```

### Responsive Breakpoints (Tailwind v4)

```
sm:  640px   — Larger phones, phablets
md:  768px   — Tablet portrait, mobile nav → desktop nav
lg:  1024px  — Tablet landscape, full grid layouts
xl:  1280px  — Desktop, full sidebar
2xl: 1536px  — Large desktop
```

### Application Shell Layout

```
┌─────────────────────────────────────────────────────┐
│  Navbar (sticky, 56px desktop / 52px mobile)        │
├─────────────────────────────────────────────────────┤
│  [OfflineBanner — conditional]                       │
├─────────────────────────────────────────────────────┤
│                                                      │
│  <main> (flex-1, scrollable)                        │
│    Page content with max-width containers            │
│                                                      │
├─────────────────────────────────────────────────────┤
│  Footer (not on /chat) — 48px                       │
└─────────────────────────────────────────────────────┘
│  MobileBottomNav (fixed, md:hidden, 64px)           │
└─────────────────────────────────────────────────────┘
```

---

## 8. Component Design Standards

### Buttons

```
Primary:    Background: --color-forest, Text: white, Radius: pill
            Hover: --color-forest-deep + translateY(-1px)
            Active: scale(0.97)
            Focus: ring-2 ring-forest ring-offset-2
            Min-height: 48px
            Font: 0.9375rem, font-weight: 600

Secondary:  Background: --color-surface, Text: --color-text-primary
            Border: --color-border-medium
            Hover: --color-surface-raised + border-brand
            Min-height: 48px

Emergency:  Background: --color-emergency, Text: white
            Hover: #A82E2A, shadow intensifies
            Never animated (animation dilutes urgency signal)
            Min-height: 56px (larger than standard for critical actions)

Ghost:      No background, no border
            Hover: --color-forest-subtle background
            Used for: cancel actions, secondary navigation
```

### Cards

```
Base card:          Background: --color-surface
                    Border: 1px --color-border-subtle
                    Radius: radius-lg (16px)
                    Shadow: --shadow-2

Interactive card:   Same as base + hover:
                    Border → --color-border-brand
                    Shadow → --shadow-3
                    translateY(-2px)
                    Transition: 200ms cubic-bezier(0.16, 1, 0.3, 1)

Feature card:       Radius: radius-xl (20px)
                    Used for homepage 6-service cards

Triage Red card:    Background: --color-emergency-bg
                    Border: --color-emergency-border
                    Text: --color-emergency-text
                    Left border accent: 4px solid --color-emergency

Triage Yellow card: Background: --color-warning-bg
                    Border: --color-warning-border
                    Left border accent: 4px solid --color-warning

Triage Green card:  Background: --color-success-bg
                    Border: --color-success-border
                    Left border accent: 4px solid --color-success
```

### Inputs

```
Default:    Background: --color-surface
            Border: 1px --color-border-medium
            Radius: radius-md (12px)
            Padding: 12px 16px
            Min-height: 48px
            Font: --text-body (0.9375rem)
            
Focus:      Border → --color-forest
            Ring: 0 0 0 3px rgba(22,78,65,0.15)
            
Error:      Border → --color-emergency
            Ring: 0 0 0 3px rgba(197,59,54,0.15)
            
Disabled:   Background: --color-surface-raised
            Opacity: 0.6
            Cursor: not-allowed
```

### Navigation Pills (Top Nav)

```
Container:  Background: rgba(0,0,0,0.04) dark:rgba(255,255,255,0.06)
            Border: rgba(0,0,0,0.04)
            Radius: pill
            Padding: 4px
            
Item active: Background: --color-forest, Text: white, Radius: pill
Item rest:   Text: --color-text-primary
             Hover: --color-forest-subtle background
             Transition: 150ms
```

### Badges & Tags

```
Triage Red:    Background: --color-emergency-bg, Text: --color-emergency-text
               Border: --color-emergency-border, Radius: pill
               
Triage Yellow: Background: --color-warning-bg, Text: --color-warning-text

Triage Green:  Background: --color-success-bg, Text: --color-success-text

Role badges:   Patient/Mitra → Forest green
               ASHA Worker → Gold
               Admin → Deep Indigo
```

### Toast Notifications

```
Success: Green left border, --color-success icon
Error:   Red left border, --color-emergency icon  
Warning: Amber left border, --color-warning icon
Info:    Blue left border, --color-info icon
Duration: 4000ms default, 8000ms for critical messages
Position: top-right (desktop), top-center (mobile)
```

### Skeleton Loaders

```
Base: --color-surface-raised with shimmer animation
Shimmer: 1.8s linear infinite gradient sweep
Radius: matches the actual component's radius
```

---

## 9. Motion System

### Duration Scale

```
instant:    0ms      — Immediate state changes (toggle states)
fast:       100ms    — Micro-interactions (button press feedback)
normal:     200ms    — Standard transitions (hover states, color changes)
moderate:   280ms    — Component transitions (dropdowns, tooltips)
slow:       350ms    — Modal appear/dismiss, drawer slide
deliberate: 500ms    — Page transitions, section reveals
```

### Easing Functions

```css
--ease-spring:   cubic-bezier(0.16, 1, 0.3, 1);     /* Natural spring - buttons, cards */
--ease-smooth:   cubic-bezier(0.4, 0, 0.2, 1);       /* Material smooth - standard transitions */
--ease-enter:    cubic-bezier(0, 0, 0.2, 1);         /* Deceleration - elements entering */
--ease-exit:     cubic-bezier(0.4, 0, 1, 1);         /* Acceleration - elements leaving */
--ease-linear:   linear;                              /* Linear - orb rotation, progress */
```

### Animation Principles

1. **Purpose over decoration** — every animation communicates a state change
2. **Never animate triage indicators** — colors change instantly; no transition on emergency state
3. **The Orb is the UI's heartbeat** — its animation is the most carefully designed motion
4. **Enter animations are gentle** — fade + slight upward translate (6px, 300ms)
5. **Exit animations are faster** — 180ms, fade only
6. **Breathing animations use ease-in-out** — biological rhythms don't use spring curves
7. **Loading states pulse slowly** — 2.5s infinite, low amplitude

### Orb Animation States

```
idle:      Breathing halo, 4.5s, scale 1→1.32, opacity 0.18→0.35
listening: Faster breathing, 2.0s, scale 1→1.4
thinking:  Slow rotation + scale, 3s linear infinite
speaking:  Fast breathing, 1.4s, scale 1→1.3, with sound wave bars
emergency: Urgent pulse, 0.85s, with ring animation
```

### Reduced Motion

```css
@media (prefers-reduced-motion: reduce) {
  /* All animations stop — clinical info must never rely on motion */
  *, ::before, ::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
  /* Exception: spinner on loading states can keep rotating slowly */
  .animate-spin {
    animation-duration: 2s !important;
  }
}
```

### Component-Specific Motion

| Component | Animation | Duration | Easing |
|---|---|---|---|
| Modal appear | scale(0.95)→scale(1) + fade | 220ms | --ease-spring |
| Modal dismiss | scale(1)→scale(0.97) + fade-out | 180ms | --ease-exit |
| Drawer slide in | translateX(100%)→translateX(0) | 280ms | --ease-enter |
| Drawer slide out | translateX(0)→translateX(100%) | 220ms | --ease-exit |
| Dropdown appear | translateY(-4px)→translateY(0) + fade | 180ms | --ease-spring |
| Page transition | opacity 0→1 + translateY(6px→0) | 300ms | --ease-spring |
| Skeleton shimmer | background-position sweep | 1.8s | linear infinite |
| Toast enter | translateY(-8px)→translateY(0) + fade | 300ms | --ease-spring |
| Button press | scale(1)→scale(0.97) | 100ms | --ease-spring |
| Card hover lift | translateY(0)→translateY(-2px) | 200ms | --ease-smooth |
| Orb state change | morphing animation between states | 400ms | --ease-smooth |
