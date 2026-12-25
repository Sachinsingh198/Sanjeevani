import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Link } from 'react-router-dom'
import { staffPost } from '../api/authClient'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useFeed, list, when, message } from '../staff/useStaff'
import toast from 'react-hot-toast'

// eslint-disable-next-line react-refresh/only-export-components
export function useAction() {
  const [busy, wait] = useState(false)
  async function send(path, body, ok) {
    if (busy) return
    wait(true)
    try {
      const result = await staffPost(path, body)
      await ok?.(result)
    } catch (err) {
      toast.error(message(err, 'Could not confirm. Refresh before retrying.'))
    } finally {
      wait(false)
    }
  }
  return { busy, send }
}
export function Draft({ source, planning = false, apply }) {
  const { l, lang } = useLanguage()
  const [text, edit] = useState(source)
  const [locale, language] = useState(lang === 'en' ? 'en' : 'hi')
  const [result, set] = useState('')
  const { busy, send } = useAction()
  return (
    <details className="cx-draft">
      <summary>
        {l('AI ड्राफ़्ट', 'AI draft')} ·{' '}
        {planning ? l('परिवार की योजना', 'Family plan') : l('सारांश', 'Summary')}
      </summary>
      <label>
        {l(
          'पहचान हटाएँ। केवल यह पाठ AI सेवा को भेजें।',
          'Remove identifiers. Send only the text below to the AI provider with permission.',
        )}
        <textarea
          maxLength={2000}
          value={text}
          onChange={(e) => {
            edit(e.target.value)
            set('')
          }}
        />
      </label>
      <label>
        {l('ड्राफ़्ट की भाषा', 'Draft language')}
        <select
          value={locale}
          onChange={(e) => {
            language(e.target.value)
            set('')
          }}
        >
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
        </select>
      </label>
      <button
        type="button"
        className="st-btn"
        disabled={busy || !text.trim()}
        onClick={() =>
          send('/clinic/draft', { text, language: locale, planning, consent: true }, (r) => set(r.draft))
        }
      >
        {busy ? '…' : l('भेजें और ड्राफ़्ट बनाएँ', 'Send and draft')}
      </button>
      {result && (
        <>
          <p>{result}</p>
          <small>{l('मूल जानकारी से जाँचें।', 'Check every detail against the original.')}</small>
          {apply && (
            <button type="button" className="st-btn" onClick={() => apply(result)}>
              {l('समीक्षा के लिए कॉपी करें', 'Copy for review')}
            </button>
          )}
        </>
      )}
    </details>
  )
}
export function OnlinePass({ text }) {
  const { l } = useLanguage()
  const { busy, send } = useAction()
  const [summary, review] = useState(text)
  const origin = window.Capacitor?.isNativePlatform?.()
    ? import.meta.env.VITE_SHARE_ORIGIN || 'https://sanjeevani-weld.vercel.app'
    : location.origin
  const [pass, show] = useState(null)
  useEffect(() => {
    if (!pass) return
    const hide = () => show(null)
    const timeout = setTimeout(hide, Math.max(0, Date.parse(pass.expires) - Date.now()))
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [pass])
  return (
    <details className="jr-card">
      <summary>{l('एक बार इस्तेमाल का पास', 'One-use clinician pass')}</summary>
      <p>
        {l(
          'सिर्फ़ चुने हुए फ़ील्ड साझा होंगे।',
          'Only your selected fields are uploaded. The first verified clinician to open the code can read them once. Copies cannot be recalled.',
        )}
      </p>
      {!pass && <Draft source={text} apply={review} />}
      <label>
        {l('साझा करने से पहले जाँचें', 'Review the exact summary before sharing')}
        <textarea
          maxLength={2000}
          value={summary}
          disabled={!!pass}
          onChange={(e) => review(e.target.value)}
        />
      </label>
      {pass ? (
        <>
          <div className="sj-local-qr">
            <QRCodeSVG size={230} marginSize={4} value={origin + '/doctor#pass=' + pass.token} />
          </div>
          <p>
            {l('समाप्ति', 'Expires')} · {when(pass.expires)}
          </p>
          <button type="button" onClick={() => show(null)}>
            {l('छिपाएँ', 'Hide')}
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(
              '/clinic/passes',
              { summary, minutes: +e.currentTarget.elements.minutes.value, consent: true },
              show,
            )
          }}
        >
          <label>
            {l('मिनट', 'Minutes')}
            <select name="minutes">
              {[5, 10, 30].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <button disabled={busy} type="submit">
            {l('स्वीकृति देकर पास बनाएँ', 'Approve and create pass')}
          </button>
        </form>
      )}
      <Link to="/access">{l('पास रद्द करें या इतिहास देखें', 'Revoke or see access history')}</Link>
    </details>
  )
}
export function Access() {
  const { logout } = useAuth()
  const history = useFeed('/clinic/history', {}, 30000)
  const sessions = useFeed('/devices')
  const { busy, send } = useAction()
  const [uri, set] = useState('')
  const enabled = sessions.data?.enabled
  const required = sessions.data?.required
  const { l } = useLanguage()
  return (
    <main className="journey jr-narrow">
      <h1>{l('गोपनीयता और डिवाइस', 'Privacy & devices')}</h1>
      {sessions.data?.warning && (
        <p className="jr-note" role="alert">
          Several failed password attempts in the last 15 minutes. Review signed-in devices.
        </p>
      )}
      {required && !enabled && (
        <p className="jr-note" role="alert">
          Two-step sign-in is required. Set up your authenticator below. If you signed up with Google, first
          set a password through Forgot password.
        </p>
      )}
      {!(required && !enabled) && (
        <section className="jr-card">
          <h2>{l('पास का इतिहास', 'Passport access')}</h2>
          <small>Account-wide · views retained for 30 days</small>
          {history.error ? (
            <button onClick={history.reload}>Retry</button>
          ) : (
            !history.busy && !list(history).length && <p>No active passes or recent views.</p>
          )}
          {list(history).map((r) => (
            <div key={r.id}>
              {r.viewer ? (
                <>
                  Opened by {r.viewer} · {when(r.at)}
                </>
              ) : (
                <>
                  Active until {when(r.expires)}{' '}
                  <button
                    disabled={busy}
                    onClick={() => send('/clinic/passes/' + r.id + '/revoke', {}, history.reload)}
                  >
                    Revoke
                  </button>
                </>
              )}
            </div>
          ))}
          <Link to="/care/passport">Create a pass</Link>
        </section>
      )}
      <section className="jr-card">
        <h2>Signed-in devices</h2>
        {sessions.error && <button onClick={sessions.reload}>Retry</button>}
        {sessions.data?.devices?.map((s) => (
          <article key={s.id}>
            <strong>
              {s.current ? 'This device' : 'Other session'} · {when(s.seen)}
            </strong>
            <p style={{ overflowWrap: 'anywhere' }}>{s.agent}</p>
            {!s.current && (
              <button
                disabled={busy}
                onClick={() => send('/devices/' + s.id + '/revoke', {}, sessions.reload)}
              >
                Sign out this device
              </button>
            )}
          </article>
        ))}
        <button
          disabled={busy}
          onClick={() =>
            send('/auth/logout', {}, () => {
              logout()
            })
          }
        >
          Sign out everywhere
        </button>
        <Link to="/care/settings">Encrypt this journal</Link>
      </section>
      {sessions.data && (
        <section className="jr-card">
          <h2>Two-step sign-in · {enabled ? 'On' : 'Off'}</h2>
          <p>
            Requires a password and an authenticator app. Keep an independent backup of your authenticator.
            You will need a fresh code after signing in again.
          </p>
          {enabled && required ? (
            <p>Two-step sign-in is mandatory for this account.</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                const action = enabled ? 'disable' : uri ? 'confirm' : 'start'
                send('/devices/factor/' + action, Object.fromEntries(new FormData(form)), (r) => {
                  if (r.uri) set(r.uri)
                  else {
                    form.reset()
                    logout()
                    location.assign('/login')
                  }
                })
              }}
            >
              {uri && (
                <div className="sj-local-qr">
                  <QRCodeSVG size={228} marginSize={4} value={uri} />
                </div>
              )}
              <label>
                Current password
                <input name="password" type="password" required autoComplete="current-password" />
              </label>
              {(uri || enabled) && (
                <label>
                  Authenticator code
                  <input name="code" required pattern="[0-9]{6}" inputMode="numeric" />
                </label>
              )}
              <button disabled={busy}>
                {enabled ? 'Disable and sign out' : uri ? 'Enable and sign out' : 'Set up authenticator'}
              </button>
            </form>
          )}
        </section>
      )}
    </main>
  )
}
