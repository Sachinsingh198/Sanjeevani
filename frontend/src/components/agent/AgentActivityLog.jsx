import React from 'react';
import { Activity, CheckCircle2, AlertTriangle, Clock, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function AgentActivityLog({ logs = [] }) {
  const { l } = useLanguage();

  return (
    <aside
      aria-label={l('एजेंट गतिविधि लॉग', 'Agent transparent activity log')}
      className="clean-card p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <h2 className="font-serif font-bold text-base text-primary flex items-center gap-2">
          <Activity className="w-4 h-4 text-forest dark:text-sage" />
          <span>{l('एजेंट गतिविधि लॉग', 'Agent Activity Log')}</span>
        </h2>
        <span className="font-mono text-xs text-muted">{logs.length}</span>
      </div>

      {logs.length === 0 ? (
        <p className="text-xs text-muted leading-relaxed">
          {l(
            'जब आप लक्ष्य दर्ज करेंगे, तो हर निर्णय, टूल उपयोग और सत्यापन परिणाम यहाँ पारदर्शी रूप से दिखेगा।',
            'Once you submit a goal, every decision, tool check, and validated result appears here transparently.'
          )}
        </p>
      ) : (
        <ol
          tabIndex={0}
          aria-label={l('गतिविधि सूची', 'Agent activity log entries')}
          className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-forest dark:focus-visible:ring-sage rounded-xl"
        >
          {logs.map((entry, idx) => {
            const st = entry.status || 'completed';
            let iconEl = <CheckCircle2 className="w-4 h-4 text-tier-green-text shrink-0 mt-0.5" />;
            if (st === 'failed' || st === 'requires_attention') {
              iconEl = <AlertTriangle className="w-4 h-4 text-tier-red-text shrink-0 mt-0.5" />;
            } else if (st === 'emergency_halt') {
              iconEl = <ShieldAlert className="w-4 h-4 text-tier-red-text shrink-0 mt-0.5" />;
            } else if (st === 'pending' || st === 'in_progress') {
              iconEl = <Clock className="w-4 h-4 text-tier-yellow-text shrink-0 mt-0.5" />;
            }

            return (
              <li
                key={entry.id || `${idx}-${entry.created_at}`}
                className="p-3 rounded-xl bg-surface-secondary/55 border border-border-subtle text-xs space-y-1"
              >
                <div className="flex items-start gap-2">
                  {iconEl}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono font-bold text-primary uppercase">
                        {entry.stage}
                      </span>
                      {entry.tool_name && (
                        <span className="font-mono px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-muted">
                          {entry.tool_name}
                        </span>
                      )}
                    </div>
                    <p className="text-secondary mt-1 leading-relaxed">{entry.summary}</p>
                    <div className="flex items-center justify-between mt-1 text-muted font-mono">
                      <span>{entry.created_at ? new Date(entry.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                      {entry.detail?.simulated && <span>Simulated</span>}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
