import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle2, AlertTriangle, PhoneCall, X, ThumbsUp } from 'lucide-react';
import { getPendingFollowUp, updateFollowUpStatus } from '../lib/followUpStore';
import { useLanguage } from '../context/LanguageContext';

export default function FollowUpBanner({ onEscalate }) {
  const { l, toEnglishDigits } = useLanguage();
  const [followUp, setFollowUp] = useState(null);
  const [feedbackGiven, setFeedbackGiven] = useState(null);

  useEffect(() => {
    const pending = getPendingFollowUp();
    if (pending) setFollowUp(pending);
  }, []);

  if (!followUp) return null;

  const handleOutcome = (outcome) => {
    updateFollowUpStatus(followUp.id, outcome);
    setFeedbackGiven(outcome);
    if (outcome === 'worsened') {
      onEscalate?.(followUp);
    } else {
      setTimeout(() => setFollowUp(null), 3500);
    }
  };

  const handleDismiss = () => {
    updateFollowUpStatus(followUp.id, 'dismissed');
    setFollowUp(null);
  };

  return (
    <div className="clean-card p-3.5 sm:p-4 mx-3 sm:mx-4 mt-2.5 border border-forest/20 bg-surface shadow-card animate-fadeIn">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
                {l('24 घंटे स्वास्थ्य फॉलो-अप', '24-Hour Recovery Check-In')}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-surface-secondary border border-border-subtle font-semibold text-primary">
                {followUp.condition}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-semibold text-primary mt-1">
              {l(
                `${followUp.patientName || 'आपकी'} तबीयत अब कैसी है? क्या आराम मिला?`,
                `How is ${followUp.patientName || 'your'} recovery progressing?`
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-surface-secondary cursor-pointer"
          aria-label={l('बंद करें', 'Dismiss follow-up reminder')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!feedbackGiven ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleOutcome('recovered')}
            className="btn-primary flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs min-h-[40px] cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{l('बिल्कुल ठीक हैं', 'Fully Recovered')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleOutcome('improving')}
            className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs min-h-[40px] cursor-pointer"
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>{l('थोड़ा आराम है', 'Improving')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleOutcome('worsened')}
            className="btn-emergency flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs min-h-[40px] cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{l('आराम नहीं / तकलीफ बढ़ी', 'Worsened / No Relief')}</span>
          </button>
        </div>
      ) : feedbackGiven === 'worsened' ? (
        <div className="mt-3 p-3 rounded-xl bg-tier-red-bg border border-tier-red-border flex flex-wrap items-center justify-between gap-2 text-xs text-tier-red-text font-semibold">
          <span>{l('लक्षण बढ़ने पर नजदीकी PHC या 108/104 से तुरंत सहायता लें।', 'Because symptoms worsened, please contact a PHC doctor or helpline immediately.')}</span>
          <a href="tel:104" className="btn-emergency px-3 py-1.5 rounded-lg text-xs inline-flex items-center gap-1">
            <PhoneCall className="w-3.5 h-3.5" />
            <span>{toEnglishDigits('104')}</span>
          </a>
        </div>
      ) : (
        <p className="mt-2.5 text-xs font-semibold text-tier-green-text">
          {l('जानकारी दर्ज हो गई है। अपना ध्यान रखें।', 'Feedback recorded. Wishing you a steady recovery.')}
        </p>
      )}
    </div>
  );
}
