import { CompanyProfileVideoConfig } from '../types';
import { isStoredFileUrl } from '../lib/fileStorage';

export const COMPANY_PROFILE_VIDEO_SETTING_ID = 'company_profile_video';

export const DEFAULT_COMPANY_PROFILE_VIDEO_URL =
  '/assets/aistudio/2026_Company_Profile_Pln_Nusantara_Power_Unit_Pembangkitan_Kapuas_0e59d838.mp4';

export const DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL =
  '/assets/company_profile_poster.jpg';

export const FALLBACK_COMPANY_PROFILE_THUMBNAIL_URL =
  '/src/assets/images/hero_digital_powerplant_1794932209286.jpg';

export const DEFAULT_COMPANY_PROFILE_VIDEO: CompanyProfileVideoConfig = {
  settingId: COMPANY_PROFILE_VIDEO_SETTING_ID,
  videoUrl: DEFAULT_COMPANY_PROFILE_VIDEO_URL,
  thumbnailUrl: DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL,
  landingTitle: 'Mengenal PLN Nusantara Power UP Kapuas',
  landingSubtitle:
    'Mengenal lebih dekat profil perusahaan, perjalanan, budaya kerja, serta komitmen UP Kapuas dalam mendukung keandalan energi.',
  loginTitle: 'Selamat Datang di SIMAP UP Kapuas',
  loginDescription:
    'Sistem Informasi Manajemen Administrasi Pegawai PT PLN Nusantara Power Unit Pembangkitan Kapuas.',
  durationLabel: '02:42',
};

export type ParsedVideoProvider = 'youtube' | 'vimeo' | 'stored' | 'direct';

export interface ParsedVideoSource {
  provider: ParsedVideoProvider;
  sourceUrl: string;
  embedUrl: string | null;
  autoThumbnailUrl: string | null;
}

export function isSafeMediaUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (isStoredFileUrl(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) return vParam;

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(segments[0])) {
        const candidate = segments[1];
        return /^[a-zA-Z0-9_-]{6,20}$/.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function extractVimeoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const segments = parsed.pathname.split('/').filter(Boolean);
      for (let i = segments.length - 1; i >= 0; i -= 1) {
        if (/^\d{5,15}$/.test(segments[i])) {
          return segments[i];
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function parseVideoSource(rawUrl?: string | null): ParsedVideoSource {
  const safeUrl = isSafeMediaUrl(rawUrl)
    ? rawUrl!.trim()
    : DEFAULT_COMPANY_PROFILE_VIDEO_URL;

  if (isStoredFileUrl(safeUrl)) {
    return {
      provider: 'stored',
      sourceUrl: safeUrl,
      embedUrl: null,
      autoThumbnailUrl: null,
    };
  }

  const ytId = extractYouTubeId(safeUrl);
  if (ytId) {
    return {
      provider: 'youtube',
      sourceUrl: safeUrl,
      embedUrl: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1`,
      autoThumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  const vimeoId = extractVimeoId(safeUrl);
  if (vimeoId) {
    return {
      provider: 'vimeo',
      sourceUrl: safeUrl,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}?autoplay=1&title=0&byline=0&portrait=0`,
      autoThumbnailUrl: null,
    };
  }

  return {
    provider: 'direct',
    sourceUrl: safeUrl,
    embedUrl: null,
    autoThumbnailUrl: null,
  };
}

export function resolveCompanyProfileThumbnail(config: CompanyProfileVideoConfig): string {
  const customThumb = config.thumbnailUrl?.trim();
  if (customThumb && isSafeMediaUrl(customThumb)) {
    return customThumb;
  }
  const parsed = parseVideoSource(config.videoUrl);
  if (parsed.autoThumbnailUrl) {
    return parsed.autoThumbnailUrl;
  }
  return DEFAULT_COMPANY_PROFILE_THUMBNAIL_URL;
}
