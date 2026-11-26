import React from 'react';
import { cn } from '../../lib/utils';
import { Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';

const variantClasses = {
  primary: 'bg-forest text-white hover:bg-forest-deep shadow-subtle border border-white/10 active:scale-[0.98]',
  'voice-hero': 'btn-voice-hero text-white active:scale-[0.98]',
  secondary: 'bg-surface text-primary border border-border-strong hover:bg-surface-secondary active:scale-[0.98] shadow-2xs',
  emergency: 'bg-[#B42824] text-white hover:bg-[#911E1B] shadow-md active:scale-[0.98] border border-transparent',
  gold: 'bg-[#9E411C] text-white hover:bg-[#823415] shadow-2xs active:scale-[0.98]',
  outline: 'bg-transparent text-primary border border-border-strong hover:bg-surface-secondary active:scale-[0.98]',
  ghost: 'bg-transparent text-primary hover:bg-surface-secondary active:scale-[0.98]',
};

const sizeClasses = {
  sm: 'min-h-[44px] px-3.5 py-1.5 text-xs rounded-xl gap-1.5',
  md: 'min-h-[48px] px-5 py-2.5 text-sm sm:text-base rounded-full gap-2 font-semibold',
  lg: 'min-h-[54px] px-7 py-3 text-base rounded-full gap-2.5 font-bold',
  icon: 'min-h-[48px] min-w-[48px] p-2.5 rounded-full flex items-center justify-center',
};

export const Button = React.forwardRef(function Button(
  {
    children,
    className,
    variant = 'primary',
    size = 'md',
    isLoading = false,
    loadingText,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    disabled = false,
    type = 'button',
    ...props
  },
  ref
) {
  const isVoiceHero = variant === 'voice-hero';
  const effectiveSize = isVoiceHero && size === 'md' ? 'lg' : size;

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center select-none transition-all duration-200 cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage focus-visible:ring-offset-2',
        'disabled:opacity-50 disabled:pointer-events-none disabled:cursor-not-allowed',
        variantClasses[variant] || variantClasses.primary,
        sizeClasses[effectiveSize] || sizeClasses.md,
        className
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : LeftIcon ? (
        <LeftIcon className="w-4 h-4 shrink-0" />
      ) : null}

      {isLoading && loadingText ? (
        <span>{loadingText}</span>
      ) : children ? (
        <span>{children}</span>
      ) : null}

      {!isLoading && RightIcon && <RightIcon className="w-4 h-4 shrink-0" />}
    </button>
  );
});

export default Button;
