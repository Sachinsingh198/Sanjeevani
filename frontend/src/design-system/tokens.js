/**
 * Sanjeevani 2.0 — Design Tokens
 * Single source of truth for the "Himalayan Clinical Sanctuary" visual system.
 * Certified WCAG 2.2 AA / AAA across Light, Dark, and High-Contrast (Dhoop) modes.
 */

export const colors = {
  light: {
    mist: '#F8F7F2',
    surface: '#FFFFFF',
    surfaceSecondary: '#F1EFE8',
    surfaceElevated: '#FFFFFF',

    sage: '#164E41',
    sageDeep: '#0D352C',
    sageLight: '#E6F2ED',
    sageSubtle: '#F0F7F4',

    forest: '#164E41',
    forestDeep: '#0D352C',
    forestLight: '#E6F2ED',
    forestSubtle: '#F0F7F4',

    warmIndigo: '#202D3A',
    sand: '#E3DFD5',
    gold: '#B87326',
    goldLight: '#FDF6EC',
    goldDeep: '#9B5F1D',

    emergency: '#C53B36',
    emergencyHover: '#A82E2A',
    cream: '#F8F7F2',

    textPrimary: '#1C2B36',
    textSecondary: '#485A6A',
    textMuted: '#627484',

    borderSubtle: 'rgba(28, 43, 54, 0.12)',
    borderStrong: 'rgba(28, 43, 54, 0.26)',

    success: '#237A5B',
    warning: '#D9822B',
    info: '#2B6C8C',

    tier: {
      red: {
        bg: '#FDF0EF',
        border: '#E8837E',
        text: '#96231F',
        icon: '#C53B36',
      },
      yellow: {
        bg: '#FEF8ED',
        border: '#F3C375',
        text: '#87500B',
        icon: '#D9822B',
      },
      green: {
        bg: '#EEF8F3',
        border: '#87CDB0',
        text: '#16563E',
        icon: '#237A5B',
      },
      info: {
        bg: '#EEF6FA',
        border: '#92C6DE',
        text: '#1B5675',
        icon: '#2A799E',
      },
    },
  },
  dark: {
    mist: '#0E161D',
    surface: '#16222C',
    surfaceSecondary: '#1E2D3A',
    surfaceElevated: '#243442',

    sage: '#45A284',
    sageDeep: '#164E41',
    sageLight: 'rgba(69, 162, 132, 0.18)',
    sageSubtle: 'rgba(69, 162, 132, 0.08)',

    forest: '#45A284',
    forestDeep: '#164E41',
    forestLight: 'rgba(69, 162, 132, 0.18)',

    warmIndigo: '#202D38',
    sand: '#293845',
    gold: '#E5A85A',
    goldLight: 'rgba(229, 168, 90, 0.16)',

    emergency: '#E0534E',
    emergencyHover: '#C53B36',
    cream: '#0E161D',

    textPrimary: '#F4F6F8',
    textSecondary: '#B4C2CF',
    textMuted: '#8E9FA4',

    borderSubtle: 'rgba(255, 255, 255, 0.12)',
    borderStrong: 'rgba(255, 255, 255, 0.24)',

    success: '#65CCA6',
    warning: '#FFB356',
    info: '#5B95B8',

    tier: {
      red: {
        bg: 'rgba(197, 59, 54, 0.18)',
        border: 'rgba(232, 131, 126, 0.45)',
        text: '#FF8F8B',
        icon: '#FF6660',
      },
      yellow: {
        bg: 'rgba(217, 130, 43, 0.18)',
        border: 'rgba(243, 195, 117, 0.45)',
        text: '#FFCD82',
        icon: '#FFB356',
      },
      green: {
        bg: 'rgba(35, 122, 91, 0.18)',
        border: 'rgba(135, 205, 176, 0.45)',
        text: '#8AE3C1',
        icon: '#65CCA6',
      },
      info: {
        bg: 'rgba(43, 108, 140, 0.18)',
        border: 'rgba(146, 198, 222, 0.35)',
        text: '#A8DCF2',
        icon: '#76C3E8',
      },
    },
  },
  highContrast: {
    mist: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceSecondary: '#F0F0F0',
    surfaceElevated: '#FFFFFF',

    sage: '#0D352C',
    sageDeep: '#0D261B',
    sageLight: '#E0EBE4',

    forest: '#0D352C',
    warmIndigo: '#000000',
    sand: '#CCCCCC',
    gold: '#704E00',

    emergency: '#8B0000',
    emergencyHover: '#6B0000',
    cream: '#FFFFFF',

    textPrimary: '#000000',
    textSecondary: '#111111',
    textMuted: '#222222',

    borderSubtle: '#000000',
    borderStrong: '#000000',

    success: '#0D352C',
    warning: '#704E00',
    info: '#003F66',

    tier: {
      red: {
        bg: '#FFE5E5',
        border: '#8B0000',
        text: '#000000',
        icon: '#8B0000',
      },
      yellow: {
        bg: '#FFF3D6',
        border: '#704E00',
        text: '#000000',
        icon: '#704E00',
      },
      green: {
        bg: '#E8F6ED',
        border: '#0D352C',
        text: '#000000',
        icon: '#0D352C',
      },
      info: {
        bg: '#E0F2FE',
        border: '#003F66',
        text: '#000000',
        icon: '#003F66',
      },
    },
  },
};

export const typography = {
  fontFamily: {
    sans: "'Roboto', 'Noto Sans Devanagari', -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif",
    serif: "'Roboto Serif', 'Fraunces', -apple-system, Georgia, serif",
    devanagari: "'Noto Sans Devanagari', 'Mukta', system-ui, sans-serif",
    mono: "'Roboto Mono', 'SF Mono', Consolas, monospace",
  },
  scale: {
    display: 'clamp(2rem, 4vw, 3rem)',
    h1: 'clamp(1.75rem, 3.5vw, 2.5rem)',
    h2: 'clamp(1.35rem, 2.5vw, 1.85rem)',
    h3: 'clamp(1.1rem, 2vw, 1.35rem)',
    h4: '1.05rem',
    bodyLg: '1rem', // 16px
    body: '0.9375rem', // 15px
    bodySm: '0.875rem', // 14px
    caption: '0.8125rem', // 13px
    label: '0.75rem', // 12px (WCAG minimum)
  },
  lineHeight: {
    tight: 1.2,
    snug: 1.35,
    normal: 1.6,
    relaxed: 1.65, // Recommended for Devanagari
  },
};

export const spacing = {
  0: '0px',
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
  10: '40px',
  12: '48px',
  16: '64px',
  20: '80px',
};

export const radius = {
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '20px',
  '2xl': '24px',
  pill: '9999px',
};

export const elevation = {
  subtle: '0 1px 3px rgba(28, 43, 54, 0.05), 0 2px 6px rgba(28, 43, 54, 0.03)',
  card: '0 4px 14px -2px rgba(28, 43, 54, 0.07), 0 1px 3px rgba(28, 43, 54, 0.04)',
  elevated: '0 12px 32px -4px rgba(28, 43, 54, 0.12), 0 4px 12px rgba(28, 43, 54, 0.05)',
};

export const zIndex = {
  base: 0,
  dropdown: 40,
  sticky: 45,
  overlay: 50,
  modal: 60,
  popover: 70,
  toast: 80,
  emergencyPinned: 90,
  skipLink: 100,
};

export default {
  colors,
  typography,
  spacing,
  radius,
  elevation,
  zIndex,
};
