import React from 'react';
import { cn } from '../../lib/utils';

export const IconButton = React.forwardRef(function IconButton(
  {
    icon: Icon,
    children,
    className,
    variant = 'ghost',
    size = 'md',
    isLoading = false,
    'aria-label': ariaLabel,
    disabled = false,
    type = 'button',
    ...props
  },
  ref
) {
  const variantClasses = {
    ghost: 'bg-transparent text-primary hover:bg-surface-secondary active:scale-[0.96]',
    secondary: 'bg-surface text-primary border border-border-subtle hover:bg-surface-secondary active:scale-[0.96]',
    primary: 'bg-forest text-white hover:bg-forest-deep active:scale-[0.96]',
    emergency: 'bg-emergency text-white hover:bg-[#A82E2A] active:scale-[0.96]',
  };

  const sizeClasses = {
    sm: 'min-h-[44px] min-w-[44px] p-2 rounded-xl',
    md: 'min-h-[48px] min-w-[48px] p-2.5 rounded-full',
    lg: 'min-h-[56px] min-w-[56px] p-3.5 rounded-full',
  };

  return (
    <button
      ref={ref}
      type={type}
      aria-label={ariaLabel}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center select-none transition-all duration-200 cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage focus-visible:ring-offset-2',
        'disabled:opacity-50 disabled:pointer-events-none',
        variantClasses[variant] || variantClasses.ghost,
        sizeClasses[size] || sizeClasses.md,
        className
      )}
      {...props}
    >
      {Icon && <Icon className="w-5 h-5 shrink-0" />}
      {children}
    </button>
  );
});

export default IconButton;
