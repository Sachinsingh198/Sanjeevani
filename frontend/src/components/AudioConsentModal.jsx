import React from 'react';
import { ShieldCheck, Mic, Lock, CheckCircle2, X } from 'lucide-react';

/**
 * AudioConsentModal — Clinical voice processing and patient privacy consent dialog.
 * Ensures ethical, transparent voice consultation for rural users before audio capture.
 */
export default function AudioConsentModal({ isOpen, onConsent, onDecline }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fadeIn select-none">
      <div className="relative w-full max-w-md clean-card border border-border-subtle shadow-card overflow-hidden">
        
        {/* Header */}
        <div className="px-5 py-4 bg-surface-secondary border-b border-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-forest text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-sm sm:text-base text-primary">
                आवाज़ परामर्श सहमति (Voice Consent)
              </h3>
              <p className="text-[10px] text-secondary">
                Patient Privacy & Medical Data Confidentiality
              </p>
            </div>
          </div>
          <button
            onClick={onDecline}
            className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-secondary hover:text-primary transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-sm text-primary leading-relaxed">
            संजीवनी AI में आपकी बात को ध्यान से सुनकर सही सलाह दी जाती है। आपकी गोपनीयता हमारी प्राथमिकता है:
          </p>

          <div className="space-y-2.5 bg-surface-secondary p-3.5 rounded-xl border border-border-subtle text-xs text-secondary">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-forest shrink-0 mt-0.5" />
              <span>
                <strong>पूर्णतः गोपनीय:</strong> आपकी आवाज़ केवल लक्षणों की क्लिनिकल जांच और डॉक्टर पर्चा तैयार करने के लिए उपयोग होती है।
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Mic className="w-4 h-4 text-forest shrink-0 mt-0.5" />
              <span>
                <strong>स्थानीय भाषा:</strong> आप हिन्दी, गढ़वाली या कुमाऊँनी में बेझिझक बोल सकते हैं।
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-forest shrink-0 mt-0.5" />
              <span>
                <strong>नियंत्रण आपके पास:</strong> आप कभी भी माइक बंद कर सकते हैं या लिख कर बता सकते हैं।
              </span>
            </div>
          </div>

          <p className="text-[11px] text-secondary text-center">
            जारी रखने के लिए सहमति दें या केवल टाइप करके बात करें।
          </p>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onDecline}
              className="btn-secondary w-full sm:flex-1 py-2.5 px-3 rounded-xl text-xs cursor-pointer"
            >
              केवल लिखकर बताएं (Type Only)
            </button>
            <button
              type="button"
              onClick={onConsent}
              className="btn-primary w-full sm:flex-1 py-2.5 px-3 rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>सहमत हूँ (I Consent)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
