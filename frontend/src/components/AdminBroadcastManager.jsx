import { useState } from 'react'
import { Megaphone, Send, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { publishBroadcast, deactivateBroadcast } from '../api/authClient'
import { useLanguage } from '../context/LanguageContext'
import { Panel, FeedState, SearchBox } from '../staff/Workspace'
import { useFeed, list, message, when } from '../staff/useStaff'

const blank = { title: '', message: '', severity: 'info', target_village: 'all', disease_tag: '' }
export default function AdminBroadcastManager({ village }) {
  const { l } = useLanguage()
  const history = useFeed('/admin/broadcast/history')
  const [draft, set] = useState({ ...blank, target_village: village || 'all' })
  const [search, find] = useState('')
  const [confirm, review] = useState(null)
  const [busy, wait] = useState(false)
  const rows = list(history).filter((r) =>
    [r.title, r.target_village, r.message].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  )
  function change(key) {
    return {
      value: draft[key],
      onChange: (e) => {
        review(null)
        set({ ...draft, [key]: e.target.value })
      },
    }
  }
  async function send() {
    if (busy || !confirm) return
    wait(true)
    try {
      const response =
        confirm === 'publish' ? await publishBroadcast(draft) : await deactivateBroadcast(confirm)
      if (!response?.success) throw Error()
      if (confirm === 'publish') set(blank)
      toast.success(
        confirm === 'publish' ? l('सूचना प्रकाशित', 'Notice published') : l('सूचना हटाई', 'Notice withdrawn'),
      )
      review(null)
      find('')
      await history.reload()
    } catch (e) {
      toast.error(message(e, 'Could not confirm. Refresh the notice list before retrying.'))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <Panel icon={Megaphone} title={l('नई सूचना', 'New notice')}>
        <form
          className="st-grid"
          onSubmit={(e) => {
            e.preventDefault()
            review('publish')
          }}
        >
          <label>
            {l('शीर्षक', 'Title')}
            <input required maxLength={200} {...change('title')} />
          </label>
          <label>
            {l('गाँव या all', 'Village or all')}
            <input required maxLength={150} {...change('target_village')} />
          </label>
          <label>
            {l('प्रकार', 'Severity')}
            <select {...change('severity')}>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="emergency">Emergency</option>
            </select>
          </label>
          <label>
            {l('विषय (वैकल्पिक)', 'Topic (optional)')}
            <input maxLength={80} {...change('disease_tag')} />
          </label>
          <label className="st-full">
            {l('संदेश', 'Message')}
            <textarea required maxLength={1800} rows={4} {...change('message')} />
          </label>
          <small className="st-full">
            {l(
              'सूचना सार्वजनिक है। निजी जानकारी न डालें।',
              'Notices are public. Leave out personal details. The app shows the newest matching notice.',
            )}
          </small>
          {confirm !== 'publish' && (
            <button
              className="st-btn primary"
              disabled={busy || !draft.title.trim() || !draft.message.trim() || !draft.target_village.trim()}
            >
              {l('पूर्वावलोकन', 'Preview notice')}
            </button>
          )}
        </form>
        {confirm === 'publish' && (
          <div className="st-item">
            <strong>{draft.title}</strong>
            <small>
              {draft.target_village} · {draft.severity}
            </small>
            <p>{draft.message}</p>
            <div className="st-line">
              <button className="st-btn primary" disabled={busy} onClick={send}>
                <Send />
                {l('प्रकाशित करें', 'Publish notice')}
              </button>
              <button className="st-btn" disabled={busy} onClick={() => review(null)}>
                {l('बदलें', 'Edit')}
              </button>
            </div>
          </div>
        )}
      </Panel>
      <Panel
        title={l('पिछली सूचनाएँ', 'Recent notices')}
        aside={
          <button className="st-btn" onClick={history.reload}>
            <RefreshCw />
            {l('ताज़ा करें', 'Refresh')}
          </button>
        }
      >
        <SearchBox label={l('सूचना खोजें', 'Search notices')} value={search} set={find} />
        <FeedState feed={history} empty={!rows.length}>
          {l('कोई सूचना नहीं।', 'No matching notices.')}
        </FeedState>
        {rows.map((r) => (
          <article className="st-item" key={r.id}>
            <div className="st-between">
              <strong>{r.title}</strong>
              <span className="st-tag">
                {r.is_active ? l('सक्रिय', 'Active') : l('वापस ली गई', 'Withdrawn')}
              </span>
            </div>
            <small>
              {r.target_village} · {r.severity} · {when(r.created_at)}
            </small>
            <p>{r.message}</p>
            <div className="st-line">
              <button
                className="st-btn"
                disabled={busy}
                onClick={() => {
                  set(Object.fromEntries(Object.keys(blank).map((k) => [k, r[k] || blank[k]])))
                  review(null)
                  window.scrollTo(0, 0)
                }}
              >
                {l('प्रारूप में लें', 'Reuse as draft')}
              </button>
              {r.is_active && (
                <button
                  className="st-btn danger"
                  disabled={busy}
                  onClick={() => (confirm === r.id ? send() : review(r.id))}
                >
                  {confirm === r.id ? l('हटाना पक्का करें', 'Confirm withdrawal') : l('वापस लें', 'Withdraw')}
                </button>
              )}
              {confirm === r.id && (
                <button className="st-btn" disabled={busy} onClick={() => review(null)}>
                  {l('रद्द करें', 'Cancel')}
                </button>
              )}
            </div>
          </article>
        ))}
      </Panel>
    </>
  )
}
