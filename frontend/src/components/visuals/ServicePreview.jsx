import { Mic } from 'lucide-react'
import Aurora from './Aurora'

const illustrations = {
  emergency: <>
    <ellipse cx="91" cy="100" rx="71" ry="7" fill="#aa4638" opacity=".18"/>
    <path d="M104 33H136L163 64V90H104Z" fill="#cd4035"/>
    <path d="M119 42H133L151 64H119Z" fill="#c6eff0"/>
    <rect x="17" y="25" width="97" height="65" rx="9" fill="#fffdf6"/>
    <path d="M17 76H114V86H17Z" fill="#e55042"/>
    <path d="M46 51H82M64 33V69" stroke="#cd4035" strokeWidth="11"/>
    {[45,133].map(x => <g key={x}><circle cx={x} cy="90" r="15" fill="#344750"/><circle cx={x} cy="90" r="7" fill="#dceae7"/></g>)}
    <g className="preview-detail" fill="#c73832"><path d="M118 30V23Q126 8 134 23V30Z"/><path d="M126 11V4M109 16L103 10M143 16L149 10" stroke="#c73832" strokeWidth="4"/></g>
  </>,
  plan: <>
    <rect x="38" y="17" width="106" height="91" rx="13" fill="#207467"/>
    <path d="M45 45H137V95Q137 101 130 101H52Q45 101 45 95Z" fill="#fcfff3"/>
    <path d="M64 12V29M118 12V29" stroke="#16473f" strokeWidth="9" strokeLinecap="round"/>
    {[58,81,104,127].map(x=><path key={x} d={'M'+x+' 60h1m-1 22h1'} stroke="#87b6ad" strokeWidth="11" strokeLinecap="round"/>)}
    <g className="preview-detail"><circle cx="126" cy="81" r="23" fill="#efae56"/><path d="M126 68V82L136 88" stroke="#674220" strokeWidth="5" strokeLinecap="round" fill="none"/></g>
  </>,
  chat: <>
    <path fill="#247664" d="M26 19H114Q132 19 132 37V51Q132 69 114 69H48L24 84V68Q10 65 10 51V37Q10 19 26 19"/>
    {[38,58,78].map(x => <circle key={x} cx={x} cy="42" r="5" fill="#c2f6dc"/>)}
    <g className="preview-detail">
      <path fill="white" d="M98 44H151Q168 44 168 60V103L149 91H98Q81 91 81 74V61Q81 44 98 44"/>
      <path d="M94 68H107L113 57L122 79L129 64L133 68H154" fill="none" stroke="#258367" strokeWidth="4" strokeLinejoin="round"/>
    </g>
  </>,
  scan: <>
    <path fill="none" stroke="#366583" strokeWidth="4" d="M19 40V18H43M137 18H161V40M19 80V102H43M137 102H161V80"/>
    <path fill="white" d="M30 60Q88 -4 150 60Q88 124 30 60"/>
    <g className="preview-detail">
      <circle cx="90" cy="60" r="27" fill="#4889b6"/>
      <circle cx="90" cy="60" r="17" fill="#193954"/>
      <circle cx="99" cy="51" r="6" fill="white"/>
    </g>
  </>,
  breathe: <>
    <ellipse cx="90" cy="101" rx="70" ry="8" fill="#347965" opacity=".16"/>
    {[-68,68,-37,37,0].map((angle,i) =>
      <path key={angle} style={{'--petal':angle+'deg'}} className="petal" d="M90 98Q40 60 90 10Q140 60 90 98"
        fill={['#237460','#248668','#79b482','#9ec981','#fff4bd'][i]} opacity=".91"/>)}
  </>,
  story: <>
    <circle cx="90" cy="47" r="36" fill="#ffad66"/>
    <path d="M2 55Q49 51 90 71Q131 51 178 55L164 93Q117 91 90 107Q63 91 16 93Z" fill="#a54130"/>
    <path d="M9 43Q63 42 90 70Q117 42 171 43L159 86Q125 84 90 100Q55 84 21 86Z" fill="#fff9ed"/>
    <path d="M90 70V100" stroke="#deb592" strokeWidth="3"/>
    <path className="preview-detail" d="M53 28Q65 28 69 37Q74 27 86 28M99 17Q109 17 114 24Q119 17 129 17" fill="none" stroke="#7f392d" strokeWidth="4"/>
  </>,
  visits: <>
    <g transform="rotate(-8 90 60)">
      <rect x="47" y="13" width="86" height="96" rx="12" fill="#535a91"/>
      <rect x="54" y="21" width="72" height="81" rx="7" fill="#fefcff"/>
      <rect x="72" y="9" width="36" height="18" rx="5" fill="#9096c4"/>
      <path d="M67 45H112M67 61H103M67 77H95" stroke="#9499c2" strokeWidth="6" strokeLinecap="round"/>
    </g>
    <g className="preview-detail">
      <circle cx="130" cy="80" r="26" fill="#247664"/>
      <path d="M117 80L126 89L144 71" stroke="white" fill="none" strokeWidth="6" strokeLinecap="round"/>
    </g>
  </>,
}

export default function ServicePreview({ type }) {
  return (
    <span aria-hidden="true" className={`service-preview preview-${type}`}>
      {type === 'voice' ? <><Aurora/><span className="aurora-mic"><Mic size={26}/></span></>
        : <svg viewBox="0 0 180 120">{illustrations[type]}</svg>}
    </span>
  )
}
