import React, { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext();

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }) => {
  // Check local storage or system preference
  const getInitialTheme = () => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) return savedTheme;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  };

  const [theme, setTheme] = useState(getInitialTheme);
  const [highContrast, setHighContrast] = useState(() => {
    return localStorage.getItem('sanjeevani_high_contrast') === 'true';
  });

  // Low-end device & reduced-motion auto detection
  const [reducedMotion, setReducedMotion] = useState(() => {
    const saved = localStorage.getItem('sanjeevani_reduced_motion');
    if (saved !== null) return saved === 'true';
    const osPrefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isLowEndDevice =
      (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 3) ||
      (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    return Boolean(osPrefersReduced || isLowEndDevice);
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    const root = window.document.documentElement;
    if (highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
    localStorage.setItem('sanjeevani_high_contrast', String(highContrast));
  }, [highContrast]);

  // Sync PWA theme-color meta tag with active theme
  useEffect(() => {
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      if (highContrast) {
        metaThemeColor.setAttribute('content', '#FFFFFF');
      } else if (theme === 'dark') {
        metaThemeColor.setAttribute('content', '#070C0B');
      } else {
        metaThemeColor.setAttribute('content', '#F7F4EC');
      }
    }
  }, [theme, highContrast]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.toggle('reduce-motion', Boolean(reducedMotion));
    localStorage.setItem('sanjeevani_reduced_motion', String(reducedMotion));
  }, [reducedMotion]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const toggleHighContrast = () => {
    setHighContrast((prev) => !prev);
  };

  const toggleReducedMotion = () => {
    setReducedMotion((prev) => !prev);
  };

  return (
    <ThemeContext.Provider value={{
      theme,
      toggleTheme,
      highContrast,
      toggleHighContrast,
      reducedMotion,
      setReducedMotion,
      toggleReducedMotion
    }}>
      {children}
    </ThemeContext.Provider>
  );
};
