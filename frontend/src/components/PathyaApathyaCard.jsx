import React from 'react';
import { CheckCircle2, Ban, Utensils, AlertOctagon } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function PathyaApathyaCard({ pathya = [], apathya = [], condition = '' }) {
  const { l } = useLanguage();

  if ((!pathya || pathya.length === 0) && (!apathya || apathya.length === 0)) {
    return null;
  }

  return (
    <div className="clean-card mt-3 overflow-hidden border border-border-subtle shadow-card">
      {/* Header */}
      <div className="px-4 py-2.5 bg-surface-secondary border-b border-border-subtle flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Utensils className="w-4 h-4 text-forest dark:text-sage" />
          <span className="text-xs font-bold text-primary">
            {l('पथ्य एवं अपथ्य (आहार व दिनचर्या निर्देश)', 'Diet & Lifestyle Guidelines (Pathya & Apathya)', 'Pathya & Apathya (Diet & Lifestyle Guide)')}
          </span>
        </div>
        <span className="text-[10px] font-semibold text-secondary">
          CCRAS AYUSH
        </span>
      </div>

      {/* Grid: Pathya (Left) & Apathya (Right) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle p-3 gap-3 sm:gap-0">
        
        {/* Pathya (Do / Consume) */}
        <div className="sm:pr-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-forest dark:text-sage">
            <CheckCircle2 className="w-4 h-4 text-forest dark:text-sage shrink-0" />
            <span>{l('पथ्य: क्या खाएं व अपनाएं', 'Pathya: What to Eat & Follow', 'Pathya: Kya Khaayein Aur Follow Karein')}</span>
          </div>
          <ul className="space-y-1.5 text-xs text-primary">
            {pathya.map((item, idx) => (
              <li key={idx} className="flex items-start gap-1.5 text-[11px] leading-snug">
                <span className="text-forest dark:text-sage font-bold shrink-0 mt-0.5">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Apathya (Don't / Avoid) */}
        <div className="pt-2 sm:pt-0 sm:pl-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emergency">
            <Ban className="w-4 h-4 text-emergency shrink-0" />
            <span>{l('अपथ्य: परहेज़ करें (क्या न खाएं)', 'Apathya: Foods & Habits to Avoid', 'Apathya: Parhez Karein (Kya Na Khayein)')}</span>
          </div>
          <ul className="space-y-1.5 text-xs text-primary">
            {apathya.map((item, idx) => (
              <li key={idx} className="flex items-start gap-1.5 text-[11px] leading-snug">
                <span className="text-emergency font-bold shrink-0 mt-0.5">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

      </div>
    </div>
  );
}
