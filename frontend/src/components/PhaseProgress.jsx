import React from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Stethoscope, Search, CheckCircle2 } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

/**
 * PhaseProgress — 4-step consultation breadcrumb.
 * Features buttery smooth animated fill lines between completed stages.
 * Respects reducedMotion.
 */
const PHASES = [
  { key: 'GREETING', label: 'Welcome', icon: MessageCircle },
  { key: 'CONSULTATION_EARLY', label: 'Symptoms', icon: Stethoscope },
  { key: 'CONSULTATION_LATE', label: 'Assessment', icon: Search },
  { key: 'CONCLUDED', label: 'Remedy', icon: CheckCircle2 },
];

export default function PhaseProgress({ currentPhase, turnCount = 0, symptomProfile = null }) {
  const { reducedMotion } = useTheme();
  let currentStep = 0;

  if (currentPhase === 'GREETING' || currentPhase === 'GUARDRAIL_BLOCKED') {
    currentStep = 0;
  } else if (currentPhase === 'CONSULTATION') {
    if (turnCount >= 2 || Boolean(symptomProfile?.duration || symptomProfile?.comorbidities_asked)) {
      currentStep = 2; // Assessment
    } else {
      currentStep = 1; // Symptoms
    }
  } else if (currentPhase === 'INTAKE') {
    currentStep = 1;
  } else if (currentPhase === 'PROBING') {
    currentStep = 2;
  } else if (currentPhase === 'CONCLUDED' || currentPhase === 'EMERGENCY') {
    currentStep = 3;
  } else {
    currentStep = 0;
  }

  return (
    <div className="flex items-center w-full px-1 py-2 select-none" role="progressbar" aria-valuenow={currentStep + 1} aria-valuemin={1} aria-valuemax={4} aria-label="Consultation Progress">
      {PHASES.map((phase, idx) => {
        const Icon = phase.icon;
        const isDone = idx < currentStep;
        const isActive = idx === currentStep;
        const isFuture = idx > currentStep;

        return (
          <React.Fragment key={phase.key}>
            <div className="flex flex-col items-center gap-1 flex-shrink-0">
              <motion.div
                animate={isActive && !reducedMotion ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className={`
                  w-7 h-7 rounded-full flex items-center justify-center transition-colors duration-300
                  ${isDone ? 'bg-sage text-white shadow-xs' : ''}
                  ${isActive ? 'bg-gold-warm text-slate-900 ring-2 ring-gold-warm/60 ring-offset-1 ring-offset-mist shadow-md font-bold' : ''}
                  ${isFuture ? 'bg-surface text-muted border border-border-subtle' : ''}
                `}
              >
                <Icon className="w-3.5 h-3.5" />
              </motion.div>
              <span
                className={`text-xs font-bold uppercase tracking-wide transition-colors duration-300
                  ${isDone ? 'text-sage' : ''}
                  ${isActive ? 'text-gold-warm font-extrabold' : ''}
                  ${isFuture ? 'text-muted' : ''}
                `}
              >
                {phase.label}
              </span>
            </div>

            {idx < PHASES.length - 1 && (
              <div className="flex-1 h-1 mx-1.5 rounded-full bg-border-subtle overflow-hidden relative">
                <motion.div
                  initial={reducedMotion ? false : { width: '0%' }}
                  animate={{ width: idx < currentStep ? '100%' : '0%' }}
                  transition={{ duration: reducedMotion ? 0.05 : 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full bg-sage rounded-full"
                />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
