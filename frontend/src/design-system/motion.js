/**
 * Sanjeevani 2.0 — Motion Design System
 * Single source of truth for all Framer Motion & CSS animations.
 * Calibrated for butter-smooth 60fps on mid-range Android (transform & opacity only).
 * Guaranteed prefers-reduced-motion fallback (instant/opacity fades only).
 */

export const durations = {
  instant: 0.09, // 90ms: tooltips, micro-taps, toggles
  fast: 0.18,    // 180ms: button presses, badge reveals
  base: 0.26,    // 260ms: modal opens, tab changes, route transitions
  slow: 0.42,    // 420ms: drawer slides, notification toasts
  hero: 0.70,    // 700ms: emotional hero reveals, orb phase morphing
};

export const easings = {
  standard: [0.2, 0, 0, 1],
  emphasized: [0.16, 1, 0.3, 1],
  decelerate: [0, 0, 0.2, 1],
  accelerate: [0.4, 0, 1, 1],
};

export const springs = {
  gentle: {
    type: 'spring',
    stiffness: 260,
    damping: 24,
  },
  snappy: {
    type: 'spring',
    stiffness: 400,
    damping: 30,
  },
  bouncySoft: {
    type: 'spring',
    stiffness: 300,
    damping: 18,
  },
  quickTap: {
    type: 'spring',
    stiffness: 500,
    damping: 35,
  },
};

/**
 * Micro-interaction gestures for interactive elements
 */
export const gestures = {
  tap: {
    scale: 0.97,
    transition: { duration: 0.1, ease: 'easeOut' },
  },
  cardHover: {
    y: -2,
    transition: { duration: 0.2, ease: easings.emphasized },
  },
  pillPress: {
    scale: 0.96,
    transition: { duration: 0.12 },
  },
};

/**
 * Layout & Route transitions
 */
export const routeVariants = {
  initial: {
    opacity: 0,
    y: 6,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: durations.base,
      ease: easings.emphasized,
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: {
      duration: durations.fast,
      ease: 'easeIn',
    },
  },
};

/**
 * Dialog & Modal animation variants
 */
export const modalVariants = {
  hidden: {
    opacity: 0,
    scale: 0.96,
    y: 8,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: durations.base,
      ease: easings.emphasized,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 8,
    transition: {
      duration: durations.fast,
      ease: 'easeIn',
    },
  },
};

/**
 * Drawer / Sheet variants (slides from bottom on mobile, right on desktop)
 */
export const drawerVariants = {
  bottomHidden: {
    y: '100%',
    opacity: 0.5,
  },
  bottomVisible: {
    y: 0,
    opacity: 1,
    transition: {
      duration: durations.slow,
      ease: easings.emphasized,
    },
  },
  bottomExit: {
    y: '100%',
    opacity: 0,
    transition: {
      duration: durations.base,
      ease: 'easeIn',
    },
  },
  rightHidden: {
    x: '100%',
    opacity: 0.5,
  },
  rightVisible: {
    x: 0,
    opacity: 1,
    transition: {
      duration: durations.slow,
      ease: easings.emphasized,
    },
  },
  rightExit: {
    x: '100%',
    opacity: 0,
    transition: {
      duration: durations.base,
      ease: 'easeIn',
    },
  },
};

/**
 * Staggered list container & items
 */
export const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04, // 40ms step
      delayChildren: 0.02,
    },
  },
};

export const staggerItem = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: durations.base,
      ease: easings.emphasized,
    },
  },
};

/**
 * Fallback opacity-only variants for users with prefers-reduced-motion
 */
export const reducedMotionVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.15 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

export default {
  durations,
  easings,
  springs,
  gestures,
  routeVariants,
  modalVariants,
  drawerVariants,
  staggerContainer,
  staggerItem,
  reducedMotionVariants,
};
