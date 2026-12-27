import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import { chromium } from 'playwright'

const [, , base, channel] = process.argv
const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
const rewrite = new RegExp('^' + config.rewrites[0].source + '$')
for (const url of ['/', '/try', '/doctor/login', '/care/nearby']) assert.match(url, rewrite)
for (const url of ['/assets/old.js', '/assets/old', '/sw.js', '/styles.css', '/models/pose.task'])
  assert.doesNotMatch(url, rewrite)

const browser = await chromium.launch({ channel })

async function open(serviceWorkers) {
  const page = await browser.newPage({ serviceWorkers, reducedMotion: 'reduce' })
  await page.context().route('**/*', route =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
  )
  await page.addInitScript(() => {
    localStorage.sanjeevani_ui_lang = 'en'
    sessionStorage.sanjeevani_splash_seen = '1'
  })
  return page
}

try {
  // Simulate HTML returned for an expired module. Test before React can mount.
  for (const [module, persistent] of [['index', false], ['react-dom', false], ['index', true]]) {
    const page = await open('block')
    let attempts = 0
    await page.route('**/assets/' + module + '-*.js', route => {
      attempts++
      if (persistent || attempts === 1)
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Old build</title>' })
      return route.continue()
    })
    const url = base + '/try?mode=tour#start'
    await page.goto(url, { waitUntil: 'commit' })
    await page.locator(persistent ? '#load-recovery button:first-of-type' : '.valley-pin').first().waitFor()
    assert.equal(page.url(), url)
    assert.equal(attempts, 2)
    if (persistent) {
      await page.unrouteAll()
      await page.locator('#load-recovery button:first-of-type').click()
      await page.locator('.valley-pin').first().waitFor()
    }
    await page.context().close()
  }

  const page = await open('allow')
  const tour = page.locator('.valley-pin').first()
  await page.goto(base + '/try')
  await tour.waitFor()
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  // A simulated prior runtime cache contains the wrong MIME type for the current entry.
  await page.evaluate(async () => {
    const cache = await caches.open('sanjeevani-static-assets')
    const url = document.querySelector('script[type="module"]').src
    await cache.put(url, new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }))
  })
  const online = await page.goto(base + '/try')
  assert.equal(online.status(), 200)
  await tour.waitFor()
  await page.context().setOffline(true)
  const offline = await page.goto(base + '/try?offline=1')
  assert.ok(offline.fromServiceWorker())
  await tour.waitFor()
  assert.equal(await page.locator('#load-recovery').isVisible(), false)
  console.log('Module retry, recovery UI, route matching and offline startup passed')
} finally {
  await browser.close()
}
