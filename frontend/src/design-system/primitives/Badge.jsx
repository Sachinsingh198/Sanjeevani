import React from 'react';
import { cn } from '../../lib/utils';

const badgeVariants = {
  default: 'bg-surface-secondary text-primary border-border-subtle',
  sage: 'bg-primary-light text-primary border-primary/20 font-bold',
  emergency: 'bg-tier-red-bg text-tier-red-text border-tier-red-border font-bold',
  warning: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border font-bold',
  success: 'bg-tier-green-bg text-tier-green-text border-tier-green-border font-bold',
  info: 'bg-info-bg text-info-text border-info-border font-semibold',
  gold: 'bg-gold-light text-[#9B5F1D] dark:text-gold-warm border-gold-warm/30 font-bold',
  outline: 'bg-transparent text-secondary border-border-strong',
};

const sizeClasses = {
  sm: 'text-xs px-2.5 py-0.5 rounded-full gap-1 min-h-[24px]',
  md: 'text-xs sm:text-sm px-3 py-1 rounded-full gap-1.5 min-h-[28px]',
  lg: 'text-sm sm:text-base px-3.5 py-1.5 rounded-full gap-2 min-h-[32px]',
};

export function Badge({ children, variant = 'default', size = 'md', className, icon: Icon, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center font-sans tracking-wide border select-none transition-colors',
        badgeVariants[variant] || badgeVariants.default,
        sizeClasses[size] || sizeClasses.md,
        className
      )}
      {...props}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
      {children}
    </span>
  );
}

export default Badge;
