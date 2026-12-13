/**
 * Sanjeevani 2.0 — Himalayan Motion System (Framer Motion v13+)
 * Grounded, natural, zero-jank animations strictly using GPU-composited
 * transform and opacity properties. Automatically yields to prefers-reduced-motion.
 */

export const EASE_SANCTUARY = [0.22, 1, 0.36, 1];
export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1];
export const EASE_BREATH = [0.45, 0.05, 0.55, 0.95];

export const SPRING_DEFAULT = {
  type: 'spring',
  stiffness: 340,
  damping: 30,
  mass: 0.9,
};

export const SPRING_GENTLE = {
  type: 'spring',
  stiffness: 220,
  damping: 28,
  mass: 1,
};

export const SPRING_SNAPPY = {
  type: 'spring',
  stiffness: 460,
  damping: 32,
  mass: 0.8,
};

export const MOTION_DURATION = {
  instant: 0.12,
  fast: 0.2,
  normal: 0.32,
  slow: 0.5,
  breath: 4.0,
  press: 0.15,
  dialog: 0.24,
  status: 0.18,
  loading: 1.6,
  atmosphere: 22,
};

export const STAGGER = { item: 0.055, start: 0.04 };
export const messageArrival = {
  initial: { opacity: 0.72, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: MOTION_DURATION.status, ease: EASE_OUT_EXPO },
};

// Shared timings for CSS-only controls. CSS owns hover and press feedback.
export const motionVariables = Object.fromEntries(Object.entries(MOTION_DURATION)
  .map(([key, value]) => ['--motion-' + key, value + 's']));

export const durations = MOTION_DURATION;
export const easings = {
  sanctuary: EASE_SANCTUARY,
  outExpo: EASE_OUT_EXPO,
  breath: EASE_BREATH,
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.15,
};

export const pageTransition = {
  initial: { opacity: 0.85, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.normal, ease: EASE_OUT_EXPO },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: MOTION_DURATION.fast, ease: 'easeIn' },
  },
};

export const pageTransitionReduced = {
  initial: false,
  animate: { opacity: 1, y: 0, transition: { duration: 0 } },
};

export const fadeIn = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: MOTION_DURATION.normal, ease: EASE_SANCTUARY },
  },
};

export const slideUp = {
  hidden: { opacity: 0, y: 16 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.normal,
      delay,
      ease: EASE_OUT_EXPO,
    },
  }),
};

export const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: STAGGER.item,
      delayChildren: STAGGER.start,
    },
  },
};

export const staggerItem = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.34,
      ease: EASE_OUT_EXPO,
    },
  },
};

export const cardHover = {
  rest: { y: 0 },
  hover: { y: -3, transition: SPRING_GENTLE },
  tap: { scale: 0.985, transition: SPRING_SNAPPY },
};

export const hoverLift = {
  y: -2,
  transition: SPRING_GENTLE,
};

export const tapScale = {
  scale: 0.975,
  transition: { duration: MOTION_DURATION.press },
};

export const modalVariants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.dialog, ease: EASE_OUT_EXPO },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 4,
    transition: { duration: 0.16, ease: 'easeIn' },
  },
};

export const drawerRight = {
  hidden: { x: '100%' },
  visible: {
    x: 0,
    transition: { duration: 0.3, ease: EASE_OUT_EXPO },
  },
  exit: {
    x: '100%',
    transition: { duration: 0.22, ease: 'easeIn' },
  },
};

export const drawerBottom = {
  hidden: { y: '100%' },
  visible: {
    y: 0,
    transition: { duration: 0.3, ease: EASE_OUT_EXPO },
  },
  exit: {
    y: '100%',
    transition: { duration: 0.22, ease: 'easeIn' },
  },
};

export function useSafeMotionProps(reducedMotion, fullProps) {
  if (reducedMotion) {
    return {
      initial: false,
      animate: fullProps?.animate ?? undefined,
      exit: undefined,
      transition: { duration: 0.01 },
    };
  }
  return fullProps;
}

export default {
  EASE_SANCTUARY,
  EASE_OUT_EXPO,
  EASE_BREATH,
  SPRING_DEFAULT,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  MOTION_DURATION,
  VIEWPORT_ONCE,
  pageTransition,
  pageTransitionReduced,
  fadeIn,
  slideUp,
  staggerContainer,
  staggerItem,
  cardHover,
  hoverLift,
  tapScale,
  modalVariants,
  drawerRight,
  drawerBottom,
  useSafeMotionProps,
};
