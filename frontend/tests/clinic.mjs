import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'
const [, , base, channel, folder] = process.argv
const browser = await chromium.launch({
  channel,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const future = new Date(Date.now() + 86400000).toISOString()
let checkin
const slots = [],
  items = [],
  signals = {},
  errors = []
async function open(role) {
  const host = role === 'doctor',
    id = host ? 3 : role === 'asha' ? 2 : 1
  const user = { id, name: host ? 'Dr Tara' : 'Meera', role: role === 'asha' ? 'asha' : 'patient' }
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((user) => {
    sessionStorage.sanjeevani_splash_seen = '1'
    localStorage.sanjeevani_token =
      'fixture.' + btoa(JSON.stringify({ sub: String(user.id), exp: Date.now() / 1000 + 3600 })) + '.fixture'
    localStorage.sanjeevani_user_profile = JSON.stringify(user)
    localStorage.sanjeevani_ui_lang = 'en'
  }, user)
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      p = url.pathname
    if (url.origin === base && !['xhr', 'fetch'].includes(req.resourceType())) return route.continue()
    const result = (json) => route.fulfill({ json })
    const body = req.postDataJSON() || {}
    if (p.endsWith('/auth/me')) return result(user)
    if (p === '/community/inbox')
      return result({
        clinician: host,
        doctors:[{id:5,name:'Dr Leela'}],
        staff: user.role === 'asha',
        items: items.map((t) => ({ ...t, mine: !host })),
      })
    if (p === '/clinic/slots' && req.method() === 'POST') {
      slots.push({ id: '1', clinician_name: 'Dr Tara', when: body.when })
      return result({ success: true })
    }
    if (p === '/clinic/slots') return result(slots.map((s) => ({ ...s, mine: host })))
    if (p === '/clinic/visits/1/refer') {
      items[0].handoff={...body,name:'Dr Leela',state:'proposed',revision:'test'}
      return result({success:true})
    }
    if (p === '/clinic/visits/1/decision') {
      items[0].handoff.state=body.choice==='share'?'shared':'declined'
      return result({success:true})
    }
    if (p === '/clinic/slots/1/book') {
      items.push({
        ...slots.pop(),
        ...body,
        title: 'Booked visit',
        kind: 'appointment',
        status: 'accepted',
        expires: future,
        created: new Date().toISOString(),
      })
      return result({ success: true })
    }
    if (p === '/clinic/visits/1/feedback'){
      items[0].feedback_given=body.stars===4
      return result({success:true})
    }
    if (p === '/clinic/visits/1/follow'){
      items[0].follow_enabled=body.consent
      checkin={visit:'1',member:'self',clinician:'Dr Tara',state:'planned',due:future,expires:future}
      return result({success:true})
    }
    if(p==='/clinic/follow')return result(checkin?[{...checkin,mine:!host}]:[])
    if(p==='/clinic/visits/1/checkin'){
      if(host)checkin.state=body.state
      else Object.assign(checkin,{state:'sent',answer:body.state})
      return result({success:true})
    }
    if(p==='/clinic/visits/1/revoke/checkin'){
      checkin=null
      return result({success:true})
    }
    if (p === '/clinic/calls/1') {
      if (req.method() === 'POST') {
        signals[id] = body
        return result({ success: true })
      }
      return result({ signal: signals[host ? 1 : 3], iceServers: [] })
    }
    if (p === '/community/items/1/complete') {
      Object.assign(items[0], { response: body.note, prescription:'Example instructions', followup:future, status: 'done', reviewed: new Date().toISOString() })
      return result({ status: 'done' })
    }
    if (p === '/clinic/passes') return result({ token: 'x'.repeat(43), expires: future })
    if (p === '/clinic/read' && host && body.token === 'x'.repeat(43))
      return result({ summary: 'Approved fields only' })
    if (p === '/devices') return result({ enabled: false, devices: [] })
    if (p === '/health') return result({ status: 'healthy' })
    return result([])
  })
  const visit = (path) => page.goto(base + path, { waitUntil: 'domcontentloaded' })
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor()
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const shot = async (label) => {
    await page.waitForTimeout(250)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),
      label + ' overflow',
    )
    if (folder) await page.screenshot({ path: folder + '/clinic-' + label + '.png' })
  }
  return { page, visit, see, click, shot }
}
try {
  const dr = await open('doctor'),
    patient = await open('patient')
  await dr.visit('/doctor')
  await dr.click('Set availability')
  const date = new Date(Date.now() + 86400000)
  date.setMinutes(0, 0, 0)
  await dr.page
    .locator('input[type="datetime-local"][name="time"]')
    .fill(new Date(date.getTime() - 60000 * date.getTimezoneOffset()).toISOString().slice(0, 16))
  await dr.click('Publish opening')
  await dr.see('Withdraw')
  await dr.shot('openings')
  await patient.visit('/journey?tab=book')
  await patient.click('Choose')
  await patient.page.getByLabel('Visit summary', { exact: false }).fill('Example note')
  await patient.page.locator('.staff input[type=checkbox]').check()
  await patient.click('Confirm booking')
  await patient.see('Example note')
  await patient.shot('journey')
  await dr.visit('/doctor')
  await dr.see('Example note')
  await dr.shot('doctor')
  await dr.page.getByText('Check microphone and speaker').click()
  await dr.click('Record sound test')
  await dr.see('Play back to check the sound.')
  await dr.click('Clear test')
  await dr.click('Start video visit')
  await patient.click('Join video visit')
  await Promise.all([patient.see('Connected'), dr.see('Connected')])
  await patient.click('End call')
  await dr.see('Call ended')
  await dr.click('Write consultation note')
  await dr.click('Focus on this visit')
  await dr.page.getByText('Medication instruction builder').click()
  await dr.page.getByLabel('Medicine & strength').fill('Training example')
  await dr.page.getByLabel('Dose & route').fill('Example')
  await dr.page.getByLabel('Frequency').fill('Example')
  await dr.page.getByLabel('Duration').fill('Example')
  await dr.click('Add line to instructions')
  assert.match(await dr.page.locator('textarea[name=prescription]').inputValue(),/Training example/)
  await dr.page.locator('textarea[name=prescription]').fill('')
  await dr.click('Show all visits')
  await dr.page.getByLabel('Reviewed consultation note').fill('Reviewed in clinic')
  await dr.page.getByLabel('I reviewed this message for the requester.').check()
  await dr.click('Send and complete')
  await dr.see('No matching visits.')
  await dr.visit('/doctor?tab=done')
  await dr.page.getByText('Suggest another doctor').click()
  await dr.page.locator('select[name=target]').selectOption('5')
  await dr.page.getByLabel('Referral for patient approval').fill('Review requested')
  await dr.click('Propose referral')
  await dr.see('Awaiting patient approval')
  await patient.visit('/journey?tab=done')
  assert.ok(await patient.page.getByRole('button',{name:'Send referral'}).isDisabled())
  await patient.page.getByLabel(/Share only this message/).check()
  await patient.click('Send referral')
  await patient.see('Sent for review')
  await patient.page.locator('.cx-letter').getByText('Reviewed in clinic', { exact: true }).waitFor()
  await patient.page.getByText('Consultation document', { exact: true }).click()
  await patient.page.locator('.sd-print').getByText('Reviewed in clinic', { exact: true }).waitFor()
  await patient.page.locator('.sd-print svg').waitFor()
  await patient.page.getByText('Check-in & visit feedback').click()
  await patient.page.locator('select[name=rating]').selectOption('4')
  await patient.click('Submit feedback')
  await patient.see('Feedback received')
  assert.equal(items[0].feedback_given,true)
  await patient.page.getByLabel(/Allow Dr Tara to review/).check()
  await patient.click('Enable check-in')
  await patient.page.getByText('View check-ins').click()
  patient.page.once('dialog',dialog=>dialog.accept())
  await patient.click('same')
  await patient.see('Patient update · same')
  await dr.visit('/doctor?tab=rounds')
  await dr.click('Acknowledge check-in')
  await dr.page.getByText(/Suggested date .* reviewed/).waitFor()
  await patient.click('Revoke check-in')
  await patient.see('No check-ins shared.')
  await patient.visit('/journey?tab=done')
  await patient.click('Review in medicine cabinet')
  await patient.click('Copy to written instructions')
  assert.equal(await patient.page.getByRole('textbox',{name:/Written instructions/}).inputValue(),'Example instructions')
  assert.equal(await patient.page.getByRole('textbox',{name:/Medicine name/}).inputValue(),'')
  assert.ok(!patient.page.url().includes('Example'))
  await patient.visit('/doctor')
  await patient.see('Verification required')
  await patient.visit('/access')
  await patient.see('Signed-in devices')
  await patient.visit('/care/passport')
  await patient.page.locator('.jr-check input').first().check()
  await patient.page.getByText('One-use clinician pass', { exact: true }).click()
  await patient.click('Approve and create pass')
  await patient.page.locator('.sj-local-qr svg').first().waitFor()
  await dr.visit('/doctor#pass=' + 'x'.repeat(43))
  await dr.click('Open once and log access')
  await dr.see('Approved fields only')
  const worker = await open('asha')
  await worker.visit('/asha?tab=route')
  await worker.page.getByLabel('Household code').fill('HH-1')
  await worker.page.getByLabel('Village', { exact: true }).fill('North')
  await worker.click('Save household')
  await worker.click('Add to route')
  await worker.click('Mark visited')
  // The journal renders the new status only after its IndexedDB transaction commits.
  await worker.see('✓ Reopen')
  await worker.visit('/asha?tab=route')
  await worker.see('✓ Reopen')
  await patient.visit('/')
  await patient.click('See Sanjeevani in action')
  await patient.see('Sanjeevani in action')
  await patient.shot('demo')
  await patient.click('District')
  await patient.see('One visit added')
  assert.deepEqual(errors, [])
  console.log('Clinic booking, two-party WebRTC, clinician note, access, ASHA route and demo passed')
} catch (e) {
  console.log(errors)
  for (const ctx of browser.contexts())
    for (const p of ctx.pages()) console.log(p.url(), (await p.locator('body').innerText()).slice(-600))
  throw e
} finally {
  await Promise.all(browser.contexts().map((context) => context.close()))
  await browser.close()
}
