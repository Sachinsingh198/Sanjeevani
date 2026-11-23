import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { TierBadge as PrimitiveTierBadge } from '../design-system/primitives/TierBadge';

export default function TierBadge({ tier, size = 'md', className = '' }) {
  const { lang } = useLanguage();
  return <PrimitiveTierBadge tier={tier} language={lang || 'hi'} size={size} className={className} />;
}
