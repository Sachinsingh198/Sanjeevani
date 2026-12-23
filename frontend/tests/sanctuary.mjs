// Run against a local Vite preview. Optional final argument saves mobile captures.
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'
const [, , base,channel,folder] = process.argv
const browser = await chromium.launch({channel})
const page = await browser.newPage({viewport:{width:390,height:860},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'})
page.setDefaultTimeout(16000)
const user = {id:73,role:'patient',name:'Ananya'}
const errors = []
page.on('pageerror',e => errors.push(e.message))
await page.addInitScript(user => {
  if(location.pathname!=='/')sessionStorage.sanjeevani_splash_seen='1'
  localStorage.sjLite='0';localStorage.sanjeevani_reduced_motion='false'
  localStorage.sanjeevani_ui_lang ||= 'en'
  localStorage.sanjeevani_user_profile = JSON.stringify(user)
  localStorage.sanjeevani_token = 'fixture.'+btoa(JSON.stringify({sub:'test',exp:Date.now()/1000+3600}))+'.fixture'
},user)
await page.route('**/*', route => {
  const req = route.request(), url = new URL(req.url()), p = url.pathname
  if (p.includes('emergency-dispatch'))errors.push('real action')
  if (url.hostname.includes('qrserver')) errors.push('Third party QR')
  if (p.endsWith('uttarakhand-elevation.bin')) return route.continue()
  if (p.endsWith('/chat/message/stream')) return route.fulfill({contentType:'text/event-stream',body:[
    {type:'progress',stage:'triage_node'},{type:'progress',stage:'retriever_node'},{type:'complete',response:{reply_text:'Example response',detected_language:'english',tier:'NOT_ASSESSED',phase:'GREETING'}}
  ].map(r=>'data: '+JSON.stringify(r)+'\n\n').join('')})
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

const capture=async name=>{
  if (!folder)return
  await page.waitForTimeout(500)
  await page.screenshot({path:folder+'/sj-'+name+'.png',scale:'css'})
}
const fit=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label)
try {
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.locator('#app-launch-splash').waitFor()
  await click('Skip')
  await page.locator('.sj-climate select').selectOption('snow')
  await capture('winter')
  await fit('winter')
  await page.getByText('Take a 60s tour').click()
  await click('Pause')
  for(let i=0;i<4;i++) await click('Next scene')
  await click('Neck')
  await capture('tour-body')
  await click('Next scene')
  await click('B')
  await page.getByText('B · 10:00 – 16:00').waitFor()
  await capture('tour-pins')
  await click('Next scene')
  await click('Next scene')
  await page.getByText('How is Meena today?').waitFor()
  await click('Close tour')
  await page.setViewportSize({width:1280,height:820})
  await page.locator('.sj-climate select').selectOption('night')
  await capture('night')
  await page.setViewportSize({width:390,height:860})
  await visit('/mitra')
  await click('30 days')
  assert.equal(await page.locator('.sj-bars button').count(),30)
  await page.locator('.sj-bars button').last().click()
  await fit('activity')
  await visit('/care/passport')
  assert.equal(await page.locator('.sj-local-qr svg').count(),0)
  await page.locator('.jr-check input').first().check()
  await click('Flip to preview')
  await click('Create QR')
  await page.locator('.sj-local-qr svg').waitFor()
  await page.locator('.sj-local-qr').scrollIntoViewIfNeeded()
  await capture('pass')
  await page.locator('.jr-check input').first().uncheck()
  assert.equal(await page.locator('.sj-local-qr svg').count(),0)
  for(const [pane,button] of [['body','3D body'],['garden','Explore the 3D garden'],['nearby','Uttarakhand in 3D']]){
    await visit('/care/'+pane)
    await page.getByText(button,{exact:false}).first().click()
    await page.locator('.sj-view-tools, .sj-view canvas[hidden]').waitFor({state:'attached'})
    const tools=page.locator('.sj-view-tools')
    if(await tools.count()){
      await tools.scrollIntoViewIfNeeded()
      await click('Rotate left')
      await click('Zoom in')
      if(pane==='body') {
        await click('Head')
        await click('Zoom in')
      }
      if(pane==='nearby') {
        await click('Test clinic')
        await page.locator('.sj-view-tools').scrollIntoViewIfNeeded()
      }
      if(pane==='garden') await click('Buransh')
      await page.locator('.sj-view').evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
      console.log(pane,'3D rendered')
    } else console.log(pane,'WebGL fallback')
    await capture(pane)
    await fit(pane)
  }
  await page.goto(base+'/mitra/wellness/pranayama',{waitUntil:'domcontentloaded'})
  await page.locator('.sj-retreat-controls select').selectOption('river')
  await page.locator('.sj-retreat').scrollIntoViewIfNeeded()
  await capture('river')
  await page.goto(base+'/mitra/chat',{waitUntil:'domcontentloaded'})
  await page.locator('.chat-input').fill('Hello')
  await page.locator('.chat-input').press('Enter')
  await page.locator('.sj-flow summary').click()
  await page.locator('.sj-flow').getByText('Reference search').waitFor()
  await page.goto(base+'/mitra/chat?live=true',{waitUntil:'domcontentloaded'})
  await page.locator('.sj-modes').waitFor()
  // Assert before clicking. Playwright would otherwise scroll a hidden control into view.
  const checkDock = async (width, height) => {
    await page.setViewportSize({width, height})
    await page.waitForFunction(() => Math.abs(document.querySelector('.aurora-room').clientHeight - visualViewport.height) <= 1)
    const controls = page.locator('.voice-controls button, .voice-compose input')
    assert.ok(await controls.count() >= 4)
    for (const control of await controls.all()) {
      const box = await control.boundingBox()
      assert.ok(box && box.height >= 44 && box.width >= 44 &&
        box.x >= 0 && box.x + box.width <= width + 1 &&
        box.y >= 0 && box.y + box.height <= height + 1, JSON.stringify({width,height,box}))
    }
    assert.equal(await page.locator('.voice-end').evaluate(button => {
      const rect = button.getBoundingClientRect()
      return button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
    }), true)
  }
  await click('AI companion')
  await page.locator('.sj-guide').waitFor()
  await checkDock(360,785)
  await capture('companion')
  await click('Simple')
  await checkDock(320,568)
  await click('Orb')
  await checkDock(740,320)
  await page.locator('.voice-tools').getByText('Type',{exact:true}).click()
  await checkDock(320,300)
  await page.getByRole('button',{name:'Close keyboard'}).click()
  await checkDock(390,860)
  await capture('orb')
  const end = page.locator('.voice-end')
  const position = await end.boundingBox()
  await page.locator('.voice-conversation').evaluate(panel => {
    const extra = document.createElement('div')
    extra.style.minHeight = '1800px'
    panel.appendChild(extra)
    panel.scrollTop = panel.scrollHeight
  })
  assert.deepEqual(await end.boundingBox(),position)
  await end.click()
  await page.locator('.voice-controls').waitFor({state:'hidden'})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.addInitScript(()=>{
    const context=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      if(kind.startsWith('webgl')) return null
      return context.call(this,kind,...args)
    }
  })
  await visit('/care/body')
  await click('3D body')
  await page.getByText('3D unavailable. Use the choices below.').waitFor()
  await click('Head')
  await page.getByText(/I have discomfort in Front/).waitFor()
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.getByText('Take a 60s tour').click()
  await page.locator('.sj-tour').getByRole('button',{name:'Play',exact:true}).waitFor()
  await click('Close tour')
  assert.deepEqual(errors,[])
  console.log('Sanctuary interactions passed')
} finally {await browser.close()}
