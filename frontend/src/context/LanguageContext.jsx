import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { t as translate, LANGS, localText, toEnglishDigits, formatDate } from '../lib/i18n';
import { updateUserProfile } from '../api/authClient';

const LanguageContext = createContext();

export const useLanguage = () => useContext(LanguageContext);

export const LanguageProvider = ({ children }) => {
  const [lang, setLangState] = useState(() => {
    try {
      return localStorage.getItem('sanjeevani_ui_lang') || localStorage.getItem('app_lang') || LANGS.HI;
    } catch {
      return LANGS.HI;
    }
  });

  const [textScale, setTextScaleState] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_text_scale') || localStorage.getItem('app_text_scale');
      return saved ? parseFloat(saved) : 1.0;
    } catch {
      return 1.0;
    }
  });

  const isInitialMountRef = useRef(true);

  useEffect(() => {
    const normalized = lang === 'hing' ? LANGS.HINGLISH : lang;
    try {
      localStorage.setItem('sanjeevani_ui_lang', normalized);
      localStorage.setItem('app_lang', normalized);
      if (typeof document !== 'undefined') {
        document.documentElement.lang =
          normalized === 'garhwali' || normalized === 'garh'
            ? 'garh'
            : normalized === 'hinglish'
            ? 'en'
            : normalized;
      }
    } catch (e) {
      console.warn('Failed saving lang to localStorage', e);
    }

    // Only sync preference to backend when user actively switches language while signed in
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    try {
      const token = localStorage.getItem('sanjeevani_token');
      const hasProfile = Boolean(localStorage.getItem('sanjeevani_user_profile'));
      if (token && hasProfile) {
        updateUserProfile({ language_preference: normalized }).catch(() => {});
      }
    } catch {}
  }, [lang]);

  useEffect(() => {
    // Apply global root font scaling so all rem units scale across the entire app
    const pct = Math.round(textScale * 100);
    document.documentElement.style.fontSize = `${pct}%`;
    try {
      localStorage.setItem('sanjeevani_text_scale', textScale.toString());
      localStorage.setItem('app_text_scale', textScale.toString());
    } catch (e) {
      console.warn('Failed saving textScale to localStorage', e);
    }
  }, [textScale]);

  const setLang = (newLang) => {
    setLangState(newLang === 'hing' ? LANGS.HINGLISH : newLang);
  };

  /**
   * Cycles through 3 primary modes:
   * 'en' (Pure English) -> 'hi' (Pure Hindi) -> 'hinglish' (Hinglish) -> 'en'
   */
  const cycleLang = () => {
    setLangState((prev) => {
      if (prev === LANGS.EN) return LANGS.HI;
      if (prev === LANGS.HI) return LANGS.HINGLISH;
      return LANGS.EN;
    });
  };

  const toggleLang = cycleLang;

  const setTextScale = (scale) => {
    const clamped = Math.max(0.9, Math.min(1.4, Number(scale.toFixed(1))));
    setTextScaleState(clamped);
  };

  const isHindi = lang === 'hi' || lang === 'garh' || lang === 'garhwali';
  const isEnglish = lang === 'en';
  const isHinglish = lang === 'hinglish';
  const isGarhwali = lang === 'garh' || lang === 'garhwali';

  const t = (key, overrideLang) => translate(key, overrideLang || lang);
  const l = (hi, en, hinglish) => localText(lang, hi, en, hinglish);
  const fmtDate = (d, lOverride) => formatDate(d, lOverride || lang);

  return (
    <LanguageContext.Provider
      value={{
        lang,
        language: lang,
        isHindi,
        isEnglish,
        isHinglish,
        isGarhwali,
        setLang,
        setLanguage: setLang,
        toggleLang,
        cycleLang,
        t,
        l,
        toEnglishDigits,
        formatDate: fmtDate,
        textScale,
        setTextScale,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export default LanguageContext;
