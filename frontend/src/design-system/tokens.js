/**
 * Sanjeevani 2.0 — Himalayan Clinical Sanctuary Design System Tokens
 * Ground-up unified palette, typography, elevation, spacing & motion scales.
 * Engineered for WCAG 2.2 AA contrast across Light, Dark, and Sunlight High-Contrast modes.
 */

export const colors = {
  // Brand Core — Deep Himalayan Pine, Muted Sage & Mountain Mist (synced with index.css)
  brand: {
    forest: '#174B3D',
    forestHover: '#0B2822',
    forestDeep: '#081D18',
    sageWash: '#DDECE4',
    sage: '#1F5143',
    sageInk: '#1F4B3E',
    mutedSage: '#53665E', // WCAG AA >= 4.5:1 on mist/white
    decorativeSage: '#7B897E', // Strictly for icons, borders, decorative hairlines
    ivory: '#F7F9F6',
    ivorySecondary: '#EDF3EF',
    white: '#FFFFFF',
    terracotta: '#9A3F1A',
    terracottaSoft: '#B8562E',
    terracottaInk: '#934321',
    terracottaBg: '#FCF2EC',
  },

  // Clinical Triage Semantics (Manchester Triage System — Red only for critical emergency)
  triage: {
    red: {
      accent: '#B73535',
      text: '#8E1C19',
      bg: '#FEF1F0',
      border: '#F2B8B5',
    },
    yellow: {
      accent: '#C97A24',
      text: '#854D0E',
      bg: '#FEF7EA',
      border: '#F0CF94',
    },
    green: {
      accent: '#1E6B47',
      text: '#165236',
      bg: '#EDF7F1',
      border: '#B5DEC6',
    },
    info: {
      accent: '#225E7C',
      text: '#1B4B64',
      bg: '#EDF5F8',
      border: '#BCD5E2',
    },
  },

  // Light Mode Palette (Himalayan Dawn — synced with index.css)
  light: {
    canvas: '#F7F9F6',
    surface: '#FFFFFF',
    surfaceSecondary: '#EDF3EF',
    surfaceElevated: '#FFFFFF',
    sageSurface: '#DDECE4',
    textPrimary: '#192D27',
    textSecondary: '#364A43',
    textMuted: '#53665E',
    borderSubtle: 'rgba(18, 59, 50, 0.11)',
    borderStrong: 'rgba(18, 59, 50, 0.24)',
    forestSolid: '#174B3D',
    forestInk: '#174B3D',
  },

  // Dark Mode Palette (Night Sanctuary — synced with index.css)
  dark: {
    canvas: '#081414',
    surface: '#132325',
    surfaceSecondary: '#1C3032',
    surfaceElevated: '#243C3D',
    sageSurface: '#203E37',
    textPrimary: '#EFF8F3',
    textSecondary: '#C5D9D3',
    textMuted: '#A2BCB6',
    borderSubtle: 'rgba(177, 232, 214, 0.14)',
    borderStrong: 'rgba(181, 231, 217, 0.31)',
    forestSolid: '#176554',
    forestInk: '#99E9CA',
  },

  // High-Contrast Sunlight Mode (Dhoop Mode — Outdoors / Rural Screens)
  highContrast: {
    canvas: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceSecondary: '#F0F3F0',
    surfaceElevated: '#FFFFFF',
    sageSurface: '#E8EFE8',
    textPrimary: '#000000',
    textSecondary: '#111111',
    textMuted: '#1F2925',
    borderSubtle: '#000000',
    borderStrong: '#000000',
    forestSolid: '#0B2B23',
    forestInk: '#0B2B23',
  },
};

export const typography = {
  fonts: {
    sans: "'Plus Jakarta Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif",
    serif: "'Fraunces', 'Noto Sans Devanagari', Georgia, serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    devanagari: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
  },
  scale: {
    xs: ['0.75rem', { lineHeight: '1.4' }],      // 12px minimum clinical readability
    sm: ['0.875rem', { lineHeight: '1.5' }],     // 14px labels & helper text
    base: ['1rem', { lineHeight: '1.6' }],       // 16px primary body copy
    lg: ['1.125rem', { lineHeight: '1.55' }],    // 18px emphasized reading
    xl: ['1.25rem', { lineHeight: '1.4' }],      // 20px card headlines
    '2xl': ['1.5rem', { lineHeight: '1.3' }],    // 24px section subtitles
    '3xl': ['1.875rem', { lineHeight: '1.2' }],  // 30px page headings
    '4xl': ['2.375rem', { lineHeight: '1.14' }], // 38px hero desktop
    '5xl': ['3rem', { lineHeight: '1.08' }],     // 48px display
  },
  devanagariSafety: {
    letterSpacing: '0',
    wordSpacing: '0.04em',
    lineHeight: '1.65',
  },
};

export const spacing = {
  unit: 4, // 4px harmonic base
  1: '0.25rem',  // 4px
  2: '0.5rem',   // 8px
  3: '0.75rem',  // 12px
  4: '1rem',     // 16px
  5: '1.25rem',  // 20px
  6: '1.5rem',   // 24px
  8: '2rem',     // 32px
  10: '2.5rem',  // 40px
  12: '3rem',    // 48px
  16: '4rem',    // 64px
  20: '5rem',    // 80px
};

export const radii = {
  sm: '0.5rem',    // 8px
  md: '0.75rem',   // 12px
  lg: '1rem',      // 16px
  xl: '1.25rem',   // 20px
  '2xl': '1.5rem', // 24px
  '3xl': '2rem',   // 32px
  full: '9999px',
};

export const shadows = {
  xs: '0 1px 2px rgba(18, 59, 50, 0.05)',
  card: '0 2px 10px -2px rgba(18, 59, 50, 0.06), 0 1px 3px rgba(18, 59, 50, 0.04)',
  elevated: '0 14px 34px -8px rgba(18, 59, 50, 0.14), 0 4px 12px -2px rgba(18, 59, 50, 0.06)',
  floating: '0 20px 44px -10px rgba(12, 42, 35, 0.22)',
};

export const touchTargets = {
  minimum: '44px',
  clinical: '48px',
  emergency: '56px',
};

export const breakpoints = {
  xs: '360px',
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1440px',
};

export const zIndex = {
  base: 0,
  stickyHeader: 40,
  bottomNav: 45,
  dropdown: 60,
  drawer: 70,
  modal: 90,
  alert: 100,
  toast: 110,
};

export function getSemanticTokens(mode = 'light') {
  if (mode === 'high-contrast') return colors.highContrast;
  if (mode === 'dark') return colors.dark;
  return colors.light;
}

// Legacy / Showcase aliases preserved for zero breaking imports
export const radius = radii;
export const elevation = shadows;

export default {
  colors,
  typography,
  spacing,
  radii,
  radius,
  shadows,
  elevation,
  touchTargets,
  breakpoints,
  zIndex,
  getSemanticTokens,
};
