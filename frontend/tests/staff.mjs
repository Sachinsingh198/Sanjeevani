import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import process from 'node:process'

const [, , base, channel, folder] = process.argv
const browser = await chromium.launch({ channel })
const errors = []
const tasks = [],
  notices = [],
  visits = []
const users = [
  { id: 71, name: 'Ananya', village: 'North', role: 'admin', phone: '0000000001', district: 'Chamoli' },
  { id: 72, name: 'Meera', village: 'North', role: 'asha', phone: '0000000002' },
]
const alerts = [
  { id: 3, village: 'North', patient_name: 'Example', symptoms: 'Follow-up requested', tier: 'Red' },
]
let fail = true
let config = {
  primary_llm_provider: 'groq',
  groq_model: 'sample-model',
  temperature: 0.3,
  emergency_keywords: ['test'],
}
async function workspace(user) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((user) => {
    sessionStorage.sanjeevani_splash_seen = '1'
    localStorage.sanjeevani_token =
      'fixture.' + btoa(JSON.stringify({ sub: 'fixture', exp: Date.now() / 1000 + 3600 })) + '.fixture'
    localStorage.sanjeevani_user_profile = JSON.stringify(user)
    localStorage.sanjeevani_ui_lang ||= 'en'
  }, user)
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      p = url.pathname,
      method = req.method()
    if (url.origin === base && !['xhr', 'fetch'].includes(req.resourceType())) return route.continue()
    const result = (json) => route.fulfill({ json })
    if (p.endsWith('/auth/me')) return result(user)
    if (p === '/health')
      return result({ status: 'healthy', database: 'ok', qdrant: 'ok', llm_provider: 'groq' })
    if (p === '/admin/stats') return result({ total_users: 235, asha_workers: 12, total_consultations: 479 })
    if (p === '/admin/analytics/summary')
      return result({
        consultations_started: 21,
        consultations_concluded: 19,
        emergency_escalations: 1,
        active_days: 10,
      })
    if (p === '/admin/users') {
      if (method === 'POST') users.push({ ...req.postDataJSON(), id: 80 })
      return result(method === 'POST' ? users.at(-1) : users)
    }
    if (p === '/admin/config') {
      if (method === 'POST') config = { ...config, ...req.postDataJSON() }
      return result({ success: true, config })
    }
    if (p === '/activity/admin')
      return result({
        total: 26,
        activities: [
          {
            id: 1,
            user_name: 'Meera',
            description: url.searchParams.get('offset') === '25' ? 'Older record' : 'New record',
            action: 'ASHA_SYNC',
          },
        ],
      })
    if (p === '/admin/surveillance/heatmap')
      return result({
        source: 'recorded',
        field: 1,
        chat: 1,
        total_district_cases: 2,
        total_red_cases: 1,
        taxonomy: [],
        daily_timeline: [{ date: '2026-10-01', total_cases: 2, field: 1, chat: 1, red: 1 }],
        disease_distribution: [],
        sectors: [
          {
            name: 'North',
            total_cases: 2,
            field: 1,
            chat: 1,
            tier_counts: { red: 1, yellow: 1, green: 0, unknown: 0 },
          },
        ],
      })
    if (p === '/admin/surveillance/dispatch') {
      tasks.push({ ...req.postDataJSON(), id: 1, initiated_by: user.name })
      return result({ status: 'REQUESTED', success: true })
    }
    if (p === '/asha/requests') return result(tasks)
    if (p.endsWith('/accept')) {
      tasks[0].worker_id = user.id
      tasks[0].worker_name = user.name
      return result({ success: true })
    }
    if (p.endsWith('/complete')) {
      tasks[0].completed_at = new Date().toISOString()
      return result({ success: true })
    }
    if (p.endsWith('/alerts')) {
      const unseen=alerts.filter(a=>!a.acknowledged).length
      return result({items:alerts.map(a=>({...a,escalated:!a.acknowledged})),total:alerts.length,
        overdue:unseen,unseen,page:1,pages:1,escalation_minutes:10})
    }
    if (p.endsWith('/acknowledge')) {
      Object.assign(alerts[0], {acknowledged:true, status:'acknowledged',events:[{step:1,status:'acknowledged'}]})
      return result({ success: true })
    }
    if (p.endsWith('/outcome')) {
      const {status,expected_step} = req.postDataJSON()
      assert.equal(expected_step,alerts[0].events.length)
      alerts[0].events.push({step:expected_step+1,status})
      alerts[0].status = status
      if (status === 'closed') alerts.pop()
      return result({success:true})
    }
    if (p === '/asha/encounters/sync') {
      if (fail) {
        fail = false
        return route.fulfill({ status: 503, json: { detail: 'Temporary failure' } })
      }
      const row = req.postDataJSON().encounters[0]
      visits.push(row)
      return result({ ids: [row.id], completed_ids: row.followedUp ? [row.id] : [] })
    }
    if (p === '/admin/broadcast/history') return result(notices)
    if (p === '/admin/broadcast' && method === 'POST') {
      notices.push({ ...req.postDataJSON(), id: 54, is_active: true })
      return result({ success: true })
    }
    if (p.endsWith('/broadcast/54')) {
      notices[0].is_active = false
      return result({ success: true })
    }
    if (p === '/admin/broadcast') return result(notices.find((n) => n.is_active) ?? {})
    return result([])
  })
  const visit = async (tab = '') => {
    await page.goto(base + '/' + user.role + (tab ? '?tab=' + tab : ''), { waitUntil: 'domcontentloaded' })
    await page.locator('.staff .st-body').waitFor()
  }
  const click = (name) => page.locator('.staff').getByRole('button', { name, exact: true }).first().click()
  const see = (text) => page.locator('.staff').getByText(text, { exact: true }).first().waitFor()
  const fill = (label, value) => page.locator('.staff').getByLabel(label, { exact: true }).first().fill(value)
  const shot = async (label) => {
    await page.waitForTimeout(350)
    const issues = await page.evaluate(() =>
      [...document.querySelectorAll('.staff,.st-body,.st-panel,.st-item,.st-grid,.st-layout')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(issues, [], label + JSON.stringify(issues))
    if (folder) await page.screenshot({ path: folder + '/sj-' + label + '.png', scale: 'css' })
  }
  return { page, visit, click, see, fill, shot }
}
try {
  const a = await workspace(users[0])
  const w = await workspace(users[1])
  await a.visit()
  await a.see('235')
  await a.see('Review overdue alerts')
  await a.shot('admin390')
  await a.page.setViewportSize({ width: 1280, height: 880 })
  await a.shot('admin1280')
  await a.click('Reports')
  await a.click('Request a visit')
  await a.fill('Subject', 'Camp logistics')
  await a.fill('Instructions', 'Confirm opening time')
  await a.click('Post request')
  await a.see('Awaiting acceptance')
  await w.visit()
  await w.shot('asha390')
  await w.page.setViewportSize({ width: 320, height: 680 })
  await w.visit('alerts')
  await w.click('Acknowledge')
  await w.click('Unreachable')
  await w.click('Contacted')
  await w.click('Referred')
  w.page.once('dialog',d=>d.accept())
  await w.click('Close follow-up')
  await w.see('No open alerts.')
  await w.click('Accept request')
  await w.click('Mark complete')
  await w.see('No requests in this view.')
  await a.click('Refresh requests')
  await a.click('Completed')
  await a.see('Confirm opening time')
  console.log('Field request handoff passed')
  await w.click('New visit')
  await w.fill('Patient name', 'Test visit')
  await w.fill('Symptoms and notes', 'Test notes')
  await w.page.getByLabel('Worker priority').selectOption('Red')
  await w.fill('Pulse (bpm)', '72')
  await w.shot('asha-form')
  await w.page.context().setOffline(true)
  await w.page.evaluate(() => {
    window.dispatchEvent(new Event('offline'))
  })
  await w.click('Save visit')
  await w.see('Test visit')
  assert.equal(visits.length, 0)
  await w.page.context().setOffline(false)
  await w.see('Temporary failure')
  await w.page.reload()
  await w.see('Test visit')
  await w.click('Sync visit')
  await w.see('Synced')
  assert.equal(visits[0].tier, 'Red')
  await w.click('Mark followed up')
  await w.click('Sync now')
  await w.see('Synced')
  assert.equal(visits[1].followedUp, true)
  await w.shot('asha-visit')
  console.log('Offline journal, retry and follow-up passed')
  await a.page.setViewportSize({ width: 320, height: 680 })
  await a.click('Accounts')
  await a.click('Add account')
  await a.fill('Name', 'New staff')
  await a.fill('Phone', '9000000003')
  await a.fill('New password', 'test-pass')
  await a.click('Save changes')
  await a.see('New staff')
  await a.shot('accounts320')
  await a.click('Activity')
  await a.see('New record')
  await a.click('Next')
  await a.see('Older record')
  await a.click('Settings')
  await a.fill('Temperature', '0.5')
  await a.click('Review changes (1)')
  await a.click('Confirm')
  await a.see('Settings saved')
  assert.equal(config.temperature, 0.5)
  await a.click('Notices')
  await a.fill('Title', 'Hours')
  await a.fill('Message', 'Camp opens tomorrow')
  await a.click('Preview notice')
  assert.equal(notices.length, 0)
  await a.click('Publish notice')
  await a.click('Withdraw')
  await a.click('Confirm withdrawal')
  await a.see('Withdrawn')
  for (const [test, tabs] of [
    [a, ['overview', 'surveillance', 'users', 'alerts', 'system-config', 'audit', 'broadcast']],
    [w, ['overview', 'new', 'sync', 'followups', 'patients', 'alerts']],
  ]) {
    await test.page.evaluate(() => {
      localStorage.sanjeevani_ui_lang = 'hi'
      localStorage.theme = 'dark'
    })
    for (const t of tabs) {
      await test.visit(t)
      await test.shot((test === a ? 'admin' : 'asha') + '-' + t)
    }
  }
  assert.deepEqual(errors, [])
  console.log('Admin actions, Hindi and phone widths passed')
} catch (e) {
  console.log(errors)
  for (const ctx of browser.contexts())
    for (const page of ctx.pages())
      console.log(page.url(), (await page.locator('body').innerText()).slice(-590))
  throw e
} finally {
  await browser.close()
}
