import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { get, set, del } from 'idb-keyval'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationContext'
import { api } from '../api/client'
import { synthesizeSpeech, stopAllVoiceAudio } from '../api/voiceClient'
import { getPendingSyncCounts, syncAllPendingData } from '../lib/offlineSyncManager'
import NearbyFacilityFinder from '../components/NearbyFacilityFinder'
import { speak } from './journal'

function useClock() {
  const [now,tick] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()),30000)
    return () => clearInterval(timer)
  },[])
  return now
}

function useDirectory() {
  const now = useClock()
  const [rows,setRows] = useState([])
  const [source,setSource] = useState('loading')
  useEffect(() => {
    let live = true
    async function load() {
      try {
        const res = await api.get('/community/directory',{timeout:6000})
        if (!Array.isArray(res.data)) throw new Error()
        if (live) { setRows(res.data); setSource('online') }
      } catch {
        const pack = await get('sj-public-pack').catch(() => null)
        if (live) {setRows(pack?.rows || []); setSource('cached')}
      }
    }
    load()
    const timer = setInterval(load,60000)
    return () => { live = false; clearInterval(timer) }
  },[])
  return [rows.filter(r => Date.parse(r.expires) > now),source]
}

export function Nearby() {
  const { l } = useLanguage()
  const [items,source] = useDirectory()
  const { isAuthenticated } = useAuth()
  const { scheduleReminder } = useNotifications()
  const [kind,choose] = useState('facility')
  const [query,search] = useState('')
  const [position,locate] = useState(null)
  const now = useClock()
  const labels = {facility:l('स्वास्थ्य केंद्र','Facilities'),event:l('शिविर','Calendar'),road:l('सड़कें','Roads')}
  const distance = item => {
    if (!position || item.lat == null || item.lng == null) return Infinity
    const radians = Math.PI / 180
    const a = Math.sin((position.latitude-item.lat)*radians/2)**2 +
      Math.cos(position.latitude*radians)*Math.cos(item.lat*radians)*Math.sin((position.longitude-item.lng)*radians/2)**2
    return 12742*Math.asin(Math.sqrt(a))
  }
  const show = items.filter(r => r.kind === kind && [r.title,r.place,r.detail,r.access].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => kind === 'event' ? Date.parse(a.when)-Date.parse(b.when) : distance(a)-distance(b))
  return <>
    <div className="jr-row">{Object.keys(labels).map(key => <button key={key} onClick={() => choose(key)} aria-pressed={kind === key}>{labels[key]}</button>)}</div>
    <label>{l('गाँव या सेवा','Village or service')}<input type="search" value={query} onChange={e => search(e.target.value)}/></label>
    {kind === 'facility' && navigator.geolocation && <button onClick={() => navigator.geolocation.getCurrentPosition(p => locate(p.coords),() => toast.error(l('स्थान उपलब्ध नहीं','Location unavailable')),{timeout:8000})}>{l('दूरी के अनुसार','Sort by straight-line distance')}</button>}
    <p>{source === 'cached' ? l('ऑफलाइन प्रति • जाने से पहले पुष्टि करें','Saved copy · confirm before travelling') : l('लाइव जानकारी नहीं। पहले केंद्र से पुष्टि करें।','Updates are periodic. Confirm with the facility before travelling.')}</p>
    {!show.length && <div className="jr-note" role="status">{source === 'loading' ? l('खोज जारी…','Searching…') : l('कोई सत्यापित जानकारी नहीं मिली।','No verified matches available.')}</div>}
    {show.map(r => <section className="jr-card" key={r.id}>
      <h2>{r.title}</h2>
      <strong>{r.place}{Number.isFinite(distance(r)) && ' · '+distance(r).toFixed(1)+' km'}</strong>
      <p>{r.detail}</p>
      <p>{[r.hours,r.access].filter(Boolean).join(' · ')}</p>
      {r.when && <b>{new Date(r.when).toLocaleString()}</b>}
      <small>{l('स्रोत','Source')} · {r.source} · {new Date(r.reviewed).toLocaleString()}</small>
      <div className="jr-row">{r.phone && <a className="jr-btn" href={'tel:'+r.phone}>{r.phone}</a>}
        {kind !== 'road' && ['driving','walking'].map(mode => <a className="jr-btn" target="_blank" rel="noreferrer" key={mode}
          href={'https://www.google.com/maps/dir/?api=1&travelmode='+mode+'&destination='+encodeURIComponent(r.lat != null && r.lng != null ? r.lat+','+r.lng : r.title+', '+r.place)}>
          {mode === 'walking' ? l('पैदल समय ↗','Walk time ↗') : l('सड़क समय ↗','Drive time ↗')}</a>)}</div>
      {r.when && <p>{Math.ceil((Date.parse(r.when)-now)/86400000)} {l('दिन शेष','days left')}</p>}
      {isAuthenticated && r.kind === 'event' && Date.parse(r.when)-now > 3600000 && <button onClick={async () => {
        await scheduleReminder({client_uid:'camp-'+r.id,category:'followup',title:r.title,body:r.place,schedule_kind:'once',
          next_due_at:new Date(Date.parse(r.when)-3600000).toISOString(),target_url:'/care/nearby'})
        toast.success(l('रिमाइंडर सहेजा','Reminder saved'))
      }}>{l('एक घंटा पहले याद दिलाएँ','Remind me one hour before')}</button>}
    </section>)}
    {kind === 'facility' && <NearbyFacilityFinder/>}
    <Link to="/care/community">{l('आशा से अनुरोध','Request ASHA support')} →</Link>
  </>
}

