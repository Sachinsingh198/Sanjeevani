import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Leaf, Volume2, Square, Clock, AlertCircle, ChevronDown, ChevronUp
} from 'lucide-react';
import { speakText, stopAllVoiceAudio } from '../api/voiceClient';
import { useLanguage } from '../context/LanguageContext';
import Badge from '../design-system/primitives/Badge';
import { InlineClinicalText } from './StructuredBotMessage';

/**
 * Universal Botanical and Kitchen Ingredient Dictionary
 * Provides clean pictograms and names for common household remedies.
 */
const INGREDIENT_LOOKUP = [
  { keys: ['tulsi', 'holy basil'], nameHi: 'तुलसी', icon: '🌿', amount: '5-7 ताज़ा पत्ते' },
  { keys: ['mulethi', 'licorice', 'yashtimadhu'], nameHi: 'मुलेठी', icon: '🪵', amount: '1/2 छोटा चम्मच' },
  { keys: ['adrak', 'ginger', 'sunthi', 'saunth'], nameHi: 'अदरक / सोंठ', icon: '🫚', amount: 'छोटा कुचला टुकड़ा' },
  { keys: ['jeera', 'cumin'], nameHi: 'जीरा', icon: '🌾', amount: '1 छोटा चम्मच' },
  { keys: ['ajwain', 'carom'], nameHi: 'अजवाइन', icon: '🌾', amount: '1/2 छोटा चम्मच' },
  { keys: ['haldi', 'turmeric'], nameHi: 'हल्दी', icon: '🟡', amount: '1/4 छोटा चम्मच' },
  { keys: ['shahad', 'honey', 'madhu'], nameHi: 'शहद', icon: '🍯', amount: '1 चम्मच' },
  { keys: ['ghee', 'ghrita'], nameHi: 'देसी घी', icon: '🧈', amount: '1/2 चम्मच' },
  { keys: ['namak', 'salt', 'saindhava', 'kala namak'], nameHi: 'सेंधा नमक', icon: '🧂', amount: 'एक चुटकी' },
  { keys: ['water', 'paani', 'kwath'], nameHi: 'गुनगुना पानी', icon: '💧', amount: '1-2 कप' },
  { keys: ['nimbu', 'lemon'], nameHi: 'नींबू', icon: '🍋', amount: '3-4 बूंदें' },
  { keys: ['amla', 'amalaki'], nameHi: 'आंवला', icon: '🍈', amount: '1 फल या 1 चम्मच रस' },
  { keys: ['chaach', 'buttermilk', 'takra'], nameHi: 'छाछ', icon: '🥛', amount: '1 गिलास' },
  { keys: ['laung', 'clove', 'lavanga'], nameHi: 'लौंग', icon: '🤎', amount: '1-2 लौंग' },
  { keys: ['dalchini', 'cinnamon'], nameHi: 'दालचीनी', icon: '🪵', amount: 'छोटा टुकड़ा' },
  { keys: ['elaichi', 'cardamom'], nameHi: 'हरी इलायची', icon: '🟢', amount: '1-2 कुचली हुई' },
  { keys: ['kali mirch', 'black pepper', 'maricha'], nameHi: 'काली मिर्च', icon: '⚫', amount: '2-3 दाने कुचले हुए' },
  { keys: ['pudina', 'mint'], nameHi: 'पुदीना पत्ते', icon: '🌱', amount: '6-8 ताज़ा पत्ते' },
  { keys: ['saunf', 'fennel'], nameHi: 'सौंफ', icon: '🌿', amount: '1 छोटा चम्मच' },
  { keys: ['draksha', 'munakka', 'raisin'], nameHi: 'मुनक्का / किशमिश', icon: '🍇', amount: '5-6 दाने' },
  { keys: ['triphala'], nameHi: 'त्रिफला चूर्ण', icon: '🥣', amount: '1/2 छोटा चम्मच' },
  { keys: ['ashwagandha'], nameHi: 'अश्वगंधा', icon: '🪴', amount: '1/2 छोटा चम्मच' },
  { keys: ['til taila', 'sesame oil', 'sarson'], nameHi: 'तिल / सरसों का तेल', icon: '🫒', amount: 'हल्का गुनगुना मालिश हेतु' },
  { keys: ['nariyal', 'coconut', 'nariyal tel'], nameHi: 'शुद्ध नारियल तेल', icon: '🥥', amount: 'हल्का लेप लगाने हेतु' },
  { keys: ['neem'], nameHi: 'नीम का पानी', icon: '🌿', amount: 'हल्की सिकाई हेतु' },
  { keys: ['aloe', 'ghritkumari'], nameHi: 'एलोवेरा जेल', icon: '🪴', amount: 'हल्का लगाने हेतु' }
];

