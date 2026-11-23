import React from 'react';
import { Minus, Plus, Eye } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

/**
 * AccessibilityBar — global accessibility controls.
 * Bumps rem-based root text size up/down, toggles high-contrast sunlight mode,
 * and provides a 3-mode language switcher:
 * - 'EN': Pure English
 * - 'हिं': Pure Hindi (Devanagari with 0-9 digits)
 * - 'Hing': Hinglish (Hindi language in English alphabet)
 */
export default function AccessibilityBar({ scale: propScale, onScaleChange, lang: propLang, onLangChange }) {
  const langCtx = useLanguage();
  const themeCtx = useTheme();
  const currentLang = propLang || langCtx?.lang || 'hi';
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
    <div className="flex items-center gap-1.5 select-none" role="toolbar" aria-label={isEn ? "Accessibility options" : "सुगमता विकल्प"}>
      {/* Font Size Adjuster */}
      <div className="flex items-center bg-surface border border-border-subtle rounded-xl overflow-hidden h-11 px-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => handleScale && handleScale(Math.max(0.9, +(scale - 0.1).toFixed(1)))}
          className="min-w-[40px] h-full flex items-center justify-center text-secondary hover:text-primary transition-colors cursor-pointer rounded-lg hover:bg-black/5 dark:hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-primary outline-none"
          aria-label={isEn ? "Decrease text size" : "छोटा अक्षर"}
          title={isEn ? "Decrease text size" : "छोटा अक्षर"}
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="text-xs font-bold text-primary px-2 min-w-[34px] text-center" aria-live="polite">
          {scale.toFixed(1)}x
        </span>
        <button
          type="button"
          onClick={() => handleScale && handleScale(Math.min(1.4, +(scale + 0.1).toFixed(1)))}
          className="min-w-[40px] h-full flex items-center justify-center text-secondary hover:text-primary transition-colors cursor-pointer rounded-lg hover:bg-black/5 dark:hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-primary outline-none"
          aria-label={isEn ? "Increase text size" : "बड़ा अक्षर"}
          title={isEn ? "Increase text size" : "बड़ा अक्षर"}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* High Contrast Mode Toggle */}
      {toggleHighContrast && (
        <button
          type="button"
          onClick={toggleHighContrast}
          className={`flex items-center gap-1.5 h-11 px-3.5 rounded-xl border transition-all cursor-pointer text-xs font-bold focus-visible:ring-2 focus-visible:ring-primary outline-none ${
            highContrast
              ? 'bg-black text-white border-black ring-2 ring-yellow-400 font-bold'
              : 'bg-surface border-border-subtle hover:border-border-strong text-primary shadow-2xs'
          }`}
          aria-pressed={highContrast}
          aria-label={isEn ? "Toggle high-contrast sunlight mode" : "धूप में स्पष्ट देखने हेतु"}
          title={isEn ? (highContrast ? "High Contrast Active" : "High Contrast Mode") : (highContrast ? "धूप मोड सक्रिय" : "धूप मोड")}
        >
          <Eye className="w-4 h-4 text-gold-warm" />
          <span className="hidden md:inline text-xs">{isEn ? (highContrast ? 'Sun ON' : 'Sun') : (highContrast ? 'धूप ON' : 'धूप')}</span>
        </button>
      )}

      {/* 3-Mode Language Selector: EN | हिं | Hing */}
      <div
        className="flex items-center bg-surface border border-border-subtle rounded-xl p-0.5 h-11 shadow-2xs"
        role="group"
        aria-label="Language Mode Selector"
      >
        <button
          type="button"
          onClick={() => handleSelectLang('en')}
          className={`h-full min-w-[38px] px-3 rounded-lg text-xs font-bold transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-primary outline-none ${
            currentLang === 'en'
              ? 'bg-sage text-white shadow-xs'
              : 'text-secondary hover:text-primary hover:bg-black/5 dark:hover:bg-white/5'
          }`}
          title="Pure English (100% English)"
          aria-pressed={currentLang === 'en'}
        >
          EN
        </button>

        <button
          type="button"
          onClick={() => handleSelectLang('hi')}
          className={`h-full min-w-[38px] px-3 rounded-lg text-xs font-bold transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-primary outline-none ${
            currentLang === 'hi'
              ? 'bg-sage text-white shadow-xs'
              : 'text-secondary hover:text-primary hover:bg-black/5 dark:hover:bg-white/5'
          }`}
          title="Pure Hindi (शुद्ध हिंदी)"
          aria-pressed={currentLang === 'hi'}
        >
          हिं
        </button>

        <button
          type="button"
          onClick={() => handleSelectLang('hing')}
          className={`h-full min-w-[38px] px-3 rounded-lg text-xs font-bold transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-primary outline-none ${
            currentLang === 'hing'
              ? 'bg-sage text-white shadow-xs'
              : 'text-secondary hover:text-primary hover:bg-black/5 dark:hover:bg-white/5'
          }`}
          title="Hinglish (Hindi written in English)"
          aria-pressed={currentLang === 'hing'}
        >
          Hing
        </button>
      </div>
    </div>
  );
}
