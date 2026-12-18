import { chromium } from 'playwright'
import process from 'node:process'
import assert from 'node:assert/strict'
const [, , base = 'http://127.0.0.1:5173', channel, output] = process.argv
const browser = await chromium.launch({ channel })
const failures = []
try {
 const context = await browser.newContext({ viewport:{ width:1366, height:850 }, serviceWorkers:'block' })
 const page = await context.newPage()
 page.on('pageerror', error => failures.push(error.message))
 // All APIs are intercepted. Only test data is used for the UI review.
 await page.addInitScript(() => {
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Denied','NotAllowedError')}})
   const role = location.pathname.slice(1)
   localStorage.sanjeevani_token = 'fixture.'+btoa(JSON.stringify({sub:'fixture',exp:Math.floor(Date.now()/1000)+3600}))+'.fixture'
   localStorage.sanjeevani_user_profile = JSON.stringify({id:1,name:'Ananya',role:['admin','asha'].includes(role)?role:'patient'})
   localStorage.sanjeevani_ui_lang = 'en'
   localStorage.theme = 'dark'
 })
 await page.route('**/*',route=>{
   const url = new URL(route.request().url())
   if (url.origin === new URL(base).origin && !['xhr','fetch'].includes(route.request().resourceType())) return route.continue()
   if (url.hostname.startsWith('fonts.')) return route.continue()
   if (url.pathname.endsWith('/auth/me')) return route.fulfill({json:{id:1,name:'Ananya',role:['admin','asha'].includes(page.url().split('/').pop())?page.url().split('/').pop():'patient'}})
   if (url.pathname.endsWith('/health')) return route.fulfill({json:{status:'ok'}})
   return route.fulfill({status:503,json:{detail:'Test offline'}})
 })
 for(const path of ['admin','ai-care','about','mitra','mitra/screen','mitra/wellness','mitra/saathi','profile','asha','mitra/chat']){
   if(process.env.REVIEW_PATHS && !process.env.REVIEW_PATHS.split(',').includes(path))continue
   const center=async locator=>{
     await locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
     await page.waitForTimeout(250)
   }
   await page.setViewportSize({width:1366,height:850})
   await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'})
   await page.locator('.flow-panel,.consult-start').first().waitFor({timeout:15000}).catch(()=>failures.push(path+' failed to load '+page.url()))
   await page.waitForTimeout(650)
   console.log(path)
   for(const width of [1366,390,320,768]){
     await page.setViewportSize({width,height:850})
     await page.waitForTimeout(130)
     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
     if(overflow>2)failures.push(path+' overflow '+width+' by '+overflow+' '+await page.evaluate(()=>[...document.querySelectorAll('main *')].find(e=>e.getBoundingClientRect().right>innerWidth+2)?.className))
     if(output && [1366,390].includes(width))await page.screenshot({path:output+'/'+path.replace('/','-')+width+'.png'})
   }
   if(path==='admin'){
     await page.getByText('District data unavailable',{exact:true}).waitFor({timeout:6000})
     await center(page.getByText('District data unavailable',{exact:true}).locator('..'))
     if(output)await page.getByText('District data unavailable',{exact:true}).locator('..').screenshot({path:output+'/district-offline.png'})
     await page.getByText('Try again',{exact:true}).first().click()
     await page.getByText('District data unavailable',{exact:true}).waitFor({timeout:6000})
   }
   if(path==='mitra' && output){
     const week=page.locator('main .grid-cols-7').first()
     await center(week)
     await page.screenshot({path:output+'/week.png'})
   }
   if(path==='asha'){
     await page.getByText('View red and yellow cases').click({timeout:5000})
     await page.locator('#field-log').waitFor()
     await center(page.locator('#field-log'))
     if(output)await page.screenshot({path:output+'/priority.png'})
     await page.getByRole('searchbox',{name:'Search by name, village or symptom'}).fill('test')
     assert.equal(await page.getByRole('button',{name:/^Priority \(/}).getAttribute('aria-pressed'),'true')
   }
   if(path==='mitra/screen'){
     page.setDefaultTimeout(8000)
     const buffer=await page.screenshot({clip:{x:0,y:0,width:210,height:210}})
     await page.locator('input[type=file]').first().setInputFiles({name:'test.png',mimeType:'image/png',buffer})
     await page.getByText(/Photo ready .*brightness/).waitFor()
     await center(page.getByAltText('Screening preview'))
     if(output)await page.screenshot({path:output+'/preview.png'})
     await page.getByText('Retake or replace photo').click()
     await page.getByText('Upload Photo').first().waitFor()
   }
   if(path==='mitra/wellness'){
     await page.goto(base+'/mitra/wellness/pranayama')
     const button=name=>page.getByRole('button',{name,exact:true})
     await button('Voice on').click()
     await button('Chimes on').click()
     await button('Start Breathwork').click()
     await page.waitForTimeout(1250)
     await button('Pause').click()
     const ring=page.locator('[style*="--breath-offset"]').first()
     const paused=await ring.getAttribute('style')
     if(output)await page.screenshot({path:output+'/pause.png'})
     await page.waitForTimeout(1150)
     assert.equal(await ring.getAttribute('style'),paused)
     await button('Resume').click()
     // Reduced-motion mode advances the ring only at second boundaries.
     await page.waitForFunction(previous => {
       const active=document.querySelector('[style*="--breath-offset"]')
       return active && active.getAttribute('style')!==previous
     },paused,{timeout:4500})
     await button('Stop and reset').click()
     await button('Start Breathwork').waitFor()
   }
   if(path==='profile'){
     await page.getByRole('button',{name:'Open navigation menu'}).click()
     await page.getByTestId('navbar-notification-bell').click()
     await page.getByRole('dialog',{name:'Live Health Reminders'}).waitFor()
     if(output)await page.screenshot({path:output+'/reminders.png'})
     await page.keyboard.press('Escape')
     await page.getByRole('dialog',{name:'Live Health Reminders'}).waitFor({state:'hidden'})
     await page.locator('main [role=tab]').nth(2).click()
     await page.getByLabel('Toggle dark mode').click()
     await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'))
     await page.waitForTimeout(600)
     await page.getByLabel('Toggle dark mode').click()
     await page.waitForFunction(()=>document.documentElement.classList.contains('dark'))
   }
   if(path==='mitra/chat'){
     await page.setViewportSize({width:390,height:800})
     page.setDefaultTimeout(7000)
     await page.getByLabel('Open session history').click()
     await page.getByRole('dialog').first().waitFor()
     if(output)await page.screenshot({path:output+'/history.png'})
     await page.keyboard.press('Escape')
     await page.getByRole('dialog').first().waitFor({state:'hidden'})
     await page.getByTitle('Hands-free Live Voice Call').click()
     await page.getByText('Enable Mic',{exact:true}).waitFor()
     if(output)await page.screenshot({path:output+'/voice-denied.png'})
     await page.getByText('Exit Room').click()
     await page.locator('.consult-topics button').first().click({timeout:4000})
     assert.match(await page.locator('.chat-input').inputValue(),/fever/)
     await page.locator('.chat-input').fill('Test question')
     await page.locator('.consult-composer button[type=submit]').click()
     await page.locator('.mine').first().waitFor({timeout:5000})
     if(output)await page.screenshot({path:output+'/thread.png'})
   }
 }
 assert.deepEqual(failures,[])
} finally { await browser.close() }
