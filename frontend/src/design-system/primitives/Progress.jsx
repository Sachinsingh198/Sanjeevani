import React from 'react';
import { cn } from '../../lib/utils';

export function Progress({
  value = 0,
  max = 100,
  className,
  color = 'forest', // 'forest', 'emergency', 'warning', 'gold'
  'aria-label': ariaLabel = 'Progress indicator',
  ...props
}) {
  const percent = Math.min(100, Math.max(0, Math.round((value / max) * 100)));

  const colorClasses = {
    forest: 'bg-forest',
    emergency: 'bg-emergency',
    warning: 'bg-warning',
    gold: 'bg-accent',
  };

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn(
        'w-full h-2.5 rounded-full bg-surface-secondary overflow-hidden border border-border-subtle shadow-inner',
        className
      )}
      {...props}
    >
      <div
        style={{ width: `${percent}%` }}
        className={cn(
          'h-full rounded-full transition-all duration-300 ease-out',
          colorClasses[color] || colorClasses.forest
        )}
      />
    </div>
  );
}

export default Progress;
