// With Vite running, pass the local URL and optionally a Playwright browser channel.
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'

const [, , base = 'http://127.0.0.1:5173', channel] = process.argv
const browser = await chromium.launch({ channel })
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const user = { id: 47, role: 'patient', name: 'Fixture' }
  const events = []
  await page.addInitScript(user => {
    localStorage.sanjeevani_token = 'fixture.' + btoa(JSON.stringify({ sub: 'fixture', exp: Date.now()/1000 + 3600 })) + '.fixture'
    localStorage.sanjeevani_user_profile = JSON.stringify(user)
    localStorage.sanjeevani_ui_lang = 'en'
    localStorage.sanjeevani_reduced_motion = 'false'
  }, user)
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === new URL(base).origin && !['fetch', 'xhr'].includes(request.resourceType())) return route.continue()
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: user })
    if (url.pathname.endsWith('/health')) return route.fulfill({ json: { status: 'ok' } })
    if (url.pathname.endsWith('/activity/daily-checkin')) events.push(request.postDataJSON())
    return route.fulfill({ status: 503, json: { detail: 'Offline fixture' } })
  })
  const card = page.locator('.care-list')
  const pending = card.locator('[data-pending]')
  const button = name => card.getByRole('button', { name })
  await page.goto(base + '/mitra')
  await page.getByRole('button', { name: /Daily Care Checklist/ }).click()
  await button('Load Sample Routine').click()
  await pending.first().press('Space')
  assert.equal(await pending.first().evaluate(el => el === document.activeElement), true)
  await card.locator('[data-packed]').waitFor()
  await button('Add Item').click()
  await card.locator('input[name=name]').fill('Evening tea')
  await card.getByRole('switch').click()
  await button('Save Remedy').click()
  assert.equal(await pending.count(), 3)

  await page.goto(base + '/mitra?tab=remedies')
  await button(/Mark done Evening tea/).waitFor()
  await button(/Set alert.*Evening tea/).click()
  await card.locator('input[type=time]').fill('18:45')
  await button('Save').click()
  await button(/18:45/).waitFor()
  assert.equal(await pending.count(), 3)
  assert.equal(events.length, 1)
  assert.equal(events[0].remedy_completed, true)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('html.reduce-motion').waitFor()
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await pending.first().press('Enter')
  }
  assert.equal(await card.locator('[data-packed]').count(), 4)
  assert.equal(await card.locator('.care-cargo').evaluateAll(items => items.some(el => el.getAnimations().length)), false)
  await card.getByText('All done!').waitFor()
  const review = button(/Review completed/)
  assert.equal(await review.evaluate(el => el === document.activeElement), true)
  await review.click()
  await button(/Undo.*Evening tea/).press('Enter')
  assert.equal(await pending.count(), 1)
  assert.equal(await pending.first().evaluate(el => el === document.activeElement), true)
  await page.reload()
  await button(/Mark done Evening tea/).waitFor()
  assert.equal(await card.locator('[data-packed]').count(), 3)
  assert.deepEqual(events.map(e => e.remedy_completed), [true, true, true, true, false])
  console.log('Daily checklist, reminders, offline reload, focus, and reduced motion passed')
} finally {
  await browser.close()
}
