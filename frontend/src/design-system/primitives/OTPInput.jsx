import React, { useRef, useEffect } from 'react';
import { cn } from '../../lib/utils';

/**
 * OTPInput — High-tactile, accessible 6-digit OTP boxes.
 * Supports auto-advance, backspace navigation, paste handling, and numeric keypad on mobile.
 */
export function OTPInput({
  value = '',
  onChange,
  length = 6,
  disabled = false,
  autoFocus = false,
  error = false,
  className,
}) {
  const inputsRef = useRef([]);

  const digits = Array.from({ length }, (_, i) => value[i] || '');

  useEffect(() => {
    if (autoFocus && inputsRef.current[0]) {
      inputsRef.current[0].focus();
    }
  }, [autoFocus]);

  const handleChange = (index, e) => {
    const val = e.target.value.replace(/\D/g, '');
    if (!val) {
      const newChars = [...digits];
      newChars[index] = '';
      onChange?.(newChars.join('').trimEnd());
      return;
    }

    // Handle full OTP autofill / pasted string arriving in onChange
    if (val.length > 1) {
      const nextVal = val.slice(0, length);
      onChange?.(nextVal);
      const focusIdx = Math.min(nextVal.length, length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }

    // Single digit input
    const char = val[val.length - 1];
    const newChars = [...digits];
    newChars[index] = char;
    const nextVal = newChars.join('').slice(0, length);
    onChange?.(nextVal);

    // Auto-advance to next input
    if (index < length - 1 && inputsRef.current[index + 1]) {
      inputsRef.current[index + 1].focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      // If current is empty and backspace pressed, move back and focus
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (pasted) {
      onChange?.(pasted);
      const nextIndex = Math.min(pasted.length, length - 1);
      inputsRef.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      role="group"
      aria-label="One-time verification code"
      className={cn('flex items-center justify-center gap-2 sm:gap-3', className)}
    >
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => (inputsRef.current[i] = el)}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          value={digits[i]}
          disabled={disabled}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          aria-label={`Digit ${i + 1} of ${length}`}
          className={cn(
            'w-11 h-14 sm:w-13 sm:h-16 text-center text-xl sm:text-2xl font-bold font-mono rounded-xl border',
            'bg-surface text-primary shadow-2xs transition-all duration-150 outline-none',
            'focus-visible:ring-2 focus-visible:ring-forest/25 focus:border-forest',
            error
              ? 'border-emergency text-emergency focus:border-emergency focus-visible:ring-emergency/25'
              : digits[i]
              ? 'border-forest/50 bg-forest/5'
              : 'border-border-strong',
            disabled && 'opacity-50 cursor-not-allowed'
          )}
        />
      ))}
    </div>
  );
}

export default OTPInput;
