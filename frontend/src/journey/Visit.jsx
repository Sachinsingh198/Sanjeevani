import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { useJournal } from './JournalProvider'
import { compareValues, validReading } from './journal'
import { uploadMedicalDocuments } from '../api/aiCareClient'
import { getLocalDateKey } from '../lib/dailyWellnessStore'
import toast from 'react-hot-toast'

export function Extract({ onPick,kind }) {
  const { l } = useLanguage()
  const [fields, setFields] = useState([])
  const [status, setStatus] = useState('')
  const [consent, setConsent] = useState(false)
  return <details>
    <summary>{l('फ़ोटो या PDF से भरें','Import from a photo or PDF')}</summary>
    <label className="jr-check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>
      {l('मैं दस्तावेज़ सर्वर पर भेजने, सहेजने और AI सेवा से पढ़ने की अनुमति देता हूँ।','I agree to upload this document to the server for storage and processing by the configured AI service.')}</label>
    <input type="file" aria-label={l('दस्तावेज़','Document')} accept="image/png,image/jpeg,application/pdf" disabled={!consent || status === 'busy'} onChange={async e => {
      const file = e.target.files[0]
      if (!file) return
      setStatus('busy'); setFields([])
      try {
        const result = await uploadMedicalDocuments(crypto.randomUUID(),[file])
        const doc=result.latest_document
        if(doc?.is_demo||doc?.source_verification?.simulated_demo)throw new Error()
        const items = doc?.extracted_fields?.filter(f=>!kind||f.field_group===kind)
        if (!items?.length) throw new Error()
        setFields(items)
        setStatus('')
      } catch { setStatus('error') }
    }}/>
    <p role="status">{status === 'busy' ? l('पढ़ रहे हैं…','Reading…') : status && l('पढ़ नहीं पाए। खुद भरें।','Could not extract values. Enter them manually.')}</p>
    {fields.length>0&&<p>{l('पैक से मिलाएँ और पुष्टि करें।','Compare each highlighted value with the original label before saving. Select a line to review it.')}</p>}
    {fields.map((f,i) => <div className="care-inset" key={i}>
      <small>{l('पृष्ठ','Page')} {f.source_page||'—'} · {l('मूल दस्तावेज़ से जाँचें','Check against the original')}</small>
      {f.source_excerpt&&<blockquote>{f.source_excerpt}</blockquote>}
      {f.uncertainty_reason&&<p>{f.uncertainty_reason}</p>}
      {f.reference_range&&kind==='lab_result'&&<p>{l('लिखित सीमा','Reported reference range')} · {f.reference_range}</p>}
      {kind==='medication'&&<p>{l('समाप्ति','Expiry text')} · {f.printed_expiry||l('नहीं मिला','Not found')}</p>}
      <button type="button" onClick={() => onPick(f)}>
      {f.uncertainty_flag && l('अस्पष्ट • ','Uncertain • ')}<strong>{f.label}</strong> <mark>{[f.value,f.unit].filter(Boolean).join(' ')}</mark> {f.frequency}
    </button></div>)}
  </details>
}

function Reminder({ initial = '' }) {
  const { scheduleReminder } = useNotifications()
  const { l } = useLanguage()
  const [busy, setBusy] = useState(false)
  return <form onSubmit={async e => {
    e.preventDefault()
    const form = e.currentTarget
    const { title, due, category } = Object.fromEntries(new FormData(form))
    if (Date.parse(due) <= Date.now()) return toast.error(l('भविष्य का समय चुनें','Choose a future time'))
    setBusy(true)
    try {
      await scheduleReminder({category,title,body:l('अपनी योजना देखें','Check your plan'),schedule_kind:'once',next_due_at:new Date(due).toISOString(),target_url:'/care/history'})
      form.reset()
      toast.success(l('रिमाइंडर सहेजा','Reminder saved'))
    } finally { setBusy(false) }
  }}>
    <label>{l('खाते का रिमाइंडर','Account reminder')}<select name="category"><option value="followup">{l('फ़ॉलोअप','Follow-up')}</option><option value="medicine">{l('दवा','Medicine')}</option></select></label>
    <label>{l('शीर्षक','Title')}<input name="title" required maxLength={90} defaultValue={initial}/></label>
    <label>{l('समय','When')}<input name="due" type="datetime-local" required/></label>
    <label className="jr-check"><input required type="checkbox"/>{l('समय और निर्देश जाँच लिए। खाते में सहेजें।','I checked the instructions and time. Save to account reminders.')}</label>
    <button disabled={busy}>{l('रिमाइंडर बनाएँ','Create reminder')}</button>
  </form>
}

