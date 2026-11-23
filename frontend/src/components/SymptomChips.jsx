import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

/**
 * SymptomChips — Accessible quick symptom selector.
 * Features spring tap feedback, chip->input fill animation, and i18n.
 * Respects reducedMotion.
 */
const COMMON_SYMPTOMS = [
  { id: 'fever', hi: 'तेज़ बुखार (Fever)', en: 'High Fever', value: 'मुझे 2 दिन से बुखार आ रहा है (Fever for 2 days)' },
  { id: 'cough', hi: 'खांसी व ज़ुकाम', en: 'Cough & Cold', value: 'खांसी और ज़ुकाम हो रहा है (Cough & Cold)' },
  { id: 'stomach', hi: 'पेट में दर्द', en: 'Stomach Pain', value: 'पेट में दर्द हो रहा है (Abdominal pain)' },
  { id: 'headache', hi: 'सिरदर्द व भारीपन', en: 'Headache', value: 'सिर में तेज दर्द है (Severe headache)' },
  { id: 'dizziness', hi: 'चक्कर आना', en: 'Dizziness', value: 'कमजोरी से चक्कर आ रहे हैं (Feeling dizzy)' },
  { id: 'joint', hi: 'जोड़ों का दर्द', en: 'Joint Pain', value: 'जोड़ों और घुटनों में दर्द है (Joint pain)' },
  { id: 'vomit', hi: 'उल्टी / दस्त', en: 'Vomiting / Loose Motion', value: 'उल्टी और दस्त की समस्या है (Vomiting & loose motions)' },
  { id: 'breath', hi: 'सांस लेने में भारीपन', en: 'Breathlessness', value: 'सांस लेने में कठिनाई हो रही है (Difficulty breathing)' },
];

export default function SymptomChips({ onPick, disabled }) {
  const { l, isHindi } = useLanguage();
  const { reducedMotion } = useTheme();
  const [activeChip, setActiveChip] = useState(null);

  const handleClick = (chip) => {
    if (disabled) return;
    setActiveChip(chip.id);
    setTimeout(() => {
      onPick(chip.value);
      setActiveChip(null);
    }, 120);
  };

  return (
    <div className="flex flex-wrap gap-2 px-1 select-none">
      {COMMON_SYMPTOMS.map((s, index) => {
        const isSelected = activeChip === s.id;
        return (
          <motion.button
            key={s.id}
            type="button"
            disabled={disabled}
            whileTap={reducedMotion ? {} : { scale: 0.94 }}
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: isSelected ? 1.05 : 1,
            }}
            transition={{
              duration: 0.22,
              delay: reducedMotion ? 0 : Math.min(index * 0.03, 0.24),
              ease: [0.16, 1, 0.3, 1],
            }}
            onClick={() => handleClick(s)}
            className={`text-xs font-semibold px-3 py-2 min-h-[44px] rounded-full border transition-colors cursor-pointer disabled:opacity-40 flex items-center justify-center ${
              isSelected
                ? 'bg-sage text-white border-sage shadow-xs'
                : 'bg-surface-secondary text-primary border-border-subtle hover:border-sage/40 hover:bg-sage/10'
            }`}
          >
            {isHindi ? s.hi : s.en}
          </motion.button>
        );
      })}
    </div>
  );
}
