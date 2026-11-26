import React from 'react';
import { BarChart3, AlertCircle, AlertTriangle, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

/**
 * TierDistributionChart — Clinical MTS triage breakdown donut & progress tracks.
 * Handles empty/zero totals transparently without rendering misleading metrics.
 */
export default function TierDistributionChart({ counts = { red: 0, yellow: 0, green: 0 } }) {
  const { l, toEnglishDigits } = useLanguage();
  const rCount = Number(counts?.red || 0);
  const yCount = Number(counts?.yellow || 0);
  const gCount = Number(counts?.green || 0);
  const sum = rCount + yCount + gCount;
  const divisor = sum > 0 ? sum : 1;

  const redPct = sum > 0 ? Math.round((rCount / divisor) * 100) : 0;
  const yellowPct = sum > 0 ? Math.round((yCount / divisor) * 100) : 0;
  const greenPct = sum > 0 ? Math.max(0, 100 - redPct - yellowPct) : 0;

  const radius = 38;
  const circ = 2 * Math.PI * radius;
  const redStroke = (rCount / divisor) * circ;
  const yellowStroke = (yCount / divisor) * circ;
  const greenStroke = (gCount / divisor) * circ;

  const redOffset = 0;
  const yellowOffset = -redStroke;
  const greenOffset = -(redStroke + yellowStroke);

  const tiers = [
    {
      label: l('Red — तत्काल आपातकाल (108)', 'Red — Immediate Emergency (108)', 'Red — Tatkal Emergency'),
      desc: l('तत्काल CHC रेफरल एवं एम्बुलेंस सहायता', 'Immediate clinical dispatch & CHC escalation'),
      value: rCount,
      pct: redPct,
      colorClass: 'bg-[#B42824]',
      textClass: 'text-tier-red-text',
      icon: AlertCircle,
    },
    {
      label: l('Yellow — प्राथमिकता जांच (PHC)', 'Yellow — Urgent Clinic Review (PHC)', 'Yellow — Priority Clinic Review'),
      desc: l('24 घंटे के भीतर प्राथमिक स्वास्थ्य केंद्र जांच', 'PHC medical follow-up within 24 hours'),
      value: yCount,
      pct: yellowPct,
      colorClass: 'bg-[#C97A24]',
      textClass: 'text-tier-yellow-text',
      icon: AlertTriangle,
    },
    {
      label: l('Green — सामान्य घरेलू देखभाल', 'Green — Routine Home Care', 'Green — Home Care'),
      desc: l('आयुष घरेलू देखभाल व लक्षण निगरानी', 'AYUSH guidance & self-monitoring'),
      value: gCount,
      pct: greenPct,
      colorClass: 'bg-[#1E6B47]',
      textClass: 'text-tier-green-text',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="clean-card p-5 sm:p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h3 className="font-serif font-bold text-base sm:text-lg text-primary flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-forest dark:text-sage shrink-0" />
            <span>{l('ट्राइएज स्तर वितरण', 'Triage Tier Distribution', 'Triage Tier Distribution')}</span>
          </h3>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage border border-forest/15">
            {sum > 0 ? l('लाइव डेटा', 'Live Cases') : l('प्रतीक्षारत', 'No Cases')}
          </span>
        </div>
        <p className="text-xs text-muted mb-4">
          {l('परामर्श मामलों का क्लिनिकल प्राथमिकता अनुपात', 'Proportion of encounters across clinical MTS urgency tiers')}
        </p>

        {/* Donut Chart + Summary */}
        <div className="flex flex-col sm:flex-row items-center gap-5 my-3 bg-surface-secondary/65 p-4 rounded-2xl border border-border-subtle">
          <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="transparent"
                stroke="var(--border-subtle)"
                strokeWidth="11"
              />
              {sum > 0 && (
                <>
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="transparent"
                    stroke="#1E6B47"
                    strokeWidth="11"
                    strokeDasharray={`${greenStroke} ${circ - greenStroke}`}
                    strokeDashoffset={greenOffset}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="transparent"
                    stroke="#C97A24"
                    strokeWidth="11"
                    strokeDasharray={`${yellowStroke} ${circ - yellowStroke}`}
                    strokeDashoffset={yellowOffset}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="transparent"
                    stroke="#B42824"
                    strokeWidth="11"
                    strokeDasharray={`${redStroke} ${circ - redStroke}`}
                    strokeDashoffset={redOffset}
                  />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xl font-serif font-bold text-primary leading-none">
                {toEnglishDigits(sum)}
              </span>
              <span className="text-xs font-semibold text-muted mt-0.5">
                {l('कुल', 'Total')}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2.5">
            {tiers.map((tier) => {
              const Icon = tier.icon;
              return (
                <div key={tier.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-primary truncate">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${tier.textClass}`} />
                      <span className="truncate">{tier.label}</span>
                    </span>
                    <span className="font-mono font-bold text-primary shrink-0">
                      {toEnglishDigits(tier.value)} ({toEnglishDigits(tier.pct)}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface border border-border-subtle overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${tier.colorClass}`}
                      style={{ width: `${tier.pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
