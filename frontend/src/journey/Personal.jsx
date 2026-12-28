import {Draft} from '../clinic/Sharing'
import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { useAuth } from '../context/AuthContext'
import { getFamilyMembers, setActiveFamilyMember } from '../lib/familyStore'
import { getLocalDateKey } from '../lib/dailyWellnessStore'
import { useJournal } from './JournalProvider'
import { readJournal } from './journal'
import { activeCases, forMember, remaining } from './care'
import toast from 'react-hot-toast'

export function Family() {
  const { user } = useAuth()
  const { data,member } = useJournal()
  const { familySchedules } = useNotifications()
  const { l } = useLanguage()
  const navigate = useNavigate()
  const [stats,show] = useState({})
  useEffect(() => {
    let live = true
    for (const m of getFamilyMembers(user)) {
      const read = m.id === member.id ? Promise.resolve({data}) : readJournal(user.id+'/'+m.id)
      read.then(r => {
        if (!live) return
        const item = r.locked ? null : {plans:activeCases(r.data.events).length,
          low:(r.data.medicines || []).filter(x => remaining(x) <= x.low).length}
        show(prev => ({...prev,[m.id]:item}))
      }).catch(() => { if (live) show(prev => ({...prev,[m.id]:null})) })
    }
    return () => { live = false }
  },[data,user,member.id])
  const tasks=getFamilyMembers(user).flatMap((m,i)=>{
    const info=stats[m.id]
    if(!info)return []
    const label='Profile '+(i+1)+' · '
    return [label+info.low+' low-stock items, '+info.plans+' active plans',...forMember(familySchedules,m.id).map(r=>label+'Reminder '+new Date(r.next_due_at).toLocaleString())]
  }).join('\n')
  return <>
    <Link className="jr-line" to="/care/caregivers">{l('देखभालकर्ता','Caregiver dashboard')} →</Link>
    <Link to="/journey">{l('देखभाल यात्रा','Care journey')}</Link>
    {tasks&&<Draft key={tasks} source={tasks} planning/>}
    <p>{l('खाते के रिमाइंडर और इस फ़ोन की योजनाएँ।','Account reminders and plans on this device.')}</p>
    {getFamilyMembers(user).map(m => {
      const info = stats[m.id]
      const next = forMember(familySchedules,m.id)
      return <section className="jr-card" key={m.id}>
        <h2>{m.name}</h2>
        {info === null ? <p>{l('लॉक या अनुपलब्ध','Locked or unavailable')}</p> : info && <>
          <p>{info.plans} {l('जारी योजनाएँ','active plans')} · {info.low} {l('कम स्टॉक','low stock')}</p>
          {next.map(r => <p key={r.client_uid}>{localStorage.sjShared === '1' ? l('रिमाइंडर','Reminder'):r.title} · {new Date(r.next_due_at).toLocaleString()}</p>)}
        </>}
        <div className="jr-row">
          <button onClick={() => {setActiveFamilyMember(m.id,user); navigate('/mitra')}}>{l('प्रोफ़ाइल खोलें','Open profile')}</button>
          <button onClick={() => {setActiveFamilyMember(m.id,user); navigate('/journey?tab=queue')}}>{l('भेंट','Visits')}</button>
          <button onClick={() => {setActiveFamilyMember(m.id,user); navigate('/care/history')}}>{l('इतिहास','History')}</button>
        </div>
      </section>
    })}
  </>
}

