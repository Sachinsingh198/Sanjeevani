# Sanjeevani navigation review

[Desktop](desktop.png) · [Explore](explore.png) · [Hindi at 140%](large-hi.png) · [Mobile Hindi](mobile-hi.png) · [AI Care sheet](ai-sheet.png) · [Mobile consultation](consult.png) · [Patient dashboard](dashboard.png)

## Design decisions

The earlier desktop and mobile menus used different route lists. Scaling up the text could hide desktop navigation. Both layouts now share a route model. It switches to compact controls as the available space per label decreases. Patients reach their dashboard through My Health. ASHA and admin users also get their workspaces there. The logo and mobile Home return to the appropriate role's home.

AI Care includes the agent and Saathi, which offers companion chat, voice and stories. Explore groups Screening, Wellness and About & safety. Consult opens chat directly. Signed-out visitors see Sign in in place of an avatar. On mobile, notifications and preferences live in the menu. The five persistent tabs sit below the consultation composer. SOS 108 stays in the top bar.

The new header uses quiet surfaces, a single active pill and 48px targets. The existing light and dark themes retain their contrast and motion controls. The optional sky effect draws a small light map once on supported desktop devices and falls back to CSS. There is no navigation WebGL loop.

## Modified files

Paths below are relative to `frontend/`.

| Files | Change |
| --- | --- |
| `src/components/Navbar.jsx`, `MobileBottomNav.jsx`, `NavigationControls.jsx`, `useNavigation.js`, `navigation.css` | Shared route definitions, role-aware labels and links, menus, bottom sheets, settings, animation and styling |
| `src/App.jsx`, `src/components/ProtectedRoute.jsx`, `src/pages/Login.jsx` | Responsive shell, reduced-motion transitions, sign-out race fix and profile return path |
| `src/components/NotificationCenter.jsx`, `PwaInstallPrompt.jsx` | Bell and badge presentation, bottom bar clearance |
| `index.html`, `src/index.css`, `src/design-system/buttons.css`, `src/context/ThemeContext.jsx` | Single localized skip link, shared palette, theme metadata and removal of obsolete header rules |
| `src/pages/Home.jsx`, `home.css`, `src/components/visuals/Valley.jsx`, `skyLight.js` | Removed duplicate SOS link, kept 104 and added optional sky lighting |
| `tests/navigation.mjs`, `tests/workspace-review.mjs` | Navigation regression suite and updated tablet notification flow |

## Validation

- Production build and PWA generation passed. Vite warned about the main JavaScript chunk at 561.70 kB minified and 180.39 kB gzip.
- ESLint passed with five existing Fast Refresh warnings in UI re-export files. No frontend type-check script or TypeScript configuration is present.
- Playwright in Edge checked header and tab widths at 320, 375, 390, 768, 1024, 1440 and 1920 px with English and Hindi at both 100% and 140% text scale.
- The navigation suite exercised keyboard movement and focus return, language and theme controls, contrast, reduced motion, reminders, demo SOS, simulated sign-in, sign-out, role restrictions, route aliases and fallback routing. It intercepted both SOS requests. Opening SOS initiates the existing backend alert request. No real emergency, SMS or email service was contacted.
- The 13-page audit found no horizontal overflow at its five sampled widths and no axe violations in its sampled mobile states. Additional axe scans covered the header, Explore menu, mobile tabs and settings sheet. Automated scans cannot establish complete WCAG compliance.
- Checklist, responsive care, consultation delivery, workspace, notification engine and yoga measurement tests passed. The existing `e2e-safety-a11y.mjs` is empty.
- Tests used simulated services. Live identity providers, OTP delivery, real dispatch and the backend test suite were outside this frontend validation. No backend files or package dependencies changed.

Run the navigation checks with a local Vite or preview server and a Playwright browser channel, for example `node tests/navigation.mjs http://127.0.0.1:5196 msedge` from `frontend/`.
