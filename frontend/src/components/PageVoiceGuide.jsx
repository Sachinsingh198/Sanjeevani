import React, { useState, useEffect } from 'react';
import { Volume2, Play, Square, ChevronDown, ChevronUp } from 'lucide-react';
import { speakCue, stopCue } from '../lib/audioSynthesizer';
import { useLanguage } from '../context/LanguageContext';

const DEFAULT_PAGE_GUIDES = {
  home: {
    titleHi: 'संजीवनी ऑडियो परिचय',
    titleEn: 'Audio Page Guide',
    hi: 'नमस्ते। संजीवनी में आपका स्वागत है। यह उत्तराखंड के ग्रामीण परिवारों, बुजुर्गों और आशा कार्यकर्ताओं के लिए बना स्वास्थ्य मंच है। यहाँ आप सीधे बोलकर डॉक्टर से परामर्श ले सकते हैं या प्राथमिक जांच शुरू कर सकते हैं।',
    en: 'Welcome to Sanjeevani, a voice-first clinical triage and wellness platform built for Himalayan communities. You can speak directly in Hindi or English to consult Dr. Sanjeevani or run primary non-invasive screenings.',
    garhwali: 'नमस्कार। संजीवनी मा आपका स्वागत च। यां आप अपनी बोली मा डॉक्टर से बात करी सकदा अर स्वास्थ्य जांच शुरू करी सकदा।',
  },
  asha: {
    titleHi: 'आशा साथी ऑडियो निर्देश',
    titleEn: 'ASHA Audio Guide',
    hi: 'नमस्ते आशा दीदी। यहाँ आप अपने गांव के मरीजों की सूची देख सकती हैं, नया मरीज दर्ज कर सकती हैं, और बिना इंटरनेट के भी ऑफलाइन जांच सुरक्षित कर सकती हैं।',
    en: 'Welcome ASHA worker. View your village registry, record new encounters, send 108 emergency coordinates, and operate offline seamlessly.',
  },
  admin: {
    titleHi: 'प्रशासन ऑडियो निर्देश',
    titleEn: 'Admin Audio Guide',
    hi: 'यह संजीवनी जिला स्वास्थ्य कमांड सेंटर है। यहाँ आप चमोली और अन्य ब्लॉकों की स्थिति, रेड अलर्ट मामले और स्वास्थ्य एडवाइजरी प्रबंधित कर सकते हैं।',
    en: 'Welcome to the District Health Command Center. Monitor block readiness, triage caseloads, disease surveillance, and health broadcasts.',
  },
  screening: {
    titleHi: 'स्क्रीनिंग निर्देश सुनें',
    titleEn: 'Screening Audio Guide',
    hi: 'अच्छी रोशनी में कैमरा स्थिर रखें। एनीमिया जांच के लिए निचली पलक हल्के से नीचे दिखाएं, या पीलिया जांच के लिए आंख का सफेद भाग दिखाएं।',
    en: 'Hold the camera steady in even natural lighting. Show your lower eyelid for anemia risk checks or the white sclera for jaundice screening.',
  },
  wellness: {
    titleHi: 'वेलनेस स्टूडियो निर्देश',
    titleEn: 'Wellness Audio Guide',
    hi: 'संजीवनी वेलनेस स्टूडियो में आपका स्वागत है। यहाँ आप नाड़ी शोधन प्राणायाम, दोष पहचान, मर्म बिंदु और पारंपरिक काढ़ा विधियां सीख सकते हैं।',
    en: 'Welcome to the Wellness Studio. Practice guided Pranayama breathing, identify your Dosha balance, explore Marma points, and try AI posture guidance.',
  },
  companion: {
    titleHi: 'साथी ऑडियो मार्गदर्शन',
    titleEn: 'Saathi Audio Guide',
    hi: 'नमस्ते। यह आपका संजीवनी साथी है। जब भी मन उदास या चिंतित हो, यहाँ खुलकर बात करें या शांतिपूर्ण पहाड़ी कहानियां सुनें।',
    en: 'Welcome to Sanjeevani Saathi. Share how you feel, listen to calming Himalayan stories, or reach 14416 Tele-MANAS support anytime.',
  },
  mitra: {
    titleHi: 'स्वास्थ्य केंद्र निर्देश सुनें',
    titleEn: 'Health Hub Audio Guide',
    hi: 'यह आपका व्यक्तिगत स्वास्थ्य केंद्र है। यहाँ से आप डॉक्टर से परामर्श, पुराने पर्चे, घरेलू उपचार और प्राथमिक चिकित्सा निर्देश देख सकते हैं।',
    en: 'Welcome to your personal health workspace. Start a voice consultation, check prior summaries, track daily remedies, or access first-aid guides.',
  },
};

export default function PageVoiceGuide({
  pageKey = 'home',
  customTitle,
  customText,
  className = '',
}) {
  const { lang, l } = useLanguage();
  const [isPlaying, setIsPlaying] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  const guideData = DEFAULT_PAGE_GUIDES[pageKey] || DEFAULT_PAGE_GUIDES.home;
  const title = customTitle || l(guideData.titleHi, guideData.titleEn, guideData.titleEn);
  const guideText =
    customText ||
    (lang === 'en'
      ? guideData.en
      : lang === 'garhwali' || lang === 'garh'
      ? guideData.garhwali || guideData.hi
      : guideData.hi);

  useEffect(() => {
    return () => {
      stopCue();
    };
  }, []);

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopCue();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      speakCue(guideText, lang === 'en' ? 'en-IN' : 'hi-IN', {
        onStart: () => setIsPlaying(true),
        onEnd: () => setIsPlaying(false),
      });
    }
  };

  return (
    <div className={`clean-card px-3.5 py-2.5 flex flex-col gap-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center shrink-0">
            <Volume2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-primary truncate">{title}</p>
            <p className="text-xs text-muted truncate">
              {isPlaying ? l('ऑडियो चल रहा है...', 'Playing voice guide...') : l('सरल भाषा में पेज का निर्देश सुनें', 'Listen to guided overview')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px] cursor-pointer transition-colors ${
              isPlaying ? 'btn-accent' : 'btn-primary'
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? l('रोकें', 'Stop') : l('सुनें', 'Listen')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className="p-2 rounded-xl border border-border-subtle bg-surface-secondary text-secondary hover:text-primary min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
            aria-label={showTranscript ? l('लेख छुपाएं', 'Hide transcript') : l('लेख देखें', 'Read guide text')}
            aria-expanded={showTranscript}
          >
            {showTranscript ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {showTranscript && (
        <p className="text-xs sm:text-sm text-secondary leading-relaxed pt-2 border-t border-border-subtle">
          {guideText}
        </p>
      )}
    </div>
  );
}
