import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Handshake,
  HeartHandshake,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Play,
  Share2,
  Sparkles,
  Target,
  Users,
  Video,
  Wallet,
  X,
  Check,
  Award,
  FileText,
} from 'lucide-react';
import { CsrMediaItem, CsrProgram } from '../../types';
import {
  CSR_CATEGORY_META,
  formatRupiahCompact,
  getCsrCoverImage,
  getOrderedCsrMedia,
  parseCsrVideoUrl,
  updateCsrSeoMeta,
} from '../../lib/csrHelpers';
import { StoredImage, useResolvedFileUrl } from '../common/StoredFileUI';

interface CsrDetailModalProps {
  program: CsrProgram | null;
  initialMediaIndex?: number;
  onClose: () => void;
  onBackToGallery?: () => void;
  backLabel?: string;
}

const CsrStoredVideoPlayer: React.FC<{
  url: string;
  title: string;
  poster?: string | null;
}> = ({ url, title, poster }) => {
  const resolvedVideoUrl = useResolvedFileUrl(url);
  const resolvedPoster = useResolvedFileUrl(poster || null);

  if (!resolvedVideoUrl) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 bg-[#071120] text-slate-300">
        <Loader2 size={28} className="animate-spin text-[#72C8F1]" />
        <p className="text-xs font-semibold">Menyiapkan pemutar video dokumentasi...</p>
      </div>
    );
  }

  return (
    <video
      src={resolvedVideoUrl}
      poster={resolvedPoster || undefined}
      controls
      preload="none"
      playsInline
      aria-label={title}
      className="w-full h-full object-contain bg-black"
    />
  );
};

const CsrMediaStage: React.FC<{ item: CsrMediaItem; programTitle: string }> = ({
  item,
  programTitle,
}) => {
  if (item.type === 'video') {
    const parsed = parseCsrVideoUrl(item.url);

    if (parsed.provider === 'youtube' || parsed.provider === 'vimeo') {
      return (
        <iframe
          src={parsed.embedUrl || ''}
          title={item.altText || `Video ${programTitle}`}
          className="w-full h-full bg-black border-0"
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      );
    }

    if (parsed.provider === 'stored') {
      return (
        <CsrStoredVideoPlayer
          url={parsed.sourceUrl}
          title={item.altText || programTitle}
          poster={item.thumbnailUrl}
        />
      );
    }

    if (parsed.provider === 'direct') {
      return (
        <video
          src={parsed.sourceUrl}
          controls
          preload="none"
          playsInline
          aria-label={item.altText || programTitle}
          className="w-full h-full object-contain bg-black"
        />
      );
    }

    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#071120] text-slate-400 p-6 text-center">
        <Video size={30} />
        <p className="text-xs font-semibold">Format tautan video tidak didukung untuk pemutaran langsung.</p>
      </div>
    );
  }

  return (
    <StoredImage
      src={item.url}
      alt={item.altText || programTitle}
      referrerPolicy="no-referrer"
      className="w-full h-full object-contain bg-[#06101E]"
      fallback={
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400 bg-[#06101E]">
          <ImageIcon size={32} />
          <span className="text-xs font-medium">Gambar tidak dapat dimuat</span>
        </div>
      }
    />
  );
};

