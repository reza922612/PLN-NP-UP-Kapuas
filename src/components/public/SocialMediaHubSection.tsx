import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Heart,
  Layers,
  Play,
  RefreshCw,
  Share2,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  PLATFORM_VISUAL_META,
  SOCIAL_MEDIA_PLATFORMS,
  formatCompactMetric,
  formatSocialDate,
  sanitizeExternalHref,
} from '../../data/socialMediaDefaults';
import { SocialMediaAccount, SocialMediaPlatform, SocialMediaPost } from '../../types';
import { SocialPlatformIcon } from '../common/SocialPlatformIcon';
import { StoredImage } from '../common/StoredFileUI';
import { SocialMediaDetailModal } from './SocialMediaDetailModal';

interface SocialMediaHubSectionProps {
  accounts: SocialMediaAccount[];
  posts: SocialMediaPost[];
  loading: boolean;
  publicFeedCachedAt?: string | null;
  onRefreshPublicFeed?: (youtubeAccount?: SocialMediaAccount | null) => Promise<void>;
}

const AnimatedNumber: React.FC<{ value: number | null | undefined; fallback?: string }> = ({
  value,
  fallback = 'Data Tidak Tersedia',
}) => {
  const [display, setDisplay] = useState<number>(0);

  useEffect(() => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    let raf = 0;
    const duration = 650;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">{fallback}</span>;
  }

  return <span className="tabular-nums">{formatCompactMetric(display)}</span>;
};

const SOURCE_BADGE_TEXT: Record<string, string> = {
  live: 'Live API',
  cache: 'Cache Tersimpan',
  manual: 'Kurasi Resmi',
};

