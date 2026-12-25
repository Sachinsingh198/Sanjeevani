import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Clock, FileCheck2, RefreshCw, Stethoscope, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { Panel, FeedState, SearchBox } from '../staff/Workspace'
import { useFeed, when, list, message } from '../staff/useStaff'
import { useAction } from './Sharing'
import './doctor-access.css'
import { CredentialCheck } from './VisitDesk'

function fields(l) {
  return [
    ['full_name', l('पंजीकृत नाम', 'Full name on register'), 2, 120],
    ['qualification', l('चिकित्सा योग्यता', 'Medical qualification'), 2, 100],
    ['council', l('पंजीकरण परिषद', 'Issuing medical council'), 3, 120],
    ['registration', l('पंजीकरण संख्या', 'Registration number'), 2, 60],
    ['facility', l('क्लिनिक या अस्पताल', 'Clinic or hospital'), 2, 120],
  ]
}

function statuses(l) {
  return {
    pending: l('समीक्षा बाकी', 'Pending'),
    approved: l('स्वीकृत', 'Approved'),
    rejected: l('अस्वीकृत', 'Rejected'),
    revoked: l('अनुमति वापस ली गई', 'Revoked'),
  }
}

function Details({ row }) {
  const { l } = useLanguage()
  return (
    <dl className="dr-details">
      {fields(l).map(
        ([key, label]) =>
          row[key] && (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{row[key]}</dd>
            </div>
          ),
      )}
      {row.submitted && (
        <div>
          <dt>{l('आवेदन की तारीख', 'Submitted')}</dt>
          <dd>{when(row.submitted)}</dd>
        </div>
      )}
    </dl>
  )
}

function Reload({ feed }) {
  const { l } = useLanguage()
  return (
    <button type="button" className="st-btn" disabled={feed.busy} onClick={feed.reload}>
      <RefreshCw />
      {l('ताज़ा करें', 'Refresh')}
    </button>
  )
}

export function DoctorApplication({ reload }) {
  const { user } = useAuth()
  const { l } = useLanguage()
  const feed = useFeed('/clinic/application', {}, 30000)
  const { busy, send } = useAction()
  const row = feed.data
  const pending = row?.status === 'pending'
  const approved = row?.status === 'approved'
  if (feed.error?.response?.status === 403)
    return (
      <Panel title={l('व्यक्तिगत खाता आवश्यक है', 'Individual account required')}>
        <p>{message(feed.error, 'Use a personal account.')}</p>
      </Panel>
    )
  if (!row) return <FeedState feed={feed} />
  function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(fields(l).map(([key]) => [key, form.get(key).trim()]))
    send('/clinic/application', { ...body, consent: true }, async () => {
      toast.success(l('आवेदन भेज दिया गया', 'Application submitted'))
      await feed.reload()
    })
  }
  return (
    <>
      <div className="dr-steps">
        <div>
          <BadgeCheck />
          {l('खाता', 'Account')}
        </div>
        <div className={pending || approved ? '' : 'current'}>
          <FileCheck2 />
          {l('पंजीकरण', 'Credentials')}
        </div>
        <div className={pending ? 'current' : approved ? '' : 'later'}>
          <ShieldCheck />
          {l('सत्यापन', 'Review')}
        </div>
      </div>
      <Panel
        title={
          approved
            ? l('स्वीकृत', 'Approved')
            : pending
              ? l('समीक्षा जारी है', 'Awaiting review')
              : l('सत्यापन आवश्यक है', 'Verification required')
        }
        icon={pending ? Clock : Stethoscope}
        aside={<Reload feed={feed} />}
      >
        <FeedState feed={feed} />
        {approved ? (
          <button className="st-btn primary" onClick={reload}>
            {l('चिकित्सक कक्ष खोलें', 'Open workspace')}
          </button>
        ) : pending ? (
          <>
            <p>
              {l(
                'प्रशासक आपकी पहचान और पंजीकरण की जाँच करेंगे। स्थिति देखने के लिए यहीं लौटें।',
                'An administrator will check your identity and registration. Return here to check your status.',
              )}
            </p>
            <Details row={row} />
          </>
        ) : (
          <>
            {row.feedback && (
              <div className="st-item" role="status">
                <strong>
                  {statuses(l)[row.status]} · {when(row.reviewed)}
                </strong>
                <p>{row.feedback}</p>
              </div>
            )}
            <p>
              {l(
                'चिकित्सा परिषद में दर्ज विवरण भरें। मरीजों की जानकारी या पहचान पत्र संख्या न दें।',
                'Enter your details as they appear on the medical register. Leave out patient information and identity document numbers.',
              )}
            </p>
            <form key={row.status} className="dr-form" onSubmit={submit}>
              <div className="st-grid">
                {fields(l).map(([key, label, min, max]) => (
                  <label key={key}>
                    {label}
                    <input
                      required
                      name={key}
                      minLength={min}
                      maxLength={max}
                      defaultValue={row[key] || (key === 'full_name' ? user.name : '')}
                    />
                  </label>
                ))}
              </div>
              <label className="dr-check">
                <input type="checkbox" required />
                {l(
                  'यह मेरा पंजीकरण है। मैं जाँच और स्वीकृति के बाद नाम व क्लिनिक दिखाने की अनुमति देता हूँ।',
                  'These credentials are mine. I agree to verification and to listing my name and clinic after approval.',
                )}
              </label>
              <button className="st-btn primary" disabled={busy || !!feed.error}>
                <FileCheck2 />
                {row.feedback
                  ? l('दोबारा भेजें', 'Resubmit application')
                  : l('समीक्षा के लिए भेजें', 'Submit for review')}
              </button>
            </form>
          </>
        )}
        <Link className="st-btn" to="/journey">
          {l('मेरी देखभाल', 'My care journey')}
        </Link>
      </Panel>
    </>
  )
}

