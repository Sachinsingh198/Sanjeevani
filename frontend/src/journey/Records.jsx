import Backup from './Backup'
import EmergencyUpdates from './EmergencyUpdates'
import CareLog from './CareLog'
import { Palette } from '../sanctuary/PersonalTools'
import { GardenExplorer } from '../sanctuary/Explore'
import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Volume2, Trash2, Pencil, Lock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { useJournal } from './JournalProvider'
import { getLocalDateKey, shiftLocalDateKey, loadDailyWellnessState } from '../lib/dailyWellnessStore'
import { fetchServerSessions, listSessions } from '../lib/sessionStore'
import { getAllFollowUps } from '../lib/followUpStore'
import { speak } from './journal'
import {forMember} from './care'
import toast from 'react-hot-toast'

export function Memory() {
  const { l } = useLanguage()
  const { data, save, carry } = useJournal()
  const navigate = useNavigate()
  const [editing, edit] = useState(null)
  const [selected, select] = useState([])
  const kinds = [l('एलर्जी','Allergy'),l('दवाएँ','Medication'),l('स्वास्थ्य समस्या','Condition'),l('पारिवारिक इतिहास','Family history'),l('पसंद','Preference'),l('अन्य','Other')]
  const chosen = data.facts.filter(f => selected.includes(f.id))
  return <>
    <form className="jr-card" key={editing?.id || 'new'} onSubmit={async e => {
      e.preventDefault()
      const form = e.currentTarget
      const record = Object.fromEntries(new FormData(form))
      if (!record.detail.trim()) return
      const fact = { ...record, id:editing?.id || crypto.randomUUID(), at:new Date().toISOString() }
      if (await save(d => ({...d, facts:[fact,...d.facts.filter(f => f.id !== fact.id)]}))) {
        edit(null); form.reset()
      }
    }}>
      <p>{l('आपकी पुष्टि की गई जानकारी इस फ़ोन पर रहेगी। केवल चुनी जानकारी चैट में जोड़ी जाएगी।','Confirmed notes stay on this device. Choose which ones to include in a chat draft.')}</p>
      <label>{l('विषय','Category')}<select name="category" defaultValue={editing?.category}>{kinds.map((k,i) => <option key={k} value={i}>{k}</option>)}</select></label>
      <label>{l('विवरण','Details')}<textarea name="detail" required maxLength={400} defaultValue={editing?.detail}/></label>
      <button className="jr-primary">{l('पुष्टि करके सहेजें','Confirm & save')}</button>
      {editing && <button type="button" onClick={() => edit(null)}>{l('रद्द करें','Cancel')}</button>}
    </form>
    {data.facts.map(f => <div className="jr-card" key={f.id}>
      <label className="jr-check"><input type="checkbox" checked={selected.includes(f.id)} onChange={e =>
        select(e.target.checked ? [...selected,f.id] : selected.filter(id => id !== f.id))}/>{kinds[f.category]} · {f.detail}</label>
      <div className="jr-row"><button onClick={() => {edit(f); window.scrollTo(0,0)}}><Pencil/>{l('बदलें','Edit')}</button>
        <button onClick={() => {if (confirm(l('हटाएँ?','Delete this note?'))) {edit(null); save(d => ({...d, facts:d.facts.filter(x => x.id !== f.id)}))}}}><Trash2/>{l('हटाएँ','Delete')}</button></div>
    </div>)}
    <button disabled={!chosen.length} onClick={() => navigate('/mitra/chat',carry(chosen.map(f => kinds[f.category]+' — '+f.detail).join('\n')))}>{l('चैट में देखें','Review in chat')}</button>
  </>
}

