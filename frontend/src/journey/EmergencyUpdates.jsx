import { useState } from 'react'
import { useEmergencyFeed } from '../lib/useEmergencyFeed'
import { useLanguage } from '../context/LanguageContext'
import { fetchEmergencyUpdates } from '../api/authClient'
import { alertLabels } from '../lib/alertLabels'

export default function EmergencyUpdates({member}) {
  const {l,lang} = useLanguage()
  const [open,show] = useState(false)
  const feed = useEmergencyFeed(open,member.id,fetchEmergencyUpdates)
  const rows = Array.isArray(feed.data) ? feed.data : []
  const labels = alertLabels(l)
  const sources = {
    demo:l('डेमो अलर्ट','Demo alert'), sos:l('आपात अलर्ट','SOS alert'),
    offline:l('ऑफ़लाइन रिपोर्ट','Offline report'), chat:l('चैट रिपोर्ट','Chat report'),
  }
  const time = at => new Date(at).toLocaleString(lang === 'en' ? 'en-IN' : 'hi-IN',{dateStyle:'medium',timeStyle:'short'})
  return <details className="jr-card" onToggle={event => show(event.currentTarget.open)}>
    <summary>{l('आपात रिपोर्ट और स्टाफ अपडेट','Emergency reports and staff updates')}</summary>
    <p>{member.name} · {l('पिछली 20 रिपोर्ट। सहायता पहुँचने की पुष्टि नहीं है।','Latest 20 reports. These updates do not confirm help has arrived.')}</p>
    <button disabled={!!feed.loading} onClick={feed.reload}>{l('ताज़ा करें','Refresh updates')}</button>
    <small>{l('खुले होने पर हर 30 सेकंड में जाँच','Checks every 30 seconds while open')}
      {feed.at && ' · '+l('अंतिम जाँच','Last checked')+' '+time(feed.at)}</small>
    <p role="status">{feed.error ? l('नया अपडेट नहीं मिला। पिछली जानकारी पुरानी हो सकती है।','Latest update unavailable. Previous information may be out of date.')
      : feed.loading && !feed.at ? labels.loading : !rows.length ? l('इस प्रोफ़ाइल से जुड़ी रिपोर्ट नहीं है।','No reports linked to this profile.') : ''}</p>
    {rows.map(row => <article key={row.id} className="jr-card">
      <h3>{sources[row.source]} · #{row.id}</h3>
      <strong aria-live="polite">{labels[row.events.at(-1)?.status || 'pending']}</strong>
      <ol className="jr-timeline">
        {row.reported_at && <li>{l('डिवाइस पर दर्ज','Saved on device')} · {time(row.reported_at)}</li>}
        <li>{l('सर्वर पर दर्ज','Received by server')} · {time(row.received_at)}</li>
        {row.events.map((event,i)=><li key={i}>{labels[event.status]} · {time(event.at)}</li>)}
      </ol>
    </article>)}
  </details>
}
