import { useState } from 'react'
import { Link } from 'react-router-dom'
import { get, set, del } from 'idb-keyval'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useJournal } from './JournalProvider'
import { getLocalDateKey } from '../lib/dailyWellnessStore'

export function VillageMap({rows,position,layers=false}) {
  const [hidden,toggle] = useState([])
  const [selected,select]=useState('')
  const { l } = useLanguage()
  const mapped = rows.filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lng))
  const points = mapped.filter(r=>!hidden.includes(r.kind))
  if (!mapped.length && !layers) return null
  const types = {facility:l('स्वास्थ्य केंद्र','Facilities'),road:l('सड़कें','Roads'),event:l('शिविर','Camps')}
  const colors = {event:'#7743a5',road:'#ad4018',facility:'#174e42'}
  if (position) points.push({id:'here',title:l('आप','You'),lat:position.latitude,lng:position.longitude})
  const lat = points.map(p => p.lat)
  const lng = points.map(p => p.lng)
  const west = lng.length ? Math.min(...lng) : 0, north = lat.length ? Math.max(...lat) : 0
  const factor = Math.max(0.01, Math.cos(north*Math.PI/180))
  const width = (Math.max(west,...lng)-west)*factor, height = north-Math.min(north,...lat)
  const scale = Math.min(270/(width || 0.0001),148/(height || 0.0001))
  return <details className="jr-card">
    <summary>{l('गाँव का नक्शा','Village map')}</summary>
    <p>{l('स्थान संकेत मात्र। सड़क या मार्ग नहीं।','Relative locations only. Confirm road conditions before travel.')}</p>
    {layers && <>
      <div className="jr-row">{Object.entries(types).map(([key,label])=>
        <button key={key} aria-pressed={!hidden.includes(key)} onClick={()=>toggle(old=>old.includes(key)?old.filter(k=>k!==key):[...old,key])}>
          <span aria-hidden style={{color:colors[key]}}>●</span> {label} · {mapped.filter(r=>r.kind===key).length}
        </button>)}</div>
      {rows.length>mapped.length && <small>{rows.length-mapped.length} {l('बिना निर्देशांक के, केवल सूची में','without coordinates, available in lists only')}</small>}
    </>}
    {points.length>0 && <svg viewBox="0 0 320 200" width="100%" role="img" aria-label={l('केंद्रों की स्थिति','Facility locations')}>
      <rect width="320" height="200" fill="var(--surface-secondary)" rx="18"/>
      {[1,2,3,4].map(i => <path key={i} stroke="currentColor" opacity=".12" d={'M0 '+i*40+'h320M'+i*64+' 0v200'}/>)}
      <text x="6" y="18" fontSize="11" fill="currentColor">N ↑</text>
      {points.map((p,i) => <g key={p.id} onClick={()=>select(p.id)} style={{cursor:'pointer'}} transform={'translate('+(160+((p.lng-west)*factor-width/2)*scale)+' '+(100+((north-p.lat)-height/2)*scale)+')'}>
        <circle r={selected===p.id?15:12} fill={p.id === 'here' ? '#964520':selected===p.id?'#325da3':colors[p.kind]||'#174e42'}/>
        <text y="4" textAnchor="middle" fill="white" fontSize="11">{i+1}</text>
      </g>)}
    </svg>}
    {points.map((p,i) => <div key={p.id}><button aria-pressed={selected===p.id} onClick={()=>select(p.id)}>{i+1} · {p.title} {p.place}</button>
      {selected===p.id&&p.id!=='here'&&<p>{[p.when&&new Date(p.when).toLocaleString(),p.hours,p.access,p.transport,p.detail,p.supplies,p.layers].filter(Boolean).join(' · ')} {p.phone&&<a href={'tel:'+p.phone}>{p.phone}</a>}</p>}</div>)}
  </details>
}

export function FieldReadiness({pack,user,data}) {
  const { l } = useLanguage()
  const [result,setResult] = useState('')
  const test = async () => {
    const key = 'sj-test-'+crypto.randomUUID()
    try {
      await set(key,1)
      const ok = await get(key) === 1
      await del(key)
      const usage = await navigator.storage?.estimate?.()
      setResult([ok ? l('स्टोरेज उपलब्ध','Storage writable') : l('स्टोरेज विफल','Storage failed'),
        usage?.usage && Math.ceil(usage.usage/1048576)+' MB',
        navigator.serviceWorker?.controller ? l('ऐप कैश सक्रिय','App cache active'):l('ऐप कैश जाँचें','App cache unconfirmed'),
        (pack?.rows || []).filter(r => Date.parse(r.expires)>Date.now()).length+' '+l('वैध प्रविष्टियाँ','current entries'),
        pack?.audio ? l('ऑडियो सहेजा','Audio saved'):l('ऑडियो नहीं','Audio missing')].filter(Boolean).join(' · '))
    } catch { setResult(l('स्टोरेज विफल','Unable to write device storage')) }
  }
  const records = data.encounters || []
  return <>
    <button onClick={test}>{l('ऑफ़लाइन क्षमता जाँचें','Check offline readiness')}</button>
    <p role="status">{result}</p>
    {user?.role === 'asha' && <Link to="/asha">ASHA · {records.filter(r => !r.synced).length} {l('बाकी','pending')} · {records.filter(r => r.synced).length} {l('सिंक हुए','synced')} →</Link>}
  </>
}

