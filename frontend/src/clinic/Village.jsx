import { useId } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, House, HeartHandshake, Hospital, Landmark } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import './village.css'

const sites = [
  [148, 320, House],
  [384, 219, HeartHandshake],
  [645, 300, Hospital],
  [835, 172, Landmark],
]
const roads = [
  'M148 320 Q192 202 384 219',
  'M384 219 Q518 359 645 300',
  'M148 320 Q373 475 645 300',
  'M645 300 Q825 320 835 172',
]
const phases = [0, 1, 0, 2, 1, 3, 3]
function Lodge({ x, y, type = 0, s = 1 }) {
  const roof = ['#c35438', '#b85e37', '#126a6b', '#435677'][type]
  return (
    <g transform={'translate(' + x + ' ' + y + ') scale(' + s + ')'}>
      <ellipse rx="59" ry="14" fill="#123d40" opacity=".33" />
      <path d="M-42 -32L25 -27V5L-42 0Z" fill="#ffe6a6" />
      <path d="M25 5V-27L49 -44V-8Z" fill="#dfb678" />
      <path d="M-47 -31L-27 -55L27 -51L52 -39L26 -22Z" fill={roof} />
      <path d="M-47 -31L-27 -55L46 -50L26 -26Z" fill={roof} stroke="#ffdb99" strokeWidth="2" />
      <path d="M26 -26L47 -51L55 -39L48 -42Z" fill="#253f4a" />
      <path d="M-11 2V-17H1V3M-34 -20H-23V-10H-34ZM10 -17H20V-7H10Z" fill="#244b53" />
      <path d="M-32 -18H-27V-11H-32ZM12 -15H17V-8H12Z" fill="#ffaf44" />
      {type === 2 && (
        <g transform="translate(-7 -40)">
          <rect x="-11" y="-11" width="22" height="22" rx="5" fill="#fff" />
          <path stroke="#c84536" strokeWidth="4" d="M0 -7V7M-7 0H7" />
        </g>
      )}
      {type === 3 && <path d="M-15 -52V-86H12L-15 -73" fill="#ffaf5b" stroke="#faf3d6" strokeWidth="2" />}
    </g>
  )
}
export default function Village({ role = 0, step = 0, select, preview = false }) {
  const id = useId().replaceAll(':', '')
  const { l } = useLanguage()
  const names = [
    l('मीरा का घर', 'Meera’s home'),
    l('आशा केंद्र', 'ASHA post'),
    l('क्लिनिक', 'Clinic'),
    l('ज़िला', 'District'),
  ]
  const hour = new Date().getHours()
  const evening = hour >= 18 || hour < 6
  const dawn = hour < 9 || hour >= 16
  const palette = evening
    ? ['#1c3153', '#b46a76', '#ffe7b6']
    : dawn
      ? ['#ecd0ae', '#ffc28a', '#fffae3']
      : ['#79c4cc', '#ffedc1', '#fff6d9']
  const title = l('मंडल की यात्रा', 'Explore Mandal')
  return (
    <div className={'valley-map' + (preview ? ' valley-preview' : '')} data-night={evening}>
      <svg
        viewBox="0 0 980 430"
        role="img"
        aria-label={l('काल्पनिक हिमालयी गाँव', 'Illustration of a fictional Himalayan village')}
      >
        <defs>
          <linearGradient id={id + 'sky'} x2="0" y2="1">
            <stop stopColor={palette[0]} />
            <stop offset=".5" stopColor={palette[1]} />
          </linearGradient>
          <linearGradient id={id + 'slope'} x2="0.2" y2="1">
            <stop stopColor={evening ? '#40636b' : '#80ab82'} />
            <stop offset="1" stopColor={evening ? '#142e40' : '#17534b'} />
          </linearGradient>
          <g id={id + 'cedar'}>
            <path d="M0 1V-14" stroke="#504942" strokeWidth="4" />
            <path d="M0 -52L-10 -30H-6L-16 -16H-9L-19 -6H19L9 -16H15L6 -30H10Z" fill="currentColor" />
            <path fill="#e0f3cb" opacity=".17" d="M0 -52L-10 -30H-6L-16 -16H-9L-19 -6L0 -12Z" />
          </g>
        </defs>
        <rect width="980" height="430" fill={'url(#' + id + 'sky)'} />
        {[66, 45, 30].map((r, i) => (
          <circle key={r} cx="690" cy="77" r={r} fill={palette[2]} opacity={[0.13, 0.25, 1][i]} />
        ))}
        {evening &&
          Array.from({ length: 45 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 251) % 978}
              cy={(i * 53) % 108}
              r={i % 3 === 0 ? 1.5 : 0.8}
              fill="white"
            />
          ))}
        <path
          d="M0 136L101 67L165 107L270 32L352 107L478 11L534 76L560 63L654 137L770 68L825 101L935 45L980 90V248H0Z"
          fill="#79949d"
        />
        <path
          d="M478 11L454 89L499 74L481 135L554 161L533 77L561 63L665 134V169H793L764 69L825 101L981 90V206H335Z"
          fill="#466879"
        />
        <path
          d="M197 84L270 32L323 81L270 57L248 73L251 55ZM361 101L478 11L534 76L560 63L609 103L559 78L532 99L489 54L497 75L477 51L441 87L457 53L418 80L425 67ZM879 74L935 45L980 90L936 62L924 72L927 59Z"
          fill={palette[2]}
        />
        <g
          className="valley-mist"
          fill="none"
          stroke="#fff"
          strokeWidth="12"
          strokeLinecap="round"
          opacity=".25"
        >
          <path d="M-30 115H204M140 126H352M555 110H762M725 89H878" />
        </g>
        <path d="M0 103Q180 87 320 182Q483 213 636 171Q811 107 980 101V430H0Z" fill="#305c5b" />
        <path d="M0 163Q258 115 426 183T741 164Q842 127 980 141V430H0Z" fill={'url(#' + id + 'slope)'} />
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={
              'M-50 ' +
              (148 + i * 16) +
              ' Q208 ' +
              (164 + i * 10) +
              ' 354 ' +
              (187 + i * 16) +
              ' T804 ' +
              (135 + i * 17) +
              ' T1120 ' +
              (170 + i * 21)
            }
            stroke="#efdb80"
            strokeWidth="7"
            opacity={evening ? 0.09 : 0.21}
            fill="none"
          />
        ))}
        <path
          d="M545 167C557 227 452 224 455 259S563 285 512 334Q416 394 312 440H434Q620 338 523 294T477 242Q562 193 545 167Z"
          fill="#76cbd1"
        />
        <path
          d="M543 186Q525 213 489 226M489 375L401 419M486 282Q578 313 495 357"
          fill="none"
          stroke="#e8ffff"
          strokeLinecap="round"
          strokeWidth="4"
          opacity=".56"
        />
        {Array.from({ length: 76 }, (_, i) => {
          const x = (i * 157) % 995,
            y = 164 + ((i * 43) % 263)
          if (Math.abs(x - 485) < 77 || sites.some(([a, b]) => Math.abs(a - x) < 82 && Math.abs(b - y) < 78))
            return null
          return (
            <use
              key={i}
              href={'#' + id + 'cedar'}
              color={i % 3 ? '#123f3e' : '#2a5b4a'}
              transform={'translate(' + x + ' ' + y + ') scale(' + (0.23 + (i % 8) / 13) + ')'}
            />
          )
        })}
        {roads.map((d, i) => (
          <g key={d}>
            <path d={d} stroke="#c9955c" fill="none" strokeWidth="10" />
            <path d={d} stroke="#ffe7af" fill="none" strokeWidth="6" />
            <path
              d={d}
              className="valley-signal"
              stroke={preview || step > i ? '#86ffe2' : '#fbfff3'}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="4 22"
              fill="none"
            />
          </g>
        ))}
        <path d="M443 242L486 271M429 373L469 398" stroke="#664831" strokeWidth="17" />
        <path d="M443 242L486 271M429 373L469 398" stroke="#f1ba78" strokeDasharray="5 2" strokeWidth="13" />
        {[
          [68, 210],
          [266, 288],
          [315, 311],
          [721, 358],
          [922, 251],
          [808, 310],
          [590, 212],
          [72, 382],
          [767, 221],
        ].map(([x, y], i) => (
          <Lodge key={i} x={x} y={y} type={i % 2} s={0.46} />
        ))}
        {sites.map(([x, y], i) => (
          <g key={i}>
            {role === i && !preview && (
              <ellipse
                cx={x}
                cy={y}
                rx="82"
                ry="23"
                stroke="#baffdd"
                strokeWidth="4"
                fill="#97ffdd44"
                className="valley-ring"
              />
            )}
            <Lodge x={x} y={y} s={1.17} type={i} />
            <use
              href={'#' + id + 'cedar'}
              transform={'translate(' + (x - 66) + ' ' + (y - 12) + ') scale(1.18)'}
              color="#103b3a"
            />
          </g>
        ))}
        {Array.from({ length: 32 }, (_, i) => (
          <use
            key={i}
            href={'#' + id + 'cedar'}
            color="#0d3838"
            transform={
              'translate(' + i * 32 + ' 448) scale(' + (0.4 + Math.abs(i - 13) * 0.08 + (i % 3) * 0.22) + ')'
            }
          />
        ))}
      </svg>
      {preview ? (
        <Link className="valley-invite" to="/try">
          <span>
            {l('गाँव की सैर', 'VISIT THE VILLAGE')} · {l('बिना खाते', 'NO SIGN-IN')}
          </span>
          <strong>
            {title} <ArrowRight size={22} />
          </strong>
        </Link>
      ) : (
        sites.map(([x, y, Icon], i) => (
          <button
            className="valley-pin"
            key={i}
            aria-label={names[i]}
            aria-pressed={i === role}
            style={{ left: x / 9.8 + '%', top: (y - 78) / 4.3 + '%' }}
            onClick={() => select(i)}
          >
            <Icon size={18} />
            <span>{names[i]}</span>
            {i === phases[step] && <i />}
          </button>
        ))
      )}
    </div>
  )
}
