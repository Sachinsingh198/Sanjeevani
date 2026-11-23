import React from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';

/**
 * MountainRidge — the redesign's single recurring structural motif: a
 * hairline silhouette of the Garhwal ridgeline with subtle 2-layer parallax.
 *
 * Appears ONCE per page (behind hero or header), never tiled as decoration.
 *
 * tone: 'pine' (default, quiet) | 'stone' (for use on dark surfaces)
 */
export default function MountainRidge({ tone = 'pine', className = '' }) {
  const fill = tone === 'stone' ? '#F5F0E6' : 'var(--sage)';
  const opacity = tone === 'stone' ? 0.14 : 0.16;

  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();

  // Gentle 2-layer parallax: layer 1 drifts by 18px, layer 2 drifts by 36px over 600px scroll
  const y1 = useTransform(scrollY, [0, 600], [0, shouldReduceMotion ? 0 : 18]);
  const y2 = useTransform(scrollY, [0, 600], [0, shouldReduceMotion ? 0 : 36]);

  return (
    <svg
      viewBox="0 0 1200 220"
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
    >
      {/* Back ridge layer (moves slower) */}
      <motion.path
        style={{ y: y1 }}
        d="M0 205 L120 140 L210 185 L320 100 L420 180 L540 120 L650 195 L760 80 L870 175 L980 130 L1090 190 L1200 150 L1200 220 L0 220 Z"
        fill={fill}
        opacity={opacity * 0.65}
      />
      {/* Front ridge layer (moves slightly faster) */}
      <motion.path
        style={{ y: y2 }}
        d="M0 190 L90 110 L160 160 L260 60 L340 150 L430 90 L520 170 L610 40 L700 140 L780 95 L860 175 L950 70 L1040 155 L1120 100 L1200 180 L1200 220 L0 220 Z"
        fill={fill}
        opacity={opacity}
      />
    </svg>
  );
}
