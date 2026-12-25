// Run against a local Vite preview. Optional final argument saves mobile captures.
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'
const [, , base,channel] = process.argv
const browser = await chromium.launch({channel})
const page = await browser.newPage({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'})
page.setDefaultTimeout(8000)
const user = {id:73,role:'patient',name:'Ananya'}
const errors = []
page.on('pageerror',e => errors.push(e.message))
await page.addInitScript(user => {
  sessionStorage.sanjeevani_splash_seen='1'
  localStorage.sjLite='1'
  localStorage.sanjeevani_ui_lang ||= 'en'
  localStorage.sanjeevani_user_profile = JSON.stringify(user)
  localStorage.sanjeevani_token = 'fixture.'+btoa(JSON.stringify({sub:'test',exp:Date.now()/1000+3600}))+'.fixture'
},user)
await page.route('**/*', route => {
  const req = route.request(), url = new URL(req.url()), p = url.pathname
  if (url.hostname.includes('qrserver')) errors.push('Third party QR')
  if (url.origin === base && !['xhr','fetch'].includes(req.resourceType())) return route.continue()
  if (p.endsWith('/auth/me')) return route.fulfill({json:user})
  if (p.endsWith('/community/inbox')) return route.fulfill({json:{workers:[],items:[],doctors:[{id:9,name:'Doctor'}]}})
  if (p.endsWith('/community/directory')) return route.fulfill({json:['facility','road'].map((kind,i) => ({
    id:kind,kind,title:i?'Road closed':'Test clinic',place:'Hill',lat:30,lng:79,expires:'2099-01-01',reviewed:'2026-01-01'
  }))})
  if (p.endsWith('/chat/history')) return route.fulfill({json:[{conversation_id:'fixture',summary:'Test consultation',tier:'Yellow',created_at:'2025-01-01'}]})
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

const click = name => page.getByRole('button',{name,exact:true}).first().click()
try {
  for (const [label,href] of [['Platform Overview','/mitra/chat?voice=true'],['Voice Consultation','/mitra/chat'],['Camera Screening','/mitra/screen'],['Pranayama & Wellness','/mitra/wellness']]) {
    await page.goto(base,{waitUntil:'domcontentloaded'})
    await page.locator('.horizon .valley svg').first().waitFor()
    assert.deepEqual(await page.locator('.hero-actions a').evaluateAll(links => links.map(link => link.getAttribute('href'))),
      ['/mitra/chat?voice=true','/mitra/chat','/try'])
    assert.equal(await page.locator('.services a.service').count(),6)
    const tab = page.locator('#video-walkthroughs button[aria-pressed]').filter({hasText:label})
    await tab.click()
    assert.equal(await page.locator('main video').count(),0)
    const guide = page.locator('#video-walkthroughs .stage a.btn-primary')
    assert.equal(await guide.getAttribute('href'),href)
    await guide.click()
    await page.waitForURL(base+href)
  }
  await visit('/care/cabinet')
  await page.getByLabel('Medicine name').fill('Sample')
  await page.getByLabel('Units in stock').fill('5')
  await page.locator('.journey input[type=checkbox]').last().check()
  await click('Save medicine')
  await click('Taken')
  await page.getByText('4 left').waitFor()
  await click('Skipped')
  await page.getByText('Medication log (2)').waitFor()
  await visit('/care/cabinet')
  await page.getByText('4 left').waitFor()
  await visit('/care/recovery')
  await page.getByLabel('Concern').fill('Demo case')
  await click('Create plan')
  await click('Better')
  await page.locator('.jr-timeline').getByText(/Better/).waitFor()
  await click('Recovered')
  await click('Completed')
  await page.locator('.jr-timeline').getByText(/Recovered/).waitFor()
  await visit('/care/community?service=appointment')
  await page.getByLabel('Requested time').waitFor()
  await visit('/care/nearby')
  await page.getByText(/Local road report/).waitFor()
  await page.getByText('Village map',{exact:true}).click()
  await page.getByRole('img',{name:'Facility locations'}).waitFor()
  await visit('/care/women')
  await page.getByLabel('Private note').fill('Private fixture')
  await click('Save private note')
  await page.getByText('Private fixture').waitFor()
  for (const lang of ['en','hi']) {
    await page.evaluate(lang => {localStorage.sanjeevani_ui_lang=lang},lang)
    for (const path of ['history','family','summary','schemes','voice','cabinet','recovery','visit','offline']) {
      await visit('/care/'+path)
      assert.equal(await page.getByText('Private fixture').count(),0)
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth+1),path)
    }
  }
  assert.deepEqual(errors,[])
  console.log('Mobile care checks passed')
} finally {await browser.close()}
