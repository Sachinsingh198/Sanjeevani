import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Heart,
  MapPin,
  Stethoscope,
  ChartNoAxesCombined,
  RotateCcw,
  ArrowRight,
  Check,
  House,
  Clock,
} from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import './experience.css'
import Village from './Village'

export default function Experience() {
  const { l } = useLanguage()
  const [role, open] = useState(0)
  const [step, advance] = useState(0)
  const [time, choose] = useState('10:30')
  const [request, set] = useState(0)
  const [question, ask] = useState(-1)
  const roles = [
    [Heart, l('मरीज', 'Patient'), 'Meera'],
    [MapPin, l('आशा', 'ASHA'), 'Anita'],
    [Stethoscope, l('डॉक्टर', 'Doctor'), 'Dr Tara'],
    [ChartNoAxesCombined, l('प्रशासन', 'Admin'), 'Chamoli'],
  ]
  const reasons = [
    l('थकान पर बात करनी है', 'I’d like to talk about feeling tired.'),
    l('रिपोर्ट समझनी है', 'I have a question about my report.'),
  ]
  const stages = [
    [0, l('घर से मदद माँगें', 'Request a home visit'), l('आशा को भेजें', 'Send to ASHA')],
    [1, l('घर का दौरा दर्ज करें', 'Record a home visit'), l('रेफ़रल तैयार करें', 'Prepare referral')],
    [
      0,
      l('सारांश देखें और समय चुनें', 'Review the referral and choose a time'),
      l('साझा करें और बुक करें', 'Approve and book'),
    ],
    [2, l('मुलाकात पूरी करें', 'Complete the consultation'), l('नोट भेजें', 'Send visit note')],
    [1, l('फ़ॉलो-अप पूरा करें', 'Close the follow-up'), l('दौरा दर्ज करें', 'Log follow-up')],
    [3, l('जिले की गतिविधि देखें', 'Review district activity'), l('समीक्षा पूरी करें', 'Finish review')],
  ]
  const next = stages[step]
  const [playing, play] = useState(false)
  useEffect(() => {
    if (!playing || step >= 6) return
    const pause = () => {
      if (document.hidden) play(false)
    }
    const timer = setTimeout(() => {
      advance(step + 1)
      if (step < 5) open([0, 1, 0, 2, 1, 3][step + 1])
      else play(false)
    }, 7500)
    document.addEventListener('visibilitychange', pause)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, step])
  const current = next?.[0] === role
  const [Icon, label, name] = roles[role]
  function reset() {
    play(false)
    ask(-1)
    advance(0)
    open(0)
    choose('10:30')
    set(0)
  }
  return (
    <main className="sx">
      <div className="sx-top">
        <Link to="/">
          <House size={16} />
          Sanjeevani
        </Link>
        <button onClick={reset}>
          <RotateCcw size={16} />
          {l('फिर से', 'Restart')}
        </button>
      </div>
      <div className="village-intro">
        <div>
          <small>{l('काल्पनिक उदाहरण', 'FICTIONAL CASE')} · MANDAL / CHAMOLI</small>
          <h1>{l('एक सफ़र, चार भूमिकाएँ', 'One visit, four perspectives')}</h1>
          <p>
            {l(
              'मानचित्र में कोई जगह चुनें। सभी पात्र और संदेश काल्पनिक हैं।',
              'Choose a stop on the map. All people and messages are simulated.',
            )}
          </p>
        </div>
        {next && (
          <button
            aria-pressed={playing}
            onClick={() => {
              open(next[0])
              play(!playing)
            }}
          >
            {playing ? l('रोकें', 'Pause tour') : l('खुद देखें', 'Play guided tour')} · {step + 1} / 6
          </button>
        )}
      </div>
      <Village
        role={role}
        step={step}
        select={(i) => {
          play(false)
          open(i)
        }}
      />
      <nav aria-label="Demo roles" onClick={() => play(false)}>
        {roles.map(([Symbol, title], i) => (
          <button key={title} aria-pressed={role === i} onClick={() => open(i)}>
            <Symbol />
            {title}
            {next?.[0] === i && <i />}
          </button>
        ))}
      </nav>
      <div className="sx-layout">
        <section key={role}>
          <div className="sx-id">
            <span>
              <Icon />
            </span>
            <div>
              <small>{label}</small>
              <h2>{name}</h2>
            </div>
          </div>
          {role === 3 ? (
            <div className="sx-metrics">
              {[
                [l('दौरे', 'Home visits'), Number(step > 1)],
                [l('परामर्श', 'Consults'), Number(step > 3)],
                [l('फ़ॉलो-अप', 'Follow-ups'), Number(step > 4)],
              ].map(([k, v]) => (
                <div key={k}>
                  <strong>{v}</strong>
                  {k}
                </div>
              ))}
            </div>
          ) : (
            <>
              {step > 0 && (role !== 2 || step >= 3) && (
                <p className="sx-note">
                  {reasons[request]} · {l('मंडल गाँव', 'Mandal village')}
                </p>
              )}
              {step >= 2 && (role !== 2 || step >= 3) && (
                <p>{l('आशा ने अनुरोध दर्ज किया।', 'ASHA recorded a request for a clinician review.')}</p>
              )}
              {step >= 3 && (
                <p>
                  <Clock size={16} /> {time} · Dr Tara ·{' '}
                  {step >= 4 ? l('पूर्ण', 'Complete') : l('बुक किया', 'Booked')}
                </p>
              )}
              {step >= 4 && (
                <p className="sx-note">
                  {l('परामर्श नोट', 'Doctor note')} ·{' '}
                  {l(
                    'प्रश्नों पर बात हुई। दो दिन बाद संपर्क करें।',
                    'Questions reviewed. Follow-up agreed in two days.',
                  )}
                </p>
              )}
            </>
          )}
          <div aria-live="polite">
            <h3>
              {!next
                ? l('देखभाल पूरी हुई', 'Care journey complete')
                : current
                  ? next[1]
                  : l('अगला चरण', 'Next step') + ' · ' + roles[next[0]][1]}
            </h3>
          </div>
          {current &&
            step === 0 &&
            reasons.map((s, i) => (
              <button className="sx-option" key={s} aria-pressed={request === i} onClick={() => set(i)}>
                {s}
                {i === request && <Check />}
              </button>
            ))}
          {current && step === 0 && (
            <div className="village-chat">
              <b>{l('संजीवनी · नमूना वार्ता', 'Sanjeevani · Sample conversation')}</b>
              {[l('क्या साझा होगा?', 'What will Anita see?'), l('अब क्या होगा?', 'What happens next?')].map(
                (q, i) => (
                  <button
                    key={i}
                    aria-pressed={question === i}
                    onClick={() => {
                      play(false)
                      ask(i)
                    }}
                  >
                    {q}
                  </button>
                ),
              )}
              {question !== -1 && (
                <p role="status">
                  {question === 0
                    ? l(
                        'अनीता को यह संदेश और गाँव का नाम दिखेगा।',
                        'Anita will see the selected message and village name.',
                      ) +
                      ' ' +
                      reasons[request]
                    : l(
                        'आशा कार्यकर्ता भेंट दर्ज करेंगी। आप डॉक्टर से जानकारी साझा करने से पहले इसे देख सकते हैं।',
                        'Your ASHA worker records the visit. You can review the referral before sharing it with the doctor.',
                      )}
                </p>
              )}
            </div>
          )}
          {current && step === 2 && (
            <div className="sx-times">
              {['10:30', '12:00', '15:15'].map((s) => (
                <button key={s} aria-pressed={s === time} onClick={() => choose(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <button
            className="sx-next"
            onClick={() => {
              play(false)
              if (!next) return reset()
              if (current) advance(step + 1)
              open(stages[step + (current ? 1 : 0)]?.[0] ?? 3)
            }}
          >
            {!next
              ? l('फिर से आज़माएँ', 'Try again')
              : current
                ? next[2]
                : l('भूमिका बदलें', 'Continue as') + ' ' + roles[next[0]][1]}{' '}
            <ArrowRight />
          </button>
        </section>
        <aside>
          <small>
            {l('प्रगति', 'PROGRESS')} · {step} / 6
          </small>
          {stages.map(([i, title], j) => (
            <button
              key={title}
              data-past={j < step}
              aria-current={j === step ? 'step' : undefined}
              onClick={() => {
                play(false)
                open(i)
              }}
            >
              <span>{j < step ? <Check size={16} /> : j + 1}</span>
              <div>
                <small>{roles[i][1]}</small>
                {title}
              </div>
            </button>
          ))}
        </aside>
      </div>
    </main>
  )
}