function CallbackLine() {
  const { l } = useLanguage()
  const number = import.meta.env.VITE_CALLBACK_NUMBER?.trim()
  if (!/^\+?[0-9]{6,15}$/.test(number || '')) return null
  return <a className="jr-btn" href={'tel:'+number}>{l('मिस्ड कॉल सहायता','Missed-call support')} · {number}</a>
}

export function Community() {
  const now = useClock()
  const { user } = useAuth()
  const { l } = useLanguage()
  const { scheduleReminder } = useNotifications()
  const [kind,choose] = useState('visit')
  const [info,load] = useState(null)
  const [busy,setBusy] = useState(false)
  const refresh = async () => {
    try {
      const {data} = await api.get('/community/inbox',{timeout:8000})
      if (!Array.isArray(data.items)) throw new Error()
      load(data)
    } catch { load(false) }
  }
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh,60000)
    window.addEventListener('focus',refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus',refresh) }
  },[])
  const names = { visit:l('आशा भेंट','ASHA visit'),callback:l('वापस कॉल','Callback'),dialect:l('बोली सुधार','Dialect correction'),
    share:l('देखभाल साझा करें','Caregiver access'),proposal:l('सुझाव','Propose reminder'),facility:l('केंद्र','Facility'),event:l('शिविर','Event'),road:l('सड़क','Road alert') }
  const directory = ['facility','event','road'].includes(kind)
  const request = ['visit','callback'].includes(kind)
  const send = async (path,body,form) => {
    setBusy(true)
    try {
      const result = await api.post('/community/items'+path,body)
      if (!result.data.status) throw new Error()
      form?.reset()
      toast.success(l('सहेजा','Saved'))
      await refresh()
    } catch {toast.error(l('नहीं भेजा गया। जानकारी और कनेक्शन जाँचें।','Not sent. Check the details and connection.'))}
    finally {setBusy(false)}
  }
  const submit = e => {
    e.preventDefault()
    const form = e.currentTarget
    const fields = Object.fromEntries([...new FormData(form)].filter(([,value]) => value !== ''))
    if (fields.when) fields.when = new Date(fields.when).toISOString()
    send('',{ ...fields, kind:fields.parent ? 'proposal':kind, consent:true, allow_proposals:!!fields.allow_proposals },form)
  }
  const input = (name,label,type='text',required=true,props={}) => <label>{label}<input name={name} type={type} required={required} maxLength={120} {...props}/></label>
  const consent = <label className="jr-check"><input type="checkbox" required/>{l('ऊपर दी गई जानकारी साझा करने की अनुमति है।','I have permission to share these details with the indicated recipient.')}</label>
  return <>
    <CallbackLine/>
    <div className="jr-row jr-between"><b>{l('मेरी खाता आईडी','My account ID')} · {user.id}</b><button onClick={refresh}>{l('ताज़ा करें','Refresh')}</button></div>
    {!info ? <p role="status">{info === false ? l('सेवा उपलब्ध नहीं है। बाद में कोशिश करें।','Service unavailable. Try again later.') : l('खुल रहा है…','Loading…')}</p> : <>
      <label>{l('सेवा','Service')}<select value={kind} onChange={e => choose(e.target.value)}>
        {['visit','callback','share','dialect',...(info.staff ? ['facility','event','road'] : [])].map(k => <option value={k} key={k}>{names[k]}</option>)}
      </select></label>
      {request && <p className="jr-note">{l('आपात सेवा नहीं। चुने हुए कर्मचारी को अनुरोध जाता है। समय की पुष्टि नहीं है।','For non-urgent requests. Goes to the selected worker’s inbox. A visit or call is not guaranteed.')}</p>}
      {request && !info.workers.length ? <p>{l('अभी कोई सत्यापित कर्मचारी उपलब्ध नहीं है।','No verified worker available yet.')}</p> :
      <form className="jr-card" key={kind} onSubmit={submit}>
        {request && <label>{l('कार्यकर्ता','Worker')}<select name="recipient" required defaultValue=""><option value="">—</option>
          {info.workers.map(w => <option value={w.id} key={w.id}>{w.name} · {w.assigned_phc}</option>)}</select></label>}
        {kind === 'share' && <>
          <p>{l('सिर्फ यह नोट सात दिन के लिए साझा होगा। आईडी जाँचें।','Only this note is shared for seven days. Confirm the recipient’s ID with them first. They can copy it.')}</p>
          {input('recipient',l('देखभालकर्ता खाता आईडी','Caregiver account ID'),'number')}
          <label className="jr-check"><input name="allow_proposals" type="checkbox"/>{l('रिमाइंडर सुझाव की अनुमति दें','Allow reminder proposals')}</label>
        </>}
        {kind === 'dialect' && <p>{l('मानव समीक्षा के लिए वाक्य भेजें। पहचान की जानकारी न लिखें।','Send phrases for human review. Leave out identifying information.')}</p>}
        {input('title',kind === 'dialect' ? l('स्थानीय वाक्य','Local phrase') : l('शीर्षक','Title'))}
        <label>{kind === 'dialect' ? l('सही अर्थ','Correct meaning') : l('विवरण','Details')}<textarea name="detail" maxLength={1200} required/></label>
        {(directory || request) && <>
          {input('place',l('गाँव, जिला','Village, district'))}
          {input('phone',l('फ़ोन','Phone'),'tel',request,{pattern:'[+]?[0-9]{6,15}'})}
        </>}
        {directory && <>
          <p>{l('समीक्षा के बाद सार्वजनिक।','Public once reviewed. Admin submissions publish immediately.')}</p>
          {input('source',l('सत्यापन स्रोत','Verification source'))}
          {kind === 'event' && input('when',l('कार्यक्रम','Starts'),'datetime-local')}
          {kind === 'facility' && <>
            {input('hours',l('समय','Hours'))}{input('access',l('सेवाएँ और एम्बुलेंस पहुँच','Services & ambulance access'))}
            {input('lat',l('अक्षांश','Latitude'),'number',false,{step:'any'})}{input('lng',l('देशांतर','Longitude'),'number',false,{step:'any'})}
          </>}
        </>}
        {consent}<button className="jr-primary" disabled={busy}>{l('भेजें','Submit')}</button>
      </form>}
      <h2>{l('अनुरोध और संदेश','Requests & messages')}</h2>
      {!info.items.length && <p>{l('अभी कोई संदेश नहीं।','No requests yet.')}</p>}
      {info.items.filter(r => Date.parse(r.expires) > now).map(r => {
        const action = (key,label) => <button disabled={busy} onClick={() => send('/'+r.id+'/'+key)}>{label}</button>
        return <section key={r.id} className="jr-card">
          <small>{names[r.kind]} · {r.status} · {new Date(r.created).toLocaleDateString()}</small>
          <h3>{r.title}</h3><p>{r.detail}</p>
          <p>{[r.place,r.source,r.hours,r.access].filter(Boolean).join(' · ')}</p>
          {r.phone && <a href={'tel:'+r.phone}>{r.phone}</a>}
          {r.when && <b>{new Date(r.when).toLocaleString()}</b>}
          {r.kind === 'proposal' && !r.mine && Date.parse(r.when)>now && <button disabled={busy} onClick={async () => {
            await scheduleReminder({client_uid:'care-'+r.id,category:'followup',title:r.title,body:r.detail,next_due_at:r.when,schedule_kind:'once'})
            send('/'+r.id+'/remove')
          }}>{l('रिमाइंडर स्वीकारें','Accept reminder')}</button>}
          {r.kind === 'share' && !r.mine && r.allow_proposals && <form onSubmit={submit}>
            <input type="hidden" name="parent" value={r.id}/>
            {input('title',l('सुझाव','Suggested reminder'))}{input('when',l('समय','When'),'datetime-local')}
            {consent}<button disabled={busy}>{names.proposal}</button></form>}
          <div className="jr-row">
            {info.reviewer && r.status === 'pending' && ['event','road','facility'].includes(r.kind) && action('publish',l('सत्यापित करें और प्रकाशित करें','Verify & publish'))}
            {info.reviewer && r.kind === 'dialect' && r.status === 'pending' && action('complete',l('समीक्षा पूरी','Mark reviewed'))}
            {!r.mine && info.staff && ['visit','callback'].includes(r.kind) && r.status !== 'done' &&
              (r.status === 'pending' ? action('accept',l('स्वीकारें','Accept')) : action('complete',l('पूर्ण','Complete')))}
            {(r.mine || r.kind === 'share' || r.kind === 'proposal' || (info.reviewer && !['visit','callback'].includes(r.kind))) &&
              action('remove',l('हटाएँ','Remove / revoke'))}
          </div>
        </section>
      })}
    </>}
  </>
}

