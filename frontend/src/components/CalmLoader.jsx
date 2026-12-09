import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import SanjeevaniOrb from './SanjeevaniOrb';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * CalmLoader — Gentle breathing indicator with explicit request cancellation support.
 */
export default function CalmLoader({ label, onCancel }) {
  const { reducedMotion } = useTheme();
  const { l } = useLanguage();
  const displayLabel = label || l('संजीवनी सलाह तैयार कर रही है…', 'Preparing health guidance…');

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? { duration: 0.01 } : { duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-wrap items-center gap-2.5 justify-start"
    >
      <SanjeevaniOrb state="thinking" size={28} />
      <div className="bg-surface border border-border-subtle rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-xs flex items-center gap-3">
        {!reducedMotion && (
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage animate-pulse" />
            <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage animate-pulse [animation-delay:0.2s]" />
          </span>
        )}
        <span className="text-xs text-secondary font-medium">{displayLabel}</span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] px-3 py-1 rounded-xl bg-surface-secondary hover:bg-tier-red-bg text-secondary hover:text-tier-red-text border border-border-subtle text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
            aria-label={l('अनुरोध रोकें', 'Cancel request')}
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>{l('रोकें', 'Cancel')}</span>
          </button>
        )}
      </div>
    </motion.div>
  );
}