const PostCardThumbnail: React.FC<{
  post: SocialMediaPost;
  aspectClass: string;
  showPlayOverlay?: boolean;
}> = ({ post, aspectClass, showPlayOverlay }) => {
  const [failed, setFailed] = useState(false);
  const meta = PLATFORM_VISUAL_META[post.platform];
  const isStored = Boolean(post.thumbnailUrl?.startsWith('stored://'));

  return (
    <div
      className={`relative w-full ${aspectClass} overflow-hidden bg-slate-100 dark:bg-slate-800`}
    >
      {post.thumbnailUrl && !failed ? (
        isStored ? (
          <StoredImage
            src={post.thumbnailUrl}
            alt={post.title}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            fallback={null}
          />
        ) : (
          <img
            src={post.thumbnailUrl}
            alt={post.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        )
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#173B65] via-[#0072BC] to-sky-700 text-white text-center gap-2">
          <SocialPlatformIcon platform={post.platform} size={28} />
          <p className="text-xs font-bold line-clamp-2 max-w-[200px]">{post.title}</p>
        </div>
      )}

      {showPlayOverlay && (
        <div className="absolute inset-0 bg-slate-950/25 group-hover:bg-slate-950/40 transition-colors flex items-center justify-center">
          <span className="w-12 h-12 rounded-full bg-white/95 text-[#0072BC] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
            <Play size={19} className="ml-0.5" fill="currentColor" />
          </span>
        </div>
      )}

      {post.mediaType === 'carousel' && !showPlayOverlay && (
        <div className="absolute top-3 right-3 w-7 h-7 rounded-lg bg-slate-950/70 text-white flex items-center justify-center">
          <Layers size={14} />
        </div>
      )}

      {post.durationLabel && (
        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-slate-950/85 text-white text-[10px] font-mono font-bold tabular-nums">
          {post.durationLabel}
        </span>
      )}

      <span
        className={`absolute top-3 left-3 w-8 h-8 rounded-xl flex items-center justify-center shadow-md ${meta.iconBgClass}`}
      >
        <SocialPlatformIcon platform={post.platform} size={15} />
      </span>
    </div>
  );
};

export const SocialMediaHubSection: React.FC<SocialMediaHubSectionProps> = ({
  accounts,
  posts,
  loading,
  publicFeedCachedAt,
  onRefreshPublicFeed,
}) => {
  const [activePlatform, setActivePlatform] = useState<'All' | SocialMediaPlatform>('All');
  const [activeCategory, setActiveCategory] = useState<string>('Semua');
  const [viewAllExpanded, setViewAllExpanded] = useState(false);
  const [selectedPost, setSelectedPost] = useState<SocialMediaPost | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const carouselRef = useRef<HTMLDivElement>(null);
  const feedAnchorRef = useRef<HTMLDivElement>(null);

  const accountById = useMemo(() => {
    const map = new Map<string, SocialMediaAccount>();
    accounts.forEach((a) => map.set(a.accountId, a));
    return map;
  }, [accounts]);

  const accountByPlatform = useMemo(() => {
    const map = new Map<SocialMediaPlatform, SocialMediaAccount>();
    accounts.forEach((a) => map.set(a.platform, a));
    return map;
  }, [accounts]);

  const latestPostByPlatform = useMemo(() => {
    const map = new Map<SocialMediaPlatform, SocialMediaPost>();
    for (const p of posts) {
      if (!map.has(p.platform)) {
        map.set(p.platform, p);
      }
    }
    return map;
  }, [posts]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['Semua', ...Array.from(set)];
  }, [posts]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (activePlatform !== 'All' && p.platform !== activePlatform) return false;
      if (activeCategory !== 'Semua' && p.category !== activeCategory) return false;
      return true;
    });
  }, [posts, activePlatform, activeCategory]);

  const visiblePosts = useMemo(() => {
    if (viewAllExpanded) return filteredPosts;
    const maxPerPlatform =
      activePlatform === 'All'
        ? 12
        : accountByPlatform.get(activePlatform)?.maxPosts || 8;
    return filteredPosts.slice(0, maxPerPlatform);
  }, [filteredPosts, viewAllExpanded, activePlatform, accountByPlatform]);

  // Real Analytics Summary across configured channels (zero fake numbers)
  const analyticsSummary = useMemo(() => {
    const liveOrCachedAccounts = accounts.filter(
      (a) =>
        a.analyticsSource === 'live' ||
        a.analyticsSource === 'cache' ||
        typeof a.followersCount === 'number' ||
        typeof a.subscribersCount === 'number' ||
        typeof a.totalViewsCount === 'number' ||
        typeof a.postsCount === 'number'
    );

    let totalAudience: number | null = null;
    let totalViews: number | null = null;
    let totalPostsApi: number | null = null;
    let totalEngagement: number | null = null;
    let latestSyncIso: string | null = publicFeedCachedAt || null;

    for (const acc of liveOrCachedAccounts) {
      const aud =
        typeof acc.followersCount === 'number'
          ? acc.followersCount
          : typeof acc.subscribersCount === 'number'
          ? acc.subscribersCount
          : null;
      if (aud !== null) totalAudience = (totalAudience || 0) + aud;
      if (typeof acc.totalViewsCount === 'number') {
        totalViews = (totalViews || 0) + acc.totalViewsCount;
      }
      if (typeof acc.postsCount === 'number') {
        totalPostsApi = (totalPostsApi || 0) + acc.postsCount;
      }
      if (typeof acc.totalEngagementCount === 'number') {
        totalEngagement = (totalEngagement || 0) + acc.totalEngagementCount;
      }
      if (acc.lastSyncedAt && (!latestSyncIso || acc.lastSyncedAt > latestSyncIso)) {
        latestSyncIso = acc.lastSyncedAt;
      }
    }

    // Build mini trend chart ONLY from real historicalStats snapshots
    const trendByDate = new Map<string, { date: string; totalViews: number; totalAudience: number }>();
    for (const acc of accounts) {
      if (!Array.isArray(acc.historicalStats)) continue;
      for (const pt of acc.historicalStats) {
        if (!pt?.date) continue;
        const curr = trendByDate.get(pt.date) || { date: pt.date, totalViews: 0, totalAudience: 0 };
        if (typeof pt.views === 'number') curr.totalViews += pt.views;
        if (typeof pt.followers === 'number') curr.totalAudience += pt.followers;
        trendByDate.set(pt.date, curr);
      }
    }
    const trendData = Array.from(trendByDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const hasLiveSource = accounts.some((a) => a.analyticsSource === 'live');
    const hasCacheSource = accounts.some((a) => a.analyticsSource === 'cache');

    return {
      hasAnyRealStats: liveOrCachedAccounts.length > 0,
      sourceLabel: hasLiveSource
        ? 'Live API'
        : hasCacheSource
        ? 'Cache Tersimpan'
        : posts.length > 0
        ? 'Kurasi Resmi'
        : 'Data Tidak Tersedia',
      totalAudience,
      totalViews,
      totalPostsApi,
      totalEngagement,
      latestSyncIso,
      trendData,
      connectedChannelsCount: liveOrCachedAccounts.length,
    };
  }, [accounts, posts.length, publicFeedCachedAt]);

  const handleSelectPlatformFromCard = (platform: SocialMediaPlatform) => {
    setActivePlatform(platform);
    setViewAllExpanded(true);
    feedAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollCarousel = (dir: 'prev' | 'next') => {
    const el = carouselRef.current;
    if (!el) return;
    const step = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir === 'next' ? step : -step, behavior: 'smooth' });
  };

  const handleManualRefresh = async () => {
    if (!onRefreshPublicFeed || refreshing) return;
    setRefreshing(true);
    try {
      const ytAcc = accountByPlatform.get('YouTube') || null;
      await onRefreshPublicFeed(ytAcc);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section
      id="social-hub"
      className="relative py-24 px-6 bg-gradient-to-b from-slate-50 via-[#EAF6FC]/35 to-white dark:from-slate-950 dark:via-[#081529] dark:to-slate-950 border-t border-slate-200/80 dark:border-slate-800/80 overflow-hidden"
    >
      {/* Subtle architectural corporate grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(0,114,188,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,114,188,0.06) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative max-w-7xl mx-auto space-y-12">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#0072BC] dark:text-[#72C8F1]">
              <Share2 size={14} className="text-[#F9D423]" />
              <span>Social Media Integration Hub · UP Kapuas</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
              CONNECT WITH PLN NUSANTARA POWER UP KAPUAS
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              &ldquo;Terhubung bersama PLN Nusantara Power UP Kapuas. Ikuti informasi, publikasi, inovasi, dan berbagai aktivitas kami melalui kanal media sosial resmi.&rdquo;
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Clock size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <span>
                Status: <strong className="text-slate-800 dark:text-slate-200">{analyticsSummary.sourceLabel}</strong>
                {analyticsSummary.latestSyncIso && (
                  <> · Pembaruan {formatSocialDate(analyticsSummary.latestSyncIso)}</>
                )}
              </span>
            </div>
            {onRefreshPublicFeed && (
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0072BC] dark:hover:border-[#72C8F1] hover:text-[#0072BC] dark:hover:text-[#72C8F1] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                <span>Segarkan Feed</span>
              </button>
            )}
          </div>
        </div>

        {/* 1. Official 5-Platform Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {accounts.map((acc, idx) => {
            const meta = PLATFORM_VISUAL_META[acc.platform];
            const latest = latestPostByPlatform.get(acc.platform);
            const safeUrl = sanitizeExternalHref(acc.accountUrl);

            return (
              <motion.div
                key={acc.accountId}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.25, delay: idx * 0.04 }}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 hover:border-[#0072BC] dark:hover:border-[#72C8F1] transition-all shadow-xs"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBgClass}`}
                    >
                      <SocialPlatformIcon platform={acc.platform} size={18} />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectPlatformFromCard(acc.platform)}
                      className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline whitespace-nowrap shrink-0"
                    >
                      View All
                    </button>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                      {acc.platform}
                    </h3>
                    <p className="text-xs font-semibold text-[#0072BC] dark:text-[#72C8F1] truncate">
                      {acc.accountName}
                    </p>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                    {acc.description || `Kanal resmi ${acc.platform} PT PLN Nusantara Power UP Kapuas.`}
                  </p>

                  {/* Latest Content Preview Snippet */}
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/90">
                    {latest ? (
                      <button
                        type="button"
                        onClick={() => setSelectedPost(latest)}
                        className="w-full text-left group/snip space-y-1"
                      >
                        <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                          Terbaru · {formatSocialDate(latest.publishedAt)}
                        </p>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover/snip:text-[#0072BC] dark:group-hover/snip:text-[#72C8F1] line-clamp-2 transition-colors">
                          {latest.title}
                        </p>
                      </button>
                    ) : (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        Ikuti kanal resmi untuk pembaruan langsung.
                      </p>
                    )}
                  </div>
                </div>

                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-[#0072BC] hover:text-white dark:hover:bg-[#0072BC] text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span>{meta.ctaLabel}</span>
                  <ExternalLink size={12} />
                </a>
              </motion.div>
            );
          })}
        </div>

        {/* 2. Social Media Analytics Summary (Real API / Cache Metrics Only) */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-7">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1 max-w-md">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#0072BC] dark:text-[#72C8F1]">
                Ringkasan Performa Kanal Resmi
              </p>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Statistik Jangkauan &amp; Publikasi Terverifikasi
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Metrik ditampilkan hanya dari API resmi atau cache tersinkronisasi tanpa estimasi buatan.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Followers / Subs</span>
                  <Users size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                </div>
                <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
                  <AnimatedNumber value={analyticsSummary.totalAudience} />
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Total Tayangan</span>
                  <Eye size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                </div>
                <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
                  <AnimatedNumber value={analyticsSummary.totalViews} />
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Publikasi Feed</span>
                  <Share2 size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                </div>
                <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5 tabular-nums">
                  {analyticsSummary.totalPostsApi !== null
                    ? formatCompactMetric(analyticsSummary.totalPostsApi)
                    : posts.length > 0
                    ? `${posts.length} Konten`
                    : 'Data Tidak Tersedia'}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Engagement</span>
                  <Heart size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                </div>
                <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
                  <AnimatedNumber value={analyticsSummary.totalEngagement} />
                </p>
              </div>
            </div>
          </div>

          {/* Mini Historical Trend Chart — rendered ONLY when real historical snapshots exist */}
          {analyticsSummary.trendData.length >= 2 && (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Tren Historis Sinkronisasi API Resmi
                </p>
                <span className="text-[11px] text-slate-400">
                  {analyticsSummary.trendData.length} titik pencatatan
                </span>
              </div>
              <div className="h-32 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analyticsSummary.trendData}>
                    <defs>
                      <linearGradient id="socialTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0072BC" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#0072BC" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalAudience"
                      name="Followers / Subs"
                      stroke="#0072BC"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#socialTrendFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* 3. Live Social Media Feed & Carousel */}
        <div ref={feedAnchorRef} className="space-y-6 scroll-mt-24">
          {/* Filter Tabs & Carousel Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit overflow-x-auto max-w-full">
              {(['All', ...SOCIAL_MEDIA_PLATFORMS] as const).map((plat) => {
                const isSelected = activePlatform === plat;
                const count =
                  plat === 'All'
                    ? posts.length
                    : posts.filter((p) => p.platform === plat).length;
                return (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => {
                      setActivePlatform(plat);
                      setViewAllExpanded(false);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#0072BC] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {plat !== 'All' && <SocialPlatformIcon platform={plat} size={13} />}
                    <span>{plat === 'All' ? 'All Platforms' : plat}</span>
                    {count > 0 && (
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          isSelected ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        ({count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {availableCategories.length > 2 && (
                <select
                  aria-label="Filter kategori konten media sosial"
                  value={activeCategory}
                  onChange={(e) => setActiveCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-[#0072BC]"
                >
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'Semua' ? 'Semua Kategori' : cat}
                    </option>
                  ))}
                </select>
              )}

              {!viewAllExpanded && visiblePosts.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollCarousel('prev')}
                    aria-label="Geser feed ke kiri"
                    className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#0072BC] hover:text-[#0072BC] transition-colors flex items-center justify-center shrink-0"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCarousel('next')}
                    aria-label="Geser feed ke kanan"
                    className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#0072BC] hover:text-[#0072BC] transition-colors flex items-center justify-center shrink-0"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}

              {filteredPosts.length > 3 && (
                <button
                  type="button"
                  onClick={() => setViewAllExpanded((prev) => !prev)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:border-[#0072BC] transition-colors whitespace-nowrap shrink-0"
                >
                  {viewAllExpanded ? 'Mode Carousel' : `Lihat Semua (${filteredPosts.length})`}
                </button>
              )}
            </div>
          </div>

          {/* Feed Content Area */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between"
                >
                  <div className="h-36 rounded-xl bg-slate-100 dark:bg-slate-800" />
                  <div className="space-y-2">
                    <div className="h-4 w-3/4 rounded bg-slate-100 dark:bg-slate-800" />
                    <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : visiblePosts.length === 0 ? (
            (() => {
              const targetAcc =
                activePlatform === 'All'
                  ? accounts[0]
                  : accountByPlatform.get(activePlatform);
              const safeAccUrl = sanitizeExternalHref(targetAcc?.accountUrl);
              return (
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center mx-auto">
                    {activePlatform === 'All' ? (
                      <Share2 size={22} />
                    ) : (
                      <SocialPlatformIcon platform={activePlatform} size={22} />
                    )}
                  </div>
                  <div className="space-y-1.5 max-w-lg mx-auto">
                    <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {activePlatform === 'All'
                        ? 'Belum Ada Konten Media Sosial yang Dipublikasikan'
                        : `Belum Ada Feed Tersinkronisasi untuk ${activePlatform}`}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                      Administrator SIMAP dapat menyinkronkan API resmi atau menambahkan tautan postingan resmi melalui menu Social Media Hub. Anda tetap dapat mengunjungi kanal resmi secara langsung.
                    </p>
                  </div>
                  {targetAcc && (
                    <a
                      href={safeAccUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                    >
                      <SocialPlatformIcon platform={targetAcc.platform} size={14} />
                      <span>Kunjungi {targetAcc.platform} Resmi</span>
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              );
            })()
          ) : (
            <div
              ref={carouselRef}
              className={
                viewAllExpanded
                  ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5'
                  : 'flex gap-5 overflow-x-auto snap-x snap-mandatory pb-3 scroll-smooth'
              }
            >
              {visiblePosts.map((post) => {
                const meta = PLATFORM_VISUAL_META[post.platform];
                const acc = accountById.get(post.accountId) || accountByPlatform.get(post.platform);
                const safePostUrl = sanitizeExternalHref(post.postUrl);

                // Platform-styled layout rules:
                // - TikTok: 9:16 vertical visual emphasis (capped cleanly inside card) + Watch on TikTok
                // - YouTube: 16:9 thumbnail + play overlay + Watch on YouTube
                // - Instagram: square/4:3 visual card + Open Instagram
                // - Facebook: 16:9 card + View on Facebook
                // - X: clean typography-first card + optional media + View on X
                const isTikTok = post.platform === 'TikTok';
                const isYouTube = post.platform === 'YouTube';
                const isX = post.platform === 'X';
                const aspectClass = isTikTok
                  ? 'aspect-[9/12]'
                  : isYouTube || post.platform === 'Facebook'
                  ? 'aspect-video'
                  : 'aspect-[4/3]';

                return (
                  <article
                    key={post.postId}
                    className={`group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 hover:border-[#0072BC] dark:hover:border-[#72C8F1] transition-all overflow-hidden flex flex-col justify-between shadow-xs ${
                      viewAllExpanded
                        ? 'w-full'
                        : isTikTok
                        ? 'snap-start shrink-0 w-[78vw] sm:w-[270px]'
                        : 'snap-start shrink-0 w-[84vw] sm:w-[350px]'
                    }`}
                  >
                    <div>
                      {(!isX || post.thumbnailUrl) && (
                        <button
                          type="button"
                          onClick={() => setSelectedPost(post)}
                          className="block w-full text-left"
                        >
                          <PostCardThumbnail
                            post={post}
                            aspectClass={aspectClass}
                            showPlayOverlay={
                              isYouTube || isTikTok || post.mediaType === 'video' || post.mediaType === 'reel'
                            }
                          />
                        </button>
                      )}

                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200 truncate">
                            {isX && !post.thumbnailUrl && (
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${meta.iconBgClass}`}
                              >
                                <SocialPlatformIcon platform="X" size={12} />
                              </span>
                            )}
                            <span className={meta.badgeTextClass}>{post.platform}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{acc?.accountName || '@plnnusantarapower'}</span>
                          </span>
                          <span className="shrink-0">{formatSocialDate(post.publishedAt)}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedPost(post)}
                          className="block text-left space-y-1.5 w-full"
                        >
                          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-[#0072BC] dark:group-hover:text-[#72C8F1] transition-colors line-clamp-2 leading-snug">
                            {post.title}
                          </h3>
                          {post.caption && (
                            <p
                              className={`text-xs text-slate-600 dark:text-slate-400 leading-relaxed ${
                                isX && !post.thumbnailUrl ? 'line-clamp-5' : 'line-clamp-2'
                              }`}
                            >
                              {post.caption}
                            </p>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3 text-xs">
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                        {SOURCE_BADGE_TEXT[post.sourceType] || 'Kurasi Resmi'}
                        {typeof post.viewsCount === 'number' && (
                          <> · {formatCompactMetric(post.viewsCount)} views</>
                        )}
                      </span>

                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedPost(post)}
                          className="font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0072BC] dark:hover:text-[#72C8F1] whitespace-nowrap shrink-0"
                        >
                          Detail
                        </button>
                        <a
                          href={safePostUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <span>{meta.cardActionLabel}</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. Bottom Follow All Official Channels Bar */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:px-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">
              Ikuti Seluruh Kanal Resmi PLN Nusantara Power UP Kapuas
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dapatkan pembaruan langsung seputar operasional pembangkitan, TJSL, dan inovasi energi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {accounts.map((acc) => {
              const meta = PLATFORM_VISUAL_META[acc.platform];
              return (
                <a
                  key={acc.accountId}
                  href={sanitizeExternalHref(acc.accountUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${acc.platform} — ${acc.accountName}`}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-[#0072BC] hover:bg-[#0072BC] hover:text-white text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <SocialPlatformIcon platform={acc.platform} size={14} />
                  <span>{acc.platform}</span>
                  <ArrowRight size={12} className="opacity-70" />
                </a>
              );
            })}
          </div>
        </div>
      </div>

      {/* Post Detail Modal (Lazy Embed Player + Direct Links) */}
      <SocialMediaDetailModal
        post={selectedPost}
        account={
          selectedPost
            ? accountById.get(selectedPost.accountId) ||
              accountByPlatform.get(selectedPost.platform)
            : null
        }
        onClose={() => setSelectedPost(null)}
      />
    </section>
  );
};