export function Reports() {
  const { l } = useLanguage()
  const { add, data, carry } = useJournal()
  const navigate = useNavigate()
  const empty = () => ({date:'',label:'',unit:'',value:''})
  const [pair,setPair] = useState([empty(),empty()])
  const [checked,check] = useState(false)
  const change = (i,values) => {
    check(false)
    setPair(pair.map((v,j) => j === i ? {...v,...values} : v))
  }
  const diff = compareValues(...pair)
  const messages = {
    test:l('एक ही जाँच चुनें।','Use the same test name.'),
    date:l('पुरानी तारीख पहले रखें।','Enter two different dates, older first.'),
    unit:l('इकाइयाँ बिल्कुल समान होनी चाहिए।','Units must match exactly. No conversion is applied.'),
    value:l('दोनों संख्याएँ जाँचें।','Check both numeric readings.'),
  }
  const question = l('डॉक्टर से पूछें — क्या यह बदलाव महत्वपूर्ण है?', 'Ask your clinician whether this change matters and if the tests are comparable.')
  const reading = x => [x.label,x.value,x.unit].join(' ')
  return <>
    <details className="jr-card">
      <summary>{l('रिपोर्ट के शब्द समझें','How to read the report fields')}</summary>
      <p>{l('मान रिपोर्ट में लिखी संख्या है। इकाई बताती है कि वह कैसे मापी गई।','Value is the reported measurement. Unit is the scale used for that number.')}</p>
      <p>{l('संदर्भ सीमा उसी रिपोर्ट की तुलना के लिए है। मूल रिपोर्ट और इकाइयाँ जाँचें।','Reference range is the comparison interval printed by that lab. Check the units and source before comparing values.')}</p>
    </details>
    <div className="jr-pair">{pair.map((item,i) => <section key={i} className="jr-card">
      <h2>{i ? l('नई रिपोर्ट','Later report') : l('पुरानी रिपोर्ट','Earlier report')}</h2>
      <Extract kind="lab_result" onPick={f => change(i,{label:f.label || '', value:String(f.value ?? ''), unit:f.unit || ''})}/>
      {data.events.some(e => e.reading) && <select aria-label={l('सहेजे माप','Saved measurements')} value="" onChange={e => {
        const record = data.events.find(r => r.id === e.target.value)
        if (record) change(i,record.reading)
      }}><option value="">{l('सहेजे माप','Saved measurements')}</option>
        {data.events.filter(e => e.reading).map(e => <option key={e.id} value={e.id}>{e.reading.date} · {e.title}</option>)}</select>}
      {Object.entries({date:l('तारीख','Date'), label:l('जाँच','Test'), value:l('मान','Value'), unit:l('इकाई','Unit')}).map(([k,name]) =>
        <label key={k}>{name}<input type={k === 'date' ? 'date':'text'} max={k === 'date'?getLocalDateKey():undefined} value={item[k]} maxLength={90} onChange={e => change(i,{[k]:e.target.value})}/></label>)}
      <button disabled={!validReading(item) || item.date > getLocalDateKey()}
        onClick={async () => {
          if (confirm(l('मूल रिपोर्ट से जाँच लिया?','Checked against the original report?')) && await add({kind:'report',title:reading(item),reading:item,at:new Date(item.date+'T12:00').toISOString()})) toast.success(l('सहेजा','Saved'))
        }}>{l('पुष्टि करके सहेजें','Confirm & save reading')}</button>
    </section>)}</div>
    <section className="jr-card">
      <label className="jr-check"><input type="checkbox" checked={checked} onChange={e => check(e.target.checked)}/>{l('दोनों रिपोर्ट एक ही व्यक्ति की हैं और विवरण सही हैं।','I checked both originals for the same person, including dates and units.')}</label>
      {checked && (typeof diff !== 'number' || pair[1].date > getLocalDateKey() ? <p role="alert">{messages[diff] || messages.date}</p> : <>
        {pair.map(x => <div key={x.date}><b>{x.date} · {reading(x)}</b>
          <div className="jr-bar"><div style={{width:100*Math.abs(Number(x.value))/Math.max(...pair.map(r => Math.abs(Number(r.value))),0.0001)+'%'}}/></div></div>)}
        <h3>{l('अंतर','Change')} {diff>0?'+':''}{diff} {pair[1].unit}</h3>
        <p>{l('पुराने माप की तुलना में नया मान','Compared to the earlier result, the new measurement is')} {diff === 0 ? l('समान है','unchanged') :
          Math.abs(diff)+' '+pair[1].unit+' '+(diff > 0 ? l('अधिक है','higher') : l('कम है','lower'))}.</p>
        <p>{question}</p>
        <p>{l('केवल संख्यात्मक बदलाव। कारण या बीमारी का निष्कर्ष नहीं निकाला गया।','This compares measured values only. The cause and clinical significance are unknown.')}</p>
        <button onClick={() => navigate('/mitra/chat',carry('गढ़वाली मा इन मापों का अंतर सरल शब्दों में समझाएँ। रोग या दवा का अनुमान न लगाएँ। '+pair.map(x => x.date+' · '+reading(x)).join(' → ')))}>
          {l('गढ़वाली में समझने के लिए चैट में देखें','Review a Garhwali explanation request in chat')}</button>
        <button onClick={() => navigate('/care/visit',carry(pair.map(reading).join(' → ')+' · '+question))}>{l('डॉक्टर के लिए जोड़ें','Add to visit questions')} →</button>
      </>)}
    </section>
  </>
}

