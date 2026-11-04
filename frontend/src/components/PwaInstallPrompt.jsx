import React, { useState, useEffect } from 'react';
import { Download, Smartphone, X, Check, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Check if already running as installed standalone PWA
    const checkStandalone = () => {
      const isStandaloneMode =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
      setIsStandalone(isStandaloneMode);
    };

    checkStandalone();

    // Check if dismissed recently (24hr snooze)
    try {
      const dismissedAt = localStorage.getItem('sanjeevani_pwa_dismissed');
      if (dismissedAt) {
        const timePassed = Date.now() - parseInt(dismissedAt, 10);
        if (timePassed < 24 * 60 * 60 * 1000) {
          setDismissed(true);
        }
      }
    } catch {}

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      toast.success('संजीवनी ऐप आपके फ़ोन में सेव हो गई है! 🙏 (Installed)', {
        icon: '📱',
        duration: 5000,
      });
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      toast.success('ऐप इंस्टॉल हो रही है...');
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('sanjeevani_pwa_dismissed', Date.now().toString());
    } catch {}
  };

  // Do not render if standalone, dismissed, or no prompt available
  if (isStandalone || dismissed || !deferredPrompt) {
    return null;
  }

  return (
    <aside
      aria-label="App Installation"
      className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-6 z-50 max-w-sm clean-card border border-border-subtle shadow-card p-3 sm:p-4 animate-slideUp flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-forest text-white flex items-center justify-center shrink-0 shadow-xs">
          <Smartphone className="w-5 h-5 animate-pulse" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-primary truncate flex items-center gap-1">
            <span>Sanjeevani App Install Karein</span>
            <Sparkles className="w-3 h-3 text-forest dark:text-sage shrink-0" />
          </p>
          <p className="text-[11px] text-secondary truncate">
            फ़ोन पर ऑफलाइन इस्तेमाल के लिए जोड़ें
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleInstallClick}
          className="btn-primary px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="p-1.5 text-secondary hover:text-primary rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
}
