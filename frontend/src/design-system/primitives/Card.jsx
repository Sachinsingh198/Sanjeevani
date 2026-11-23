import React from 'react';
import { cn } from '../../lib/utils';

export function Card({ className, children, interactive = false, ...props }) {
  return (
    <div
      className={cn(
        'bg-surface border border-border-subtle rounded-2xl shadow-card transition-all duration-200',
        interactive && 'clean-card-interactive cursor-pointer hover:border-sage/40 hover:-translate-y-0.5 hover:shadow-elevated',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }) {
  return (
    <div className={cn('p-5 sm:p-6 pb-2 sm:pb-3 space-y-1.5 text-left', className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children, as: Component = 'h3', ...props }) {
  return (
    <Component
      className={cn('font-serif text-lg sm:text-xl font-bold tracking-tight text-primary', className)}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardDescription({ className, children, ...props }) {
  return (
    <p className={cn('text-xs sm:text-sm text-secondary leading-relaxed', className)} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ className, children, ...props }) {
  return (
    <div className={cn('p-5 sm:p-6 pt-2 sm:pt-3', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...props }) {
  return (
    <div
      className={cn(
        'p-5 sm:p-6 pt-3 border-t border-border-subtle/60 flex items-center justify-between gap-3',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export default Card;
