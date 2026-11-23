import React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '../../lib/utils';

export const Tabs = TabsPrimitive.Root;

export const TabsList = React.forwardRef(function TabsList(
  { className, ...props },
  ref
) {
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        'inline-flex items-center gap-1.5 p-1 rounded-2xl bg-surface-secondary border border-border-subtle shadow-2xs',
        'overflow-x-auto no-scrollbar max-w-full',
        className
      )}
      {...props}
    />
  );
});

export const TabsTrigger = React.forwardRef(function TabsTrigger(
  { className, ...props },
  ref
) {
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl select-none',
        'text-secondary hover:text-primary transition-all duration-200 cursor-pointer min-h-[44px]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage',
        'data-[state=active]:bg-surface data-[state=active]:text-primary data-[state=active]:shadow-xs data-[state=active]:font-bold',
        className
      )}
      {...props}
    />
  );
});

export const TabsContent = React.forwardRef(function TabsContent(
  { className, ...props },
  ref
) {
  return (
    <TabsPrimitive.Content
      ref={ref}
      className={cn(
        'mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage rounded-2xl',
        'data-[state=inactive]:hidden animate-fadeIn',
        className
      )}
      {...props}
    />
  );
});

Tabs.Root = Tabs;
Tabs.List = TabsList;
Tabs.Trigger = TabsTrigger;
Tabs.Content = TabsContent;

export default Tabs;
