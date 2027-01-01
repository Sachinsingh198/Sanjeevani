import { csv } from '../staff/useStaff'
import { useTheme } from '../context/ThemeContext'
import { Terrain } from '../sanctuary/Explore'
import { useJournal } from './JournalProvider'
import { useSearchParams } from 'react-router-dom'
import { VillageMap, FieldReadiness } from './FieldTools'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { get, set, del } from 'idb-keyval'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationContext'
import { api } from '../api/client'
import { synthesizeSpeech, stopAllVoiceAudio } from '../api/voiceClient'
import { discardPending, getPendingSyncCounts, syncAllPendingData } from '../lib/offlineSyncManager'
import NearbyFacilityFinder from '../components/NearbyFacilityFinder'
import { speak } from './journal'

import { useClock, useDirectory, directoryURL } from './useDirectory'

export function Nearby() {
  const { l } = useLanguage()
  const [items,source] = useDirectory()
  const { saveData } = useTheme()
  const { isAuthenticated } = useAuth()
  const { scheduleReminder } = useNotifications()
  const [kind,choose] = useState('facility')
  const [category,pickType] = useState('')
  const types={chc:l('सामुदायिक स्वास्थ्य केंद्र','CHC'),hospital:l('अस्पताल','Hospital'),phc:l('प्राथमिक स्वास्थ्य केंद्र','PHC'),pharmacy:l('दवा की दुकान','Pharmacy'),clinic:l('क्लिनिक','Clinic'),other:l('अन्य','Other')}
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
  const show = items.filter(r => r.kind === kind && (kind!=='facility'||!category||(r.facility_type||'other')===category) && [r.title,r.place,r.detail,r.access,r.supplies,types[r.facility_type]].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => kind === 'event' ? Date.parse(a.when)-Date.parse(b.when) : distance(a)-distance(b))
  return <>
    <div className="jr-row">{Object.keys(labels).map(key => <button key={key} onClick={() => choose(key)} aria-pressed={kind === key}>{labels[key]}</button>)}</div>
    <label>{l('गाँव या सेवा','Village or service')}<input type="search" value={query} onChange={e => search(e.target.value)}/></label>
    {kind==='facility'&&<label>{l('केंद्र का प्रकार','Facility type')}<select value={category} onChange={e=>pickType(e.target.value)}>
      <option value="">{l('सभी','All facilities')}</option>
      {Object.entries(types).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select></label>}
    {kind === 'facility' && navigator.geolocation && <button onClick={() => navigator.geolocation.getCurrentPosition(p => locate(p.coords),() => toast.error(l('स्थान उपलब्ध नहीं','Location unavailable')),{timeout:8000})}>{l('दूरी के अनुसार','Sort by straight-line distance')}</button>}
    <p>{source === 'cached' ? l('ऑफलाइन प्रति • जाने से पहले पुष्टि करें','Saved copy · confirm before travelling') : l('लाइव जानकारी नहीं। पहले केंद्र से पुष्टि करें।','Updates are periodic. Confirm with the facility before travelling.')}</p>
    {!show.length && <div className="jr-note" role="status">{source === 'loading' ? l('खोज जारी…','Searching…') : l('कोई सत्यापित जानकारी नहीं मिली।','No verified matches available.')}</div>}
    {!!show.length && <button onClick={()=>csv('sanjeevani-'+kind,[
      ['Name','Place','Details','Phone','Hours','Event time','Source','Reviewed','Expires'],
      ...show.map(r=>[r.title,r.place,r.detail,r.phone,r.hours,r.when,r.districtListing?directoryURL:r.source,r.reviewed,r.expires])
    ])}>{l('सूची डाउनलोड करें','Download filtered list')} · CSV</button>}
    {!saveData && <Terrain items={items}/>}
    <VillageMap layers rows={items} position={position}/>
    <Link to="/care/offline">{l('ऑफ़लाइन नक्शा और सेवाएँ सहेजें','Save map and directory for offline use')}</Link>
    {show.map(r => <section className="jr-card" key={r.id}>
      <h2>{r.title}</h2>
      <strong>{r.place}{Number.isFinite(distance(r)) && ' · '+distance(r).toFixed(1)+' km'}</strong>
      <p>{r.detail}</p>
      {kind === 'facility' && items.filter(a => a.kind === 'road' && a.place.trim().toLowerCase() === r.place.trim().toLowerCase()).map(a =>
        <p className="jr-note" key={a.id}>{l('स्थानीय सड़क सूचना','Local road report')} · {a.title} · {a.detail} · {new Date(a.reviewed).toLocaleString()}</p>)}
      {r.supplies && <p>{l('सामग्री की सूचना','Reported supplies')} · {r.supplies}</p>}
      <p>{[r.hours,r.access,r.transport].filter(Boolean).join(' · ')}</p>
      {r.when && <b>{new Date(r.when).toLocaleString()}</b>}
      {r.districtListing ? <small><a href={directoryURL} target="_blank" rel="noreferrer">{r.source} ↗</a> · {l('जाने से पहले पुष्टि करें','Confirm before travelling')}</small> :
        <small>{l('स्रोत','Source')} · {r.source} · {new Date(r.reviewed).toLocaleString()}</small>}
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

export function Community({ question }) {
  const now = useClock()
  const { user } = useAuth()
  const { l } = useLanguage()
  const { scheduleReminder, reconcileVisit } = useNotifications()
  const {member} = useJournal()
  const [params] = useSearchParams()
  const service = params.get('service')
  const [kind,choose] = useState(['appointment','review','share','callback','event'].includes(service) ? service : 'visit')
  const clinical = ['appointment','review'].includes(kind)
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
    appointment:l('डॉक्टर का समय','Doctor appointment'),review:l('डॉक्टर से समीक्षा','Clinician review'),
    share:l('देखभाल साझा करें','Caregiver access'),proposal:l('सुझाव','Propose reminder'),facility:l('केंद्र','Facility'),event:l('शिविर','Event'),road:l('सड़क','Road alert') }
  const directory = ['facility','event','road'].includes(kind)
  const request = ['visit','callback'].includes(kind)
  const send = async (path,body,form) => {
    setBusy(true)
    try {
      const result = await api.post('/community/items'+path,body)
      if (!result.data.status) throw new Error()
      if (result.data.status === 'removed') {
        const removed = info.items?.find(r => path === '/'+r.id+'/remove' && r.mine && r.kind === 'appointment')
        if (removed?.status === 'accepted') reconcileVisit(removed)
      }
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
    send('',{ ...fields, ...((clinical||kind==='visit'||kind==='callback'||kind==='share') && !fields.parent ? {member:member.id}:{}), kind:fields.parent ? 'proposal':kind, consent:true, allow_proposals:!!fields.allow_proposals },form)
  }
  const input = (name,label,type='text',required=true,props={}) => <label>{label}<input name={name} type={type} required={required} maxLength={120} {...props}/></label>
  const consent = <label className="jr-check"><input type="checkbox" required/>{l('ऊपर दी गई जानकारी साझा करने की अनुमति है।','I have permission to share these details with the indicated recipient.')}</label>
  return <>
    <CallbackLine/>
    <div className="jr-row jr-between"><b>{l('मेरी खाता आईडी','My account ID')} · {user.id}</b><button onClick={refresh}>{l('ताज़ा करें','Refresh')}</button></div>
    {!info ? <p role="status">{info === false ? l('सेवा उपलब्ध नहीं है। बाद में कोशिश करें।','Service unavailable. Try again later.') : l('खुल रहा है…','Loading…')}</p> : <>
      <label>{l('सेवा','Service')}<select value={kind} onChange={e => choose(e.target.value)}>
        {['visit','appointment','review','callback','share','dialect',...(info.staff ? ['facility','event','road'] : [])].map(k => <option value={k} key={k}>{names[k]}</option>)}
      </select></label>
      {request && <p className="jr-note">{l('आपात सेवा नहीं। चुने हुए कर्मचारी को अनुरोध जाता है। समय की पुष्टि नहीं है।','For non-urgent requests. Goes to the selected worker’s inbox. A visit or call is not guaranteed.')}</p>}
      {info.clinician && <p className="jr-note">{l('डॉक्टर इनबॉक्स नीचे देखें।','Clinician inbox · review incoming requests below.')}</p>}
      {clinical && <p className="jr-note">{l('केवल सामान्य अनुरोध। डॉक्टर के स्वीकार करने तक समय तय नहीं है। विवरण चुने गए डॉक्टर को भेजे जाएँगे।','For routine requests. The selected clinician sees the submitted details. Wait for acceptance before treating a time as booked.')}</p>}
      {clinical && !(info.doctors || []).some(d => d.id !== user.id) ? <p>{l('अभी कोई सत्यापित डॉक्टर उपलब्ध नहीं है।','No verified clinician available yet.')}</p> :
      request && !info.workers.length ? <p>{l('अभी कोई सत्यापित कर्मचारी उपलब्ध नहीं है।','No verified worker available yet.')}</p> :
      <form className="jr-card" key={kind} onSubmit={submit}>
        {clinical && question?.length > 1200 && <p role="alert">{l('सारांश छोटा करें।','Shorten the summary to 1200 characters before sending.')}</p>}
        {clinical && <label>{l('डॉक्टर','Clinician')}<select name="recipient" required defaultValue=""><option value="">—</option>
          {info.doctors.filter(d => d.id !== user.id).map(d => <option key={d.id} value={d.id}>{d.name} · {d.assigned_phc}</option>)}</select></label>}
        {kind === 'appointment' && input('when',l('प्रस्तावित समय','Requested time'),'datetime-local')}
        {request && <label>{l('कार्यकर्ता','Worker')}<select name="recipient" required defaultValue=""><option value="">—</option>
          {info.workers.map(w => <option value={w.id} key={w.id}>{w.name} · {w.assigned_phc}</option>)}</select></label>}
        {kind === 'share' && <>
          <p>{l('सिर्फ यह नोट सात दिन के लिए साझा होगा। आईडी जाँचें।','Only this note is shared for seven days. Confirm the recipient’s ID with them first. They can copy it.')}</p>
          {input('recipient',l('देखभालकर्ता खाता आईडी','Caregiver account ID'),'number')}
          <label className="jr-check"><input name="allow_proposals" type="checkbox"/>{l('रिमाइंडर सुझाव की अनुमति दें','Allow reminder proposals')}</label>
        </>}
        {kind === 'dialect' && <p>{l('मानव समीक्षा के लिए वाक्य भेजें। पहचान की जानकारी न लिखें।','Send phrases for human review. Leave out identifying information.')}</p>}
        {input('title',kind === 'dialect' ? l('स्थानीय वाक्य','Local phrase') : l('शीर्षक','Title'))}
        <label>{kind === 'dialect' ? l('सही अर्थ','Correct meaning') : l('विवरण','Details')}<textarea name="detail" defaultValue={clinical || kind === 'share' ? question || '' : ''} maxLength={1200} required/></label>
        {(directory || request) && <>
          {input('place',l('गाँव, जिला','Village, district'))}
          {input('phone',l('फ़ोन','Phone'),'tel',request,{pattern:'[+]?[0-9]{6,15}'})}
        </>}
        {directory && <>
          <p>{l('समीक्षा के बाद सार्वजनिक।','Public once reviewed. Admin submissions publish immediately.')}</p>
          {input('source',l('सत्यापन स्रोत','Verification source'))}
          {kind === 'event' && input('when',l('कार्यक्रम','Starts'),'datetime-local')}
          {kind==='road' && <label>{l('पहुँच','Road access')}<select name="access">
            <option value="Advisory">{l('सूचना','Advisory')}</option>
            <option value="Closed">{l('बंद','Closed')}</option>
          </select></label>}
          {input('lat',l('अक्षांश','Latitude'),'number',false,{step:'any'})}{input('lng',l('देशांतर','Longitude'),'number',false,{step:'any'})}
          {kind === 'facility' && <>
            <label>{l('केंद्र का प्रकार','Facility type')}<select name="facility_type">
              <option value="other">Other</option><option value="hospital">Hospital</option><option value="chc">CHC</option><option value="phc">PHC</option>
              <option value="pharmacy">Pharmacy</option><option value="clinic">Clinic</option>
            </select></label>
            {input('supplies',l('दवा और उपकरण उपलब्धता','Medicine and equipment availability'),'text',false)}
            {input('transport',l('स्थानीय परिवहन','Public transport details'),'text',false)}
            {input('hours',l('समय','Hours'))}{input('access',l('सेवाएँ और एम्बुलेंस पहुँच','Services & ambulance access'))}
          </>}
        </>}
        {clinical && <small>{l('जानकारी अनुरोध के सात दिन या मुलाक़ात के सात दिन बाद तक रहेगी।','Details remain available for seven days after submission or seven days after the appointment.')}</small>}
        {consent}<button className="jr-primary" disabled={busy}>{l('भेजें','Submit')}</button>
      </form>}
      <h2>{l('अनुरोध और संदेश','Requests & messages')}</h2>
      {!info.items.length && <p>{l('अभी कोई संदेश नहीं।','No requests yet.')}</p>}
      {info.items.filter(r => Date.parse(r.expires) > now && (!r.member || r.member === member.id)).map(r => {
        const action = (key,label) => <button disabled={busy} onClick={() => send('/'+r.id+'/'+key)}>{label}</button>
        return <section key={r.id} className="jr-card">
          <small>{names[r.kind]} · {r.status} · {new Date(r.created).toLocaleDateString()}</small>
          <h3>{r.title}</h3><p>{r.detail}</p>
          {r.kind === 'appointment' && r.mine && <small>{l('संपर्क','Clinician')} · {r.clinician_name}</small>}
          {r.response && <p className="jr-note">{l('डॉक्टर का उत्तर','Clinician response')} · {r.response}</p>}
          {!r.mine && info.clinician && r.kind === 'review' && r.status === 'accepted' &&
            <form onSubmit={e => {
              e.preventDefault()
              send('/'+r.id+'/complete',{note:e.currentTarget.elements.note.value},e.currentTarget)
            }}>
              <label>{l('समीक्षा का उत्तर','Review note for patient')}<textarea required maxLength={1200} name="note"/></label>
              <button disabled={busy}>{l('उत्तर भेजें','Send response')}</button>
            </form>}
          <p>{[r.place,r.source,r.hours,r.access,r.supplies].filter(Boolean).join(' · ')}</p>
          {r.phone && <a href={'tel:'+r.phone}>{r.phone}</a>}
          {r.when && <b>{new Date(r.when).toLocaleString()}</b>}
          {r.mine && (r.member||'self')===member.id && r.kind === 'appointment' && r.status === 'accepted' && Date.parse(r.when) > now && <button onClick={async () => {
            await scheduleReminder({category:'followup',client_uid:'clinic-'+r.id,title:l('डॉक्टर का समय','Doctor visit'),body:l('अनुरोध देखें','Check your appointment'),schedule_kind:'once',next_due_at:r.when,target_url:'/care/community'})
            toast.success(l('सहेजा','Reminder saved'))
          }}>{l('समय याद दिलाएँ','Remind me at visit time')}</button>}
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
            {!r.mine && ((info.staff && ['visit','callback'].includes(r.kind)) || (info.clinician && ['appointment','review'].includes(r.kind))) && r.status !== 'done' && !(r.kind === 'review' && r.status === 'accepted') &&
              (r.status === 'pending' ? action('accept',l('स्वीकारें','Accept')) : action('complete',l('पूर्ण','Complete')))}
            {(r.mine || r.kind === 'share' || r.kind === 'proposal' || (info.reviewer && ['dialect','event','road','facility'].includes(r.kind))) &&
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
  const [syncResult,report] = useState('')
  const [busy,working] = useState(false)
  const [language,choose] = useState(lang === 'en'?'en':'hi')
  const [online,connect] = useState(navigator.onLine)
  const {isAuthenticated,user} = useAuth()
  const {data} = useJournal()
  useEffect(() => {
    get('sj-public-pack').then(p => {if (p) {setPack(p);choose(p.language)}}).catch(() => {})
    const refresh = () => {update(getPendingSyncCounts()); connect(navigator.onLine)}
    const names = ['online','offline','sanjeevani-queue-changed']
    names.forEach(n => window.addEventListener(n,refresh))
    return () => names.forEach(n => window.removeEventListener(n,refresh))
  },[])
  const [clips, setClips] = useState(false)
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
      const prompts = language==='en' ? [
        ['Voice menu','Say a tool name, then confirm your choice.','/care/voice'],
        ['Reminders','Choose a reminder to see its time. Check that you have the right family member.','/care/alerts'],
        ['Daily diary','Speak or type how you feel. Review the text and tap save.','/mitra/saathi']
      ] : [
        ['आवाज़ से चुनें','सेवा का नाम बोलें और फिर पुष्टि करें।','/care/voice'],
        ['रिमाइंडर','रिमाइंडर का समय देखें और परिवार के सदस्य की जाँच करें।','/care/alerts'],
        ['डायरी','आज का हाल बोलें या लिखें। जाँच के बाद सहेजें।','/mitra/saathi']
      ]
      const guides = []
      if (clips) for (const [label,prompt,path] of prompts) {
        try {
          const url = await synthesizeSpeech(prompt,language)
          const blob = url && await fetch(url).then(r=>r.blob())
          if (blob?.type.startsWith('audio/')) guides.push({label,path,blob})
        } catch { /* Report partial downloads below. */ }
      }
      const copy = {text,language,rows,at:Date.now(),audio,guides,clips}
      await set('sj-guide-'+language,copy)
      await set('sj-public-pack',copy)
      setPack(copy)
    } catch {toast.error(l('सहेज नहीं पाए','Save failed'))} finally {working(false)}
  }
  return <>
    <div className="jr-card">
      <h2>{l('सिंक और स्टोरेज','Sync & storage')}</h2>
      <p role="status">{syncResult}</p>
      <FieldReadiness pack={pack} user={user} data={data}/>
      <b>{online ? l('नेटवर्क उपलब्ध','Network detected') : l('ऑफ़लाइन','Offline')}</b>
      <p>{navigator.serviceWorker?.controller ? l('ऐप कैश सक्रिय','App cache active') : l('ऑफ़लाइन ऐप की पुष्टि नहीं हुई।','Offline app shell not confirmed.')}</p>
      <p>{l('सिंक बाकी','Pending sync')} · {counts.chat} {l('चैट','chats')} · {counts.screening} {l('जाँच','scans')}</p>
      {['CHAT','SCREENING'].filter(k => counts[k.toLowerCase()]).map(k =>
        <button key={k} onClick={() => {if (confirm(l('स्थानीय कतार हटाएँ?', 'Permanently discard these unsynced records?'))) discardPending(k)}}>
          {k === 'CHAT' ? l('बाकी चैट हटाएँ','Discard pending chats') : l('बाकी जाँच हटाएँ','Discard pending scans')}
        </button>)}
      {counts.urgent > 0 && <p role="alert">{l('तत्काल रिपोर्ट की पुष्टि बाकी','Urgent reports awaiting confirmation')} · {counts.urgent}.
        {' '}{l('सिंक से सहायता की गारंटी नहीं मिलती। सीधे कॉल करें।','Sync does not confirm emergency response. Call directly.')}</p>}
      {counts.screening > 0 && <p>{l('जाँच इस फ़ोन पर ही रहेगी।','Screening records stay on this phone.')}</p>}
      {isAuthenticated && <button disabled={busy || !online || !(counts.chat + counts.asha)} onClick={async () => {
        working(true)
        try {
          const result = await syncAllPendingData()
          update(getPendingSyncCounts())
          report(result.success && result.syncedCount ? l('सिंक हुए','Synced')+' · '+result.syncedCount :
            l('पुष्टि नहीं मिली। बाकी रिकॉर्ड फिर भेजें।','No confirmation. Retry pending records.'))
        } finally {working(false)}
      }}>{l('सिंक करें','Sync now')}</button>}
      <CallbackLine/>
      <Link to="/care/guest">{l('स्थानीय मार्गदर्शन','Local guidance')}</Link>
    </div>
    <div className="jr-card">
      <h2>{l('ऑफ़लाइन पैक','Offline pack')}</h2>
      <select value={language} aria-label={l('भाषा','Language')} onChange={async e => {
        const choice = e.target.value
        choose(choice)
        setPack(await get('sj-guide-'+choice) || null)
      }}><option value="hi">हिन्दी</option><option value="en">English</option></select>
      <label className="jr-check"><input type="checkbox" checked={clips} onChange={e=>setClips(e.target.checked)}/>
        {l('आवाज़ मेनू, रिमाइंडर और डायरी के ऑडियो भी सहेजें','Include offline voice prompts for navigation, reminders and diary')}</label>
      <button disabled={busy || !online || source === 'loading'} onClick={download}>{busy ? '…' : l('इस फ़ोन पर सहेजें','Save guide & directory on this phone')}</button>
      {pack && <>
        <p>{new Date(pack.at).toLocaleString()} · {pack.rows.filter(r => Date.parse(r.expires)>now).length} {l('स्थान और सूचनाएँ','directory entries')}</p>
        <p>{pack.text}</p>
        {pack.clips && <small>{l('ऑडियो निर्देश','Voice prompts')} · {pack.guides.length}/3</small>}
        {pack.guides?.map(g=><div key={g.path} className="jr-row">
          <button onClick={()=>{
            const url = URL.createObjectURL(g.blob)
            const player = new Audio(url)
            player.onended = ()=>URL.revokeObjectURL(url)
            player.play().catch(()=>{URL.revokeObjectURL(url);toast.error(l('ऑडियो नहीं चला','Audio unavailable'))})
          }}>{l('सुनें','Listen')} · {g.label}</button>
          <Link to={g.path}>{g.label} →</Link>
        </div>)}
        <Link to="/care/voice">{l('डिवाइस पर आवाज़ पहचान सेट करें','Set up device voice recognition')} →</Link>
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
        <button onClick={async () => {await del('sj-guide-'+pack.language)
          if ((await get('sj-public-pack'))?.language === pack.language) {
            const other = await get('sj-guide-'+(pack.language === 'en'?'hi':'en'))
            if (other) await set('sj-public-pack',other)
            else await del('sj-public-pack')
          }
          setPack(null)}}>{l('पैक हटाएँ','Remove pack')}</button>
      </>}
    </div>
  </>
}
