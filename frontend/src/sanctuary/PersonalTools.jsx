import {OnlinePass} from '../clinic/Sharing'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Leaf, ShieldCheck, RotateCw, Share2 } from 'lucide-react'
import { useJournal } from '../journey/JournalProvider'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { getLocalDateKey, shiftLocalDateKey, loadDailyWellnessState } from '../lib/dailyWellnessStore'
import './personal.css'

export function Passport() {
  const {member}=useJournal()
  return <MemberPassport key={member.id}/>
}

function MemberPassport() {
  const {data,member}=useJournal()
  const {user}=useAuth()
  const {l}=useLanguage()
  const {reducedMotion}=useTheme()
  const [chosen,select]=useState([])
  const [flipped,flip]=useState(false)
  const [shown,reveal]=useState(false)
  const [contact,write]=useState('')
  const fields=[
    ['name',l('नाम','Name'),member.name],
    ['contact',l('आपात संपर्क','Emergency contact'),contact],
    ...data.facts.filter(f=>[0,1].includes(+f.category)).map(f=>[f.id,+f.category?l('दवा','Medicine'):l('एलर्जी','Allergy'),f.detail]),
    ...(data.medicines||[]).map(m=>[m.id,l('दवा','Medicine'),m.name]),
    ...data.events.filter(e=>e.kind==='visit-note'&&e.id).slice(0,3).map(e=>[e.id,l('भेंट नोट','Visit note'),[e.title,e.detail].filter(Boolean).join(' · ')]),
    ...data.events.filter(e=>e.reading&&e.id).slice(0,3).map(e=>[e.id,l('जाँच','Measurement'),[e.reading.date,e.reading.label,e.reading.value,e.reading.unit].join(' ')]),
    ...data.events.filter(e=>e.kind==='consult').slice(0,3).map(e=>[e.id,l('परामर्श','Consultation'),new Date(e.at).toLocaleDateString()+' · '+e.title]),
  ].filter(f=>f[2])
  const included=fields.filter(([id])=>chosen.includes(id))
  const text=['Sanjeevani · Personal notes',...included.map(([,label,value])=>label+' — '+value)].join('\n')
  const valid=!!included.length && new TextEncoder().encode(text).length<=1100
  useEffect(()=>{
    const hide=()=>{if(document.hidden){reveal(false);flip(false);select([]);write('')}}
    document.addEventListener('visibilitychange',hide)
    return ()=>document.removeEventListener('visibilitychange',hide)
  },[])
  const tilt=e=>{
    if (reducedMotion || e.pointerType!=='mouse')return
    const r=e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--tilt',((e.clientX-r.left)/r.width-.5)*10+'deg')
  }
  return <>
    <div className="sj-pass" data-flipped={flipped} onPointerMove={tilt} onPointerLeave={e=>e.currentTarget.style.removeProperty('--tilt')}>
      <div className="sj-pass-inner">
        <section aria-hidden={flipped}><Leaf/><h2>Sanjeevani</h2><p>{l('निजी स्वास्थ्य पास','Personal health pass')}</p>
          <small>{included.length} {l('चुनी जानकारी','fields selected')}</small></section>
        <section aria-hidden={!flipped}>{flipped && (included.length ? included.map(([id,label,value])=><p key={id}><strong>{label}</strong> · {value}</p>) : l('नीचे जानकारी चुनें।','Choose details below.'))}</section>
      </div>
    </div>
    <button onClick={()=>{flip(!flipped);reveal(false)}}><RotateCw/>{flipped?l('छिपाएँ','Hide details'):l('पलटकर देखें','Flip to preview')}</button>
    <section className="jr-card">
      <h2><ShieldCheck/> {l('साझा करने के लिए चुनें','Choose what to share')}</h2>
      <p>{l('केवल इस डिवाइस पर। स्कैन करने वाला सब पढ़ सकता है।','Created on this device. Anyone scanning the code can read every selected field.')}</p>
      <label>{l('संपर्क जोड़ें','Optional contact')}<input type="tel" maxLength={40} value={contact} onChange={e=>{write(e.target.value);reveal(false);select(chosen.filter(id=>id!=='contact'))}}/></label>
      {member.id==='self' && user.emergency_contact_phone && <button onClick={()=>{write(user.emergency_contact_phone);reveal(false)}}>{l('सहेजा नंबर','Use saved contact')}</button>}
      {fields.map(([id,label,value])=><label className="jr-check" key={id}><input type="checkbox" checked={chosen.includes(id)} onChange={e=>{
        select(e.target.checked?[...chosen,id]:chosen.filter(v=>v!==id));reveal(false)
      }}/>{label} · {value}</label>)}
      <Link to="/care/memory">{l('एलर्जी या दवा जोड़ें','Add allergies or medications')}</Link>
      {!!included.length && !valid && <p role="alert">{l('कम जानकारी चुनें','Choose fewer details to fit the code.')}</p>}
      <button className="jr-primary" disabled={!valid} onClick={()=>reveal(!shown)}>{shown?l('कोड छिपाएँ','Hide QR'):l('कोड बनाएँ','Create QR')}</button>
      {valid && <OnlinePass text={text} key={text}/>}
      {shown && valid && <div className="sj-local-qr"><QRCodeSVG size={280} marginSize={4} value={text} title={l('स्वास्थ्य पास','Health passport')}/></div>}
    </section>
  </>
}

