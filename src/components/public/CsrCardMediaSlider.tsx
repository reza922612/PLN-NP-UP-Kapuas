import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, HeartHandshake, Play } from 'lucide-react';
import { CsrMediaItem, CsrProgram } from '../../types';
import {
  CSR_CATEGORY_META,
  getCsrCoverImage,
  getOrderedCsrMedia,
  parseCsrVideoUrl,
} from '../../lib/csrHelpers';
import { StoredImage } from '../common/StoredFileUI';

interface CsrCardMediaSliderProps {
  program: CsrProgram;
  activeIndex?: number;
  onIndexChange?: (index: number) => void;
  /** Compact mode hides bottom dots and keeps arrows smaller (e.g. Masonry cards) */
  compact?: boolean;
  /** Vertical offset for bottom dot/counter bar so it never collides with overlaid card text */
  controlsBottomClassName?: string;
}

interface SlideEntry {
  key: string;
  url: string | null;
  alt: string;
  isVideo: boolean;
  rawItem?: CsrMediaItem;
}

export const CsrCardMediaSlider: React.FC<CsrCardMediaSliderProps> = ({
  program,
  activeIndex: controlledIndex,
  onIndexChange,
  compact = false,
  controlsBottomClassName = 'bottom-3',
}) => {
  const [internalIndex, setInternalIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const touchStartXRef = useRef<number | null>(null);

  const meta = CSR_CATEGORY_META[program.kategori] || CSR_CATEGORY_META.Lainnya;

  const slides = useMemo<SlideEntry[]>(() => {
    const ordered = getOrderedCsrMedia(program);
    if (ordered.length > 0) {
      return ordered.map((item, idx) => {
        if (item.type === 'video') {
          const parsed = parseCsrVideoUrl(item.url);
          return {
            key: item.id || `vid-${idx}`,
            url: item.thumbnailUrl || parsed.thumbnailUrl || getCsrCoverImage(program) || null,
            alt: item.altText || `Video ${program.judul}`,
            isVideo: true,
            rawItem: item,
          };
        }
        return {
          key: item.id || `img-${idx}`,
          url: item.url,
          alt: item.altText || program.judul,
          isVideo: false,
          rawItem: item,
        };
      });
    }

    const cover = getCsrCoverImage(program);
    if (cover) {
      return [
        {
          key: 'cover',
          url: cover,
          alt: program.coverAltText || program.judul,
          isVideo: false,
        },
      ];
    }

    return [];
  }, [program]);

  const total = slides.length;
  const safeIndex = total > 0 ? Math.min(controlledIndex ?? internalIndex, total - 1) : 0;
  const current = slides[safeIndex] || null;

  const goTo = (nextIdx: number, dir: 1 | -1) => {
    if (total <= 1) return;
    const wrapped = (nextIdx + total) % total;
    setDirection(dir);
    if (onIndexChange) {
      onIndexChange(wrapped);
    } else {
      setInternalIndex(wrapped);
    }
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    goTo(safeIndex - 1, -1);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    goTo(safeIndex + 1, 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (total <= 1) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (total <= 1 || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === 'number') {
      const deltaX = endX - touchStartXRef.current;
      if (Math.abs(deltaX) > 36) {
        e.stopPropagation();
        if (deltaX < 0) goTo(safeIndex + 1, 1);
        else goTo(safeIndex - 1, -1);
      }
    }
    touchStartXRef.current = null;
  };

  // Show a compact sliding window of dots when there are many photos
  const visibleDotIndices = useMemo(() => {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i);
    const windowSize = 7;
    const half = Math.floor(windowSize / 2);
    let start = Math.max(0, safeIndex - half);
    if (start + windowSize > total) start = total - windowSize;
    return Array.from({ length: windowSize }, (_, i) => start + i);
  }, [total, safeIndex]);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-slate-900 select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        {current ? (
          <motion.div
            key={current.key}
            custom={direction}
            initial={{ opacity: 0.4, x: direction * 26 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0.4, x: direction * -26 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="w-full h-full"
          >
            {current.url ? (
              <StoredImage
                src={current.url}
                alt={current.alt}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                fallback={
                  <div
                    className={`w-full h-full bg-gradient-to-br ${meta.surfaceGradient} bg-[#173B65] flex items-center justify-center text-white/40`}
                  >
                    <HeartHandshake size={36} />
                  </div>
                }
              />
            ) : (
              <div
                className={`w-full h-full bg-gradient-to-br ${meta.surfaceGradient} bg-[#173B65] flex items-center justify-center text-white/40`}
              >
                <HeartHandshake size={36} />
              </div>
            )}
          </motion.div>
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br ${meta.surfaceGradient} bg-[#173B65] flex items-center justify-center text-white/40`}
          >
            <HeartHandshake size={36} />
          </div>
        )}
      </AnimatePresence>

      {/* Subtle play icon badge if current slide is a video */}
      {current?.isVideo && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <span className="w-11 h-11 rounded-full bg-[#0072BC]/90 text-white flex items-center justify-center shadow-lg border border-white/25">
            <Play size={16} className="fill-white ml-0.5" />
          </span>
        </div>
      )}

      {/* Slide Controls when program has > 1 media item */}
      {total > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label={`Foto sebelumnya untuk ${program.judul}`}
            className={`absolute left-2.5 top-1/2 -translate-y-1/2 z-20 ${
              compact ? 'w-7 h-7' : 'w-8 h-8 sm:w-9 sm:h-9'
            } rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 backdrop-blur-xs flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-all shadow-md`}
          >
            <ChevronLeft size={compact ? 15 : 17} />
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label={`Foto berikutnya untuk ${program.judul}`}
            className={`absolute right-2.5 top-1/2 -translate-y-1/2 z-20 ${
              compact ? 'w-7 h-7' : 'w-8 h-8 sm:w-9 sm:h-9'
            } rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 backdrop-blur-xs flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-all shadow-md`}
          >
            <ChevronRight size={compact ? 15 : 17} />
          </button>

          {/* Compact counter + dot indicators */}
          <div
            className={`absolute right-3.5 z-20 flex items-center gap-2 ${controlsBottomClassName}`}
            onClick={(e) => e.stopPropagation()}
          >
            {!compact && (
              <div className="flex items-center gap-1 bg-black/45 backdrop-blur-xs px-2 py-1 rounded-full border border-white/15">
                {visibleDotIndices.map((idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        goTo(idx, idx > safeIndex ? 1 : -1);
                      }}
                      aria-label={`Slide ${idx + 1} dari ${total}`}
                      className={`h-1.5 rounded-full transition-all ${
                        isActive ? 'w-4 bg-[#F9D423]' : 'w-1.5 bg-white/55 hover:bg-white'
                      }`}
                    />
                  );
                })}
              </div>
            )}
            <span className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-[10px] font-bold text-white tabular-nums border border-white/15">
              {safeIndex + 1}/{total}
            </span>
          </div>
        </>
      )}
    </div>
  );
};
