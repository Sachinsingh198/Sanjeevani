# Tools & Libraries — Sanjeevani 2.0

> **Document status:** Phase 7 — Tool Research & Recommendations  
> **Principle:** Recommend only what genuinely solves a real problem. No cargo-cult dependencies.

---

## Evaluation Criteria

A tool is recommended only if it:
1. Solves a **real, documented problem** in this audit
2. Is **actively maintained** (last release < 12 months)
3. Has **good TypeScript/JavaScript compatibility**
4. Does NOT significantly increase bundle size without commensurate benefit
5. Is **compatible with React 19, Tailwind CSS v4, and Vite 8**

---

## A. Animation

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **Framer Motion 13.x** | Page transitions, modal animations, gesture support | Already installed. `AnimatePresence` for route transitions, `motion.div` for layout animations | Zero — already installed | ✅ **Essential — already present, use more systematically** |
| GSAP | Complex timeline animations | Overkill for Sanjeevani's needs; much heavier than Framer Motion | High — additional 50kb+ bundle | ❌ Not recommended |
| CSS animations (via Tailwind) | Micro-interactions, shimmer effects | Zero-cost, already in use | Zero | ✅ **Essential — continue using for simple animations** |

**Recommendation:** Framer Motion is already installed and sufficient. Establish consistent usage patterns:
- `AnimatePresence` + `motion.div` for modal/drawer enter/exit
- `useAnimation` for orb state transitions
- `motion.button` for the primary CTA with spring physics
- Never use GSAP — adds unnecessary weight for rural low-bandwidth users

---

## B. UI Component Libraries

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **Radix UI Primitives** | Accessible headless primitives for Dialog, Dropdown, Tooltip, etc. | Solves the critical missing focus-trap and ARIA problem in modals/dropdowns. Zero visual opinions — style with Tailwind. | Low — install individual packages | ✅ **Highly Recommended** |
| **shadcn/ui** | Pre-built accessible components using Radix UI + Tailwind | A thin layer on Radix UI that generates component code into your project. Good for Dialog, Select, Tabs, Tooltip | Low — copy component files | ⚠️ **Optional — useful for rapid development but adds opinionated defaults** |
| Headless UI | Tailwind-native accessible components | Alternative to Radix — good but Radix has better ARIA coverage | Low | ⚠️ **Optional** |
| Chakra UI / MUI | Full component libraries | Too opinionated, too heavy (100kb+), conflicts with existing Tailwind design system | Very High | ❌ Not recommended |

**Recommendation:** Install **Radix UI** for the specific components that have accessibility gaps:
```bash
npm install @radix-ui/react-dialog
npm install @radix-ui/react-dropdown-menu
npm install @radix-ui/react-tabs
npm install @radix-ui/react-tooltip
npm install @radix-ui/react-select
```

These Radix primitives solve the focus-trap, ARIA, and keyboard navigation problems identified in the audit without imposing any visual style.

---

## C. Icons

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **Lucide React 1.44.0** | General UI icons | Already installed, comprehensive, well-maintained | Zero — already installed | ✅ **Essential — already present** |
| Phosphor Icons | Alternative icon set with multiple weights | Good alternative but duplicates Lucide | Medium | ❌ Not needed — Lucide is sufficient |

**Recommendation:** Continue with Lucide. The 1.44.0 version already installed is excellent. Ensure icons always have `aria-hidden="true"` when decorative, and `aria-label` when standalone.

---

## D. Forms & Validation

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **React Hook Form** | Form state management, validation, error handling | Solves the critical register/login form UX problems. Minimal re-renders, TypeScript friendly, works with controlled/uncontrolled inputs | Low — straightforward API | ✅ **Essential** |
| **Zod** | Schema-based TypeScript validation | Pairs perfectly with React Hook Form. Define form schemas as Zod objects, get type-safe validation | Low | ✅ **Essential** |
| `@hookform/resolvers` | Bridges Zod schemas to React Hook Form | Required connector package | Zero | ✅ **Essential** |
| Yup | Alternative schema validation | Older, heavier than Zod | Low | ❌ Prefer Zod |
| Formik | Form state management | Older than React Hook Form, more re-renders | Medium | ❌ Not recommended |

**Installation:**
```bash
npm install react-hook-form zod @hookform/resolvers
```

**Usage pattern for Register.jsx:**
```javascript
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
```

---

## E. Visualizations

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **Recharts 3.x** | Statistical charts for admin dashboard | Already installed. Well-maintained, declarative API, responsive by default | Zero — already installed | ✅ **Essential — already present** |
| Visx | Low-level D3 abstraction | Overkill — Recharts covers all Sanjeevani's charting needs | High | ❌ Not needed |
| Chart.js | Alternative charting | Heavier than Recharts, less React-native | Medium | ❌ Not needed |

