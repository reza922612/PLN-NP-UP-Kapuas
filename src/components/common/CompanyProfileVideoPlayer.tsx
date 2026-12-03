import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Film,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { CompanyProfileVideoConfig } from '../../types';
import {
  DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL,
  FALLBACK_COMPANY_PROFILE_THUMBNAIL_URL,
  parseVideoSource,
  resolveCompanyProfileThumbnail,
} from '../../data/companyProfileVideo';
import { isStoredFileUrl, resolveStoredFile } from '../../lib/fileStorage';
import { cn } from '../../lib/utils';

interface CompanyProfileVideoPlayerProps {
  config: CompanyProfileVideoConfig;
  variant?: 'showcase' | 'login-desktop' | 'login-compact';
  badgeLabel?: string;
  externalPlayTrigger?: number;
  className?: string;
}

const CompanyProfileVideoPlayer: React.FC<CompanyProfileVideoPlayerProps> = ({
  config,
  variant = 'showcase',
  badgeLabel = 'Company Profile · UP Kapuas',
  externalPlayTrigger = 0,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resolvingMedia, setResolvingMedia] = useState(false);
  const [resolvedDirectUrl, setResolvedDirectUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [posterStep, setPosterStep] = useState<'primary' | 'default' | 'fallback' | 'svg'>('primary');
  const [resolvedStoredThumb, setResolvedStoredThumb] = useState<string | null>(null);

  const parsedSource = useMemo(() => parseVideoSource(config.videoUrl), [config.videoUrl]);
  const configuredThumb = useMemo(() => resolveCompanyProfileThumbnail(config), [config]);

  // Reset player state when source changes
  useEffect(() => {
    setIsPlaying(false);
    setVideoError(null);
    setResolvedDirectUrl(null);
    setPosterStep('primary');
  }, [config.videoUrl, config.thumbnailUrl]);

  // Resolve stored-file:// thumbnail lazily if configured
  useEffect(() => {
    let active = true;
    if (!configuredThumb || !isStoredFileUrl(configuredThumb)) {
      setResolvedStoredThumb(null);
      return;
    }
    resolveStoredFile(configuredThumb)
      .then((res) => {
        if (active) setResolvedStoredThumb(res.blobUrl);
      })
      .catch(() => {
        if (active) setPosterStep('default');
      });
    return () => {
      active = false;
    };
  }, [configuredThumb]);

  // Listen to fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl && containerRef.current && fsEl === containerRef.current));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const startPlayback = async () => {
    setVideoError(null);
    if (parsedSource.provider === 'stored') {
      setIsPlaying(true);
      setResolvingMedia(true);
      try {
        const res = await resolveStoredFile(parsedSource.sourceUrl);
        setResolvedDirectUrl(res.blobUrl);
      } catch {
        setVideoError('Video perusahaan gagal dimuat dari penyimpanan server.');
      } finally {
        setResolvingMedia(false);
      }
      return;
    }
    setResolvedDirectUrl(parsedSource.sourceUrl);
    setIsPlaying(true);
  };

  // External play CTA support (e.g., "Putar Company Profile" button)
  useEffect(() => {
    if (externalPlayTrigger > 0) {
      startPlayback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPlayTrigger]);

  const handleStopAndReturnPoster = () => {
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // ignore
      }
    }
    setIsPlaying(false);
    setVideoError(null);
  };

  const handleToggleFullscreen = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement;

      if (fsEl) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
        return;
      }

      if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (
        containerRef.current &&
        (containerRef.current as HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
          .webkitRequestFullscreen
      ) {
        await (
          containerRef.current as HTMLDivElement & { webkitRequestFullscreen: () => Promise<void> }
        ).webkitRequestFullscreen();
      } else if (
        videoRef.current &&
        (videoRef.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void })
          .webkitEnterFullscreen
      ) {
        (
          videoRef.current as HTMLVideoElement & { webkitEnterFullscreen: () => void }
        ).webkitEnterFullscreen();
      }
    } catch {
      // Fallback: start playing so user can use native video fullscreen controls
      if (!isPlaying) {
        startPlayback();
      }
    }
  };

  const activePosterSrc = useMemo(() => {
    if (posterStep === 'primary') {
      if (isStoredFileUrl(configuredThumb)) {
        return resolvedStoredThumb || DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL;
      }
      return configuredThumb || DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL;
    }
    if (posterStep === 'default') return DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL;
    if (posterStep === 'fallback') return FALLBACK_COMPANY_PROFILE_THUMBNAIL_URL;
    return null;
  }, [posterStep, configuredThumb, resolvedStoredThumb]);

  const handlePosterError = () => {
    if (posterStep === 'primary') {
      if (configuredThumb !== DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL) {
        setPosterStep('default');
      } else {
        setPosterStep('fallback');
      }
    } else if (posterStep === 'default') {
      setPosterStep('fallback');
    } else {
      setPosterStep('svg');
    }
  };

  const isCompact = variant === 'login-compact';
  const isLoginDesktop = variant === 'login-desktop';

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative w-full aspect-video overflow-hidden bg-slate-950 select-none group',
        isCompact
          ? 'rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-lg'
          : isLoginDesktop
          ? 'rounded-2xl border border-white/20 shadow-2xl'
          : 'rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-[0_24px_60px_-15px_rgba(0,93,170,0.22)]',
        isFullscreen && 'rounded-none border-0 flex items-center justify-center bg-black',
        className
      )}
    >
      {!isPlaying ? (
        /* Lazy Poster Preview Stage — Zero Video Downloaded Until Play */
        <div
          role="button"
          tabIndex={0}
          onClick={startPlayback}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              startPlayback();
            }
          }}
          aria-label={`Putar Video Company Profile ${config.landingTitle}`}
          className="relative w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0072BC]"
        >
          {activePosterSrc && posterStep !== 'svg' ? (
            <img
              src={activePosterSrc}
              alt="Poster Video Company Profile PT PLN Nusantara Power UP Kapuas"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={handlePosterError}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            />
          ) : (
            /* Ultimate Inline SVG/Gradient Corporate Fallback Poster */
            <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-[#003E72] via-[#005DAA] to-[#009CE0] text-white text-center">
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mb-3">
                <Zap size={26} className="text-[#F9D423]" />
              </div>
              <p className="text-sm sm:text-base font-extrabold tracking-tight">
                PT PLN Nusantara Power UP Kapuas
              </p>
              <p className="text-[11px] sm:text-xs text-sky-100/85 mt-1">
                Go Beyond Power, Energizing the Future
              </p>
            </div>
          )}

          {/* Corporate Dark Gradient Scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/45 transition-opacity group-hover:via-slate-950/25"
          />

          {/* Top Bar Meta Badges */}
          <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex items-center justify-between gap-2 z-10">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full bg-white/95 text-[#003E72] font-extrabold uppercase tracking-wider shadow-md',
                isCompact ? 'px-2.5 py-1 text-[9px]' : 'px-3 py-1 text-[10px]'
              )}
            >
              <Film size={isCompact ? 11 : 12} className="text-[#0072BC] shrink-0" />
              <span>{badgeLabel}</span>
            </span>

            <div className="flex items-center gap-1.5">
              {config.durationLabel && (
                <span className="px-2.5 py-1 rounded-full bg-slate-950/70 backdrop-blur-md border border-white/20 text-[10px] font-mono font-bold text-[#F9D423]">
                  {config.durationLabel}
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleToggleFullscreen(e);
                  void startPlayback();
                }}
                title="Putar Layar Penuh"
                aria-label="Putar Video Layar Penuh"
                className="p-1.5 rounded-full bg-slate-950/70 hover:bg-[#0072BC] backdrop-blur-md border border-white/20 text-white transition-colors"
              >
                <Maximize2 size={13} />
              </button>
            </div>
          </div>

          {/* Center Interactive Corporate Play Trigger */}
          <div className="absolute inset-0 flex flex-col items-center justify-center z-10 px-4">
            <motion.div
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.95 }}
              className={cn(
                'relative flex items-center justify-center rounded-full bg-[#0072BC] text-white shadow-[0_0_0_8px_rgba(255,255,255,0.18)] group-hover:shadow-[0_0_0_12px_rgba(249,212,35,0.28)] group-hover:bg-[#005DAA] transition-all duration-300 border-2 border-white',
                isCompact ? 'w-12 h-12' : 'w-16 h-16 sm:w-20 sm:h-20'
              )}
            >
              <Play
                size={isCompact ? 20 : 28}
                className="fill-white text-white ml-0.5 sm:ml-1"
              />
            </motion.div>
            {!isCompact && (
              <span className="mt-3.5 px-3.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md border border-white/15 text-[11px] font-bold tracking-wide text-white/95 inline-flex items-center gap-1.5">
                <Volume2 size={12} className="text-[#F9D423]" />
                Klik untuk Memutar Video Profil
              </span>
            )}
          </div>

          {/* Bottom Editorial Caption Overlay */}
          <div
            className={cn(
              'absolute inset-x-0 bottom-0 z-10 text-white',
              isCompact ? 'p-3' : 'p-4 sm:p-6'
            )}
          >
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#F9D423] flex items-center gap-1">
                  <Sparkles size={11} className="shrink-0" />
                  <span>Go Beyond Power, Energizing The Future</span>
                </p>
                <p
                  className={cn(
                    'font-extrabold leading-snug truncate mt-0.5',
                    isCompact ? 'text-xs' : 'text-sm sm:text-base'
                  )}
                >
                  {isLoginDesktop || isCompact
                    ? config.loginTitle
                    : config.landingTitle}
                </p>
              </div>
              {!isCompact && (
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-md border border-white/20 text-[10px] font-mono font-bold text-white shrink-0">
                  HD 16:9
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Active Playback Stage (Loaded on Demand) */
        <div className="relative w-full h-full bg-black flex items-center justify-center">
          {/* Top-right floating player controls */}
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              className="p-2 rounded-xl bg-slate-950/75 hover:bg-[#0072BC] text-white border border-white/20 backdrop-blur-md transition-colors shadow-lg"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button
              type="button"
              onClick={handleStopAndReturnPoster}
              title="Tutup Pemutar Video"
              aria-label="Tutup Pemutar Video"
              className="p-2 rounded-xl bg-slate-950/75 hover:bg-red-600 text-white border border-white/20 backdrop-blur-md transition-colors shadow-lg"
            >
              <X size={15} />
            </button>
          </div>

          {resolvingMedia ? (
            <div className="flex flex-col items-center justify-center gap-3 text-white p-6">
              <Loader2 size={32} className="animate-spin text-[#72C8F1]" />
              <p className="text-xs font-semibold text-slate-300">
                Menyiapkan video Company Profile UP Kapuas...
              </p>
            </div>
          ) : videoError ? (
            <div className="flex flex-col items-center justify-center gap-3 text-center p-6 max-w-sm">
              <div className="w-11 h-11 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center">
                <AlertCircle size={22} />
              </div>
              <p className="text-xs font-semibold text-slate-200 leading-relaxed">
                {videoError}
              </p>
              <button
                type="button"
                onClick={handleStopAndReturnPoster}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#005DAA] text-white text-xs font-bold transition-colors"
              >
                <RotateCcw size={13} />
                Kembali ke Thumbnail
              </button>
            </div>
          ) : parsedSource.embedUrl ? (
            <iframe
              src={parsedSource.embedUrl}
              title={config.landingTitle || 'Video Company Profile PLN Nusantara Power UP Kapuas'}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
            />
          ) : (
            <video
              ref={videoRef}
              src={resolvedDirectUrl || parsedSource.sourceUrl}
              poster={activePosterSrc || undefined}
              controls
              autoPlay
              playsInline
              preload="metadata"
              controlsList="nodownload"
              onError={() =>
                setVideoError(
                  'Format atau URL video tidak dapat diputar di browser ini. Periksa sumber video di Pengaturan.'
                )
              }
              className="w-full h-full object-contain bg-black"
            />
          )}
        </div>
      )}
    </div>
  );
};

export default CompanyProfileVideoPlayer;
