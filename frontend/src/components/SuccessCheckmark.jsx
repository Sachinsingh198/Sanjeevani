import React from 'react';
import { motion } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';

/**
 * SuccessCheckmark — Apple/Material-grade draw-on checkmark.
 * Uses framer-motion pathLength drawing with spring easing.
 * Respects reducedMotion.
 */
export default function SuccessCheckmark({ size = 48, className = '', strokeWidth = 3 }) {
  const { reducedMotion } = useTheme();

  return (
    <div className={`inline-flex items-center justify-center text-success ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
        aria-hidden="true"
      >
        {/* Background Circle Draw-on */}
        <motion.circle
          cx="24"
          cy="24"
          r="20"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeOpacity={0.25}
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Checkmark Path Draw-on */}
        <motion.path
          d="M14 24.5L21 31.5L34 16.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{
            duration: reducedMotion ? 0.05 : 0.4,
            delay: reducedMotion ? 0 : 0.2,
            ease: [0.16, 1, 0.3, 1]
          }}
        />
      </svg>
    </div>
  );
}
