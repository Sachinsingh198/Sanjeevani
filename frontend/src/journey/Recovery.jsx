import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useJournal } from './JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { listSessions } from '../lib/sessionStore'
import { activeCases, forMember } from './care'
import { useNotifications } from '../context/NotificationContext'
import { updateFollowUpStatus } from '../lib/followUpStore'
import toast from 'react-hot-toast'

export default function Recovery() {
  const { data, add, save, carry, member } = useJournal()
  const { user } = useAuth()
  const { l } = useLanguage()
  const navigate = useNavigate()
  const { schedules, scheduleReminder, removeReminder } = useNotifications()
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const available = listSessions(user.id).filter(s => s.memberId === member.id &&
    !data.events.some(e => e.kind === 'consult' && s.conversationId === e.conversationId))
  const active = activeCases(data.events)
  const cases = closed ? data.events.filter(e => e.kind === 'consult' && !active.includes(e)) : active
  const labels = {better:l('बेहतर','Better'),same:l('वही','Same'),worsened:l('बदतर','Worse'),resolved:l('ठीक हो गया','Recovered')}
  const statuses = [l('कोई रेफरल नहीं','No referral'),l('संपर्क करना है','To contact'),l('अनुरोध भेजा','Requested'),l('समय तय','Booked'),l('मुलाक़ात हुई','Visited')]
  const checkIn = async (c,outcome,reminders) => {
    setBusy(true)
    try {
      if (!await add({kind:'followup',title:c.title,detail:labels[outcome],followUpOf:c.id,outcome})) return
      for (const r of reminders) {
        if (r.meta.followUpId) updateFollowUpStatus(r.meta.followUpId,outcome)
        if (outcome === 'resolved' || Date.parse(r.next_due_at) <= Date.now()) await removeReminder(r.id ?? r.client_uid)
      }
      if (outcome === 'worsened') navigate('/mitra/chat',carry(c.title + ' — ' + labels.worsened))
    } finally {setBusy(false)}
  }
  return <>
    <div className="jr-row">{[l('जारी','Active'),l('पूर्ण','Completed')].map((label,i) =>
      <button key={label} aria-pressed={Boolean(i) === closed} onClick={() => setClosed(Boolean(i))}>{label}</button>)}</div>
    {!cases.length && <p className="jr-note">{l('यहाँ कोई योजना नहीं।','No plans here yet.')}</p>}
    {cases.map(c => {
      const updates = data.events.filter(e => e.followUpOf === c.id)
      const reminders = forMember(schedules, member.id).filter(r => r.meta?.caseId === c.id ||
        (c.conversationId && r.meta?.conversationId === c.conversationId))
      return <section className="jr-card" key={c.id}>
        <small>{new Date(c.at).toLocaleDateString()} · {c.source || l('अपना रिकॉर्ड','Personal record')}</small>
        <h2>{c.title}</h2>
        {c.answer && <details><summary>{l('सहेजा उत्तर','Saved answer')}</summary><p>{c.answer}</p></details>}
        {c.conversationId && <Link to={'/mitra/chat?conv='+encodeURIComponent(c.conversationId)}>{l('परामर्श खोलें','View consultation')}</Link>}
        {closed ? <p>{c.detail} · {statuses[c.referral || 0]}</p> : <>
          <form onSubmit={async e => {
            e.preventDefault()
            const {detail,referral,when} = Object.fromEntries(new FormData(e.currentTarget))
            if (when && Date.parse(when) <= Date.now()) return toast.error(l('आने वाला समय चुनें','Choose a future time'))
            if (!await save(d => ({...d,events:d.events.map(x => x.id === c.id ? {...x,detail,referral}:x)}))) return
            if (when) await scheduleReminder({category:'followup',title:l('तबीयत जाँचें','Recovery check-in'),body:l('योजना देखें','Review your plan'),
              schedule_kind:'once',next_due_at:new Date(when).toISOString(),target_url:'/care/recovery',meta:{caseId:c.id}})
            toast.success(l('सहेजा','Plan saved'))
          }}>
            <label>{l('अगले कदम','Agreed next steps')}<textarea name="detail" maxLength={800} defaultValue={c.detail}/></label>
            <label>{l('रेफरल स्थिति','Referral status · self-reported')}<select name="referral" defaultValue={c.referral}>
              {statuses.map((s,i) => <option value={i} key={s}>{s}</option>)}</select></label>
            <label>{l('खाते में अगला रिमाइंडर जोड़ें','Add account check-in (optional)')}<input type="datetime-local" name="when"/></label>
            <button>{l('योजना सहेजें','Save plan')}</button>
          </form>
          {reminders.map(r => <small key={r.client_uid}>{new Date(r.next_due_at).toLocaleString()}</small>)}
          <h3>{l('अब कैसा है?','How are things now?')}</h3>
          <div className="jr-row">{Object.entries(labels).map(([outcome,label]) =>
            <button key={outcome} disabled={busy} onClick={() => checkIn(c,outcome,reminders)}>{label}</button>)}</div>
          <div className="jr-row"><Link to="/care/community">{l('आशा से सहायता','ASHA support')}</Link>
            <Link to="/care/visit">{l('डॉक्टर से मुलाक़ात','Prepare a visit')}</Link></div>
        </>}
        <ol className="jr-timeline">{updates.map(u => <li key={u.id}>{new Date(u.at).toLocaleString()} · {u.detail}</li>)}</ol>
      </section>
    })}
    <form className="jr-card" onSubmit={async e => {
      e.preventDefault()
      const form = e.currentTarget
      const {title,session} = Object.fromEntries(new FormData(form))
      const match = available.find(s => s.conversationId === session)
      const concern = title.trim() || match?.summary
      if (!concern) return toast.error(l('समस्या लिखें','Enter a concern or choose a consultation'))
      if (await add({kind:'consult',title:concern,conversationId:match?.conversationId})) {
        setClosed(false)
        form.reset()
      }
    }}>
      <h2>{l('नई योजना','Start tracking')}</h2>
      {!!available.length && <label>{l('पुराना परामर्श','Previous consultation')}<select name="session">
        <option value="">—</option>{available.map(s => <option key={s.conversationId} value={s.conversationId}>{s.summary}</option>)}</select></label>}
      <label>{l('समस्या','Concern')}<input name="title" maxLength={140}/></label>
      <button className="jr-primary">{l('शुरू करें','Create plan')}</button>
    </form>
  </>
}
