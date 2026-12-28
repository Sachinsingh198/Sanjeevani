import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import process from 'node:process'
import { readFile } from 'node:fs/promises'

const server = await preview({ preview: { host: '127.0.0.1', port: 4195 } })
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await chromium.launch({ channel: process.argv[2] })
const errors = []
const now = Date.now()
const date = new Date(now + 3600000).toISOString()
const member = { id: 381, role: 'patient', name: 'Anaya' }
const visits = [
  {
    id: 'v1',
    title: 'Booked visit',
    kind: 'appointment',
    mine: true,
    member: 'self',
    status: 'accepted',
    created: new Date(now).toISOString(),
    when: date,
    expires: date,
    clinician_name: 'Dr Rani',
  },
  {
    id: 'v2',
    title: 'Other profile',
    kind: 'appointment',
    mine: true,
    member: 'child',
    status: 'accepted',
    created: date,
    when: date,
    expires: date,
    clinician_name: 'Hidden',
  },
]
let shared,
  slots = []
async function open() {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(18000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((user) => {
    sessionStorage.sanjeevani_splash_seen = '1'
    localStorage.sanjeevani_ui_lang = 'en'
    localStorage.sanjeevani_user_profile = JSON.stringify(user)
    localStorage.sanjeevani_token =
      'fixture.' + btoa(JSON.stringify({ sub: 'test', exp: Date.now() / 1000 + 3600 })) + '.fixture'
    localStorage.sjLite = '1'
  }, member)
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      p = url.pathname
    if (url.origin === base && !['xhr', 'fetch'].includes(req.resourceType())) return route.continue()
    const respond = (json) => route.fulfill({ json })
    if (p.endsWith('/auth/me')) return respond(member)
    if (p.endsWith('/community/directory'))
      return respond([
        {
          id: 'p',
          kind: 'facility',
          title: 'Hill clinic',
          place: 'North',
          supplies: 'Kits available',
          lat: 30,
          lng: 79,
          expires: date,
        },
        {
          id: 'r',
          kind: 'road',
          title: 'Crossing',
          place: 'North',
          access: 'Closed',
          lat: 30.01,
          lng: 79.02,
          expires: date,
        },
      ])
    if (p.endsWith('/community/inbox'))
      return respond({ items: visits, doctors: [{ name: 'Dr Rani', id: 6 }] })
    if (p.endsWith('/community/items')) {
      shared = req.postDataJSON()
      visits.push({ ...shared, id: 's1', mine: true, created: new Date().toISOString(), expires: date })
      return respond({ status: 'shared' })
    }
    if (p.endsWith('/community/items/s1/remove')) {
      visits.pop()
      return respond({ status: 'removed' })
    }
    if (p.endsWith('/clinic/slots')) return respond(slots)
    if (p.endsWith('/health')) return respond({ status: 'ok' })
    return respond([])
  })
  return page
}
let page
async function visit(path, needle) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' })
  await page.getByText(needle, { exact: true }).first().waitFor()
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    true,
    path,
  )
}
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
try {
  page = await open()
  await visit('/care/nearby', 'Village map')
  await page.getByText('Village map', { exact: true }).click()
  await page.getByRole('button', { name: /1 · Hill clinic/ }).click()
  await page.locator('details').getByText('Kits available', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Roads · 1/ }).click()
  assert.equal(await page.locator('details svg g').count(), 1)
  await visit('/mitra/saathi', 'Diary entry')
  await page.getByLabel('Diary entry').fill('Walked to the market')
  await click('Save check-in')
  await page.getByText('Diary this week · 1').waitFor()
  await visit('/journey', 'Next steps')
  await page.getByText('Walked to the market').waitFor()
  assert.equal(await page.getByText(/Other profile/).count(), 0)
  await click('Doctor')
  assert.equal(await page.getByText('Walked to the market').count(), 0)
  await visit('/care/search', 'Find care')
  await page.locator('.journey input[type=search]').fill('market')
  await page.locator('a[href="/care/history"]').filter({ hasText: 'Daily check-in' }).waitFor()
  await visit('/care/alerts', 'Notification centre')
  await page.locator('.care-agenda').getByText('Doctor visit').waitFor()
  await visit('/care/caregivers', 'Choose what to share')
  await page.getByLabel(/Walked to the market/).check()
  await page.getByLabel('Caregiver account ID').fill('845')
  await page.getByLabel(/I verified the recipient/).check()
  await click('Share for seven days')
  await page.getByText('Revoke access').waitFor()
  assert.equal(shared.recipient, 845)
  assert.ok(shared.detail.includes('market') && !shared.detail.includes('Rani'))
  await click('Revoke access')
  await page.getByText('Revoke access').waitFor({ state: 'detached' })
  await visit('/journey?tab=book', 'Waiting list')
  await page.getByLabel('Choose a doctor').selectOption('6')
  await click('Join for 30 days')
  await page.getByText('Leave waiting list').waitFor()
  slots = [
    { doctor: 6, mine: false, when: date, reviewed: new Date(Date.now() + 2000).toISOString(), id: 'slot' },
  ]
  await visit('/mitra', 'Today’s briefing')
  await page.getByText(/A doctor’s time has opened up/).waitFor()
  await click('Leave waiting list')
  await visit('/care/settings', 'Preferences')
  await page.locator('summary').filter({ hasText: 'Encrypted backup' }).click()
  await page.locator('input[name=password]').fill('test-archive')
  await page.locator('input[name=confirm]').fill('test-archive')
  const [download] = await Promise.all([page.waitForEvent('download'), click('Download backup')])
  const backup = await readFile(await download.path())
  await page.close()
  page = await open()
  await visit('/care/settings', 'Preferences')
  await page.locator('[name=pass]').fill('fixture-only')
  await page.locator('[name=again]').fill('fixture-only')
  await click('Protect journal')
  await page.getByText('Lock now').waitFor()
  await page.locator('summary').filter({ hasText: 'Encrypted backup' }).click()
  await page
    .locator('[name=archive]')
    .setInputFiles({ name: 'saved.sjournal', mimeType: 'application/octet-stream', buffer: backup })
  await page.getByLabel('Original backup passphrase').fill('test-archive')
  page.once('dialog', (d) => d.accept())
  await click('Restore backup')
  await page.getByText('Journal restored.').waitFor()
  await page.locator('a[href="/mitra"]').first().click()
  await page.getByText('Today’s briefing').waitFor()
  await page.getByText('Saathi diary', { exact: false }).first().click()
  await page.getByText('Diary this week · 1').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Diary, timeline, profile filtering, search, alerts, selected sharing, waitlist and new-device restore passed',
  )
} catch (error) {
  console.error(page?.url(), errors, (await page?.locator('body').innerText())?.slice(0, 1300))
  throw error
} finally {
  await browser.close()
  await server.close()
}
