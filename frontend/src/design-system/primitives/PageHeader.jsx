import React from 'react';
import { cn } from '../../lib/utils';
import BackButton from '../../components/BackButton';

/**
 * PageHeader — Uniform editorial page header for Sanjeevani portals.
 * Enforces restrained typography scale, optional back navigation,
 * concise eyebrow badge, and right-aligned action cluster.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  backTo,
  backLabel,
  onBack,
  actions,
  badge,
  className,
  children,
}) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 pb-5 border-b border-border-subtle',
        className
      )}
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {(backTo || onBack || eyebrow || badge) && (
            <div className="flex flex-wrap items-center gap-2.5">
              {(backTo || onBack) && (
                <BackButton
                  fallback={backTo || '/mitra'}
                  label={backLabel}
                  onClick={onBack}
                  className="bg-surface border border-border-subtle rounded-xl px-2.5 !min-h-[38px] !min-w-[38px]"
                />
              )}
              {eyebrow && (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sage dark:text-booti-glow bg-sage-wash px-2.5 py-1 rounded-full border border-forest/15 dark:border-sage/25">
                  {eyebrow}
                </span>
              )}
              {badge}
            </div>
          )}

          {title && (
            <h1 className="font-serif font-bold text-2xl sm:text-3xl text-primary tracking-tight leading-tight">
              {title}
            </h1>
          )}

          {subtitle && (
            <p className="text-sm sm:text-base text-secondary max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
      {children}
    </header>
  );
}

export default PageHeader;
