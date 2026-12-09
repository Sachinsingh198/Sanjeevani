import React, { useState, useEffect } from 'react';
import {
  Mic, ShieldCheck, UserCheck, Volume2, VolumeX, ChevronRight,
  ChevronLeft, CheckCircle2, Eye, PhoneCall
} from 'lucide-react';
import { speakText } from '../api/voiceClient';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../design-system/primitives/Dialog';
import Switch from '../design-system/primitives/Switch';

export default function OnboardingModal({ isOpen, onClose, onStartChat }) {
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const { lang, setLang, l } = useLanguage();
  const { easyMode, setEasyMode, reducedMotion } = useTheme();

  const ONBOARDING_STEPS = [
    {
      step: 1,
      badge: l('चरण 1', 'Step 1', 'Kadam 1'),
      title: l('बोलकर या लिखकर बात करें', 'Voice or Text Support', 'Bolkar ya Likhkar Baat Karein'),
      subtitle: l('आसान हिंदी व अंग्रेजी स्वास्थ्य सहायता', 'Simple Hindi & English health guidance', 'Saral Hindi aur English sahayata'),
      desc: l(
        'आप माइक दबाकर अपनी भाषा में लक्षण बता सकते हैं या आसानी से लिखकर पूछ सकते हैं। चाहें तो नीचे सरल मोड चालू करें।',
        'Speak naturally using the microphone or type your symptoms in simple language. You can also turn on Easy Mode below.',
        'Mic dabakar apni bhasha mein lakshan batayein ya type karein. Chahein toh neeche Easy Mode chalu karein.'
      ),
      icon: Mic,
      iconBg: 'bg-forest text-white',
      showSettings: true,
      audioText: l(
        'चरण 1: बोलकर या लिखकर स्वास्थ्य सलाह पाएं। बड़े अक्षर और आसान बटन के लिए सरल मोड चुन सकते हैं।',
        'Step 1: Get guidance by speaking or typing. Turn on Easy Mode if you prefer larger text and simpler screens.',
        'Kadam 1: Bolkar ya likhkar salah payein. Bade akshar ke liye Easy Mode chalu karein.'
      ),
    },
    {
      step: 2,
      badge: l('चरण 2', 'Step 2', 'Kadam 2'),
      title: l('बिना खाते के तुरंत शुरुआत', 'Instant Guest Access', 'Bina Login Turant Shuruat'),
      subtitle: l('अतिथि मोड बनाम खाता लाभ', 'What works as Guest vs Account', 'Guest Mode aur Khata ke Labh'),
      desc: l(
        'अतिथि के रूप में लक्षण परामर्श, प्रारंभिक जांच और योग-ध्यान तुरंत उपलब्ध हैं। पुराने पर्चे, परिवार प्रोफ़ाइल और दवा रिमाइंडर सेव करने के लिए लॉगिन करें।',
        'Use symptom guidance, preliminary checks, and wellness exercises right away as a guest. Sign in only to save history across devices or manage family profiles.',
        'Bina login ke salah, prarambhik jaanch aur wellness shuru karein. Purana itihas aur parivar profile save karne ke liye login karein.'
      ),
      icon: UserCheck,
      iconBg: 'bg-terracotta text-white',
      showSettings: false,
      audioText: l(
        'चरण 2: बिना लॉगिन के परामर्श और प्रारंभिक जांच तुरंत करें। इतिहास सेव करने के लिए कभी भी साइन इन करें।',
        'Step 2: Use guidance immediately as a guest. Sign in whenever you want to save history across devices.',
        'Kadam 2: Bina login turant shuru karein. History save karne ke liye baad mein login kar sakte hain.'
      ),
    },
    {
      step: 3,
      badge: l('चरण 3', 'Step 3', 'Kadam 3'),
      title: l('ईमानदार मार्गदर्शन व 108 सहायता', 'Safety First & 108 Help', 'Suraksha aur 108 Madad'),
      subtitle: l('डॉक्टर की जांच का विकल्प नहीं', 'Preliminary guidance, never replaces a doctor', 'Doctor ki jaanch ka vikalp nahi'),
      desc: l(
        'संजीवनी शुरुआती समझ और घरेलू देखभाल में मदद करती है। सीने में दर्द, सांस कष्ट या गंभीर संकट में तुरंत ऊपर दिए 108 बटन से सहायता कॉल करें।',
        'Sanjeevani offers preliminary guidance and wellness support, not a medical diagnosis. In urgent warning signs, use the 108 emergency button immediately.',
        'Sanjeevani shuruati margdarshan deti hai, yeh doctor ka vikalp nahi. Gambhir sthiti mein turant 108 par call karein.'
      ),
      icon: PhoneCall,
      iconBg: 'bg-tier-red-accent text-white',
      showSettings: false,
      audioText: l(
        'चरण 3: यह प्रारंभिक सलाह है, डॉक्टर का विकल्प नहीं। किसी भी आपातकाल में तुरंत 108 बटन दबाएं।',
        'Step 3: This provides preliminary guidance, not a diagnosis. In an emergency, always call 108 right away.',
        'Kadam 3: Yeh prarambhik salah hai, doctor nahi. Aapatkal mein turant 108 dabayein.'
      ),
    },
  ];

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [currentStep]);

  const stepData = ONBOARDING_STEPS[currentStep];
  const IconComponent = stepData.icon;
  const isLast = currentStep === ONBOARDING_STEPS.length - 1;

  const handleAudioReadout = () => {
    if (isPlayingAudio) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsPlayingAudio(false);
      return;
    }

    setIsPlayingAudio(true);
    speakText(stepData.audioText, {
      language: lang === 'en' ? 'en' : 'hi',
      gender: 'female',
      onEnd: () => setIsPlayingAudio(false),
    });
  };

  const handleNext = () => {
    if (isPlayingAudio && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    }
    if (isLast) {
      handleComplete(true);
    } else {
      setCurrentStep((c) => c + 1);
    }
  };

  const handlePrev = () => {
    if (isPlayingAudio && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    }
    if (currentStep > 0) {
      setCurrentStep((c) => c - 1);
    }
  };

  const handleComplete = (startConsult = false) => {
    try {
      localStorage.setItem('sanjeevani_onboarding_completed', 'true');
    } catch {}
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingAudio(false);
    onClose?.();
    if (startConsult && onStartChat) onStartChat();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleComplete(false); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden" showClose={true} closeAriaLabel={l('बंद करें', 'Close onboarding', 'Band karein')}>
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-border-subtle bg-surface-secondary/50 pr-14">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-forest dark:text-sage shrink-0" />
            <span className="text-xs font-bold tracking-wide text-forest dark:text-sage">
              {l('संजीवनी परिचय', 'Welcome to Sanjeevani', 'Sanjeevani Parichay')}
            </span>
          </div>
          <div className="flex items-center gap-1" role="group" aria-label={l('भाषा', 'Language')}>
            {[
              { id: 'hi', label: 'हिं' },
              { id: 'en', label: 'EN' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLang(item.id)}
                className={`min-h-[36px] min-w-[38px] px-2 rounded-lg text-xs font-bold cursor-pointer border ${
                  (lang === 'en' ? 'en' : 'hi') === item.id
                    ? 'bg-forest text-white border-forest'
                    : 'bg-surface text-secondary border-border-subtle'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step Progress Indicators */}
        <div className="flex items-center gap-1.5 px-6 pt-3" aria-hidden="true">
          {ONBOARDING_STEPS.map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                idx === currentStep
                  ? 'bg-forest'
                  : idx < currentStep
                  ? 'bg-forest/40'
                  : 'bg-border-subtle'
              }`}
            />
          ))}
        </div>

        {/* Card Body */}
        <div className="p-6 flex-1 flex flex-col items-center text-center">
          <div className={`w-14 h-14 rounded-2xl ${stepData.iconBg} flex items-center justify-center shadow-xs mb-3.5`}>
            <IconComponent className="w-7 h-7" />
          </div>

          <span className="text-xs font-bold px-3 py-1 rounded-full border border-border-strong text-forest dark:text-sage bg-sage-wash mb-2">
            {stepData.badge}
          </span>

          <DialogTitle className="font-serif text-xl sm:text-2xl font-bold text-primary mb-1">
            {stepData.title}
          </DialogTitle>
          <p className="text-xs text-muted font-semibold mb-2.5">
            {stepData.subtitle}
          </p>

          <DialogDescription className="text-sm text-secondary leading-relaxed max-w-sm">
            {stepData.desc}
          </DialogDescription>

          {stepData.showSettings && (
            <div className="mt-4 w-full p-3.5 rounded-2xl bg-surface-secondary border border-border-subtle flex items-center justify-between gap-3 text-left">
              <div className="flex items-center gap-2.5 min-w-0">
                <Eye className="w-4 h-4 text-forest dark:text-sage shrink-0" />
                <div>
                  <p className="text-xs font-bold text-primary">
                    {l('सरल मोड (Easy Mode)', 'Easy Mode')}
                  </p>
                  <p className="text-xs text-secondary">
                    {l('बड़े अक्षर व आसान बटन', 'Larger text & clearer buttons')}
                  </p>
                </div>
              </div>
              <Switch
                checked={easyMode}
                onChange={setEasyMode}
                aria-label={l('सरल मोड चालू या बंद करें', 'Toggle Easy Mode')}
              />
            </div>
          )}

          {/* Voice Readout Button */}
          <button
            type="button"
            onClick={handleAudioReadout}
            className={`mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer min-h-[44px] ${
              isPlayingAudio
                ? `bg-forest text-white border-forest ${reducedMotion ? '' : 'animate-pulse'}`
                : 'bg-sage-wash text-forest dark:text-sage border-forest/20 hover:bg-forest/15'
            }`}
          >
            {isPlayingAudio ? (
              <>
                <VolumeX className="w-4 h-4" />
                <span>{l('ऑडियो रोकें', 'Stop Audio', 'Audio rokein')}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>{l('आवाज में सुनें', 'Listen Aloud', 'Aawaz mein sunein')}</span>
              </>
            )}
          </button>
        </div>

        {/* Footer Navigation Buttons */}
        <div className="px-6 py-4 bg-surface-secondary border-t border-border-subtle flex items-center justify-between gap-3">
          {currentStep > 0 ? (
            <button
              type="button"
              onClick={handlePrev}
              className="btn-secondary px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer min-h-[48px]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{l('पीछे', 'Back', 'Peeche')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleComplete(false)}
              className="px-3 py-2 text-xs font-semibold text-secondary hover:text-primary underline underline-offset-2 cursor-pointer min-h-[48px] flex items-center"
            >
              {l('अभी छोड़ें (Skip)', 'Skip for now', 'Abhi chhodein')}
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="btn-primary px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer min-h-[48px]"
          >
            <span>
              {isLast
                ? l('परामर्श शुरू करें', 'Start Consultation', 'Paramarsh Shuru Karein')
                : l('आगे', 'Next', 'Aage')}
            </span>
            {isLast ? <CheckCircle2 className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
