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
      <SanjeevaniOrb state="thinking" size={32} />
      <div className="bg-[color:var(--bg-card)] border border-border-subtle rounded-2xl rounded-bl-none px-4 py-3 shadow-xs">
        <span className="text-xs text-muted italic animate-pulse-gentle">{label}</span>
      </div>
    </motion.div>
  );
}
