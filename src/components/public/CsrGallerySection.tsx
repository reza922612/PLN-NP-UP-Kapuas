import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  HeartHandshake,
  Image as ImageIcon,
  Layers,
  Leaf,
  MapPin,
  Play,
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
} from '../../lib/csrHelpers';
import { usePublicCsrGallery } from '../../hooks/useCsrGallery';
import { StoredImage } from '../common/StoredFileUI';
import { CsrDetailModal } from './CsrDetailModal';

interface CsrGallerySectionProps {
  onOpenFullGallery: (slug?: string) => void;
}

function useCountUp(target: number, enabled: boolean, durationMs = 900) {
  const [value, setValue] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || target <= 0) {
      setValue(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, enabled, durationMs]);

  return value;
}

const ImpactStatCard: React.FC<{
  label: string;
  value: number;
  suffix?: string;
  displayText?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  accentClass: string;
  active: boolean;
}> = ({ label, value, suffix = '', displayText, icon: Icon, accentClass, active }) => {
  const animated = useCountUp(value, active && !displayText);

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1B30] border border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3">
      <div className="space-y-1 min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="text-2xl sm:text-[26px] font-extrabold text-[#173B65] dark:text-white tabular-nums tracking-tight leading-none">
          {displayText ? displayText : `${animated.toLocaleString('id-ID')}${suffix}`}
        </p>
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accentClass}`}>
        <Icon size={19} />
      </div>
    </div>
  );
};

export const CsrGallerySection: React.FC<CsrGallerySectionProps> = ({
  onOpenFullGallery,
}) => {
  const { programs, settings, loading } = usePublicCsrGallery();
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | CsrCategory>('ALL');
  const [activeProgram, setActiveProgram] = useState<CsrProgram | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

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
    const base =
      selectedCategory === 'ALL'
        ? programs
        : programs.filter((p) => p.kategori === selectedCategory);
    return base.slice(0, settings.landingLimit || 6);
  }, [programs, selectedCategory, settings.landingLimit]);

  const formatDateShort = (dateStr?: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <section
      id="csr-gallery"
      ref={sectionRef}
      className="relative py-20 lg:py-24 bg-[#F4F8FC] dark:bg-[#091322] border-y border-slate-200/70 dark:border-slate-800/80 overflow-hidden"
    >
      {/* Subtle architectural accent backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[#0072BC]/8 dark:bg-[#0072BC]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-emerald-500/8 dark:bg-emerald-500/10 blur-3xl"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0072BC] dark:text-[#72C8F1]">
              <HeartHandshake size={14} />
              <span>Tanggung Jawab Sosial & Lingkungan</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-emerald-700 dark:text-emerald-400">PLN NP UP Kapuas</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[#173B65] dark:text-white tracking-tight leading-[1.1]">
              CORPORATE SOCIAL{' '}
              <span className="text-[#0072BC] dark:text-[#72C8F1]">RESPONSIBILITY</span>
            </h2>

            <p className="text-base sm:text-lg font-semibold text-[#173B65]/85 dark:text-slate-200 leading-snug">
              Bersama Membangun Negeri, Menghadirkan Energi untuk Masyarakat dan Lingkungan.
            </p>

            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              Melalui berbagai program Tanggung Jawab Sosial dan Lingkungan, PT PLN Nusantara Power
              UP Kapuas berkomitmen menghadirkan manfaat berkelanjutan bagi masyarakat, mendukung
              pendidikan, meningkatkan kesejahteraan, serta menjaga kelestarian lingkungan.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenFullGallery()}
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs sm:text-sm font-bold shadow-lg shadow-[#0072BC]/20 transition-all group"
            >
              <span>Jelajahi Seluruh Program CSR</span>
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
            </button>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Energi untuk Negeri, Manfaat untuk Masyarakat.
            </p>
          </div>
        </div>

        {/* Real DB Impact Highlights */}
        {!loading && settings.showStatistics && programs.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <ImpactStatCard
              label="Program CSR Dipublikasikan"
              value={stats.totalPrograms}
              icon={Layers}
              accentClass="bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]"
              active={inView}
            />
            {stats.hasBeneficiariesData ? (
              <ImpactStatCard
                label="Total Penerima Manfaat"
                value={stats.totalBeneficiaries}
                icon={Users}
                accentClass="bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300"
                active={inView}
              />
            ) : (
              <ImpactStatCard
                label="Program Lingkungan & Sosial"
                value={stats.byCategory.Lingkungan + stats.byCategory.Sosial}
                icon={Leaf}
                accentClass="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400"
                active={inView}
              />
            )}
            <ImpactStatCard
              label="Dokumentasi Foto"
              value={stats.totalPhotos}
              icon={ImageIcon}
              accentClass="bg-amber-50 dark:bg-[#F9D423]/15 text-amber-700 dark:text-[#F9D423]"
              active={inView}
            />
            {stats.hasBudgetData ? (
              <ImpactStatCard
                label="Realisasi Anggaran CSR"
                value={0}
                displayText={formatRupiahCompact(stats.totalBudgetRealized)}
                icon={Wallet}
                accentClass="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400"
                active={inView}
              />
            ) : (
              <ImpactStatCard
                label="Dokumentasi Video"
                value={stats.totalVideos}
                icon={Video}
                accentClass="bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200"
                active={inView}
              />
            )}
          </div>
        )}

        {/* Featured CSR Spotlight (only shown when explicitly featured in DB) */}
        {!loading && featuredProgram && selectedCategory === 'ALL' && (
          <motion.article
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4 }}
            onClick={() => setActiveProgram(featuredProgram)}
            className="group cursor-pointer rounded-3xl overflow-hidden bg-white dark:bg-[#0E1B30] border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 shadow-sm hover:shadow-xl hover:border-[#0072BC]/40 transition-all"
          >
            <div className="lg:col-span-7 relative aspect-[16/10] lg:aspect-auto lg:min-h-[340px] bg-slate-900 overflow-hidden">
              {getCsrCoverImage(featuredProgram) ? (
                <StoredImage
                  src={getCsrCoverImage(featuredProgram)}
                  alt={featuredProgram.coverAltText || featuredProgram.judul}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  fallback={
                    <div className="w-full h-full flex items-center justify-center bg-[#173B65] text-white/50">
                      <HeartHandshake size={48} />
                    </div>
                  }
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#173B65] to-[#0072BC] text-white/60">
                  <HeartHandshake size={48} />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#071120]/70 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-white text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-[#F9D423] font-extrabold uppercase tracking-wider text-[11px]">
                  <Sparkles size={13} /> Program CSR Unggulan
                </span>
                {hasCsrVideo(featuredProgram) && (
                  <span className="inline-flex items-center gap-1.5 bg-black/55 backdrop-blur-xs px-2.5 py-1 rounded-lg">
                    <Play size={12} className="fill-white" /> Video
                  </span>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span
                    className={`font-bold uppercase tracking-wider text-[11px] ${
                      CSR_CATEGORY_META[featuredProgram.kategori]?.textClass || ''
                    }`}
                  >
                    {featuredProgram.kategori}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={12} /> {formatDateShort(featuredProgram.tanggalKegiatan)}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} /> {featuredProgram.lokasi}
                  </span>
                </div>

                <h3 className="text-xl sm:text-2xl font-extrabold text-[#173B65] dark:text-white tracking-tight leading-snug group-hover:text-[#0072BC] dark:group-hover:text-[#72C8F1] transition-colors">
                  {featuredProgram.judul}
                </h3>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                  {featuredProgram.ringkasan || featuredProgram.deskripsi}
                </p>

                {featuredProgram.penerimaManfaat && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      Penerima Manfaat:
                    </span>{' '}
                    {featuredProgram.penerimaManfaat}
                    {typeof featuredProgram.jumlahPenerimaManfaat === 'number' &&
                      featuredProgram.jumlahPenerimaManfaat > 0 && (
                        <span className="font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {' '}
                          ({featuredProgram.jumlahPenerimaManfaat.toLocaleString('id-ID')})
                        </span>
                      )}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-200/70 dark:border-slate-800">
                <span className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] inline-flex items-center gap-1.5 group-hover:gap-2.5 transition-all">
                  Lihat Dokumentasi Lengkap <ArrowRight size={14} />
                </span>
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  {getOrderedCsrMedia(featuredProgram).length} Media
                </span>
              </div>
            </div>
          </motion.article>
        )}

        {/* Dynamic Category Filter */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter kategori CSR">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'ALL'}
              onClick={() => setSelectedCategory('ALL')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                selectedCategory === 'ALL'
                  ? 'bg-[#173B65] text-white border-[#173B65] dark:bg-[#0072BC] dark:border-[#0072BC]'
                  : 'bg-white dark:bg-[#0E1B30] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/50'
              }`}
            >
              Semua Kegiatan
            </button>
            {CSR_CATEGORIES.map((category) => {
              const meta = CSR_CATEGORY_META[category];
              const isSelected = selectedCategory === category;
              const count = stats.byCategory[category] || 0;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                    isSelected
                      ? meta.activeBtnClass
                      : 'bg-white dark:bg-[#0E1B30] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/50'
                  }`}
                >
                  <span>{meta.shortLabel}</span>
                  {count > 0 && (
                    <span
                      className={`text-[10px] tabular-nums ${
                        isSelected ? 'opacity-85' : 'text-slate-400'
                      }`}
                    >
                      ({count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Modern Corporate Impact Bento Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`rounded-2xl bg-slate-200/80 dark:bg-slate-800/70 ${
                  i === 0 ? 'md:col-span-2 aspect-[16/9]' : 'aspect-[4/3]'
                }`}
              />
            ))}
          </div>
        ) : filteredPrograms.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#0E1B30] border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center mx-auto">
              <HeartHandshake size={24} />
            </div>
            <h3 className="text-base font-extrabold text-[#173B65] dark:text-white">
              {selectedCategory === 'ALL'
                ? 'Dokumentasi CSR Belum Tersedia'
                : `Belum Ada Kegiatan Kategori ${selectedCategory}`}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {selectedCategory === 'ALL'
                ? 'Dokumentasi kegiatan Corporate Social Responsibility (CSR/TJSL) PT PLN Nusantara Power UP Kapuas akan ditampilkan setelah dipublikasikan oleh administrator melalui portal SIMAP.'
                : 'Silakan pilih kategori lainnya untuk menelusuri dokumentasi kegiatan CSR yang telah dipublikasikan.'}
            </p>
            {selectedCategory !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline pt-1"
              >
                Tampilkan Semua Kegiatan
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5 auto-rows-[250px] sm:auto-rows-[270px]">
            {filteredPrograms.map((program, idx) => {
              const coverUrl = getCsrCoverImage(program);
              const meta = CSR_CATEGORY_META[program.kategori] || CSR_CATEGORY_META.Lainnya;
              const isVideoCard = hasCsrVideo(program);
              const mediaCount = getOrderedCsrMedia(program).length;

              // Dynamic Bento layout spans
              const spanClass =
                filteredPrograms.length === 1
                  ? 'lg:col-span-12 md:col-span-2 lg:row-span-2'
                  : idx === 0
                  ? 'lg:col-span-7 md:col-span-2 lg:row-span-2'
                  : idx === 1
                  ? 'lg:col-span-5 md:col-span-1 lg:row-span-1'
                  : idx === 2
                  ? 'lg:col-span-5 md:col-span-1 lg:row-span-1'
                  : 'lg:col-span-4 md:col-span-1 lg:row-span-1';

              return (
                <motion.article
                  key={program.csrId}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.35, delay: Math.min(idx * 0.05, 0.25) }}
                  onClick={() => setActiveProgram(program)}
                  className={`group relative cursor-pointer rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/50 dark:border-slate-800 shadow-sm hover:shadow-xl transition-all ${spanClass}`}
                >
                  {coverUrl ? (
                    <StoredImage
                      src={coverUrl}
                      alt={program.coverAltText || program.judul}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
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

                  {/* Measured Dark Scrim for High Readability */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050C18]/92 via-[#050C18]/38 to-black/10 group-hover:via-[#050C18]/48 transition-colors" />

                  {/* Top corner subtle indicators */}
                  <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2 text-white">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#F9D423] drop-shadow-xs">
                      {program.kategori}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] font-semibold">
                      {isVideoCard && (
                        <span className="w-8 h-8 rounded-full bg-[#0072BC]/90 text-white flex items-center justify-center shadow-lg">
                          <Play size={13} className="fill-white ml-0.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom Text Content */}
                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-200/90">
                      <span>{formatDateShort(program.tanggalKegiatan)}</span>
                      <span>·</span>
                      <span className="truncate max-w-[200px]">{program.lokasi}</span>
                      {mediaCount > 0 && (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">{mediaCount} media</span>
                        </>
                      )}
                    </div>

                    <h3
                      className={`font-extrabold text-white tracking-tight leading-snug line-clamp-2 ${
                        idx === 0 ? 'text-xl sm:text-2xl lg:text-[26px]' : 'text-base sm:text-lg'
                      }`}
                    >
                      {program.judul}
                    </h3>

                    <p
                      className={`text-slate-200/90 text-xs sm:text-[13px] leading-relaxed ${
                        idx === 0 ? 'line-clamp-2 max-w-2xl' : 'line-clamp-1'
                      }`}
                    >
                      {program.ringkasan}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        {/* Bottom Tagline Strip */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs italic font-medium text-slate-500 dark:text-slate-400">
            “Together We Empower Communities, Together We Build a Sustainable Future.”
          </p>
          <button
            type="button"
            onClick={() => onOpenFullGallery()}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] hover:text-[#173B65] dark:hover:text-white transition-colors self-start sm:self-auto"
          >
            Buka Halaman CSR Gallery <ArrowRight size={14} />
          </button>
        </div>
      </div>

      <CsrDetailModal
        program={activeProgram}
        onClose={() => setActiveProgram(null)}
        onBackToGallery={() => setActiveProgram(null)}
        backLabel="Tutup"
      />
    </section>
  );
};
