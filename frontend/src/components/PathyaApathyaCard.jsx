import React from 'react';
import { CheckCircle2, Ban, Utensils } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function PathyaApathyaCard({ pathya = [], apathya = [] }) {
  const { l } = useLanguage();

  if ((!pathya || pathya.length === 0) && (!apathya || apathya.length === 0)) {
    return null;
  }

  return (
    <div className="clean-card mt-2.5 overflow-hidden border border-border-subtle">
      <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-surface-secondary border-b border-border-subtle flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Utensils className="w-4 h-4 text-forest dark:text-sage shrink-0" />
          <span className="text-xs font-bold text-primary break-words">
            {l('पथ्य एवं अपथ्य (आहार व दिनचर्या निर्देश)', 'Diet & Lifestyle Guidelines (Pathya & Apathya)', 'Pathya & Apathya (Diet Guide)')}
          </span>
        </div>
        <span className="text-[11px] sm:text-xs font-semibold text-muted shrink-0">CCRAS AYUSH</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle p-2.5 sm:p-3.5 gap-2.5 sm:gap-0">
        <div className="sm:pr-4 space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-tier-green-text">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{l('पथ्य: क्या खाएं व अपनाएं', 'Pathya: Recommended', 'Pathya: Kya Khaayein')}</span>
          </div>
          <ul className="space-y-1.5 text-xs text-primary">
            {pathya.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1E6B47] shrink-0 mt-1.5" />
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="pt-2.5 sm:pt-0 sm:pl-4 space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-tier-red-text">
            <Ban className="w-4 h-4 shrink-0" />
            <span>{l('अपथ्य: परहेज़ करें (क्या न खाएं)', 'Apathya: Avoid', 'Apathya: Parhez Karein')}</span>
          </div>
          <ul className="space-y-1.5 text-xs text-primary">
            {apathya.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B42824] shrink-0 mt-1.5" />
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
