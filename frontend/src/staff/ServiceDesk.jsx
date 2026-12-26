import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, Activity, Users, CalendarDays, Download, QrCode, Bell } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { useJournal } from '../journey/JournalProvider'
import { Panel, FeedState } from './Workspace'
import { useFeed, when, csv } from './useStaff'
import { useAction } from '../clinic/Sharing'
import { today, needsReview } from './visits'
import { monthlyPdf } from '../api/authClient'
import './service-desk.css'

export function FieldAccess() {
  const feed = useFeed('/clinic/field-access')
  const { send, busy } = useAction()
  const row = feed.data
  return (
    <details className="sd-apply">
      <summary>Apply as an ASHA worker</summary>
      <FeedState feed={feed} />
      {row && (
        <>
          <p>{row.decision}</p>
          {row.field_status === 'pending' ? (
            <p>Awaiting district verification</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send('/clinic/field-access', Object.fromEntries(new FormData(e.currentTarget)), feed.reload)
              }}
            >
              <label>
                Health centre or workplace
                <input required minLength={2} maxLength={120} name="workplace" />
              </label>
              <label>
                Worker ID
                <input required minLength={2} maxLength={60} name="worker_code" />
              </label>
              <label>
                <input type="checkbox" required /> I agree to share these details with administrators for
                verification.
              </label>
              <button className="btn-primary" disabled={busy}>
                Submit worker application
              </button>
            </form>
          )}
        </>
      )}
    </details>
  )
}