function extractIngredients(remedyText, remedyName) {
  const combined = `${remedyName || ''} ${remedyText || ''}`.toLowerCase();
  const matched = [];
  const matchedKeys = new Set();

  for (const item of INGREDIENT_LOOKUP) {
    for (const key of item.keys) {
      if (combined.includes(key) && !matchedKeys.has(item.nameHi)) {
        matched.push(item);
        matchedKeys.add(item.nameHi);
        break;
      }
    }
  }

  if (matched.length === 0) {
    const isTopical = /topical|skin|rash|lep|tel\b|oil\b|nariyal|neem|daane|chakatte|sujan|twacha|त्वचा|दाने|चकत्ते/i.test(combined);
    if (isTopical) {
      matched.push(
        { nameHi: 'शुद्ध नारियल तेल', icon: '🥥', amount: 'हल्का लगाने हेतु' },
        { nameHi: 'नीम का पानी / अर्क', icon: '🌿', amount: 'हल्की सिकाई हेतु' }
      );
    } else {
      matched.push(
        { nameHi: 'औषधीय जड़ी-बूटी', icon: '🌿', amount: 'निर्दिष्ट मात्रा अनुसार' },
        { nameHi: 'गुनगुना पानी', icon: '💧', amount: '1 कप' }
      );
    }
  }

  return matched.slice(0, 4);
}

function parseSteps(remedyText) {
  if (!remedyText) return [];
  const text = remedyText.trim();

  const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
  const steps = [];

  for (const line of lines) {
    const cleaned = line.replace(/^(?:\d+[\.\)]|\-|\*|•)\s*/, '').trim();
    if (cleaned.length > 10 && !cleaned.toLowerCase().startsWith('dhyan') && !cleaned.toLowerCase().startsWith('savdhani')) {
      steps.push(cleaned);
    }
  }

  if (steps.length >= 2) return steps.slice(0, 3);

  const sentences = text.split(/(?:।|\.)\s+/).map(s => s.trim()).filter(s => s.length > 12);
  if (sentences.length >= 2) return sentences.slice(0, 3);

  return [text];
}

