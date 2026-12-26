import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { useJournal } from '../journey/JournalProvider'
import Scene from './Scene'

export function BodyExplorer({regions,parts,side,back,turn,toggle}) {
  const {l,lang}=useLanguage()
  const [note,say]=useState('')
  const speech=useRef()
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
  const [labels,show]=useState(false)
  const [organ,choose]=useState(20)
  const organs=[
    [l('हृदय','Heart'),l('हृदय शरीर में रक्त पंप करता है।','The heart pumps blood around the body.'),'https://www.nhlbi.nih.gov/health/heart'],
    [l('फेफड़े','Lungs'),l('फेफड़े रक्त में ऑक्सीजन पहुँचाते हैं।','The lungs move oxygen from inhaled air into the blood.'),'https://www.nhlbi.nih.gov/health/lungs'],
    [l('गुर्दे','Kidneys'),l('गुर्दे रक्त से अतिरिक्त पानी और अपशिष्ट निकालते हैं।','Kidneys filter waste and extra water from the blood.'),'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work']
  ]
  useEffect(()=>()=>{if(speech.current){speech.current.onresult=null;speech.current.abort()}},[])
  const select=(id,b)=>{
    if(id===-1) turn(b)
    else if(id>=20)choose(id)
    else toggle(side+' · '+regions[id][0])
  }
  const names=regions.map(r=>r[0])
  function listen() {
    speech.current?.abort()
    const engine=new Recognition()
    speech.current=engine
    engine.processLocally=true
    engine.lang=lang==='en'?'en-IN':'hi-IN'
    say(l('एक जगह बोलें','Say one region name'))
    engine.onresult=e=>{
      const text=e.results[0][0].transcript.trim().replace(/[.!।]$/,'').toLowerCase()
      const index=names.findIndex(n=>n.toLowerCase()===text)
      if(index>=0) select(index)
      say(index>=0 ? names[index] : l('सूची से चुनें','No exact match. Choose from the list.'))
    }
    engine.onerror=()=>say(l('आवाज़ उपलब्ध नहीं','Local microphone or speech pack unavailable'))
    try{engine.start()}catch{engine.onerror()}
  }
  const ids=parts.map(part=>names.findIndex(n=>part===side+' · '+n)).filter(i=>i>=0)
  return <>
    <Scene kind="body" model={{ids:labels?[]:ids,back,guide:labels?organ:null}} activate={select}/>
    <p>{l('घुमाने के लिए खींचें।','Drag to rotate')} · {side}</p>
    <button aria-pressed={labels} onClick={()=>show(!labels)}>{l('शरीर के भाग','Anatomy guide')}</button>
    {labels&&<section className="care-inset">
      <small>{l('सांकेतिक चित्र। लक्षण चुनने के लिए गाइड बंद करें।','Illustrative locations. Close this guide to select symptoms on the model.')}</small>
      <div className="jr-row">{organs.map(([title],i)=><button key={i} aria-pressed={organ===i+20} onClick={()=>choose(i+20)}>{title}</button>)}</div>
      <p aria-live="polite">{organs[organ-20][1]}</p>
      <a href={organs[organ-20][2]} rel="noreferrer" target="_blank">NIH · {organs[organ-20][0]} ↗</a>
    </section>}
    {labels && <p>{back ? l('पीठ के ऊपर और नीचे अलग हिस्से हैं।','The upper back spans the shoulder blades. The lower back sits above the hips.'):
      l('छाती के नीचे और कूल्हों के ऊपर पेट है।','The abdomen lies below the chest and above the hips.')} {l('बायाँ और दायाँ आपका अपना है।','Left and right refer to your own body.')}</p>}
    {Recognition && 'processLocally' in Recognition.prototype && <button onClick={listen}>{l('जगह बोलें','Voice selection')}</button>}
    <p role="status">{note}</p>
  </>
}

