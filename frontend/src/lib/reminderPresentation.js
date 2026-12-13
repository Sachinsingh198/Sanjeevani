import { HeartPulse, Pill, Sparkles, Wind } from 'lucide-react';

export const CATEGORY_META = {
  medicine: {
    icon: Pill,
    accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
    badge: 'bg-emerald-600 text-white',
    labelEn: 'Medicine Dosage',
    labelHi: 'दवा खुराक',
  },
  yoga: {
    icon: Sparkles,
    accent: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
    badge: 'bg-amber-600 text-white',
    labelEn: 'Yoga Practice',
    labelHi: 'योग अभ्यास',
  },
  meditation: {
    icon: Wind,
    accent: 'text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border-indigo-500/30',
    badge: 'bg-indigo-600 text-white',
    labelEn: 'Meditation / Dhyan',
    labelHi: 'ध्यान व प्राणायाम',
  },
  followup: {
    icon: HeartPulse,
    accent: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
    badge: 'bg-rose-600 text-white',
    labelEn: 'Health Check-In',
    labelHi: 'स्वास्थ्य हालचाल',
  },
};

export function defaultDatetimeLocalPlusHours(hours = 6) {
  const dt = new Date(Date.now() + hours * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}
