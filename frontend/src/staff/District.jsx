import { VillageMap } from '../journey/FieldTools'
import { useDirectory } from '../journey/useDirectory'
import { useState } from 'react'
import { Activity, Building2, UsersRound, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAction } from '../clinic/Sharing'
import { monthlyPdf, monthlyExcel } from '../api/authClient'
import { Panel, FeedState } from './Workspace'
import { useFeed, when } from './useStaff'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'

export default function District() {
  const { user } = useAuth()
  const [directory,source] = useDirectory()
  const { l } = useLanguage()
  const continuity = useFeed('/admin/continuity', {}, 30000)
  const stats = continuity.data
  const feed = useFeed('/admin/district', {}, 30000)
  const { busy, send } = useAction()
  const key = 'sj-growth-' + user.id
  const [limit, setLimit] = useState(() => Number(localStorage.getItem(key)) || 5)
  const [edit, select] = useState(null)
  const [query, search] = useState('')
  const [byVisit, chooseDates] = useState(false)
  const { villages: synced = [], recorded = [], resources = [], workload = [] } = feed.data || {}
  const villages = byVisit ? recorded : synced
  const sorted = [...villages].sort((a, b) => b.recent - b.previous - (a.recent - a.previous))
  const flags = sorted.filter((v) => v.recent - v.previous >= limit)
  const max = Math.max(1, ...villages.flatMap((v) => [v.recent, v.previous]))
  const submit = (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form))
    send(
      '/admin/resources',
      {
        ...data,
        quantity: Number(data.quantity),
        minimum: Number(data.minimum),
        id: edit?.id,
        revision: edit?.revision || 0,
      },
      () => {
        form.reset()
        select(null)
        feed.reload()
        toast.success('Stock updated')
      },
    )
  }
  return (
    <>
      <FeedState feed={continuity} />
      {stats?.ratings != null && (
        <Panel title={l('भेंट के बाद', 'Visit follow-through')} icon={Activity}>
          <div className="care-stats">
            {[
              ['Check-ins awaiting review', stats.unreviewed],
              ['Pending referrals', stats.referrals],
              ['Cancelled bookings', stats.cancelled],
            ].map(([label, n]) => (
              <div key={label}>
                <strong>{n}</strong>
                {label}
              </div>
            ))}
          </div>
          <p>
            Visit feedback ·{' '}
            {stats.mean == null ? 'Average available after five ratings' : stats.mean + ' / 5'} ·{' '}
            {stats.ratings} ratings in the past 90 days
          </p>
          <small>
            Counts include current records only. Expired visits drop out of booking and referral counts.
          </small>
        </Panel>
      )}
      <FeedState feed={feed} />
      <Panel
        title={l('ज़िला गतिविधि', 'District activity')}
        icon={Activity}
        aside={
          <button className="st-btn" onClick={feed.reload}>
            Refresh
          </button>
        }
      >
        <VillageMap layers rows={directory.map(row=>{
          const norm = s=>s?.trim().toLowerCase()
          const trend = villages.find(v=>norm(v.name)===norm(row.place))
          const stock = row.kind==='facility' ? resources.filter(r=>norm(r.facility)===norm(row.title)) : []
          return {...row,layers:[
            ...stock.map(r=>r.resource+' · '+r.quantity+' ('+when(r.updated)+')'),
            trend && trend.recent>=5 && trend.previous>=5 && (byVisit?'Visits':'Uploads')+' · '+trend.previous+' → '+trend.recent,
          ].filter(Boolean).join(' · ')}
        })}/>
        <small>{source==='cached'?'Cached public locations. ':''}Map matches exact place and facility names. Trends appear with at least five records in each week.</small>
        <small>Updated {when(feed.at)} · auto-refresh every 30 seconds</small>
        <div className="care-stats">
          {[
            ['Villages', villages.length],
            ['Review flags', flags.length],
            ['Low supplies', resources.filter((r) => r.quantity <= r.minimum).length],
          ].map(([k, n]) => (
            <div key={k}>
              <strong>{n}</strong>
              {k}
            </div>
          ))}
        </div>
        <div className="st-line">
          <button className="st-btn" aria-pressed={!byVisit} onClick={()=>chooseDates(false)}>Upload date</button>
          <button className="st-btn" aria-pressed={byVisit} disabled={!feed.data?.recorded} onClick={()=>chooseDates(true)}>Visit date</button>
        </div>
        <p>Last seven days compared with the previous seven by {byVisit ? 'device-recorded visit time' : 'upload time'}.</p>
        {feed.data?.recorded && <small>Uploads in 14 days · {feed.data.delayed} delayed by at least 24 hours · {feed.data.unknown_dates} without a visit date, excluded from visit totals.</small>}
        <label>
          Flag an increase of at least {limit} visits
          <input
            type="range"
            min="1"
            max="50"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value))
              localStorage.setItem(key, e.target.value)
            }}
          />
        </label>
        {sorted.map((v) => (
          <div key={v.name} className="care-bars">
            <strong>
              {v.name} {flags.includes(v) && ' · Review'}
            </strong>
            <small>
              {v.recent} now · {v.previous} previous
            </small>
            <i style={{ width: (100 * v.recent) / max + '%' }} />
            <i style={{ width: (100 * v.previous) / max + '%' }} />
          </div>
        ))}
        {!sorted.length && <small>No visits recorded for these dates.</small>}
        <div className="st-line">
          <Link className="st-btn" to="/admin?tab=surveillance">
            Village coverage map
          </Link>
          {[
            ['Excel', monthlyExcel],
            ['PDF', monthlyPdf],
          ].map(([label, download]) => (
            <button
              className="st-btn"
              key={label}
              onClick={() => download().catch(() => toast.error('Report unavailable'))}
            >
              <Download /> Previous month · {label}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={l('टीम का काम', 'Team workload')} icon={UsersRound}>
        <p>
          Doctor counts cover currently shared visits. ASHA counts cover field visits synced in the last 30
          days.
        </p>
        <label>
          Find a team member
          <input type="search" value={query} onChange={(e) => search(e.target.value)} />
        </label>
        {workload
          .filter((w) => (w.name + ' ' + w.role).toLowerCase().includes(query.toLowerCase()))
          .map((w, i) => (
            <div className="st-between" key={i}>
              <b>
                {w.name} · {w.role}
              </b>
              <span>
                {w.active == null
                  ? w.completed + ' synced'
                  : w.active + ' open · ' + w.completed + ' completed'}
              </span>
            </div>
          ))}
      </Panel>
      <Panel title={l('अस्पताल और केंद्र', 'Hospital & PHC supplies')} icon={Building2}>
        <form key={edit?.id || 'new'} className="st-grid" onSubmit={submit}>
          {[
            ['facility', 'Facility'],
            ['resource', 'Resource and unit'],
            ['quantity', 'Available units'],
            ['minimum', 'Low stock threshold'],
          ].map(([name, label], i) => (
            <label key={name}>
              {label}
              <input
                name={name}
                defaultValue={edit?.[name] ?? ''}
                type={i < 2 ? 'text' : 'number'}
                min={0}
                max={1000000}
                maxLength={100}
                required
              />
            </label>
          ))}
          <button className="st-btn primary" disabled={busy}>
            {edit ? 'Save count' : 'Add resource'}
          </button>
          {edit && (
            <button className="st-btn" type="button" onClick={() => select(null)}>
              Cancel
            </button>
          )}
        </form>
        {resources.map((r) => (
          <div key={r.id} className="st-between st-item">
            <div>
              <strong>
                {r.facility} · {r.resource}
              </strong>
              <p>
                {r.quantity} available · {r.quantity <= r.minimum ? 'Low stock' : 'Above threshold'} ·{' '}
                {when(r.updated)}
              </p>
            </div>
            <button
              className="st-btn"
              onClick={(e) => {
                select(r)
                e.currentTarget.closest('section')?.querySelector('form')?.scrollIntoView({ block: 'center' })
              }}
            >
              Update
            </button>
          </div>
        ))}
      </Panel>
    </>
  )
}
