import { useState } from 'react'
import { ArrowUpRight, CalendarCheck, UsersRound } from 'lucide-react'
import { useAction } from './Sharing'
import { when } from '../staff/useStaff'
import { Panel } from '../staff/Workspace'
import { useLanguage } from '../context/LanguageContext'
import { Dictate } from './VisitDesk'

export function Handoff({ host, row, doctors, reload }) {
  const { busy, send } = useAction()
  const { l } = useLanguage()
  const info = row.handoff
  const [approve, check] = useState(false)
  const path = '/clinic/visits/' + row.id + '/'
  if (!info && !host) return null
  if (!info)
    return (
      <details className="care-inset">
        <summary>Suggest another doctor</summary>
        <form
          className="st-grid"
          onSubmit={(e) => {
            e.preventDefault()
            const { target, message } = e.currentTarget.elements
            send(path + 'refer', { target: Number(target.value), message: message.value }, reload)
          }}
        >
          <label>
            Doctor
            <select name="target" required defaultValue="">
              <option disabled value="">
                Choose a clinician
              </option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.assigned_phc || '#' + d.id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Referral for patient approval
            <textarea name="message" required minLength={5} maxLength={1000} />
          </label>
          <small>
            Include only what the next clinician needs. The patient must approve this text before it leaves
            this visit.
          </small>
          <button className="st-btn" disabled={busy}>
            Propose referral
          </button>
        </form>
      </details>
    )
  const decide = (choice) => send(path + 'decision', { choice, revision: info.revision }, reload)
  return (
    <section className="care-inset">
      <b>
        {l('रेफ़रल', 'Referral')} · {info.name} {info.facility}
      </b>
      <p className="cx-text">{info.message}</p>
      {info.state === 'proposed' && !host ? (
        <>
          <label className="st-check">
            <input type="checkbox" checked={approve} onChange={(e) => check(e.target.checked)} />
            {l(
              'मैं केवल यह संदेश सात दिन के लिए साझा करना चाहता हूँ।',
              'Share only this message with this doctor for a seven-day review. They may save a copy.',
            )}
          </label>
          <div className="st-line">
            <button disabled={!approve || busy} className="st-btn primary" onClick={() => decide('share')}>
              {l('भेजें', 'Send referral')}
            </button>
            <button disabled={busy} className="st-btn" onClick={() => decide('decline')}>
              {l('मना करें', 'Decline')}
            </button>
          </div>
        </>
      ) : (
        <small role="status">
          {info.acknowledged ? 'Accepted by receiving doctor · '+when(info.acknowledged) : info.state === 'shared'
            ? 'Sent for review'
            : info.state === 'declined'
              ? 'Declined'
              : 'Awaiting patient approval'}
        </small>
      )}
    </section>
  )
}

export function NoteBuilder({ note, edit }) {
  const [rx, write] = useState('')
  const [fields, set] = useState({})
  const parts = ['Medicine & strength', 'Dose & route', 'Frequency', 'Duration', 'Instructions']
  const line = parts
    .map((k) => fields[k]?.trim())
    .filter(Boolean)
    .join(' · ')
  const next = [rx, line].filter(Boolean).join('\n')
  return (
    <>
      <details className="care-inset">
        <summary>Note templates & dictation</summary>
        <div className="st-line">
          {[
            'Concern\n\nFindings\n\nPlan\n\nFollow-up',
            'Progress\n\nChanges since last visit\n\nNext review',
          ].map((t) => (
            <button type="button" className="st-btn" key={t} disabled={!!note} onClick={() => edit(t + '\n')}>
              {t.startsWith('Progress') ? 'Review visit' : 'Initial visit'}
            </button>
          ))}
          <Dictate onText={(text) => edit([note, text].filter(Boolean).join(' ').slice(0, 1200))} />
        </div>
      </details>
      <details className="care-inset">
        <summary>Medication instruction builder</summary>
        <div className="care-columns">
          {parts.map((key) => (
            <label key={key}>
              {key}
              <input
                value={fields[key] || ''}
                maxLength={160}
                onChange={(e) => set({ ...fields, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className="st-btn"
          disabled={!parts.slice(0, 4).every((k) => fields[k]?.trim()) || next.length > 1500}
          onClick={() => {
            write(next)
            set({})
          }}
        >
          Add line to instructions
        </button>
      </details>
      <label>
        Prescription instructions · optional, clinician authored
        <textarea name="prescription" maxLength={1500} value={rx} onChange={(e) => write(e.target.value)} />
      </label>
      {line && (
        <label className="st-check">
          <input type="checkbox" key={line} required />
          The unfinished line above will be excluded.
        </label>
      )}
    </>
  )
}

export function Rounds({ rows, clock, open }) {
  const active = rows.filter((r) => ['pending', 'accepted'].includes(r.status))
  const follow = rows
    .filter((r) => r.status === 'done' && r.followup)
    .sort((a, b) => Date.parse(a.followup) - Date.parse(b.followup))
  return (
    <>
      <Panel title="Current workload" icon={UsersRound}>
        <div className="care-stats">
          {[
            ['Open', active.length],
            ['Checked in', active.filter((r) => r.arrived && !r.called).length],
            ['Reviewed', rows.filter((r) => r.status === 'done').length],
          ].map(([name, n]) => (
            <div key={name}>
              <strong>{n}</strong>
              {name}
            </div>
          ))}
        </div>
        <small>Counts include only visits still shared with you.</small>
      </Panel>
      <Panel title="Follow-up dates" icon={CalendarCheck}>
        {!follow.length && <p>No follow-up dates in shared notes.</p>}
        {follow.map((r) => (
          <button className="st-btn" key={r.id} onClick={() => open(r)}>
            {Date.parse(r.followup) <= clock ? 'Review due' : 'Planned'} · {when(r.followup)} · {r.title}{' '}
            <ArrowUpRight size={16} />
          </button>
        ))}
        <small>
          Suggested dates are separate from confirmed bookings. A visit may expire before the follow-up date.
        </small>
      </Panel>
    </>
  )
}
