# Sanjeevani AI — UI Redesign Reference Index & Inspiration Mapping

This document catalogs the design references, aesthetic rationales, and design system tokens synthesized from the Sanjeevani UI Reference Bundle and industry benchmarks.

---

## 1. Reference Architecture & Synthesis

| Benchmark / Reference | Domain / Inspiration | Core UX Affordances Adopted in Sanjeevani |
|---|---|---|
| **One Medical** | Healthcare Trust & Service Positioning | Clean clinical presentation, warm typography, high trust badges, non-alarmist health guidance, and clear action pathways. |
| **Apple Health** | Health Data Hierarchy & Summary Cards | Clear metrics display (sparklines, trends, vital status), modular card grids, discrete summary cards, rounded pill badges. |
| **Headspace** | Warmth, Approachability & Wellness UX | Gentle pastel containers, soothing micro-copy, supportive friendly tone for emotional companionship and mindfulness. |
| **Calm** | Focused Meditation & Ambient UI | Serene natural soundscape player, uninterrupted breathing visualizers, distraction-free timers, and peaceful typography. |
| **Ada Health** | Structured Clinical Symptom Assessment | Step-by-step progressive triage, symptom clarification chips, clear distinction between home remedies and urgent escalations. |
| **Google Lens** | Camera-Guided Computer Vision | Camera viewport targeting reticles, clear framing instructions ("Position face / eye inside the frame"), real-time capture feedback. |
| **Nike Training Club** | Guided Movement & Physical Wellness | Structured yoga flow cards, visual progression timers, rep counts, real-time posture alignment cues with pause/resume controls. |
| **Material Design 3** | Accessibility & Responsive Foundations | Adaptive breakpoints (360px to 1440px), semantic states, WCAG 2.2 AA contrast ratios, min 48px touch targets, scalable typography. |
| **Linear** | Professional Dashboard Hierarchy | Dense, structured desktop navigation, collapsible sidebars, keyboard shortcuts, fast status filters for ASHA & Admin portals. |
| **Grafana** | Surveillance & Epidemiological Monitoring | Clean data density for disease surveillance, epidemic heatmaps, alert acknowledgment queues, system health telemetry. |

---

## 2. Design Tokens & Color Palette

The redesign establishes a unified palette honoring Himalayan serenity and clinical rigor:

```css
:root {
  /* Core Brand Colors */
  --color-canvas: #F7F5EE;        /* Warm Ivory (Canvas background) */
  --color-primary: #164E41;       /* Forest Green (Primary brand & key actions) */
  --color-primary-dark: #0F372E;  /* Deep Forest (Headings & active states) */
  --color-sage: #DCEEE6;          /* Sage (Soft container tints, pill backgrounds) */
  --color-sage-subtle: #EBF5F0;   /* Pale Sage (Card backgrounds, subtle highlights) */
  --color-amber: #E4B66B;         /* Amber (Warm clinical highlights & AYUSH accents) */
  --color-amber-light: #FBF4E7;   /* Amber tint for warm banners */
  --color-slate: #243746;         /* Slate (High-contrast typography & dark nav) */
  --color-muted: #576B7A;         /* Slate Muted (Subtitles, secondary labels) */
  
  /* Semantic Tiers & Clinical States */
  --color-tier-green: #2F855A;    /* Tier 1 / Green: Home AYUSH Care */
  --color-tier-yellow: #C08A3E;   /* Tier 2 / Yellow: PHC / 104 Teleconsultation */
  --color-tier-red: #C53B36;      /* Tier 3 / Red: 108 Emergency Ambulance */
  --color-emergency: #C53B36;     /* Emergency SOS (108 Ambulance) */
  
  /* Surfaces & Borders */
  --color-surface: #FFFFFF;
  --color-surface-muted: #F2F0E6;
  --color-border: rgba(36, 55, 70, 0.10);
  --color-border-strong: rgba(36, 55, 70, 0.20);
}
```

---

## 3. Responsive Breakpoint Matrix

| Target Viewport | Screen Category | Layout Strategy |
|---|---|---|
| **360px** | Ultra-compact Android (e.g. Redmi Go, JioPhone Next) | Single column, edge-to-edge cards with 12px padding, bottom navigation, minimum 48px touch targets. |
| **390px** | Standard Mobile (e.g. iPhone 13/14/15, Galaxy S23) | Single column, stacked cards, prominent voice buttons, floating sticky action buttons. |
| **768px** | Tablet & Small Laptops (e.g. iPad Mini, Surface Go) | 2-column adaptive grid, side-by-side symptom and history cards, compact collapsible sidebar. |
| **1024px** | Desktop / Clinician Workstation | 3-column triage layout, persistent left sidebar navigation, dual-pane consultation & reference viewer. |
| **1440px** | High-Res Monitor / Admin Surveillance Room | Multi-column surveillance hub, wide epidemiological charts, expanded health audit tables. |

---

## 4. Accessibility Principles

1. **Voice-First Primacy**:
   - Single-tap or hands-free voice consultation available from Home, Patient Dashboard, and Chat.
   - Text-to-speech audio playback for all bot recommendations, ensuring low-literacy citizens can hear instructions clearly.
2. **Elderly & Rural Accessibility**:
   - High-contrast Sunlight Mode for outdoor mountain fields.
   - Dynamic rem-based font scaling (0.9x to 1.4x) with `textScale` applied to document root.
   - Multilingual support across English, Pure Hindi, and Hinglish with regional vocabulary support for Garhwali and Kumaoni.
   - Touch targets strictly $\ge 48\text{px} \times 48\text{px}$.
3. **Medical Transparency**:
   - Diagnostic uncertainty and screening limitations explicitly communicated on every result.
   - Disclaimers stating camera analysis is a non-invasive preliminary check and does not replace lab blood work or medical doctor diagnosis.
