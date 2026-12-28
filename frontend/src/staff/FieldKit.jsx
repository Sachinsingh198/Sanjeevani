import { useState } from 'react'
import { Boxes, ClipboardCheck, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useJournal } from '../journey/JournalProvider'
import { VillageMap } from '../journey/FieldTools'
import { Panel } from './Workspace'
import { useDirectory } from '../journey/useDirectory'
import { suggestedOrder, applyOrder, planAccess } from './route'
import { csv, when } from './useStaff'
import { today } from './visits'
import { useLanguage } from '../context/LanguageContext'

export function LocalRoute({ stops, change, saving }) {
  const { data, save, protected: secured } = useJournal()
  const homes = data.households || []
  const points = (data.mapPoints || []).filter((p) => homes.some((h) => h.code === p.code))
  const [directory,source] = useDirectory()
  const access = planAccess(stops,points,data.encounters||[],directory)
  const blocked = access.some(a=>a.blocked)
  const ordered = suggestedOrder(stops, points,access)
  const [house, choose] = useState('')
  if (!homes.length) return null
  return (
    <details className="care-inset">
      <summary>
        <MapPin size={15} /> Household map & stop order
      </summary>
      {!secured ? (
        <Link className="st-btn" to="/care/settings">
          Protect the journal to use private map pins
        </Link>
      ) : (
        <>
          <p>
            Use a nearby meeting point with permission. Coordinates stay in this protected diary. Use codes
            only.
          </p>
          <form
            className="st-grid"
            onSubmit={async (e) => {
              e.preventDefault()
              const fields = new FormData(e.currentTarget)
              const point = { code: house, terrain:fields.get('terrain'), lat: Number(fields.get('lat')), lng: Number(fields.get('lng')) }
              if (
                await save((d) => ({
                  ...d,
                  mapPoints: [...(d.mapPoints || []).filter((p) => p.code !== house), point],
                }))
              )
                choose('')
            }}
          >
            <label>
              Map household
              <select required value={house} onChange={(e) => choose(e.target.value)}>
                <option value="">Choose a code</option>
                {homes.map((h) => (
                  <option key={h.code}>{h.code}</option>
                ))}
              </select>
            </label>
            {house && (
              <div className="care-columns" key={house}>
                <label>Terrain and access<select name="terrain" defaultValue={points.find(p=>p.code===house)?.terrain || 'normal'}>
                  <option value="normal">Regular</option>
                  <option value="steep">Steep or difficult</option>
                  <option value="blocked">Inaccessible</option>
                </select></label>
                {[
                  ['lat', 'Latitude', 90],
                  ['lng', 'Longitude', 180],
                ].map(([key, label, n]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      required
                      name={key}
                      step="any"
                      min={-n}
                      max={n}
                      defaultValue={points.find((p) => p.code === house)?.[key]}
                    />
                  </label>
                ))}
              </div>
            )}
            <button className="st-btn" disabled={!house}>
              Save map pin
            </button>
            {house && points.some((p) => p.code === house) && (
              <button
                className="st-btn"
                type="button"
                onClick={() =>
                  save((d) => ({ ...d, mapPoints: d.mapPoints.filter((p) => p.code !== house) }))
                }
              >
                Remove pin
              </button>
            )}
          </form>
          <VillageMap rows={points.map((p) => ({ ...p, id: p.code, title: p.code }))} />
          <small>{source==='online'?'Published alerts':'Road updates unavailable or cached'} · Matched by village name. Confirm conditions before travel.</small>
          {access.filter(a=>a.priority||a.steep||a.blocked||a.warnings.length).map(a=>
            <p key={a.code} className="st-note amber">{[a.code,a.blocked&&'Access blocked',a.priority&&'Follow-up due',
              a.steep&&'Difficult terrain',...a.warnings.map(r=>r.title+' · '+r.detail)].filter(Boolean).join(' · ')}</p>)}
          {blocked ? <strong>Review inaccessible stops before planning a route.</strong> : !ordered ? (
            <small>Pin all remaining stops for a suggestion. A minimum of three stops is needed.</small>
          ) : (
            <>
              <p>
                The first stop stays fixed. Due follow-ups come next. Difficult terrain and road advisories
                each double the distance used for ordering. Confirm access locally before using this order.
              </p>
              <b>{ordered.map((s) => s.code).join(' → ')}</b>
              <button
                className="st-btn"
                disabled={saving || source==='loading'}
                onClick={() => change((all) => applyOrder(all, stops, ordered))}
              >
                Use suggested order
              </button>
            </>
          )}
        </>
      )}
    </details>
  )
}

