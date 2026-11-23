import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

export function Switch({
  checked = false,
  onChange,
  disabled = false,
  id,
  'aria-label': ariaLabel,
  className,
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      className={cn(
        'w-12 h-7 rounded-full p-0.5 transition-colors duration-200 cursor-pointer select-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2',
        checked ? 'bg-forest' : 'bg-surface-secondary border border-border-strong',
        disabled && 'opacity-50 cursor-not-allowed',
        className
      )}
    >
      <motion.div
        animate={{ x: checked ? 20 : 2 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className="w-5 h-5 rounded-full bg-white shadow-xs"
      />
    </button>
  );
}

export default Switch;
