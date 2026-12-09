import React from 'react';
import { Link } from 'react-router-dom';
import { Info, LogIn, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * GuestAccessNotice — Calm explanation distinguishing instant Guest access
 * from optional account-backed persistence and role features.
 */
export default function GuestAccessNotice({ className = '', compact = false }) {
  const { isAuthenticated } = useAuth();
  const { l } = useLanguage();

  if (isAuthenticated) return null;

  return (
    <div
      role="note"
      className={`rounded-2xl border border-info-border bg-info-bg/70 text-info-text px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${className}`}
    >
      <div className="flex items-start gap-2 min-w-0">
        {compact ? (
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <UserCheck className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <p className="text-xs leading-relaxed">
          <strong className="font-bold">
            {l('अतिथि मोड सक्रिय:', 'Guest Access Active:')}
          </strong>{' '}
          {l(
            'आप बिना लॉगिन किए तुरंत लक्षण परामर्श और प्रारंभिक जांच कर सकते हैं। पुराने पर्चे, परिवार प्रोफ़ाइल सिंक व दवा रिमाइंडर सेव करने के लिए लॉगिन करें।',
            'Consultation and preliminary checks work without login. Sign in only when you want to save history across devices, sync family profiles, or use medicine reminders.'
          )}
        </p>
      </div>
      <Link
        to="/login"
        className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-xl bg-surface text-primary border border-border-strong hover:bg-surface-secondary text-xs font-bold shrink-0 transition-colors"
      >
        <LogIn className="w-3.5 h-3.5" />
        <span>{l('साइन इन करें', 'Sign In')}</span>
      </Link>
    </div>
  );
}
