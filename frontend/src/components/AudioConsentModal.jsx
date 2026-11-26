import React from 'react';
import { ShieldCheck, Mic, Lock, CheckCircle2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../design-system/primitives/Dialog';

/**
 * AudioConsentModal — Clinical voice processing and patient privacy consent dialog.
 * Ensures ethical, transparent voice consultation for rural users before audio capture.
 */
export default function AudioConsentModal({ isOpen, onConsent, onDecline }) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onDecline?.(); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden" showClose={true} closeAriaLabel="Close audio consent">
        {/* Header */}
        <div className="px-5 py-4 bg-surface-secondary border-b border-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-forest text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="font-serif font-bold text-sm sm:text-base text-primary">
                आवाज़ परामर्श सहमति (Voice Consent)
              </DialogTitle>
              <DialogDescription className="text-xs text-secondary">
                Patient Privacy & Medical Data Confidentiality
              </DialogDescription>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-sm text-primary leading-relaxed">
            संजीवनी AI में आपकी बात को ध्यान से सुनकर सही सलाह दी जाती है। आपकी गोपनीयता हमारी प्राथमिकता है:
          </p>

          <div className="space-y-2.5 bg-surface-secondary p-3.5 rounded-xl border border-border-subtle text-xs text-secondary">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-forest dark:text-sage shrink-0 mt-0.5" />
              <span>
                <strong>पूर्णतः गोपनीय:</strong> आपकी आवाज़ केवल लक्षणों की क्लिनिकल जांच और डॉक्टर पर्चा तैयार करने के लिए उपयोग होती है।
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Mic className="w-4 h-4 text-forest dark:text-sage shrink-0 mt-0.5" />
              <span>
                <strong>स्थानीय भाषा:</strong> आप हिन्दी, गढ़वाली या कुमाऊँनी में बेझिझक बोल सकते हैं।
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-forest dark:text-sage shrink-0 mt-0.5" />
              <span>
                <strong>नियंत्रण आपके पास:</strong> आप कभी भी माइक बंद कर सकते हैं या लिख कर बता सकते हैं।
              </span>
            </div>
          </div>

          <p className="text-xs text-secondary text-center">
            जारी रखने के लिए सहमति दें या केवल टाइप करके बात करें।
          </p>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onDecline}
              className="btn-secondary w-full sm:flex-1 py-2.5 px-3 rounded-xl text-xs cursor-pointer min-h-[44px]"
            >
              केवल लिखकर बताएं (Type Only)
            </button>
            <button
              type="button"
              onClick={onConsent}
              className="btn-primary w-full sm:flex-1 py-2.5 px-3 rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>सहमत हूँ (I Consent)</span>
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
