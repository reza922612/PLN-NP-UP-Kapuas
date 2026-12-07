import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  Play,
  X as CloseIcon,
} from 'lucide-react';
import {
  PLATFORM_VISUAL_META,
  buildSafeEmbedUrl,
  formatCompactMetric,
  formatSocialDate,
  sanitizeExternalHref,
} from '../../data/socialMediaDefaults';
import { SocialMediaAccount, SocialMediaPost } from '../../types';
import { SocialPlatformIcon } from '../common/SocialPlatformIcon';
import { StoredImage } from '../common/StoredFileUI';

interface SocialMediaDetailModalProps {
  post: SocialMediaPost | null;
  account?: SocialMediaAccount | null;
  onClose: () => void;
}

const SOURCE_LABEL: Record<string, string> = {
  live: 'Live API',
  cache: 'Cache Tersimpan',
  manual: 'Kurasi Resmi',
};

const MEDIA_TYPE_LABEL: Record<string, string> = {
  image: 'Foto / Poster',
  carousel: 'Carousel',
  reel: 'Short Video / Reels',
  video: 'Video',
  text: 'Pembaruan Resmi',
};

export const SocialMediaDetailModal: React.FC<SocialMediaDetailModalProps> = ({
  post,
  account,
  onClose,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [loadPlayer, setLoadPlayer] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    // Load official video player immediately inside the modal only if it's a video/reel with a safe embedUrl (still never autoplay with sound)
    setLoadPlayer(Boolean(post && (post.mediaType === 'video' || post.mediaType === 'reel') && buildSafeEmbedUrl(post.platform, post.postUrl, post.embedUrl)));
  }, [post]);

  useEffect(() => {
    if (!post) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [post, onClose]);

  if (!post) return null;

  const meta = PLATFORM_VISUAL_META[post.platform];
  const safePostUrl = sanitizeExternalHref(post.postUrl);
  const safeAccountUrl = sanitizeExternalHref(account?.accountUrl || post.postUrl);
  const safeEmbedUrl = buildSafeEmbedUrl(post.platform, post.postUrl, post.embedUrl);
  const isStoredThumb = Boolean(post.thumbnailUrl?.startsWith('stored://'));
  const hasRealMetrics =
    typeof post.viewsCount === 'number' ||
    typeof post.likesCount === 'number' ||
    typeof post.commentsCount === 'number';

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 12 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="social-detail-title"
          className="w-full max-w-3xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBgClass}`}
              >
                <SocialPlatformIcon platform={post.platform} size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {account?.displayName || post.platform}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {account?.accountName || '@plnnusantarapower'} ·{' '}
                  {SOURCE_LABEL[post.sourceType] || 'Kurasi Resmi'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail konten"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <CloseIcon size={18} />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Media Stage: Lazy Embedded Player or Thumbnail */}
            {safeEmbedUrl && loadPlayer ? (
              <div
                className={
                  post.platform === 'TikTok'
                    ? 'mx-auto w-full max-w-[340px] aspect-[9/16] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950'
                    : 'w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950'
                }
              >
                <iframe
                  src={safeEmbedUrl}
                  title={post.title}
                  loading="lazy"
                  allow="encrypted-media; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="w-full h-full border-0"
                />
              </div>
            ) : post.thumbnailUrl && !imgFailed ? (
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                {isStoredThumb ? (
                  <StoredImage
                    src={post.thumbnailUrl}
                    alt={post.title}
                    className="w-full h-full object-cover"
                    fallback={null}
                  />
                ) : (
                  <img
                    src={post.thumbnailUrl}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
                {safeEmbedUrl && (
                  <button
                    type="button"
                    onClick={() => setLoadPlayer(true)}
                    className="absolute inset-0 bg-slate-950/35 hover:bg-slate-950/45 transition-colors flex flex-col items-center justify-center gap-2 text-white"
                  >
                    <span className="w-14 h-14 rounded-full bg-[#0072BC] hover:bg-[#173B65] flex items-center justify-center shadow-xl transition-transform hover:scale-105">
                      <Play size={22} className="ml-0.5" fill="currentColor" />
                    </span>
                    <span className="text-xs font-bold tracking-wide">
                      Putar Video Resmi
                    </span>
                  </button>
                )}
              </div>
            ) : safeEmbedUrl ? (
              <div className="w-full aspect-video rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#173B65] to-[#0072BC] text-white flex flex-col items-center justify-center p-6 text-center space-y-3">
                <SocialPlatformIcon platform={post.platform} size={34} />
                <p className="text-sm font-bold max-w-md">{post.title}</p>
                <button
                  type="button"
                  onClick={() => setLoadPlayer(true)}
                  className="px-4 py-2 rounded-xl bg-white text-[#173B65] text-xs font-bold hover:bg-[#F9D423] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Play size={14} fill="currentColor" />
                  Muat Player Resmi
                </button>
              </div>
            ) : null}

            {/* Metadata Row */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className={`font-bold ${meta.badgeTextClass}`}>
                {post.platform}
              </span>
              <span aria-hidden="true">·</span>
              <span>{MEDIA_TYPE_LABEL[post.mediaType] || 'Publikasi'}</span>
              {post.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{post.category}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar size={12} />
                {formatSocialDate(post.publishedAt)}
              </span>
            </div>

            {/* Title & Caption */}
            <div className="space-y-3">
              <h3
                id="social-detail-title"
                className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug"
              >
                {post.title}
              </h3>
              {post.caption && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {post.caption}
                </p>
              )}
            </div>

            {/* Real Metrics Only */}
            {hasRealMetrics && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {typeof post.viewsCount === 'number' && (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Eye size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                    {formatCompactMetric(post.viewsCount)} Tayangan
                  </span>
                )}
                {typeof post.likesCount === 'number' && (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Heart size={14} className="text-rose-500" />
                    {formatCompactMetric(post.likesCount)} Suka
                  </span>
                )}
                {typeof post.commentsCount === 'number' && (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <MessageCircle size={14} className="text-emerald-600 dark:text-emerald-400" />
                    {formatCompactMetric(post.commentsCount)} Komentar
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
            <a
              href={safeAccountUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0072BC] dark:hover:border-[#72C8F1] hover:text-[#0072BC] dark:hover:text-[#72C8F1] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <SocialPlatformIcon platform={post.platform} size={14} />
              <span>{meta.ctaLabel}</span>
            </a>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Tutup
              </button>
              <a
                href={safePostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>Open Original Post</span>
                <ExternalLink size={14} />
              </a>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
