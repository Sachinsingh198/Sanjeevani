import { useState } from 'react'
import {LocalRoute} from './FieldKit'
import { Link } from 'react-router-dom'
import { Map as MapIcon, CalendarClock, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useJournal } from '../journey/JournalProvider'
import { useFeed, list, csv } from './useStaff'
import { FeedState, Panel } from './Workspace'
import { today, needsReview } from './visits'

const normalized = (s) => (s || '').trim().toLowerCase()
export function Coverage({ data, go }) {
  const { user } = useAuth()
  const { l } = useLanguage()
  const people = useFeed('/admin/users')
  const jobs = useFeed('/asha/requests', {}, 30000)
  const month = useFeed('/admin/surveillance/monthly')
  const [picked, pick] = useState('')
  const key = 'sj-review-count-' + user.id
  const [limit, change] = useState(() => Number(localStorage.getItem(key)) || 3)
  const workers = list(people).filter((x) => x.role === 'asha')
  const sectors = new Map((data?.sectors || []).map((r) => [normalized(r.name), r]))
  for (const { village: name } of [...workers, ...list(jobs)]) {
    if (name?.trim() && !sectors.has(normalized(name)))
      sectors.set(normalized(name), { name, total_cases: 0, tier_counts: { red: 0 } })
  }
  const regions = Array.from(sectors.values())
  const points = regions.filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
  const selected = regions.find((r) => r.name === picked) || regions[0]
  const waiting = list(jobs).filter((r) => !r.completed_at)
  const relevant = (rows, r) => rows.filter((t) => normalized(t.village) === normalized(r.name))
  const flagged = regions.filter((r) => r.tier_counts.red >= limit)
  const extent = (field) => [
    Math.min(...points.map((p) => p[field])),
    Math.max(...points.map((p) => p[field])),
  ]
  const [left, right] = extent('lng'),
    [bottom, top] = extent('lat')
  const ratio = Math.min(380 / (right - left || 1), 172 / (top - bottom || 1))
  return (
    <Panel title={l('क्षेत्र कवरेज', 'Village coverage')} icon={MapIcon}>
      <FeedState feed={people} />
      <FeedState feed={jobs} />
      <small>Selected report filters · village centres only · current field assignments</small>
      {points.length > 0 && (
        <svg viewBox="0 0 430 222" className="cx-map" aria-label="Mapped village centres">
          <rect width="430" height="222" rx="18" fill="var(--soft)" />
          {[1, 2, 3, 4, 5].map((i) => (
            <path
              key={i}
              d={'M0 ' + i * 40 + 'h430 M' + i * 80 + ' 0v222'}
              stroke="currentColor"
              opacity=".08"
            />
          ))}
          <text x="8" y="18" fontSize="11" fill="currentColor">
            N ↑
          </text>
          {points.map((p, i) => (
            <g
              key={p.name}
              role="button"
              tabIndex="0"
              style={{ cursor: 'pointer' }}
              aria-label={p.name}
              onClick={() => pick(p.name)}
              onKeyDown={(e) => {
                if (['Enter', ' '].includes(e.key)) {
                  e.preventDefault()
                  pick(p.name)
                }
              }}
              transform={
                'translate(' +
                (215 + (p.lng - (left + right) / 2) * ratio) +
                ' ' +
                (111 - (p.lat - (top + bottom) / 2) * ratio) +
                ')'
              }
            >
              <title>{p.name}</title>
              <circle
                r={p.name === selected.name ? 14 : 10}
                fill={
                  p.tier_counts.red >= limit ? '#b63233' : p.name === selected.name ? '#254981' : '#126953'
                }
                stroke="white"
                strokeWidth={2}
              />
              <text textAnchor="middle" y="4" fill="white" fontSize="10">
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      )}
      {selected && (
        <>
          <label>
            Village
            <select value={selected.name} onChange={(e) => pick(e.target.value)}>
              {regions.map((p) => (
                <option value={p.name} key={p.name}>
                  {points.includes(p) ? points.indexOf(p) + 1 + ' · ' : ''}
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="st-item">
            <strong>{selected.name}</strong>
            <p>
              {selected.total_cases} records · {selected.tier_counts.red} Red
            </p>
            {people.data && jobs.data && (
              <p>
                {relevant(workers, selected).length} ASHA · {relevant(waiting, selected).length} open requests
              </p>
            )}
            <button className="st-btn" onClick={() => go('alerts', { village: selected.name })}>
              Open field desk
            </button>
          </div>
        </>
      )}
      <label>
        Flag villages from this many Red records on this device
        <input
          type="number"
          min={1}
          max={999}
          value={limit}
          onChange={(e) => {
            const n = Math.min(999, Math.max(1, Math.floor(+e.target.value)))
            change(n)
            localStorage.setItem(key, String(n))
          }}
        />
      </label>
      {flagged.map((r) => (
        <button className="st-note amber" key={r.name} onClick={() => pick(r.name)}>
          {r.name} · {r.tier_counts.red} Red
        </button>
      ))}
      <details>
        <summary>Worker workload</summary>
        {workers.map((w) => (
          <p key={w.id}>
            {w.name} · {w.village || 'Unassigned'} · {waiting.filter((t) => t.worker_id === w.id).length}{' '}
            accepted and open
          </p>
        ))}
      </details>
      <FeedState feed={month} />
      {month.data?.period && (
        <div className="st-item">
          <strong>Monthly report · {month.data.period} UTC</strong>
          <p>
            {month.data.field} field visits · {month.data.chat} chat records · {month.data.total_red_cases}{' '}
            Red
          </p>
          <button
            className="st-btn"
            onClick={() =>
              csv('district-' + month.data.period, [
                ['Day', 'Visits', 'Chat', 'Red', 'Yellow', 'Green'],
                ...month.data.daily_timeline.map((d) => [d.date, d.field, d.chat, d.red, d.yellow, d.green]),
              ])
            }
          >
            Download monthly CSV
          </button>
        </div>
      )}
    </Panel>
  )
}
export function Planner({ start }) {
  const { data, save } = useJournal()
  const { l } = useLanguage()
  const [date, select] = useState(today)
  const [saveStatus, setSaveStatus] = useState('idle')
  const saving = saveStatus === 'saving'
  const houses = data.households || []
  const stops = (data.stops || []).filter((s) => s.date === date).sort((a, b) => a.order - b.order)
  const change = async (fn) => {
    if (saving) return
    setSaveStatus('saving')
    const saved = await save((d) => ({ ...d, stops: fn(d.stops || []) }))
    setSaveStatus(saved ? 'saved' : 'failed')
  }
  const move = (s, i) =>
    change((all) =>
      all.map((row) =>
        row.id === s.id
          ? { ...row, order: stops[i].order }
          : row.id === stops[i].id
            ? { ...row, order: s.order }
            : row,
      ),
    )
  const overdue = (data.encounters || []).filter((v) => needsReview(v) && v.reviewOn && v.reviewOn < today())
  const schedule = (code, village) =>
    change((all) =>
      all.some((s) => s.code === code && s.date === date)
        ? all
        : [...all, { code, village, date, id: crypto.randomUUID(), order: all.length }],
    )
  return (
    <>
      <Panel title={l('दौरे की योजना', 'Daily route')} icon={CalendarClock}>
        <LocalRoute stops={stops} change={change} saving={saving}/>
        <p role="status">
          {saveStatus === 'idle' && l('दौरे के क्रम में घर लगाएँ।', 'Arrange stops in the order you intend to visit.')}
          {saving && l('इस डिवाइस पर सहेज रहे हैं…', 'Saving on this device…')}
          {saveStatus === 'saved' && l('इस डिवाइस पर सहेजा गया।', 'Saved on this device.')}
          {saveStatus === 'failed' && l('बदलाव सहेजा नहीं गया।', 'Route change was not saved.')}
        </p>
        <label>
          Day
          <input type="date" required value={date} onChange={(e) => select(e.target.value || today())} />
        </label>
        {overdue.length > 0 && (
          <Link className="st-note amber" to="/asha?tab=followups">
            {overdue.length} overdue follow-ups
          </Link>
        )}
        {!stops.length && <p>Add a household below to plan your route.</p>}
        {stops.map((s, i) => (
          <div className="st-item" key={s.id}>
            <strong>
              {i + 1}. {s.code} · {s.village}
            </strong>
            <div className="st-line">
              <button className="st-btn" disabled={saving || !i} onClick={() => move(s, i - 1)}>
                Earlier
              </button>
              <button className="st-btn" disabled={saving || i === stops.length - 1} onClick={() => move(s, i + 1)}>
                Later
              </button>
              <button className="st-btn" onClick={() => start(s.village)}>
                Record visit
              </button>
              <button
                className="st-btn"
                disabled={saving}
                onClick={() => change((all) => all.map((r) => (r.id === s.id ? { ...r, done: !r.done } : r)))}
              >
                {s.done ? '✓ Reopen' : 'Mark visited'}
              </button>
            </div>
          </div>
        ))}
      </Panel>
      <Panel title="Household register" icon={Users}>
        <form
          className="st-grid"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            const code = form.elements.code.value.trim(),
              village = form.elements.village.value.trim()
            if (
              code &&
              village &&
              (await save((d) => ({
                ...d,
                households: [...(d.households || []).filter((h) => h.code !== code), { code, village }],
              })))
            )
              form.reset()
          }}
        >
          <label>
            Household code
            <input required name="code" maxLength="32" />
          </label>
          <label>
            Village
            <input name="village" maxLength="80" required />
          </label>
          <button className="st-btn primary">Save household</button>
        </form>
        {houses.map((h) => (
          <div key={h.code} className="st-between">
            <strong>
              {h.code} · {h.village}
            </strong>
            <button
              disabled={saving || stops.some((s) => s.code === h.code)}
              className="st-btn"
              onClick={() => schedule(h.code, h.village)}
            >
              Add to route
            </button>
          </div>
        ))}
      </Panel>
    </>
  )
}
