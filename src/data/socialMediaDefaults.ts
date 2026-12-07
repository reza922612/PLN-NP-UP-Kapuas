import {
  SocialMediaAccount,
  SocialMediaDataMode,
  SocialMediaDisplayMode,
  SocialMediaMediaType,
  SocialMediaPlatform,
} from '../types';

export const SOCIAL_MEDIA_PLATFORMS: SocialMediaPlatform[] = [
  'Instagram',
  'Facebook',
  'X',
  'TikTok',
  'YouTube',
];

export const SOCIAL_MEDIA_CATEGORIES = [
  'Publikasi Korporat',
  'Operasional & Pembangkitan',
  'Inovasi & Teknologi',
  'TJSL & Lingkungan',
  'K3 & Keamanan',
  'SDM & Budaya Kerja',
] as const;

export const SOCIAL_MEDIA_REFRESH_OPTIONS = [
  { label: 'Setiap 15 Menit', value: 15 },
  { label: 'Setiap 30 Menit', value: 30 },
  { label: 'Setiap 1 Jam', value: 60 },
  { label: 'Setiap 6 Jam', value: 360 },
  { label: 'Setiap 24 Jam', value: 1440 },
] as const;

export const SOCIAL_MEDIA_DISPLAY_MODES: { value: SocialMediaDisplayMode; label: string }[] = [
  { value: 'carousel', label: 'Carousel Interaktif' },
  { value: 'grid', label: 'Grid Terstruktur' },
  { value: 'compact', label: 'Ringkas' },
];

export const SOCIAL_MEDIA_DATA_MODES: { value: SocialMediaDataMode; label: string }[] = [
  { value: 'auto_api', label: 'API Resmi + Fallback Cache' },
  { value: 'oembed_curated', label: 'Embed / oEmbed Resmi + Kurasi' },
  { value: 'manual_curated', label: 'Kurasi Resmi Admin' },
];

export const SOCIAL_MEDIA_MEDIA_TYPES: { value: SocialMediaMediaType; label: string }[] = [
  { value: 'image', label: 'Foto / Poster' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'reel', label: 'Reels / Short Video' },
  { value: 'video', label: 'Video' },
  { value: 'text', label: 'Update Teks & Info' },
];

export interface PlatformVisualMeta {
  platform: SocialMediaPlatform;
  ctaLabel: string;
  viewAllLabel: string;
  cardActionLabel: string;
  brandAccentHex: string;
  badgeTextClass: string;
  activeTabClass: string;
  iconBgClass: string;
  envHint: string;
  platformIdLabel: string;
  platformIdPlaceholder: string;
}

export const PLATFORM_VISUAL_META: Record<SocialMediaPlatform, PlatformVisualMeta> = {
  Instagram: {
    platform: 'Instagram',
    ctaLabel: 'Follow Instagram',
    viewAllLabel: 'View All di Instagram',
    cardActionLabel: 'Open Instagram',
    brandAccentHex: '#E1306C',
    badgeTextClass: 'text-[#C13584] dark:text-pink-400',
    activeTabClass: 'bg-[#0072BC] text-white shadow-sm',
    iconBgClass: 'bg-gradient-to-br from-pink-500 via-rose-500 to-amber-500 text-white',
    envHint: 'INSTAGRAM_ACCESS_TOKEN',
    platformIdLabel: 'Instagram Business User ID (Opsional)',
    platformIdPlaceholder: 'Contoh: 17841400000000000',
  },
  Facebook: {
    platform: 'Facebook',
    ctaLabel: 'Follow Facebook',
    viewAllLabel: 'View All di Facebook',
    cardActionLabel: 'View on Facebook',
    brandAccentHex: '#1877F2',
    badgeTextClass: 'text-[#1877F2] dark:text-blue-400',
    activeTabClass: 'bg-[#0072BC] text-white shadow-sm',
    iconBgClass: 'bg-[#1877F2] text-white',
    envHint: 'FACEBOOK_PAGE_ACCESS_TOKEN',
    platformIdLabel: 'Facebook Page ID (Opsional)',
    platformIdPlaceholder: 'Contoh: 102938475612345',
  },
  X: {
    platform: 'X',
    ctaLabel: 'Follow X',
    viewAllLabel: 'View All di X',
    cardActionLabel: 'View on X',
    brandAccentHex: '#0F172A',
    badgeTextClass: 'text-slate-900 dark:text-slate-200',
    activeTabClass: 'bg-[#0072BC] text-white shadow-sm',
    iconBgClass: 'bg-slate-900 dark:bg-slate-800 text-white',
    envHint: 'X_BEARER_TOKEN',
    platformIdLabel: 'Username X (tanpa @)',
    platformIdPlaceholder: 'Contoh: plnnusantarapwr',
  },
  TikTok: {
    platform: 'TikTok',
    ctaLabel: 'Follow TikTok',
    viewAllLabel: 'View All di TikTok',
    cardActionLabel: 'Watch on TikTok',
    brandAccentHex: '#111827',
    badgeTextClass: 'text-slate-900 dark:text-cyan-300',
    activeTabClass: 'bg-[#0072BC] text-white shadow-sm',
    iconBgClass: 'bg-slate-950 text-white',
    envHint: 'TIKTOK_ACCESS_TOKEN',
    platformIdLabel: 'TikTok Open ID / Handle',
    platformIdPlaceholder: 'Contoh: @plnnusantarapower',
  },
  YouTube: {
    platform: 'YouTube',
    ctaLabel: 'Subscribe YouTube',
    viewAllLabel: 'View All di YouTube',
    cardActionLabel: 'Watch on YouTube',
    brandAccentHex: '#FF0000',
    badgeTextClass: 'text-red-600 dark:text-red-400',
    activeTabClass: 'bg-[#0072BC] text-white shadow-sm',
    iconBgClass: 'bg-[#FF0000] text-white',
    envHint: 'YOUTUBE_API_KEY',
    platformIdLabel: 'YouTube Channel ID (UC...) atau @handle',
    platformIdPlaceholder: 'Contoh: UC... atau @PLNNusantaraPower',
  },
};