export function Settings() {
  const { l } = useLanguage()
  const journal = useJournal()
  const [working,setWorking] = useState(false)
  const [flags, setFlags] = useState(() => Object.fromEntries(['sjShared','sjLite','sjVoiceReview','sjSimple','sjVoiceDock'].map(k => [k,localStorage[k] === '1'])))
  return <>
    <Palette/>
    <Backup/>
    <section className="jr-card">
      {[
        ['sjSimple',l('सरल होम','Simple home')],
        ['sjLite',l('कम डेटा • वीडियो, 3D और योग कैमरा बंद','Low data · skip home videos, 3D, yoga camera and decorative motion')],
        ['sjShared',l('साझा फ़ोन • स्थानीय अलर्ट में विवरण छिपाएँ','Shared phone · hide details in browser alerts')],
        ['sjVoiceReview',l('लाइव आवाज़ भेजने से पहले जाँचें','Review speech before sending in live voice')],
        ['sjVoiceDock',l('आवाज़ का बटन दिखाएँ','Floating voice shortcut · Alt + V')],
      ].map(([key,title]) => <label key={key} className="jr-check">
        <input type="checkbox" checked={flags[key]} onChange={e => {
          localStorage[key] = e.target.checked ? '1':'0'
          if (key === 'sjShared' && window.caches) {
            const enabled = e.target.checked
            caches.open('sj-preferences').then(c => enabled ? c.put('/sj-private',new Response('1')) : c.delete('/sj-private')).catch(() => toast.error(l('पुश प्राथमिकता नहीं बदली','Could not update background alerts')))
          }
          setFlags({...flags,[key]:e.target.checked})
          window.dispatchEvent(new Event('sj-preferences'))
        }}/>{title}</label>)}
      <p>{l('फ़ोन की प्राथमिकताएँ सभी खातों पर लागू हैं। बाहरी पुश सेवा अलग है।','These settings apply across accounts on this device. External notification services have separate settings.')}</p>
    </section>
    <section className="jr-card">
      <h2><Lock/> {l('जर्नल लॉक','Journal lock')}</h2>
      <p>{l('इस सदस्य का नया जर्नल ही एन्क्रिप्ट होगा। पुरानी चैट, खाता और डाउनलोड अलग हैं। पासफ़्रेज़ खोने पर पुनर्प्राप्ति संभव नहीं है।','Encrypt this member’s journal on this device. Existing chats, account data and exports are separate. Lost passphrases cannot be recovered.')}</p>
      {journal.protected ? <div className="jr-row">
        <button onClick={journal.lock}>{l('लॉक करें','Lock now')}</button>
        <button onClick={() => { if (journal.data.mapPoints?.length) return toast.error(l('पहले नक्शे के पिन हटाएँ','Remove household pins before turning off protection')); if (journal.data.documents?.length) return toast.error(l('पहले दस्तावेज़ हटाएँ','Remove vault files before turning off protection')); if (confirm(l('लॉक हटाएँ?','Remove encryption from this journal?'))) journal.protect('') }}>{l('लॉक हटाएँ','Remove lock')}</button>
      </div> : <form onSubmit={async e => {
        e.preventDefault()
        const {pass,again} = Object.fromEntries(new FormData(e.currentTarget))
        if (pass !== again) return toast.error(l('मेल नहीं खाता','Passphrases do not match'))
        setWorking(true)
        try { await journal.protect(pass) } catch { toast.error(l('लॉक उपलब्ध नहीं','Lock unavailable')) } finally { setWorking(false) }
      }}>
        <label>{l('पासफ़्रेज़ • 10+ अक्षर','Passphrase · 10+ characters')}<input type="password" name="pass" minLength={10} required/></label>
        <label>{l('फिर लिखें','Confirm passphrase')}<input type="password" name="again" required/></label>
        <button disabled={working}>{l('लॉक लगाएँ','Protect journal')}</button>
      </form>}
    </section>
  </>
}

