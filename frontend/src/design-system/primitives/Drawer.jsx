import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

export const Drawer = DialogPrimitive.Root;
export const DrawerTrigger = DialogPrimitive.Trigger;
export const DrawerClose = DialogPrimitive.Close;

export const DrawerContent = React.forwardRef(function DrawerContent(
  {
    className,
    children,
    side = 'bottom', // 'bottom' on mobile, 'right' on desktop
    showClose = true,
    closeAriaLabel = 'Close drawer',
    ...props
  },
  ref
) {
  const sideClasses = {
    bottom: 'fixed inset-x-0 bottom-0 z-50 rounded-t-3xl max-h-[85vh] animate-slideInBottom',
    right: 'fixed inset-y-0 right-0 z-50 w-full sm:max-w-md rounded-l-3xl max-h-screen animate-slideInRight',
  };

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs radix-dialog-overlay" />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          'clean-card border-t border-border-subtle bg-surface shadow-elevated p-6 flex flex-col focus:outline-none overflow-y-auto select-text',
          sideClasses[side] || sideClasses.bottom,
          className
        )}
        {...props}
      >
        {/* Grab handle for bottom sheet on mobile */}
        {side === 'bottom' && (
          <div className="w-12 h-1.5 rounded-full bg-border-strong/40 mx-auto mb-4 shrink-0" />
        )}

        {children}

        {showClose && (
          <DialogPrimitive.Close asChild>
            <button
              type="button"
              className="absolute top-4 right-4 p-2 rounded-full text-secondary hover:text-primary hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-sage"
              aria-label={closeAriaLabel}
            >
              <X className="w-4 h-4" />
            </button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
});

export const DrawerHeader = ({ className, ...props }) => (
  <div className={cn('flex flex-col space-y-1.5 text-left mb-4', className)} {...props} />
);

export const DrawerTitle = React.forwardRef(function DrawerTitle({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Title
      ref={ref}
      className={cn('font-serif text-lg sm:text-xl font-bold text-primary', className)}
      {...props}
    />
  );
});

export const DrawerDescription = React.forwardRef(function DrawerDescription({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Description
      ref={ref}
      className={cn('text-xs sm:text-sm text-secondary leading-relaxed', className)}
      {...props}
    />
  );
});

Drawer.Root = Drawer;
Drawer.Trigger = DrawerTrigger;
Drawer.Close = DrawerClose;
Drawer.Content = DrawerContent;
Drawer.Header = DrawerHeader;
Drawer.Title = DrawerTitle;
Drawer.Description = DrawerDescription;

export default Drawer;