export default function RemedyCard({ remedy, remedies, index = 0 }) {
  const { l } = useLanguage();

  // Support single remedy or multi-remedy list
  const list = remedies && remedies.length > 0 ? remedies : (remedy ? [remedy] : []);
  const [activeTab, setActiveTab] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);

  useEffect(() => {
    return () => {
      stopAllVoiceAudio();
    };
  }, []);

  if (list.length === 0) return null;

  const currentRemedy = list[activeTab] || list[0] || {};
  const remedyName = currentRemedy.remedy_name || l('घरेलू आयुर्वेदिक नुस्खा', 'Ayurvedic Home Remedy');
  const remedyText = currentRemedy.remedy_text || '';
  const ingredients = extractIngredients(remedyText, remedyName);
  const steps = parseSteps(remedyText);

  // Dosage resolution
  const isTopical = Boolean(
    currentRemedy.is_topical ||
    /topical|skin|rash|lep|tel\b|oil\b|nariyal|twacha|दाने|चकत्ते|त्वचा|बाहरी/i.test(`${remedyName} ${remedyText}`)
  );

  let dosageText = isTopical
    ? l('दिन में 1-2 बार प्रभावित जगह पर हल्के हाथ से लगाएं (केवल बाहरी उपयोग)।', 'Apply gently to affected area 1-2 times daily (External use only).')
    : l('दिन में 1-2 बार, भोजन के बाद गुनगुने पानी के साथ लें।', 'Take 1-2 times daily after meals with lukewarm water.');

  if (currentRemedy.dosage) {
    if (typeof currentRemedy.dosage === 'string') {
      dosageText = currentRemedy.dosage;
    } else if (typeof currentRemedy.dosage === 'object') {
      dosageText = currentRemedy.dosage.adult || currentRemedy.dosage.hindi || dosageText;
    }
  }

  const handleVoiceToggle = (e) => {
    e?.stopPropagation();
    if (isSpeaking) {
      stopAllVoiceAudio();
      setIsSpeaking(false);
    } else {
      const speechParts = [
        `नुस्खे का नाम: ${remedyName}।`,
        `सामग्री: ${ingredients.map(i => `${i.nameHi} ${i.amount}`).join(', ')}।`,
        `बनाने का तरीका: ${steps.join('। ')}।`,
        `खुराक: ${dosageText}।`
      ];
      setIsSpeaking(true);
      speakText(speechParts.join(' '), {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false)
      });
    }
  };

  return (
    <div className="w-full bg-surface text-primary rounded-2xl border border-border-subtle shadow-card overflow-hidden transition-all my-2.5">
      {/* ── MULTI-REMEDY TABS ── */}
      {list.length > 1 && (
        <div className="flex border-b border-border-subtle bg-surface-secondary p-1.5 gap-1.5">
          {list.map((r, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setActiveTab(idx);
                stopAllVoiceAudio();
                setIsSpeaking(false);
              }}
              className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] ${activeTab === idx
                  ? 'bg-surface text-forest dark:text-sage shadow-xs border border-forest/30 dark:border-sage/35'
                  : 'text-muted hover:text-primary'
                }`}
            >
              <span>{idx === 0 ? '🌿' : '✨'}</span>
              <span>{idx === 0 ? l('मुख्य नुस्खा', 'Primary Remedy') : l('वैकल्पिक नुस्खा', 'Alternative')}</span>
            </button>
          ))}
        </div>
      )}

      {/* ── CARD HEADER (Clickable to Collapse/Expand) ── */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="p-2.5 sm:p-4 bg-surface-secondary border-b border-border-subtle flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 sm:gap-3 cursor-pointer hover:bg-forest-subtle/40 transition-colors"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsExpanded(!isExpanded); } }}
        aria-expanded={isExpanded}
      >
        <div className="flex items-start gap-2 sm:gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-forest-subtle text-forest dark:text-sage flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
            <Leaf className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <h3 className="font-serif text-sm sm:text-lg font-bold text-primary leading-snug break-words">
                {remedyName}
              </h3>
              <Badge variant="sage" size="sm">
                <ShieldCheck className="w-3 h-3 text-forest dark:text-sage inline mr-1" />
                <span>{l('आयुष संदर्भ', 'AYUSH reference')}</span>
              </Badge>
            </div>
            <p className="text-xs text-secondary mt-1 break-words">
              {l('स्रोत','Source')} · {currentRemedy.record_source || currentRemedy.source_file || currentRemedy.source || l('उपलब्ध नहीं','Unavailable')}
              <br/>{l('समीक्षा','Reviewed')} · {currentRemedy.reviewed_at || currentRemedy.review_date || l('तारीख नहीं मिली','Date unavailable')}
            </p>
          </div>
        </div>

        {/* Header Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          <button
            type="button"
            onClick={handleVoiceToggle}
            className={`shrink-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border min-h-[36px] sm:min-h-[40px] ${isSpeaking
                ? 'bg-emergency text-white border-emergency shadow-xs animate-pulse'
                : 'bg-surface text-forest dark:text-sage hover:bg-surface-secondary border-border-subtle shadow-xs'
              }`}
            title={isSpeaking ? l('आवाज़ रोकें', 'Stop Audio') : l('नुस्खा बोलकर सुनें', 'Listen Aloud')}
          >
            {isSpeaking ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{l('रोकें', 'Stop')}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>{l('सुनें', 'Listen')}</span>
              </>
            )}
          </button>

          <span className="p-1.5 rounded-lg text-muted hover:text-primary transition-colors">
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="p-2.5 sm:p-4 space-y-2.5 sm:space-y-3.5 animate-fadeIn">
          {/* ── 1. INGREDIENTS SHELF ── */}
          <div>
            <div className="text-xs font-bold text-muted uppercase tracking-wider mb-1.5 sm:mb-2 flex items-center gap-1.5">
              <span>🌿</span> {l('ज़रूरी सामग्री:', 'Key Ingredients:')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
              {ingredients.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2 sm:p-2.5 rounded-xl bg-surface border border-border-subtle flex items-start gap-2 shadow-2xs min-w-0"
                >
                  <span className="text-xl sm:text-2xl shrink-0" role="img" aria-label={item.nameHi}>
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="font-bold text-xs sm:text-sm text-primary break-words leading-snug">
                      {item.nameHi}
                    </div>
                    <div className="text-[11px] sm:text-xs text-muted font-medium break-words leading-snug mt-0.5">
                      {item.amount}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── 2. PREPARATION METHOD ── */}
          <div>
            <div className="text-xs font-bold text-muted uppercase tracking-wider mb-1.5 sm:mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5"><span>🥣</span> {l('बनाने की सरल विधि:', 'Simple Preparation Method:')}</span>
              <button
                type="button"
                onClick={handleVoiceToggle}
                className="text-xs font-bold text-forest dark:text-sage flex items-center gap-1 hover:underline cursor-pointer min-h-[32px] px-1 shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isSpeaking ? l('रोकें', 'Stop') : l('सुनें', 'Listen')}</span>
              </button>
            </div>
            <div className="space-y-1.5 sm:space-y-2">
              {steps.map((st, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 sm:gap-2.5 p-2.5 sm:p-3 rounded-xl bg-surface-secondary border border-border-subtle text-xs sm:text-sm text-primary shadow-2xs"
                >
                  <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-forest-subtle text-forest dark:text-sage font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <p className="leading-relaxed font-medium min-w-0 break-words flex-1">
                    <InlineClinicalText text={st} />
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* ── 3. DOSAGE & CONSUMPTION BANNER ── */}
          <div className="flex items-center justify-between gap-2 p-2.5 sm:p-3.5 rounded-xl bg-forest-subtle border border-forest/20 dark:border-sage/25 text-xs sm:text-sm">
            <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-forest/20 dark:bg-sage/15 flex items-center justify-center shrink-0 text-forest dark:text-sage mt-0.5 sm:mt-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 break-words leading-relaxed">
                <span className="font-bold text-forest dark:text-sage mr-1.5">
                  {l('सेवन का समय व खुराक:', 'When & How to Take:')}
                </span>
                <span className="text-primary font-medium">
                  <InlineClinicalText text={dosageText} />
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleVoiceToggle}
              className="shrink-0 p-2 rounded-lg bg-forest/15 dark:bg-sage/15 hover:bg-forest/25 dark:hover:bg-sage/25 text-forest dark:text-sage text-xs font-bold cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
              title={l('खुराक सुनें', 'Listen to Dosage')}
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          {/* ── 4. SAFETY ADVISORY FOOTER ── */}
          <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 p-2.5 sm:p-3 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-xs sm:text-sm text-tier-yellow-text">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-tier-yellow-text shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-xs sm:text-sm leading-relaxed text-primary min-w-0 break-words flex-1">
              <span className="font-bold text-tier-yellow-text">{l('ज़रूरी सलाह: ', 'Important Advisory: ')}</span>
              {l(
                '2 से 3 दिन में राहत न मिलने या तकलीफ़ बढ़ने पर 104 पर कॉल करें या नजदीकी PHC चिकित्सक से संपर्क करें।',
                'If symptoms persist beyond 2-3 days, call 104 or visit the nearest PHC immediately.'
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
