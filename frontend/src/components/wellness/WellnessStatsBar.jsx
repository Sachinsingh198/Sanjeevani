import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Clock, Activity, Flame, Droplet, RotateCcw, Mountain,
} from 'lucide-react';
import toast from 'react-hot-toast';
import BackButton from '../BackButton';
import DisclaimerBanner from '../../design-system/primitives/DisclaimerBanner';

export default function WellnessStatsBar({
  wellnessStats,
  timeSlotInfo,
  handleDrinkWater,
  recordWellnessAction,
  l,
  isHindi,
  easyMode = false,
}) {
  return (
    <div className="space-y-4">
      <div className="clean-card p-5 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <BackButton fallback="/mitra" />
              <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-sage-wash text-forest dark:text-sage border border-forest/15">
                {l('संजीवनी आरोग्यशाला', 'Sanjeevani Wellness Studio')}
              </span>
              <span className="text-xs text-muted flex items-center gap-1 font-medium">
                <Mountain className="w-3.5 h-3.5 text-forest dark:text-sage" /> {l('चमोली हिमालयी साधना', 'Chamoli Hill Sanctuary')}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-primary tracking-tight">
              {l('आरोग्यशाला', 'Daily Wellness Sanctuary')}
            </h1>
            <p className="text-xs sm:text-sm text-secondary mt-1 leading-relaxed">
              {easyMode
                ? l(
                    'सांस लेने, हल्के योग, हर्बल चाय और दैनिक जल के सरल अभ्यास।',
                    'Simple daily practices for calm breathing, gentle movement, herbal tea, and water intake.'
                  )
                : l(
                    'वैदिक श्वास चक्र, त्रिदोष परीक्षण, मर्म चिकित्सा एवं हिमालयी जड़ी-बूटी ज्ञान।',
                    'Guided breathing, gentle yoga posture practice, Dosha self-check, and regional herbal traditions.'
                  )}
            </p>
          </div>

          {/* Mindful Minutes, Cycles & Daily Streak Progress Rings */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
              <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                <svg className="w-9 h-9 -rotate-90" aria-hidden="true">
                  <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                  <circle
                    cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                    strokeDasharray={88}
                    strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.mindfulMinutesToday / 15))}
                    strokeLinecap="round"
                    className="text-forest transition-all duration-700"
                  />
                </svg>
                <Clock className="w-3.5 h-3.5 text-forest absolute" aria-hidden="true" />
              </div>
              <div>
                <span className="text-xs text-muted uppercase font-bold block leading-none">{l('सजग समय', 'Mindful')}</span>
                <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                  {wellnessStats.mindfulMinutesToday}/15 {l('मि', 'm')}
                </span>
              </div>
            </div>

            {!easyMode && (
              <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
                <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                  <svg className="w-9 h-9 -rotate-90" aria-hidden="true">
                    <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                    <circle
                      cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                      strokeDasharray={88}
                      strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.breathCyclesToday / 30))}
                      strokeLinecap="round"
                      className="text-terracotta transition-all duration-700"
                    />
                  </svg>
                  <Activity className="w-3.5 h-3.5 text-terracotta absolute" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-xs text-muted uppercase font-bold block leading-none">{l('श्वास चक्र', 'Breaths')}</span>
                  <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                    {wellnessStats.breathCyclesToday}/30
                  </span>
                </div>
              </div>
            )}

            <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
              <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                <svg className="w-9 h-9 -rotate-90" aria-hidden="true">
                  <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                  <circle
                    cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                    strokeDasharray={88}
                    strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.streakDays / 7))}
                    strokeLinecap="round"
                    className="text-amber-gold transition-all duration-700"
                  />
                </svg>
                <Flame className="w-3.5 h-3.5 text-amber-gold absolute" aria-hidden="true" />
              </div>
              <div>
                <span className="text-xs text-muted uppercase font-bold block leading-none">{l('साधना क्रम', 'Streak')}</span>
                <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                  {wellnessStats.streakDays} {l('दिन', wellnessStats.streakDays === 1 ? 'Day' : 'Days')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Himalayan Spring Water Tracker */}
        <div className="pt-3 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Droplet className="w-4 h-4 text-info shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold text-primary">
              {l('दैनिक जल साधना:', 'Daily Hydration:')}
            </span>
            <span className="text-xs font-semibold text-muted">
              {wellnessStats.waterGlassesToday}/8 {l('गिलास', 'Glasses')} ({wellnessStats.waterGlassesToday * 250}ml)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 py-1">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
              const filled = idx < wellnessStats.waterGlassesToday;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDrinkWater(idx)}
                  aria-label={l(`गिलास ${idx + 1}`, `Log glass ${idx + 1}`)}
                  aria-pressed={filled}
                  title={l(`गिलास ${idx + 1}`, `Glass ${idx + 1}`)}
                  className={`min-w-[44px] min-h-[44px] px-2 rounded-xl border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    filled
                      ? 'bg-[#0369A1] text-white border-[#075985] shadow-xs'
                      : 'bg-surface-secondary border-border-strong text-secondary hover:border-info'
                  }`}
                >
                  <Droplet className={`w-3.5 h-3.5 ${filled ? 'fill-current' : ''}`} aria-hidden="true" />
                  <span className="text-xs font-bold leading-none mt-0.5">{idx + 1}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                recordWellnessAction({
                  event_type: 'hydration',
                  water_glasses: 0,
                  log_event: false,
                });
                toast(l('जल गणना रीसेट की गई', 'Hydration reset for today'), { icon: '💧' });
              }}
              className="min-w-[44px] min-h-[44px] text-xs text-muted hover:text-primary px-2.5 py-2 rounded-xl border border-border-subtle hover:bg-surface-secondary cursor-pointer flex items-center justify-center"
              aria-label={l('जल ट्रैकर रीसेट करें', 'Reset water log')}
              title={l('जल ट्रैकर रीसेट करें', 'Reset water log')}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 7-Day Consistency & Active Time Slot Strip */}
        {!easyMode && (
          <div className="pt-3 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sage-wash text-forest dark:text-sage">
                {isHindi ? timeSlotInfo.badgeHi : timeSlotInfo.badgeEn}
              </span>
              <span className="text-xs text-muted">
                {l('पिछले 7 दिनों की निरंतरता', '7-Day Practice Log')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(wellnessStats.last7Days || []).map((dayItem) => (
                <div
                  key={dayItem.date}
                  title={`${dayItem.date}: ${dayItem.minutes}m • ${dayItem.breathCycles} breaths • ${dayItem.waterGlasses} glasses`}
                  className={`px-2.5 py-1.5 rounded-lg border text-center min-w-[40px] transition-all ${
                    dayItem.isToday
                      ? 'border-forest bg-sage-wash text-primary font-bold'
                      : dayItem.active
                        ? 'border-tier-green-border bg-tier-green-bg text-tier-green-text'
                        : 'border-border-subtle bg-surface-secondary/70 text-muted'
                  }`}
                >
                  <span className="block text-xs leading-tight">
                    {isHindi ? dayItem.dayShortHi : dayItem.dayShortEn}
                  </span>
                  <span
                    className={`mt-1 mx-auto block w-2 h-2 rounded-full ${
                      dayItem.active ? 'bg-tier-green-accent' : 'bg-border-strong'
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Clear boundary banner: Wellness vs Medical Consultation */}
      <DisclaimerBanner
        variant="info"
        compact
        title={l('दैनिक आरोग्य अभ्यास — चिकित्सीय जांच नहीं', 'Daily Wellness Practice — Not Clinical Care')}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            {l(
              'यह विभाग श्वास, योग और घरेलू दिनचर्या के लिए है। नए शारीरिक लक्षण या बीमारी होने पर परामर्श कक्ष का उपयोग करें।',
              'This sanctuary supports relaxation, posture, and daily habits. For new medical symptoms, please use Medical Consultation.'
            )}
          </span>
          <Link
            to="/mitra/chat"
            className="inline-flex items-center gap-1 text-xs font-bold text-forest dark:text-sage underline shrink-0 min-h-[44px] px-1"
          >
            <span>{l('स्वास्थ्य परामर्श खोलें', 'Open Consultation')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </DisclaimerBanner>
    </div>
  );
}
