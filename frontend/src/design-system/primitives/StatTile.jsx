import React from 'react';
import { cn } from '../../lib/utils';
import CountUp from '../../components/CountUp';

const TONE_MAP = {
  forest: 'bg-sage-wash text-forest dark:text-sage border-forest/15',
  terracotta: 'bg-terracotta/12 text-terracotta border-terracotta/25',
  amber: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border',
  emergency: 'bg-tier-red-bg text-tier-red-text border-tier-red-border',
  success: 'bg-tier-green-bg text-tier-green-text border-tier-green-border',
  info: 'bg-info-bg text-info-text border-info-border',
};

/**
 * StatTile — Restrained clinical KPI metric card.
 * Supports smooth CountUp integers or formatted values, honest source tag,
 * and clickable drilldown when interactive.
 */
export function StatTile({
  icon: Icon,
  label,
  value,
  meta,
  tone = 'forest',
  onClick,
  className,
}) {
  const isPureNumber = typeof value === 'number' && Number.isFinite(value);
  const Component = onClick ? 'button' : 'div';

  return (
    <Component
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'clean-card p-4 sm:p-5 text-left flex items-start gap-3.5 transition-all w-full',
        onClick && 'cursor-pointer hover:border-border-strong hover:shadow-elevated active:scale-[0.99]',
        className
      )}
    >
      {Icon && (
        <div
          className={cn(
            'w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0',
            TONE_MAP[tone] || TONE_MAP.forest
          )}
        >
          <Icon className="w-5 h-5" />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wider text-muted truncate">
          {label}
        </p>
        <div className="mt-1 font-serif font-bold text-2xl sm:text-3xl text-primary leading-none">
          {isPureNumber ? <CountUp to={value} /> : value}
        </div>
        {meta && (
          <p className="mt-1.5 text-xs text-secondary leading-snug">
            {meta}
          </p>
        )}
      </div>
    </Component>
  );
}

export default StatTile;
