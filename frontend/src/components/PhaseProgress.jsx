import React from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Stethoscope, Search, CheckCircle2 } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

export default function PhaseProgress({ currentPhase, turnCount = 0, symptomProfile = null }) {
  const { reducedMotion } = useTheme();
  const { l } = useLanguage();

  const phases = [
    { key: 'GREETING', label: l('स्वागत', 'Intake'), icon: MessageCircle },
    { key: 'CONSULTATION_EARLY', label: l('लक्षण', 'Symptoms'), icon: Stethoscope },
    { key: 'CONSULTATION_LATE', label: l('मूल्यांकन', 'Assessment'), icon: Search },
    { key: 'CONCLUDED', label: l('सलाह', 'Care Plan'), icon: CheckCircle2 },
  ];

  let currentStep = 0;
  if (currentPhase === 'GREETING' || currentPhase === 'GUARDRAIL_BLOCKED') {
    currentStep = 0;
  } else if (currentPhase === 'CONSULTATION') {
    if (turnCount >= 2 || Boolean(symptomProfile?.duration || symptomProfile?.comorbidities_asked)) {
      currentStep = 2;
    } else {
      currentStep = 1;
    }
  } else if (currentPhase === 'INTAKE') {
    currentStep = 1;
  } else if (currentPhase === 'PROBING') {
    currentStep = 2;
  } else if (currentPhase === 'CONCLUDED' || currentPhase === 'EMERGENCY') {
    currentStep = 3;
  }

  return (
    <div
      className="flex items-center w-full px-1 py-2 select-none"
      role="progressbar"
      aria-valuenow={currentStep + 1}
      aria-valuemin={1}
      aria-valuemax={4}
      aria-label="Consultation Progress"
    >
      {phases.map((phase, idx) => {
        const Icon = phase.icon;
        const isDone = idx < currentStep;
        const isActive = idx === currentStep;

        return (
          <React.Fragment key={phase.key}>
            <div className="flex flex-col items-center gap-1 shrink-0">
              <motion.div
                animate={isActive && !reducedMotion ? { scale: [1, 1.07, 1] } : { scale: 1 }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors duration-300 ${
                  isDone
                    ? 'bg-forest text-white shadow-xs'
                    : isActive
                    ? 'bg-[#9A3F1A] text-white ring-2 ring-[#9A3F1A]/35 ring-offset-2 ring-offset-mist font-bold'
                    : 'bg-surface-secondary text-muted border border-border-subtle'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </motion.div>
              <span
                className={`text-xs font-semibold transition-colors duration-300 ${
                  isDone
                    ? 'text-forest dark:text-sage font-bold'
                    : isActive
                    ? 'text-terracotta font-bold'
                    : 'text-muted'
                }`}
              >
                {phase.label}
              </span>
            </div>

            {idx < phases.length - 1 && (
              <div className="flex-1 h-1 mx-1.5 rounded-full bg-border-subtle overflow-hidden relative">
                <motion.div
                  initial={reducedMotion ? false : { width: '0%' }}
                  animate={{ width: idx < currentStep ? '100%' : '0%' }}
                  transition={{ duration: reducedMotion ? 0.05 : 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full bg-forest rounded-full"
                />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
