import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationContext'
import { useJournal } from './JournalProvider'
import { getFamilyMembers } from '../lib/familyStore'
import { getLocalDateKey } from '../lib/dailyWellnessStore'
import { forMember, remaining } from './care'
import { useFeed, when } from '../staff/useStaff'
import Waitlist from './Waitlist'
import { myVisits } from './planning'

export default function Alerts() {
  const { user } = useAuth()
  const { data, member } = useJournal()
  const { l } = useLanguage()
  const { familySchedules, nowTick, openDrawer } = useNotifications()
  const feed = useFeed('/community/inbox', {}, 60000)
  const rows = myVisits(feed.data?.items, member.id)
  const shared = localStorage.sjShared === '1'
  const today = getLocalDateKey(nowTick)
  const dated = forMember(familySchedules, member.id)
    .filter(
      (s) =>
        !rows.some(
          (v) =>
            v.kind === 'appointment' &&
            ['accepted', 'cancelled'].includes(v.status) &&
            ['clinic-', 'visit-'].some(
              (prefix) => s.client_uid === prefix + v.id + (member.id === 'self' ? '' : '-' + member.id),
            ),
        ),
    )
    .map((s) => ({
      at: s.next_due_at,
      label: shared ? l('रिमाइंडर', 'Reminder') : s.title,
      path:
        s.category === 'medicine'
          ? '/care/cabinet'
          : s.meta?.alertType === 'document'
            ? '/mitra'
            : '/care/history',
    }))
  for (const row of rows) {
    if (row.kind === 'appointment' && row.status === 'accepted')
      dated.push({ at: row.when, label: l('डॉक्टर से भेंट', 'Doctor visit'), path: '/journey?tab=queue' })
    if (row.handoff?.state === 'proposed')
      dated.push({ at: row.reviewed, label: l('रेफ़रल देखें', 'Review referral'), path: '/journey?tab=done' })
  }
  for (const m of data.medicines || [])
    if (remaining(m) <= m.low)
      dated.push({
        at: new Date(nowTick).toISOString(),
        stock: true,
        label: l('स्टॉक कम है', 'Low stock') + (shared ? '' : ' · ' + m.name),
        path: '/care/cabinet',
      })
  const groups = [
    [l('अभी देखें', 'Needs review'), dated.filter((r) => Date.parse(r.at) <= nowTick)],
    [
      l('आज', 'Later today'),
      dated.filter((r) => getLocalDateKey(r.at) === today && Date.parse(r.at) > nowTick),
    ],
    [l('आगे', 'Upcoming'), dated.filter((r) => getLocalDateKey(r.at) > today)],
  ]
  return (
    <>
      <Waitlist />
      <button onClick={openDrawer}>{l('रिमाइंडर प्रबंधन', 'Manage reminders')}</button>
      {feed.error && <p role="status">{l('भेंट जानकारी उपलब्ध नहीं', 'Visit information unavailable')}</p>}
      {groups.map(([label, entries]) => (
        <section className="jr-card" key={label}>
          <h2>
            {label} · {entries.length}
          </h2>
          {entries
            .sort((a, b) => new Date(a.at) - new Date(b.at))
            .map((r, i) => (
              <Link key={i} className="care-agenda" to={r.path}>
                <time>{r.stock ? '' : when(r.at)}</time>
                <span>{r.label}</span> →
              </Link>
            ))}
        </section>
      ))}
      <section className="jr-card">
        <h2>{l('परिवार के रिमाइंडर', 'Family reminders')}</h2>
        {getFamilyMembers(user).map((m) => (
          <Link key={m.id} to="/care/family">
            {m.name} · {forMember(familySchedules, m.id).length} →
          </Link>
        ))}
      </section>
    </>
  )
}
