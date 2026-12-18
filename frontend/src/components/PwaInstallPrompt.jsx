import React, { useState, useEffect } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../context/LanguageContext';

export default function PwaInstallPrompt() {
  const { l } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    setIsStandalone(isStandaloneMode);

    try {
      const dismissedAt = localStorage.getItem('sanjeevani_pwa_dismissed');
      if (dismissedAt && Date.now() - parseInt(dismissedAt, 10) < 24 * 60 * 60 * 1000) {
        setDismissed(true);
      }
    } catch {}

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      toast.success(l('संजीवनी ऐप आपके फ़ोन में जुड़ गई है!', 'Sanjeevani app installed on your phone!'));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [l]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      toast.success(l('ऐप इंस्टॉल हो रही है...', 'Installing app...'));
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('sanjeevani_pwa_dismissed', Date.now().toString());
    } catch {}
  };

  if (isStandalone || dismissed || !deferredPrompt) {
    return null;
  }

  return (
    <aside
      aria-label={l('ऐप इंस्टॉल करें', 'App Installation')}
      className="nav-install fixed bottom-22 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-6 z-50 max-w-sm clean-card border border-border-strong shadow-elevated p-3.5 animate-slideUp flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-forest text-white flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-primary truncate">
            {l('संजीवनी ऐप फ़ोन में सेव करें', 'Save Sanjeevani App')}
          </p>
          <p className="text-xs text-secondary truncate">
            {l('कम नेटवर्क और ऑफलाइन उपयोग हेतु', 'Fast access even on low connectivity')}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleInstallClick}
          className="btn-primary px-3 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 min-h-[40px] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{l('सेव', 'Install')}</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="p-2 rounded-xl text-muted hover:text-primary hover:bg-surface-secondary min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
          aria-label={l('बंद करें', 'Dismiss install prompt')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