export function Offline() {
  const now = useClock()
  const { l,lang } = useLanguage()
  const [rows,source] = useDirectory()
  const [pack,setPack] = useState(null)
  const [counts,update] = useState(getPendingSyncCounts)
  const [busy,working] = useState(false)
  const [language,choose] = useState(lang === 'en'?'en':'hi')
  const [online,connect] = useState(navigator.onLine)
  const {isAuthenticated} = useAuth()
  useEffect(() => {
    get('sj-public-pack').then(setPack).catch(() => {})
    const refresh = () => {update(getPendingSyncCounts()); connect(navigator.onLine)}
    const names = ['online','offline','sanjeevani-queue-changed']
    names.forEach(n => window.addEventListener(n,refresh))
    return () => names.forEach(n => window.removeEventListener(n,refresh))
  },[])
  const download = async () => {
    working(true)
    const text = language === 'en' ? 'For a visit, list your questions and bring your reports. Use the body map to point to discomfort. Check the date on saved facility details before travelling. Emergency contact 108. Health helpline 104.' :
      'डॉक्टर से मिलने से पहले सवाल लिखें और रिपोर्ट साथ लें। शरीर के नक्शे में परेशानी वाली जगह छुएँ। यात्रा से पहले केंद्र की जानकारी की तारीख जाँचें। आपात संपर्क 108। स्वास्थ्य हेल्पलाइन 104।'
    try {
      let audio = null
      try {
        // Uses user's selected Sarvam / Bhashini voice provider via /voice/tts.
        // Do not revoke the returned URL because voiceClient caches it in memory.
        const url = await synthesizeSpeech(text,language)
        if (url) {
          const blob = await fetch(url).then(res => res.blob())
          if (blob?.type.startsWith('audio/')) audio = blob
        }
      } catch {
        audio = null
      }
      const copy = {text,language,rows,at:Date.now(),audio}
      await set('sj-public-pack',copy)
      setPack(copy)
    } catch {toast.error(l('सहेज नहीं पाए','Save failed'))} finally {working(false)}
  }
  return <>
    <div className="jr-card">
      <b>{online ? l('नेटवर्क उपलब्ध','Network detected') : l('ऑफ़लाइन','Offline')}</b>
      <p>{navigator.serviceWorker?.controller ? l('ऐप कैश सक्रिय','App cache active') : l('ऑफ़लाइन ऐप की पुष्टि नहीं हुई।','Offline app shell not confirmed.')}</p>
      <p>{l('सिंक बाकी','Pending sync')} · {counts.chat} {l('चैट','chats')} · {counts.screening} {l('जाँच','scans')} · {counts.asha} ASHA</p>
      {counts.screening > 0 && <p>{l('जाँच इस फ़ोन पर ही रहेगी।','Screening records stay on this phone.')}</p>}
      {isAuthenticated && <button disabled={busy || !online || !(counts.chat + counts.asha)} onClick={async () => {
        working(true)
        try {
          const result = await syncAllPendingData()
          update(getPendingSyncCounts())
          if (!result.syncedCount) toast(l('कोई नया रिकॉर्ड सिंक नहीं हुआ','No new records synced'))
        } finally {working(false)}
      }}>{l('सिंक करें','Sync now')}</button>}
      <CallbackLine/>
      <Link to="/care/guest">{l('स्थानीय मार्गदर्शन','Local guidance')}</Link>
    </div>
    <div className="jr-card">
      <h2>{l('ऑफ़लाइन पैक','Offline pack')}</h2>
      <select value={language} aria-label={l('भाषा','Language')} onChange={e => choose(e.target.value)}><option value="hi">हिन्दी</option><option value="en">English</option></select>
      <button disabled={busy || !online || source === 'loading'} onClick={download}>{busy ? '…' : l('इस फ़ोन पर सहेजें','Save guide & directory on this phone')}</button>
      {pack && <>
        <p>{new Date(pack.at).toLocaleString()} · {pack.rows.filter(r => Date.parse(r.expires)>now).length} {l('स्थान और सूचनाएँ','directory entries')}</p>
        <p>{pack.text}</p>
        <p>{pack.audio ? l('ऑडियो सहेजा','Audio saved') : l('ऑडियो सहेजा नहीं गया','No audio downloaded')}</p>
        <button onClick={() => {
          stopAllVoiceAudio()
          if (!pack.audio) return speak(pack.text,pack.language)
          const url = URL.createObjectURL(pack.audio)
          const audio = new Audio(url)
          audio.onended = () => URL.revokeObjectURL(url)
          audio.play().catch(() => {URL.revokeObjectURL(url); speak(pack.text,pack.language)})
        }}>{l('सुनें','Listen')}</button>
        <Link to="/care/nearby">{l('सूची खोलें','Open directory')}</Link>
        <button onClick={async () => {await del('sj-public-pack'); setPack(null)}}>{l('पैक हटाएँ','Remove pack')}</button>
      </>}
    </div>
  </>
}