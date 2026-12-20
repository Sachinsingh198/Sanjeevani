import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw, ShieldCheck, Volume2 } from 'lucide-react';
import { fetchCaptcha } from '../api/authClient';
import { useLanguage } from '../context/LanguageContext';
import { speakCue } from '../lib/audioSynthesizer';

/**
 * Self-hosted free SVG math challenge CAPTCHA for Login and Signup forms.
 * Keeps challenges single-use via backend HMAC-signed captcha_id tokens.
 */
export default function CaptchaWidget({
  inputId = 'auth-captcha-input',
  value,
  onChange,
  refreshTrigger = 0,
  error = '',
}) {
  const { l, isHindi } = useLanguage();
  const [captchaData, setCaptchaData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await fetchCaptcha();
      setCaptchaData(res);
      onChangeRef.current?.({ captchaId: res.captcha_id, captchaAnswer: '' });
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChallenge();
  }, [loadChallenge, refreshTrigger]);

  const handleAnswerChange = (e) => {
    const cleaned = e.target.value.replace(/[^\d-]/g, '').slice(0, 6);
    onChange?.({
      captchaId: captchaData?.captcha_id || '',
      captchaAnswer: cleaned,
    });
  };

  return (
    <div className="p-3.5 rounded-2xl bg-surface-secondary/75 border border-border-subtle space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="flex-1 basis-[8rem] text-xs font-bold text-primary flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-forest dark:text-sage shrink-0" />
          <span>{l('मानव सुरक्षा जांच (CAPTCHA) *', 'Security Check (CAPTCHA) *')}</span>
        </label>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              speakCue(
                l('चित्र में दिखाए गए आसान गणित प्रश्न का उत्तर बॉक्स में लिखें।', 'Enter the answer to the math problem shown in the image.'),
                isHindi ? 'hi-IN' : 'en-US'
              )
            }
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-1.5 rounded-lg hover:bg-surface text-secondary hover:text-primary cursor-pointer"
            title={l('निर्देश सुनें', 'Hear instructions')}
            aria-label={l('निर्देश सुनें', 'Hear instructions')}
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={loadChallenge}
            disabled={loading}
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] gap-1 px-2 py-1 rounded-lg bg-surface border border-border-subtle hover:border-forest/40 text-xs font-semibold text-primary cursor-pointer disabled:opacity-50"
            title={l('नया CAPTCHA लाएं', 'Refresh CAPTCHA')}
            aria-label={l('CAPTCHA बदलें', 'New CAPTCHA')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{l('बदलें', 'New')}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="shrink-0 h-[56px] rounded-xl overflow-hidden border border-border-subtle bg-surface flex items-center justify-center px-1 min-w-0 sm:min-w-[196px]">
          {loading ? (
            <span className="text-xs text-muted font-medium px-4">
              {l('लोड हो रहा है...', 'Loading challenge...')}
            </span>
          ) : loadFailed || !captchaData?.svg_data_uri ? (
            <button
              type="button"
              onClick={loadChallenge}
              className="text-xs font-bold text-terracotta px-3 py-2 cursor-pointer"
            >
              {l('पुनः लोड करें', 'Tap to retry')}
            </button>
          ) : (
            <img
              src={captchaData.svg_data_uri}
              alt={l('सुरक्षा गणित प्रश्न', 'CAPTCHA math challenge')}
              className="h-[54px] w-[194px] object-contain select-none bg-white"
              draggable={false}
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={value?.captchaAnswer ?? ''}
            onChange={handleAnswerChange}
            placeholder={l('उत्तर लिखें', 'Answer')}
            aria-invalid={Boolean(error)}
            className={`w-full px-3.5 py-2.5 rounded-xl border bg-surface text-primary font-mono font-bold text-base focus:outline-none focus:border-forest min-h-[56px] ${
              error ? 'border-emergency ring-1 ring-emergency/30' : 'border-border-subtle'
            }`}
          />
        </div>
      </div>

      {error && <p className="text-xs font-semibold text-tier-red-text">{error}</p>}
    </div>
  );
}