export const CsrDetailModal: React.FC<CsrDetailModalProps> = ({
  program,
  initialMediaIndex = 0,
  onClose,
  onBackToGallery,
  backLabel = 'Kembali ke Galeri',
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const mediaList = useMemo(() => (program ? getOrderedCsrMedia(program) : []), [program]);

  useEffect(() => {
    const safeIdx =
      mediaList.length > 0
        ? Math.min(Math.max(0, initialMediaIndex), mediaList.length - 1)
        : 0;
    setActiveIndex(safeIdx);
    setCopied(false);
  }, [program?.csrId, initialMediaIndex, mediaList.length]);

  useEffect(() => {
    if (!program) return;
    const cover = getCsrCoverImage(program);
    updateCsrSeoMeta({
      title: `${program.judul} – CSR Gallery SIMAP UP Kapuas`,
      description: program.ringkasan || program.deskripsi?.slice(0, 155),
      url: `${window.location.origin}${window.location.pathname}?csr=${encodeURIComponent(program.slug)}`,
      image: cover && /^https?:\/\//i.test(cover) ? cover : undefined,
    });
    return () => {
      updateCsrSeoMeta();
    };
  }, [program]);

  useEffect(() => {
    if (!program) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && mediaList.length > 1) {
        setActiveIndex((prev) => (prev + 1) % mediaList.length);
      } else if (e.key === 'ArrowLeft' && mediaList.length > 1) {
        setActiveIndex((prev) => (prev - 1 + mediaList.length) % mediaList.length);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [program, mediaList.length, onClose]);

  const handleCopyShareLink = async () => {
    if (!program) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?csr=${encodeURIComponent(program.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const formattedDate = useMemo(() => {
    if (!program?.tanggalKegiatan) return '-';
    const d = new Date(program.tanggalKegiatan);
    if (Number.isNaN(d.getTime())) return program.tanggalKegiatan;
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [program?.tanggalKegiatan]);

  const currentMedia = mediaList[activeIndex] || null;
  const catMeta = program ? CSR_CATEGORY_META[program.kategori] || CSR_CATEGORY_META.Lainnya : null;

  const detailBlocks = useMemo(() => {
    if (!program) return [];
    const blocks: Array<{ label: string; value: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [];
    if (program.latarBelakang) {
      blocks.push({ label: 'Latar Belakang', value: program.latarBelakang, icon: FileText });
    }
    if (program.tujuanProgram) {
      blocks.push({ label: 'Tujuan Program', value: program.tujuanProgram, icon: Target });
    }
    if (program.bentukBantuan) {
      blocks.push({ label: 'Bentuk Bantuan', value: program.bentukBantuan, icon: Layers });
    }
    if (program.hasilKegiatan) {
      blocks.push({ label: 'Hasil / Manfaat Kegiatan', value: program.hasilKegiatan, icon: Award });
    }
    return blocks;
  }, [program]);

  return (
    <AnimatePresence>
      {program && (
        <motion.div
          key="csr-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-[#050C17]/82 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 lg:p-6 overflow-y-auto"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="csr-detail-title"
        >
          <motion.div
            key={program.csrId}
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl max-h-[94vh] bg-white dark:bg-[#0D1A2D] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-700/70 flex flex-col overflow-hidden"
          >
            {/* Sticky Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-white/95 dark:bg-[#0D1A2D]/95 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onBackToGallery || onClose}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:text-[#173B65] dark:hover:text-white transition-colors shrink-0"
                >
                  <ArrowLeft size={15} />
                  <span className="hidden sm:inline">{backLabel}</span>
                </button>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">·</span>
                <span className={`text-[11px] font-bold uppercase tracking-wider truncate ${catMeta?.textClass || ''}`}>
                  {program.kategori}
                </span>
                {program.isFeatured && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-[#F9D423]">
                      <Sparkles size={12} /> Unggulan
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#0072BC] hover:text-[#0072BC] dark:hover:text-[#72C8F1] transition-colors"
                >
                  {copied ? <Check size={13} className="text-emerald-600" /> : <Share2 size={13} />}
                  <span className="hidden sm:inline">{copied ? 'Tautan Disalin' : 'Bagikan'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup detail CSR"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto">
              {/* Lightbox Media Stage */}
              <div className="bg-[#06101E] relative">
                <div className="relative aspect-[16/9] max-h-[56vh] w-full flex items-center justify-center overflow-hidden">
                  {currentMedia ? (
                    <CsrMediaStage item={currentMedia} programTitle={program.judul} />
                  ) : (
                    <div
                      className={`w-full h-full flex flex-col items-center justify-center gap-3 text-slate-300 bg-gradient-to-br ${catMeta?.surfaceGradient || ''}`}
                    >
                      <HeartHandshake size={42} className="opacity-70" />
                      <p className="text-xs font-semibold opacity-80">Belum ada media dokumentasi terlampir.</p>
                    </div>
                  )}

                  {mediaList.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveIndex((prev) => (prev - 1 + mediaList.length) % mediaList.length)}
                        aria-label="Media sebelumnya"
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 flex items-center justify-center transition-colors backdrop-blur-xs"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveIndex((prev) => (prev + 1) % mediaList.length)}
                        aria-label="Media berikutnya"
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 flex items-center justify-center transition-colors backdrop-blur-xs"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}

                  {mediaList.length > 0 && (
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-black/60 text-white text-[11px] font-bold tabular-nums backdrop-blur-xs">
                      {activeIndex + 1} / {mediaList.length}
                    </div>
                  )}
                </div>

                {/* Caption & Thumbnails */}
                {(currentMedia?.caption || mediaList.length > 1) && (
                  <div className="px-4 sm:px-6 py-3 bg-[#091526] border-t border-white/10 space-y-3">
                    {currentMedia?.caption && (
                      <p className="text-xs text-slate-300 leading-relaxed flex items-center gap-2">
                        {currentMedia.type === 'video' ? (
                          <Video size={13} className="text-[#F9D423] shrink-0" />
                        ) : (
                          <ImageIcon size={13} className="text-[#72C8F1] shrink-0" />
                        )}
                        <span>{currentMedia.caption}</span>
                      </p>
                    )}

                    {mediaList.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {mediaList.map((m, idx) => {
                          const isCurrent = idx === activeIndex;
                          const parsedVid = m.type === 'video' ? parseCsrVideoUrl(m.url) : null;
                          const thumbSrc =
                            m.type === 'image'
                              ? m.url
                              : m.thumbnailUrl || parsedVid?.thumbnailUrl || null;
                          return (
                            <button
                              key={m.id || idx}
                              type="button"
                              onClick={() => setActiveIndex(idx)}
                              aria-label={`Tampilkan media ${idx + 1}`}
                              className={`relative w-16 h-11 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                                isCurrent
                                  ? 'border-[#F9D423] opacity-100'
                                  : 'border-transparent opacity-60 hover:opacity-100'
                              }`}
                            >
                              {thumbSrc ? (
                                <StoredImage
                                  src={thumbSrc}
                                  alt={m.altText || `Thumbnail ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                  fallback={
                                    <div className="w-full h-full bg-slate-800 flex items-center justify-center text-slate-400">
                                      {m.type === 'video' ? <Play size={14} /> : <ImageIcon size={14} />}
                                    </div>
                                  }
                                />
                              ) : (
                                <div className="w-full h-full bg-slate-800 flex items-center justify-center text-[#F9D423]">
                                  <Play size={14} />
                                </div>
                              )}
                              {m.type === 'video' && (
                                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                  <Play size={12} className="text-white fill-white" />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Program Details Body */}
              <div className="p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Main Story */}
                <div className="lg:col-span-8 space-y-6">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
                        {formattedDate}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
                        {program.lokasi}
                      </span>
                      {program.tahun && (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">Tahun {program.tahun}</span>
                        </>
                      )}
                    </div>

                    <h2
                      id="csr-detail-title"
                      className="text-2xl sm:text-3xl font-extrabold text-[#173B65] dark:text-white tracking-tight leading-tight"
                    >
                      {program.judul}
                    </h2>

                    {program.ringkasan && (
                      <p className="text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                        {program.ringkasan}
                      </p>
                    )}
                  </div>

                  <div className="h-px bg-slate-200 dark:bg-slate-800" />

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#0072BC] dark:text-[#72C8F1]">
                      Deskripsi Kegiatan
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {program.deskripsi}
                    </p>
                  </div>

                  {detailBlocks.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      {detailBlocks.map((block) => {
                        const BlockIcon = block.icon;
                        return (
                          <div
                            key={block.label}
                            className="p-4 rounded-xl bg-slate-50 dark:bg-[#11223B]/65 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                          >
                            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#173B65] dark:text-[#72C8F1]">
                              <BlockIcon size={13} />
                              <span>{block.label}</span>
                            </div>
                            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                              {block.value}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Metadata Sidebar */}
                <aside className="lg:col-span-4 space-y-4">
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#101F35] p-5 space-y-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#173B65] dark:text-slate-100">
                      Informasi Program
                    </h3>

                    <dl className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                      <div className="py-2.5 flex items-start justify-between gap-3">
                        <dt className="text-slate-500 dark:text-slate-400">Kategori</dt>
                        <dd className={`font-bold text-right ${catMeta?.textClass || ''}`}>
                          {program.kategori}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-start justify-between gap-3">
                        <dt className="text-slate-500 dark:text-slate-400">Tanggal</dt>
                        <dd className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                          {formattedDate}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-start justify-between gap-3">
                        <dt className="text-slate-500 dark:text-slate-400">Lokasi</dt>
                        <dd className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                          {program.lokasi}
                        </dd>
                      </div>
                      {program.penerimaManfaat && (
                        <div className="py-2.5 flex items-start justify-between gap-3">
                          <dt className="text-slate-500 dark:text-slate-400">Penerima Manfaat</dt>
                          <dd className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                            {program.penerimaManfaat}
                          </dd>
                        </div>
                      )}
                      {typeof program.jumlahPenerimaManfaat === 'number' &&
                        program.jumlahPenerimaManfaat > 0 && (
                          <div className="py-2.5 flex items-start justify-between gap-3">
                            <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Users size={12} /> Jumlah Penerima
                            </dt>
                            <dd className="font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums text-right">
                              {program.jumlahPenerimaManfaat.toLocaleString('id-ID')}
                            </dd>
                          </div>
                        )}
                      {typeof program.anggaranTerealisasi === 'number' &&
                        program.anggaranTerealisasi > 0 && (
                          <div className="py-2.5 flex items-start justify-between gap-3">
                            <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Wallet size={12} /> Realisasi Anggaran
                            </dt>
                            <dd className="font-extrabold text-[#173B65] dark:text-white tabular-nums text-right">
                              {formatRupiahCompact(program.anggaranTerealisasi)}
                            </dd>
                          </div>
                        )}
                      {program.mitraPelaksana && (
                        <div className="py-2.5 flex items-start justify-between gap-3">
                          <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Handshake size={12} /> Mitra Pelaksana
                          </dt>
                          <dd className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                            {program.mitraPelaksana}
                          </dd>
                        </div>
                      )}
                      <div className="py-2.5 flex items-start justify-between gap-3">
                        <dt className="text-slate-500 dark:text-slate-400">Dokumentasi</dt>
                        <dd className="font-semibold text-slate-800 dark:text-slate-200 text-right tabular-nums">
                          {mediaList.filter((m) => m.type === 'image').length} Foto ·{' '}
                          {mediaList.filter((m) => m.type === 'video').length} Video
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {program.videoUrl &&
                    parseCsrVideoUrl(program.videoUrl).provider !== 'stored' &&
                    /^https?:\/\//i.test(program.videoUrl) && (
                      <a
                        href={program.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
                      >
                        <ExternalLink size={14} />
                        Buka Sumber Video Resmi
                      </a>
                    )}

                  <div className="rounded-xl bg-[#173B65] text-white p-4 space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#F9D423]">
                      PT PLN Nusantara Power UP Kapuas
                    </p>
                    <p className="text-xs font-semibold leading-snug text-slate-100">
                      Energi untuk Negeri, Manfaat untuk Masyarakat.
                    </p>
                  </div>
                </aside>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