export function Summary() {
  const { data,carry } = useJournal()
  const { l } = useLanguage()
  const navigate = useNavigate()
  const [month,pick] = useState(getLocalDateKey().slice(0,7))
  const rows = data.events.filter(r => getLocalDateKey(r.at).startsWith(month))
  const counts = Object.create(null)
  for (const e of rows.filter(x => x.kind === 'consult')) {
    const key = e.title.trim().toLowerCase()
    counts[key] = (counts[key] || 0)+1
  }
  const groups = new Map()
  for (const {reading:r} of data.events.filter(e => e.reading)) {
    const key = r.label.trim().toLowerCase()+' · '+r.unit.trim()
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key).push(r)
  }
  const lines = [
    month, Object.values(counts).reduce((a,b) => a+b,0)+' '+l('परामर्श','consultations'),
    rows.filter(e => e.kind === 'followup').length+' '+l('फ़ॉलोअप','check-ins'),
    rows.filter(e => e.kind === 'report').length+' '+l('माप','measurements'),
    ...Object.entries(counts).filter(([,n]) => n>1).map(([name,n]) => name+' × '+n)
  ]
  return <>
    <section className="jr-card">
      <label>{l('माह','Month')}<input type="month" value={month} required onChange={e => {if(e.target.value) pick(e.target.value)}}/></label>
      {lines.map((line,i) => <p key={i}>{line}</p>)}
      <button onClick={() => navigate('/care/visit',carry(lines.join('\n')))}>{l('डॉक्टर के लिए देखें','Review for doctor')}</button>
      <Link to="/care/memory">{l('एलर्जी और दवाएँ','Allergies & health memory')}</Link>
    </section>
    <h2>{l('सभी सहेजे माप','All confirmed measurements')}</h2>
    <Link to="/care/reports">{l('रिपोर्ट जोड़ें','Add a report')}</Link>
    {[...groups].map(([key,group]) => {
      const max = Math.max(0.0001,...group.map(r => Math.abs(Number(r.value))))
      return <section className="jr-card" key={key}>
        <h3>{key}</h3>
        {group.sort((a,b) => a.date.localeCompare(b.date)).map((r,i) => <div key={i}>
          <b>{r.date} · {r.value} {r.unit}</b>
          <div className="jr-bar"><div style={{width:100*Math.abs(Number(r.value))/max+'%'}}/></div>
        </div>)}
      </section>
    })}
  </>
}

export function Women() {
  const { data,save,protected:locked } = useJournal()
  const { l } = useLanguage()
  const { scheduleReminder } = useNotifications()
  const options = [l('मासिक धर्म','Period'),l('गर्भावस्था','Pregnancy'),l('प्रसव के बाद','Postpartum'),l('अन्य','Other')]
  return <>
    <p>{l('निजी नोट इस जर्नल में रहते हैं। वैकल्पिक रिमाइंडर खाते में सहेजे जाते हैं।','Private notes stay in this journal. Optional reminders are saved to your account.')}</p>
    {!locked && <Link to="/care/settings">{l('पासफ़्रेज़ लगाएँ','Protect this journal with a passphrase')}</Link>}
    <form className="jr-card" onSubmit={async e => {
      e.preventDefault()
      const form = e.currentTarget
      const {category,date,notes,when} = Object.fromEntries(new FormData(form))
      if (when && Date.parse(when) <= Date.now()) return toast.error(l('समय जाँचें','Choose a future reminder'))
      const item = {id:crypto.randomUUID(),category,date,notes}
      if (!await save(d => ({ ...d,privateNotes:[item,...(d.privateNotes || [])] }))) return
      if (when) await scheduleReminder({category:'followup',title:l('मुलाक़ात','Appointment'),body:l('समय जाँचें','Check your calendar'),schedule_kind:'once',next_due_at:new Date(when).toISOString(),target_url:'/mitra'})
      form.reset()
    }}>
      <label>{l('विषय','Topic')}<select name="category">{options.map((o,i) => <option key={o} value={i}>{o}</option>)}</select></label>
      <label>{l('तारीख','Date')}<input type="date" name="date" defaultValue={getLocalDateKey()} required/></label>
      <label>{l('निजी नोट','Private note')}<textarea name="notes" required maxLength="600"/></label>
      <label>{l('वैकल्पिक रिमाइंडर','Optional appointment reminder')}<input type="datetime-local" name="when"/></label>
      <button className="jr-primary">{l('सहेजें','Save private note')}</button>
    </form>
    {(data.privateNotes || []).map(item => <section key={item.id} className="jr-card">
      <b>{item.date} · {options[item.category]}</b><p>{item.notes}</p>
      <button onClick={() => {
        if (confirm(l('नोट हटाएँ?', 'Remove this note? Account reminders are managed separately.'))) save(d => ({...d,privateNotes:d.privateNotes.filter(n => n.id !== item.id)}))
      }}>{l('हटाएँ','Delete note')}</button>
    </section>)}
    <Link to="/care/schemes">{l('मातृ स्वास्थ्य योजनाएँ','Maternal health schemes')}</Link>
    <a href="https://nhm.gov.in/index1.php?lang=1&level=2&lid=218&sublinkid=822" target="_blank" rel="noreferrer">{l('राष्ट्रीय स्वास्थ्य मिशन','National Health Mission')} ↗</a>
  </>
}
