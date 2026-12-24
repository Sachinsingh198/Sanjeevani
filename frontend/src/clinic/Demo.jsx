import { useEffect, useState } from 'react'
import {
  Mic,
  FileText,
  Send,
  MapPin,
  Stethoscope,
  ClipboardCheck,
  ChartColumn,
  Play,
  Pause,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../design-system/primitives/Dialog'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import './demo.css'

export default function Demo({ close }) {
  const { l } = useLanguage()
  const { saveData, reducedMotion, highContrast } = useTheme()
  const still = saveData || reducedMotion || highContrast
  const [running, play] = useState(!still)
  const [time, seek] = useState(0)
  const steps = [
    [
      Mic,
      l('घर', 'At home'),
      l('मीरा अपनी बात कहती हैं', 'Meera tells her story'),
      l(
        '“मैं थकी हुई हूँ। क्या कोई मुझसे मिल सकता है?”',
        '“I’ve been feeling tired. Could someone check in on me?”',
      ),
    ],
    [
      FileText,
      l('सारांश', 'Summary'),
      l('क्या साझा करें?', 'Meera reviews the summary'),
      l(
        'वह सिर्फ़ अपनी चुनी जानकारी साझा करती हैं।',
        'She corrects her notes and selects just the details she wants to share.',
      ),
    ],
    [
      Send,
      l('अनुरोध', 'Request'),
      l('आशा से मिलने का अनुरोध', 'A request reaches ASHA'),
      l(
        'वह अपने गाँव की कार्यकर्ता को चुनती हैं।',
        'Meera sends a private visit request to her village worker, Tara.',
      ),
    ],
    [
      MapPin,
      l('दौरा', 'Field visit'),
      l('तारा ने दौरा स्वीकार किया', 'Tara accepts the visit'),
      l(
        'तारा दौरे की जानकारी दर्ज करती हैं और नेटवर्क आने पर सिंक करती हैं।',
        'Tara records the visit offline. Once connected, she syncs it and sends Meera a follow-up note.',
      ),
    ],
    [
      Stethoscope,
      l('क्लिनिक', 'Clinic'),
      l('डॉक्टर से बातचीत', 'A clinician joins'),
      l(
        'मीरा समय चुनती हैं और अपना पास साझा करती हैं।',
        'Meera books an opening and shares a one-use pass. The clinician reads her selected notes.',
      ),
    ],
    [
      ClipboardCheck,
      l('अगला कदम', 'Follow-up'),
      l('अगली मुलाक़ात तय', 'A plan to check back'),
      l(
        'मीरा नोट पढ़कर रिमाइंडर लगाती हैं।',
        'Meera receives the clinician’s note and sets a reminder. The visit now appears in her timeline.',
      ),
    ],
    [
      ChartColumn,
      l('ज़िला', 'District'),
      l('एक दौरा दर्ज हुआ', 'One visit added'),
      l(
        'रिपोर्ट में गाँव का कुल आँकड़ा बदलता है।',
        'The village report updates its visit count. Meera’s personal notes stay out of the chart.',
      ),
    ],
  ]
  const i = Math.min(6, Math.floor((time * 7) / 90))
  const [Icon, role, title, description] = steps[i]
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      if (!document.hidden) seek((t) => Math.min(90, t + 1))
    }, 1000)
    return () => clearInterval(id)
  }, [running])
  const jump = (n) => seek(Math.ceil((n * 90) / 7))
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sj-demo">
        <DialogTitle>{l('संजीवनी की झलक', 'Sanjeevani in action')}</DialogTitle>
        <DialogDescription>
          {l(
            'काल्पनिक कहानी · कोई संदेश नहीं भेजा जाएगा',
            'Fictional walkthrough · no real records or messages',
          )}
        </DialogDescription>
        <div className="cx-stage" data-still={still} key={i}>
          <div className="cx-orbit">
            <Icon size={36} />
          </div>
          <strong>
            {i + 1} / 7 · {role}
          </strong>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <div className="cx-steps">
          {steps.map(([Symbol, name], index) => (
            <button key={name} aria-label={name} aria-pressed={index === i} onClick={() => jump(index)}>
              <Symbol size={18} />
            </button>
          ))}
        </div>
        <progress aria-label="Demo progress" max={90} value={time} />
        <div className="cx-controls">
          <button disabled={!i} aria-label="Previous scene" onClick={() => jump(i - 1)}>
            <ArrowLeft />
          </button>
          <button
            onClick={() => {
              if (time === 90) {
                seek(0)
                play(true)
              } else play(!running)
            }}
          >
            {running && time < 90 ? <Pause /> : <Play />}
            {time === 90 ? 'Replay' : time + ' / 90 s'}
          </button>
          <button onClick={() => (i === 6 ? close() : jump(i + 1))}>
            {i === 6 ? l('समाप्त', 'Finish') : <ArrowRight aria-label="Next scene" />}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
