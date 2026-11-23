import React from 'react';
import { cn } from '../../lib/utils';
import { AlertCircle } from 'lucide-react';

export const Input = React.forwardRef(function Input(
  {
    className,
    type = 'text',
    label,
    error,
    helperText,
    id,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    disabled = false,
    ...props
  },
  ref
) {
  const generatedId = React.useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className="w-full space-y-1.5 text-left">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs sm:text-sm font-bold text-primary tracking-wide select-none"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {LeftIcon && (
          <div className="absolute left-3.5 pointer-events-none text-muted">
            <LeftIcon className="w-5 h-5" />
          </div>
        )}

        <input
          id={inputId}
          ref={ref}
          type={type}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={cn(
            'w-full bg-surface border rounded-xl text-primary font-sans text-base',
            'transition-all duration-200 outline-none shadow-2xs min-h-[48px] px-3.5 py-2.5',
            'placeholder:text-muted/70 disabled:opacity-60 disabled:cursor-not-allowed',
            'focus-visible:ring-2 focus-visible:ring-offset-1',
            LeftIcon && 'pl-11',
            RightIcon && 'pr-11',
            error
              ? 'border-emergency focus:border-emergency focus-visible:ring-emergency/30'
              : 'border-border-strong focus:border-forest focus-visible:ring-forest/25',
            className
          )}
          {...props}
        />

        {RightIcon && (
          <div className="absolute right-3.5 pointer-events-none text-muted">
            <RightIcon className="w-5 h-5" />
          </div>
        )}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-emergency flex items-center gap-1.5 animate-fadeIn"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

export default Input;