export function GardenExplorer({blooms}) {
  const {data,save}=useJournal()
  const {l}=useLanguage()
  const [chosen,pick]=useState(0)
  const plants=[
    [l('तुलसी','Tulsi'),'Ocimum tenuiflorum',l('आँगन की सुगंधित तुलसी','A fragrant courtyard herb with paired leaves.')],
    [l('ब्राह्मी','Brahmi'),'Bacopa monnieri',l('नम जगह फैलने वाली बेल','A creeping herb of moist places.')],
    [l('अश्वगंधा','Ashwagandha'),'Withania somnifera',l('लाल फल वाली झाड़ी','A shrub with berries inside papery husks.')],
    [l('बुरांश','Buransh'),'Rhododendron arboreum',l('पहाड़ी वनों के लाल फूल','Scarlet flower clusters brighten mountain forests.')],
    [l('गिलोय','Giloy'),'Tinospora cordifolia',l('दिल के आकार के पत्ते','A climbing vine with heart-shaped leaves.')],
    [l('जंगली पुदीना','Wild mint'),'Mentha longifolia',l('लंबे सुगंधित पत्ते','A mint with long, aromatic leaves.')]
  ]
  const discovered=data.discovered || []
  const practiceDays=new Set(Object.values(data.journeys||{}).flat()).size
  const growth=blooms+practiceDays+data.facts.length+data.events.filter(e=>e.kind==='followup').length+discovered.length
  const [name,latin,description]=plants[chosen]
  const discover=index=>{
    pick(index)
    if(!discovered.includes(index)) save(d=>({...d,discovered:[...new Set([...(d.discovered||[]),index])]}))
  }
  return <details className="jr-card">
    <summary>{l('3D हिमालयी बगीचा','Explore the 3D garden')} · {discovered.length}/6</summary>
    <WhenOpen><Scene kind="garden" model={{growth,selected:chosen}} activate={discover}/></WhenOpen>
    <p>{l('लक्ष्य पूरे करने के दिन','Days with a completed goal')} · {practiceDays}</p>
    <p>{l('अभ्यास, नोट और फ़ॉलोअप से पौधे बढ़ते हैं।','Practice, journal notes, discoveries and check-ins grow your garden.')}</p>
    <div className="jr-row">{plants.map(([title],i)=><button key={title} aria-pressed={chosen===i} onClick={()=>discover(i)}>{title}</button>)}</div>
    <h3>{name} · <i>{latin}</i></h3><p>{description}</p>
    <small>{l('केवल परिचय। इन चित्रों से पौधे की पहचान या सेवन न करें।','Illustrative plants only. Do not use for identification or treatment.')}</small>
    <a style={{display:"block"}} target="_blank" rel="noreferrer" href={'https://powo.science.kew.org/results?q='+encodeURIComponent(latin)}>Kew · Plants of the World Online ↗</a>
  </details>
}

function WhenOpen({children}) {
  const anchor=useRef(null)
  const [visible,set]=useState(false)
  useEffect(()=>{
    const panel=anchor.current.closest('details')
    const sync=()=>set(panel.open)
    sync()
    panel.addEventListener('toggle',sync)
    return ()=>panel.removeEventListener('toggle',sync)
  },[])
  return <div ref={anchor}>{visible && children}</div>
}

export function Terrain({items}) {
  const {l}=useLanguage()
  const [chosen,select]=useState(null)
  const rows=items.filter(r=>['facility','event'].includes(r.kind) && r.lat>=28.4 && r.lat<=31.7 && r.lng>=77.25 && r.lng<=81.35)
  const selected=rows.findIndex(r=>r.id===chosen)
  const current=rows[selected]
  return <details className="jr-card">
    <summary>{l('उत्तराखंड 3D मानचित्र','Uttarakhand in 3D')} · {rows.length}</summary>
    <WhenOpen><Scene kind="terrain" model={{rows,selected}} activate={i=>select(rows[i]?.id)}/></WhenOpen>
    <small>{l('ऊँचाई बढ़ाकर दिखाई गई है। यात्रा का मार्ग नहीं।','Exaggerated relief. Orange clinics · purple camps. For orientation only.')} <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Terrain © Mapzen · SRTM</a></small>
    {!rows.length && <p>{l('क्षेत्र में सत्यापित स्थान नहीं।','No published locations with coordinates in this region.')}</p>}
    <div className="jr-row">{rows.map(r=><button key={r.id} aria-pressed={chosen===r.id} onClick={()=>select(r.id)}>{r.title}</button>)}</div>
    {current && <section className="jr-note">
      <b>{current.title} · {current.place}</b>
      <p>{[current.hours,current.transport,current.access,current.detail].filter(Boolean).join(' · ')}</p>
      {current.when && <p>{new Date(current.when).toLocaleString()}</p>}
      {items.filter(r=>r.kind==='road' && r.place===current.place).map(r=><p key={r.id}>{r.title} · {r.detail}</p>)}
      <button onClick={()=>select(null)}>{l('सभी दिखाएँ','Show all')}</button>
    </section>}
  </details>
}
