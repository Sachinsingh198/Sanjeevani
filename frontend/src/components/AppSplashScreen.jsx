import React, { useEffect, useCallback } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Mic, Leaf, PhoneCall, ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const SPLASH_SESSION_KEY = 'sanjeevani_splash_seen';

export default function AppSplashScreen({ visible, onComplete }) {
  const { l, lang } = useLanguage();
  // Only suppress SVG/bounce animations when OS accessibility explicitly requests reduced motion
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const handleDismiss = useCallback(() => {
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures in private browsing modes
    }
    if (onComplete) onComplete();
  }, [onComplete]);

  useEffect(() => {
    const preSplash = document.getElementById('initial-pwa-splash');
    if (preSplash) {
      preSplash.remove();
    }
  }, []);

  useEffect(() => {
    if (!visible) return undefined;

    const autoCloseMs = prefersReducedMotion ? 1600 : 3000;
    const timer = window.setTimeout(handleDismiss, autoCloseMs);

    const onKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        handleDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, prefersReducedMotion, handleDismiss]);

  const pillars = [
    {
      icon: Mic,
      label: l('आवाज़ से सलाह', 'Voice Triage', 'Bolkar Salah'),
      delay: 0.72,
    },
    {
      icon: Leaf,
      label: l('आयुष उपचार', 'AYUSH Care', 'AYUSH Upchar'),
      delay: 0.86,
    },
    {
      icon: PhoneCall,
      label: l('108 सहायता', '108 Ready', '108 Madad'),
      delay: 1.0,
    },
  ];

  const isHindi = lang === 'hi';

  return (
    <MotionConfig reducedMotion={prefersReducedMotion ? 'always' : 'user'}>
      <AnimatePresence>
        {visible && (
          <motion.div
            id="app-launch-splash"
            data-testid="app-launch-splash"
            role="dialog"
            aria-modal="true"
            aria-label={l('संजीवनी प्रारंभिक परिचय', 'Sanjeevani launch screen')}
            onClick={handleDismiss}
            initial={{ opacity: 1 }}
            exit={{
              opacity: 0,
              scale: prefersReducedMotion ? 1 : 1.025,
              transition: { duration: prefersReducedMotion ? 0.2 : 0.42, ease: [0.22, 1, 0.36, 1] },
            }}
            className="fixed inset-0 z-[9999] flex flex-col justify-between overflow-hidden bg-[#F8F7F2] dark:bg-[#070C0B] text-primary select-none cursor-pointer px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]"
          >
            {/* Ambient Himalayan Dawn Aura */}
            <motion.div
              aria-hidden="true"
              initial={prefersReducedMotion ? { opacity: 0.9 } : { opacity: 0.25, scale: 0.78 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 42%, rgba(22, 78, 65, 0.14) 0%, rgba(149, 234, 181, 0.11) 28%, rgba(243, 193, 103, 0.08) 52%, transparent 74%)',
              }}
            />

            {/* Top Bar: Subtle Badge + Instant Skip */}
            <div className="relative z-10 flex items-center justify-between w-full max-w-md mx-auto">
              <motion.span
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1 }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest/10 dark:bg-sage/15 text-forest dark:text-sage text-[11px] font-bold tracking-wider uppercase border border-forest/15 dark:border-sage/20"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{l('उत्तराखंड एवं ग्रामीण भारत', 'Himalayan Health AI')}</span>
              </motion.span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDismiss();
                }}
                aria-label={l('स्वागत एनीमेशन छोड़ें', 'Skip intro animation')}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-bold text-secondary hover:text-primary bg-surface/80 dark:bg-surface-secondary/80 border border-border-subtle backdrop-blur-sm min-h-[40px] cursor-pointer transition-colors"
              >
                <span>{l('आगे बढ़ें', 'Skip')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Centerpiece Animated Emblem + Few-Word Mission */}
            <div className="relative z-10 flex flex-col items-center text-center max-w-sm mx-auto my-auto">
              <div className="relative flex items-center justify-center mb-7">
                {/* Expanding Voice Sonar Ripples */}
                {!prefersReducedMotion && (
                  <>
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.88, opacity: 0.55 }}
                      animate={{ scale: 1.8, opacity: 0 }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                      className="absolute w-24 h-24 rounded-full border-2 border-forest/30 dark:border-sage/35"
                    />
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.88, opacity: 0.4 }}
                      animate={{ scale: 1.5, opacity: 0 }}
                      transition={{ duration: 1.8, delay: 0.55, repeat: Infinity, ease: 'easeOut' }}
                      className="absolute w-24 h-24 rounded-full bg-emerald-400/15"
                    />
                  </>
                )}

                {/* Animated SVG Himalayan Peak + Heartbeat Emblem */}
                <motion.div
                  initial={prefersReducedMotion ? { scale: 1 } : { scale: 0.84, opacity: 0.7 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                  className="relative w-24 h-24 rounded-[26px] shadow-xl flex items-center justify-center border border-[#95EAB5]/30 overflow-hidden"
                  style={{
                    background: 'radial-gradient(circle at 50% 35%, #226B58 0%, #164E41 68%, #0F372E 100%)',
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 56 56"
                    className="w-16 h-16"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {/* Himalayan Peaks drawing in */}
                    <motion.path
                      d="M10 33 20 21l7 8 7-12 12 16"
                      stroke="#EFFBF2"
                      strokeWidth="2.8"
                      initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0, opacity: 0.4 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                    />
                    {/* Live Vital Pulse Sweep */}
                    <motion.path
                      d="M10 39h10l3-4 4 7 4-6 3 3h12"
                      stroke="#95EAB5"
                      strokeWidth="2.6"
                      initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.75, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    />
                    {/* Golden Himalayan Sunrise Orb */}
                    <motion.circle
                      cx="19"
                      cy="14"
                      r="2.6"
                      fill="#FFCC85"
                      stroke="none"
                      initial={prefersReducedMotion ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0, y: 6 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 16, delay: 0.55 }}
                    />
                  </svg>
                </motion.div>
              </div>

              {/* Brand Title */}
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-1.5"
              >
                <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-forest dark:text-white">
                  {isHindi ? 'संजीवनी' : 'Sanjeevani'}
                  <span className="text-terracotta dark:text-[#FFCC85] font-sans text-base sm:text-lg font-extrabold ml-2 align-middle">
                    2.0
                  </span>
                </h1>
              </motion.div>

              {/* Concise Few-Word Mission Headline */}
              <motion.p
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="mt-3 font-serif text-xl sm:text-2xl font-semibold text-primary leading-snug"
              >
                {l(
                  'आवाज़ से स्वास्थ्य सेवा — हर गाँव तक',
                  'Voice Healthcare for Every Village',
                  'Aawaz Se Swasthya — Har Gaon Tak'
                )}
              </motion.p>

              {/* Minimal 4-Word Subline */}
              <motion.p
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="mt-2 text-xs sm:text-sm font-medium text-secondary tracking-wide"
              >
                {l(
                  'बोलकर सलाह। सुरक्षित उपचार।',
                  'Speak freely. Heal safely.',
                  'Bolkar salah. Surakshit upchar.'
                )}
              </motion.p>

              {/* 3 Staggered Capability Micro-Pills */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                {pillars.map((item) => {
                  const Icon = item.icon;
                  return (
                    <motion.span
                      key={item.label}
                      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.42, delay: item.delay, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface dark:bg-surface-secondary border border-border-subtle shadow-xs text-xs font-semibold text-primary"
                    >
                      <Icon className="w-3.5 h-3.5 text-forest dark:text-sage" />
                      <span>{item.label}</span>
                    </motion.span>
                  );
                })}
              </div>
            </div>

            {/* Bottom Horizon Ridge + Progress Shimmer */}
            <div className="relative z-10 w-full max-w-xs mx-auto space-y-2.5 text-center">
              <div className="h-1.5 w-full rounded-full bg-border-subtle/70 overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{
                    duration: prefersReducedMotion ? 1.5 : 2.9,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-full w-full rounded-full bg-gradient-to-r from-[#164E41] via-[#2E7D5B] to-[#D97706]"
                />
              </div>
              <p className="text-[11px] font-medium text-muted">
                {l('शुरू करने के लिए कहीं भी टैप करें', 'Tap anywhere to enter')}
              </p>
            </div>

            {/* Subtle Decorative Himalayan Silhouette Horizon */}
            <svg
              aria-hidden="true"
              viewBox="0 0 1200 180"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-24 sm:h-32 opacity-[0.09] dark:opacity-[0.14] text-forest dark:text-sage"
            >
              <path
                fill="currentColor"
                d="M0,180 L0,130 L140,88 L260,122 L410,58 L545,112 L710,42 L875,104 L1035,66 L1200,118 L1200,180 Z"
              />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
