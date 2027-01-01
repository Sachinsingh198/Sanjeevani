import { useEffect, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { fetchEmergencyUpdates } from '../api/authClient'
import { alertLabels } from '../lib/alertLabels'

export default function EmergencyUpdates({member}) {
  const {l,lang} = useLanguage()
  const [open,show] = useState(false)
  const [revision,reload] = useState(0)
  const [rows,setRows] = useState([])
  const [state,setState] = useState('loading')
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const refresh = () => reload(n => n+1)
    setState('loading')
    fetchEmergencyUpdates(member.id,controller.signal).then(data => {
      if (controller.signal.aborted) return
      if (!Array.isArray(data)) throw Error()
      setRows(data)
      setState('ready')
    }).catch(() => { if (!controller.signal.aborted) setState('error') })
    window.addEventListener('sanjeevani-sync-completed',refresh)
    window.addEventListener('online',refresh)
    return () => {
      controller.abort()
      window.removeEventListener('sanjeevani-sync-completed',refresh)
      window.removeEventListener('online',refresh)
    }
  },[open,revision,member.id])

  const labels = alertLabels(l)
  const sources = {
    demo:l('डेमो अलर्ट','Demo alert'), sos:l('आपात अलर्ट','SOS alert'),
    offline:l('ऑफ़लाइन रिपोर्ट','Offline report'), chat:l('चैट रिपोर्ट','Chat report'),
  }
  const time = at => new Date(at).toLocaleString(lang === 'en' ? 'en-IN' : 'hi-IN',{dateStyle:'medium',timeStyle:'short'})
  return <details className="jr-card" onToggle={event => show(event.currentTarget.open)}>
    <summary>{l('आपात रिपोर्ट और स्टाफ अपडेट','Emergency reports and staff updates')}</summary>
    <p>{member.name} · {l('पिछली 20 रिपोर्ट। सहायता पहुँचने की पुष्टि नहीं है।','Latest 20 reports. These updates do not confirm help has arrived.')}</p>
    <button disabled={state==='loading'} onClick={()=>reload(n=>n+1)}>{l('ताज़ा करें','Refresh updates')}</button>
    <p role="status">{state==='error' ? l('अपडेट नहीं मिले। दोबारा कोशिश करें।','Updates unavailable. Try again.')
      : state==='loading' ? labels.loading : !rows.length ? l('इस प्रोफ़ाइल से जुड़ी रिपोर्ट नहीं है।','No reports linked to this profile.') : ''}</p>
    {state==='ready' && rows.map(row => <article key={row.id} className="jr-card">
      <h3>{sources[row.source]} · #{row.id}</h3>
      <strong>{labels[row.events.at(-1)?.status || 'pending']}</strong>
      <ol className="jr-timeline">
        {row.reported_at && <li>{l('डिवाइस पर दर्ज','Saved on device')} · {time(row.reported_at)}</li>}
        <li>{l('सर्वर पर दर्ज','Received by server')} · {time(row.received_at)}</li>
        {row.events.map((event,i)=><li key={i}>{labels[event.status]} · {time(event.at)}</li>)}
      </ol>
    </article>)}
  </details>
}
