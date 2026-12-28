import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Pill, Printer } from 'lucide-react'
import toast from 'react-hot-toast'
import { useJournal } from './JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import StockAlert from './StockAlert'
import { supplyDays } from './planning'
import { getLocalDateKey, shiftLocalDateKey } from '../lib/dailyWellnessStore'
import { remaining, moveStock, forMember } from './care'
import { Extract } from './Visit'
import OfflineInput from './OfflineInput'
import {reminderTime} from './commands'

function Medicine({ item }) {
  const [selectedTime,setTime]=useState('')
  const navigate = useNavigate()
  const { save, member, carry } = useJournal()
  const { l } = useLanguage()
  const { schedules, scheduleReminder, removeReminder } = useNotifications()
  const [busy, setBusy] = useState(false)
  const active = forMember(schedules,member.id).filter(s => s.meta?.medicineId === item.id)
  const count = remaining(item)
  const days = supplyDays(item,count,getLocalDateKey())
  const expired = item.expiry && item.expiry < getLocalDateKey()
  const update = async (action,amount) => {
    const entry = {action,amount,at:new Date().toISOString()}
    if (moveStock(item,entry) === item) return toast.error(l('मात्रा जाँचें','Check the quantity'))
    setBusy(true)
    try {
      await save(d => ({...d,medicines:d.medicines.map(m => m.id === item.id ? moveStock(m,entry) : m)}))
    } finally { setBusy(false) }
  }
  const labels = {taken:l('ली','Taken'), skip:l('छोड़ी','Skipped'), refill:l('खरीदी','Restocked')}
  return <section className="jr-card">
    <div className="jr-row jr-between"><h2><Pill/> {item.name}</h2>
      <strong>{count} {l('बाकी','left')}</strong></div>
    <p>{item.instructions}</p>
    {!expired && <small>{days ? l('दर्ज उपयोग के अनुसार अनुमानित दिन शेष','Estimated days left from logged use')+' · '+days :
      count>0 && l('अनुमान के लिए पिछले 14 दिनों में कम से कम 3 दिन का रिकॉर्ड चाहिए।','Log use on at least 3 days in the past 14 for a stock estimate.')}</small>}
    <StockAlert type="refill" id={item.id} date={days && !expired ? shiftLocalDateKey(getLocalDateKey(),days) : null}/>
    <StockAlert type="expiry" id={item.id} date={item.expiry}/>
    {item.expiry && <small>{l('समाप्ति','Expiry')} · {item.expiry}</small>}
    {expired && <p role="alert">{l('तारीख बीत गई','Past expiry date')}</p>}
    {count <= item.low && <div className="jr-note">
      {l('स्टॉक कम है','Low stock')} · <Link to="/care/nearby">{l('फार्मेसी खोजें','Find a pharmacy')}</Link>
    </div>}
    <form className="jr-control" onSubmit={e => {
      e.preventDefault()
      update(e.nativeEvent.submitter.value, Number(e.currentTarget.elements.amount.value))
    }}>
      <label>{l('दर्ज इकाइयाँ','Units to record')}<input type="number" name="amount" defaultValue="1" min="1" max="100000" required/></label>
      <div className="jr-row">
        <button value="taken" disabled={busy || !count || expired}>{labels.taken}</button>
        <button value="skip" disabled={busy}>{labels.skip}</button>
        <button value="refill" disabled={busy || expired}>{labels.refill}</button>
      </div>
    </form>
    {active.filter(s=>!s.meta?.alertType).map(s => <div className="jr-row" key={s.client_uid}>
      <span>{s.title} · {new Date(s.next_due_at).toLocaleString()}</span>
      <button onClick={async () => {if(await removeReminder(s.id ?? s.client_uid)===false)toast.error(l('रद्द नहीं हुआ। कनेक्शन जाँचें।','Reminder still active. Check your connection and retry.'))}}>{l('रद्द करें','Cancel reminder')}</button>
    </div>)}
    <details className="jr-control">
      <summary>{l('रिमाइंडर जोड़ें','Add reminder')}</summary>
      <form onSubmit={async e => {
        e.preventDefault()
        const form = e.currentTarget
        const {when,kind} = Object.fromEntries(new FormData(form))
        if (Date.parse(when) <= Date.now()) return toast.error(l('आने वाला समय चुनें','Choose a future time'))
        setBusy(true)
        try {
          await scheduleReminder({category:'medicine',title:kind === 'refill' ? l('स्टॉक जाँचें','Check supply') : l('दवा का समय','Medicine reminder'),
            body:l('दवा सूची खोलें','Check your cabinet'),schedule_kind:kind === 'daily' ? 'daily':'once',
            time_of_day:kind === 'daily' ? when.slice(11,16):null,next_due_at:new Date(when).toISOString(),
            target_url:'/care/cabinet',meta:{medicineId:item.id}})
          form.reset()
          setTime('')
        } finally {setBusy(false)}
      }}>
        <label>{l('प्रकार','Type')}<select name="kind">
          <option value="once">{l('एक बार','Once')}</option>
          {!expired && <option value="daily">{l('रोज़','Daily')}</option>}
          <option value="refill">{l('फिर खरीदें','Refill')}</option>
        </select></label>
        <OfflineInput label={l('समय बोलें · कल 18:30','Speak a time · tomorrow 6 PM')} onText={text=>{
          const next=reminderTime(text,new Date())
          setTime(next)
          if(!next)toast.error(l('समय जाँचें','Choose a future time manually'))
        }}/>
        <label>{l('समय','Time')}<input required name="when" type="datetime-local" value={selectedTime} onChange={e=>setTime(e.target.value)}/></label>
        <label className="jr-check"><input key={selectedTime} required type="checkbox"/>{l('निर्देश जाँचे। खाते में समय सहेजें।','I verified the instructions and agree to save the time to account reminders.')}</label>
        <button disabled={busy}>{l('सहेजें','Save reminder')}</button>
      </form>
    </details>
    <details><summary>{l('दवा का रिकॉर्ड','Medication log')} ({item.movements.length})</summary>
      {item.movements.map((m,i) => <p key={i}>{new Date(m.at).toLocaleString()} · {labels[m.action]} {m.action !== 'skip' && m.amount}</p>)}
      {item.movements.length > 0 && <button onClick={() => save(d => ({...d, medicines:d.medicines.map(m => m.id === item.id ? {...m,movements:m.movements.slice(1)}:m)}))}>{l('पिछला हटाएँ','Undo last entry')}</button>}
    </details>
    <div className="jr-row jr-control">
      <button onClick={() => navigate('/care/community?service=share',carry(item.name+' · '+count+' '+l('बाकी','left')))}>{l('सहायता माँगें','Request caregiver help')}</button>
      <button disabled={busy || active.length > 0} onClick={() => {
        if (confirm(l('यह दवा और इसका रिकॉर्ड हटाएँ?', 'Remove this medicine and its log?'))) save(d => ({...d,medicines:d.medicines.filter(m => m.id !== item.id)}))
      }}>{l('हटाएँ','Remove')}</button>
    </div>
    {!!active.length && <small>{l('हटाने से पहले रिमाइंडर रद्द करें।','Cancel active reminders before removing.')}</small>}
  </section>
}

