import React from 'react';
import { cn } from '../../lib/utils';
import { Button } from './Button';
import { HeartPulse } from 'lucide-react';

export function EmptyState({
  icon: Icon = HeartPulse,
  title,
  description,
  actionLabel,
  onAction,
  className,
  children,
}) {
  return (
    <div
      className={cn(
        'clean-card p-8 sm:p-12 text-center flex flex-col items-center justify-center space-y-4 max-w-md mx-auto',
        className
      )}
    >
      <div className="w-16 h-16 rounded-3xl bg-forest/10 text-forest dark:text-sage flex items-center justify-center shadow-xs">
        <Icon className="w-8 h-8" />
      </div>

      <div className="space-y-1.5">
        <h3 className="font-serif text-lg sm:text-xl font-bold text-primary">
          {title}
        </h3>
        {description && (
          <p className="text-xs sm:text-sm text-secondary leading-relaxed max-w-xs mx-auto">
            {description}
          </p>
        )}
      </div>

      {children}

      {actionLabel && onAction && (
        <Button variant="primary" size="md" onClick={onAction} className="mt-2">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export default EmptyState;
