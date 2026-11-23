import React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '../../lib/utils';

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export const TooltipContent = React.forwardRef(function TooltipContent(
  { className, sideOffset = 4, ...props },
  ref
) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          'z-[80] overflow-hidden rounded-xl bg-warm-indigo px-3 py-1.5 text-xs font-semibold text-white shadow-elevated animate-fadeIn',
          'border border-white/10 select-none max-w-xs',
          className
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
});

/**
 * Convenient all-in-one Tooltip helper
 */
export function SimpleTooltip({ content, children, side = 'top' }) {
  if (!content) return children;

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side={side}>{content}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

Tooltip.Provider = TooltipProvider;
Tooltip.Root = Tooltip;
Tooltip.Trigger = TooltipTrigger;
Tooltip.Content = TooltipContent;
Tooltip.Simple = SimpleTooltip;

export default Tooltip;