export function Visit({ question }) {
  const { data,add,carry } = useJournal()
  const navigate = useNavigate()
  const { l } = useLanguage()
  const [chosen, select] = useState([])
  const [questions, setQuestions] = useState(question || '')
  const [instruction, setInstruction] = useState('')
  const [confirmed, setConfirmed] = useState('')
  const records = [...data.facts,...(data.medicines || []).map(m => ({...m,title:m.name,detail:m.instructions})), ...data.events.filter(e => ['report','consult','screening','visit','followup'].includes(e.kind))]
  const labels = ['एलर्जी / Allergies','दवा / Medication','स्वास्थ्य / Condition','परिवार / Family history','पसंद / Preferences','अन्य / Notes']
  const lines = records.map(r => ({id:r.id,text:[new Date(r.at).toLocaleDateString(),r.title || labels[r.category],r.detail].filter(Boolean).join(' · ')}))
  const note = ['Sanjeevani · डॉक्टर के लिए / Visit notes', ...lines.filter(r => chosen.includes(r.id)).map(r => r.text),
    'प्रश्न / Questions',questions].join('\n\n')
  return <>
    <section className="jr-card">
      <h2>{l('मुलाक़ात से पहले','Before your visit')}</h2>
      <p>{l('केवल साझा करने योग्य जानकारी चुनें।','Select only the information you want to share.')}</p>
      {lines.map(r => <label key={r.id} className="jr-check"><input type="checkbox" checked={chosen.includes(r.id)} onChange={e => select(e.target.checked ? [...chosen,r.id]:chosen.filter(id => id !== r.id))}/>{r.text}</label>)}
      <div className="jr-row"><Link to="/care/memory">{l('जानकारी जोड़ें','Add health details')}</Link><Link to="/care/reports">{l('रिपोर्ट','Reports')}</Link></div>
      <label>{l('मेरे प्रश्न','My questions')}<textarea value={questions} onChange={e => setQuestions(e.target.value)}/></label>
      <button onClick={() => setQuestions([questions, ...lines.filter(r => chosen.includes(r.id)).map(r => l('क्या इस पर ध्यान देना है? ','What should we review about ') + r.text.slice(0,65)+'?'),l('दोबारा कब आना है?','When should I follow up?')].join('\n'))}>{l('प्रश्न सुझाएँ','Suggest questions')}</button>
      <div className="jr-note">{note}</div>
      <div className="jr-row">
        <button onClick={() => {
          const a = document.createElement('a')
          a.href = URL.createObjectURL(new Blob([note],{type:'text/plain;charset=utf-8'}))
          a.download = 'visit.txt'; a.click()
          setTimeout(() => URL.revokeObjectURL(a.href),1000)
        }}>{l('ऑफ़लाइन प्रति','Download offline copy')}</button>
        <button disabled={!chosen.length && !questions.trim()} onClick={() => navigate('/care/community?service=appointment',carry(note))}>{l('डॉक्टर को भेजने से पहले देखें','Review with appointment request')}</button>
        {navigator.share && <button onClick={() => navigator.share({text:note}).catch(() => {})}>{l('साझा करें','Share preview')}</button>}
      </div>
    </section>
    <section className="jr-card">
      <h2>{l('मुलाक़ात के बाद','After your visit')}</h2>
      <Extract onPick={f => setInstruction([f.label,f.value,f.unit,f.frequency,f.duration,f.instructions].filter(Boolean).join(' '))}/>
      <label>{l('पर्चे के निर्देश जाँचें','Review the written instructions')}<textarea value={instruction} onChange={e => setInstruction(e.target.value)} maxLength={800}/></label>
      <button disabled={!instruction.trim()} onClick={async () => {
        if (await add({kind:'visit', title:l('डॉक्टर के निर्देश','Visit instructions'),detail:instruction})) {
          setConfirmed(instruction.slice(0,90))
          toast.success(l('सहेजा','Saved'))
        }
      }}>{l('पुष्टि करके सहेजें','Confirm & save')}</button>
      <Reminder key={confirmed} initial={confirmed}/>
    </section>
  </>
}