export const DEFAULT_SOCIAL_ACCOUNTS: SocialMediaAccount[] = [
  {
    accountId: 'instagram',
    platform: 'Instagram',
    displayName: 'Instagram Resmi',
    accountName: '@plnnusantarapower',
    accountUrl: 'https://www.instagram.com/plnnusantarapower/',
    platformId: '',
    description:
      'Dokumentasi kegiatan operasional, budaya keselamatan kerja, serta publikasi visual PLN Nusantara Power UP Kapuas.',
    isActive: true,
    showOnLanding: true,
    sortOrder: 1,
    maxPosts: 6,
    displayMode: 'carousel',
    contentMode: 'auto_api',
    refreshFrequencyMinutes: 30,
    defaultCategory: 'Publikasi Korporat',
    analyticsSource: 'unavailable',
    followersCount: null,
    subscribersCount: null,
    postsCount: null,
    totalViewsCount: null,
    totalEngagementCount: null,
    historicalStats: [],
    lastSyncedAt: null,
    lastSyncStatus: 'idle',
    lastSyncMessage: null,
  },
  {
    accountId: 'facebook',
    platform: 'Facebook',
    displayName: 'Facebook Page',
    accountName: 'PLN Nusantara Power',
    accountUrl: 'https://www.facebook.com/plnnusantarapower/',
    platformId: '',
    description:
      'Berita korporat, program Tanggung Jawab Sosial dan Lingkungan (TJSL), serta informasi kegiatan unit pembangkitan.',
    isActive: true,
    showOnLanding: true,
    sortOrder: 2,
    maxPosts: 6,
    displayMode: 'carousel',
    contentMode: 'auto_api',
    refreshFrequencyMinutes: 30,
    defaultCategory: 'TJSL & Lingkungan',
    analyticsSource: 'unavailable',
    followersCount: null,
    subscribersCount: null,
    postsCount: null,
    totalViewsCount: null,
    totalEngagementCount: null,
    historicalStats: [],
    lastSyncedAt: null,
    lastSyncStatus: 'idle',
    lastSyncMessage: null,
  },
  {
    accountId: 'x',
    platform: 'X',
    displayName: 'X (Twitter) Resmi',
    accountName: '@plnnusantarapwr',
    accountUrl: 'https://x.com/plnnusantarapwr',
    platformId: 'plnnusantarapwr',
    description:
      'Pembaruan singkat keandalan pasokan listrik, pengumuman resmi, dan aktivitas inovasi energi bersih.',
    isActive: true,
    showOnLanding: true,
    sortOrder: 3,
    maxPosts: 6,
    displayMode: 'carousel',
    contentMode: 'auto_api',
    refreshFrequencyMinutes: 30,
    defaultCategory: 'Operasional & Pembangkitan',
    analyticsSource: 'unavailable',
    followersCount: null,
    subscribersCount: null,
    postsCount: null,
    totalViewsCount: null,
    totalEngagementCount: null,
    historicalStats: [],
    lastSyncedAt: null,
    lastSyncStatus: 'idle',
    lastSyncMessage: null,
  },
  {
    accountId: 'tiktok',
    platform: 'TikTok',
    displayName: 'TikTok Official',
    accountName: '@plnnusantarapower',
    accountUrl: 'https://www.tiktok.com/@plnnusantarapower',
    platformId: '@plnnusantarapower',
    description:
      'Video pendek edukasi ketenagalistrikan, profil insan pembangkitan, dan aktivitas lapangan UP Kapuas.',
    isActive: true,
    showOnLanding: true,
    sortOrder: 4,
    maxPosts: 6,
    displayMode: 'carousel',
    contentMode: 'oembed_curated',
    refreshFrequencyMinutes: 60,
    defaultCategory: 'SDM & Budaya Kerja',
    analyticsSource: 'unavailable',
    followersCount: null,
    subscribersCount: null,
    postsCount: null,
    totalViewsCount: null,
    totalEngagementCount: null,
    historicalStats: [],
    lastSyncedAt: null,
    lastSyncStatus: 'idle',
    lastSyncMessage: null,
  },
  {
    accountId: 'youtube',
    platform: 'YouTube',
    displayName: 'YouTube Channel',
    accountName: '@PLNNusantaraPower',
    accountUrl: 'https://www.youtube.com/@PLNNusantaraPower',
    platformId: '@PLNNusantaraPower',
    description:
      'Video company profile, liputan pembangkitan energi Kalimantan Barat, dan inovasi berkelanjutan.',
    isActive: true,
    showOnLanding: true,
    sortOrder: 5,
    maxPosts: 6,
    displayMode: 'carousel',
    contentMode: 'auto_api',
    refreshFrequencyMinutes: 30,
    defaultCategory: 'Inovasi & Teknologi',
    analyticsSource: 'unavailable',
    followersCount: null,
    subscribersCount: null,
    postsCount: null,
    totalViewsCount: null,
    totalEngagementCount: null,
    historicalStats: [],
    lastSyncedAt: null,
    lastSyncStatus: 'idle',
    lastSyncMessage: null,
  },
];

