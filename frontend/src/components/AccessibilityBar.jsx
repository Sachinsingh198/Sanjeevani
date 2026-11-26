import React from 'react';
import { Minus, Plus, Sun } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

/**
 * AccessibilityBar — compact clinical accessibility controls.
 * Adjusts rem-based root font scaling (0.9x-1.4x), toggles Dhoop Sunlight High-Contrast mode,
 * and switches cleanly between EN / हिं (Hindi) / Hing (Hinglish).
 */
export default function AccessibilityBar({ scale: propScale, onScaleChange, lang: propLang, onLangChange, compact = false }) {
  const langCtx = useLanguage();
  const themeCtx = useTheme();
  const rawLang = propLang || langCtx?.lang || 'hi';
  const currentLang = rawLang === 'hing' ? 'hinglish' : rawLang;
  const scale = propScale ?? langCtx?.textScale ?? 1.0;
  const handleScale = onScaleChange || langCtx?.setTextScale;
  const highContrast = themeCtx?.highContrast || false;
  const toggleHighContrast = themeCtx?.toggleHighContrast;

  const handleSelectLang = (selected) => {
    if (onLangChange) {
      onLangChange(selected);
    } else if (langCtx?.setLang) {
      langCtx.setLang(selected);
    }
  };

  const isEn = currentLang === 'en';

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 select-none"
      role="toolbar"
      aria-label={isEn ? 'Accessibility options' : 'सुगमता विकल्प'}
    >
      {/* Font Size Adjuster */}
      {!compact && (
        <div className="flex items-center bg-surface border border-border-subtle rounded-xl h-10 px-1 shadow-2xs">
          <button
            type="button"
            onClick={() => handleScale && handleScale(Math.max(0.9, +(scale - 0.1).toFixed(1)))}
            className="min-w-[36px] h-8 flex items-center justify-center text-secondary hover:text-primary hover:bg-surface-secondary rounded-lg transition-colors cursor-pointer"
            aria-label={isEn ? 'Decrease text size' : 'छोटा अक्षर'}
            title={isEn ? 'Decrease text size' : 'छोटा अक्षर'}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-mono font-bold text-primary px-1.5 min-w-[38px] text-center" aria-live="polite">
            {scale.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => handleScale && handleScale(Math.min(1.4, +(scale + 0.1).toFixed(1)))}
            className="min-w-[36px] h-8 flex items-center justify-center text-secondary hover:text-primary hover:bg-surface-secondary rounded-lg transition-colors cursor-pointer"
            aria-label={isEn ? 'Increase text size' : 'बड़ा अक्षर'}
            title={isEn ? 'Increase text size' : 'बड़ा अक्षर'}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* High Contrast (Dhoop Sunlight) Mode Toggle */}
      {toggleHighContrast && (
        <button
          type="button"
          onClick={toggleHighContrast}
          className={`flex items-center gap-1.5 h-10 px-3 rounded-xl border transition-all cursor-pointer text-xs font-bold ${
            highContrast
              ? 'bg-forest text-white border-black ring-2 ring-amber-400'
              : 'bg-surface border-border-subtle hover:border-border-strong text-primary shadow-2xs'
          }`}
          aria-pressed={highContrast}
          aria-label={isEn ? 'Toggle high-contrast sunlight mode' : 'धूप मोड (High Contrast)'}
          title={isEn ? 'Sunlight High-Contrast Mode' : 'धूप में स्पष्ट देखने हेतु'}
        >
          <Sun className="w-3.5 h-3.5 text-terracotta dark:text-amber-400 shrink-0" />
          <span className="hidden sm:inline">{isEn ? (highContrast ? 'Sun ON' : 'Sunlight') : (highContrast ? 'धूप ON' : 'धूप')}</span>
        </button>
      )}

      {/* 3-Mode Language Selector: EN | हिं | Hing */}
      <div
        className="flex items-center bg-surface border border-border-subtle rounded-xl p-0.5 h-10 shadow-2xs"
        role="group"
        aria-label="Language Mode Selector"
      >
        {[
          { id: 'en', label: 'EN', title: 'Pure English' },
          { id: 'hi', label: 'हिं', title: 'शुद्ध हिंदी' },
          { id: 'hinglish', label: 'Hing', title: 'Hinglish (Roman Hindi)' },
        ].map((item) => {
          const active = currentLang === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectLang(item.id)}
              className={`h-full min-w-[38px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-forest text-white shadow-xs'
                  : 'text-secondary hover:text-primary hover:bg-surface-secondary'
              }`}
              title={item.title}
              aria-pressed={active}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