export default function Cabinet() {
  const { data, save, member, draft:visit } = useJournal()
  const { l } = useLanguage()
  const [draft, setDraft] = useState({name:'',instructions:''})
  const list = data.medicines || []
  return <div className="jr-stack jr-print">
    <div className="jr-row jr-between"><b>{member.name} · {list.length} {l('दवाएँ','medicines')}</b>
      <button className="jr-control" onClick={() => window.print()}><Printer/>{l('प्रिंट','Print list')}</button></div>
    <details className="jr-card jr-control" open={!list.length||!!visit?.prescription}>
      <summary>{l('दवा जोड़ें','Add medicine')}</summary>
      {visit?.prescription && <section className="jr-note">
        <strong>{l('भेंट के निर्देश','Visit instructions')} · {visit.author}</strong>
        <p style={{whiteSpace:'pre-wrap'}}>{visit.prescription}</p>
        <small>{l('एक बार में एक दवा दर्ज करें। मूल पर्ची से मिलाएँ।','Enter one medicine at a time. Check each entry against the original prescription.')}</small>
        {visit.prescription.length<=400 && !visit.prescription.includes('\n') && <button type="button"
          disabled={!!draft.instructions} onClick={()=>setDraft({...draft,instructions:visit.prescription})}>
          {l('निर्देश कॉपी करें','Copy to written instructions')}
        </button>}
      </section>}
      <Extract kind="medication" onPick={f => setDraft({name:(f.label || '').slice(0,100),printed:f.printed_expiry||'',instructions:[f.value,f.unit,f.frequency,f.instructions].filter(Boolean).join(' ').slice(0,400)})}/>
      {draft.printed&&<p role="status">{l('पैक से जाँचें और तारीख खुद भरें','Check the packaging and enter expiry manually')} · {draft.printed}</p>}
      <form onSubmit={async e => {
        e.preventDefault()
        const form = e.currentTarget
        const {initial,low,expiry} = Object.fromEntries(new FormData(form))
        if (!draft.name.trim()) return
        const item = {name:draft.name,instructions:draft.instructions,id:crypto.randomUUID(),at:new Date().toISOString(),initial:Number(initial),low:Number(low),expiry,movements:[]}
        if (await save(d => ({...d,medicines:[item,...(d.medicines || [])]}))) {
          setDraft({name:'',instructions:''})
          form.reset()
        }
      }}>
        <label>{l('दवा का नाम','Medicine name')}<input required maxLength={100} value={draft.name} onChange={e => setDraft({...draft,name:e.target.value})}/></label>
        <label>{l('लिखे हुए निर्देश','Written instructions')}<textarea maxLength={400} value={draft.instructions} onChange={e => setDraft({...draft,instructions:e.target.value})}/></label>
        <div className="jr-pair">
          <label>{l('कुल इकाइयाँ','Units in stock')}<input type="number" required min="0" max="100000" name="initial"/></label>
          <label>{l('कम स्टॉक सीमा','Low stock at')}<input type="number" required min="0" max="100000" defaultValue="3" name="low"/></label>
        </div>
        <label>{l('समाप्ति तारीख','Expiry date')}<input type="date" name="expiry"/></label>
        <label className="jr-check"><input required type="checkbox"/>{l('मैंने विवरण और व्यक्ति जाँचे हैं।','I checked the details and family member.')}</label>
        <button className="jr-primary">{l('दवा सहेजें','Save medicine')}</button>
      </form>
    </details>
    {list.map(item => <Medicine key={item.id} item={item}/>)}
  </div>
}
