import React from 'react';
import { AlertTriangle, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../lib/utils';

const tierConfigs = {
  Red: {
    label: { hi: 'तत्काल आपातकाल', en: 'Emergency (Immediate)', hinglish: 'Emergency Tatkal' },
    sublabel: 'MTS Priority 1 • Immediate',
    classes: 'bg-tier-red-bg text-tier-red-text border-tier-red-border',
    icon: AlertCircle,
    pulse: true, // Subtle pulse on Red tier only per safety UX
  },
  Yellow: {
    label: { hi: 'अतिशीघ्र जांच (PHC)', en: 'Priority (Urgent Review)', hinglish: 'Priority Review' },
    sublabel: 'MTS Priority 2 • Within 1 hr',
    classes: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border',
    icon: AlertTriangle,
    pulse: false,
  },
  Green: {
    label: { hi: 'सामान्य सलाह (घरेलू देखभाल)', en: 'Routine (Home Care)', hinglish: 'Aam Salah' },
    sublabel: 'MTS Priority 3 • Routine Care',
    classes: 'bg-tier-green-bg text-tier-green-text border-tier-green-border',
    icon: CheckCircle2,
    pulse: false,
  },
  Info: {
    label: { hi: 'स्वास्थ्य जानकारी', en: 'Clinical Guidance', hinglish: 'Health Guidance' },
    sublabel: 'Informational',
    classes: 'bg-info-bg text-info-text border-info-border',
    icon: Info,
    pulse: false,
  },
};

export function TierBadge({
  tier = 'Green',
  language = 'hi',
  customLabel,
  showIcon = true,
  size = 'md',
  className,
  ...props
}) {
  const normalizedTier = ['Red', 'Yellow', 'Green', 'Info'].includes(tier) ? tier : 'Green';
  const config = tierConfigs[normalizedTier];
  const Icon = config.icon;

  const sizeClasses = {
    sm: 'text-xs px-2.5 py-1 rounded-full gap-1.5 min-h-[28px]',
    md: 'text-xs sm:text-sm px-3.5 py-1.5 rounded-full gap-2 min-h-[36px]',
    lg: 'text-sm sm:text-base px-4 py-2 rounded-2xl gap-2.5 min-h-[44px]',
  };

  const labelText = customLabel || config.label[language] || config.label.en;

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center font-bold border tracking-wide select-none transition-all',
        config.classes,
        sizeClasses[size] || sizeClasses.md,
        config.pulse && 'animate-pulse-gentle shadow-xs',
        className
      )}
      {...props}
    >
      {showIcon && <Icon className="w-4 h-4 shrink-0" />}
      <span>{labelText}</span>
    </span>
  );
}

export default TierBadge;