**Recommendation:** Recharts is sufficient. For the `TierDistributionChart`, ensure the charts include proper `aria-label` attributes and fallback text tables for accessibility.

---

## F. Design Utilities

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **clsx + tailwind-merge** | Conditional class management | Already installed. `cn()` utility in lib/utils.js combines these | Zero — already installed | ✅ **Essential — already present** |
| **tailwindcss v4.3.3** | Core styling | Already installed — the new @theme directive approach | Zero | ✅ **Essential** |
| `@tailwindcss/typography` | Prose/markdown typography | Useful for `StructuredBotMessage.jsx` markdown rendering — creates beautiful, readable medical response typography | Low — single plugin | ✅ **Highly Recommended** |
| `focus-trap-react` | Accessible focus management | Solves the focus-trap problem in modals and drawers (alternative: Radix Dialog handles this automatically) | Low | ⚠️ **Optional if using Radix Dialog** |

**Installation:**
```bash
npm install @tailwindcss/typography
```

---

## G. UX Testing & Quality Assurance

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **Playwright** | End-to-end browser testing | Tests the actual application flow, including voice UI states, form submissions, and navigation | Medium — test writing required | ✅ **Highly Recommended** |
| **axe-core + @axe-core/playwright** | Accessibility testing | Automated WCAG 2.2 compliance checking in CI | Low — single import | ✅ **Highly Recommended** |
| **Lighthouse CI** | Performance + accessibility scoring | Monitors bundle size, LCP, CLS, accessibility scores across deployments | Medium — CI integration | ✅ **Highly Recommended** |
| Storybook | Component development and documentation | Useful for building the design system in isolation | High | ⚠️ **Optional — useful once design system is stable** |
| Chromatic | Visual regression testing | Useful for catching unintended visual changes | Medium | ⚠️ **Optional** |

**Installation (testing tools):**
```bash
npm install -D playwright @playwright/test @axe-core/playwright
npx playwright install
```

---

## H. AI-Powered Design and Frontend Tools

| Tool | Purpose | Why useful | Integration cost | Recommendation |
|---|---|---|---|---|
| **Figma MCP** (if Figma used) | Design-to-code, component mapping | Bridges design intent to implementation | Low if Figma is already in use | ⚠️ **Optional** |
| **Context7 MCP** | Real-time library documentation | Provides up-to-date docs for Tailwind v4, React 19, Framer Motion in the agent context | Low — MCP server | ✅ **Recommended for development** |
| **Playwright MCP** | Browser automation for visual QA | Take screenshots, test interactions programmatically | Low — MCP server | ✅ **Recommended for QA phase** |
| v0 by Vercel | AI component generation | Generate initial component code from text descriptions | Zero — web-based | ⚠️ **Optional — useful for rapid prototyping** |

---

## Priority Installation Summary

### Phase A (Immediately — Foundation)
```bash
npm install @radix-ui/react-dialog @radix-ui/react-dropdown-menu @radix-ui/react-tabs
npm install react-hook-form zod @hookform/resolvers
npm install @tailwindcss/typography
```

### Phase B (Before Component Development)
```bash
npm install @radix-ui/react-tooltip @radix-ui/react-select @radix-ui/react-toast
```

### Phase C (QA Phase)
```bash
npm install -D playwright @playwright/test @axe-core/playwright
npx playwright install chromium
```

---

## Compatibility Matrix

| Tool | React 19 | Tailwind v4 | Vite 8 | Notes |
|---|---|---|---|---|
| Framer Motion 13.x | ✅ | ✅ | ✅ | Already installed |
| Radix UI | ✅ | ✅ | ✅ | Style with Tailwind utilities |
| React Hook Form 7.x | ✅ | N/A | ✅ | No CSS dependency |
| Zod 3.x | ✅ | N/A | ✅ | No framework dependency |
| @tailwindcss/typography | ✅ | ✅ (requires @plugin) | ✅ | Requires Tailwind v4 plugin setup |
| Recharts 3.x | ✅ | N/A | ✅ | Already installed |
| Playwright | N/A | N/A | ✅ | Dev dependency only |

---

## What NOT to Install

| Tool | Reason to avoid |
|---|---|
| **GSAP** | Overkill; Framer Motion covers all needs; adds 50kb+ |
| **MUI / Chakra UI** | Too opinionated; conflicts with Tailwind design system; very heavy |
| **Styled Components / Emotion** | Conflicts with Tailwind CSS v4; CSS-in-JS adds runtime overhead |
| **i18next** | The existing `LanguageContext` + `l()` function is sufficient for 3 languages; a full i18n library would add complexity without proportional benefit |
| **Redux / Redux Toolkit** | Zustand is already installed and simpler. No need for Redux in this app |
| **React Query / SWR** | TanStack Query is already in dependencies — ensure it's being used rather than adding SWR |
| **Storybook** | Expensive to set up and maintain. Consider only after the design system is fully stable |
