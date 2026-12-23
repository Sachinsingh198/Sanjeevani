import { useState } from 'react'
import { Settings, Activity, RefreshCw } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import {
  updateSystemConfig,
  resetSystemConfig,
  testLlmLatency,
  purgeSystemCache,
  reindexKnowledgeStore,
} from '../api/authClient'
import { Panel, FeedState } from '../staff/Workspace'
import { useFeed, message } from '../staff/useStaff'

const fields = [
  ['primary_llm_provider', 'Provider', ['groq', 'gemini', 'sarvam']],
  ['groq_model', 'Groq model'],
  ['gemini_model', 'Gemini model'],
  ['sarvam_model', 'Sarvam model'],
  ['temperature', 'Temperature', [0, 2, 0.01]],
  ['max_tokens', 'Maximum tokens', [1, 32768, 1]],
]
const preferences = [
  ['primary_voice_provider', 'Voice provider', ['bhashini', 'sarvam']],
  ['preferred_speaker_gender', 'Speaker', ['male', 'female']],
  ['tts_speed', 'Speech rate', [0.5, 2, 0.05]],
  ['dialect_assistance', 'Dialect assistance', 'check'],
  ['max_triage_turns', 'Turn limit', [1, 20, 1]],
  ['auto_dispatch_sos', 'Automatic SOS preference', 'check'],
  ['offline_sync_mode', 'Offline sync preference', 'check'],
  ['enable_rate_limiting', 'Rate limit preference', 'check'],
  ['custom_system_prompt', 'Prompt', 'text'],
  ['safety_disclaimer_text', 'Disclaimer', 'text'],
  ['emergency_keywords', 'Keywords, one per line', 'text'],
]
export default function AdminSystemConfigPanel() {
  const { l } = useLanguage()
  const config = useFeed('/admin/config')
  const [changes, edit] = useState({})
  const [confirm, ask] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, report] = useState('')
  const saved = config.data?.config
  const keys = Object.keys(changes)
  const actions = {
    save: () => updateSystemConfig(changes),
    reset: resetSystemConfig,
    ping: testLlmLatency,
    cache: purgeSystemCache,
    store: reindexKnowledgeStore,
  }
  async function perform(key) {
    setBusy(true)
    report('')
    try {
      const result = await actions[key]()
      if (!result?.success) throw Error(result?.message || 'Operation unavailable')
      if (['save', 'reset'].includes(key)) {
        if (!result.config) throw Error('Settings were not confirmed.')
        edit({})
        await config.reload()
      }
      report(
        key === 'ping'
          ? 'Response time · ' + result.latency_ms + ' ms'
          : key === 'save'
            ? l('सहेजा गया', 'Settings saved')
            : result.message,
      )
    } catch (e) {
      report(message(e, e.message || 'Unable to complete action'))
    } finally {
      setBusy(false)
      ask('')
    }
  }
  function control([key, label, kind]) {
    if (!(key in saved)) return null
    const value = changes[key] ?? saved[key]
    const change = (v) => {
      edit((old) => {
        const next = { ...old, [key]: v }
        if (JSON.stringify(v) === JSON.stringify(saved[key])) delete next[key]
        return next
      })
      ask('')
      report('')
    }
    if (kind === 'check')
      return (
        <label key={key} className="st-check">
          <input type="checkbox" checked={!!value} onChange={(e) => change(e.target.checked)} />
          {label}
        </label>
      )
    return (
      <label key={key}>
        {label}
        {kind === 'text' ? (
          <textarea
            rows={4}
            value={Array.isArray(value) ? value.join('\n') : value}
            onChange={(e) =>
              change(key === 'emergency_keywords' ? e.target.value.split('\n') : e.target.value)
            }
          />
        ) : !kind ? (
          <input required value={value} onChange={(e) => change(e.target.value)} />
        ) : typeof kind[0] === 'number' ? (
          <input
            required
            type="number"
            min={kind[0]}
            max={kind[1]}
            step={kind[2]}
            value={value}
            onChange={(e) => change(e.target.value === '' ? '' : +e.target.value)}
          />
        ) : (
          <select value={value} onChange={(e) => change(e.target.value)}>
            {[...new Set([...kind, value])].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        )}
      </label>
    )
  }
  return (
    <>
      <Panel title={l('सिस्टम सेटिंग', 'System settings')} icon={Settings}>
        <FeedState feed={config} />
        {saved && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              ask('save')
            }}
          >
            <fieldset className="st-stack" disabled={busy}>
              <div className="st-grid">{fields.map(control)}</div>
              <details>
                <summary>{l('अन्य प्राथमिकताएँ', 'Stored preferences')}</summary>
                <p>
                  These values are saved for compatible clients. Operational safeguards remain governed by the
                  running services.
                </p>
                <div className="st-grid">{preferences.map(control)}</div>
              </details>
              <div className="st-line">
                <button className="st-btn primary" disabled={!keys.length}>
                  {l('बदलाव देखें', 'Review changes')} ({keys.length})
                </button>
                <button
                  className="st-btn"
                  type="button"
                  onClick={() => {
                    edit({})
                    ask('')
                  }}
                  disabled={!keys.length}
                >
                  Discard
                </button>
                <button type="button" className="st-btn danger" onClick={() => ask('reset')}>
                  Reset defaults
                </button>
              </div>
            </fieldset>
          </form>
        )}
        {!config.busy && !config.error && !saved && (
          <button className="st-btn" onClick={config.reload}>
            <RefreshCw />
            Retry settings
          </button>
        )}
      </Panel>
      <Panel icon={Activity} title={l('सेवा जाँच', 'Service checks')}>
        <div className="st-line">
          <button className="st-btn" disabled={busy} onClick={() => perform('ping')}>
            Test AI response
          </button>
          <button className="st-btn" disabled={busy} onClick={() => perform('store')}>
            Check knowledge store
          </button>
          <button className="st-btn danger" disabled={busy} onClick={() => ask('cache')}>
            Clear audio cache
          </button>
        </div>
      </Panel>
      {confirm && (
        <div className="st-card st-panel">
          <strong>
            {confirm === 'reset'
              ? 'Restore all defaults and discard changes?'
              : confirm === 'cache'
                ? 'Remove cached audio files?'
                : 'Save these changes?'}
          </strong>
          {confirm === 'save' &&
            keys.map((k) => (
              <p key={k}>
                {k.replaceAll('_', ' ')} · {String(saved[k])} → {String(changes[k])}
              </p>
            ))}
          <div className="st-line">
            <button className="st-btn primary" disabled={busy} onClick={() => perform(confirm)}>
              {l('पुष्टि करें', 'Confirm')}
            </button>
            <button className="st-btn" disabled={busy} onClick={() => ask('')}>
              {l('रद्द करें', 'Cancel')}
            </button>
          </div>
        </div>
      )}
      {(feedback || busy) && (
        <p className="st-note" role="status">
          {busy ? l('प्रतीक्षा करें…', 'Working…') : feedback}
        </p>
      )}
    </>
  )
}
