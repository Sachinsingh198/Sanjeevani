import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { WifiOff, RefreshCw, CloudOff, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { getPendingSyncCounts, syncAllPendingData } from '../lib/offlineSyncManager'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'

export default function OfflineBanner() {
  const { l } = useLanguage()
  const { user } = useAuth()
  const [online, connect] = useState(navigator.onLine)
  const [counts, update] = useState(getPendingSyncCounts)
  const [busy, setBusy] = useState(false)
  const [reason, explain] = useState('')
  const [dismissed, dismiss] = useState(false)

  useEffect(() => {
    function refresh() {
      connect(navigator.onLine)
      update(getPendingSyncCounts())
      dismiss(false)
      explain('')
    }
    function complete(event) {
      const count = event.detail.totalSynced
      toast.success(l('सर्वर पर दर्ज हुए रिकॉर्ड · ', 'Records received by server · ') + count)
    }
    const pending = event => explain(event.detail)
    refresh()
    const events = ['online', 'offline', 'sanjeevani-queue-changed']
    events.forEach(name => window.addEventListener(name, refresh))
    window.addEventListener('sanjeevani-sync-completed', complete)
    window.addEventListener('sanjeevani-sync-pending', pending)
    return () => {
      events.forEach(name => window.removeEventListener(name, refresh))
      window.removeEventListener('sanjeevani-sync-completed', complete)
      window.removeEventListener('sanjeevani-sync-pending', pending)
    }
  }, [l, user?.id])

  if ((online && !counts.total) || (dismissed && !counts.urgent)) return null
  const reasons = {
    account:l('उसी खाते में फिर साइन इन करें।','Sign back in to the same account.'),
    rejected:l('कुछ रिकॉर्ड स्वीकार नहीं हुए।','Some records were not accepted.'),
    network:l('सर्वर से पुष्टि नहीं मिली।','Server confirmation unavailable.'),
    storage:l('डिवाइस स्टोरेज जाँचें।','Check device storage.'),
  }
  const canSync = online && user?.id && counts.chat > 0
  return <div role="status" className="bg-tier-yellow-bg text-tier-yellow-text border-b border-tier-yellow-border px-4 py-2 text-xs font-semibold flex flex-wrap items-center gap-2 z-50 sticky top-0">
    {online ? <CloudOff size={17}/> : <WifiOff size={17}/>}
    <span className="flex-1 min-w-40">
      {!online && <strong>{l('ऑफ़लाइन','Offline')} · </strong>}
      {counts.urgent > 0 ? <strong>{l('तत्काल रिपोर्ट की पुष्टि बाकी','Urgent reports awaiting confirmation')} · {counts.urgent}. {l('सीधे कॉल करें।','Call directly.')}</strong>
        : counts.chat > 0 ? l('सिंक बाकी','Pending sync')+' · '+counts.chat
        : counts.screening > 0 ? l('जाँच केवल इस फ़ोन पर है।','Scans stay on this device.')
        : l('स्थानीय मार्गदर्शन उपलब्ध है।','On-device guidance available.')}
      {' '}{!user?.id && counts.chat ? l('अतिथि रिकॉर्ड केवल इस डिवाइस पर हैं।','Guest records stay on this device.') : reasons[reason]}
    </span>
    {!!canSync && <button type="button" className="btn-primary px-3 py-1 rounded-lg inline-flex items-center gap-1" disabled={busy}
      onClick={async () => {
        setBusy(true)
        try { explain((await syncAllPendingData()).reason || '') } finally { setBusy(false) }
      }}>
      <RefreshCw size={14}/>{busy ? l('सिंक जारी…','Syncing…') : l('अभी सिंक करें','Sync Now')}
    </button>}
    {user?.id && counts.total > 0 && <Link className="underline" to="/care/offline">{l('विवरण','Details')}</Link>}
    {!counts.urgent && <button type="button" onClick={() => dismiss(true)} aria-label={l('बंद करें','Dismiss')}><X size={18}/></button>}
  </div>
}