export const isSafeExternalUrl = (raw?: string | null): boolean => {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('stored://')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export const sanitizeExternalHref = (raw?: string | null, fallback = '#'): string => {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
};

export const extractYouTubeVideoId = (rawUrl?: string | null): string | null => {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) return vParam;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (markerIdx >= 0 && parts[markerIdx + 1] && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
};

export const extractTikTokVideoId = (rawUrl?: string | null): string | null => {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (!parsed.hostname.toLowerCase().includes('tiktok.com')) return null;
    const match = parsed.pathname.match(/\/video\/(\d{6,30})/);
    return match?.[1] || null;
  } catch {
    return null;
  }
};

export const buildSafeEmbedUrl = (
  platform: SocialMediaPlatform,
  postUrl?: string | null,
  explicitEmbedUrl?: string | null
): string | null => {
  if (explicitEmbedUrl && isSafeExternalUrl(explicitEmbedUrl)) {
    try {
      const parsed = new URL(explicitEmbedUrl);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'www.youtube-nocookie.com' ||
        host === 'www.youtube.com' ||
        host === 'www.tiktok.com' ||
        host === 'www.instagram.com' ||
        host === 'www.facebook.com'
      ) {
        parsed.searchParams.delete('autoplay');
        return parsed.toString();
      }
    } catch {
      // fall through
    }
  }

  if (platform === 'YouTube') {
    const ytId = extractYouTubeVideoId(postUrl);
    if (ytId) {
      return `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1`;
    }
  }

  if (platform === 'TikTok') {
    const ttId = extractTikTokVideoId(postUrl);
    if (ttId) {
      return `https://www.tiktok.com/embed/v2/${ttId}`;
    }
  }

  return null;
};

export const formatCompactMetric = (value?: number | null): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Data Tidak Tersedia';
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace('.', ',')} Rb`;
  }
  return value.toLocaleString('id-ID');
};

export const formatSocialDate = (isoOrDate?: string | null): string => {
  if (!isoOrDate) return '-';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};
