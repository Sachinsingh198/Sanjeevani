import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle2, AlertTriangle, PhoneCall, X, ThumbsUp, ArrowRight } from 'lucide-react';
import { getPendingFollowUp, updateFollowUpStatus } from '../lib/followUpStore';
import { useLanguage } from '../context/LanguageContext';

export default function FollowUpBanner({ onEscalate }) {
  const { l } = useLanguage();
  const [followUp, setFollowUp] = useState(null);
  const [feedbackGiven, setFeedbackGiven] = useState(null);

  useEffect(() => {
    const pending = getPendingFollowUp();
    if (pending) {
      setFollowUp(pending);
    }
  }, []);

  if (!followUp) return null;

  const handleOutcome = (outcome) => {
    updateFollowUpStatus(followUp.id, outcome);
    setFeedbackGiven(outcome);

    if (outcome === 'worsened') {
      onEscalate?.(followUp);
    } else {
      setTimeout(() => setFollowUp(null), 4000);
    }
  };

  const handleDismiss = () => {
    updateFollowUpStatus(followUp.id, 'dismissed');
    setFollowUp(null);
  };

  return (
    <div className="clean-card p-3 sm:p-4 shrink-0 mx-3 sm:mx-4 mt-2 border border-border-subtle shadow-card animate-fadeIn">
      <div className="flex items-start justify-between gap-2">
        
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-forest/10 text-forest dark:text-sage shrink-0 mt-0.5">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-forest dark:text-sage">
                {l('24 घंटे रिकवरी फॉलो-अप', '24-Hour Recovery Follow-Up', '24-Hour Recovery Follow-Up')}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-secondary border border-border-subtle font-semibold text-primary">
                {followUp.condition}
              </span>
            </div>

            <p className="text-xs font-bold text-primary mt-0.5">
              {l(
                `${followUp.patientName || 'आपकी'} तबीयत अब कैसी है? क्या आराम मिला?`,
                `How is ${followUp.patientName || 'your'} condition now? Any improvement?`,
                `${followUp.patientName || 'Aapki'} tabiyat ab kaisi hai? Aaram mila?`
              )}
            </p>
          </div>
        </div>

        <button
          onClick={handleDismiss}
          className="text-secondary hover:text-primary p-1 cursor-pointer"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Outcome Feedback Buttons */}
      {!feedbackGiven ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => handleOutcome('recovered')}
            className="btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{l('बिल्कुल ठीक हैं', 'Fully Recovered', 'Bilkul Theek')}</span>
          </button>

          <button
            onClick={() => handleOutcome('improving')}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>{l('थोड़ा आराम है', 'Slightly Better', 'Thoda Aaram Hai')}</span>
          </button>

          <button
            onClick={() => handleOutcome('worsened')}
            className="btn-emergency flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{l('आराम नहीं / तकलीफ बढ़ी', 'Worsened / No Relief', 'Aaram Nahi / Takleef Badhi')}</span>
          </button>
        </div>
      ) : feedbackGiven === 'recovered' ? (
        <div className="mt-2.5 p-2 bg-forest/10 border border-forest/20 rounded-xl text-xs text-forest dark:text-sage font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            {l('बहुत अच्छा! स्वास्थ्य बनाए रखने के लिए संतुलित आहार व गुनगुने पानी का सेवन जारी रखें।', 'Wonderful news! Maintain adequate hydration and wholesome diet to stay healthy.', 'Bahut badhiya! Healthy aahar aur gunguna paani jaari rakhein.')}
          </span>
        </div>
      ) : feedbackGiven === 'improving' ? (
        <div className="mt-2.5 p-2 bg-warning/10 border border-warning/20 rounded-xl text-xs text-warning font-bold flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          <span>
            {l('अच्छी प्रगति है! घरेलू काढ़ा / नुस्खा 1-2 दिन और जारी रखें।', 'Good progress! Continue the prescribed home remedy for 1-2 more days.', 'Achha progress hai! Nuskha 1-2 din aur continue rakhein.')}
          </span>
        </div>
      ) : (
        <div className="mt-2.5 p-2.5 bg-emergency/10 border border-emergency/30 rounded-xl text-xs text-emergency font-bold space-y-1.5">
          <div className="flex items-center gap-2 text-emergency">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{l('चेतावनी: लक्षण 24 घंटे में नहीं सुधरे हैं। तुरंत नजदीकी PHC चिकित्सक को दिखाएं।', 'Warning: Symptoms have not resolved in 24h. Please visit your nearest PHC doctor immediately.', 'Warning: Lakshan improve nahi hue. Turant PHC doctor ko dikhayein.')}</span>
          </div>
          <div className="flex gap-2">
            <a
              href="tel:104"
              className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px]"
            >
              <PhoneCall className="w-3 h-3" />
              <span>104 Medical Advice</span>
            </a>
            <a
              href="tel:108"
              className="btn-emergency inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px]"
            >
              <PhoneCall className="w-3 h-3" />
              <span>108 Emergency</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
