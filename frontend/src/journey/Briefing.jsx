import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sunrise, Volume2, CalendarDays, ChevronRight } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { useJournal } from './JournalProvider'
import { when } from '../staff/useStaff'
import { Draft } from '../clinic/Sharing'
import { forMember } from './care'
import { getLocalDateKey } from '../lib/dailyWellnessStore'
import { myVisits } from './planning'
import { speak, stopSpeaking } from './journal'

export default function Briefing({ low, concern, feed, weekly }) {
  const { member } = useJournal()
  const { l, lang } = useLanguage()
  const { schedules, reconcileVisit } = useNotifications()
  const [day, tick] = useState(() => getLocalDateKey())
  useEffect(() => {
    const timer = setInterval(() => tick(getLocalDateKey()), 60000)
    return () => {
      clearInterval(timer)
      stopSpeaking()
    }
  }, [])
  const shared = localStorage.sjShared === '1'
  const active = forMember(schedules, member.id)
  const visits = myVisits(feed.error ? [] : feed.data?.items, member.id)
  useEffect(() => {
    if (feed.error) return
    for (const row of myVisits(feed.data?.items, member.id)) {
      if (row.kind === 'appointment' && ['accepted', 'cancelled'].includes(row.status))
        reconcileVisit(row, row.status === 'accepted' ? row.when : null)
    }
  }, [feed.data, feed.error, member.id, reconcileVisit])
  const due = active.filter(
    (r) =>
      getLocalDateKey(r.next_due_at) <= day &&
      !visits.some(
        (v) =>
          v.status === 'accepted' &&
          ['clinic-', 'visit-'].some(
            (prefix) => r.client_uid === prefix + v.id + (member.id === 'self' ? '' : '-' + member.id),
          ) &&
          Date.parse(v.when) === Date.parse(r.next_due_at),
      ),
  )
  const agenda = [
    ...due.map((r) => ({
      at: r.next_due_at,
      name: shared ? l('रिमाइंडर', 'Reminder') : r.title,
      path: r.category === 'medicine' ? '/care/cabinet' : '/care/history',
    })),
    ...visits
      .filter((r) => r.status === 'accepted' && r.when && getLocalDateKey(r.when) === day)
      .map((r) => ({
        at: r.when,
        name: l('डॉक्टर से भेंट', 'Appointment'),
        path: '/journey?tab=queue',
      })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  const approvals = visits.filter((r) => r.handoff?.state === 'proposed')
  const extra = [
    approvals.length && ['/journey?tab=done', l('रेफ़रल की समीक्षा', 'Review a referral')],
    concern && ['/care/recovery', l('तबीयत दर्ज करें', 'Check in')],
    low > 0 && ['/care/cabinet', l('कम स्टॉक', 'Low stock') + ' · ' + low],
    !agenda.length &&
      active[0] && [
        '/care/history',
        l('अगला रिमाइंडर', 'Next reminder') + ' · ' + when(active[0].next_due_at),
      ],
  ].filter(Boolean)
  const clock = (at) =>
    new Date(at).toLocaleString(lang === 'en' ? 'en-IN' : 'hi-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
  const text = [...agenda.map((a) => clock(a.at) + ' · ' + a.name), ...extra.map((x) => x[1])].join('\n')
  const greeting = l('नमस्ते', 'Hello') + (shared ? '' : ', ' + member.name.split(' ')[0])
  const read = () => {
    stopSpeaking()
    const summary = [
      greeting,
      feed.error && l('भेंट की जानकारी उपलब्ध नहीं', 'Visit updates unavailable'),
      text,
      weekly,
      l('आज आप कैसा महसूस कर रहे हैं?', 'How are you feeling today?'),
    ]
      .filter(Boolean)
      .join('. ')
    const language = lang === 'en' ? 'en' : 'hi'
    const voice = window.speechSynthesis
      ?.getVoices()
      .find((v) => v.localService && v.lang.startsWith(language))
    if (voice) {
      const message = new SpeechSynthesisUtterance(summary)
      message.voice = voice
      message.lang = voice.lang
      window.speechSynthesis.speak(message)
    } else if (
      navigator.onLine &&
      confirm(
        l('आवाज़ सेवा को यह योजना भेजें?', 'Send this briefing to the speech service to read it aloud?'),
      )
    )
      speak(summary, lang)
    else if (!navigator.onLine)
      window.alert(
        l('स्थानीय आवाज़ इंस्टॉल करें।', 'Install a local voice to hear your personal briefing offline.'),
      )
  }
  return (
    <section className="jr-card care-brief">
      <div className="jr-row jr-between">
        <h2>
          <Sunrise /> {l('आज की योजना', 'Today’s briefing')}
        </h2>
        <div className="jr-row">
          <button onClick={read}>
            <Volume2 />
            {l('सुनें', 'Listen')}
          </button>
          <button onClick={stopSpeaking}>{l('रोकें', 'Stop')}</button>
        </div>
      </div>
      {weekly && <p>{weekly}</p>}
      <div className="jr-row">
        <Link to="/journey">{l('देखभाल यात्रा', 'Care journey')} →</Link>
        {!weekly && <Link to="/mitra/saathi">{l('साथी डायरी', 'Saathi diary')} →</Link>}
        <Link to="/care/alerts">{l('सभी सूचनाएँ', 'All alerts')} →</Link>
      </div>
      {feed.error && (
        <p role="status">
          {l('भेंट की जानकारी उपलब्ध नहीं', 'Visit updates unavailable. Showing saved reminders.')}
        </p>
      )}
      {!text && (
        <Link className="jr-line" to="/journey?tab=book">
          <CalendarDays />
          {l('भेंट तय करें', 'Plan a visit')} <ChevronRight />
        </Link>
      )}
      {agenda.map((task, i) => (
        <Link key={i} className="care-agenda" to={task.path}>
          <time>{clock(task.at)}</time>
          <span>{task.name}</span>
          <ChevronRight size={16} />
        </Link>
      ))}
      {extra.map(([path, name]) => (
        <Link key={path} className="jr-line" to={path}>
          {name} <ChevronRight />
        </Link>
      ))}
      {text && !shared && <Draft key={text} source={text.slice(0, 2000)} planning />}
    </section>
  )
}
