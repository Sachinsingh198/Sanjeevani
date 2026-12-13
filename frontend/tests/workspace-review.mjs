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
   if(path==='profile'){
     await page.locator('main [role=tab]').nth(2).click()
     await page.getByLabel('Toggle dark mode').click()
     await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'))
     await page.waitForTimeout(600)
     await page.getByLabel('Toggle dark mode').click()
     await page.waitForFunction(()=>document.documentElement.classList.contains('dark'))
   }
   if(path==='mitra/chat'){
     await page.setViewportSize({width:390,height:800})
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
