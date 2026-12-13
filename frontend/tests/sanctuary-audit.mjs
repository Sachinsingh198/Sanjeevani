// Run after npm run build. Optional browser channel and output directory.
import {chromium} from 'playwright'
import {mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import process from 'node:process'

const [, ,channel,output='../design-review/sanctuary'] = process.argv
mkdirSync(output,{recursive:true})
const browser=await chromium.launch({channel})
const origin='http://127.0.0.1:5278'
const results={}
const errors=[]
const assets = new Map()
const html=readFileSync('dist/index.html','utf8')
const measure = names => [...names].reduce(([raw,gzip],name)=>{
  if(!assets.has(name)){
    const code=readFileSync(join('dist',name))
    assets.set(name,[code.length,gzipSync(code).length])
  }
  const [a,b]=assets.get(name)
  return [raw+a,gzip+b]
},[0,0])
const initial = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map(m=>m[1])
results.entry = measure(initial)
const paths=['/','/mitra/chat','/mitra/screen','/mitra/wellness','/mitra','/asha','/admin','/profile','/mitra/saathi','/ai-care','/about','/login','/register']
try {
 for(const path of paths){
  const name=path.slice(1).replace('/','-')||'home'
  const user={id:1,name:'Ananya',role:['asha','admin'].includes(name)?name:'patient'}
  const page=await browser.newPage({viewport:{width:1440,height:900}, serviceWorkers:'block'})
  const js=new Set()
  page.on('pageerror',e=>errors.push([name,e.message]))
  await page.addInitScript(({user,name})=>{
    if(!['home','login','register','about'].includes(name)){
      localStorage.sanjeevani_token='fixture.'+btoa(JSON.stringify({sub:'fixture',exp:Date.now()/1000+3600}))+'.fixture'
      localStorage.sanjeevani_user_profile=JSON.stringify(user)
    }
    localStorage.sanjeevani_ui_lang='en'
    localStorage.sanjeevani_reduced_motion='false'
    localStorage.theme=['mitra-chat','admin','profile'].includes(name)?'dark':'light'
  },{user,name})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()), p=url.pathname
    if(url.origin===origin){
      if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:html})
      if(existsSync(join('dist',p))){
        if(p.endsWith('.js')) js.add(p)
        return route.fulfill({path:join('dist',p)})
      }
    }
    if(url.hostname.startsWith('fonts.'))return route.continue()
    if(p.endsWith('/auth/me'))return route.fulfill({json:user})
    if(p.endsWith('/health'))return route.fulfill({json:{status:'ok'}})
    return route.fulfill({status:503,json:{detail:'Test offline'}})
  })
  await page.goto(origin+path,{waitUntil:'domcontentloaded'})
  await page.locator('main h1,main h2,main .consult-start').first().waitFor({state:'attached',timeout:10000}).catch(()=>errors.push([name,'no heading']))
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(1050)
  const widths={}
  const shot=async suffix=>page.screenshot({path:join(output,name+'-'+suffix+'.jpg'),type:'jpeg',quality:83})
  for(const width of [1440,1280,768,390,320]){
    await page.setViewportSize({width,height:width<500?844:900})
    await page.waitForTimeout(140)
    widths[width]=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
    if([1440,390].includes(width))await shot(width)
  }
  const axe=async()=>{
    await page.addScriptTag({path:'node_modules/axe-core/axe.min.js'})
    return page.evaluate(async()=> (await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.length,v.nodes.slice(0,3).map(n=>n.target.join(' '))]))
  }
  results[name]={widths,js:measure(js),chunks:[...js],axe:await axe()}
  console.log(name,results[name].js,results[name].axe.map(v=>v.slice(0,2)),widths[320])
  if(name==='home'||name==='mitra-chat'){
    await page.evaluate(()=>{localStorage.sanjeevani_ui_lang='hi';localStorage.sanjeevani_high_contrast='true'})
    // Apply the real persisted settings on reload.
    await page.addInitScript(()=>{localStorage.sanjeevani_ui_lang='hi';localStorage.sanjeevani_high_contrast='true'})
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.reload()
    await page.waitForTimeout(1000)
    await shot('contrast')
  }
  await page.close()
  writeFileSync(join(output,'audit.json'),JSON.stringify({results,errors},null,2))
 }
}finally{await browser.close()}
if(errors.length || Object.values(results).some(r=>Object.values(r.widths||{}).some(v=>v>1))) process.exitCode=1
