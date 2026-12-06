import React from 'react';
import { motion } from 'framer-motion';
import SanjeevaniOrb from './SanjeevaniOrb';
import { useTheme } from '../context/ThemeContext';

/**
 * CalmLoader — replaces the old 3-dot TypingIndicator.
 *
 * Rapid bouncing dots read as "hurry up" — the opposite of what a worried
 * patient needs while the triage engine (LLM + vector search) thinks.
 * Instead we show the breathing orb with a one-line reassurance, so the
 * wait itself feels like a small pause to breathe rather than a stall.
 */
export default function CalmLoader({ label = 'Sanjeevani soch rahi hai…' }) {
  const { reducedMotion } = useTheme();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="flex items-center gap-3 justify-start"
    >
      <SanjeevaniOrb state="thinking" size={28} />
      <div className="bg-surface border border-border-subtle rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-xs flex items-center gap-2.5">
        <span className="flex items-center gap-1" aria-hidden="true">
          <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage animate-bounce [animation-delay:-0.25s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage animate-bounce [animation-delay:-0.12s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage animate-bounce" />
        </span>
        <span className="text-xs text-secondary font-medium">{label}</span>
      </div>
    </motion.div>
  );
}
