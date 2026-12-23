import {
  CSR_CATEGORIES,
  CsrCategory,
  CsrGallerySettings,
  CsrMediaItem,
  CsrProgram,
  CsrPublishStatus,
} from '../types';
import {
  extractVimeoId,
  extractYouTubeId,
  isSafeMediaUrl,
} from '../data/companyProfileVideo';
import { isStoredFileUrl } from './fileStorage';

export const DEFAULT_CSR_SETTINGS: CsrGallerySettings = {
  settingId: 'config',
  landingLimit: 6,
  featuredCsrId: null,
  showStatistics: true,
};

export const CSR_MAX_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MB per photo
export const CSR_MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB per uploaded video
export const CSR_MAX_MEDIA_ITEMS = 100;

export const CSR_ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export const CSR_ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
];

export const CSR_CATEGORY_META: Record<
  CsrCategory,
  {
    label: string;
    shortLabel: string;
    description: string;
    textClass: string;
    accentHex: string;
    activeBtnClass: string;
    softBgClass: string;
    surfaceGradient: string;
  }
> = {
  Sosial: {
    label: 'Sosial',
    shortLabel: 'Sosial',
    description: 'Bantuan sembako, kebencanaan, Program Berkah Nusantara, dan kegiatan kemasyarakatan.',
    textClass: 'text-[#0072BC] dark:text-[#72C8F1]',
    accentHex: '#0072BC',
    activeBtnClass: 'bg-[#0072BC] text-white border-[#0072BC]',
    softBgClass: 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]',
    surfaceGradient: 'from-[#0072BC]/18 via-[#173B65]/12 to-[#72C8F1]/18',
  },
  Pendidikan: {
    label: 'Pendidikan',
    shortLabel: 'Pendidikan',
    description: 'Beasiswa, sarana sekolah, pelatihan guru, dan edukasi masyarakat berkelanjutan.',
    textClass: 'text-sky-700 dark:text-sky-300',
    accentHex: '#0284C7',
    activeBtnClass: 'bg-sky-700 text-white border-sky-700',
    softBgClass: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
    surfaceGradient: 'from-sky-500/18 via-[#173B65]/12 to-[#F9D423]/14',
  },
  Lingkungan: {
    label: 'Lingkungan',
    shortLabel: 'Lingkungan',
    description: 'Penanaman pohon, penghijauan, pengelolaan sampah, dan fasilitas umum ramah lingkungan.',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    accentHex: '#15803D',
    activeBtnClass: 'bg-emerald-700 text-white border-emerald-700',
    softBgClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400',
    surfaceGradient: 'from-emerald-600/20 via-teal-700/12 to-[#0072BC]/14',
  },
  'Pemberdayaan UMK': {
    label: 'Pemberdayaan UMK',
    shortLabel: 'Pemberdayaan UMK',
    description: 'Pelatihan kewirausahaan, sarana usaha, dan pendampingan pelaku UMK lokal.',
    textClass: 'text-amber-700 dark:text-[#F9D423]',
    accentHex: '#B45309',
    activeBtnClass: 'bg-amber-600 text-white border-amber-600 dark:bg-[#F9D423] dark:text-[#0B172A] dark:border-[#F9D423]',
    softBgClass: 'bg-amber-50 dark:bg-[#F9D423]/15 text-amber-800 dark:text-[#F9D423]',
    surfaceGradient: 'from-amber-500/18 via-[#F9D423]/15 to-[#173B65]/10',
  },
  Lainnya: {
    label: 'Kegiatan Lainnya',
    shortLabel: 'Lainnya',
    description: 'Inisiatif TJSL dan kolaborasi lintas sektor lainnya di wilayah UP Kapuas.',
    textClass: 'text-slate-700 dark:text-slate-300',
    accentHex: '#475569',
    activeBtnClass: 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200',
    softBgClass: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
    surfaceGradient: 'from-slate-500/16 via-[#173B65]/10 to-sky-500/12',
  },
};

export const CSR_STATUS_LABELS: Record<
  CsrPublishStatus,
  { label: string; className: string }
