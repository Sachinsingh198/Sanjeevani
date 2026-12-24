import {Coverage} from '../staff/Operations'
import { useState } from 'react'
import { BarChart3, Download, RefreshCw, MapPin } from 'lucide-react'
import { FeedState, Panel, SearchBox } from '../staff/Workspace'
import { useFeed, csv, when } from '../staff/useStaff'
import { useLanguage } from '../context/LanguageContext'

export default function AdminSurveillanceHub({ go }) {
  const { l } = useLanguage()
  const [days, period] = useState(30)
  const [tier, priority] = useState('all')
  const [disease, category] = useState('ALL')
  const [search, find] = useState('')
  const [sort, order] = useState('priority')
  const feed = useFeed('/admin/surveillance/heatmap', { timeframe: days, tier, disease })
  const data = feed.data?.source === 'recorded' ? feed.data : null
  const timeline = data?.daily_timeline || []
  const peak = Math.max(1, ...timeline.map((d) => d.total_cases))
  const sectors = (data?.sectors || []).filter(
    (s) => s.total_cases && s.name.toLowerCase().includes(search.trim().toLowerCase()),
  )
  if (sort === 'volume') sectors.sort((a, b) => b.total_cases - a.total_cases)
  if (sort === 'name') sectors.sort((a, b) => a.name.localeCompare(b.name))
  const maxVolume = Math.max(1, ...sectors.map((s) => s.total_cases))
  const download = () =>
    csv('village-reports', [
      ['Village', 'Total', 'Visits', 'Chat records', 'Red', 'Yellow', 'Green', 'Other'],
      ...sectors.map((r) => [
        r.name,
        r.total_cases,
        r.field,
        r.chat,
        r.tier_counts.red,
        r.tier_counts.yellow,
        r.tier_counts.green,
        r.tier_counts.unknown,
      ]),
    ])
  return (
    <>
      <Panel
        title={l('ज़िला रिपोर्ट', 'District reports')}
        icon={BarChart3}
        aside={
          <button className="st-btn" disabled={feed.busy} onClick={feed.reload}>
            <RefreshCw />
            {l('ताज़ा करें', 'Refresh')}
          </button>
        }
      >
        <div className="st-filters">
          <label>
            {l('अवधि', 'Period')}
            <select value={days} onChange={(e) => period(+e.target.value)}>
              {[7, 14, 30, 90].map((d) => (
                <option value={d} key={d}>
                  {d} {l('दिन', 'days')}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l('प्राथमिकता', 'Priority')}
            <select value={tier} onChange={(e) => priority(e.target.value)}>
              {['all', 'red', 'yellow', 'green', 'unknown'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            {l('शब्द समूह', 'Keyword group')}
            <select value={disease} onChange={(e) => category(e.target.value)}>
              <option value="ALL">{l('सभी', 'All groups')}</option>
              {data?.taxonomy.map((t) => (
                <option key={t.code} value={t.code}>
                  {l(t.name_hi, t.name_en)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <FeedState feed={feed} />
        {!feed.busy && !feed.error && !data && (
          <p role="alert">Recorded report data unavailable. Check the API version.</p>
        )}
        {data && (
          <>
            <div className="st-line">
              <strong>
                {data.field} {l('सिंक हुए दौरे', 'synced visits')}
              </strong>{' '}
              +{' '}
              <strong>
                {data.chat} {l('चैट रिकॉर्ड', 'chat records')}
              </strong>
              <span className="st-tag red">
                {data.total_red_cases} {l('लाल', 'red')}
              </span>
            </div>
            <small>
              {l(
                'रिकॉर्ड की गिनती है। एक व्यक्ति के कई रिकॉर्ड हो सकते हैं। शब्द समूह निदान नहीं हैं।',
                'Counts include repeat reports. Keyword matches cannot confirm a diagnosis or an outbreak.',
              )}{' '}
              · UTC · {when(data.generated_at)}
            </small>
            {!!data.total_district_cases && (
              <>
                <div className="st-chart" aria-label="Daily report totals">
                  {timeline.map((d) => (
                    <div key={d.date} title={d.date + ' · ' + d.total_cases}>
                      <i style={{ height: (100 * d.field) / peak + '%' }} />
                      <b style={{ height: (100 * d.chat) / peak + '%' }} />
                    </div>
                  ))}
                </div>
                <div className="st-between">
                  <small>{timeline[0]?.date}</small>
                  <small>● Visits · ◆ Chat</small>
                  <small>{timeline.at(-1)?.date}</small>
                </div>
                <details>
                  <summary>{l('दैनिक गिनती', 'Daily totals')}</summary>
                  {timeline.map((d) => (
                    <p className="st-between" key={d.date}>
                      {d.date}
                      <span>
                        {d.field} visits · {d.chat} chat · {d.red} red
                      </span>
                    </p>
                  ))}
                </details>
                <details>
                  <summary>{l('शब्द समूह', 'Keyword breakdown')}</summary>
                  {data.disease_distribution.map((d) => (
                    <p key={d.code} className="st-between">
                      {d.name}
                      <b>
                        {d.count} · {d.percentage}%
                      </b>
                    </p>
                  ))}
                </details>
              </>
            )}
          </>
        )}
      </Panel>
      {data&&<Coverage data={data} go={go}/>}
      {data && (
        <Panel
          icon={MapPin}
          title={l('गाँव के अनुसार', 'Village activity')}
          aside={
            <button className="st-btn" disabled={!sectors.length} onClick={download}>
              <Download /> CSV
            </button>
          }
        >
          <div className="st-filters">
            <SearchBox label={l('गाँव खोजें', 'Search villages')} value={search} set={find} />
            <select aria-label="Sort villages" value={sort} onChange={(e) => order(e.target.value)}>
              <option value="priority">Red reports first</option>
              <option value="volume">Most reports</option>
              <option value="name">A – Z</option>
            </select>
          </div>
          {!sectors.length && (
            <p className="st-empty">{l('कोई रिपोर्ट नहीं।', 'No reports for this selection.')}</p>
          )}
          {sectors.map((s) => (
            <article key={s.name} className="st-item">
              <div className="st-between">
                <strong>{s.name}</strong>
                <b>{s.total_cases}</b>
              </div>
              <div className="st-bar" style={{ width: (100 * s.total_cases) / maxVolume + '%' }}>
                {['red', 'yellow', 'green', 'unknown'].map((k) => (
                  <i key={k} className={k} style={{ flex: s.tier_counts[k] }} />
                ))}
              </div>
              <small>
                {Object.entries(s.tier_counts)
                  .map(([k, v]) => v + ' ' + k)
                  .join(' · ')}
              </small>
              {s.name !== 'Unassigned' && (
                <div className="st-line">
                  <button className="st-btn" onClick={() => go('alerts', { village: s.name })}>
                    {l('फ़ील्ड अनुरोध', 'Request a visit')}
                  </button>
                  <button className="st-btn" onClick={() => go('broadcast', { village: s.name })}>
                    {l('सूचना बनाएँ', 'Draft notice')}
                  </button>
                </div>
              )}
            </article>
          ))}
        </Panel>
      )}
    </>
  )
}
