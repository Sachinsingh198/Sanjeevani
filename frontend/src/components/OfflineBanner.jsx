import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw, ShieldCheck, X, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { getPendingSyncCounts, syncAllPendingData, clearAllOfflineQueues } from '../lib/offlineSyncManager';
import { useLanguage } from '../context/LanguageContext';

export default function OfflineBanner() {
  const { l, toEnglishDigits } = useLanguage();
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [pendingCounts, setPendingCounts] = useState(getPendingSyncCounts());
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  const triggerSync = async () => {
    setIsSyncing(true);
    try {
      await syncAllPendingData();
    } finally {
      setIsSyncing(false);
      const updated = getPendingSyncCounts();
      setPendingCounts(updated);
      if (updated.total === 0) {
        setIsDismissed(true);
      }
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setIsDismissed(false);
      triggerSync();
    };

    const handleOffline = () => {
      setIsOffline(true);
      setIsDismissed(false);
      setPendingCounts(getPendingSyncCounts());
    };

    const handleQueueChanged = (e) => {
      setPendingCounts(e.detail || getPendingSyncCounts());
    };

    const handleSyncCompleted = (e) => {
      setIsSyncing(false);
      const updated = getPendingSyncCounts();
      setPendingCounts(updated);
      const count = e.detail?.totalSynced || 0;
      if (count > 0) {
        toast.success(l(`सिंक पूर्ण: ${count} रिकॉर्ड सुरक्षित सेव हो गए।`, `Synced ${count} offline record(s) safely.`));
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('sanjeevani-queue-changed', handleQueueChanged);
    window.addEventListener('sanjeevani-sync-completed', handleSyncCompleted);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('sanjeevani-queue-changed', handleQueueChanged);
      window.removeEventListener('sanjeevani-sync-completed', handleSyncCompleted);
    };
  }, [l]);

  const handleClearQueues = (e) => {
    e.stopPropagation();
    if (!confirm(l('बिना सिंक हुए रिकॉर्ड हटाएँ?', 'Delete unsynced chats and scans from this device?'))) return;
    clearAllOfflineQueues();
    setPendingCounts({ chat: 0, screening: 0, asha: 0, total: 0 });
    setIsDismissed(true);
    toast.success(l('ऑफ़लाइन कतार साफ हो गई।', 'Offline queue cleared.'));
  };

  if (isDismissed || (!isOffline && pendingCounts.total === 0 && !isSyncing)) {
    return null;
  }

  if (isOffline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-tier-yellow-bg text-tier-yellow-text border-b border-tier-yellow-border px-4 py-2 text-xs font-semibold flex items-center justify-between gap-3 z-50 sticky top-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span className="truncate">
            <strong>{l('ऑफ़लाइन मोड सक्रिय:', 'Offline Mode Active:')}</strong>{' '}
            {l('स्थानीय ट्राइएज, घरेलू उपचार और नेत्र जांच उपलब्ध', 'On-device triage, remedies & screening enabled')}
            {pendingCounts.total > 0 && (
              <span
                className="ml-2 px-2 py-0.5 rounded-full bg-surface/70 border border-tier-yellow-border font-mono"
                title={`Chat: ${pendingCounts.chat || 0}, Screening: ${pendingCounts.screening || 0}, ASHA: ${pendingCounts.asha || 0}`}
              >
                {toEnglishDigits(pendingCounts.total)} {l('प्रतीक्षारत', 'queued')}
              </span>
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
          aria-label={l('सूचना छुपाएं', 'Hide offline notice')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-sage-wash text-primary border-b border-forest/20 px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 z-50 sticky top-0"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-forest dark:text-sage shrink-0" />
        <span>
          {isSyncing
            ? l('नेटवर्क जुड़ने पर ऑफ़लाइन डेटा सिंक हो रहा है...', 'Syncing queued health records to server...')
            : l(`${toEnglishDigits(pendingCounts.total)} ऑफ़लाइन रिकॉर्ड सिंक के लिए तैयार हैं`, `${toEnglishDigits(pendingCounts.total)} queued record(s) ready to sync`)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isSyncing}
          onClick={triggerSync}
          className="btn-primary px-3 py-1 rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{isSyncing ? l('सिंक जारी...', 'Syncing...') : l('अभी सिंक करें', 'Sync Now')}</span>
        </button>
        <button
          type="button"
          onClick={handleClearQueues}
          className="p-1.5 rounded-lg text-muted hover:text-tier-red-text hover:bg-surface cursor-pointer"
          aria-label={l('कतार खाली करें', 'Clear queued records')}
          title={l('कतार खाली करें', 'Clear queue')}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface cursor-pointer"
          aria-label={l('बंद करें', 'Dismiss')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
