import React from 'react';
import { BookOpen, Volume2, Play, Pause, MessageSquare, ArrowLeft } from 'lucide-react';

export default function CompanionStoriesTab({
  stories,
  playingStoryId,
  handlePlayStoryAudio,
  handleDiscussStory,
  speakCue,
  onBackToHub,
  l,
  reducedMotion = false,
}) {
  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-forest dark:text-sage" aria-hidden="true" />
            <span>{l('पहाड़ी लोक-कथाएं', 'Pahadi Folk Stories')}</span>
          </h2>
          <p className="text-xs text-muted mt-0.5">
            {l(
              'उत्तराखंड की मीठी लोक-कथाएं — आवाज़ में सुनें या पढ़ें',
              'Warm folklore from Garhwal & Kumaon — listen aloud or read comfortably'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            speakCue(
              l(
                'यहाँ पहाड़ी लोक-कथाएँ हैं। किसी भी कहानी के सुनिए बटन को दबाकर आराम से सुनें।',
                'Here are Pahadi folk stories. Press the Listen Aloud button on any story to hear it.'
              ),
              'hi-IN'
            )
          }
          className="btn-secondary min-h-[44px] px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer w-fit"
        >
          <Volume2 className="w-4 h-4 text-forest dark:text-sage" />
          <span>{l('गाइड सुनें', 'Audio Guide')}</span>
        </button>
      </div>

      {/* Featured Storytelling Hero Card */}
      <div className="clean-card overflow-hidden">
        <div className="relative h-56 sm:h-64 w-full overflow-hidden group">
          <img
            src="/assets/saathi/storytelling.jpg"
            alt={l('पहाड़ी अलाव की लोक-कहानियां', 'Pahadi fireside storytelling')}
            className="w-full h-full object-cover object-center filter brightness-95 contrast-105 transition-transform duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex flex-col justify-end p-5 sm:p-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest text-white text-xs font-bold uppercase tracking-wider mb-2 w-fit shadow-xs">
              <span>🔥 {l('पहाड़ी अलाव कथा', 'Fireside Folklore')}</span>
            </div>
            <h3 className="text-xl sm:text-2xl md:text-3xl font-serif font-bold text-white leading-tight">
              {l('पहाड़ों की मीठी कहानियां', 'Folk Stories Aloud')}
            </h3>
            <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-xl leading-relaxed">
              {l(
                'बस बटन दबाएं और अलाव की गर्माहट में दादी-नानी के किस्से आराम से सुनें।',
                'Relax and listen to comforting stories shared across generations.'
              )}
            </p>
          </div>
        </div>

        {/* Active Audio Bar & Action Strip */}
        <div className="p-4 sm:p-5 bg-surface flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const first = stories[0];
                if (first) handlePlayStoryAudio(first);
              }}
              className={`min-h-[48px] px-5 py-3 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer rounded-xl ${
                playingStoryId === stories[0]?.id ? 'bg-amber-gold text-white shadow-xs' : 'btn-primary'
              }`}
            >
              {playingStoryId === stories[0]?.id ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>
                {playingStoryId === stories[0]?.id
                  ? l('कहानी रोकें', 'Pause Story')
                  : l('पहली कहानी सुनें', 'Listen to First Story')}
              </span>
            </button>

            {playingStoryId && (
              <div className="flex items-center gap-1.5 text-xs text-forest dark:text-sage font-bold">
                <span className={`w-1.5 h-3.5 bg-forest rounded-full ${reducedMotion ? '' : 'animate-bounce'}`} />
                <span className={`w-1.5 h-5 bg-forest rounded-full ${reducedMotion ? '' : 'animate-bounce'}`} />
                <span className={`w-1.5 h-3 bg-forest rounded-full ${reducedMotion ? '' : 'animate-bounce'}`} />
                <span className="ml-1 text-xs">{l('ऑडियो चल रहा है...', 'Playing...')}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              speakCue(
                l('किसी भी कहानी के सुनें बटन को दबाकर सुनिए।', 'Press the Listen button on any story card.'),
                'hi-IN'
              )
            }
            className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-bold text-forest dark:text-sage hover:underline cursor-pointer rounded-xl"
          >
            <Volume2 className="w-4 h-4" />
            <span>{l('ऑडियो सहायता', 'Audio Help')}</span>
          </button>
        </div>
      </div>

      {/* Stories List */}
      <div className="space-y-4">
        {stories.map((story) => {
          const isPlaying = playingStoryId === story.id;
          return (
            <div
              key={story.id}
              className={`clean-card overflow-hidden transition-all border border-border-subtle ${
                isPlaying ? 'ring-2 ring-forest shadow-card' : ''
              }`}
            >
              <div className="bg-surface-secondary p-4 sm:p-5 border-b border-border-subtle">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center text-2xl shrink-0">
                    📖
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-xs bg-sage-wash text-forest dark:text-sage px-2.5 py-0.5 rounded-full font-bold uppercase">
                        {story.category || 'Lok Katha'}
                      </span>
                      <span className="text-xs text-muted">⏱ {story.duration}</span>
                      {isPlaying && (
                        <span className="text-xs bg-forest text-white font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 shadow-xs">
                          <span className={`w-2 h-2 rounded-full bg-white ${reducedMotion ? '' : 'animate-pulse'}`} />
                          {l('🔊 वाचन जारी है', '🔊 Playing Aloud')}
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif font-bold text-lg sm:text-xl text-primary leading-tight">
                      {story.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
                      {story.summary}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-4">
                {isPlaying && (
                  <div className="flex items-center justify-between gap-3 p-3.5 bg-sage-wash border border-forest/20 rounded-2xl">
                    <div className="flex items-center gap-1.5">
                      <Volume2 className={`w-4 h-4 text-forest dark:text-sage ${reducedMotion ? '' : 'animate-pulse'}`} />
                      <span className="text-xs font-bold text-forest dark:text-sage">
                        {l('आवाज़ तरंग (ऑडियो सक्रिय)', 'Audio Reading Active')}
                      </span>
                    </div>
                    {!reducedMotion && (
                      <div className="flex items-center gap-1 h-8 px-2" aria-hidden="true">
                        {[10, 22, 32, 16, 28, 12, 24, 32, 18, 14, 30, 20, 26, 12, 22].map((h, i) => (
                          <span
                            key={i}
                            className="w-1 bg-forest rounded-full transition-all duration-300"
                            style={{
                              height: `${h}px`,
                              opacity: 0.6 + (i % 3) * 0.2,
                              animation: `pulse 0.8s ease-in-out infinite ${(i % 4) * 0.15}s`,
                            }}
                          />
                        ))}
                      </div>
                    )}
                    <span className="text-xs font-mono font-bold text-forest dark:text-sage">
                      {story.duration}
                    </span>
                  </div>
                )}

                <p className="text-base sm:text-lg text-primary leading-relaxed font-serif italic border-l-4 border-forest/40 pl-4 py-2 bg-surface-secondary/60 rounded-r-2xl select-text">
                  &ldquo;{story.text}&rdquo;
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handlePlayStoryAudio(story)}
                    className={`min-h-[48px] p-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isPlaying ? 'bg-amber-gold text-white shadow-xs' : 'btn-primary'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Volume2 className="w-4 h-4" />}
                    <span>{isPlaying ? l('रोकें', 'Pause') : l('सुनें (Listen Aloud)', 'Listen Aloud')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDiscussStory(story)}
                    className="btn-secondary min-h-[48px] p-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-forest dark:text-sage" />
                    <span>{l('इस पर बात करें', 'Discuss with Saathi')}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Return */}
      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={onBackToHub}
          className="min-h-[44px] px-4 inline-flex items-center gap-2 text-xs font-bold text-forest dark:text-sage hover:underline cursor-pointer rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{l('साथी मुख्य द्वार पर वापस जाएं', 'Back to Saathi Hub')}</span>
        </button>
      </div>
    </div>
  );
}