function Permissions({ worker: w, reload }) {
  const { user } = useAuth()
  const { busy, send } = useAction()
  const [action, select] = useState('')
  const actions =
    w.field_status === 'pending'
      ? ['approve', 'reject']
      : [w.allowed ? 'restrict' : 'allow', ...(w.role === 'asha' ? ['revoke'] : [])]
  const labels = {
    approve: 'Approve as ASHA',
    reject: 'Reject',
    allow: 'Grant directory access',
    restrict: 'Remove directory access',
    revoke: 'Revoke ASHA role',
  }
  return (
    <article className="st-item">
      <strong>
        {w.name} · #{w.id}
      </strong>
      <p>
        {w.role} · {w.field_status || 'Existing account'} · {w.workplace} {w.worker_code}
      </p>
      {w.id !== user.id && !action && (
        <div className="st-line">
          {actions.map((k) => (
            <button key={k} className="st-btn" onClick={() => select(k)}>
              {labels[k]}
            </button>
          ))}
        </div>
      )}
      {action && (
        <form
          className="sd-stack"
          onSubmit={(e) => {
            e.preventDefault()
            send(
              '/admin/field-access/' + w.id,
              { action, reason: e.currentTarget.elements.reason.value, checked: true },
              () => {
                select('')
                reload()
                toast.success('Access updated')
              },
            )
          }}
        >
          <label>
            Reason visible to applicant
            <input name="reason" required minLength={4} maxLength={240} />
          </label>
          <label className="st-check">
            <input type="checkbox" required /> I verified the worker’s identity, authorization and district
            assignment.
          </label>
          <div className="st-line">
            <button className="st-btn primary" disabled={busy}>
              {labels[action]}
            </button>
            <button type="button" className="st-btn" onClick={() => select('')}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  )
}

export function OperationsDesk() {
  const feed = useFeed('/admin/operations', {}, 30000)
  const data = feed.data
  const m = data?.metrics || {}
  const [query, search] = useState('')
  return (
    <>
      <FeedState feed={feed} />
      {data && !feed.error && (
        <>
          <Panel
            title="Service activity"
            icon={Activity}
            aside={
              <button className="st-btn" onClick={feed.reload}>
                Refresh
              </button>
            }
          >
            <small>Current server process since {when(m.since)} · 30 second refresh</small>
            <div className="sd-numbers">
              {[
                ['Requests', m.requests || 0],
                ['Server errors', m.server_errors || 0],
                ['4xx responses', m.client_errors || 0],
                ['P95 latency', m.p95_ms == null ? '—' : m.p95_ms + ' ms'],
                ['AI responses', m.ai_responses || 0],
                ['Reported tokens', m.tokens || 0],
                ['Estimated AI cost', m.estimated_inr == null ? 'No rate or usage' : '₹' + m.estimated_inr],
                ['Sign-in alerts', m.flagged_accounts || 0],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <small>
              Latency covers the latest 300 requests. Cost applies to {m.metered || 0} metered assistant
              replies at the configured blended rate. Alerts count accounts with at least three password
              failures in 15 minutes.
            </small>
            <p>Latest verified snapshot · {when(data.backup?.snapshot)}</p>
            <p>Latest recovery file written · {when(data.backup?.restore)}</p>
            <p>SQLite restore exercise · {when(data.backup?.sqlite_drill)}</p>
            <p>PostgreSQL archive verification · {when(data.backup?.postgres_verified)}</p>
            {data.backup?.snapshot && feed.at-Date.parse(data.backup.snapshot)>36*3600000 &&
              <p role="alert">The latest snapshot is over 36 hours old. Check the backup worker.</p>}
            {!data.backup?.snapshot && (
              <small>No backup worker status available. Check the worker before relying on backups.</small>
            )}
            <button
              className="st-btn"
              onClick={() => monthlyPdf().catch(() => toast.error('PDF unavailable'))}
            >
              <Download />
              Previous month PDF
            </button>
          </Panel>
          <Panel title="Supervisor requests" icon={Bell}>
            {!data.escalations?.length && <p>No escalations recorded.</p>}
            {data.escalations?.map((r, i) => (
              <p key={i}>
                {when(r.created_at)} · {r.user_name} · {r.description}
              </p>
            ))}
          </Panel>
          <Panel title="ASHA approvals & permissions" icon={Users}>
            <p>
              Directory access allows verified workers to receive patient requests and submit local listings.
              Administrators with this permission can publish listings.
            </p>
            <input
              type="search"
              placeholder="Name, worker ID or workplace"
              aria-label="Find worker"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {(data.workers || [])
              .filter((w) =>
                [w.name, w.worker_code, w.workplace]
                  .join(' ')
                  .toLowerCase()
                  .includes(query.trim().toLowerCase()),
              )
              .sort((a, b) => Number(b.field_status === 'pending') - Number(a.field_status === 'pending'))
              .map((w) => (
                <Permissions key={w.id} worker={w} reload={feed.reload} />
              ))}
          </Panel>
          <Panel title="Verification history" icon={ShieldCheck}>
            {data.history?.map((row, i) => (
              <p key={i}>
                {when(row.created_at)} · {row.description} · Account #{row.user_id}
              </p>
            ))}
          </Panel>
        </>
      )}
    </>
  )
}

export function FieldCalendar() {
  const { data, save } = useJournal()
  const { send, busy } = useAction()
  const [month, select] = useState(today().slice(0, 7))
  const [house, find] = useState(() => new URLSearchParams(location.hash.slice(1)).get('house') || '')
  const homes = data.households || []
  const entries = [...(data.fieldDates || [])].sort((a, b) => a.day.localeCompare(b.day))
  const due = entries.filter((x) => !x.done && x.day <= today())
  const visits = (data.encounters || []).filter((x) => needsReview(x) && x.reviewOn && x.reviewOn < today())
  const late = visits.length + due.filter((x) => x.day < today()).length
  const list = entries.filter((x) => x.day.startsWith(month) && (!house || x.house === house))
  function line(x) {
    return (
      <div key={x.id} className="st-item">
        <strong>
          {x.day} · {x.kind}
        </strong>
        <p>
          {x.house} · {x.task}
        </p>
        <button
          className="st-btn"
          onClick={() =>
            save((d) => ({
              ...d,
              fieldDates: d.fieldDates.map((r) => (r.id === x.id ? { ...r, done: !r.done } : r)),
            }))
          }
        >
          {x.done ? 'Reopen task' : 'Mark done'}
        </button>
      </div>
    )
  }
  return (
    <>
      <Panel title="Daily priorities" icon={Bell}>
        <p>
          {visits.length} overdue visit reviews · {due.length} register tasks due
        </p>
        {!!visits.length && (
          <Link className="st-btn" to="/asha?tab=followups&filter=due">
            Open overdue visits
          </Link>
        )}
        {!!late && (
          <button
            className="st-btn"
            disabled={busy}
            onClick={() =>
              send('/asha/escalate', { count: late }, () =>
                toast.success('Count shared with district administrators'),
              )
            }
          >
            Send overdue count to supervisor · {late}
          </button>
        )}
        {due.map(line)}
      </Panel>
      <Panel title="Maternal & child register" icon={CalendarDays}>
        <p>
          Saved on this device. Enter dates from a clinician or an official care plan. Use household codes and
          avoid names.
        </p>
        <label>
          Household
          <select aria-label="Household" value={house} onChange={(e) => find(e.target.value)}>
            <option value="">All households</option>
            {homes.map((h) => (
              <option key={h.code} value={h.code}>
                {h.code} · {h.village}
              </option>
            ))}
          </select>
        </label>
        {!homes.length && (
          <Link className="st-btn" to="/asha?tab=route">
            Register households
          </Link>
        )}
        {house && homes.some((h) => h.code === house) && (
          <>
            <details>
              <summary>
                <QrCode size={16} /> Household QR
              </summary>
              <QRCodeSVG
                size={150}
                marginSize={4}
                value={location.origin + '/asha?tab=register#house=' + encodeURIComponent(house)}
              />
              <small>
                Contains the household code. Scanning requires the worker’s unlocked diary on this device.
              </small>
            </details>
            <form
              className="sd-stack"
              onSubmit={async (e) => {
                e.preventDefault()
                const f = e.currentTarget
                const row = { ...Object.fromEntries(new FormData(f)), house, id: crypto.randomUUID() }
                if (await save((d) => ({ ...d, fieldDates: [...(d.fieldDates || []), row] }))) {
                  select(row.day.slice(0, 7))
                  f.reset()
                }
              }}
            >
              <label>
                Programme
                <select aria-label="Programme" name="kind">
                  <option>Maternal visit</option>
                  <option>Child immunization</option>
                  <option>Follow-up</option>
                </select>
              </label>
              <label>
                Planned visit
                <input name="task" required maxLength={120} />
              </label>
              <label>
                Due date
                <input type="date" name="day" required />
              </label>
              <button className="st-btn primary">Add to calendar</button>
            </form>
          </>
        )}
        <label>
          Calendar month
          <input type="month" value={month} onChange={(e) => select(e.target.value || today().slice(0, 7))} />
        </label>
        {list.map(line)}
        <button
          className="st-btn"
          onClick={() =>
            csv('field-' + month, [
              ['Due', 'Programme', 'Status'],
              ...list.map((x) => [x.day, x.kind, x.done ? 'Done' : 'Open']),
            ])
          }
        >
          <Download /> Offline report
        </button>
      </Panel>
    </>
  )
}
