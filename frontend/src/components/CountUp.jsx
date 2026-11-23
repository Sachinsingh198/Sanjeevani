import React, { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * CountUp — Buttery 60fps KPI number count-up animation.
 * Smoothly interpolates numeric values from start to target over duration.
 * Respects hardware-aware reducedMotion (instantly renders final value).
 * Strictly formats numbers through toEnglishDigits.
 */
export default function CountUp({
  to = 0,
  from = 0,
  duration = 700,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) {
  const { reducedMotion } = useTheme();
  const { toEnglishDigits } = useLanguage();
  const [value, setValue] = useState(reducedMotion ? to : from);

  useEffect(() => {
    if (reducedMotion) {
      setValue(to);
      return;
    }

    let startTimestamp = null;
    let animationFrameId = null;
    const startValue = from;
    const targetValue = to;
    const delta = targetValue - startValue;

    // Emphasized cubic-bezier easing: f(t) = 1 - Math.pow(1 - t, 3) (easeOutCubic)
    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const current = startValue + delta * easedProgress;

      setValue(current);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        setValue(targetValue);
      }
    };

    animationFrameId = requestAnimationFrame(step);

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [to, from, duration, reducedMotion]);

  const formattedNumber = toEnglishDigits(
    decimals > 0 ? value.toFixed(decimals) : Math.round(value).toString()
  );

  return (
    <span className={`inline-block font-mono ${className}`}>
      {prefix}{formattedNumber}{suffix}
    </span>
  );
}
