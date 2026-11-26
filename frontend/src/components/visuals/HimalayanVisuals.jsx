import React from 'react';
import { motion } from 'framer-motion';

/**
 * HimalayanHeroIllustration — Editorial SVG landscape & healthcare motif.
 * Communicates sanctuary, mountain terrain, pulse care, and calm trust.
 */
export function HimalayanHeroIllustration({ reducedMotion = false, className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`relative rounded-3xl border border-border-subtle bg-surface overflow-hidden shadow-card ${className}`}
    >
      <svg
        viewBox="0 0 640 460"
        className="w-full h-auto block select-none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="skyWash" x1="0" y1="0" x2="640" y2="460" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--sage-wash)" />
            <stop offset="55%" stopColor="var(--mist)" />
            <stop offset="100%" stopColor="var(--surface-secondary)" />
          </linearGradient>
          <linearGradient id="ridgeFar" x1="320" y1="120" x2="320" y2="360" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--sage)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--sage)" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="ridgeMid" x1="320" y1="180" x2="320" y2="420" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--forest)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--forest)" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id="ridgeNear" x1="320" y1="250" x2="320" y2="460" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--forest)" />
            <stop offset="100%" stopColor="var(--forest-deep)" />
          </linearGradient>
        </defs>

        {/* Dawn sky canvas */}
        <rect width="640" height="460" fill="url(#skyWash)" />

        {/* Subtle topographic rings */}
        <circle cx="490" cy="110" r="64" fill="var(--terracotta)" fillOpacity="0.14" />
        <circle cx="490" cy="110" r="40" fill="var(--terracotta)" fillOpacity="0.88" />
        <circle cx="490" cy="110" r="96" stroke="var(--terracotta)" strokeOpacity="0.22" strokeDasharray="4 6" strokeWidth="1.5" />

        {/* Distant Himalayan peaks */}
        <path
          d="M0 285 L95 205 L178 242 L286 135 L390 220 L482 155 L575 215 L640 175 L640 460 L0 460 Z"
          fill="url(#ridgeFar)"
        />

        {/* Mid Deodar ridge */}
        <path
          d="M0 325 L75 270 L165 305 L245 235 L340 285 L430 220 L535 280 L640 245 L640 460 L0 460 Z"
          fill="url(#ridgeMid)"
        />

        {/* Foreground dark pine slope */}
        <path
          d="M0 365 Q130 315 260 350 T510 330 L640 350 L640 460 L0 460 Z"
          fill="url(#ridgeNear)"
        />

        {/* Community Health Sanctuary pavilion on ridge */}
        <g transform="translate(116, 268)">
          <rect x="0" y="22" width="84" height="52" rx="6" fill="var(--surface)" stroke="var(--forest)" strokeWidth="2.5" />
          <path d="M-8 24 L42 -4 L92 24 Z" fill="var(--terracotta)" stroke="var(--forest)" strokeWidth="2.5" strokeLinejoin="round" />
          {/* Medical cross sign */}
          <rect x="33" y="34" width="18" height="18" rx="4" fill="var(--sage-wash)" />
          <path d="M42 38 V48 M37 43 H47" stroke="var(--forest)" strokeWidth="2.5" strokeLinecap="round" />
          {/* Warm doorway */}
          <rect x="35" y="57" width="14" height="17" rx="3" fill="var(--forest)" />
        </g>

        {/* Vital Pulse Wave arcing cleanly over mountains */}
        <motion.path
          d="M28 246 H196 L216 246 L232 212 L248 274 L264 198 L280 264 L296 246 H430"
          stroke="var(--forest)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.82"
          initial={reducedMotion ? false : { pathLength: 0.2, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 0.85 }}
          transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Sanjeevani Leaf Seal at bottom-right crest */}
        <g transform="translate(490, 355)">
          <circle cx="32" cy="32" r="28" fill="var(--surface)" fillOpacity="0.14" stroke="#E8EFE8" strokeOpacity="0.35" strokeWidth="1.5" />
          <path
            d="M32 48 C32 48 16 40 16 25 C16 17 24 12 32 18 C40 12 48 17 48 25 C48 40 32 48 32 48 Z"
            fill="#E8EFE8"
            fillOpacity="0.92"
          />
          <path d="M32 22 V43 M32 30 L38 25 M32 35 L25 30" stroke="var(--forest)" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Quiet mist contour accents */}
        <path
          d="M250 398 Q360 382 470 400 T640 390"
          stroke="#E8EFE8"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          strokeDasharray="6 6"
          fill="none"
        />
      </svg>
    </div>
  );
}

/**
 * ScreeningGuideSVG — Anatomical capture guide diagrams per screening modality.
 */
