import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'

const [, , base, channel] = process.argv
const browser = await chromium.launch({ channel })
const page = await browser.newPage({ serviceWorkers: 'block' })
const errors = []
const notices = []
let release
const stalled = new Promise(resolve => { release = resolve })
page.on('pageerror', error => errors.push(error.message))
try {
  await page.addInitScript(() => {
    const user = { id: 92, role: 'patient', name: 'Fixture' }
    localStorage.sanjeevani_token = 'fixture.' + btoa(JSON.stringify({ sub:'92', exp:Date.now()/1000+3600 })) + '.fixture'
    localStorage.sanjeevani_user_profile = JSON.stringify(user)
    localStorage.sanjeevani_ui_lang = 'en'
    Object.defineProperty(window, 'Notification', { value: { permission: 'denied' } })
  })
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    if (url.origin === new URL(base).origin && !['xhr', 'fetch'].includes(req.resourceType())) {
      return route.continue()
    }
    if (path.endsWith('/auth/profile')) return route.fulfill({status:503,json:{}})
    if (path.endsWith('/auth/me')) return route.fulfill({json:{id:92, role:'patient', name:'Fixture'}})
    if (path.endsWith('/notifications/preferences')) {
      return route.fulfill({json:{push_enabled:true, ntfy_topic:'test'}})
    }
    if (path.endsWith('/notifications/schedules')) {
      const due = new Date(Date.now()-60000).toISOString()
      return route.fulfill({json:{schedules:[{id:1, client_uid:'test', title:'Fixture reminder',
        status:'active', category:'medicine', schedule_kind:'once', next_due_at:due}]}})
    }
    if (path.endsWith('/mark-notified') || path.endsWith('/dispatch-due')) {
      notices.push(path.split('/').at(-1))
      return route.fulfill({json:{sent:1}})
    }
    if (path.endsWith('/chat/message/stream')) {
      await stalled
      const response = {tier:'Green', phase:'CONSULTATION', reply_text:'Stale routine response'}
      const body = 'data: ' + JSON.stringify({type:'complete',response}) + '\n\n'
      return route.fulfill({contentType:'text/event-stream',body})
    }
    return route.fulfill({json:{}})
  })
  const push = page.waitForRequest(r => r.url().endsWith('/dispatch-due'))
  await page.goto(base+'/mitra/chat')
  await push
  await page.getByRole('button',{name:'Add New',exact:true}).click({timeout:8000})
  await page.locator('#family-member-name').fill('Infant')
  await page.locator('#family-member-relation').selectOption('child')
  await page.locator('#family-member-age').fill('0')
  await page.getByRole('button',{name:'Save Member'}).click()
  await page.waitForFunction(() => {
    const profiles = JSON.parse(localStorage.sanjeevani_family_members_u_92 || '[]')
    return profiles.some(member => member.name === 'Infant' && member.age === 0 && member.isPediatric)
  }, null, {timeout:5000})
  const input = page.locator('.chat-input')
  await input.fill('I cannot breathe and have a history of asthma')
  const pending = page.waitForRequest(r => r.url().endsWith('/chat/message/stream'))
  await page.locator('.consult-composer button[type=submit]').click()
  const patient = (await pending).postDataJSON().patient_context
  assert.equal(patient.age, 0)
  assert.equal(patient.member_name, 'Infant')
  assert.ok(patient.member_id && patient.member_id !== 'self')
  // No response has reached the client yet.
  await page.getByText('Free Emergency Call & Family SOS').waitFor({timeout:3000})
  assert.equal(await page.getByLabel('Patient name', {exact:true}).inputValue(), 'Infant')
  release()
  await page.getByText('Call 108 immediately for emergency help.', {exact:false}).first().waitFor({timeout:5000})
  assert.equal(await page.getByText('Stale routine response').count(),0)
  assert.deepEqual(notices, ['dispatch-due'])
  assert.deepEqual(errors, [])
  console.log('Immediate emergency guidance and denied browser permission passed')
} finally {
  release()
  await browser.close()
}
