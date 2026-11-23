import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Combines conditional class names and resolves conflicting Tailwind utility classes.
 * @param  {...any} inputs - Class values, objects, or arrays
 * @returns {string} - Optimized merged class string
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Formats numbers into localized strings if needed.
 */
export function formatNumber(num, locale = 'en-IN') {
  if (num === null || num === undefined || isNaN(num)) return '';
  return new Intl.NumberFormat(locale).format(num);
}