export function Rhythm() {
  const {data,member}=useJournal()
  const {l,lang}=useLanguage()
  const {user}=useAuth()
  const {reducedMotion}=useTheme()
  const [period,setPeriod]=useState(7)
  const [picked,setPicked]=useState(null)
  const today=getLocalDateKey()
  const wellness=member.id==='self'? loadDailyWellnessState(user.id):{}
  const days=Array.from({length:period},(_,i)=>{
    const date=shiftLocalDateKey(today,i-period+1)
    const rows=data.events.filter(e=>getLocalDateKey(e.at)===date && ['practice','mood','followup'].includes(e.kind))
    return {date,n:rows.length,active:rows.length>0 || wellness.activeDates?.includes(date)}
  })
  const count=days.filter(d=>d.active).length
  const [display,setDisplay]=useState(0)
  useEffect(()=>{
    if (!count || reducedMotion) return
    let frame
    const start=performance.now()
    const step=now=>{
      const n=Math.min(1,Math.max(0,now-start)/650)
      setDisplay(Math.round(n*count))
      if(n<1) frame=requestAnimationFrame(step)
    }
    frame=requestAnimationFrame(step)
    return ()=>cancelAnimationFrame(frame)
  },[count,reducedMotion])
  const title=l('सक्रिय दिन','Active days')
  const summary=title+' · '+count+'/'+period+' · '+days[0].date+' – '+today
  return <section className="jr-card">
    <div className="jr-row jr-between"><h2>{l('मेरी गतिविधि','My activity')}</h2>
      <Link to="/care/passport">{l('स्वास्थ्य पास','Health passport')} →</Link></div>
    <div className="sj-stats">
      <svg viewBox="0 0 112 112" role="img" aria-label={summary}>
        <circle cx="56" cy="56" r="47" fill="none" stroke="currentColor" opacity=".1" strokeWidth="9"/>
        <circle className="sj-streak" cx="56" cy="56" r="47" fill="none" stroke="var(--jr-accent)" strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset={100-count*100/period} transform="rotate(-90 56 56)" strokeWidth="9"/>
        <text x="56" y="64" fontSize="23" fontWeight="700" fill="currentColor" textAnchor="middle">{reducedMotion?count:Math.min(display,count)}/{period}</text>
      </svg>
      <div><b>{title}</b><div className="sj-bars" key={period} ref={node=>{if(node && !node.dataset.ready){node.scrollLeft=node.scrollWidth;node.dataset.ready='1'}}}>
        {days.map(d=><button key={d.date} aria-pressed={d.date===picked?.date} title={d.date} aria-label={d.date+' · '+(d.active?l('सक्रिय','Active'):l('कोई गतिविधि नहीं','No recorded activity'))+' · '+d.n} data-active={!!d.active}
          style={{'--percent':(d.active?Math.min(100,25+18*d.n):7)+'%'}} onClick={()=>setPicked(d)}/>)}
      </div></div>
    </div>
    <small aria-live="polite">{picked ? picked.date+' · '+(picked.active?l('सक्रिय','Active')+' · ':'')+picked.n+' '+l('दर्ज गतिविधियाँ','journal entries') : l('अभ्यास, मन की स्थिति व फ़ॉलोअप के दिन।','Days with wellness activity, mood logs or check-ins.')}</small>
    <div className="jr-row">{[7,30].map(n=><button key={n} aria-pressed={period===n} onClick={()=>{setPeriod(n);setPicked(null)}}>{n} {l('दिन','days')}</button>)}
      {navigator.share && <button onClick={()=>navigator.share({text:summary}).catch(()=>{})}><Share2/>{l('कुल साझा करें','Share count')}</button>}
      <Link to="/care/summary">{lang==='en'?'Trends':'रुझान'}</Link>
    </div>
  </section>
}

export function Palette() {
  const {l}=useLanguage()
  const [theme,set]=useState(()=>localStorage.sjPalette||'mist')
  return <section className="jr-card">
    <h2>{l('रंग चुनें','Colour palette')}</h2>
    <div className="jr-row">{[['mist',l('धुंध','Himalayan Mist')],['pine',l('देवदार','Pine Forest')],['midnight',l('मध्यरात्रि','Midnight')],['gold',l('सुनहरी सुबह','Golden Sunrise')]].map(([key,title])=>
      <button key={key} aria-pressed={theme===key} onClick={()=>{localStorage.sjPalette=key;document.documentElement.dataset.palette=key;set(key)}}>{title}</button>)}</div>
    <button onClick={()=>{localStorage.removeItem('sjAwakened');sessionStorage.removeItem('sanjeevani_splash_seen');window.location.assign('/')}}>{l('परिचय दोबारा देखें','Replay opening')}</button>
  </section>
}
