import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const playwrightModule = await import(pathToFileURL(path.resolve(__dirname, '../frontend/node_modules/playwright/index.mjs')).href);
const { chromium } = playwrightModule;
const DIST_DIR = path.resolve(__dirname, '../frontend/dist');
const OUT_DIR = path.resolve(__dirname, 'responsiveness_previews');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

// 1. Simple static file server for dist/
const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  let urlClean = req.url.split('?')[0].replace(/^\/+/, '');
  let filePath = path.join(DIST_DIR, urlClean);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath);
  const type = MIME[ext] || 'application/octet-stream';

  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  } catch (err) {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(0, async () => {
  const PORT = server.address().port;
  const BASE_URL = 'http://localhost:' + PORT;
  console.log(`Test server running at ${BASE_URL}`);

  try {
    const browser = await chromium.launch({
      channel: 'msedge',
      headless: true,
    });

    const viewports = [
      { name: 'mobile_390', width: 390, height: 844 },
      { name: 'tablet_768', width: 768, height: 1024 },
      { name: 'desktop_1280', width: 1280, height: 800 },
    ];

    const routes = ['/', '/about', '/login', '/register'];

    for (const vp of viewports) {
      console.log(`\nTesting viewport: ${vp.name} (${vp.width}x${vp.height})`);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();

      for (const route of routes) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(600);

        // Check horizontal overflow
        const overflow = await page.evaluate(() => {
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            hasOverflow: document.documentElement.scrollWidth > window.innerWidth,
          };
        });

        console.log(`  Route: ${route} | scrollWidth: ${overflow.scrollWidth} | innerWidth: ${overflow.innerWidth} | overflow: ${overflow.hasOverflow ? 'FAIL ❌' : 'PASS ✅'}`);

        // Capture screenshot
        const screenshotName = `${vp.name}_${route.replace(/\//g, '_') || 'home'}.png`;
        await page.screenshot({
          path: path.join(OUT_DIR, screenshotName),
          fullPage: false,
        });
      }

      await context.close();
    }

    await browser.close();
    console.log('\nAll responsiveness checks completed! Screenshots saved to scratch/responsiveness_previews/');
  } catch (err) {
    console.error('Test error:', err);
  } finally {
    server.close();
    process.exit(0);
  }
});
