import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import process from 'node:process'
import {Buffer} from 'node:buffer'
const [, ,base,channel,folder]=process.argv
const browser=await chromium.launch({channel})
const errors=[],writes=[],alerts=[]
let ciphertext
const pdf=Buffer.from('%PDF-1.4\n%%EOF')
async function open(role,width=375){
 const page=await browser.newPage({viewport:{width,height:812},serviceWorkers:'block',reducedMotion:'reduce'})
 const user=role?{id:98,role:role==='doctor'?'patient':role,name:'Tara',village:'Test'}:null
 page.setDefaultTimeout(18000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(user=>{
  sessionStorage.sanjeevani_splash_seen='1';localStorage.sanjeevani_ui_lang='en'
  window.positionRequests=0
  Object.defineProperty(navigator,'geolocation',{value:{
    getCurrentPosition(success){ window.positionRequests++;success({coords:{latitude:1,longitude:2}}) }
  }})
  if(user){
   localStorage.sanjeevani_user_profile=JSON.stringify(user)
   localStorage.sanjeevani_token='fixture.'+btoa(JSON.stringify({sub:'98',exp:Date.now()/1000+3600}))+'.fixture'
  }
 },user)
 const upcoming={id:'00000000-0000-4000-8000-000000000021',kind:'appointment',status:'accepted',member:'self',mine:true,doctor:4,clinician_name:'Dr Tara',when:new Date(Date.now()+900000).toISOString(),expires:new Date(Date.now()+605700000).toISOString(),title:'Clinic appointment',detail:'Visit note'}
 const replacement={id:'replacement',doctor:4,mine:false,when:new Date(Date.now()+6000000).toISOString(),clinician_name:'Dr Tara'}
 const district={villages:[{name:'Mandal',recent:9,previous:2}],workload:[{name:'Tara',role:'Doctor',active:3,completed:4}],resources:[]}
 await page.route('**/*',route=>{
   const req=route.request(), url=new URL(req.url()),path=url.pathname
   if(url.origin===base && !['fetch','xhr'].includes(req.resourceType()))return route.continue()
   if(req.method()==='POST')writes.push(path)
   const respond=json=>route.fulfill({json})
   if(path==='/auth/me')return respond(user)
   if(path==='/admin/district')return respond(district)
   if(path==='/admin/resources'){
     district.resources.push({...req.postDataJSON(),id:'kit',revision:1,updated:new Date().toISOString()})
     return respond({success:true})
   }
   if(path==='/activity/emergency-config')return respond({block_real_108:true,tel_uri:'tel:000',emergency_number:'000'})
   if(path==='/activity/emergency-dispatch/fixture')return respond({status:'acknowledged'})
   if(path==='/activity/emergency-dispatch'){
     alerts.push(req.postDataJSON())
     return respond({success:true,alert_id:'fixture',free_notification_channels:[]})
   }
   if(path==='/community/inbox')return respond({items:[upcoming],clinician:role==='doctor'})
   const visitPath='/clinic/visits/'+upcoming.id+'/'
   if(path===visitPath+'file'){
     ciphertext=req.postDataJSON().ciphertext
     return respond({expires:new Date(Date.now()+600000).toISOString()})
   }
   if(path===visitPath+'open-file')return respond({ciphertext})
   if(path===visitPath+'revoke/file'){ciphertext=null;return respond({success:true})}
   if(path==='/admin/continuity')return respond({ratings:3,mean:null,cancelled:1,unreviewed:2,referrals:1})
   if(path==='/clinic/visits/00000000-0000-4000-8000-000000000021/arrive'){upcoming.arrived=new Date().toISOString();return respond({success:true})}
   if(path==='/clinic/visits/00000000-0000-4000-8000-000000000021/queue')return respond({position:2,estimate_minutes:15})
   if(path==='/clinic/slots')return respond([replacement])
   if(path==='/clinic/visits/00000000-0000-4000-8000-000000000021/move'){
     Object.assign(upcoming,{previous:upcoming.when,when:replacement.when,arrived:null})
     return respond({success:true})
   }
   if(path==='/admin/operations')return respond({metrics:{since:new Date(Date.now()-3600000).toISOString(),requests:148,ai_responses:41,metered:38,tokens:880,server_errors:1,p95_ms:220},workers:[{id:12,name:'Anita',role:'patient',field_status:'pending',worker_code:'A1',workplace:'North'}]})
   if(path==='/health')return respond({status:'healthy'})
   return respond([])
 })
 const visit=path=>page.goto(base+path,{waitUntil:'domcontentloaded'})
 const click=name=>page.getByRole('button',{name,exact:true}).first().click()
 const see=text=>page.getByText(text,{exact:true}).first().waitFor()
 async function check(label){
   await page.waitForTimeout(300)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),label+' overflow')
   if(folder){
     await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
     await page.screenshot({path:folder+'/'+label+'.png',fullPage:true,style:'[data-rht-toaster]{visibility:hidden!important}'})
   }
 }
 return {page,visit,see,click,check}
}
try{
 const guest=await open(null,360)
 await guest.visit('/try')
 await guest.see('One visit, four perspectives')
 await guest.click('Clinic')
 assert.equal(await guest.page.getByRole('button',{name:'Clinic',exact:true}).getAttribute('aria-pressed'),'true')
 await guest.click('Meera’s home')
 await guest.page.getByRole('button',{name:/Play guided tour/}).click()
 await guest.page.getByRole('button',{name:/Pause tour/}).click()
 await guest.check('experience')
 for(const action of ['Send to ASHA','Prepare referral','Approve and book','Send visit note','Log follow-up','Finish review'])await guest.click(action)
 await guest.see('Care journey complete')
 assert.ok(!writes.some(p=>/community|clinic|dispatch|asha/.test(p)))
 await guest.page.close()
 const patient=await open('patient')
 await patient.visit('/mitra')
 await patient.see('Your week')
 await patient.see('Today’s briefing')
 const sameDay=await patient.page.evaluate(()=>new Date().toDateString()===new Date(Date.now()+900000).toDateString())
 if(sameDay)await patient.page.locator('.care-brief').getByText('Appointment',{exact:true}).waitFor()
 await patient.page.keyboard.press('Alt+v')
 await patient.click('Pin shortcut')
 await patient.click('Close')
 await patient.click('Open voice shortcut')
 await patient.click('Hide shortcut')
 await patient.click('Close')
 await patient.page.getByLabel('Activity chart').selectOption('medication')
 await patient.check('personal-week')
 const beforeSOS=await patient.page.evaluate(()=>window.positionRequests)
 await patient.click('SOS 108 emergency assistance')
 await patient.see('No alert requested.')
 assert.equal(alerts.length,0)
 assert.equal(await patient.page.evaluate(()=>window.positionRequests),beforeSOS)
 await patient.click('Send demo alert')
 await patient.see('Delivery and emergency response are unconfirmed.')
 assert.equal(alerts.length,1)
 assert.equal(alerts[0].member_id,'self')
 assert.equal(alerts[0].latitude,null)
 assert.equal(alerts[0].longitude,null)
 assert.ok(await patient.page.getByRole('button',{name:'Send demo alert'}).isDisabled())
 await patient.click('Check staff update')
 await patient.page.getByText('Seen by staff').waitFor()
 await patient.visit('/journey?tab=queue')
 await patient.click('Check in')
 await patient.page.getByText(/Queue #2/).waitFor()
 await patient.check('waiting-room')
 await patient.click('Reschedule')
 await patient.page.getByRole('button',{name:/Confirm ·/}).click()
 await patient.page.getByText(/Moved from/).waitFor()
 assert.equal(await patient.page.getByText(/Queue #2/).count(),0)
 assert.ok(writes.includes('/clinic/visits/00000000-0000-4000-8000-000000000021/move'))
 await patient.visit('/care/settings')
 await patient.page.locator('[name=pass]').fill('fixture-only')
 await patient.page.locator('[name=again]').fill('fixture-only')
 await patient.click('Protect journal')
 await patient.see('Lock now')
 const unlock=async path=>{
   await patient.visit(path)
   await patient.page.getByLabel('Journal passphrase').fill('fixture-only')
   await patient.click('Unlock')
 }
 await unlock('/mitra')
 await patient.page.locator('summary').filter({hasText:'Document vault'}).click()
 await patient.page.getByLabel(/Add file/).setInputFiles({
   name:'fixture.pdf',mimeType:'application/pdf',buffer:pdf
 })
 await patient.see('fixture.pdf')
 await patient.page.getByLabel(/Add file/).setInputFiles({name:'copy.pdf',mimeType:'application/pdf',buffer:pdf})
 await patient.see('This file is already in your vault')
 await unlock('/journey?tab=queue')
 await patient.page.getByText('Share a vault file').click()
 await patient.page.getByRole('combobox',{name:/Vault file/i}).selectOption({label:'fixture.pdf'})
 await patient.page.getByLabel(/I checked this file/).check()
 await patient.click('Create private link')
 const url=await patient.page.getByLabel('Private document link').inputValue()
 assert.ok(!Buffer.from(ciphertext,'base64').includes(pdf))
 const doctor=await open('doctor')
 await doctor.visit(new URL(url).pathname+new URL(url).hash)
 assert.equal(await doctor.page.getByLabel('Private link from patient').inputValue(),new URL(url).hash)
 const [received]=await Promise.all([doctor.page.waitForEvent('download'),doctor.click('Download document')])
 assert.deepEqual(await readFile(await received.path()),pdf)
 assert.ok(!doctor.page.url().includes('#document'))
 await doctor.page.close()
 await patient.click('Revoke current file')
 await patient.see('File link revoked')
 assert.equal(ciphertext,null)
 await unlock('/care/settings')
 await patient.click('Remove lock')
 await patient.see('Remove vault files before turning off protection')
 await unlock('/mitra')
 await patient.page.locator('summary').filter({hasText:'Document vault'}).click()
 await patient.see('fixture.pdf')
 await patient.page.close()
 const admin=await open('admin')
 await admin.visit('/admin?tab=operations')
 await admin.see('Service activity')
 await admin.check('operations')
 await admin.click('Approve as ASHA')
 await admin.page.getByLabel('Reason visible to applicant').fill('Checked')
 await admin.page.locator('.st-item input[type="checkbox"]').check()
 await admin.click('Approve as ASHA')
 await admin.see('Access updated')
 assert.ok(writes.includes('/admin/field-access/12'))
 await admin.click('District')
 await admin.see('Mandal · Review')
 await admin.page.getByLabel('Facility',{exact:true}).fill('North PHC')
 await admin.page.getByLabel('Resource and unit').fill('Field bags')
 await admin.page.getByLabel('Available units').fill('2')
 await admin.page.getByLabel('Low stock threshold').fill('5')
 await admin.click('Add resource')
 await admin.see('North PHC · Field bags')
 await admin.page.getByRole('slider').fill('10')
 assert.equal(await admin.page.getByText('Mandal · Review',{exact:true}).count(),0)
 await admin.page.getByRole('slider').fill('5')
 await admin.check('district')
 await admin.page.evaluate(()=>{localStorage.theme='dark'})
 await admin.page.setViewportSize({width:340,height:720})
 await admin.visit('/admin?tab=district')
 await admin.see('North PHC · Field bags')
 await admin.page.locator('html.dark').waitFor()
 await admin.check('district-dark')
 await admin.page.close()
 const asha=await open('asha')
 await asha.visit('/asha?tab=route')
 await asha.page.getByLabel('Household code').fill('Home-1')
 await asha.page.getByLabel('Village',{exact:true}).fill('Mandal')
 await asha.click('Save household')
 await asha.see('Add to route')
 await asha.page.getByText('Household survey').click()
 await asha.page.getByLabel('Household size').fill('4')
 await asha.click('Save survey')
 await asha.see('Survey saved on this device')
 await asha.click('Add to route')
 await asha.click('Mark visited')
 await asha.page.getByText(/1 of 1 households marked visited/).waitFor()
 await asha.click('Register')
 await asha.page.getByLabel('Household',{exact:true}).selectOption('Home-1')
 await asha.page.getByLabel('Programme').selectOption({label:'Child immunization'})
 await asha.page.getByLabel('Planned visit').fill('Check record')
 await asha.page.getByLabel('Due date').fill('2099-01-02')
 await asha.click('Add to calendar')
 await asha.see('Home-1 · Check record')
 await asha.check('register')
 await asha.visit('/asha?tab=register#house=Home-1')
 const household=asha.page.getByLabel('Household',{exact:true})
 await household.waitFor()
 assert.equal(await household.inputValue(),'Home-1')
 await asha.click('Field kit')
 await asha.page.getByLabel('Supply and unit').fill('Bandage packs')
 await asha.page.getByLabel('On hand').fill('4')
 await asha.page.getByLabel('Low stock at').fill('3')
 await asha.click('Add supply')
 await asha.click('Use one')
 await asha.see('Restock')
 await asha.check('supplies')
 assert.deepEqual(errors,[])
 console.log('Four-role simulation, personal week, SOS consent, queue, vault, worker permissions and register passed')
} catch(error){
 for(const c of browser.contexts())for(const p of c.pages())console.error(p.url(),(await p.locator('body').innerText()).slice(0,820))
 console.error(errors)
 throw error
}finally{await browser.close()}
