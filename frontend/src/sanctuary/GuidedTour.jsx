import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, HeartPulse, MapPin, Mic, Pause, Play, RotateCcw, Volume2, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { narrate } from './sound'
import './tour.css'

const times=[0,8,16,24,32,40,48,55]
export default function GuidedTour({close}) {
  const {l,lang}=useLanguage()
  const {reducedMotion}=useTheme()
  const box=useRef(null)
  const [seconds,set]=useState(0)
  const [playing,play]=useState(!reducedMotion)
  const [sound,talk]=useState(false)
  const [voiceAvailable,available]=useState(true)
  const [region,select]=useState(0)
  const [clinic,pick]=useState(0)
  const i=times.findLastIndex(t=>t<=seconds)
  const steps=[
    [l('पहाड़ों से शुरुआत','A morning in the hills'),l('मीना की कहानी देखें। यह केवल एक उदाहरण है।','Meet Meena, a fictional villager. Follow her from a voice note to a check-in.')],
    [l('अपनी बोली में','In her own words'),l('मीना गढ़वाली में सिर दर्द बताती हैं।','Meena describes a headache in Garhwali.')],
    [l('बात समझें','Check the transcript'),l('भेजने से पहले मीना शब्द जाँचती हैं।','She checks what the app heard before sending.')],
    [l('संजीवनी के अंदर','Inside Sanjeevani'),l('नमूना प्रक्रिया में भाषा, सुरक्षा जाँच और जवाब दिखते हैं।','This example shows language recognition, a safety check and a reply.')],
    [l('सही जगह दिखाएँ','Point to the discomfort'),l('नक्शे पर जगह चुनें।','Tap an area to try the body map. The example suggests a clinic visit.')],
    [l('पास की सेवाएँ','Explore nearby care'),l('मीना दो केंद्रों की जानकारी देखती हैं।','Compare two fictional clinics. Select a pin to see its hours.')],
    [l('आशा की सहायता','A local connection'),l('उदाहरण में आशा कार्यकर्ता अनुरोध स्वीकार करती हैं।','In this simulation a village health worker accepts a callback request.')],
    [l('फिर से हाल पूछें','How is Meena today?'),l('मीना ने फ़ॉलोअप दर्ज किया।','Meena records a check-in. Her story stays inside this demo.')]
  ]
  const [title,caption]=steps[i]
  useEffect(()=>{
    const node=box.current
    node.showModal()
    const hide=()=>{if(document.hidden) play(false)}
    document.addEventListener('visibilitychange',hide)
    return ()=>{document.removeEventListener('visibilitychange',hide);node.close()}
  },[])
  useEffect(()=>{
    if(!playing) return
    const timer=setInterval(()=>set(t=>Math.min(60,t+1)),1000)
    return ()=>clearInterval(timer)
  },[playing])
  useEffect(()=>{
    if(seconds===60) play(false)
  },[seconds])
  useEffect(()=>{
    if(!playing || !sound) return
    const stop=narrate(caption,lang==='en'?'en':'hi')
    available(!!stop)
    return stop || undefined
  },[caption,lang,playing,sound])
  const jump=n=>{if(!n){select(0);pick(0)}set(times[n])}
  return <dialog ref={box} className="sj-tour" aria-label={l('नमूना यात्रा','Interactive demo')} onCancel={close}>
    <header><small>{l('नमूना • कोई संदेश नहीं जाएगा','SIMULATION · Nothing is sent')}</small><button onClick={close} aria-label={l('बंद करें','Close tour')}><X/></button></header>
    <div className="sj-frame" key={i} data-paused={!playing} data-still={reducedMotion}>
      <svg viewBox="0 0 600 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="tourSky" x2="0" y2="1"><stop stopColor="#164957"/><stop offset="1" stopColor="#f5bd79"/></linearGradient></defs>
        <path fill="url(#tourSky)" d="M0 0H600V260H0Z"/><circle cx="365" cy="94" r="44" fill="#ffda93"/>
        <path fill="#50817f" d="M0 144L76 60L110 93L141 72L258 168L440 48L490 91L511 70L600 181V260H0Z"/>
        <path fill="#fff2d6" d="M25 116L76 60L110 93L141 72L171 97L135 86L112 112L81 79ZM340 114L440 48L490 91L443 69L435 94L414 79Z"/>
        <path fill="#174946" d="M0 128Q191 148 320 207Q445 104 600 132V260H0Z"/>
        <path fill="#0c3437" d="M0 191Q181 142 315 220L600 162V260H0Z"/>
        <path d="M350 201q-80 15-34 21t-89 38" stroke="#e6bd7b" strokeWidth="5" fill="none"/>
        <path fill="#f2c896" d="M333 200v-19l16-14 17 14v19z"/><path fill="#823a23" d="M326 184l23-20 23 20Z"/>
      </svg>
       {i===1 && <div className="sj-recording">
        <b><Mic/> {l('गढ़वाली','Garhwali')}</b>
        <div aria-hidden="true">{Array.from({length:28},(_,j)=><i key={j} style={{height:10+(j*23)%32,animationDelay:-j*.14+'s'}}/>)}</div>
      </div>}
      {i===2 && <b><Check/> {l('गढ़वाली · सिर दर्द','Garhwali · Headache')}</b>}
      {i===3 && <div className="sj-sim-steps">{[l('भाषा','Language'),l('सुरक्षा','Safety'),l('जवाब','Reply')].map((v,j)=><b key={v} style={{animationDelay:j*.4+'s'}}>{v}</b>)}</div>}
      {i===4 && <div className="sj-demo-body">
        <svg viewBox="0 0 125 150" aria-hidden="true">
          <path fill="#669e98" d="M7 150V133Q10 117 45 107H80Q112 117 118 133V150Z"/>
          <path fill={region===1?'#ff975f':'#b5e9dc'} d="M48 75H77L81 109Q62 132 44 109Z"/>
          <path fill={region===0?'#ff975f':'#b5e9dc'} d="M27 46Q23 7 62 6Q100 7 98 48Q106 49 98 64L92 66Q71 119 40 80L32 66Q18 53 27 46Z"/>
          <path d="M46 52h4m26 0h4M57 73q6 5 13 0" stroke="#154747" strokeWidth="4" fill="none" strokeLinecap="round"/>
        </svg>
        <div>{[l('सिर','Head'),l('गर्दन','Neck')].map((v,j)=><button key={v} aria-pressed={region===j} onClick={()=>{play(false);select(j)}}>{region===j && <Check/>}{v}</button>)}</div>
      </div>}
      {i===5 && <div className="sj-demo-pins">
        <svg viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true"><path d="M50 80Q105 120 154 60T250 35" stroke="#ffe5a9" strokeWidth="3" strokeDasharray="6 5" fill="none"/></svg>
        {['A','B'].map((v,j)=><button key={v} aria-pressed={clinic===j} onClick={()=>{play(false);pick(j)}}><MapPin/>{v}</button>)}
        <b>{clinic?'B · 10:00 – 16:00':'A · 09:00 – 15:00'}</b>
      </div>}
      {i===6 && <b><Check/> {l('अनुरोध स्वीकार','Callback accepted')}</b>}
      {i===7 && <b><HeartPulse/> {l('फ़ॉलोअप पूरा','Check-in complete')}</b>}
    </div>
    <div className="sj-tour-copy" aria-live="polite"><small>{i+1} / 8</small><h2>{title}</h2><p>{caption}</p></div>
    <input type="range" min="0" max="60" value={seconds} aria-label={l('समय','Tour position')} onChange={e=>{play(false);set(+e.target.value)}}/>
    <footer>
      <button disabled={!i} onClick={()=>jump(i-1)} aria-label={l('पीछे','Previous scene')}><ArrowLeft/></button>
      <button onClick={()=>{if(seconds===60)jump(0);play(!playing)}} aria-label={playing?l('रोकें','Pause'):l('चलाएँ','Play')}>{playing?<Pause/>:seconds===60?<RotateCcw/>:<Play/>}</button>
      <button disabled={i===7} onClick={()=>jump(i+1)} aria-label={l('आगे','Next scene')}><ArrowRight/></button>
      <small>{seconds}s / 60s</small>
      <button aria-label={l('वर्णन','Narration')} aria-pressed={sound} onClick={()=>talk(!sound)}><Volume2/></button>
    </footer>
    {sound && !voiceAvailable && <small>{l('स्थानीय आवाज़ उपलब्ध नहीं।','Local narration unavailable. Captions remain on.')}</small>}
  </dialog>
}