export function History() {
  const { l,lang } = useLanguage()
  const { user } = useAuth()
  const { data, member, save } = useJournal()
  const { schedules,removeReminder } = useNotifications()
  const [filter, setFilter] = useState('')
  const [query,search]=useState('')
  const [month,chooseMonth]=useState('')
  const week = shiftLocalDateKey(getLocalDateKey(),-6)
  const labels = { plan:l('देखभाल योजना','Care plan'), diary:l('डायरी','Diary'), 'visit-note':l('भेंट नोट','Visit note'), medication:l('दवा','Medication'), consult:l('परामर्श','Consultation'), mood:l('मन','Mood'), visit:l('डॉक्टर','Visit'), screening:l('जाँच','Screening'), report:l('रिपोर्ट','Report'), followup:l('फ़ॉलोअप','Follow-up'), practice:l('अभ्यास','Practice'), reminder:l('रिमाइंडर','Reminder') }
  const [history, setHistory] = useState(() => listSessions(user.id))
  useEffect(() => {
    let active = true
    const refresh = () => fetchServerSessions(user.id).then(rows => { if (active) setHistory(rows) })
    refresh()
    window.addEventListener('sanjeevani-sync-completed', refresh)
    return () => { active = false; window.removeEventListener('sanjeevani-sync-completed', refresh) }
  }, [user.id])
  const sessions = history.filter(s => s.memberId === member.id)
  const follow = getAllFollowUps().filter(f => f.scope === user.id+'/'+member.id)
  const reminders = forMember(schedules,member.id)
  const rows = [
    ...data.events.filter(e => e.kind !== 'flower'),
    ...(data.medicines||[]).flatMap(m=>(m.movements||[]).map(x=>({
      kind:'medication',at:x.at,title:m.name,detail:x.action+' · '+x.amount,url:'/care/cabinet'
    }))),
    ...sessions.filter(s => !data.events.some(e => e.conversationId === s.conversationId)).map(s => ({kind:'consult', conversationId:s.conversationId, at:s.updatedAt, title:s.summary, url:'/mitra/chat?conv='+encodeURIComponent(s.conversationId)})),
    ...follow.map(f => ({kind:'followup', at:f.completedAt || f.dueAt, title:f.condition, detail:f.status})),
    ...reminders.map(s => ({kind:'reminder',at:s.next_due_at,title:s.title})),
  ].sort((a,b) => Date.parse(b.at)-Date.parse(a.at))
  const recent = rows.filter(e => getLocalDateKey(e.at) >= week && new Date(e.at) <= new Date())
  const count = type => new Set(recent.filter(e => e.kind === type).map(e => e.conversationId || e.id || e.at)).size
  const mood = recent.filter(e => e.kind === 'mood').reverse().map(e => e.title).join(' → ')
  const next = rows.filter(e => new Date(e.at)>new Date()).at(-1)
  const activity = member.id === 'self' ? loadDailyWellnessState(user.id) : {}
  const activeDays = activity.activeDates?.filter(date => date >= week && date <= getLocalDateKey()).length || 0
  const recap = [l('पिछले सात दिन','Last seven days'), ...['consult','followup','practice','report'].map(k => labels[k]+' · '+count(k)),
    member.id === 'self' && l('सक्रिय दिन ','Wellness days ')+activeDays+'/7',
    data.goal && l('लक्ष्य ','Goal ')+(data.journeys[data.goal]?.length || 0)+'/7',
    mood && labels.mood+' · '+mood, next && l('अगला','Next')+' · '+next.title+' '+new Date(next.at).toLocaleString()].filter(Boolean)
  return <>
    <div className="jr-pair">
      <Link className="jr-btn" to="/care/calendar">{l('परिवार कैलेंडर','Family calendar')}</Link>
      <Link className="jr-btn" to="/care/trends">{l('स्वास्थ्य रुझान','Health trends')}</Link>
    </div>
    <EmergencyUpdates key={"updates-"+member.id} member={member}/>
    <CareLog key={member.id}/>
    <section className="jr-card"><h2>{recap[0]}</h2>
      {recap.slice(1).map(line => <p key={line}>{line}</p>)}
      <div className="jr-row"><button onClick={() => speak(recap.join('. '),lang)}><Volume2/>{l('सुनें','Listen to recap')}</button>
        <Link to="/care/garden">{l('मेरे लक्ष्य','My goals')}</Link></div>
    </section>
    <Link className="jr-line" to="/care/summary">{l('मासिक सारांश','Monthly summary & trends')} →</Link>
    <Link className="jr-line" to="/mitra?tab=overview" >{l('पुराना इतिहास और खाते के रिकॉर्ड','Older history & account records')} →</Link>
    <label>{l('दिखाएँ','View')}<select value={filter} onChange={e => setFilter(e.target.value)}><option value="">{l('सभी','All activity')}</option>
      {Object.entries(labels).map(([k,label]) => <option key={k} value={k}>{label}</option>)}</select></label>
    <div className="care-columns">
      <label>{l('खोजें','Search history')}<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>
      <label>{l('महीना','Month')}<input type="month" value={month} onChange={e=>chooseMonth(e.target.value)}/></label>
    </div>
    <ol className="jr-timeline">{rows.filter(r => (!month||getLocalDateKey(r.at).startsWith(month))&&(!filter || filter === r.kind)&&[r.title,r.detail,labels[r.kind]].join(' ').toLowerCase().includes(query.trim().toLowerCase())).map((r,i) => <li key={r.id || i}>
      <small>{new Date(r.at).toLocaleString()} · {labels[r.kind]}</small><h3>{r.title}</h3>
      {r.detail && <p>{r.detail}</p>}
      {r.completed && r.kind === 'plan' && <p>{l('पूरा हुआ','Completed')} · {new Date(r.completed).toLocaleDateString()}</p>}
      {r.url && <Link to={r.url}>{l('फिर खोलें','Reopen')}</Link>}
      {r.id && <button aria-label={l('हटाएँ','Delete entry')} onClick={async () => {
        if (confirm(r.group && r.reading?.unit === 'mmHg' ? l('दोनों माप हटाएँ?', 'Delete both pressure readings?') : l('जर्नल से हटाएँ?','Delete from journal?'))) {
          const reminder = r.kind==='plan' && schedules.find(s=>s.meta?.planId===r.id && s.status==='active')
          if(reminder && !await removeReminder(reminder.client_uid)) {
            toast.error(l('रिमाइंडर नहीं हटा। फिर कोशिश करें।','Could not cancel the reminder. Retry when online.'))
            return
          }
          await save(d => ({...d,events:d.events.filter(e => r.group ? e.group !== r.group : e.id !== r.id)}))
        }
      }}><Trash2/></button>}
    </li>)}</ol>
    {!rows.length && <p>{l('सहेजी गतिविधियाँ यहाँ दिखेंगी।','Saved activity will appear here.')}</p>}
  </>
}

