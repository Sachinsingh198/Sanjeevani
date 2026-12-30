import { useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { getLocalDateKey } from '../lib/dailyWellnessStore'
import { useJournal } from './JournalProvider'

export default function CareLog() {
  const { l } = useLanguage()
  const { member, data, add, save } = useJournal()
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

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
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
      saved = await add({kind:'plan', type, title, due:fields.date,
        detail:[fields.date,note].filter(Boolean).join(' · ')})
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
      <button disabled={busy} onClick={async () => {
        setBusy(true)
        const completed = new Date().toISOString()
        await save(d => ({...d,events:d.events.map(item => item.id === e.id ? {...item,completed} : item)}))
        setBusy(false)
      }}>{l('पूरा हुआ','Mark complete')}</button>
    </div>)}
    <details>
      <summary>{l('माप या तारीख जोड़ें','Add reading or follow-up')}</summary>
      <label>{l('प्रकार','Entry type')}<select value={type} disabled={busy} onChange={e => {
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
        <button disabled={busy}>{l('सहेजें','Save entry')}</button>
        <span role="status">{result}</span>
      </form>
    </details>
  </section>
}