> = {
  draft: {
    label: 'Draft',
    className: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  },
  published: {
    label: 'Published',
    className: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  },
  archived: {
    label: 'Archived',
    className: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
};

export function createCsrSlug(title: string, fallbackId?: string): string {
  const base = String(title || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  if (base.length >= 3) return base;
  return `csr-${(fallbackId || Date.now().toString(36)).slice(0, 20)}`;
}

export function validateCsrMediaFile(
  file: File,
  kind: 'image' | 'video'
): { valid: boolean; error?: string } {
  if (kind === 'image') {
    if (!CSR_ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return {
        valid: false,
        error: 'Format foto harus JPG, PNG, atau WebP.',
      };
    }
    if (file.size > CSR_MAX_IMAGE_BYTES) {
      return {
        valid: false,
        error: 'Ukuran foto maksimal 50 MB per berkas.',
      };
    }
    return { valid: true };
  }

  if (!CSR_ALLOWED_VIDEO_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Format video harus MP4, WebM, atau MOV.',
    };
  }
  if (file.size > CSR_MAX_VIDEO_BYTES) {
    return {
      valid: false,
      error: 'Ukuran video maksimal 50 MB per berkas.',
    };
  }
  return { valid: true };
}

export interface ParsedCsrVideo {
  provider: 'youtube' | 'vimeo' | 'stored' | 'direct' | 'unsupported';
  sourceUrl: string;
  embedUrl: string | null;
  thumbnailUrl: string | null;
}

/**
 * Safely parses CSR video URLs without autoplay-with-sound and blocks javascript:/data: schemes.
 * Official YouTube / Vimeo embeds only (no social media scraping).
 */
export function parseCsrVideoUrl(rawUrl?: string | null): ParsedCsrVideo {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || !isSafeMediaUrl(trimmed)) {
    return { provider: 'unsupported', sourceUrl: '', embedUrl: null, thumbnailUrl: null };
  }

  if (isStoredFileUrl(trimmed)) {
    return { provider: 'stored', sourceUrl: trimmed, embedUrl: null, thumbnailUrl: null };
  }

  const ytId = extractYouTubeId(trimmed);
  if (ytId) {
    return {
      provider: 'youtube',
      sourceUrl: trimmed,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=0&rel=0&modestbranding=1`,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  const vimeoId = extractVimeoId(trimmed);
  if (vimeoId) {
    return {
      provider: 'vimeo',
      sourceUrl: trimmed,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}?autoplay=0&dnt=1`,
      thumbnailUrl: null,
    };
  }

  if (/\.(mp4|webm|mov)(\?.*)?$/i.test(trimmed)) {
    return { provider: 'direct', sourceUrl: trimmed, embedUrl: null, thumbnailUrl: null };
  }

  return { provider: 'unsupported', sourceUrl: trimmed, embedUrl: null, thumbnailUrl: null };
}

export function getCsrCoverImage(program: CsrProgram): string | null {
  if (program.coverImageUrl && isSafeMediaUrl(program.coverImageUrl)) {
    return program.coverImageUrl;
  }
  const coverMedia = (program.mediaItems || []).find(
    (m) => m.type === 'image' && m.isCover && isSafeMediaUrl(m.url)
  );
  if (coverMedia) return coverMedia.url;
  const firstImg = (program.mediaItems || []).find(
    (m) => m.type === 'image' && isSafeMediaUrl(m.url)
  );
  if (firstImg) return firstImg.url;
  if (program.videoThumbnailUrl && isSafeMediaUrl(program.videoThumbnailUrl)) {
    return program.videoThumbnailUrl;
  }
  if (program.videoUrl) {
    const parsed = parseCsrVideoUrl(program.videoUrl);
    if (parsed.thumbnailUrl) return parsed.thumbnailUrl;
  }
  const firstVideo = (program.mediaItems || []).find((m) => m.type === 'video');
  if (firstVideo) {
    if (firstVideo.thumbnailUrl && isSafeMediaUrl(firstVideo.thumbnailUrl)) {
      return firstVideo.thumbnailUrl;
    }
    const parsed = parseCsrVideoUrl(firstVideo.url);
    if (parsed.thumbnailUrl) return parsed.thumbnailUrl;
  }
  return null;
}

export function getOrderedCsrMedia(program: CsrProgram): CsrMediaItem[] {
  const items = [...(program.mediaItems || [])]
    .filter((item) => item && isSafeMediaUrl(item.url))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // Include standalone videoUrl if not already listed inside mediaItems
  if (
    program.videoUrl &&
    isSafeMediaUrl(program.videoUrl) &&
    !items.some((m) => m.type === 'video' && m.url === program.videoUrl)
  ) {
    const parsed = parseCsrVideoUrl(program.videoUrl);
    if (parsed.provider !== 'unsupported') {
      items.push({
        id: `video-main-${program.csrId}`,
        type: 'video',
        url: program.videoUrl,
        thumbnailUrl: program.videoThumbnailUrl || parsed.thumbnailUrl || null,
        altText: `Video dokumentasi ${program.judul}`,
        caption: `Dokumentasi video kegiatan ${program.judul}`,
        order: items.length,
      });
    }
  }

  return items;
}

