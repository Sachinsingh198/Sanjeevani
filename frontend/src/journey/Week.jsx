import StockAlert from './StockAlert'
import { useNotifications } from '../context/NotificationContext'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck, FolderLock, Medal, TrendingUp, Download } from 'lucide-react'
import { useJournal } from './JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { when } from '../staff/useStaff'
import { getLocalDateKey, computeStreakDays, shiftLocalDateKey } from '../lib/dailyWellnessStore'
import toast from 'react-hot-toast'
import './week.css'

const dayOf = (entry) => getLocalDateKey(entry.at)
function Vault() {
  const { data, save, member, protected: locked } = useJournal()
  const { l } = useLanguage()
  const [busy, set] = useState(false)
  const { removeReminder } = useNotifications()
  const files = data.documents || []
  const [folder, group] = useState('Reports')
  const [expires, date] = useState('')
  const today = getLocalDateKey()
  const soon = shiftLocalDateKey(today, 30)
  const due = files.filter((f) => f.expires && f.expires <= soon).length
  const [query, filter] = useState('')
  const notes = data.events.filter((e) => ['visit-note', 'report', 'voice-bookmark'].includes(e.kind))
  const matches = (key) => String(key).toLowerCase().includes(query.trim().toLowerCase())
  async function attach(event) {
    const f = event.target.files[0]
    event.target.value = ''
    if (!f) return
    if (
      !['image/png', 'image/jpeg', 'application/pdf'].includes(f.type) ||
      f.size > 2 * 1024 ** 2 ||
      files.reduce((n, x) => n + x.size, 0) + f.size > 8 * 1024 ** 2
    )
      return toast.error('Use JPEG, PNG or PDF up to 2 MB each, 8 MB total.')
    set(true)
    try {
      const content = await new Promise((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(r.result)
        r.onerror = reject
        r.readAsDataURL(f)
      })
      if (files.some((x) => x.content === content)) return toast.error('This file is already in your vault')
      const item = {
        folder,
        expires,
        id: crypto.randomUUID(),
        name: f.name,
        size: f.size,
        at: new Date().toISOString(),
        content,
      }
      if (
        await save((d) => {
          const existing = d.documents || []
          if (
            existing.some((x) => x.content === content) ||
            existing.reduce((n, x) => n + x.size, 0) + item.size > 8 * 1024 ** 2
          )
            throw Error()
          return { ...d, documents: [item, ...existing] }
        })
      ) {
        date('')
        toast.success('Saved on this device')
      }
    } catch {
      toast.error('Could not save file')
    } finally {
      set(false)
    }
  }
  return (
    <details className="jr-card">
      <summary>
        <FolderLock />
        {l('दस्तावेज़', 'Document vault')} · {notes.length + files.length}
        {due > 0 && <small> · {due} expired or due within 30 days</small>}
      </summary>
      <small>
        {l('केवल इस डिवाइस पर।', 'This device only.')}{' '}
        {locked
          ? 'Journal protected with your passphrase.'
          : 'Enable a journal passphrase before adding files.'}
      </small>
      {locked ? (
        <>
          <div className="jr-row">
            <label>
              Folder for new file
              <select value={folder} onChange={(e) => group(e.target.value)}>
                {['Reports', 'Prescriptions', 'Insurance', 'Other'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Expiry date (optional)
              <input type="date" value={expires} onChange={(e) => date(e.target.value)} />
            </label>
          </div>
          <label>
            Add file · PDF, PNG, JPEG up to 2 MB
            <input
              type="file"
              disabled={busy}
              accept="image/jpeg,image/png,application/pdf"
              onChange={attach}
            />
          </label>
        </>
      ) : (
        <Link to="/care/settings">Protect this journal</Link>
      )}
      <input
        type="search"
        aria-label="Find saved document"
        placeholder="Search files, folders or notes"
        value={query}
        onChange={(e) => filter(e.target.value)}
      />
      {files
        .filter((f) => matches(f.name + ' ' + (f.folder || 'Other')))
        .map((f) => (
          <div className="jr-row" key={f.id}>
            <small>
              {f.folder || 'Other'}
              {f.expires &&
                ' · ' +
                  (f.expires < today ? 'Expired ' : f.expires <= soon ? 'Due soon · ' : 'Expires ') +
                  f.expires}
            </small>
            <StockAlert type="document" id={f.id} date={f.expires}/>
            <a download={f.name} href={f.content}>
              <Download />
              {f.name}
            </a>
            <button
              onClick={async () => {
                if (!confirm('Delete this local copy and its expiry alert?')) return
                if (!await removeReminder('document-'+f.id+(member.id==='self'?'':'-'+member.id))) return toast.error('Could not cancel alert. Please retry.')
                save((d) => ({ ...d, documents: d.documents.filter((x) => x.id !== f.id) }))
              }}
            >
              Remove
            </button>
          </div>
        ))}
      {notes
        .filter((e) => matches([e.title, e.reading?.label, e.detail].join(' ')))
        .map((e) => (
          <details key={e.id || e.at}>
            <summary>
              {e.title} · {when(e.at)}
            </summary>
            <p>{e.detail || [e.reading?.label, e.reading?.value, e.reading?.unit].join(' ')}</p>
          </details>
        ))}
      <Link to="/care/reports">Record a measurement</Link>
    </details>
  )
}

function MonthlyLog({ events }) {
  const { l } = useLanguage()
  const today = getLocalDateKey()
  const [month, pick] = useState(today.slice(0, 7))
  const [selected, show] = useState(today)
  const first = new Date(month + '-01T12:00:00')
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const entries = events.filter((e) => dayOf(e).startsWith(month + '-'))
  const practices = events.filter((e) => e.kind === 'practice').map(dayOf)
  const doses = entries.filter((e) => e.kind === 'medication')
  return (
    <details className="jr-card">
      <summary>
        {l('मासिक डायरी', 'Monthly journal')} · {computeStreakDays(practices)}{' '}
        {l('दिन अभ्यास', 'day practice streak')}
      </summary>
      <label>
        {l('महीना', 'Month')}
        <input
          type="month"
          value={month}
          max={today.slice(0, 7)}
          onChange={(e) => {
            if (e.target.value && e.target.validity.valid) {
              pick(e.target.value)
              show(e.target.value + '-01')
            }
          }}
        />
      </label>
      <p>
        {entries.filter((e) => e.kind === 'practice').length} practices ·{' '}
        {doses.filter((e) => e.action === 'taken').length} taken ·{' '}
        {doses.filter((e) => e.action === 'skip').length} skipped
      </p>
      <small>Only self-recorded doses appear. Empty dates have no entries.</small>
      <div className="journal-days">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((k) => (
          <small key={k}>{k}</small>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = month + '-' + String(i + 1).padStart(2, '0')
          const total = entries.filter((e) => dayOf(e) === key).length
          return (
            <button
              key={key}
              aria-label={key + ' · ' + total + ' entries'}
              aria-pressed={selected === key}
              data-active={!!total}
              style={{ gridColumnStart: i === 0 ? first.getDay() + 1 : undefined }}
              onClick={() => show(key)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <p role="status">
        {selected} ·{' '}
        {entries
          .filter((e) => dayOf(e) === selected)
          .map((e) => e.title || e.kind)
          .join(' · ') || 'No entries'}
      </p>
    </details>
  )
}

export default function Week({ feed }) {
  const { member, data, save } = useJournal()
  const { l } = useLanguage()
  const [selected, select] = useState(6)
  const [metric, set] = useState('all')
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    return { key: getLocalDateKey(d), label: d.toLocaleDateString(undefined, { weekday: 'short' }) }
  })
  const moves = (data.medicines || [])
    .flatMap((m) => m.movements || [])
    .filter((m) => m.action === 'taken' || m.action === 'skip')
  const events = [
    ...data.events,
    ...moves.map((m) => ({ ...m, kind: 'medication', title: m.action === 'taken' ? 'Taken' : 'Skipped' })),
  ]
  const week = days.map((d) => events.filter((e) => dayOf(e) === d.key))
  const logs = week.flat().filter((e) => e.kind === 'medication')
  const active = week.filter((v) => v.length > 0).length
  const counts = week.map((set) => set.filter((e) => metric === 'all' || e.kind === metric).length)
  const goal = data.weekGoal || 4
  const visits = (feed.data?.items || [])
    .filter(
      (v) =>
        v.mine &&
        v.kind === 'appointment' &&
        (v.member || 'self') === member.id &&
        v.status === 'accepted' &&
        Date.parse(v.when) > feed.at,
    )
    .sort((a, b) => Date.parse(a.when) - Date.parse(b.when))
  return (
    <>
      <section className="jr-card week-card">
        <div className="jr-row jr-between">
          <h2>
            <TrendingUp /> {l('सात दिन', 'Your week')}
          </h2>
          <Link to="/journey?tab=book">
            <CalendarCheck />
            {l('समय लें', 'Book a visit')}
          </Link>
        </div>
        {visits[0] && (
          <Link className="weekly-next" to="/journey?tab=queue">
            {l('अगली मुलाकात', 'Next visit')} · {when(visits[0].when)} · {visits[0].clinician_name}
          </Link>
        )}
        {feed.error && <small>Appointment refresh unavailable</small>}
        <div className="jr-row jr-between">
          <span>
            {active} / {goal} {l('सक्रिय दिनों का लक्ष्य', 'active days goal')}
          </span>
          {active >= goal && (
            <strong>
              <Medal /> {l('लक्ष्य पूरा', 'Goal met')}
            </strong>
          )}
          <select aria-label="Activity chart" value={metric} onChange={(e) => set(e.target.value)}>
            {['all', 'medication', 'practice', 'consult', 'report', 'mood'].map((v) => (
              <option value={v} key={v}>
                {v === 'all' ? 'All entries' : v}
              </option>
            ))}
          </select>
        </div>
        <div className="weekly-bars">
          {days.map((d, i) => (
            <button
              type="button"
              key={d.key}
              aria-pressed={selected === i}
              onClick={() => select(i)}
              aria-label={d.key + ' · ' + counts[i] + ' entries'}
            >
              <b>{counts[i]}</b>
              <i style={{ height: 4 + (58 * counts[i]) / Math.max(1, ...counts) + 'px' }} />
              {d.label}
            </button>
          ))}
        </div>
        <small aria-live="polite">
          {days[selected].key} ·{' '}
          {week[selected]
            .filter((e) => metric === 'all' || metric === e.kind)
            .map((e) => e.title || e.kind)
            .slice(0, 5)
            .join(' · ') || l('कोई प्रविष्टि नहीं', 'No entries')}
        </small>
        <details>
          <summary>{l('साप्ताहिक सारांश और लक्ष्य', 'Weekly summary & goals')}</summary>
          <p>
            {week.flat().filter((e) => e.kind === 'practice').length} practices ·{' '}
            {week.flat().filter((e) => e.kind === 'report').length} measurements ·{' '}
            {week.flat().filter((e) => e.kind === 'followup').length} check-ins
          </p>
          <p>
            {logs.filter((e) => e.action === 'taken').length} taken ·{' '}
            {logs.filter((e) => e.action === 'skip').length} skipped · self-recorded doses only
          </p>
          <label>
            Days with a journal entry each week
            <select
              value={goal}
              onChange={(e) => {
                const n = Number(e.target.value)
                save((d) => ({ ...d, weekGoal: n }))
              }}
            >
              {days.map((d, i) => (
                <option key={d.key} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <div className="jr-row">
            <Link to="/care/family">Family overview</Link>
            <Link to="/care/cabinet">Dose log</Link>
            <Link to="/care/summary">Reading trends</Link>
          </div>
        </details>
      </section>
      <MonthlyLog events={events} />
      <Vault />
    </>
  )
}
