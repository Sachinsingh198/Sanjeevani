# Sanjeevani 2.0 | Himalayan Digital Sanctuary

13 December 2026 · Local review · [Open the screenshot gallery](index.html) · [Before](before/audit.json) · [After](after/audit.json)

## Scope and audit

I checked the root repository against origin/main at `167b484ea5f80e747e62414ac4b7070358c40231`. I compared local production builds. The deployed Vercel site was not changed. The app already had a dark theme, bottom navigation, a new chat layout, and layered landscapes. This pass preserves those foundations. The most visible changes are on the homepage and in interactive states. Some dashboard and account screens look very similar at the top of the page.

## Changes by phase

| Phase | Finding and implementation | Evidence |
| --- | --- | --- |
| A · Audit and motion | Page wrappers and the router both animated navigation. The router now owns entrances. The motion module exports CSS durations, spring presets, staggering and reduced variants. Immediate routes skip the wait. | [Route audit](after/audit.json) |
| B · Homepage | The valley had little separation between ridges. Sunlight, two layers of mist, a curved foreground, and pointer depth add separation. The desktop flight uses Three.js projection and a smaller 2D canvas. Visibility, data saving and motion settings gate the effect. The consultation actions remain ready during the heading entrance. | [Before](before/home-1440.jpg) · [After](after/home-1440.jpg) · [Hindi](after/home-contrast.jpg) |
| C · Shared controls | Kept existing Framer Motion navigation indicators and native theme transitions. CSS handles focus and disclosure transitions. The reminder form loads on first use and uses Radix focus management. The live banner stays mounted. GSAP animates visible liquid waves on eligible desktops. No scroll interception or new dependency was needed. | [Reminders](flows/reminders.png) · [Mobile](after/home-390.jpg) |
| D · Consultation | Removed the replay of streamed text, unified the voice and chat orb, and made history keyboard accessible. Supplied remedy sources are expandable. Removed a fixed verification claim. Listening uses measured amplitude. Where playback samples are unavailable, a status label conveys the state. Hiding a tab ends the voice session. This remains an AI consultation experience. | [Before](before/mitra-chat-390.jpg) · [After](after/mitra-chat-390.jpg) · [Hindi](after/mitra-chat-contrast.jpg) · [Denied microphone](flows/voice-denied.png) |
| E · Screening and wellness | The framing guide sizes to the preview. A small canvas samples brightness locally for live frames and photos. Missing data no longer appears optimal. Brightness describes the image only. The breathing guide, petal SVG and timer now share elapsed time. Pausing preserves the phase. Chimes and speech can be switched off separately. | [Preview](flows/preview.png) · [Paused](flows/pause.png) |
| F · Dashboards | The seven days fit in one grid with readable dates. Long consultation summaries expand. ASHA workers can jump to red and yellow cases with the existing triage values unchanged. District failures show retry guidance. Visible sectors replace a fixed population estimate. The bars use a shared scale that starts at zero. | [Patient](flows/week.png) · [ASHA](flows/priority.png) · [District](flows/district-offline.png) |
| G · Delivery | Deferred the voice room, pose library, reminder editor and optional monitoring. Validated build, responsive layouts, selected interactions and automated accessibility. | [Final measurements](after/audit.json) |

## Cold-route JavaScript

The entry row counts script and module-preload references in the built HTML. Each route row includes the entry and JavaScript requested by a new Playwright page with a desktop viewport. Each file is counted once per page. Values are in KiB, with gzip computed per file using Node. Route totals are inclusive and should not be added together. Production CSS, assets, service-worker precaching, deferred features, and network latency are outside these figures.

| Route | Raw before | Raw after | Gzip before | Gzip after | Gzip change |
| --- | ---: | ---: | ---: | ---: | ---: |
| HTML entry | 772.5 | 754.7 | 242.2 | 239.9 | -0.9% |
| / | 901.6 | 885.8 | 283.5 | 281.9 | -0.5% |
| /mitra/chat | 1130.5 | 1015.9 | 357.7 | 320.5 | -10.4% |
| /mitra/screen | 904.5 | 886.1 | 290.7 | 288.4 | -0.8% |
| /mitra/wellness | 1158.6 | 990.0 | 365.1 | 319.5 | -12.5% |
| /mitra | 1036.5 | 990.9 | 334.9 | 324.0 | -3.3% |
| /asha | 936.2 | 917.2 | 299.7 | 297.0 | -0.9% |
| /admin | 993.8 | 975.9 | 307.7 | 305.7 | -0.7% |
| /profile | 882.5 | 863.5 | 283.8 | 281.2 | -0.9% |
| /mitra/saathi | 974.2 | 955.6 | 311.6 | 309.3 | -0.7% |
| /ai-care | 976.3 | 957.4 | 304.9 | 302.4 | -0.8% |
| /about | 862.9 | 844.1 | 278.2 | 275.8 | -0.9% |
| /login | 824.0 | 807.8 | 260.7 | 258.9 | -0.7% |
| /register | 813.6 | 795.8 | 258.0 | 255.6 | -0.9% |

