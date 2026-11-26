import React from 'react';
import { cn } from '../../lib/utils';

export function Table({ className, ...props }) {
  return (
    <div className="w-full overflow-x-auto rounded-2xl border border-border-subtle bg-surface">
      <table className={cn('w-full caption-bottom text-sm text-left border-collapse', className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }) {
  return <thead className={cn('bg-surface-secondary/75 border-b border-border-subtle', className)} {...props} />;
}

export function TableBody({ className, ...props }) {
  return <tbody className={cn('divide-y divide-border-subtle', className)} {...props} />;
}

export function TableRow({ className, ...props }) {
  return (
    <tr
      className={cn('transition-colors hover:bg-surface-secondary/45 data-[state=selected]:bg-sage-wash', className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }) {
  return (
    <th
      className={cn(
        'h-11 px-4 text-left align-middle text-xs font-bold uppercase tracking-wider text-muted whitespace-nowrap',
        className
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }) {
  return <td className={cn('p-4 align-middle text-sm text-primary', className)} {...props} />;
}

export default Table;
