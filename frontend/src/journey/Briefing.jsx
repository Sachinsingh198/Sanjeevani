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
import { speak, stopSpeaking } from './journal'

export default function Briefing({ low, concern, feed }) {
  const { member } = useJournal()
  const { l, lang } = useLanguage()
  const { schedules } = useNotifications()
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
  const visits = (feed.data?.items || []).filter((r) => r.mine && (r.member || 'self') === member.id)
  const due = active.filter(
    (r) =>
      getLocalDateKey(r.next_due_at) <= day &&
      !visits.some(
        (v) =>
          v.status === 'accepted' &&
          r.client_uid?.startsWith('clinic-' + v.id) &&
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
    !due.length &&
      active[0] && [
        '/care/history',
        l('अगला रिमाइंडर', 'Next reminder') + ' · ' + when(active[0].next_due_at),
      ],
  ].filter(Boolean)
  const text = [...agenda.map((a) => when(a.at) + ' · ' + a.name), ...extra.map((x) => x[1])].join('\n')
  return (
    <section className="jr-card care-brief">
      <div className="jr-row jr-between">
        <h2>
          <Sunrise /> {l('आज की योजना', 'Today’s briefing')}
        </h2>
        {text && (
          <button onClick={() => speak(text, lang)}>
            <Volume2 />
            {l('सुनें', 'Listen')}
          </button>
        )}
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
          <time>{when(task.at)}</time>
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