function Review({ row, reload }) {
  const { user } = useAuth()
  const { l } = useLanguage()
  const { busy, send } = useAction()
  const [action, choose] = useState('')
  const self = user.id === row.uid
  const yes = action === 'approve'
  const labels = {
    approve: l('स्वीकार करें', 'Approve'),
    reject: l('अस्वीकार करें', 'Reject'),
    revoke: l('अनुमति वापस लें', 'Revoke access'),
  }
  function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const checks = yes
      ? {
          identity_checked: form.has('identity'),
          registration_checked: form.has('registration'),
          reference: form.get('reference').trim(),
        }
      : { feedback: form.get('feedback').trim() }
    send('/clinic/applications/' + row.uid, { revision: row.revision, action, ...checks }, async () => {
      choose('')
      toast.success(l('निर्णय सहेजा गया', 'Decision recorded'))
      await reload()
    })
  }
  return (
    <article className="st-item dr-review">
      <div className="st-between">
        <strong>{row.full_name}</strong>
        <span className="st-tag">{statuses(l)[row.status]}</span>
      </div>
      <small>
        {l('खाता', 'Account')} #{row.uid} · {row.account_name}
      </small>
      <Details row={row} />
      {row.revision === 'legacy' && (
        <p>{l('पूर्व स्वीकृत खाता', 'Previously approved by server configuration')}</p>
      )}
      {row.reviewed && (
        <small>
          {l('समीक्षक', 'Reviewer')} #{row.reviewer} · {when(row.reviewed)}
        </small>
      )}
      {row.reference && (
        <p>
          {l('जाँच का स्रोत', 'Verification source')} · {row.reference}
        </p>
      )}
      {row.feedback && <p>{row.feedback}</p>}
      {row.status==='approved' && <small>Registration review · {row.renewal ? when(row.renewal) : 'Date needed'} · {row.specialty}</small>}
      {!self && row.status==='approved' && <CredentialCheck row={row} reload={reload}/>}
      {self ? (
        <small>{l('दूसरा प्रशासक समीक्षा करेगा।', 'Another administrator must review your account.')}</small>
      ) : !action ? (
        <div className="st-line">
          {row.status === 'pending' && (
            <>
              <button className="st-btn primary" onClick={() => choose('approve')}>
                <BadgeCheck />
                {l('प्रमाण जाँचें', 'Verify credentials')}
              </button>
              <button className="st-btn danger" onClick={() => choose('reject')}>
                {labels.reject}
              </button>
            </>
          )}
          {row.status === 'approved' && (
            <button className="st-btn danger" onClick={() => choose('revoke')}>
              {labels.revoke}
            </button>
          )}
        </div>
      ) : (
        <form className="dr-form" onSubmit={submit}>
          {yes ? (
            <>
              <p>
                {l(
                  'परिषद के आधिकारिक रजिस्टर में नाम, योग्यता और वर्तमान पंजीकरण का मिलान करें।',
                  'Check the name, qualification and active registration in the issuing council’s official register.',
                )}
              </p>
              <label className="dr-check">
                <input type="checkbox" required name="identity" />
                {l(
                  'मैंने आवेदक की पहचान स्वतंत्र रूप से जाँची है।',
                  'I independently verified the account holder’s identity.',
                )}
              </label>
              <label className="dr-check">
                <input type="checkbox" required name="registration" />
                {l(
                  'वर्तमान पंजीकरण और योग्यता मेल खाते हैं।',
                  'I confirmed the registration is active and the qualification matches.',
                )}
              </label>
              <label>
                {l('जाँच स्रोत या संदर्भ (केवल व्यवस्थापक)', 'Source or check reference (admins only)')}
                <input required name="reference" minLength={4} maxLength={160} />
              </label>
            </>
          ) : (
            <>
              {action === 'revoke' && (
                <p>
                  {l(
                    'चिकित्सक कक्ष की पहुँच समाप्त होगी और खाली समय हटा दिए जाएँगे।',
                    'This removes workspace access and open time slots. Contact patients with existing bookings separately.',
                  )}
                </p>
              )}
              <label>
                {l('आवेदक को कारण बताएँ', 'Reason shown to the applicant')}
                <textarea required name="feedback" minLength={4} maxLength={400} rows={3} />
              </label>
            </>
          )}
          <div className="st-line">
            <button disabled={busy} className={yes ? 'st-btn primary' : 'st-btn danger'}>
              {labels[action]}
            </button>
            <button disabled={busy} type="button" className="st-btn" onClick={() => choose('')}>
              {l('रद्द करें', 'Cancel')}
            </button>
          </div>
        </form>
      )}
    </article>
  )
}