export function hasCsrVideo(program: CsrProgram): boolean {
  if (program.videoUrl && parseCsrVideoUrl(program.videoUrl).provider !== 'unsupported') {
    return true;
  }
  return (program.mediaItems || []).some(
    (m) => m.type === 'video' && parseCsrVideoUrl(m.url).provider !== 'unsupported'
  );
}

export interface ComputedCsrStats {
  totalPrograms: number;
  totalBeneficiaries: number;
  hasBeneficiariesData: boolean;
  totalBudgetRealized: number;
  hasBudgetData: boolean;
  byCategory: Record<CsrCategory, number>;
  totalPhotos: number;
  totalVideos: number;
  availableYears: number[];
  availableLocations: string[];
  availablePartners: string[];
}

export function computeCsrStats(programs: CsrProgram[]): ComputedCsrStats {
  const byCategory: Record<CsrCategory, number> = {
    Sosial: 0,
    Pendidikan: 0,
    Lingkungan: 0,
    'Pemberdayaan UMK': 0,
    Lainnya: 0,
  };

  let totalBeneficiaries = 0;
  let hasBeneficiariesData = false;
  let totalBudgetRealized = 0;
  let hasBudgetData = false;
  let totalPhotos = 0;
  let totalVideos = 0;
  const years = new Set<number>();
  const locations = new Set<string>();
  const partners = new Set<string>();

  for (const p of programs) {
    if (CSR_CATEGORIES.includes(p.kategori)) {
      byCategory[p.kategori] += 1;
    } else {
      byCategory.Lainnya += 1;
    }

    if (typeof p.jumlahPenerimaManfaat === 'number' && p.jumlahPenerimaManfaat > 0) {
      totalBeneficiaries += p.jumlahPenerimaManfaat;
      hasBeneficiariesData = true;
    }

    if (typeof p.anggaranTerealisasi === 'number' && p.anggaranTerealisasi > 0) {
      totalBudgetRealized += p.anggaranTerealisasi;
      hasBudgetData = true;
    }

    if (p.tahun) years.add(p.tahun);
    if (p.lokasi?.trim()) locations.add(p.lokasi.trim());
    if (p.mitraPelaksana?.trim()) partners.add(p.mitraPelaksana.trim());

    const media = getOrderedCsrMedia(p);
    for (const m of media) {
      if (m.type === 'video') totalVideos += 1;
      else totalPhotos += 1;
    }
  }

  return {
    totalPrograms: programs.length,
    totalBeneficiaries,
    hasBeneficiariesData,
    totalBudgetRealized,
    hasBudgetData,
    byCategory,
    totalPhotos,
    totalVideos,
    availableYears: Array.from(years).sort((a, b) => b - a),
    availableLocations: Array.from(locations).sort((a, b) => a.localeCompare(b)),
    availablePartners: Array.from(partners).sort((a, b) => a.localeCompare(b)),
  };
}

export function formatRupiahCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Rp 0';
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

const DEFAULT_SEO_TITLE = 'SIMAP PLN NP Kapuas – Sistem Informasi & CSR UP Kapuas';
const DEFAULT_SEO_DESC =
  'Sistem Informasi Manajemen Administrasi Pegawai dan Galeri Corporate Social Responsibility (CSR/TJSL) PT PLN Nusantara Power Unit Pembangkitan Kapuas.';

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function updateCsrSeoMeta(options?: {
  title?: string;
  description?: string;
  url?: string;
  image?: string | null;
}) {
  if (typeof document === 'undefined') return;
  const title = options?.title || DEFAULT_SEO_TITLE;
  const description = (options?.description || DEFAULT_SEO_DESC).slice(0, 160);
  const url = options?.url || `${window.location.origin}${window.location.pathname}${window.location.search}`;

  document.title = title;
  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:type', 'website');
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', url);
  setMetaTag('name', 'twitter:card', 'summary_large_image');
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', description);
  if (options?.image && /^https?:\/\//i.test(options.image)) {
    setMetaTag('property', 'og:image', options.image);
    setMetaTag('name', 'twitter:image', options.image);
  }
}

export function downloadCsrBackupJson(programs: CsrProgram[], settings: CsrGallerySettings) {
  const payload = {
    exportedAt: new Date().toISOString(),
    application: 'SIMAP PT PLN Nusantara Power UP Kapuas — CSR Gallery Backup',
    settings,
    totalPrograms: programs.length,
    programs: programs.map(({ id, ...rest }) => ({
      ...rest,
      createdAt: rest.createdAt?.toDate ? rest.createdAt.toDate().toISOString() : null,
      updatedAt: rest.updatedAt?.toDate ? rest.updatedAt.toDate().toISOString() : null,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `simap-csr-gallery-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