export function ScreeningGuideSVG({ type = 'ANEMIA', className = '' }) {
  if (type === 'ANEMIA' || type === 'JAUNDICE') {
    const isJaundice = type === 'JAUNDICE';
    return (
      <svg viewBox="0 0 220 130" className={`w-full max-w-[220px] h-auto ${className}`} aria-hidden="true">
        <rect x="4" y="4" width="212" height="122" rx="16" fill="var(--sage-wash)" stroke="var(--border-subtle)" />
        {/* Eye outline */}
        <path
          d="M35 64 Q110 20 185 64 Q110 108 35 64 Z"
          fill="#FFFFFF"
          stroke="var(--forest)"
          strokeWidth="2.5"
        />
        {/* Iris & pupil */}
        <circle cx="110" cy="60" r="20" fill="var(--forest)" fillOpacity="0.85" />
        <circle cx="110" cy="60" r="9" fill="#0B1412" />
        <circle cx="116" cy="54" r="3.5" fill="#FFFFFF" />
        {/* Highlighted target zone */}
        {isJaundice ? (
          <>
            <path d="M55 62 Q75 48 88 58 Q75 74 55 62 Z" fill="#FDE68A" fillOpacity="0.7" stroke="#B45309" strokeWidth="1.5" strokeDasharray="3 2" />
            <text x="110" y="114" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="700">
              Sclera (White Zone) • Natural Light
            </text>
          </>
        ) : (
          <>
            <path d="M64 79 Q110 100 156 79 Q110 89 64 79 Z" fill="#FCA5A5" stroke="#B91C1C" strokeWidth="1.5" />
            <path d="M110 88 V103 M105 98 L110 104 L115 98" stroke="#B91C1C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <text x="110" y="117" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="700">
              Gently Pull Lower Eyelid Down
            </text>
          </>
        )}
      </svg>
    );
  }

  if (type === 'ORAL') {
    return (
      <svg viewBox="0 0 220 130" className={`w-full max-w-[220px] h-auto ${className}`} aria-hidden="true">
        <rect x="4" y="4" width="212" height="122" rx="16" fill="var(--sage-wash)" stroke="var(--border-subtle)" />
        <ellipse cx="110" cy="60" rx="52" ry="30" fill="#FCE7F3" stroke="var(--forest)" strokeWidth="2.5" />
        <ellipse cx="110" cy="60" rx="34" ry="18" fill="#F472B6" fillOpacity="0.28" stroke="#BE185D" strokeWidth="1.5" strokeDasharray="4 3" />
        <circle cx="110" cy="60" r="7" fill="var(--forest)" fillOpacity="0.25" />
        <text x="110" y="114" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="700">
          Bright Flashlight • Clear Inner Cheek Focus
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 220 130" className={`w-full max-w-[220px] h-auto ${className}`} aria-hidden="true">
      <rect x="4" y="4" width="212" height="122" rx="16" fill="var(--sage-wash)" stroke="var(--border-subtle)" />
      {/* Viewfinder reticle */}
      <path d="M52 38 V26 H66 M154 26 H168 V38 M52 84 V96 H66 M154 96 H168 V84" stroke="var(--forest)" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <circle cx="110" cy="60" r="22" fill="var(--terracotta)" fillOpacity="0.28" stroke="var(--terracotta)" strokeWidth="2" />
      <circle cx="110" cy="60" r="7" fill="var(--terracotta)" />
      <text x="110" y="114" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="700">
        15cm Macro Distance • Center Lesion
      </text>
    </svg>
  );
}

/**
 * BotanicalSprigAccent — Subtle botanical line ornament for Wellness & Remedies.
 */
export function BotanicalSprigAccent({ className = '' }) {
  return (
    <svg viewBox="0 0 80 80" className={`w-12 h-12 ${className}`} fill="none" aria-hidden="true">
      <path d="M14 66 C28 50, 44 34, 64 14" stroke="var(--sage)" strokeWidth="2" strokeLinecap="round" />
      <path d="M30 50 C20 44, 18 32, 28 28 C36 34, 34 44, 30 50 Z" fill="var(--sage-wash)" stroke="var(--sage)" strokeWidth="1.6" />
      <path d="M46 34 C54 24, 66 26, 66 36 C58 42, 50 40, 46 34 Z" fill="var(--sage-wash)" stroke="var(--sage)" strokeWidth="1.6" />
      <path d="M46 44 C56 46, 60 56, 52 60 C44 58, 42 50, 46 44 Z" fill="var(--terracotta)" fillOpacity="0.25" stroke="var(--terracotta)" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * EmptySanctuaryArt — Calm mountain crest emblem for zero-data states.
 */
export function EmptySanctuaryArt({ className = '' }) {
  return (
    <svg viewBox="0 0 160 100" className={`w-36 h-auto mx-auto ${className}`} fill="none" aria-hidden="true">
      <circle cx="80" cy="50" r="42" fill="var(--sage-wash)" />
      <path d="M22 76 L56 42 L78 62 L106 32 L138 76 Z" fill="var(--forest)" fillOpacity="0.18" />
      <path d="M22 76 L56 42 L78 62 L106 32 L138 76" stroke="var(--forest)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="114" cy="24" r="6" fill="var(--terracotta)" fillOpacity="0.7" />
    </svg>
  );
}
