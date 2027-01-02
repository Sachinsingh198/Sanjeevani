// Run against a local Vite preview. Optional final argument saves mobile captures.
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'
const [, , base = 'http://127.0.0.1:5173',channel,output] = process.argv
const browser = await chromium.launch({channel})
const page = await browser.newPage({viewport:{width:349,height:740},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'})
page.setDefaultTimeout(8000)
const user = {id:73,role:'patient',name:'Ananya'}
const errors = []
let reminder,updates=0
page.on('pageerror',e => errors.push(e.message))
await page.addInitScript(user => {
  sessionStorage.sanjeevani_splash_seen='1'
  localStorage.sanjeevani_ui_lang ||= 'en'
  localStorage.sanjeevani_user_profile = JSON.stringify(user)
  localStorage.sanjeevani_token = 'fixture.'+btoa(JSON.stringify({sub:'test',exp:Date.now()/1000+3600}))+'.fixture'
},user)
await page.route('**/*', route => {
  const req = route.request(), url = new URL(req.url()), p = url.pathname
  if (url.hostname.includes('qrserver')) errors.push('Third party QR')
  if (url.origin === base && !['xhr','fetch'].includes(req.resourceType())) return route.continue()
  if (p.endsWith('/auth/me')) return route.fulfill({json:user})
  if (p.endsWith('/community/inbox')) return route.fulfill({json:{workers:[],items:[]}})
  if (p.endsWith('/activity/emergency-updates')) {
    assert.equal(url.searchParams.get('member_id'),'self')
    return route.fulfill({json:[{id:17,source:'offline',reported_at:'2026-01-01T01:00:00Z',
      received_at:'2026-01-01T02:00:00Z',events:[{status:++updates===1?'contacted':'referred',at:'2026-01-01T03:00:00Z'}]}]})
  }
  if (p.endsWith('/notifications/schedules') && req.method()==='POST') {
    reminder={...req.postDataJSON(),id:567}
    return route.fulfill({json:{schedule:reminder}})
  }
  if (p.endsWith('/notifications/schedules/567') && req.method()==='DELETE') {
    reminder=null
    return route.fulfill({json:{success:true}})
  }
  if (p.endsWith('/notifications/schedules')) return route.fulfill({json:{schedules:reminder?[reminder]:[]}})
  if (p.endsWith('/chat/history')) return route.fulfill({json:[{conversation_id:'fixture',member_id:'self',summary:'Test consultation',tier:'Yellow',created_at:'2025-01-01'}]})
  if (p.endsWith('/chat/message')) {
    if (req.headers().authorization || req.headers().cookie) errors.push('guest credentials')
    return route.fulfill({json:{reply_text:'Online test reply'}})
  }
  if (p.endsWith('/health')) return route.fulfill({json:{status:'ok'}})
  return route.fulfill({json:[]})
})
const visit = async path => {
  await page.goto(base + path, {waitUntil:'domcontentloaded'})
  await page.locator('.journey h1').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
}
const capture = async name => {
  if (!output) return
  await page.waitForTimeout(350)
  await page.screenshot({path:output+'/care-'+name+'.png',scale:'css'})
}
const click = name => page.getByRole('button',{name,exact:true}).first().click()
try {
  await visit('/mitra')
  await capture('today')
  await click('Simple mode')
  await page.getByText('Speak about symptoms').waitFor()
  assert.equal(await page.locator('.jr-main-actions > *').count(),5)
  await page.getByRole('link',{name:'My records',exact:true}).click()
  await page.getByText('Test consultation',{exact:true}).first().waitFor()
  await page.getByText('Emergency reports and staff updates').click()
  await page.getByText('Offline report · #17').waitFor()
  await page.getByText('Staff recorded contact',{exact:true}).waitFor()
  await page.getByText(/Saved on device ·/).first().waitFor()
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await page.getByText('Staff recorded a referral',{exact:true}).waitFor()
  await page.getByText('Emergency reports and staff updates').click()
  await page.getByText('Add reading or follow-up').click()
  await page.getByLabel('Systolic (mmHg)').fill('120')
  await page.getByLabel('Diastolic (mmHg)').fill('80')
  await click('Save entry')
  await page.getByText('Systolic · 120 mmHg').waitFor()
  await page.getByLabel('Systolic (mmHg)').fill('117')
  await page.getByLabel('Diastolic (mmHg)').fill('81')
  await click('Save entry')
  await page.getByText('Systolic · 117 mmHg').waitFor()
  await page.locator('.journey a[href="/care/trends"]').first().click()
  await page.getByText('First to latest change · -3 mmHg').waitFor()
  await page.getByRole('slider').press('Home')
  await page.getByText('120 mmHg',{exact:true}).first().waitFor()
  await visit('/care/history')
  await page.getByText('Add reading or follow-up').click()
  await page.getByLabel('Entry type').selectOption('maternal')
  await page.getByLabel('Follow-up date').fill('2099-01-02')
  await page.getByLabel('Note',{exact:true}).fill('Private test note')
  await page.getByLabel('Add a follow-up reminder').check()
  await page.getByRole('combobox',{name:'Remind me',exact:true}).selectOption('1')
  await click('Save entry')
  await page.getByText('Reminder scheduled',{exact:true}).waitFor()
  assert.equal(reminder.meta.memberId,'self')
  assert.ok(!JSON.stringify(reminder).includes('Private test note'))
  await click('Mark complete')
  await page.getByText(/^Completed ·/).first().waitFor()
  await page.getByRole('button',{name:'Mark complete',exact:true}).waitFor({state:'hidden'})
  await page.waitForFunction(()=>!document.body.innerText.includes('Reminder cancellation pending'))
  assert.equal(reminder,null)
  await page.getByLabel('Entry type').selectOption('vaccine')
  await page.getByLabel('Follow-up date').fill('2025-01-05')
  await page.getByLabel('Vaccine name').fill('Example')
  await click('Save entry')
  // Wait for the IndexedDB write to finish before reloading the app.
  await page.getByRole('button',{name:'Mark complete',exact:true}).waitFor()
  await visit('/mitra')
  await page.getByText('Care follow-up due').click()
  await click('Mark complete')
  await page.getByRole('button',{name:'Mark complete',exact:true}).waitFor({state:'hidden'})
  await visit('/care/calendar')
  await page.getByRole('combobox',{name:'Calendar profile'}).selectOption('')
  await click('Next month')
  await click('Previous month')
  await page.locator('.care-month button[aria-current="date"]').waitFor()
  await visit('/mitra')
  await click('Full mode')
  await page.locator('.jr-grid a[href="/care/body"]').click()
  await click('Head')
  await click('Show back')
  await click('Lower back')
  await capture('map')
  await click('Review in chat')
  assert.match(await page.locator('.chat-input').inputValue(),/Head.*Lower back/)
  await visit('/care/memory')
  await page.getByLabel('Details').fill('Test note')
  await click('Confirm & save')
  await page.getByText(/Allergy · Test note/).waitFor()
  await visit('/care/settings')
  await page.locator('[name=pass]').fill('fixture-only')
  await page.locator('[name=again]').fill('fixture-only')
  await click('Protect journal')
  await click('Lock now')
  await page.getByLabel('Journal passphrase').fill('fixture-only')
  await click('Unlock')
  await page.getByText('Lock now').waitFor()
  page.once('dialog',d => d.accept())
  await click('Remove lock')
  await page.getByText('Protect journal').waitFor()
  await visit('/care/memory')
  await page.getByText(/Allergy · Test note/).waitFor()
  await page.evaluate(() => {
    localStorage.sanjeevani_family_members_u_73 = JSON.stringify([{id:'self',name:'Ananya'},{id:'member2',name:'Other'}])
    localStorage.sanjeevani_active_family_member_u_73 = 'member2'
  })
  await visit('/care/memory')
  assert.equal(await page.getByText(/Allergy · Test note/).count(),0)
  await page.evaluate(() => {localStorage.sanjeevani_active_family_member_u_73='self'})
  await visit('/care/reports')
  for (const [i,date] of ['2024-01-01','2024-02-01'].entries()) {
    const panel = page.locator('.jr-pair section').nth(i)
    for (const [field,value] of Object.entries({Date:date,Test:'Sample',Value:String(i+1),Unit:'mg'}))
      await panel.getByLabel(field,{exact:true}).fill(value)
  }
  await page.getByText(/I checked both/).click()
  await page.getByText('Change +1 mg').waitFor()
  await page.getByText('Add to visit questions',{exact:false}).click()
  await page.getByLabel('My questions').waitFor()
  assert.match(await page.getByLabel('My questions').inputValue(),/Sample/)
  await visit('/care/garden')
  await click('Mark today complete')
  await page.getByText('Done today').waitFor()
  await capture('garden')
  await visit('/care/guest')
  await page.locator('textarea').fill('hello')
  await click('Send')
  await page.getByRole('log').getByText(/offline/i).waitFor()
  await page.getByText(/Allow online/).click()
  await page.locator('textarea').fill('online')
  await click('Send')
  await page.getByText('Online test reply').waitFor()
  await page.goto(base+'/mitra?tab=overview')
  await page.locator('.patient-cards .service-chat').waitFor()
  assert.equal(await page.locator('.patient-cards .service').count(),8)
  assert.equal(await page.locator('.service-voice').getAttribute('href'),'/mitra/chat?live=true')
  assert.equal(await page.locator('.service-emergency').count(),1)
  await capture('dashboard-mobile')
  await page.setViewportSize({width:1024,height:980})
  await capture('dashboard')
  await page.locator('.service-bag').click()
  await page.locator('.care-list').waitFor()
  await page.goBack()
  await page.locator('.patient-jump').click()
  await page.locator('.nav-brand').click()
  await page.locator('.horizon').waitFor()
  assert.equal(page.url(),base+'/')
  assert.equal(await page.evaluate(()=>window.scrollY),0)
  await page.setViewportSize({width:349,height:740})
  await page.goto(base+'/mitra?tab=overview')
  await click('QR Pass')
  const qr = page.locator('.referral-card svg[role="img"], .referral-card svg[height="260"]')
  assert.equal(await qr.count(),0)
  await page.getByText(/Summary · Test consultation/).click()
  await click('Create QR')
  await qr.first().waitFor()
  await page.getByText(/Name · Ananya/).click()
  assert.equal(await qr.count(),0)
  for (const lang of ['en','hi']) {
    await page.evaluate(lang => {localStorage.sanjeevani_ui_lang = lang},lang)
    await page.setViewportSize({width:320,height:720})
    await visit('/mitra')
    for (const section of ['body','garden','history','trends','calendar','community','search','memory','nearby','reports','visit','offline','guest','settings']) {
      await page.locator('.nav-bottom').waitFor()
      await page.goto(base+'/care/'+section,{waitUntil:'domcontentloaded'})
      await page.locator('.journey h1').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const overflow = await page.evaluate(() => [...document.querySelectorAll('.journey,.jr-card,.jr-row,.nav-bottom,.jr-tile')].filter(e => e.scrollWidth > e.clientWidth + 2).map(e => [e.className,e.scrollWidth,e.clientWidth]))
      if (overflow.length) errors.push([lang,section,overflow])
    }
  }
  assert.deepEqual(errors,[])
} catch(e) {
  console.error(page.url(),errors,await page.locator('body').innerText().then(t => t.slice(0,450)))
  await capture('failure')
  throw e
} finally {await browser.close()}