export function DoctorReviews() {
  const { l } = useLanguage()
  const feed = useFeed('/clinic/applications', {}, 45000)
  const [filter, select] = useState('pending')
  const [query, search] = useState('')
  const rows = list(feed)
  const visible = rows.filter(
    (r) =>
      r.status === filter &&
      [r.uid, r.full_name, r.account_name, r.registration, r.facility, r.council]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <Panel
      title={l('डॉक्टर सत्यापन', 'Doctor verification')}
      icon={ShieldCheck}
      aside={<Reload feed={feed} />}
    >
      {feed.error?.response?.status === 403 ? (
        <p role="alert">{message(feed.error, 'Access denied')}</p>
      ) : (
        <FeedState feed={feed} />
      )}
      {feed.data && !feed.error && (
        <>
          <div className="st-line">
            {Object.entries(statuses(l)).map(([value, label]) => (
              <button
                key={value}
                aria-pressed={filter === value}
                className={'st-btn' + (filter === value ? ' primary' : '')}
                onClick={() => select(value)}
              >
                {label} · {rows.filter((r) => r.status === value).length}
              </button>
            ))}
          </div>
          <SearchBox
            label={l('नाम, परिषद या पंजीकरण संख्या', 'Name, council or registration number')}
            value={query}
            set={search}
          />
          {!visible.length && (
            <p className="st-empty">{l('कोई आवेदन नहीं मिला।', 'No matching applications.')}</p>
          )}
          {visible.map((row) => (
            <Review key={row.uid + '-' + row.revision} row={row} reload={feed.reload} />
          ))}
        </>
      )}
    </Panel>
  )
}
