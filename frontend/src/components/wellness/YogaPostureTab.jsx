import React from 'react';
import {
  Camera, CameraOff, Clock, Eye, CheckCircle2, AlertCircle, Info,
} from 'lucide-react';
import { WellnessReminderStrip } from '../NotificationCenter';
import DisclaimerBanner from '../../design-system/primitives/DisclaimerBanner';

export default function YogaPostureTab({
  asanas,
  selectedAsana,
  setSelectedAsana,
  isCameraActive,
  isSimulatedMode,
  poseModelLoading,
  isHoldingPose,
  setIsHoldingPose,
  holdTimerSec,
  setHoldTimerSec,
  alignmentScore,
  postureChecks,
  feedbackMessage,
  videoRef,
  canvasRef,
  startCamera,
  startSimulationMode,
  stopCamera,
  playSingingBowl,
  l,
  isHindi,
  reducedMotion = false,
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-serif font-bold text-primary">
          {l('योग मुद्रा मार्गदर्शन (Yoga Practice Guide)', 'Guided Yoga Posture Practice')}
        </h1>
        <p className="text-xs sm:text-sm text-secondary">
          {l(
            'सहज योगासन चुनें। ऑन-डिवाइस कैमरा केवल मुद्रा का सामान्य संकेत देता है — शरीर में दर्द होने पर तुरंत रुकें।',
            'Choose a gentle posture below. On-device camera feedback is an approximate alignment cue only, not clinical guidance.'
          )}
        </p>
      </div>

      <WellnessReminderStrip
        category="yoga"
        defaultTime="06:30"
        defaultTitle={l('दैनिक योग और आसन अभ्यास', 'Daily Yoga & Posture Practice')}
        defaultBody={l('ताड़ासन व दैनिक योग सत्र का समय हो गया है।', 'Time for your daily guided yoga & stretching session.')}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Asana Selection List */}
        <div className="lg:col-span-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted block">
            {l('आसन चुनें:', 'Select Asana:')}
          </h2>
          <div className="space-y-2">
            {asanas.map((asana) => {
              const isSelected = selectedAsana.id === asana.id;
              const asanaDisplayName = isHindi
                ? (asana.hindiName ? asana.hindiName.replace(/\s*\(.*?\)/, '') : asana.name)
                : asana.name.replace(/\s*\(.*?\)/, '');
              const diffText = isHindi
                ? (asana.difficulty === 'Beginner' ? 'सरल' : asana.difficulty === 'Intermediate' ? 'मध्यम' : 'उन्नत')
                : asana.difficulty;

              return (
                <button
                  key={asana.id}
                  type="button"
                  onClick={() => {
                    setSelectedAsana(asana);
                    setHoldTimerSec(asana.targetHoldsSec);
                    setIsHoldingPose(false);
                  }}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-3.5 min-h-[56px] rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                    isSelected
                      ? 'bg-forest text-white border-forest shadow-xs'
                      : 'bg-surface border-border-subtle text-primary hover:border-forest/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-serif font-bold text-sm">{asanaDisplayName}</h3>
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-sans font-bold uppercase ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-surface-secondary text-muted'
                        }`}
                      >
                        {diffText}
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 line-clamp-1 ${isSelected ? 'text-white/85' : 'text-secondary'}`}>
                      {asana.benefits || asana.keyFocus}
                    </p>
                  </div>
                  <span className={`text-xs font-bold shrink-0 ml-2 ${isSelected ? 'text-white' : 'text-forest dark:text-sage'}`}>
                    {asana.targetHoldsSec}s
                  </span>
                </button>
              );
            })}
          </div>

          {/* Target Alignment & Safety Note */}
          <div className="bg-surface border border-border-subtle rounded-2xl p-4 text-xs space-y-2.5">
            <div>
              <strong className="font-bold text-primary block mb-0.5">
                {l('मुद्रा संरेखण मुख्य बिंदु:', 'Key Alignment Focus:')}
              </strong>
              <p className="text-secondary text-xs leading-relaxed">
                {selectedAsana.keyFocus}
              </p>
            </div>

            {selectedAsana.precautions && (
              <div className="pt-2 border-t border-border-subtle text-xs text-tier-yellow-text">
                <strong>{l('सावधानी:', 'Precautions:')}</strong> {selectedAsana.precautions}
              </div>
            )}
          </div>
        </div>

        {/* Live Camera Viewport */}
        <div className="lg:col-span-8 space-y-4">
          <div className="relative aspect-4/3 w-full bg-[#0F171A] rounded-3xl overflow-hidden border-2 border-border-subtle shadow-sm flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] ${
                isCameraActive && !isSimulatedMode ? 'opacity-100' : 'opacity-0'
              }`}
            />

            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] pointer-events-none z-10 ${
                isCameraActive ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {poseModelLoading && (
              <div className="absolute inset-0 bg-black/85 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-6 text-center text-white">
                <div
                  className={`w-12 h-12 border-3 border-sage border-t-transparent rounded-full mb-4 ${
                    reducedMotion ? '' : 'animate-spin'
                  }`}
                />
                <h2 className="font-bold text-sm text-white font-serif">
                  {l('AI मॉडल लोड हो रहा है...', 'Loading posture model...')}
                </h2>
                <p className="text-xs text-white/75 mt-1 max-w-xs">
                  {l('रीयल-टाइम कंकाल ट्रैकिंग मॉडल प्रारंभ हो रहा है...', 'Initializing on-device posture landmarks...')}
                </p>
              </div>
            )}

            {!isCameraActive && (
              <div className="text-center p-6 space-y-3 z-10">
                <div className="w-16 h-16 rounded-3xl bg-white/10 mx-auto flex items-center justify-center text-white/80">
                  <Camera className="w-8 h-8" />
                </div>
                <h2 className="text-white font-serif font-bold text-lg">
                  {l('योग मुद्रा सहायता कैमरा', 'Posture Practice Camera')}
                </h2>
                <p className="text-xs text-white/80 max-w-sm mx-auto">
                  {l(
                    'अनुमानित मुद्रा संकेत देखने के लिए कैमरा चालू करें, या बिना कैमरे के अभ्यास मोड आजमाएं।',
                    'Turn on your camera for approximate posture cues on-device, or test using Practice Mode.'
                  )}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="btn-primary min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md"
                  >
                    <Camera className="w-4 h-4" /> {l('कैमरा चालू करें', 'Start Camera')}
                  </button>
                  <button
                    type="button"
                    onClick={startSimulationMode}
                    className="min-h-[44px] bg-white/20 hover:bg-white/30 text-white border border-white/20 px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" /> {l('अभ्यास मोड', 'Practice Mode')}
                  </button>
                </div>
              </div>
            )}

            {isCameraActive && (
              <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none gap-2">
                <div className="bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl text-white flex items-center gap-2 border border-white/15">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      alignmentScore >= 80
                        ? `bg-[#A7E8C7] ${reducedMotion ? '' : 'animate-ping'}`
                        : 'bg-amber-gold'
                    }`}
                  />
                  <span className="text-xs font-bold">
                    {l('संरेखण संकेत', 'Alignment Cue')}: {alignmentScore}%
                  </span>
                </div>

                <div className="bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl text-white flex items-center gap-2 border border-white/15">
                  <Clock className="w-3.5 h-3.5 text-amber-gold" />
                  <span className="text-xs font-bold">{l('ठहराव', 'Hold')}: {holdTimerSec}s</span>
                </div>
              </div>
            )}

            {isCameraActive && (
              <div className="absolute bottom-3 left-3 right-3 z-20 bg-black/80 backdrop-blur-md p-3 rounded-2xl border border-white/15 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="text-xs text-[#A7E8C7] font-bold uppercase block">
                    {l('मुद्रा मार्गदर्शन:', 'Posture Cue:')}
                  </span>
                  <span className="leading-snug">{feedbackMessage}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isHoldingPose ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsHoldingPose(true);
                        playSingingBowl(216, 2);
                      }}
                      className="btn-primary min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {l('ठहराव शुरू करें', 'Start Hold')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsHoldingPose(false)}
                      className="min-h-[44px] bg-amber-gold hover:opacity-90 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {l('रोकें', 'Pause')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="btn-emergency min-w-[44px] min-h-[44px] px-3 py-2 rounded-xl text-white cursor-pointer flex items-center justify-center"
                    aria-label={l('कैमरा बंद करें', 'Stop Camera')}
                    title={l('कैमरा बंद करें', 'Stop Camera')}
                  >
                    <CameraOff className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {isCameraActive && postureChecks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {postureChecks.map((chk, i) => (
                <div
                  key={i}
                  className={`text-xs px-3 py-2 rounded-xl border flex items-center gap-1.5 ${
                    chk.passed
                      ? 'bg-tier-green-bg border-tier-green-border text-tier-green-text'
                      : 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text'
                  }`}
                >
                  {chk.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                  <span>
                    {chk.name}: <strong>{chk.current}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}

          <DisclaimerBanner variant="info" compact>
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-info" aria-hidden="true" />
              <span>
                {l(
                  'कैमरा वीडियो आपके ब्राउज़र पर ही रहता है। संरेखण प्रतिशत केवल अनुमानित अभ्यास संकेत है — किसी चिकित्सीय या आर्थोपेडिक जांच का स्थान नहीं लेता।',
                  'Camera processing stays on-device. Alignment percentage is an approximate practice cue and not a clinical or orthopedic assessment.'
                )}
              </span>
            </div>
          </DisclaimerBanner>
        </div>
      </div>
    </div>
  );
}
