import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { QRCodeSVG } from 'qrcode.react'
import { X, Printer, QrCode } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

export default function ReferralQRModal({ isOpen, onClose, consultation = {}, patientName }) {
  const { l } = useLanguage()
  const [selected, setSelected] = useState([])
  const [visible, show] = useState(false)
  const fields = [
    ['patient', l('नाम', 'Name'), patientName],
    ['date', l('दिनांक', 'Date'), consultation.updatedAt && new Date(consultation.updatedAt).toLocaleDateString('en-IN')],
    ['tier', l('प्राथमिकता', 'Triage'), consultation.tier],
    ['summary', l('सारांश', 'Summary'), consultation.summary],
  ].filter(([, , value]) => value && typeof value === 'string')
  const included = fields.filter(([key]) => selected.includes(key))
  const payload = JSON.stringify({ type: 'Sanjeevani referral', ...Object.fromEntries(included.map(([k,,v]) => [k,v])) })
  const tooLong = new TextEncoder().encode(payload).length > 1200
  return <Dialog.Root open={isOpen} onOpenChange={open => { if (!open) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 print:hidden" />
      <Dialog.Content className="referral-card fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-md max-h-[90dvh] overflow-auto clean-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <Dialog.Title className="text-xl font-serif font-bold">{l('रेफरल पास','Doctor referral pass')}</Dialog.Title>
          <Dialog.Close className="p-3 print:hidden" aria-label={l('बंद करें','Close')}><X/></Dialog.Close>
        </div>
        <Dialog.Description className="text-sm print:hidden">{l('केवल चुनी जानकारी इस फ़ोन पर कोड में बनेगी। कोई भी स्कैन करके पढ़ सकता है।','Choose what to share. This phone creates the code. Anyone who scans it can read the selected details.')}</Dialog.Description>
        {fields.map(([key,label,value]) => <label key={key} className={'flex items-start gap-3 py-2 wrap-anywhere ' + (!selected.includes(key) ? 'print:hidden' : '')}>
          <input type="checkbox" className="size-5 shrink-0 print:hidden" checked={selected.includes(key)} onChange={e => {
            show(false)
            setSelected(e.target.checked ? [...selected,key] : selected.filter(k => k !== key))
          }}/>
          <span><b>{label}</b> · {value}</span>
        </label>)}
        {tooLong && <p role="alert">{l('कोड के लिए जानकारी बहुत लंबी है। प्रिंट करें।','Too long for a QR code. Print the selected details instead.')}</p>}
        {visible && !tooLong && <QRCodeSVG value={payload} size={260} marginSize={4} className="max-w-full h-auto mx-auto" title={l('रेफरल कोड','Doctor referral QR code')}/>}
        <div className="flex gap-2 flex-wrap print:hidden">
          <button disabled={!included.length || tooLong} className="btn-primary p-3 disabled:opacity-50" onClick={() => show(!visible)}><QrCode/>{visible ? l('छिपाएँ','Hide code') : l('कोड बनाएँ','Create QR')}</button>
          <button disabled={!included.length} className="btn-secondary p-3 disabled:opacity-50" onClick={() => window.print()}><Printer/>{l('प्रिंट','Print')}</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
