// Run against Vite with node tests/mobile-rendering.mjs <url> [chrome]
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'

const [, , base = 'http://127.0.0.1:5173', channel] = process.argv
const browser = await chromium.launch({ channel })
try {
  const page = await browser.newPage({
    viewport: { width: 349, height: 740 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    sessionStorage.sanjeevani_splash_seen = '1'
    localStorage.sanjeevani_ui_lang = 'en'
    window.google = { accounts: { id: {
      initialize() {},
      renderButton(container, { width }) {
        const button = document.createElement('button')
        button.id = 'google-fixture'
        button.style.width = width + 'px'
        button.textContent = 'Continue with Google'
        container.appendChild(button)
      },
    } } }
  })
  await page.route('**/*', route => {
    const request = route.request()
    const { origin, pathname } = new URL(request.url())
    if (origin === new URL(base).origin && !['xhr', 'fetch'].includes(request.resourceType())) return route.continue()
    if (pathname.endsWith('/auth/google/config')) return route.fulfill({ json: { client_id: 'fixture' } })
    if (pathname.endsWith('/auth/captcha')) return route.fulfill({ json: {
      captcha_id: 'fixture',
      svg_data_uri: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><text y="20">5 + 2</text></svg>'),
    } })
    return route.fulfill({ json: pathname.endsWith('/health') ? { status: 'ok' } : [] })
  })

  // Physical GPU artifacts cannot be asserted in headless Chrome. Guard the
  // layer-generating styles and check the hit targets after scrolling back.
  async function checkScroll(targets) {
    await page.evaluate(() => document.fonts.ready)
    for (const selector of [...targets, ...targets.slice(0, -1).reverse()]) {
      await page.locator(selector).first().evaluate(async el => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const rect = el.getBoundingClientRect()
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        if (!el.contains(hit)) throw new Error('Obscured control ' + el.outerHTML.slice(0, 90))
      })
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width)
    const masked = await page.locator('button, [role=button], a, .glass-lens').evaluateAll(elements =>
      elements.filter(el => getComputedStyle(el, '::before').maskImage !== 'none').map(el => el.className))
    assert.deepEqual(masked, [])
  }

  await page.goto(base)
  await page.locator('.hero-actions').waitFor()
  assert.equal(await page.locator('.hero-actions a').count(), 2)
  assert.equal(await page.locator('.glass-lens').first().evaluate(el => getComputedStyle(el, '::after').content), 'none')
  assert.equal(await page.locator('.stage *').evaluateAll(nodes =>
    nodes.some(el => getComputedStyle(el).backdropFilter !== 'none')), false)
  for (const width of [349, 320, 390, 1024]) {
    await page.setViewportSize({ width, height: 740 })
    await checkScroll(['.hero-actions .btn-secondary', '#video-walkthroughs button[aria-pressed]', 'footer button'])
    assert.ok(await page.locator('.stage h3').first().evaluate(el => el.scrollWidth <= el.clientWidth))
    if (width < 640) assert.equal(await page.getByRole('button', { name: 'Play video' }).count(), 1)
  }
  await page.setViewportSize({ width: 349, height: 740 })
  await page.locator('#video-walkthroughs button[aria-pressed]').nth(2).tap()
  await page.locator('.stage a[href="/mitra/screen"]').first().waitFor()
  await page.evaluate(() => { localStorage.sanjeevani_text_scale = '1.4' })
  await page.goto(base + '/login')
  await page.getByAltText('CAPTCHA math challenge').waitFor()
  await page.locator('#google-fixture').waitFor()
  for (const width of [349, 740, 320]) {
    await page.setViewportSize({ width, height: width === 740 ? 349 : 740 })
    await checkScroll(['#login-captcha-input', 'footer button', 'footer a[href="tel:14416"]'])
    assert.ok(await page.getByAltText('CAPTCHA math challenge').evaluate(el =>
      el.parentElement.parentElement.scrollWidth <= el.parentElement.parentElement.clientWidth))
    assert.ok(await page.locator('#google-fixture').evaluate(el =>
      parseInt(el.style.width, 10) === Math.min(320, el.parentElement.clientWidth)))
  }
  await page.locator('#login-captcha-input').fill('7')
  await page.getByRole('button', { name: 'New CAPTCHA' }).tap()
  await page.waitForFunction(() => document.querySelector('#login-captcha-input').value === '')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
