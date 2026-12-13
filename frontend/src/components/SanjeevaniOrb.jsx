import React, { useEffect, useId } from 'react';
import { useTheme } from '../context/ThemeContext';
import { motion } from 'framer-motion';

/**
 * SanjeevaniOrb 2.0 — Organic Himalayan Voice & Clinical Triage Indicator.
 * Harmonized with Deep Pine (#123B32), Sage (#2C5E50), Terracotta (#D58B62),
 * Slate Info (#225E7C), and MTS Crimson (#B42824) strictly for emergency state.
 * Respects reducedMotion & uses role="presentation"/aria-hidden unless interactive.
 */
const STATE_PALETTE = {
  disconnected: { core: ['#aebcc9', '#5b7182', '#2c3843'], ring: '#8799aa', halo: '#bac8cf' },
  idle: {
    core: ['#4A9B7F', '#1F5143', '#123B32'],
    ring: '#2C5E50',
    halo: '#84CBA8',
  },
  listening: {
    core: ['#F0B995', '#D58B62', '#9C4B28'],
    ring: '#C2653E',
    halo: '#F2BC94',
  },
  thinking: {
    core: ['#86BDD6', '#225E7C', '#143C50'],
    ring: '#225E7C',
    halo: '#6CB4D4',
  },
  processing: {
    core: ['#86BDD6', '#225E7C', '#143C50'],
    ring: '#225E7C',
    halo: '#6CB4D4',
  },
  speaking: {
    core: ['#7ED7AD', '#1E6B47', '#123B32'],
    ring: '#1E6B47',
    halo: '#6FD0A3',
  },
  emergency: {
    core: ['#F87171', '#B42824', '#7F1D1D'],
    ring: '#B42824',
    halo: '#EF4444',
  },
};

export default function SanjeevaniOrb({
  state = 'idle',
  size = 110,
  amplitude = 0,
  label,
  showLabel = false,
  onClick,
  className = '',
}) {
  const palette = STATE_PALETTE[state] || STATE_PALETTE.idle;
  const uid = useId();
  const { reducedMotion, saveData } = useTheme();
  const still = reducedMotion || saveData || size < 40;

  const isEmergency = state === 'emergency';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking' || state === 'processing';
  const isSpeaking = state === 'speaking';

  useEffect(() => {
    if (isEmergency && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate([100, 50, 100]);
      } catch {}
    }
  }, [isEmergency]);

  const amp = Math.min(Math.max(amplitude || 0, 0), 1);
  const coreScale = still ? 1 : isSpeaking ? 1 + amp * 0.18 : isListening ? 1 + amp * 0.12 : 1;

  const stateText = {
    idle: 'Taiyar',
    listening: 'Sun raha hoon…',
    thinking: 'Soch raha hoon…',
    processing: 'Soch raha hoon…',
    speaking: 'Bol raha hoon…',
    emergency: '108 SOS',
  }[state] || '';

  return (
    <div
      className={`inline-flex flex-col items-center gap-1.5 select-none ${className}`}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick(e);
              }
            }
          : undefined
      }
      tabIndex={onClick ? 0 : undefined}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
      role={onClick ? 'button' : 'presentation'}
      aria-hidden={onClick ? undefined : true}
      aria-label={onClick ? label || `Sanjeevani voice control: ${state}` : undefined}
    >
      <motion.div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        animate={{ scale: coreScale }}
        transition={{ type: 'spring', stiffness: 280, damping: 22 }}
      >
        <svg
          viewBox="-14 -14 108 108"
          width="100%"
          height="100%"
          overflow="visible"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <radialGradient id={uid} cx="38%" cy="34%" r="65%">
              <stop offset="0%" stopColor={palette.core[0]} />
              <stop offset="55%" stopColor={palette.core[1]} />
              <stop offset="100%" stopColor={palette.core[2]} />
            </radialGradient>
          </defs>

          {/* Outer gentle halo ring */}
          <motion.circle
            cx="40"
            cy="40"
            r="44"
            fill="none"
            stroke={palette.halo}
            strokeWidth="1.5"
            animate={still || state !== 'idle' ? { opacity: .55, scale: coreScale } :
              { opacity: [.35,.65,.35], scale: [1,1.04,1] }}
            transition={still || state !== 'idle' ? { duration: .12 } :
              { duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '40px 40px' }}
          />

          {/* Orbit / dashed meridian ring */}
          <motion.circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke={palette.ring}
            strokeWidth="1.5"
            strokeDasharray="6 6"
            opacity={0.5}
            animate={!still && isThinking ? { rotate: 360 } : { rotate: 0 }}
            transition={!still && isThinking ? { duration: 4.5, repeat: Infinity, ease: 'linear' } : { duration: 0.4 }}
            style={{ transformOrigin: '40px 40px' }}
          />

          {/* Core Botanical Orb Sphere */}
          <circle cx="40" cy="40" r="30" fill={`url(#${uid})`} />

          {/* Himalayan Sanjeevani Leaf Crest Inside */}
          <path
            d="M40 53 C40 53 31 46.5 31 37.5 C31 32 35.5 28.5 40 31.5 C44.5 28.5 49 32 49 37.5 C49 46.5 40 53 40 53 Z"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
          <path
            d="M40 35 V49.5 M40 41.5 L44.5 38 M40 44.5 L35.5 41"
            stroke={palette.core[2]}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </motion.div>

      {showLabel && (label || stateText) && (
        <span className="text-xs font-semibold text-secondary">{label || stateText}</span>
      )}
    </div>
  );
}