export function Garden() {
  const { l } = useLanguage()
  const { user } = useAuth()
  const { data, member, save } = useJournal()
  const [plan, choose] = useState(data.goal || 'mind')
  const goals = {
    mind:[l('सचेत मन','Mindfulness'),'sound',l('आसपास की आवाज़ों पर ध्यान दें।','Notice the sounds around you.')],
    yoga:[l('शुरुआती योग','Beginner yoga'),'yoga',l('अपनी पसंद का सत्र चुनें।','Choose a session that feels comfortable.')],
    sleep:[l('शांत शाम','Sleep routine'),'sound',l('अपनी शाम की दिनचर्या तय करें।','Choose a time to unwind.')],
    screen:[l('स्क्रीन से विराम','Digital balance'),'flow',l('फ़ोन रखकर थोड़ा समय बाहर देखें।','Put the phone down and look outside.')],
    relax:[l('विश्राम','Relaxation'),'sound',l('मनपसंद ध्वनि सुनें।','Listen to a soundscape you enjoy.')],
    elder:[l('सहज गतिविधि','Gentle movement'),'flow',l('अपनी सुविधा के अनुसार अभ्यास चुनें।','Choose a comfortable activity or rest.')],
  }
  const familyKey = 'sj-flowers/' + user.id
  const [flowers, setFlowers] = useState(() => Number(localStorage[familyKey] || 0))
  const today = getLocalDateKey()
  const days = data.journeys[plan] || []
  const wellness = member.id === 'self' ? loadDailyWellnessState(user.id) : {}
  const blooms = data.events.filter(e => e.kind === 'practice').length + (wellness.activeDates?.length || 0)
  const contributed = data.events.filter(e => e.kind === 'flower').length
  const share = async () => {
    if (contributed >= blooms) return
    if (await save(d => ({...d,events:[...d.events,{id:crypto.randomUUID(),kind:'flower',at:new Date().toISOString()}]}))) {
      const total = Number(localStorage[familyKey] || 0)+1
      localStorage[familyKey] = String(total)
      setFlowers(total)
    }
  }
  return <>
    <GardenExplorer blooms={blooms}/>
    <section className="jr-card">
      <svg viewBox="0 0 360 132" role="img" aria-label={l('मेरा हिमालयी बगीचा','My Himalayan garden')}>
        <rect width="360" height="132" rx="18" fill="#dfefe7"/><circle cx="273" cy="36" r="20" fill="#f7c878"/>
        <path fill="#9bc6ba" d="M0 90L81 17L150 82L210 30L270 89L360 40V124H0Z"/>
        <path fill="#477a58" d="M0 89Q160 61 360 92V119Q358 132 343 132H17Q0 131 0 119Z"/>
        {Array.from({length:Math.min(blooms,18)},(_,i) => <g key={i} transform={'translate('+(18+i*19)+' '+(100+12*(i%2))+')'}>
          <path stroke="#d5eab3" strokeWidth="3" d="M0 0V-26"/>
          {i%4 === 3 ? <path d="M0 -60L-17 -10H17Z" fill="#123b32"/> : <><circle cy="-26" r="9" fill={i%2 ? '#ffc3ac':'#fff3c6'}/><circle cy="-26" r="4" fill="#efa44a"/></>}
        </g>)}
      </svg>
      <p>{blooms} · {l('अभ्यास और सक्रिय दिन। कोई दंड नहीं।','Practices and active days. Grow at your own pace.')}</p>
      <label>{l('सात दिन का लक्ष्य','Seven-day goal')}<select value={plan} onChange={e => {
        const goal = e.target.value
        choose(goal); save(d => ({...d,goal}))
      }}>{Object.entries(goals).map(([key,g]) => <option key={key} value={key}>{g[0]}</option>)}</select></label>
      <progress aria-label={l('लक्ष्य','Goal')} value={days.length} max={7}/><b>{days.length} / 7</b>
      <p>{days.length === 7 ? l('लक्ष्य पूरा हुआ','Goal completed') : goals[plan][2]}</p>
      <Link to={'/mitra/wellness/'+goals[plan][1]}>{l('अभ्यास खोलें','Open practice')} →</Link>
      <button className="jr-primary" disabled={days.includes(today) || days.length >= 7} onClick={() => save(d => {
        const done = d.journeys[plan] || []
        if (done.includes(today)) return d
        return {...d,goal:plan,journeys:{...d.journeys,[plan]:[...done,today]},events:[{id:crypto.randomUUID(),kind:'practice',title:goals[plan][0],at:new Date().toISOString()},...d.events]}
      })}>{days.includes(today) ? l('आज पूरा हुआ','Done today') : l('आज का अभ्यास पूरा','Mark today complete')}</button>
    </section>
    <section className="jr-card">
      <h2>{l('परिवार का बगीचा','Family garden')} · {flowers}</h2>
      <p aria-hidden="true">{'🌼'.repeat(Math.min(20,flowers))}</p>
      <p>{l('इस फ़ोन पर परिवार को सिर्फ फूलों की कुल संख्या दिखेगी।','Family members on this device see the total flower count only.')}</p>
      <button disabled={contributed >= blooms} onClick={share}>{l('एक फूल जोड़ें','Contribute a flower')}</button>
    </section>
  </>
}
