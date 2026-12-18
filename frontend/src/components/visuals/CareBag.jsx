import { useId } from 'react'

// Each object doubles as a checklist thumbnail and an item inside the tote.
export function CareObject({ kind }) {
  const id = useId()
  return (
    <svg aria-hidden="true" viewBox="0 0 64 80">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#152617" stopOpacity=".26"/>
          <stop offset=".2" stopColor="white" stopOpacity=".46"/>
          <stop offset=".52" stopColor="white" stopOpacity="0"/>
          <stop offset=".92" stopColor="#152617" stopOpacity=".27"/>
          <stop offset="1" stopColor="white" stopOpacity=".3"/>
        </linearGradient>
      </defs>
      {kind === 'leaf' ? (
        <g fill="#43864c">
          <path d="M32 78Q40 37 28 14" stroke="#588433" strokeWidth="4" fill="none"/>
          <path d="M32 34Q11 26 26 2Q44 11 32 34" fill="#88b73e"/>
          <path d="M34 55Q1 55 3 22Q29 24 34 55" fill="#669f35"/>
          <path d="M35 44Q30 15 60 13Q62 35 35 44M33 68Q35 46 62 43Q60 68 33 68"/>
          <path d="M32 33L26 5M35 44L57 17M34 54L6 26M34 67L59 46" stroke="#cfdf68" strokeWidth="1.6"/>
        </g>
      ) : kind === 'notes' ? (
        <>
          <rect x="6" y="7" width="52" height="70" rx="6" fill="#d68c39"/>
          <rect x="11" y="12" width="42" height="59" rx="3" fill="#fffcf5"/>
          <rect x="19" y="4" width="26" height="13" rx="5" fill="#22564a"/>
          <path d="M18 30H44M18 40H40M18 50H45M18 60H34" stroke="#78a19e" strokeWidth="3" strokeLinecap="round"/>
        </>
      ) : kind === 'steam' ? (
        <>
          <path d="M15 33C3 19 23 21 15 8M31 32C16 15 41 18 31 3M46 33C34 21 55 21 47 9" stroke="#75bebe" strokeWidth="5" fill="none" strokeLinecap="round"/>
          <path d="M3 42H61Q58 66 42 68V73H22V68Q5 65 3 42" fill="#38a6b0"/>
          <path d="M3 42H61Q58 66 42 68V73H22V68Q5 65 3 42" fill={`url(#${id})`}/>
          <ellipse cx="32" cy="42" rx="29" ry="6" fill="#aff6ef" stroke="#f7ffff" strokeWidth="3"/>
        </>
      ) : (
        <>
          <path d="M18 14H46V23Q55 26 55 35V70Q55 76 49 76H15Q9 76 9 70V35Q9 26 18 23Z" fill={kind === 'milk' ? '#ffdc79' : '#b35d23'}/>
          <rect x="9" y="36" width="46" height="30" fill="#fff6da"/>
          <path d="M32 41V61M22 51H42" fill="none" stroke="#167768" strokeWidth="7"/>
          <rect x="14" y="4" width="36" height="15" rx="4" fill={kind === 'milk' ? '#df893e' : '#296d61'}/>
          <rect x="14" y="4" width="36" height="15" rx="4" fill={`url(#${id})`}/>
          <rect x="9" y="26" width="46" height="50" rx="8" fill={`url(#${id})`}/>
        </>
      )}
    </svg>
  )
}

export default function CareBag({ packed, complete }) {
  const id = useId()
  const fabric = 'M23 86Q125 101 227 86L217 172Q216 189 199 190Q125 196 51 190Q34 189 33 172Z'
  return (
    <div className="care-tote" aria-hidden="true" data-full={complete}>
      <svg viewBox="0 0 250 210">
        <defs>
          <radialGradient id={id+'-shade'}>
            <stop stopColor="#301f12" stopOpacity=".32"/>
            <stop offset="1" stopColor="#301f12" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx="125" cy="191" rx="123" ry="18" fill={`url(#${id}-shade)`}/>
        <path d="M23 86Q125 49 227 86L211 162H41Z" fill="#846e55" stroke="#dfc9a5" strokeWidth="5"/>
        <path d="M78 84C82 -2 168 -2 172 84" fill="none" stroke="#185448" strokeWidth="12"/>
      </svg>
      {packed.slice(-5).map((item, i, shown) => {
        const offset = i - (shown.length - 1) / 2
        const spread = offset * Math.min(22, 66 / shown.length)
        return (
          <div key={item.id} data-packed={item.id} className="care-cargo"
            style={{ left: (34 + spread) + '%', '--tilt': spread * .85 + 'deg', top: (5 + Math.abs(offset) * 4) + '%' }}>
            <CareObject kind={item.kind}/>
          </div>
        )
      })}
      <svg viewBox="0 0 250 210">
        <defs>
          <linearGradient id={id+'-canvas'}>
            {['#b59979','#fff3d8','#e5d1af','#fff8e8','#f8edd8','#dac8aa','#fcf1d9','#b3997e'].map((color,i) =>
              <stop key={color} offset={[0,.045,.11,.24,.65,.89,.95,1][i]} stopColor={color}/>)}
          </linearGradient>
          <linearGradient id={id+'-leather'} x2="0" y2="1">
            <stop stopColor="#348677"/><stop offset="1" stopColor="#0a473c"/>
          </linearGradient>
          <pattern id={id+'-weave'} width="3" height="3" patternUnits="userSpaceOnUse">
            <path d="M0 1H3M1 0V3" stroke="#8a601c" opacity=".1" strokeWidth=".6"/>
          </pattern>
        </defs>
        <path d={fabric} fill={`url(#${id}-canvas)`} stroke="#c4ab86" strokeWidth="2"/>
        <path d={fabric} fill={`url(#${id}-weave)`}/>
        <path d="M24 91Q125 106 226 91" stroke="#fff6e5" fill="none" strokeWidth="7"/>
        <path d="M25 98Q125 113 225 98M39 176Q125 186 211 176" fill="none" stroke="#bca889" strokeDasharray="3 2"/>
        <path d="M80 107V91C80 5 170 5 170 91V107" fill="none" stroke={`url(#${id}-leather)`} strokeWidth="13" strokeLinecap="round" className="care-handle"/>
        {[80,170].map(x => <circle key={x} cx={x} cy="105" r="4" fill="#ffda85" stroke="#935e20"/>)}
        <circle cx="125" cy="141" r="27" fill="#176353" stroke="#e3c389" strokeWidth="2"/>
        <path d="M125 126V156M110 141H140" stroke="#fff9e8" strokeWidth="10" strokeLinecap="round"/>
      </svg>
    </div>
  )
}
