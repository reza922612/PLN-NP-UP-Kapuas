import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  HeartHandshake,
  Image as ImageIcon,
  Layers,
  MapPin,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { CSR_CATEGORIES, CsrCategory, CsrProgram } from '../../types';
import {
  CSR_CATEGORY_META,
  computeCsrStats,
  formatRupiahCompact,
  getCsrCoverImage,
  getOrderedCsrMedia,
  hasCsrVideo,
  updateCsrSeoMeta,
} from '../../lib/csrHelpers';
import { usePublicCsrGallery } from '../../hooks/useCsrGallery';
import SimapLogo from '../common/SimapLogo';
import ThemeToggle from '../common/ThemeToggle';
import { StoredImage } from '../common/StoredFileUI';
import { CsrDetailModal } from './CsrDetailModal';

interface CsrGalleryPageProps {
  initialSlug?: string | null;
  onBackHome: () => void;
  onOpenPortal: () => void;
  onSelectSlug?: (slug: string | null) => void;
}

export const CsrGalleryPage: React.FC<CsrGalleryPageProps> = ({
  initialSlug = null,
  onBackHome,
  onOpenPortal,
  onSelectSlug,
}) => {
  const { programs, settings, loading } = usePublicCsrGallery();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | CsrCategory>('ALL');
  const [year, setYear] = useState<string>('ALL');
  const [location, setLocation] = useState<string>('ALL');
  const [partner, setPartner] = useState<string>('ALL');
  const [mediaType, setMediaType] = useState<'ALL' | 'PHOTO' | 'VIDEO'>('ALL');
  const [activeProgram, setActiveProgram] = useState<CsrProgram | null>(null);

  useEffect(() => {
    updateCsrSeoMeta({
      title: 'CSR Gallery – PT PLN Nusantara Power UP Kapuas',
      description:
        'Galeri dokumentasi Corporate Social Responsibility (CSR/TJSL) PT PLN Nusantara Power Unit Pembangkitan Kapuas: program sosial, pendidikan, lingkungan, dan pemberdayaan UMK.',
      url: `${window.location.origin}${window.location.pathname}?csr=gallery`,
    });
    return () => {
      updateCsrSeoMeta();
    };
  }, []);

  // Open deep-linked CSR program slug automatically
  useEffect(() => {
    if (!initialSlug || initialSlug === 'gallery' || programs.length === 0) return;
    const found = programs.find(
      (p) => p.slug === initialSlug || p.csrId === initialSlug
    );
    if (found) {
      setActiveProgram(found);
    }
  }, [initialSlug, programs]);

  const stats = useMemo(() => computeCsrStats(programs), [programs]);

  const featuredProgram = useMemo(() => {
    if (programs.length === 0) return null;
    if (settings.featuredCsrId) {
      const explicit = programs.find((p) => p.csrId === settings.featuredCsrId);
      if (explicit) return explicit;
    }
    return programs.find((p) => p.isFeatured) || null;
  }, [programs, settings.featuredCsrId]);

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return programs.filter((p) => {
      if (category !== 'ALL' && p.kategori !== category) return false;
      if (year !== 'ALL' && String(p.tahun) !== year) return false;
      if (location !== 'ALL' && (p.lokasi || '').trim() !== location) return false;
      if (partner !== 'ALL' && (p.mitraPelaksana || '').trim() !== partner) return false;
      if (mediaType === 'VIDEO' && !hasCsrVideo(p)) return false;
      if (mediaType === 'PHOTO') {
        const hasPhoto = getOrderedCsrMedia(p).some((m) => m.type === 'image') || Boolean(p.coverImageUrl);
        if (!hasPhoto) return false;
      }
      if (q) {
        const haystack = [
          p.judul,
          p.ringkasan,
          p.deskripsi,
          p.lokasi,
          p.mitraPelaksana,
          p.penerimaManfaat,
          p.kategori,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [programs, search, category, year, location, partner, mediaType]);

  const hasActiveFilter =
    search.trim().length > 0 ||
    category !== 'ALL' ||
    year !== 'ALL' ||
    location !== 'ALL' ||
    partner !== 'ALL' ||
    mediaType !== 'ALL';

  const resetFilters = () => {
    setSearch('');
    setCategory('ALL');
    setYear('ALL');
    setLocation('ALL');
    setPartner('ALL');
    setMediaType('ALL');
  };

  const handleOpenProgram = (program: CsrProgram) => {
    setActiveProgram(program);
    onSelectSlug?.(program.slug);
  };

  const handleCloseProgram = () => {
    setActiveProgram(null);
    onSelectSlug?.('gallery');
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <div className="min-h-screen bg-[#F4F8FC] dark:bg-[#071120] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0B172A]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#173B65] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft size={15} />
              <span className="hidden sm:inline">Beranda</span>
            </button>
            <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 hidden sm:inline-block" />
            <div className="hidden sm:block">
              <SimapLogo />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={onOpenPortal}
              className="px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
            >
              Masuk Portal
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Hero */}
      <section className="relative bg-gradient-to-br from-[#0F2A4A] via-[#173B65] to-[#0072BC] text-white overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-[#72C8F1]/20 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute left-1/3 -bottom-24 w-80 h-80 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-6">
          <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#F9D423]">
            <HeartHandshake size={14} />
            <span>CSR / TJSL Gallery</span>
            <span className="text-white/40">·</span>
            <span className="text-sky-200">PT PLN Nusantara Power UP Kapuas</span>
          </div>
          <div className="max-w-3xl space-y-3">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
              Corporate Social Responsibility
            </h1>
            <p className="text-base sm:text-xl font-semibold text-sky-100">
              Bersama Membangun Negeri, Menghadirkan Energi untuk Masyarakat dan Lingkungan.
            </p>
            <p className="text-sm text-sky-100/80 leading-relaxed max-w-2xl">
              Energi untuk Negeri, Manfaat untuk Masyarakat. Telusuri dokumentasi foto, video, dan
              capaian program sosial, pendidikan, lingkungan, serta pemberdayaan UMK di wilayah
              kerja UP Kapuas.
            </p>
          </div>

          {!loading && settings.showStatistics && programs.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 max-w-4xl">
              <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                  <Layers size={12} /> Total Program
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-1">{stats.totalPrograms}</p>
              </div>
              <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                  <Users size={12} /> Penerima Manfaat
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-1">
                  {stats.hasBeneficiariesData
                    ? stats.totalBeneficiaries.toLocaleString('id-ID')
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                  <ImageIcon size={12} /> Dokumentasi Media
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-1">
                  {stats.totalPhotos + stats.totalVideos}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                  <Wallet size={12} /> Realisasi Anggaran
                </p>
                <p className="text-xl sm:text-2xl font-extrabold tabular-nums mt-1">
                  {stats.hasBudgetData ? formatRupiahCompact(stats.totalBudgetRealized) : '—'}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Featured Program Spotlight */}
        {!loading && featuredProgram && !hasActiveFilter && (
          <motion.article
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => handleOpenProgram(featuredProgram)}
            className="group cursor-pointer rounded-3xl overflow-hidden bg-white dark:bg-[#0E1B30] border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 hover:border-[#0072BC]/45 hover:shadow-xl transition-all"
          >
            <div className="lg:col-span-7 relative aspect-[16/9] lg:aspect-auto lg:min-h-[320px] bg-slate-900 overflow-hidden">
              {getCsrCoverImage(featuredProgram) ? (
                <StoredImage
                  src={getCsrCoverImage(featuredProgram)}
                  alt={featuredProgram.coverAltText || featuredProgram.judul}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#173B65] text-white/40">
                  <HeartHandshake size={48} />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#06101E]/75 via-transparent to-transparent" />
              <span className="absolute bottom-4 left-5 inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#F9D423]">
                <Sparkles size={13} /> Program Unggulan
              </span>
            </div>
            <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                <span className={`font-bold uppercase tracking-wider text-[11px] ${CSR_CATEGORY_META[featuredProgram.kategori]?.textClass || ''}`}>
                  {featuredProgram.kategori}
                </span>
                <span>·</span>
                <span>{formatDate(featuredProgram.tanggalKegiatan)}</span>
              </div>
              <h2 className="text-2xl font-extrabold text-[#173B65] dark:text-white tracking-tight leading-snug group-hover:text-[#0072BC] dark:group-hover:text-[#72C8F1] transition-colors">
                {featuredProgram.judul}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                {featuredProgram.ringkasan || featuredProgram.deskripsi}
              </p>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5 pt-1">
                <MapPin size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
                {featuredProgram.lokasi}
              </p>
            </div>
          </motion.article>
        )}

        {/* Filter Bar */}
        <div className="rounded-2xl bg-white dark:bg-[#0E1B30] border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari program, lokasi, penerima manfaat, atau mitra pelaksana..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#081322] border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-[#0072BC]/40"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                aria-label="Filter tahun"
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#081322] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                <option value="ALL">Semua Tahun</option>
                {stats.availableYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>

              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                aria-label="Filter lokasi"
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#081322] border border-slate-200 dark:border-slate-700 text-xs font-semibold max-w-[190px]"
              >
                <option value="ALL">Semua Lokasi</option>
                {stats.availableLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>

              <select
                value={partner}
                onChange={(e) => setPartner(e.target.value)}
                aria-label="Filter mitra pelaksana"
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#081322] border border-slate-200 dark:border-slate-700 text-xs font-semibold max-w-[200px]"
              >
                <option value="ALL">Semua Mitra</option>
                {stats.availablePartners.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-[#081322]">
                {[
                  { id: 'ALL', label: 'Semua' },
                  { id: 'PHOTO', label: 'Foto' },
                  { id: 'VIDEO', label: 'Video' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMediaType(opt.id as 'ALL' | 'PHOTO' | 'VIDEO')}
                    className={`px-3 py-2 text-xs font-bold transition-colors ${
                      mediaType === opt.id
                        ? 'bg-[#0072BC] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                >
                  <RotateCcw size={13} /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCategory('ALL')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  category === 'ALL'
                    ? 'bg-[#173B65] text-white border-[#173B65] dark:bg-[#0072BC] dark:border-[#0072BC]'
                    : 'bg-white dark:bg-[#081322] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0072BC]/50'
                }`}
              >
                Semua Kategori
              </button>
              {CSR_CATEGORIES.map((cat) => {
                const meta = CSR_CATEGORY_META[cat];
                const isSelected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                      isSelected
                        ? meta.activeBtnClass
                        : 'bg-white dark:bg-[#081322] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0072BC]/50'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              Menampilkan {filteredPrograms.length} dari {programs.length} program
            </p>
          </div>
        </div>

        {/* Masonry Gallery */}
        {loading ? (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5 animate-pulse">
            {[260, 340, 220, 300, 260, 320].map((h, i) => (
              <div
                key={i}
                style={{ height: `${h}px` }}
                className="break-inside-avoid rounded-2xl bg-slate-200/80 dark:bg-slate-800/70"
              />
            ))}
          </div>
        ) : filteredPrograms.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#0E1B30] border border-dashed border-slate-300 dark:border-slate-700 p-14 text-center space-y-3">
            <HeartHandshake size={32} className="mx-auto text-[#0072BC]/60" />
            <h3 className="text-base font-extrabold text-[#173B65] dark:text-white">
              {programs.length === 0
                ? 'Belum Ada Dokumentasi CSR Dipublikasikan'
                : 'Tidak Ada Program yang Sesuai Filter'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {programs.length === 0
                ? 'Dokumentasi CSR/TJSL akan muncul di halaman ini setelah ditinjau, disetujui untuk publikasi, dan diaktifkan oleh administrator SIMAP.'
                : 'Coba ubah kata kunci pencarian atau reset filter kategori, tahun, dan lokasi.'}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold"
              >
                <RotateCcw size={13} /> Reset Filter
              </button>
            )}
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5">
            {filteredPrograms.map((program, idx) => {
              const cover = getCsrCoverImage(program);
              const meta = CSR_CATEGORY_META[program.kategori] || CSR_CATEGORY_META.Lainnya;
              const isVideo = hasCsrVideo(program);
              const media = getOrderedCsrMedia(program);
              const photoCount = media.filter((m) => m.type === 'image').length;
              const videoCount = media.filter((m) => m.type === 'video').length;
              const aspectClass =
                idx % 3 === 0
                  ? 'aspect-[4/3]'
                  : idx % 3 === 1
                  ? 'aspect-[4/5]'
                  : 'aspect-[16/10]';

              return (
                <motion.article
                  key={program.csrId}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.25) }}
                  onClick={() => handleOpenProgram(program)}
                  className="break-inside-avoid group cursor-pointer rounded-2xl overflow-hidden bg-white dark:bg-[#0E1B30] border border-slate-200/80 dark:border-slate-800 hover:border-[#0072BC]/45 hover:shadow-xl transition-all"
                >
                  <div className={`relative ${aspectClass} w-full bg-slate-900 overflow-hidden`}>
                    {cover ? (
                      <StoredImage
                        src={cover}
                        alt={program.coverAltText || program.judul}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        fallback={
                          <div className={`w-full h-full bg-gradient-to-br ${meta.surfaceGradient} bg-[#173B65] flex items-center justify-center text-white/40`}>
                            <HeartHandshake size={32} />
                          </div>
                        }
                      />
                    ) : (
                      <div className={`w-full h-full bg-gradient-to-br ${meta.surfaceGradient} bg-[#173B65] flex items-center justify-center text-white/40`}>
                        <HeartHandshake size={32} />
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />

                    {isVideo && (
                      <div className="absolute top-3 right-3 w-9 h-9 rounded-full bg-[#0072BC]/90 text-white flex items-center justify-center shadow-lg">
                        <Play size={14} className="fill-white ml-0.5" />
                      </div>
                    )}

                    <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] font-semibold text-white">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={11} /> {formatDate(program.tanggalKegiatan)}
                      </span>
                      <span className="tabular-nums opacity-90">
                        {photoCount > 0 ? `${photoCount} foto` : ''}
                        {photoCount > 0 && videoCount > 0 ? ' · ' : ''}
                        {videoCount > 0 ? `${videoCount} video` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-bold">
                      <span className={`uppercase tracking-wider ${meta.textClass}`}>
                        {program.kategori}
                      </span>
                      {program.isFeatured && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-amber-600 dark:text-[#F9D423] inline-flex items-center gap-1">
                            <Sparkles size={11} /> Unggulan
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-[#173B65] dark:text-white tracking-tight leading-snug group-hover:text-[#0072BC] dark:group-hover:text-[#72C8F1] transition-colors">
                      {program.judul}
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                      {program.ringkasan || program.deskripsi}
                    </p>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin size={12} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                        <span className="truncate">{program.lokasi}</span>
                      </span>
                      {typeof program.jumlahPenerimaManfaat === 'number' &&
                        program.jumlahPenerimaManfaat > 0 && (
                          <span className="inline-flex items-center gap-1 font-bold text-[#173B65] dark:text-slate-200 tabular-nums shrink-0">
                            <Users size={12} />
                            {program.jumlahPenerimaManfaat.toLocaleString('id-ID')}
                          </span>
                        )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B172A] py-8 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p className="font-semibold text-[#173B65] dark:text-slate-200">
            PT PLN Nusantara Power Unit Pembangkitan Kapuas · Corporate Social Responsibility Gallery
          </p>
          <p className="italic">
            Together We Empower Communities, Together We Build a Sustainable Future.
          </p>
        </div>
      </footer>

      <CsrDetailModal
        program={activeProgram}
        onClose={handleCloseProgram}
        onBackToGallery={handleCloseProgram}
        backLabel="Kembali ke CSR Gallery"
      />
    </div>
  );
};
