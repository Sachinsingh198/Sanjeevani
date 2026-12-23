import { BodyExplorer } from '../sanctuary/Explore'
import { useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { speak } from './journal'
import { Volume2, RotateCw } from 'lucide-react'

export default function BodyMap({ onDraft }) {
  const { l, lang } = useLanguage()
  const [spatial,setSpatial] = useState(false)
  const [back, turn] = useState(false)
  const [parts, setParts] = useState([])
  const [level, setLevel] = useState(null)
  const [duration, setDuration] = useState('')
  const side = back ? l('पीछे','Back') : l('सामने','Front')
  const regions = [
    [l('सिर','Head'), <ellipse cx="130" cy="38" rx="28" ry="33"/>],
    [l('गर्दन','Neck'), <path d="M114 68H146L151 88H109Z"/>],
    [back ? l('ऊपरी पीठ','Upper back') : l('छाती','Chest'), <path d="M83 97Q130 73 177 97L168 163H92Z"/>],
    [back ? l('कमर','Lower back') : l('पेट','Abdomen'), <path d="M92 163H168L174 219H86Z"/>],
    [l('कूल्हे','Hips'), <path d="M86 219H174L180 264H80Z"/>],
    ...[false,true].flatMap(right => {
      const limb = right !== back ? l('बायाँ','Left') : l('दायाँ','Right')
      return [
        [limb + l(' हाथ',' arm'), <path d="M83 96Q61 97 57 126L44 186L23 247Q9 281 31 284L49 261L74 197L91 155Z"/>],
        [limb + l(' घुटना व जाँघ',' thigh & knee'), <path d="M80 264H129L124 362Q106 380 90 362Z"/>],
        [limb + l(' पैर',' lower leg & foot'), <path d="M90 362Q106 380 124 362L116 450L120 471H70Q65 463 92 448Z"/>],
      ].map(([label, shape]) => [label,<g transform={right ? 'translate(260 0) scale(-1 1)' : undefined}>{shape}</g>])
    }),
  ]
  const toggle = name => setParts(parts.includes(name) ? parts.filter(p => p !== name) : [...parts,name])
  const instruction = l('जहाँ तकलीफ़ है वहाँ छुएँ। दोबारा छूकर हटाएँ।','Tap each area that bothers you. Tap again to remove it.')
  const draft = [l('मुझे यहाँ तकलीफ़ है','I have discomfort in') + ' ' + parts.join(', '),
    level !== null && l('तीव्रता ','Intensity ') + level + '/10', duration.trim()].filter(Boolean).join('. ')
  return <section className="jr-card">
    <p>{instruction}</p>
    <div className="jr-row">
      <button aria-pressed={spatial} onClick={()=>setSpatial(!spatial)}>{spatial ? l('सरल नक्शा','2D map') : l('3D शरीर','3D body')}</button>
      <button onClick={() => turn(!back)}><RotateCw/>{back ? l('सामने देखें','Show front') : l('पीछे देखें','Show back')}</button>
      <button onClick={() => speak(instruction, lang)}><Volume2/>{l('सुनें','Listen')}</button>
    </div>
    {spatial && <BodyExplorer {...{regions,parts,side,back,turn,toggle}}/>}
    <div className="jr-map" style={spatial?{gridTemplateColumns:'1fr'}:undefined}>
      {!spatial && <figure>
        <svg viewBox="0 0 260 480" aria-hidden="true">
          {regions.map(([label, shape]) => <g key={label} onClick={() => toggle(side+' · '+label)}
            className={parts.includes(side+' · '+label) ? 'picked' : ''}><title>{label}</title>{shape}</g>)}
          {!back && <path d="M118 32h3m18 0h3m-18 17q6 4 12 0" fill="none" stroke="currentColor" strokeWidth="3" pointerEvents="none"/>}
        </svg><figcaption>{side}</figcaption>
      </figure>}
      <div>{regions.map(([label]) => <button key={label} aria-pressed={parts.includes(side+' · '+label)}
        onClick={() => toggle(side+' · '+label)}>{label}</button>)}</div>
    </div>
    <h3>{l('कितनी तकलीफ़ है?','How intense is it?')}</h3>
    <div className="jr-row">{['🙂','😐','🙁','😣','😫'].map((face,i) => {
      const n = [1,3,5,7,10][i]
      return <button key={n} aria-pressed={level === n} onClick={() => setLevel(n)}>{face} {n}</button>
    })}</div>
    <label>{l('तीव्रता','Intensity')} · {level ?? '—'}/10<input type="range" min="0" max="10" value={level ?? 0} onChange={e=>setLevel(Number(e.target.value))}/></label>
    <label>{l('कब से?','Since when?')}<input value={duration} maxLength={150} onChange={e => setDuration(e.target.value)}/></label>
    {!!parts.length && <p aria-live="polite">{draft}</p>}
    <button className="jr-primary" disabled={!parts.length} onClick={() => onDraft(draft)}>{l('भेजने से पहले देखें','Review in chat')}</button>
  </section>
}