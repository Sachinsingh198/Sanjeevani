import React from 'react';
import { Info, ShieldAlert } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * DisclaimerBanner — Transparent clinical AI or sample-data notice.
 * Communicates system boundaries clearly without visual noise.
 */
export function DisclaimerBanner({
  variant = 'info', // 'info' | 'clinical' | 'warning'
  title,
  children,
  action,
  className,
}) {
  const styles = {
    info: 'bg-info-bg border-info-border text-info-text',
    clinical: 'bg-sage-wash border-forest/20 text-primary',
    warning: 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text',
  };

  const Icon = variant === 'warning' ? ShieldAlert : Info;

  return (
    <div
      role="note"
      className={cn(
        'rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm',
        styles[variant] || styles.info,
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="space-y-0.5 leading-relaxed">
          {title && <p className="font-bold">{title}</p>}
          <div className="opacity-95">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export default DisclaimerBanner;
