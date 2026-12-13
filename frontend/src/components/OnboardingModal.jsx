import React, { useState, useEffect } from 'react';
import {
  Mic, QrCode, Volume2, VolumeX, Heart, Film, ChevronUp,
  ChevronLeft, ChevronRight, CheckCircle2
} from 'lucide-react';
import { speakText } from '../api/voiceClient';
import { useLanguage } from '../context/LanguageContext';
import VideoGuidePlayer from './VideoGuidePlayer';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../design-system/primitives/Dialog';

export default function OnboardingModal({ isOpen, onClose, onStartChat }) {
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [showStepVideo, setShowStepVideo] = useState(false);
  const { l } = useLanguage();

  const ONBOARDING_STEPS = [
    {
      step: 1,
      badge: l('चरण 1', 'Step 1', 'Kadam 1'),
      title: l('बोलकर परामर्श लें 🎙️', 'Voice-First Consultation 🎙️', 'Bolkar Baat Karein 🎙️'),
      englishTitle: l('प्राकृतिक आवाज में बात करें', 'Speak Naturally in Your Language', 'Apni aawaz mein baat karein'),
      desc: l(
        'लिखने या टाइप करने की आवश्यकता नहीं। बस माइक दबाएं और अपनी भाषा में अपनी समस्या बताएं।',
        'No need to type. Just press the microphone and explain your symptoms naturally in pure English.',
        'Likhne ya type karne ki koi jhijhak nahi. Bas mic button dabayein aur apni bhasha mein batayein kya takleef hai.'
      ),
      icon: Mic,
      color: 'from-emerald-500/20 to-teal-500/10',
      borderColor: 'border-emerald-500/30',
      textColor: 'text-emerald-700 dark:text-emerald-400',
      iconBg: 'bg-emerald-500 text-white',
      audioText: l(
        'चरण 1: बोलकर परामर्श लें। लिखने की आवश्यकता नहीं, बस माइक दबाकर अपनी समस्या बताएं।',
        'Step 1: Voice first consultation. No need to type, just press the microphone and explain your symptoms.',
        'Kadam 1: Bolkar baat karein. Likhne ya type karne ki koi zaroorat nahi. Bas mic dabayein aur apni takleef batayein.'
      ),
      videoSrc: '/videos/voice-consult-guide.mp4',
      posterSrc: '/videos/voice-consult-guide-poster.jpg',
      videoBadge: l('9s वॉयस डेमो', '9s Voice Demo', '9s Voice Demo'),
    },
    {
      step: 2,
      badge: l('चरण 2', 'Step 2', 'Kadam 2'),
      title: l('जांच व डिजिटल पर्चा 🏥', 'Clinical Triage & Digital Pass 🏥', 'Jaanch & Doctor Parcha 🏥'),
      englishTitle: l('त्वरित प्राथमिकता निर्धारण व क्यूआर कोड', 'Instant Severity Triage & QR Pass', 'Instant Triage aur QR Pass'),
      desc: l(
        'एआई तुरंत गंभीरता (हरा = सामान्य, पीला = ध्यान दें, लाल = तत्काल) निर्धारित करता है और डॉक्टर के लिए क्यूआर पास बनाता है।',
        'Instant color-coded severity triage with a digital QR Referral Pass that local PHC doctors can scan immediately.',
        'AI turant triage rang (Green = Aam, Yellow = Dhyan dein, Red = Tatkal) nirdharit karta hai aur doctor ke liye instant QR Referral Pass banata hai.'
      ),
      icon: QrCode,
      color: 'from-amber-500/20 to-orange-500/10',
      borderColor: 'border-amber-500/30',
      textColor: 'text-amber-800 dark:text-amber-400',
      iconBg: 'bg-amber-600 text-white',
      audioText: l(
        'चरण 2: जांच और डिजिटल पर्चा। एआई तुरंत गंभीरता की जांच करता है और डॉक्टर के लिए क्यूआर पास तैयार करता है।',
        'Step 2: Clinical triage and digital pass. AI evaluates severity and generates an instant QR referral pass.',
        'Kadam 2: Jaanch aur doctor parcha. AI turant triage rang (Green = Aam, Yellow = Dhyan dein, Red = Tatkal) nirdharit karta hai aur doctor ke liye QR pass banata hai.'
      ),
      videoSrc: '/videos/screening-capture-guide.mp4',
      posterSrc: '/videos/screening-capture-guide-poster.jpg',
      videoBadge: l('9s स्क्रीनिंग डेमो', '9s Screening Demo', '9s Screening Demo'),
    },
    {
      step: 3,
      badge: l('चरण 3', 'Step 3', 'Kadam 3'),
      title: l('आयुष उपचार व 108 सहायता 🌿', 'AYUSH Remedies & Emergency Help 🌿', 'AYUSH Nuskhe & 108 Madad 🌿'),
      englishTitle: l('प्रमाणित घरेलू नुस्खे व आपातकालीन मदद', 'Verified Home Remedies & Emergency 108', 'Gharelu Upchar aur 108 Ambulance'),
      desc: l(
        'सरकारी आयुष प्रमाणित घरेलू उपचार, दवा लेने की आवाज में घंटी, और आपातकाल में 1-टैप 108 एम्बुलेंस कॉल की सुविधा।',
        'Verified AYUSH herbal remedies, spoken audio medicine chimes, and instant 1-tap 108 emergency ambulance dialing.',
        'Sarkari AYUSH pramanit gharelu upchar, dawai lene ki aawazi ghanti, aur aapatkal mein 1-tap 108 ambulance call ki suvidha.'
      ),
      icon: Heart,
      color: 'from-rose-500/20 to-pink-500/10',
      borderColor: 'border-rose-500/30',
      textColor: 'text-rose-800 dark:text-rose-400',
      iconBg: 'bg-rose-600 text-white',
      audioText: l(
        'चरण 3: आयुष उपचार और 108 सहायता। प्रमाणित घरेलू नुस्खे और आपातकाल में तुरंत एम्बुलेंस कॉल।',
        'Step 3: AYUSH remedies and 108 emergency help. Verified remedies and 1-tap emergency ambulance dialing.',
        'Kadam 3: Ayush nuskhe aur 108 madad. Pramanit gharelu nuskhe aur aapatkal mein turant ambulance call.'
      ),
      videoSrc: '/videos/wellness-pranayama-guide.mp4',
      posterSrc: '/videos/wellness-pranayama-guide-poster.jpg',
      videoBadge: l('12s श्वास व देखभाल डेमो', '12s Wellness Demo', '12s Wellness Demo'),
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
      language: 'hi',
      gender: 'female',
      onEnd: () => setIsPlayingAudio(false),
    });
  };

  const handleNext = () => {
    if (isPlayingAudio && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    }
    setShowStepVideo(false);
    if (isLast) {
      handleComplete();
    } else {
      setCurrentStep((c) => c + 1);
    }
  };

  const handlePrev = () => {
    if (isPlayingAudio && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    }
    setShowStepVideo(false);
    if (currentStep > 0) {
      setCurrentStep((c) => c - 1);
    }
  };

  const handleComplete = () => {
    try {
      localStorage.setItem('sanjeevani_onboarding_completed', 'true');
    } catch { }
    onClose();
    if (onStartChat) onStartChat();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleComplete(); }}>
      <DialogContent className="max-w-md max-h-[90vh] p-0 overflow-y-auto" showClose={true} closeAriaLabel={l('बंद करें', 'Close', 'Band karein')}>
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-forest animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
              {l('संजीवनी सहायक मार्गदर्शक', 'Sanjeevani Assistant Guide', 'Sanjeevani Sahayak Guide')}
            </span>
          </div>
        </div>

        {/* Step Progress Indicators */}
        <div className="flex items-center gap-1.5 px-6 pt-3">
          {ONBOARDING_STEPS.map((s, idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${idx === currentStep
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
          {/* Animated Hero Icon */}
          <div className={`w-16 h-16 rounded-xl ${stepData.iconBg} flex items-center justify-center shadow-xs mb-4 transition-transform duration-300`}>
            <IconComponent className="w-8 h-8" />
          </div>

          <span className={`text-xs font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${stepData.borderColor} ${stepData.textColor} bg-surface mb-2`}>
            {stepData.badge}
          </span>

          <DialogTitle className="font-serif text-xl sm:text-2xl font-bold text-primary mb-1">
            {stepData.title}
          </DialogTitle>
          <p className="text-xs text-secondary font-medium mb-3">
            {stepData.englishTitle}
          </p>

          <DialogDescription className="text-sm text-secondary leading-relaxed max-w-sm mb-2">
            {stepData.desc}
          </DialogDescription>

          {/* Audio + Quick Video Demo Controls */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleAudioReadout}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer min-h-[40px] ${
                isPlayingAudio
                  ? 'bg-forest text-white border-forest animate-pulse'
                  : 'bg-forest/10 text-forest dark:text-sage border-forest/20 hover:bg-forest/20'
              }`}
            >
              {isPlayingAudio ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>{l('रोकें (ऑडियो रोकें)', 'Pause Audio', 'Rukiye (Audio pause karein)')}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{l('आवाज में सुनें', 'Listen Aloud', 'Aawaz mein sunein')}</span>
                </>
              )}
            </button>

            {stepData.videoSrc && (
              <button
                type="button"
                onClick={() => setShowStepVideo((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer min-h-[40px] ${
                  showStepVideo
                    ? 'bg-terracotta text-white border-terracotta'
                    : 'bg-surface-subtle text-primary border-border-subtle hover:bg-surface'
                }`}
              >
                {showStepVideo ? <ChevronUp className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5 text-terracotta" />}
                <span>
                  {showStepVideo
                    ? l('वीडियो छुपाएं', 'Hide Video Demo', 'Video chhupayein')
                    : l('संक्षिप्त वीडियो डेमो देखें', 'Watch Quick Video Demo', 'Short Video Demo Dekhein')}
                </span>
              </button>
            )}
          </div>

          {showStepVideo && stepData.videoSrc && (
            <div className="w-full mt-4 text-left">
              <VideoGuidePlayer
                key={stepData.step}
                src={stepData.videoSrc}
                poster={stepData.posterSrc}
                badge={stepData.videoBadge}
                title={stepData.englishTitle}
                autoPlay
                loop
                muted
                showControlsBar
              />
            </div>
          )}
        </div>

        {/* Footer Navigation Buttons */}
        <div className="px-6 py-4 bg-surface-secondary border-t border-border-subtle flex items-center justify-between gap-3">
          {currentStep > 0 ? (
            <button
              type="button"
              onClick={handlePrev}
              className="btn-secondary px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{l('पीछे', 'Previous', 'Peeche')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleComplete}
              className="text-xs font-medium text-secondary hover:text-primary underline underline-offset-2 cursor-pointer min-h-[40px] flex items-center"
            >
              {l('छोड़ें', 'Skip', 'Chhodein')}
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="btn-primary px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer min-h-[44px]"
          >
            <span>
              {isLast
                ? l('परामर्श शुरू करें 🙏', 'Start Consultation 🙏', 'Paramarsh Shuru Karein 🙏')
                : l('आगे', 'Next', 'Aage')}
            </span>
            {isLast ? <CheckCircle2 className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
