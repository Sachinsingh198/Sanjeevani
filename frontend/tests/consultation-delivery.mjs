import assert from 'node:assert/strict'
import process from 'node:process'
import { Buffer } from 'node:buffer'
import { chromium } from 'playwright'

const [, , base = 'http://127.0.0.1:5192', channel] = process.argv
const browser = await chromium.launch({channel})
const page = await browser.newPage({serviceWorkers:'block'})
const user = {id:75, age:52, gender:'male', name:'Fixture', role:'patient'}
const turns = [], audio = [], errors = []
const wav = Buffer.alloc(3244)
wav.write('RIFF')
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ',8)
wav.writeUInt32LE(16,16)
wav.writeUInt16LE(1,20)
wav.writeUInt16LE(1,22)
wav.writeUInt32LE(16000,24)
wav.writeUInt32LE(32000,28)
wav.writeUInt16LE(2,32)
wav.writeUInt16LE(16,34)
wav.write('data',36)
wav.writeUInt32LE(wav.length-44,40)
page.on('pageerror',e=>errors.push(e.message))
try {
  await page.addInitScript(user=>{
    localStorage.sanjeevani_token='fixture.'+btoa(JSON.stringify({sub:'fixture',exp:Date.now()/1000+3600}))+'.fixture'
    localStorage.sanjeevani_user_profile=JSON.stringify(user)
    localStorage.sanjeevani_ui_lang='en'
    localStorage.sanjeevani_family_members_u_75=JSON.stringify([
      {id:'self',name:'Fixture',age:52,gender:'male',relationship:'self'},
      {id:'other',name:'Other',age:21,gender:'female',relationship:'sibling',knownConditions:['diabetes']},
    ])
    localStorage.sanjeevani_active_family_member_u_75='other'
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext()
      const destination=ctx.createMediaStreamDestination()
      return destination.stream
    }
    window.SpeechRecognition=window.webkitSpeechRecognition=class {
      start(){this.onstart?.();window.recognizer=this}
      abort(){}
      stop(){}
    }
  },user)
  await page.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url()), p=url.pathname
    if(url.origin===new URL(base).origin && !['xhr','fetch'].includes(req.resourceType()))return route.continue()
    if(p.endsWith('/auth/me'))return route.fulfill({json:user})
    if(p.endsWith('/health'))return route.fulfill({json:{status:'ok'}})
    if(p.endsWith('/voice/stt'))return route.fulfill({json:{transcript:'Voice follow up',language_code:'en-IN'}})
    if(p.endsWith('/voice/tts/stream')){
      audio.push([req.method(),url.search,req.postDataJSON()?.language])
      return route.fulfill({body:wav,contentType:'audio/wav'})
    }
    if(p.endsWith('/voice/tts'))return route.fulfill({json:{audio_base64:wav.toString('base64'),format:'wav'}})
    if(p.endsWith('/chat/message'))errors.push('Unexpected replay')
    if(p.endsWith('/chat/message/stream')){
      const body=req.postDataJSON()
      turns.push(body)
      const reply_text='Fixture response '+turns.length
      const events=[{type:'progress',stage:'generating'},{type:'token',token:reply_text},
        {type:'complete',response:{reply_text,conversation_id:body.conversation_id,tier:'Green',phase:'CONSULTATION',detected_language:'english'}}]
      if(body.message==='broken')events.splice(1,2,{type:'error',status:504,error:'Interrupted'})
      return route.fulfill({contentType:'text/event-stream',body:events.map(event=>'data: '+JSON.stringify(event)+'\n\n').join('')})
    }
    return route.fulfill({status:503,json:{detail:'Offline fixture'}})
  })
  await page.goto(base+'/mitra/chat')
  const send=async message=>{
    await page.locator('.chat-input').fill(message)
    await page.locator('.consult-composer button[type=submit]').click()
  }
  await send('Test question')
  await page.getByText('Fixture response 1',{exact:false}).first().waitFor()
  await page.getByTitle('Hands-free Live Voice Call').click()
  await page.waitForFunction(()=>window.recognizer)
  await page.evaluate(()=>{
    const result=[{transcript:'Voice follow up'}]
    result.isFinal=true
    window.recognizer.onresult({resultIndex:0,results:[result]})
  })
  await page.waitForRequest(r=>r.url().includes('/voice/tts/stream'),{timeout:16000})
  await page.getByText('Exit Room').click()
  await page.getByText('Fixture response 2',{exact:false}).first().waitFor()
  await send('broken')
  await page.waitForTimeout(800)
  assert.equal(turns.length,3)
  assert.equal(turns[1].voice_mode,true)
  assert.equal(turns[1].include_audio,false)
  assert.equal(new Set(turns.map(t=>t.conversation_id)).size,1)
  assert.equal(new Set(turns.map(t=>t.message_id)).size,3)
  for(const turn of turns){
    assert.equal(turn.patient_context.age,21)
    assert.equal(turn.patient_context.gender,'female')
    assert.ok(turn.patient_context.known_conditions.includes('diabetes'))
  }
  assert.deepEqual(audio[0],['POST','','en'])
  assert.deepEqual(errors,[])
  console.log('Text to speech to text, profile, IDs, playback and interrupted delivery passed')
}finally{await browser.close()}
