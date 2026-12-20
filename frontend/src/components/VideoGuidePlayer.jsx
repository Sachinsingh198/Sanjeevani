import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Maximize2, Film } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * VideoGuidePlayer — Accessible, bandwidth-friendly HTML5 MP4 video showcase.
 * - Respects reducedMotion (disables autoplay when reduced motion is enabled)
 * - Uses poster frame + metadata preload so slow rural networks are never blocked
 * - Provides explicit Play/Pause, optional fullscreen, and clean fallback on error
 */
export default function VideoGuidePlayer({
  src,
  poster,
  title,
  subtitle,
  badge,
  autoPlay = false,
  loop = true,
  muted = true,
  showControlsBar = true,
  className = '',
  aspectClass = 'aspect-video',
  children,
}) {
  const { reducedMotion } = useTheme();
  const { l } = useLanguage();
  const videoRef = useRef(null);
  const shouldAutoPlay = Boolean(autoPlay && !reducedMotion);

  const [isPlaying, setIsPlaying] = useState(shouldAutoPlay);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
    const el = videoRef.current;
    if (!el) return;
    if (shouldAutoPlay) {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => setIsPlaying(false));
      }
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [src, shouldAutoPlay]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => setIsPlaying(false));
      }
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleFullscreen = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el.webkitEnterFullscreen) {
      el.webkitEnterFullscreen();
    }
  };

  return (
    <div className={`rounded-3xl border border-border-subtle bg-surface overflow-hidden shadow-card ${className}`}>
      <div className={`relative w-full ${aspectClass} bg-[#0B1F1B] overflow-hidden group`}>
        {hasError && poster ? (
          <img src={poster} alt={title || 'Video preview'} className="w-full h-full object-cover" />
        ) : (
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            autoPlay={shouldAutoPlay}
            loop={loop}
            muted={muted}
            playsInline
            preload={shouldAutoPlay ? 'auto' : 'metadata'}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onError={() => setHasError(true)}
            aria-label={title || 'Sanjeevani video guide'}
            className="w-full h-full object-cover block"
          />
        )}

        {badge && (
          <div className="absolute top-[8px] left-[8px] sm:top-3 sm:left-3 z-10 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/65 lg:pointer-fine:backdrop-blur-md text-white text-[11px] font-bold border border-white/15">
              <Film className="w-3 h-3 text-[#8ED14C]" />
              <span>{badge}</span>
            </span>
          </div>
        )}

        {/* Center Play overlay when paused */}
        {!isPlaying && !hasError && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={l('वीडियो चलाएं', 'Play video')}
            className="absolute inset-0 z-10 flex items-center justify-center bg-black/25 hover:bg-black/35 transition-colors cursor-pointer"
          >
            <span className="w-[48px] h-[48px] sm:w-14 sm:h-14 rounded-full bg-forest/90 text-white border-2 border-white/70 flex items-center justify-center shadow-xl hover:scale-105 transition-transform">
              <Play className="w-6 h-6 fill-current ml-0.5" />
            </span>
          </button>
        )}

        {/* Quick corner controls */}
        {!hasError && (
          <div className="absolute bottom-[8px] right-[8px] sm:bottom-3 sm:right-3 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? l('रोकें', 'Pause video') : l('चलाएं', 'Play video')}
              className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl bg-black/65 hover:bg-black/80 text-white border border-white/15 lg:pointer-fine:backdrop-blur-md ${isPlaying ? 'flex' : 'hidden sm:flex'} items-center justify-center gap-1 text-xs font-bold cursor-pointer transition-colors`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              aria-label={l('बड़ी स्क्रीन में देखें', 'Fullscreen video')}
              className="min-w-[40px] min-h-[40px] w-10 rounded-xl bg-black/65 hover:bg-black/80 text-white border border-white/15 lg:pointer-fine:backdrop-blur-md flex items-center justify-center cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {(showControlsBar && (title || subtitle || children)) && (
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface">
          <div className="min-w-0">
            {title && <h3 className="font-serif font-bold text-base sm:text-lg text-primary break-words">{title}</h3>}
            {subtitle && <p className="text-xs sm:text-sm text-secondary mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
          {children && <div className="shrink-0 flex items-center gap-2">{children}</div>}
        </div>
      )}
    </div>
  );
}