export default function FieldKit() {
  const { data, save } = useJournal()
  const { l } = useLanguage()
  const [month, pick] = useState(() => today().slice(0, 7))
  const stock = data.supplies || []
  const visits = data.encounters || []
  const monthly = visits.filter((v) => String(v.createdAt || v.synced_at).startsWith(month))
  const urgent = visits.filter((v) => v.tier?.toLowerCase() === 'red' || data.transfers?.[v.id])
  const stages = [
    'Review needed',
    'Referred',
    'Transport arranged',
    'Arrival confirmed',
    'Follow-up complete',
  ]
  const adjust = (id, amount) =>
    save((d) => ({
      ...d,
      supplies: d.supplies.map((s) =>
        s.id !== id || s.count + amount < 0
          ? s
          : { ...s, count: s.count + amount, at: new Date().toISOString() },
      ),
    }))
  return (
    <>
      <Panel title={l('मासिक कार्य', 'Monthly field report')} icon={ClipboardCheck}>
        <label>
          Reporting month
          <input
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) pick(e.target.value)
            }}
          />
        </label>
        <div className="care-stats">
          {[
            ['Visits', monthly.length],
            ['Synced', monthly.filter((v) => v.synced).length],
            ['Followed up', monthly.filter((v) => v.followedUp).length],
          ].map(([title, n]) => (
            <div key={title}>
              <strong>{n}</strong>
              {title}
            </div>
          ))}
        </div>
        <button
          className="st-btn"
          onClick={() =>
            csv('field-' + month, [
              ['Month', 'Visits', 'Synced', 'Followed up'],
              [
                month,
                monthly.length,
                monthly.filter((v) => v.synced).length,
                monthly.filter((v) => v.followedUp).length,
              ],
            ])
          }
        >
          Export counts
        </button>
        <p>Includes only visits in this diary. Stock and transfer logs stay on this device.</p>
      </Panel>
      <Panel title={l('रेफ़रल स्थिति', 'Urgent referrals')} icon={ClipboardCheck}>
        <p>
          Record confirmed updates manually. Logging a transfer does not send an alert or arrange transport.
        </p>
        {!urgent.length && <p>No urgent visits in this diary.</p>}
        {urgent.map((v) => (
          <label key={v.id} className="st-item">
            {v.name} · {when(v.createdAt)}
            <select
              value={data.transfers?.[v.id]?.stage || stages[0]}
              onChange={(e) => {
                const item = { stage: e.target.value, at: new Date().toISOString() }
                save((d) => ({ ...d, transfers: { ...d.transfers, [v.id]: item } }))
              }}
            >
              {stages.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <small>Last update · {when(data.transfers?.[v.id]?.at)}</small>
          </label>
        ))}
      </Panel>
      <Panel title={l('सामग्री', 'Field supplies')} icon={Boxes}>
        <form
          className="st-grid"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            const values = new FormData(form)
            const item = {
              id: crypto.randomUUID(),
              name: values.get('item').trim(),
              count: Number(values.get('count')),
              low: Number(values.get('low')),
              at: new Date().toISOString(),
            }
            if (item.name && (await save((d) => ({ ...d, supplies: [item, ...(d.supplies || [])] }))))
              form.reset()
          }}
        >
          <label>
            Supply and unit
            <input name="item" required maxLength={80} />
          </label>
          <label>
            On hand
            <input name="count" type="number" min="0" max="100000" required />
          </label>
          <label>
            Low stock at
            <input name="low" type="number" min="0" max="100000" required />
          </label>
          <button className="st-btn primary">Add supply</button>
        </form>
        {stock.map((s) => (
          <div key={s.id} className="st-item">
            <strong>
              {s.name} · {s.count}
            </strong>{' '}
            {s.count <= s.low && <mark>Restock</mark>}
            <small> · {when(s.at)}</small>
            <div className="st-line">
              <button disabled={!s.count} className="st-btn" onClick={() => adjust(s.id, -1)}>
                Use one
              </button>
              <button className="st-btn" onClick={() => adjust(s.id, 1)}>
                Receive one
              </button>
              <button
                className="st-btn"
                onClick={() =>
                  confirm('Remove this supply from the diary?') &&
                  save((d) => ({ ...d, supplies: d.supplies.filter((x) => x.id !== s.id) }))
                }
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </Panel>
    </>
  )
}
