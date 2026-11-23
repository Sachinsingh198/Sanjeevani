import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const DIST_DIR = path.resolve('frontend/dist');
const SCREENSHOT_DIR = path.resolve('scratch/audit-screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

// 1. Static file server with SPA routing for frontend/dist
const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];
  let filePath = path.join(DIST_DIR, urlPath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    filePath = path.join(DIST_DIR, 'index.html'); // SPA fallback
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch (err) {
    res.writeHead(500);
    res.end('Server error: ' + err.message);
  }
});

const PORT = 4173;
server.listen(PORT, async () => {
  console.log(`Static server running on http://localhost:${PORT}`);

  const browser = await chromium.launch({
    channel: 'msedge', // use system Edge
    headless: true,
  });

  const viewports = [
    { name: 'mobile_360', width: 360, height: 740 },
    { name: 'tablet_768', width: 768, height: 1024 },
    { name: 'desktop_1280', width: 1280, height: 800 },
  ];

  const themes = ['light', 'dark', 'high-contrast'];

  const routes = [
    { path: '/', role: 'public', name: 'Home' },
    { path: '/login', role: 'public', name: 'Login' },
    { path: '/register', role: 'public', name: 'Register' },
    { path: '/about', role: 'public', name: 'About' },
    { path: '/mitra', role: 'patient', name: 'PatientDashboard' },
    { path: '/mitra/chat', role: 'patient', name: 'Chat' },
    { path: '/mitra/screen', role: 'patient', name: 'Screening' },
    { path: '/mitra/wellness', role: 'patient', name: 'WellnessStudio' },
    { path: '/mitra/saathi', role: 'patient', name: 'Companion' },
    { path: '/asha', role: 'asha', name: 'AshaDashboard' },
    { path: '/admin', role: 'admin', name: 'AdminDashboard' },
    { path: '/profile', role: 'patient', name: 'Profile' },
  ];

  const axeResults = {};
  const capturedScreenshots = [];

  for (const route of routes) {
    console.log(`\n--- Auditing Route: ${route.name} (${route.path}) ---`);
    axeResults[route.name] = { path: route.path, violationsByTheme: {} };

    for (const theme of themes) {
      for (const vp of viewports) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: 1,
        });

        const page = await context.newPage();

        // Mock backend API responses so pages render without backend error
        await page.route('**/api/v1/auth/me', (r) => {
          r.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              id: 'usr-1',
              name: 'कमला देवी (Kamla Devi)',
              phone: '9876543210',
              role: route.role === 'public' ? 'patient' : route.role,
              village: 'Gopeshwar',
              district: 'Chamoli',
            }),
          });
        });

        await page.route('**/api/v1/sessions**', (r) => {
          r.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([
              {
                conversationId: 'conv-test-1',
                summary: 'Severe chest discomfort and cough',
                tier: 'Yellow',
                updatedAt: new Date().toISOString(),
                phase: 'INTAKE',
              },
            ]),
          });
        });

        await page.route('**/api/**', (r) => {
          r.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ success: true, data: [] }),
          });
        });

        // Set auth tokens in localStorage before navigation if needed
        await page.addInitScript((role) => {
          if (role !== 'public') {
            const exp = Math.floor(Date.now() / 1000) + 86400;
            const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
            const payload = btoa(JSON.stringify({ sub: 'usr-1', role: role, exp }));
            const mockJwt = `${header}.${payload}.signature`;
            localStorage.setItem('sanjeevani_token', mockJwt);
            localStorage.setItem('sanjeevani_user_role', role);
          } else {
            localStorage.removeItem('sanjeevani_token');
          }
          localStorage.setItem('sanjeevani_onboarding_completed', 'true');
        }, route.role);

        await page.goto(`http://localhost:${PORT}${route.path}`, {
          waitUntil: 'networkidle',
        });

        // Apply theme class
        await page.evaluate((th) => {
          const html = document.documentElement;
          html.classList.remove('dark', 'high-contrast');
          if (th === 'dark') html.classList.add('dark');
          if (th === 'high-contrast') html.classList.add('high-contrast');
        }, theme);

        await page.waitForTimeout(300); // allow paint & transitions

        // Take screenshot
        const screenshotName = `${route.name}_${vp.name}_${theme}.png`;
        const screenshotPath = path.join(SCREENSHOT_DIR, screenshotName);
        await page.screenshot({ path: screenshotPath, fullPage: false });
        capturedScreenshots.push(screenshotName);

        // Run axe audit on desktop light & high-contrast once per route
        if (vp.name === 'desktop_1280') {
          try {
            const results = await new AxeBuilder({ page }).analyze();
            axeResults[route.name].violationsByTheme[theme] = {
              totalViolations: results.violations.length,
              violations: results.violations.map((v) => ({
                id: v.id,
                impact: v.impact,
                description: v.description,
                help: v.help,
                helpUrl: v.helpUrl,
                nodesCount: v.nodes.length,
                sampleNode: v.nodes[0] ? v.nodes[0].html.slice(0, 150) : null,
              })),
            };
            console.log(
              `  [Axe a11y] ${route.name} (${theme}): ${results.violations.length} violations`
            );
          } catch (err) {
            console.error(`  [Axe error] ${route.name}:`, err.message);
          }
        }

        await context.close();
      }
    }
  }

  await browser.close();
  server.close();

  // Save audit data
  const summaryFile = path.resolve('scratch/axe-audit-summary.json');
  fs.writeFileSync(
    summaryFile,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        totalScreenshots: capturedScreenshots.length,
        screenshots: capturedScreenshots,
        axeResults,
      },
      null,
      2
    )
  );
  console.log(`\nAudit completed successfully!`);
  console.log(`Screenshots saved: ${capturedScreenshots.length} files in ${SCREENSHOT_DIR}`);
  console.log(`Summary written to ${summaryFile}`);
  process.exit(0);
});
