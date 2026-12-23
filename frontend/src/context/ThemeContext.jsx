import { flushSync } from 'react-dom';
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

  const [lite,setLite] = useState(() => localStorage.sjLite === '1');
  useEffect(() => {
    const sync = () => setLite(localStorage.sjLite === '1');
    window.addEventListener('sj-preferences',sync);
    return () => window.removeEventListener('sj-preferences',sync);
  }, []);
  const saveData = lite || Boolean(navigator.connection?.saveData);
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  // Low-end device & reduced-motion auto detection
  const [reducedMotion, setReducedMotion] = useState(() => {
    const saved = localStorage.getItem('sanjeevani_reduced_motion');
    if (saved !== null) return saved === 'true';
    const isLowEndDevice =
      (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 3) ||
      (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    return Boolean(isLowEndDevice);
  });

  useEffect(() => {
    const root = window.document.documentElement;
    root.dataset.palette=localStorage.sjPalette || 'mist';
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
        metaThemeColor.setAttribute('content', '#081414');
      } else {
        metaThemeColor.setAttribute('content', '#F7F9F6');
      }
    }
  }, [theme, highContrast]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.toggle('reduce-motion', Boolean(reducedMotion || systemReduced || lite));
    localStorage.setItem('sanjeevani_reduced_motion', String(reducedMotion));
  }, [reducedMotion, systemReduced, lite]);

  const toggleTheme = (event) => {
    const switchPalette = () => setTheme(previous => previous === 'light' ? 'dark' : 'light');
    if (!document.startViewTransition || systemReduced || reducedMotion || highContrast || saveData) {
      switchPalette();
      return;
    }
    const x = event?.clientX || window.innerWidth * .85;
    const y = event?.clientY || 45;
    const radius = Math.hypot(Math.max(x, window.innerWidth-x), Math.max(y, window.innerHeight-y));
    const transition = document.startViewTransition(() => flushSync(switchPalette));
    transition.ready.then(() => {
      document.documentElement.animate({
        clipPath: [0, radius].map(size => 'circle(' + size + 'px at ' + x + 'px ' + y + 'px)')
      }, {
        duration: 520, easing: 'cubic-bezier(.25,.8,.2,1)', pseudoElement: '::view-transition-new(root)'
      });
    }).catch(() => {}); // A subsequent theme switch can supersede this one.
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
      reducedMotion: reducedMotion || systemReduced || lite,
      saveData,
      systemReduced,
      setReducedMotion,
      toggleReducedMotion
    }}>
      {children}
    </ThemeContext.Provider>
  );
};
