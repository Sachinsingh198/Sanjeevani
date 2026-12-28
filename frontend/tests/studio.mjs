import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import process from 'node:process'
import { Buffer } from 'node:buffer'

// Optional third argument is a local Warrior II fixture. Production always uses a real MediaStream.
const [,,base,channel,photoPath] = process.argv
const browser=await chromium.launch({channel})
const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
const errors=[]
const measurements=[]
let chats=0
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(20000)
await page.addInitScript(photo=>{
  const user={name:'Ananya',id:49,role:'patient'}
  localStorage.sanjeevani_token='fixture.'+btoa(JSON.stringify({sub:'test',exp:Date.now()/1000+3600}))+'.fixture'
  localStorage.sanjeevani_user_profile=JSON.stringify(user)
  localStorage.sanjeevani_ui_lang||='en'
  navigator.mediaDevices.getUserMedia=async()=>{
    const img=new Image()
    if(photo){img.src=photo;await img.decode()}
    const c=document.createElement('canvas')
    c.width=1000;c.height=667
    const ctx=c.getContext('2d')
    const draw=()=>{
      ctx.fillStyle='#555'
      ctx.fillRect(0,0,1000,667)
      if(photo && !window.cover)ctx.drawImage(img,0,0)
    }
    draw()
    const stream=c.captureStream(20)
    window.testStream=stream
    const interval=setInterval(()=>stream.active?draw():clearInterval(interval),50)
    return stream
  }
},photoPath?'data:image/jpeg;base64,'+(await readFile(photoPath)).toString('base64'):null)
await page.route('**/*',route=>{
  const req=route.request(), url=new URL(req.url()),p=url.pathname
  if(url.origin===base && (!['xhr','fetch'].includes(req.resourceType()) || /^\/(models|wasm)\//.test(p))) return route.continue()
  if(p.endsWith('/auth/me'))return route.fulfill({json:{name:'Ananya',id:49,role:'patient'}})
  if(p.endsWith('/health'))return route.fulfill({json:{status:'ok'}})
  if(p.endsWith('/companion/stories'))return route.fulfill({json:{stories:[{id:'a',title:'Sample story',text:'Test story',summary:'Summary'}]}})
  if(p.startsWith('/companion/') && req.method()==='POST'){
    chats++
    return route.fulfill({json:{reply:'A test reply.'}})
  }
  if(p==='/screen/anemia'){
    measurements.push(url)
    return route.fulfill({status:422,json:{detail:{suggestion:{x:35,y:45,size:3}}}})
  }
  if(p==='/screen/skin'){
    measurements.push(url)
    return route.fulfill({json:{screening_type:'SKIN',risk_level:'NOT_ASSESSED',calculated_index:4.5,biomarker:'Test colour',sample_pixels:{x:150,y:150,width:100,height:100},roi_localization_method:'selected'}})
  }
  return route.fulfill({json:[]})
})
const click=name=>page.getByRole('button',{name,exact:true}).first().click()
const visit=path=>page.goto(base+'/mitra/'+path,{waitUntil:'domcontentloaded'})
try {
  await visit('wellness/yoga')
  await click('Next step')
  await page.getByText('Step 2 / 4').waitFor()
  await page.locator('.studio-pick select').selectOption('virabhadrasana')
  await click('Show 3D instructor')
  const model=page.getByRole('slider',{name:/Rotate view/})
  await model.or(page.getByText(/3D unavailable/)).first().waitFor()
  if(await model.isVisible()){
    await model.press('ArrowRight')
    assert.equal(await model.inputValue(),'5')
    await page.getByLabel('3D pose reference').waitFor()
  }
  await click('Hide 3D instructor')
  await click('Practice with camera')
  await page.getByRole('button',{name:'Start hold'}).waitFor({timeout:45000})
  await click('Start hold')
  if(photoPath){
    await page.getByText(/Holding$/).waitFor()
    await page.waitForFunction(()=>document.querySelector('.yoga-coach strong')?.textContent.includes('9s'))
    await page.evaluate(()=>{window.cover=true})
  }
  await page.getByText(/Paused$/).waitFor()
  const paused=await page.locator('.yoga-coach strong').first().textContent()
  await page.waitForTimeout(1000)
  assert.equal(await page.locator('.yoga-coach strong').first().textContent(),paused)
  if(photoPath){
    await page.evaluate(()=>{window.cover=false})
    await page.getByText(/Holding$/).waitFor()
  }
  await click('Stop camera')
  await page.waitForFunction(()=>!window.testStream.active)
  console.log('Camera model, hold and release passed')
  await visit('screen')
  await click('Skin')
  await click('Try sample')
  await page.getByText(/This illustration/).waitFor()
  await click('Start over')
  const upload=async (colour,texture=false)=>{
    const data=await page.evaluate(([fill,texture])=>{
      const c=document.createElement('canvas')
      c.width=c.height=400
      const ctx=c.getContext('2d')
      ctx.fillStyle=fill
      ctx.fillRect(0,0,400,400)
      if(texture){
        ctx.fillStyle='#ba916a'
        for(let x=0;x<400;x+=3)ctx.fillRect(x,0,1,400)
      }
      return c.toDataURL().split(',')[1]
    },[colour,texture])
    await page.locator('input[type=file]').first().setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
  }
  await upload('#000')
  await page.getByText(/Too dark/).waitFor()
  await click('Start over')
  await upload('#a18668')
  await page.getByText(/Too little detail/).waitFor()
  await click('Start over')
  await upload('#a18668',true)
  await page.locator('.studio-confirm input').check()
  await page.locator('.photo-adjust input').first().press('ArrowRight')
  assert.equal(await page.locator('.studio-confirm input').isChecked(),false)
  await page.locator('.photo-adjust input').first().press('ArrowLeft')
  await page.locator('.studio-confirm input').check()
  assert.equal(measurements.length,0)
  page.once('dialog',d=>d.accept())
  await click('Upload and measure colour')
  await page.getByText('Photo observation',{exact:true}).waitFor()
  assert.equal(measurements.length,1)
  assert.equal(measurements[0].searchParams.get('sample_size'),'0.25')
  await click('Lower eyelid')
  await upload('#a18668',true)
  await page.locator('.studio-confirm input').check()
  page.once('dialog',d=>d.accept())
  await click('Upload and measure colour')
  await click('Fit square inside detected area')
  assert.equal(await page.locator('.photo-adjust input').first().inputValue(),'3')
  assert.equal(await page.locator('.studio-confirm input').isChecked(),false)
  assert.equal(measurements.length,2)
  console.log('Photo review, fit and consent passed')
  await visit('saathi')
  await click('Calm')
  await page.getByText('Mood logged for today.').waitFor()
  await click('Talk about it')
  const chatInput = page.getByRole('textbox', { name: 'Message Saathi', exact: true })
  await chatInput.waitFor()
  assert.match(await chatInput.inputValue(),/feeling/)
  assert.equal(chats,0)
  await chatInput.press('Enter')
  await page.getByText('A test reply.').first().waitFor()
  await click('Stories')
  await page.getByText('Read story').click()
  await page.getByText('Test story').first().waitFor()
  await click('Chat')
  await page.getByText('A test reply.').first().waitFor()
  await click('Help')
  await page.getByText('Helpline & Support').waitFor()
  assert.equal(chats,1)
  console.log('Saathi check-in, chat, stories and help passed')
  assert.deepEqual(errors,[])
} catch(error) {
  console.log(page.url(),errors,(await page.locator('body').innerText()).slice(0,750))
  throw error
} finally { await browser.close() }
