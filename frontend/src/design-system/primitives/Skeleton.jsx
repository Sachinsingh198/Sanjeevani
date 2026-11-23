import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Skeleton — Pure semantic placeholder block with Himalayan shimmer animation.
 */
export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-busy="true"
      className={cn(
        'bg-surface-secondary relative overflow-hidden rounded-xl animate-pulse',
        'after:absolute after:inset-0 after:animate-shimmer after:pointer-events-none',
        className
      )}
      {...props}
    />
  );
}

export default Skeleton;
