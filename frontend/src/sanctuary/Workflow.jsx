import { useLanguage } from '../context/LanguageContext'
import './workflow.css'

export default function Workflow({trace}) {
  const {l}=useLanguage()
  if (!trace?.events?.length) return null
  const names={
    voice:l('आवाज़ से पाठ','Voice transcript received'),typed:l('संदेश','Message received'),
    triage_node:l('सुरक्षा जाँच','Triage check'),route_turn:l('संदेश वर्गीकरण','Message routing'),
    retriever_node:l('संदर्भ खोज','Reference search'),doctor_consultation_node:l('परामर्श चरण','Consultation step'),
    generating:l('उत्तर तैयारी','Preparing reply'),conversation_reply:l('जवाब','Conversation reply'),
    emergency_node:l('आपात मार्ग','Emergency pathway'),urgent:l('तत्काल संकेत','Urgent flag'),
    reply:l('उत्तर मिला','Reply received'),offline:l('स्थानीय जवाब','Local fallback'),cancelled:l('रुका','Stopped')
  }
  const events=trace.events.filter(e=>names[e.name])
  return <details className="sj-flow">
    <summary>{l('संजीवनी के अंदर','Inside Sanjeevani')} · {names[events.at(-1)?.name]}</summary>
    <ol>{events.map((e,i)=><li key={i}><span>{names[e.name]}</span><time>{(e.ms/1000).toFixed(2)} s</time></li>)}</ol>
    {trace.language && <p>{l('भाषा','Detected language')} · {trace.language}</p>}
    {trace.sources?.length>0 && <p>{l('जवाब के स्रोत','Reply sources')} · {trace.sources.join(' · ')}</p>}
    <small>{l('इस संदेश की दर्ज घटनाएँ और बीता समय।','Recorded events and elapsed time for this message.')}</small>
  </details>
}