## Verification

- Vite production build passed. The largest main chunk is 611.62 kB minified, above Vite’s 500 kB advisory. The PWA generated 93 precache entries totaling 2363.94 KiB. A fresh service worker can fetch lazy chunks independently of route loading.
- Playwright in headless Edge covered 13 routes at 320, 390, 768, 1280 and 1440 CSS pixels. No document overflow or uncaught page errors were reported. Screenshots use 390 and 1440 px, plus 320 px Hindi high contrast captures with reduced motion for home and chat. The gallery includes selected interaction states. Unchanged areas are included to make regressions easier to see.
- axe-core on the 320 px route views checked WCAG 2 A, 2 AA and 2.1 AA tags. The baseline flagged contrast and keyboard access in the patient's weekly strip. No violations were reported in the final scan. This is a limited automated check.
- The motion and sign-in smoke suite checks dynamic reduced motion, the voice entry redirect, guide links and eight widths at normal and enlarged text. Notification and yoga unit checks passed. Lint completed with zero errors and five existing React Refresh warnings on re-export files.
- The workspace checks cover failed surveillance refresh, priority lookup, image upload and retake, breathing pause and resume, theme changes, reminder and history dismissal, simulated microphone refusal and test message submission. The resume test waits for an actual clock update because reduced motion can advance in one-second steps.
- The browser fixtures intercept application APIs, use synthetic identities and return offline responses for most requests. They exercise recovery, layout, and local interactions. The backend health endpoint was checked separately. No backend medical logic was edited.

## Remaining verification

Test real camera framing, audio synchronization, physical mobile keyboards, screen readers, a populated live dashboard and an authenticated end-to-end consultation on staging. The mocked admin view can temporarily show service failure toasts over the heading. Some existing administrative labels remain English. Automated screenshots cannot establish clinical validity, emergency routing correctness or frame rate on a low-end Android phone. The existing e2e-safety-a11y.mjs file was empty, so the new audit runs axe directly.

## Files

- `frontend/src/App.jsx`
- `frontend/src/components/AdminSurveillanceHub.jsx`
- `frontend/src/components/CalmLoader.jsx`
- `frontend/src/components/LiveVoiceRoom.jsx`
- `frontend/src/components/NotificationCenter.jsx`
- `frontend/src/components/SanjeevaniOrb.jsx`
- `frontend/src/components/SessionHistoryDrawer.jsx`
- `frontend/src/components/visuals/Liquid.jsx`
- `frontend/src/components/visuals/Valley.jsx`
- `frontend/src/components/visuals/flight.js`
- `frontend/src/context/ThemeContext.jsx`
- `frontend/src/design-system/motion.js`
- `frontend/src/index.css`
- `frontend/src/lib/mediapipePoseClient.js`
- `frontend/src/main.jsx`
- `frontend/src/pages/AICareAgent.jsx`
- `frontend/src/pages/AdminDashboard.jsx`
- `frontend/src/pages/AshaDashboard.jsx`
- `frontend/src/pages/Chat.jsx`
- `frontend/src/pages/Home.jsx`
- `frontend/src/pages/Login.jsx`
- `frontend/src/pages/PatientDashboard.jsx`
- `frontend/src/pages/Register.jsx`
- `frontend/src/pages/Screening.jsx`
- `frontend/src/pages/WellnessStudio.jsx`
- `frontend/src/pages/consultation.css`
- `frontend/src/pages/home.css`
- `frontend/tests/workspace-review.mjs`
- `frontend/src/components/NotificationDrawer.jsx`
- `frontend/src/lib/monitoring.js`
- `frontend/src/lib/reminderPresentation.js`
- `frontend/tests/sanctuary-audit.mjs`
- `design-review/index.html`, `design-review/implementation.md` and the `before`, `after` and `flows` evidence folders

## Reproduce

From `frontend` with dependencies installed and the local development server on port 5192, run the following. Use separate output directories to retain comparisons.

```powershell
npm.cmd run lint
node --test tests/notification-engine.test.mjs
node tests/yoga-measurement.mjs
npm.cmd run build
node tests/sanctuary-audit.mjs msedge ../design-review/recheck
node tests/responsive-care.mjs http://127.0.0.1:5192 msedge
node tests/workspace-review.mjs http://127.0.0.1:5192 msedge ../design-review/recheck-flows
```