export function Camps() {
  const { user } = useAuth()
  const { l } = useLanguage()
  const { data,save } = useJournal()
  const camps = data.camps || []
  if (!['asha','admin'].includes(user.role)) return <Link to="/care/nearby">{l('शिविर खोजें','Find public camps')}</Link>
  const change = (id,edit) => save(d => ({...d,camps:d.camps.map(c => c.id === id ? edit(c) : c)}))
  return <>
    <p>{l('इस डिवाइस पर निजी रजिस्टर। पहचान की जगह टोकन लिखें।','Private offline register. Use participant codes in place of names.')}</p>
    <Link to="/care/community?service=event">{l('शिविर की सूचना प्रकाशित करें','Submit an event for publication')}</Link>
    <form className="jr-card" onSubmit={async e => {
      e.preventDefault()
      const form = e.currentTarget
      const item = {...Object.fromEntries(new FormData(form)),id:crypto.randomUUID(),people:[]}
      if (await save(d => ({...d,camps:[item,...(d.camps || [])]}))) form.reset()
    }}>
      <label>{l('शिविर और गाँव','Camp and village')}<input name="title" required maxLength="100"/></label>
      <label>{l('दिन','Date')}<input type="date" name="date" required defaultValue={getLocalDateKey()}/></label>
      <button className="jr-primary">{l('शिविर बनाएँ','Create camp')}</button>
    </form>
    {camps.map(c => <section className="jr-card" key={c.id}>
      <h2>{c.title}</h2><p>{c.date} · {c.people.filter(p => p.here).length}/{c.people.length} {l('उपस्थित','attended')}</p>
      <form onSubmit={async e => {
        e.preventDefault()
        const form = e.currentTarget
        const code = form.elements.code.value.trim().toUpperCase()
        if (code && await change(c.id,v => v.people.some(p => p.code === code) ? v : {...v,people:[...v.people,{code,here:false}]})) form.reset()
      }}>
        <label>{l('टोकन','Participant code')}<input name="code" required maxLength={24}/></label>
        <button>{l('पंजीकरण','Register participant')}</button>
      </form>
      {c.people.map(p => <div key={p.code}><label className="jr-check" key={p.code}><input type="checkbox" checked={p.here}
        onChange={() => change(c.id,v => ({...v,people:v.people.map(x => x.code === p.code ? {...x,here:!x.here}:x)}))}/>{p.code}</label>
        {p.here&&<><label>{l('फ़ॉलो-अप तारीख','Follow-up date')}<input type="date" value={p.due||''} onChange={e=>{const due=e.target.value;change(c.id,v=>({...v,people:v.people.map(x=>x.code===p.code?{...x,due,done:false}:x)}))}}/></label>
        {p.due&&<button onClick={()=>change(c.id,v=>({...v,people:v.people.map(x=>x.code===p.code?{...x,done:!x.done}:x)}))}>{p.done?'✓ Reopen':(p.due<getLocalDateKey()?'Overdue · ':'')+'Complete follow-up'}</button>}</>}
      </div>)}
      <button onClick={() => {
        if (confirm(l('रजिस्टर हटाएँ?', 'Delete this register?'))) save(d => ({...d,camps:d.camps.filter(x => x.id !== c.id)}))
      }}>{l('हटाएँ','Delete register')}</button>
    </section>)}
  </>
}

export function Schemes() {
  const {l} = useLanguage()
  const [q,search] = useState('')
  const schemes = [
    ['PM-JAY',l('अस्पताल सहायता','Hospital coverage'),'https://pmjay.gov.in/'],
    ['Janani Suraksha Yojana',l('मातृ स्वास्थ्य','Maternal health'),'https://nhm.gov.in/index1.php?lang=1&level=3&lid=309&sublinkid=841'],
    ['myScheme',l('अन्य सरकारी योजनाएँ','Other government benefits'),'https://www.myscheme.gov.in/'],
  ]
  return <>
    <label>{l('योजना खोजें','Find a scheme')}<input type="search" value={q} onChange={e => search(e.target.value)}/></label>
    <p>{l('पात्रता और नियम सरकारी वेबसाइट से जाँचें।','Check eligibility and terms on the official website. External links need internet.')}</p>
    {schemes.filter(([name,category]) => (name+' '+category).toLowerCase().includes(q.trim().toLowerCase())).map(([name,category,url]) =>
      <a className="jr-line" key={name} href={url} target="_blank" rel="noreferrer">{name} · {category} ↗</a>)}
  </>
}
