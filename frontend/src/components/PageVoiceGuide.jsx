import React, { useState, useEffect } from 'react';
import { Volume2, Play, Square, ChevronDown, ChevronUp } from 'lucide-react';
import { speakCue, stopCue } from '../lib/audioSynthesizer';
import { useLanguage } from '../context/LanguageContext';

const DEFAULT_PAGE_GUIDES = {
  home: {
    titleHi: 'संजीवनी ऑडियो परिचय',
    titleEn: 'Audio Page Guide',
    hi: 'नमस्ते। संजीवनी में आपका स्वागत है। यहाँ आप बोलकर या लिखकर लक्षण बता सकते हैं, शुरुआती देखभाल समझ सकते हैं, और जरूरत पड़ने पर डॉक्टर या 108 सहायता का सही मार्गदर्शन पा सकते हैं।',
    en: 'Welcome to Sanjeevani. Speak or type in simple Hindi or English to get preliminary health guidance, wellness support, and quick links to 108 emergency help.',
    garhwali: 'नमस्कार। संजीवनी मा आपका स्वागत च। यां आप अपनी बोली मा लक्षण बतै सकदा अर स्वास्थ्य सलाह अर 108 मदद की जानकारी ले सकदा।',
  },
  asha: {
    titleHi: 'आशा साथी ऑडियो निर्देश',
    titleEn: 'ASHA Audio Guide',
    hi: 'नमस्ते आशा दीदी। यहाँ आप अपने गांव के मरीजों की सूची देख सकती हैं, नया मरीज दर्ज कर सकती हैं, और बिना इंटरनेट के भी ऑफलाइन रिकॉर्ड सुरक्षित कर सकती हैं।',
    en: 'Welcome ASHA worker. View your village registry, record new encounters, open emergency dialing tools, and queue records offline safely.',
  },
  admin: {
    titleHi: 'प्रशासन ऑडियो निर्देश',
    titleEn: 'Admin Audio Guide',
    hi: 'यह संजीवनी जिला स्वास्थ्य कमांड सेंटर है। यहाँ आप ब्लॉकों की स्थिति, गंभीर मामलों के अलर्ट और स्वास्थ्य सूचनाएं प्रबंधित कर सकते हैं।',
    en: 'Welcome to the District Health Command Center. Monitor triage caseloads, district broadcasts, and operational configuration.',
  },
  screening: {
    titleHi: 'प्रारंभिक जांच निर्देश',
    titleEn: 'Check Audio Guide',
    hi: 'अच्छी रोशनी में कैमरा स्थिर रखें। यह केवल प्रारंभिक जांच है — अंतिम निदान के लिए नजदीकी पीएचसी या लैब जांच अवश्य कराएं।',
    en: 'Hold the camera steady in even natural lighting. These optical checks offer preliminary screening cues only — confirm any result with a clinician or lab test.',
  },
  wellness: {
    titleHi: 'आरोग्य स्टूडियो निर्देश',
    titleEn: 'Wellness Audio Guide',
    hi: 'संजीवनी आरोग्य स्टूडियो में आपका स्वागत है। यहाँ आप सरल श्वास अभ्यास, ध्यान और सुरक्षित शारीरिक गतिविधि का अभ्यास कर सकते हैं।',
    en: 'Welcome to the Wellness Studio. Practice calm breathing, gentle posture routines, and lifestyle habits. This section supports daily wellbeing, not medical diagnosis.',
  },
  companion: {
    titleHi: 'साथी ऑडियो मार्गदर्शन',
    titleEn: 'Saathi Audio Guide',
    hi: 'नमस्ते। यह आपका संजीवनी साथी है। मन हल्का करने के लिए बातचीत करें या कहानियां सुनें। मानसिक संकट में 14416 टेली-मानस पर कॉल करें।',
    en: 'Welcome to Sanjeevani Saathi. Share how you feel or listen to calming stories. For urgent mental health distress, call Tele-MANAS helpline 14416 anytime.',
  },
  mitra: {
    titleHi: 'स्वास्थ्य केंद्र निर्देश',
    titleEn: 'Health Hub Audio Guide',
    hi: 'यह आपका व्यक्तिगत स्वास्थ्य केंद्र है। यहाँ से आप लक्षण सलाह, पुराने पर्चे, दवा रिमाइंडर और प्राथमिक सहायता निर्देश देख सकते हैं।',
    en: 'Welcome to your personal health workspace. Start a consultation, review saved summaries, manage reminders, or view first-aid steps.',
  },
};

export default function PageVoiceGuide({
  pageKey = 'home',
  customTitle,
  customText,
  compact = false,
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

  if (compact) {
    return (
      <div className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
        <button
          type="button"
          onClick={handleTogglePlay}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer border transition-colors ${
            isPlaying
              ? 'bg-terracotta text-white border-terracotta'
              : 'bg-surface text-primary border-border-subtle hover:border-border-strong'
          }`}
        >
          {isPlaying ? <Square className="w-3.5 h-3.5 fill-current shrink-0" /> : <Volume2 className="w-4 h-4 text-forest dark:text-sage shrink-0" />}
          <span>{isPlaying ? l('ऑडियो रोकें', 'Stop Audio') : title}</span>
        </button>
      </div>
    );
  }

  return (
    <div className={`clean-card px-3.5 py-2.5 flex flex-col gap-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center shrink-0">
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
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer transition-colors ${
              isPlaying ? 'btn-accent' : 'btn-primary'
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? l('रोकें', 'Stop') : l('सुनें', 'Listen')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className="p-2 rounded-xl border border-border-subtle bg-surface-secondary text-secondary hover:text-primary min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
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
