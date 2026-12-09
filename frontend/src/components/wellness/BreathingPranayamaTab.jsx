import React from 'react';
import {
  ArrowLeft, Volume2, Play, Pause, RotateCcw, Music, VolumeX,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { WellnessReminderStrip } from '../NotificationCenter';

export default function BreathingPranayamaTab({
  pranayamaPatterns,
  selectedPranayama,
  setSelectedPranayama,
  isBreathingActive,
  setIsBreathingActive,
  breathPhase,
  phaseSecondsLeft,
  breathCyclesDone,
  setBreathCyclesDone,
  smoothProgress,
  mandalaVisuals,
  voiceGuideEnabled,
  toggleVoiceGuide,
  handleStartBreathwork,
  handleStopBreathwork,
  playMeditationChime,
  playSingingBowl,
  ambientTrack,
  toggleAmbientSound,
  stopCue,
  handleTabChange,
  l,
  isHindi,
  reducedMotion = false,
}) {
  return (
    <div className="animate-fadeIn max-w-xl mx-auto space-y-3">
      {/* Screen Reader / Compact Visible H1 for direct entry */}
      <div className="flex items-center justify-between gap-2 bg-forest-deep border border-white/15 px-3.5 py-2.5 rounded-2xl shadow-md flex-wrap">
        <button
          type="button"
          onClick={() => handleTabChange('hub')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/90 hover:text-white transition-colors cursor-pointer group shrink-0 min-h-[44px] px-2 rounded-xl"
          title={l('आरोग्यशाला हब पर वापस जाएं', 'Return to Wellness Hub')}
        >
          <ArrowLeft className="w-4 h-4 text-[#A7E8C7] group-hover:-translate-x-1 transition-transform" />
          <span>{l('आरोग्यशाला हब', 'Wellness Hub')}</span>
        </button>

        {/* Minimal Rhythm Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {pranayamaPatterns.map((p) => {
            const isSel = selectedPranayama.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedPranayama(p);
                  setIsBreathingActive(false);
                  stopCue();
                  playMeditationChime('inhale');
                }}
                className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isSel
                    ? 'bg-forest text-white border border-sage shadow-xs'
                    : 'bg-white/10 text-white/80 hover:text-white border border-white/10'
                }`}
                title={p.benefits}
              >
                {isHindi ? p.hindiName.split(' ')[0] : p.name.split(' ')[0]} ({p.inhaleSec}-{p.holdInSec}-{p.exhaleSec})
              </button>
            );
          })}
        </div>
      </div>

      <WellnessReminderStrip
        category="meditation"
        defaultTime="20:30"
        defaultTitle={l('दैनिक ध्यान व प्राणायाम सत्र', 'Daily Meditation & Pranayama')}
        defaultBody={l('अनुलोम-विलोम व श्वास ध्यान का समय हो गया है।', 'Time for peaceful breathing and meditation.')}
        dark={true}
      />

      {/* Dedicated Breathing Mandala Card */}
      <div className="bg-forest-deep border border-white/15 rounded-3xl p-5 sm:p-6 flex flex-col items-center justify-center text-center shadow-elevated relative overflow-hidden">
        {!reducedMotion && (
          <div
            className={`absolute w-64 h-64 sm:w-80 sm:h-80 rounded-full bg-gradient-to-tr ${mandalaVisuals.glow} blur-3xl opacity-30 transition-all duration-1000 pointer-events-none`}
          />
        )}

        <h1 className="relative z-10 text-xl sm:text-2xl font-serif font-bold text-white mb-2">
          {isHindi ? selectedPranayama.hindiName : selectedPranayama.name}
        </h1>

        {/* Top Controls: Spoken Voice Guide Toggle Pill */}
        <div className="relative z-10 mb-2 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={toggleVoiceGuide}
            className={`min-h-[44px] px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
              voiceGuideEnabled
                ? 'bg-forest/70 border-sage text-[#A7E8C7] hover:bg-forest/85'
                : 'bg-white/10 border-white/20 text-white/80 hover:text-white'
            }`}
            title={l('आँखें बंद होने पर बोलकर निर्देश सुनने के लिए टॉगल करें', 'Toggle spoken voice instructions for closed eyes practice')}
          >
            <Volume2 className={`w-4 h-4 ${voiceGuideEnabled ? `text-[#A7E8C7] ${reducedMotion ? '' : 'animate-pulse'}` : 'text-white/60'}`} />
            <span>
              {voiceGuideEnabled
                ? l('बोलकर निर्देश: चालू', 'Voice Guide: Active')
                : l('बोलकर निर्देश: बंद (केवल घंटी)', 'Voice Guide: Off (Chime Only)')}
            </span>
          </button>
        </div>

        {/* Breathing Mandala */}
        <div className="relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center my-2 sm:my-3">
          <svg
            viewBox="0 0 200 200"
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full ${reducedMotion ? '' : 'animate-mandala-spin transition-transform duration-1000 ease-out'} ${mandalaVisuals.scale}`}
          >
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 100 100)`}>
                <polygon
                  points="100,8 109,46 91,46"
                  fill="#6B7745"
                  stroke="#505A32"
                  strokeWidth="0.75"
                  opacity="0.9"
                />
                <polygon points="100,16 105,44 95,44" fill="#869553" opacity="0.5" />
              </g>
            ))}
          </svg>

          <div className="absolute w-40 h-40 sm:w-46 sm:h-46 rounded-full border-[6px] border-white/15 shadow-2xl pointer-events-none" />

          <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
            <circle cx="50%" cy="50%" r="70" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
            {isBreathingActive && (
              <circle
                cx="50%"
                cy="50%"
                r="70"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
                strokeDasharray={440}
                strokeDashoffset={440 - 440 * (1 - smoothProgress)}
                strokeLinecap="round"
                className={`transition-none ${
                  breathPhase === 'inhale'
                    ? 'text-[#A7E8C7]'
                    : breathPhase === 'hold-in'
                      ? 'text-amber-gold'
                      : breathPhase === 'exhale'
                        ? 'text-info'
                        : 'text-sage'
                }`}
              />
            )}
          </svg>

          {/* Central Mandala Nucleus */}
          <div
            style={{
              transform: reducedMotion
                ? 'scale(1)'
                : breathPhase === 'inhale'
                  ? `scale(${0.92 + 0.28 * smoothProgress})`
                  : breathPhase === 'exhale'
                    ? `scale(${1.2 - 0.28 * smoothProgress})`
                    : breathPhase === 'hold-in'
                      ? 'scale(1.20)'
                      : 'scale(0.92)',
              transition: isBreathingActive || reducedMotion ? 'none' : 'transform 0.5s ease-out',
            }}
            className="w-32 h-32 sm:w-36 sm:h-36 rounded-full shadow-2xl flex flex-col items-center justify-center z-10 bg-forest border-2 border-sage text-white"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-white/95">
              {breathPhase === 'inhale'
                ? l('श्वास लें', 'Inhale')
                : breathPhase === 'hold-in'
                  ? l('रोकें', 'Hold')
                  : breathPhase === 'exhale'
                    ? l('श्वास छोड़ें', 'Exhale')
                    : breathPhase === 'hold-out'
                      ? l('विश्राम', 'Rest')
                      : l('आरंभ', 'Begin')}
            </span>
            <span className="text-3xl sm:text-4xl font-serif font-extrabold my-0.5 leading-none text-white select-none" aria-hidden="true">
              ॐ
            </span>
            <span className="text-xs font-semibold text-white/90">
              {isBreathingActive
                ? `${phaseSecondsLeft}s • ${l('चक्र', 'Cycle')}: ${breathCyclesDone}`
                : `${l('चक्र', 'Cycle')}: ${breathCyclesDone}`}
            </span>
          </div>
        </div>

        {/* Phase Cue & Action Controls */}
        <h2 className="text-base sm:text-lg font-serif font-bold text-white mb-0.5">
          {isBreathingActive ? `${mandalaVisuals.label} (${phaseSecondsLeft}s)` : l('तैयार रहें', 'Ready')}
        </h2>
        <p className="text-xs text-white/80 max-w-sm mb-4 leading-normal">
          {isBreathingActive
            ? voiceGuideEnabled
              ? l('अपनी आँखें बंद रखें • बोलकर निर्देश दिए जा रहे हैं', 'Keep eyes closed • Spoken guidance active')
              : mandalaVisuals.sub
            : l('निर्देशित श्वसन अभ्यास शुरू करने के लिए स्टार्ट दबाएं', 'Press Start to begin guided calm breathing')}
        </p>

        <div className="flex items-center justify-center gap-3 w-full max-w-sm mb-3">
          {!isBreathingActive ? (
            <button
              type="button"
              onClick={handleStartBreathwork}
              className="flex-1 min-h-[48px] bg-forest hover:bg-forest-hover border border-sage text-white py-3 px-5 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
              <span>{l('प्राणायाम शुरू करें', 'Start Breathwork')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopBreathwork}
              className="flex-1 min-h-[48px] bg-amber-gold hover:opacity-90 text-white py-3 px-5 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
              <span>{l('विश्राम दें', 'Pause')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsBreathingActive(false);
              stopCue();
              setBreathCyclesDone(0);
              toast(l('चक्र रीसेट किए गए', 'Cycles reset'), { icon: '🔄' });
            }}
            aria-label={l('चक्र रीसेट करें', 'Reset cycles')}
            title={l('चक्र रीसेट करें', 'Reset cycles')}
            className="w-12 h-12 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>

        {/* Compact Ambient Acoustic Soundscapes */}
        <div className="pt-3 mt-1 border-t border-white/15 w-full flex items-center justify-center gap-2 flex-wrap text-xs">
          <span className="text-xs text-white/80 font-semibold flex items-center gap-1">
            <Music className="w-3.5 h-3.5 text-[#A7E8C7]" /> {l('नाद तरंग:', 'Soundscapes:')}
          </span>
          <button
            type="button"
            onClick={() => toggleAmbientSound('river')}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              ambientTrack === 'river'
                ? 'bg-forest text-white border border-sage'
                : 'bg-white/10 text-white/90 hover:bg-white/20 border border-white/15'
            }`}
          >
            🌊 {l('अलकनंदा', 'Alaknanda')}
          </button>
          <button
            type="button"
            onClick={() => toggleAmbientSound('om')}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              ambientTrack === 'om'
                ? 'bg-terracotta text-white border border-white/20'
                : 'bg-white/10 text-white/90 hover:bg-white/20 border border-white/15'
            }`}
          >
            🕉️ 136Hz {l('ॐ', 'Om')}
          </button>
          <button
            type="button"
            onClick={() => playSingingBowl(216, 4)}
            className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 text-white/90 hover:bg-white/20 border border-white/15 transition-colors cursor-pointer"
          >
            🥣 {l('कांस्य कटोरा', 'Singing Bowl')}
          </button>
          {ambientTrack !== 'off' && (
            <button
              type="button"
              onClick={() => toggleAmbientSound(ambientTrack)}
              aria-label={l('ध्वनि बंद करें', 'Mute audio')}
              title={l('ध्वनि बंद करें', 'Mute audio')}
              className="min-w-[44px] min-h-[44px] p-2 rounded-xl bg-tier-red-bg text-tier-red-text cursor-pointer flex items-center justify-center"
            >
              <VolumeX className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
