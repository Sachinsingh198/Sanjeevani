import React, { useState, useEffect } from 'react';
import { Clock, AlertTriangle, CheckCircle2, PhoneCall, RefreshCw, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAllFollowUps, markFollowUpHandled } from '../lib/followUpStore';
import { useLanguage } from '../context/LanguageContext';

export default function FollowUpPanel() {
  const { l, toEnglishDigits } = useLanguage();
  const [followUps, setFollowUps] = useState(getAllFollowUps);

  useEffect(() => {
    const refresh = () => setFollowUps(getAllFollowUps());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  const worsened = followUps.filter((f) => f.status === 'worsened');
  const pending = followUps.filter((f) => f.status === 'pending');

  const handleResolve = (id) => {
    const updated = markFollowUpHandled(id);
    setFollowUps(updated);
    toast.success(l('फॉलो-अप पूर्ण चिह्नित किया गया!', 'Follow-up marked as resolved!'));
  };

  if (worsened.length === 0 && pending.length === 0) {
    return (
      <div className="clean-card p-6 sm:p-8 text-center space-y-2.5">
        <div className="w-12 h-12 rounded-2xl bg-tier-green-bg text-tier-green-text flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <h3 className="font-serif text-base font-bold text-primary">
          {l('कोई लंबित फॉलो-अप अलर्ट नहीं है', 'No Pending 24h Follow-Up Alerts')}
        </h3>
        <p className="text-xs sm:text-sm text-secondary">
          {l('सभी ग्रामीण मरीज सुरक्षित और स्वस्थ स्थिति में हैं।', 'All checked village citizens are currently stable.')}
        </p>
      </div>
    );
  }

  return (
    <div className="clean-card overflow-hidden">
      <div className="p-4 sm:p-5 bg-surface-secondary/60 border-b border-border-subtle flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-tier-red-bg text-tier-red-text flex items-center justify-center">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-serif font-bold text-sm sm:text-base text-primary">
              {l('24 घंटे रिकवरी फॉलो-अप अलर्ट्स', '24-Hour Recovery Escalation Alerts')}
            </h2>
            <p className="text-xs text-muted">
              {l('वे मरीज जिनकी तबीयत नहीं सुधरी या दोबारा जांच जरूरी है', 'Patients needing check-in after prior consultation')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFollowUps(getAllFollowUps())}
          className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-surface border border-border-subtle cursor-pointer"
          aria-label="Refresh follow-ups"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="divide-y divide-border-subtle">
        {worsened.map((w) => (
          <div key={w.id} className="p-4 sm:p-5 bg-tier-red-bg/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-l-[#B42824]">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-tier-red-text shrink-0 mt-0.5" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-primary">{w.patientName || 'Patient'}</span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-tier-red-bg text-tier-red-text border border-tier-red-border">
                    {l('तबीयत बढ़ी / WORSENED', 'WORSENED')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-secondary mt-0.5">
                  {l('लक्षण:', 'Condition:')} <strong className="text-primary">{w.condition}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href="tel:104"
                className="btn-emergency px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 min-h-[42px]"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>{toEnglishDigits('104')}</span>
              </a>
              <button
                type="button"
                onClick={() => handleResolve(w.id)}
                className="btn-primary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 min-h-[42px] cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{l('संपर्क पूर्ण', 'Mark Contacted')}</span>
              </button>
            </div>
          </div>
        ))}

        {pending.map((p) => (
          <div key={p.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-secondary/40 transition-colors">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-tier-yellow-text shrink-0 mt-0.5" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-primary">{p.patientName || 'Patient'}</span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border">
                    {l('फ़ॉलो-अप प्रतीक्षारत', 'Pending Check-In')}
                  </span>
                </div>
                <p className="text-xs text-secondary mt-0.5">{p.condition}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleResolve(p.id)}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 min-h-[40px] shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-forest dark:text-sage" />
              <span>{l('जांच पूर्ण', 'Complete')}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
