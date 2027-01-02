import { useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { getLocalDateKey } from '../lib/dailyWellnessStore'
import { useNotifications } from '../context/NotificationContext'
import { reminderAt } from './careDates'
import { Link } from 'react-router-dom'
import { useJournal } from './JournalProvider'

function ReminderOptions({permission}) {
  const {l}=useLanguage()
  return <>
    <div className="care-columns">
      <label>{l('कब','Remind me')}<select name="lead" defaultValue="0">
        <option value="0">{l('उसी दिन','On the day')}</option>
        <option value="1">{l('एक दिन पहले','One day before')}</option>
        <option value="7">{l('एक हफ़्ता पहले','One week before')}</option>
      </select></label>
      <label>{l('स्थानीय समय','Local time')}<input name="time" type="time" required defaultValue="09:00"/></label>
    </div>
    <small>{l('खाते में समय और सामान्य संदेश सहेजे जाएँगे।','Your account will store the time and a generic message.')}
      {permission!=='granted' && <Link to="/care/alerts"> {l('सूचना सेटिंग','Notification settings')}</Link>}</small>
  </>
}

export default function CareLog() {
  const { l } = useLanguage()
  const { member, data, add, save } = useJournal()
  const {schedules, scheduleReminder, removeReminder, permission} = useNotifications()
  const [notify, enable] = useState(false)
  const [type, choose] = useState('pressure')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const today = getLocalDateKey()
  const labels = {
    pressure: l('रक्तचाप','Blood pressure'),
    sugar: l('ब्लड शुगर','Blood glucose'),
    chronic: l('नियमित जाँच','Chronic care follow-up'),
    maternal: l('मातृ स्वास्थ्य भेंट','Maternal care visit'),
    vaccine: l('टीकाकरण','Vaccination'),
  }
  const pending = data.events.filter(e => e.kind === 'plan' && !e.completed)
    .sort((a,b) => a.due.localeCompare(b.due))
  const reading = type === 'pressure' || type === 'sugar'

  async function schedulePlan(id,due) {
    try {
      const created=await scheduleReminder({
        client_uid:'plan-'+id, category:'followup', schedule_kind:'once',
        next_due_at:due, target_url:'/care/history', meta:{planId:id,memberId:member.id},
        title:l('फ़ॉलोअप रिमाइंडर','Care follow-up'), body:l('मेरे रिकॉर्ड में योजना देखें।','Check your plan in My records.'),
      })
      setResult(created?.id ? l('रिमाइंडर सहेजा','Reminder scheduled') :
        l('इस डिवाइस पर सहेजा। सर्वर की पुष्टि बाकी है।','Saved on device. Server confirmation pending.'))
    } catch {
      setResult(l('योजना सहेजी गई। रिमाइंडर की पुष्टि नहीं हुई।','Plan saved. Reminder unconfirmed.'))
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    const due = notify && !reading ? reminderAt(fields.date,fields.time,Number(fields.lead)) : null
    if (notify && !reading && !due) {
      setResult(l('भविष्य का रिमाइंडर समय चुनें।','Choose a reminder time in the future.'))
      return
    }
    setBusy(true)
    const title = labels[type]
    const note = fields.note.trim()
    let saved
    if (reading) {
      const measures = type === 'pressure'
        ? [['Systolic',fields.upper,'mmHg'], ['Diastolic',fields.lower,'mmHg']]
        : [['Blood glucose',fields.glucose,fields.unit]]
      const group = crypto.randomUUID()
      const at = new Date().toISOString()
      const entries = measures.map(([label,value,unit]) => ({
        id:crypto.randomUUID(), kind:'report', group, at, title:label+' · '+value+' '+unit,
        detail:[fields.date,note].filter(Boolean).join(' · '),
        reading:{label,value,unit,date:fields.date},
      }))
      saved = await save(d => ({...d,events:[...entries,...d.events]}))
    } else {
      const id=crypto.randomUUID()
      saved = await add({id,kind:'plan', type, title, due:fields.date,
        detail:[fields.date,note].filter(Boolean).join(' · ')})
      if (saved && due) {
        await schedulePlan(id,due)
        form.reset()
        enable(false)
        setBusy(false)
        return
      }
    }
    if (saved) form.reset()
    setResult(saved ? l('जर्नल में सहेजा','Saved in journal') : '')
    setBusy(false)
  }

  return <section className="jr-card">
    <h2>{l('माप और फ़ॉलोअप','Readings and follow-ups')} · {member.name}</h2>
    <small>{l('इस डिवाइस पर। तारीख अपने डॉक्टर या टीकाकरण कार्ड से लें।','On this device. Use dates from your clinician or vaccination card.')}</small>
    {pending.map(e => <div className="jr-line" key={e.id}>
      <span>{labels[e.type]} · {e.detail} {e.due <= today && <b>{l('देय','Due')}</b>}</span>
      {schedules.filter(s=>s.meta?.planId===e.id && s.status==='active').map(s=>
        <small key={s.client_uid}>{l('रिमाइंडर','Reminder')} · {new Date(s.next_due_at).toLocaleString()}</small>)}
      {e.due>=today && !schedules.some(s=>s.meta?.planId===e.id && s.status==='active') &&
        <details>
          <summary>{l('योजना का रिमाइंडर','Set plan reminder')}</summary>
          <form onSubmit={async event=>{
            event.preventDefault()
            const fields=new FormData(event.currentTarget)
            const at=reminderAt(e.due,fields.get('time'),Number(fields.get('lead')))
            if(!at) return setResult(l('भविष्य का समय चुनें।','Choose a reminder time in the future.'))
            setBusy(true)
            await schedulePlan(e.id,at)
            setBusy(false)
          }}>
            <ReminderOptions permission={permission}/>
            <button disabled={busy}>{l('रिमाइंडर सहेजें','Schedule reminder')}</button>
          </form>
        </details>}
      <button disabled={busy} onClick={async () => {
        setBusy(true)
        const completed = new Date().toISOString()
        setResult('')
        const done=await save(d => ({...d,events:d.events.map(item => item.id === e.id ? {...item,completed} : item)}))
        const reminder=schedules.find(s=>s.meta?.planId===e.id && s.status==='active')
        if(done && reminder) await removeReminder(reminder.client_uid)
        setBusy(false)
      }}>{l('पूरा हुआ','Mark complete')}</button>
    </div>)}
    {schedules.filter(s=>s.meta?.planId && s.status==='active' &&
      data.events.some(e=>e.id===s.meta.planId && e.completed)).map(s=>
      <div role="status" key={s.client_uid}>{l('पूरा हुआ, रिमाइंडर हटाना बाकी है।','Completed. Reminder cancellation pending.')}
        <button onClick={()=>removeReminder(s.client_uid)}>{l('फिर हटाएँ','Retry cancellation')}</button>
      </div>)}
    <p role="status">{result}</p>
    <details>
      <summary>{l('माप या तारीख जोड़ें','Add reading or follow-up')}</summary>
      <label>{l('प्रकार','Entry type')}<select value={type} disabled={busy} onChange={e => {
        enable(false)
        choose(e.target.value)
        setResult('')
      }}>{Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <form key={type} onSubmit={submit}>
        <label>{reading ? l('माप की तारीख','Measurement date') : l('अगली तारीख','Follow-up date')}
          <input type="date" name="date" required max={reading ? today : undefined} defaultValue={reading ? today : ''}/></label>
        {type === 'pressure' && <div className="care-columns">
          <label>{l('ऊपर का माप','Systolic')} (mmHg)<input type="number" min="1" name="upper" required/></label>
          <label>{l('नीचे का माप','Diastolic')} (mmHg)<input type="number" min="1" name="lower" required/></label>
        </div>}
        {type === 'sugar' && <div className="care-columns">
          <label>{labels.sugar}<input type="number" name="glucose" min="0.01" step="any" required/></label>
          <label>{l('इकाई','Unit')}<select name="unit" required defaultValue=""><option value="">—</option>
            <option>mg/dL</option><option>mmol/L</option></select></label>
        </div>}
        <label>{type === 'vaccine' ? l('टीके का नाम','Vaccine name') : l('नोट','Note')}
          <input name="note" required={type === 'vaccine'} pattern={type === 'vaccine' ? '.*\\S.*' : undefined} maxLength="120"/></label>
        {!reading && <>
          <label className="jr-check"><input type="checkbox" checked={notify} onChange={e=>enable(e.target.checked)}/>
            {l('फ़ॉलोअप रिमाइंडर जोड़ें','Add a follow-up reminder')}</label>
          {notify && <ReminderOptions permission={permission}/>}
        </>}
        <button disabled={busy}>{l('सहेजें','Save entry')}</button>
      </form>
    </details>
  </section>
}
