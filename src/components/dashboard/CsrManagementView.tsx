import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  HeartHandshake,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Video,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  CSR_CATEGORIES,
  CsrCategory,
  CsrMediaItem,
  CsrProgram,
  CsrPublishStatus,
} from '../../types';
import {
  CSR_CATEGORY_META,
  CSR_MAX_MEDIA_ITEMS,
  CSR_STATUS_LABELS,
  downloadCsrBackupJson,
  getCsrCoverImage,
  parseCsrVideoUrl,
  validateCsrMediaFile,
} from '../../lib/csrHelpers';
import { uploadFileSmart } from '../../lib/fileStorage';
import { CsrProgramInput, useAdminCsrGallery } from '../../hooks/useCsrGallery';
import { useAuth } from '../../context/AuthContext';
import {
  CardGridSkeleton,
  ConfirmDialog,
  EmptyState,
  MetricCard,
  PageHeader,
  SectionCard,
} from '../common/DashboardUI';
import { StoredImage } from '../common/StoredFileUI';
import { CsrDetailModal } from '../public/CsrDetailModal';

interface CsrFormState {
  judul: string;
  kategori: CsrCategory;
  tanggalKegiatan: string;
  lokasi: string;
  ringkasan: string;
  deskripsi: string;
  latarBelakang: string;
  tujuanProgram: string;
  penerimaManfaat: string;
  jumlahPenerimaManfaat: string;
  anggaranTerealisasi: string;
  bentukBantuan: string;
  hasilKegiatan: string;
  mitraPelaksana: string;
  videoUrl: string;
  mediaItems: CsrMediaItem[];
  consentApproved: boolean;
  status: CsrPublishStatus;
  isFeatured: boolean;
  sortOrder: string;
}

const createEmptyForm = (nextOrder = 0): CsrFormState => ({
  judul: '',
  kategori: 'Sosial',
  tanggalKegiatan: new Date().toISOString().slice(0, 10),
  lokasi: '',
  ringkasan: '',
  deskripsi: '',
  latarBelakang: '',
  tujuanProgram: '',
  penerimaManfaat: '',
  jumlahPenerimaManfaat: '',
  anggaranTerealisasi: '',
  bentukBantuan: '',
  hasilKegiatan: '',
  mitraPelaksana: '',
  videoUrl: '',
  mediaItems: [],
  consentApproved: false,
  status: 'draft',
  isFeatured: false,
  sortOrder: String(nextOrder),
});

const programToForm = (p: CsrProgram): CsrFormState => ({
  judul: p.judul || '',
  kategori: p.kategori || 'Sosial',
  tanggalKegiatan: p.tanggalKegiatan || new Date().toISOString().slice(0, 10),
  lokasi: p.lokasi || '',
  ringkasan: p.ringkasan || '',
  deskripsi: p.deskripsi || '',
  latarBelakang: p.latarBelakang || '',
  tujuanProgram: p.tujuanProgram || '',
  penerimaManfaat: p.penerimaManfaat || '',
  jumlahPenerimaManfaat:
    typeof p.jumlahPenerimaManfaat === 'number' ? String(p.jumlahPenerimaManfaat) : '',
  anggaranTerealisasi:
    typeof p.anggaranTerealisasi === 'number' ? String(p.anggaranTerealisasi) : '',
  bentukBantuan: p.bentukBantuan || '',
  hasilKegiatan: p.hasilKegiatan || '',
  mitraPelaksana: p.mitraPelaksana || '',
  videoUrl: p.videoUrl || '',
  mediaItems: [...(p.mediaItems || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  consentApproved: Boolean(p.consentApproved),
  status: p.status || 'draft',
  isFeatured: Boolean(p.isFeatured),
  sortOrder: String(p.sortOrder ?? 0),
});

export const CsrManagementView: React.FC = () => {
  const { profile } = useAuth();
  const canManage = profile?.role === 'admin' || profile?.role === 'super_admin';
  const { programs, settings, loading, saveProgram, deleteProgram, saveSettings } =
    useAdminCsrGallery(true);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<'ALL' | CsrCategory>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | CsrPublishStatus>('ALL');

  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [settingLimit, setSettingLimit] = useState(settings.landingLimit);
  const [settingFeaturedId, setSettingFeaturedId] = useState<string>(settings.featuredCsrId || '');
  const [settingShowStats, setSettingShowStats] = useState(settings.showStatistics);
  const [savingSettings, setSavingSettings] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<CsrProgram | null>(null);
  const [form, setForm] = useState<CsrFormState>(() => createEmptyForm(0));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadLabel, setUploadLabel] = useState('');
  const [videoLinkInput, setVideoLinkInput] = useState('');

  const [previewProgram, setPreviewProgram] = useState<CsrProgram | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CsrProgram | null>(null);
  const [deleting, setDeleting] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSettingLimit(settings.landingLimit);
    setSettingFeaturedId(settings.featuredCsrId || '');
    setSettingShowStats(settings.showStatistics);
  }, [settings]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  };

  const kpis = useMemo(() => {
    return {
      total: programs.length,
      published: programs.filter((p) => p.status === 'published' && p.consentApproved).length,
      draft: programs.filter((p) => p.status === 'draft' || (p.status === 'published' && !p.consentApproved)).length,
      archived: programs.filter((p) => p.status === 'archived').length,
      featured: programs.filter((p) => p.isFeatured).length,
    };
  }, [programs]);

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return programs.filter((p) => {
      if (filterCategory !== 'ALL' && p.kategori !== filterCategory) return false;
      if (filterStatus !== 'ALL' && p.status !== filterStatus) return false;
      if (q) {
        const hay = [p.judul, p.lokasi, p.kategori, p.mitraPelaksana, p.ringkasan]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [programs, search, filterCategory, filterStatus]);

  const openCreateModal = () => {
    setEditingProgram(null);
    setForm(createEmptyForm(programs.length + 1));
    setFormError(null);
    setVideoLinkInput('');
    setModalOpen(true);
  };

  const openEditModal = (program: CsrProgram) => {
    setEditingProgram(program);
    setForm(programToForm(program));
    setFormError(null);
    setVideoLinkInput('');
    setModalOpen(true);
  };

  const handleSaveSettings = async () => {
    if (!canManage) return;
    setSavingSettings(true);
    try {
      await saveSettings({
        landingLimit: settingLimit,
        featuredCsrId: settingFeaturedId || null,
        showStatistics: settingShowStats,
      });
      showToast('success', 'Pengaturan tampilan CSR Gallery berhasil disimpan.');
      setShowSettingsPanel(false);
    } catch {
      showToast('error', 'Gagal menyimpan pengaturan CSR Gallery.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUploadPhotos = async (files: FileList | File[] | null) => {
    const fileArr = files ? Array.from(files) : [];
    if (fileArr.length === 0) return;
    const remainingSlots = CSR_MAX_MEDIA_ITEMS - form.mediaItems.length;
    if (remainingSlots <= 0) {
      setFormError(`Maksimal ${CSR_MAX_MEDIA_ITEMS} media per program CSR.`);
      return;
    }

    const selected = fileArr.slice(0, remainingSlots);
    const errors: string[] = [];
    if (fileArr.length > remainingSlots) {
      errors.push(
        `Hanya ${remainingSlots} berkas pertama yang diproses (batas ${CSR_MAX_MEDIA_ITEMS} media per program).`
      );
    }

    const validFiles: File[] = [];
    for (const file of selected) {
      const validation = validateCsrMediaFile(file, 'image');
      if (!validation.valid) {
        errors.push(`${file.name}: ${validation.error}`);
      } else {
        validFiles.push(file);
      }
    }

    if (validFiles.length === 0) {
      if (errors.length > 0) setFormError(errors.join(' · '));
      if (photoInputRef.current) photoInputRef.current.value = '';
      return;
    }

    setFormError(null);
    setUploading(true);
    setUploadProgress(2);

    const total = validFiles.length;
    const currentJudul = form.judul.trim();
    const progressByIdx = new Array<number>(total).fill(0);
    let completedCount = 0;
    let nextIdx = 0;

    const updateAggregateProgress = (activeName?: string, stage?: 'optimizing' | 'uploading') => {
      const sum = progressByIdx.reduce((acc, v) => acc + v, 0);
      const pct = Math.min(100, Math.round(sum / total));
      setUploadProgress(pct);
      if (total === 1 && activeName) {
        setUploadLabel(
          stage === 'optimizing'
            ? `Mengoptimalkan foto: ${activeName}`
            : `Mengunggah foto: ${activeName}`
        );
      } else {
        setUploadLabel(`Mengunggah foto: ${completedCount}/${total} selesai...`);
      }
    };

    updateAggregateProgress(validFiles[0].name, 'optimizing');

    const uploadWorker = async () => {
      while (nextIdx < total) {
        const idx = nextIdx;
        nextIdx += 1;
        const file = validFiles[idx];
        try {
          const url = await uploadFileSmart({
            file,
            fileName: file.name,
            storagePath: 'csr_gallery/images',
            category: 'publication_media',
            label: file.name,
            onProgress: (pct, stage) => {
              progressByIdx[idx] = pct;
              updateAggregateProgress(file.name, stage);
            },
          });
          progressByIdx[idx] = 100;
          completedCount += 1;
          updateAggregateProgress(file.name);

          const newItem: CsrMediaItem = {
            id: `img_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
            type: 'image',
            url,
            fileName: file.name,
            thumbnailUrl: null,
            altText: currentJudul || file.name.replace(/\.[^.]+$/, ''),
            caption: '',
            order: 0,
            isCover: false,
          };

          // Assign cover atomically to avoid race conditions across concurrent uploads
          setForm((prev) => {
            const hasCover = prev.mediaItems.some((m) => m.type === 'image' && m.isCover);
            const itemToAdd = hasCover ? newItem : { ...newItem, isCover: true };
            const next = [...prev.mediaItems, itemToAdd];
            return {
              ...prev,
              mediaItems: next.map((m, mIdx) => ({ ...m, order: mIdx })),
            };
          });
        } catch (err: any) {
          progressByIdx[idx] = 100;
          completedCount += 1;
          updateAggregateProgress(file.name);
          errors.push(`${file.name}: ${err?.message || 'gagal diunggah'}`);
        }
      }
    };

    try {
      const workerCount = Math.min(4, total);
      await Promise.all(Array.from({ length: workerCount }, () => uploadWorker()));
      if (errors.length > 0) {
        setFormError(errors.join(' · '));
      }
    } finally {
      setUploading(false);
      setUploadLabel('');
      setUploadProgress(0);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleUploadVideo = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (form.mediaItems.length >= CSR_MAX_MEDIA_ITEMS) {
      setFormError(`Maksimal ${CSR_MAX_MEDIA_ITEMS} media per program CSR.`);
      return;
    }

    const validation = validateCsrMediaFile(file, 'video');
    if (!validation.valid) {
      setFormError(validation.error || 'Format atau ukuran video tidak sesuai.');
      if (videoInputRef.current) videoInputRef.current.value = '';
      return;
    }

    setFormError(null);
    setUploading(true);
    setUploadLabel(`Mengunggah video: ${file.name}`);
    setUploadProgress(5);
    try {
      const url = await uploadFileSmart({
        file,
        fileName: file.name,
        storagePath: 'csr_gallery/videos',
        category: 'publication_media',
        label: file.name,
        onProgress: (pct) => setUploadProgress(pct),
      });
      const newVideo: CsrMediaItem = {
        id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: 'video',
        url,
        fileName: file.name,
        thumbnailUrl: null,
        altText: form.judul.trim() ? `Video ${form.judul.trim()}` : file.name,
        caption: '',
        order: form.mediaItems.length,
        isCover: false,
      };
      setForm((prev) => ({
        ...prev,
        mediaItems: [...prev.mediaItems, newVideo],
      }));
    } catch (err: any) {
      setFormError(err?.message || 'Gagal mengunggah video dokumentasi.');
    } finally {
      setUploading(false);
      setUploadLabel('');
      setUploadProgress(0);
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  };

  const handleAddVideoLink = () => {
    const trimmed = videoLinkInput.trim();
    if (!trimmed) return;
    const parsed = parseCsrVideoUrl(trimmed);
    if (parsed.provider !== 'youtube' && parsed.provider !== 'vimeo' && parsed.provider !== 'direct') {
      setFormError('Gunakan tautan resmi YouTube, Vimeo, atau file video MP4/WebM HTTPS.');
      return;
    }
    if (form.mediaItems.length >= CSR_MAX_MEDIA_ITEMS) {
      setFormError(`Maksimal ${CSR_MAX_MEDIA_ITEMS} media per program CSR.`);
      return;
    }
    setFormError(null);
    const newVideo: CsrMediaItem = {
      id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: 'video',
      url: trimmed,
      fileName: null,
      thumbnailUrl: parsed.thumbnailUrl,
      altText: form.judul.trim() ? `Video ${form.judul.trim()}` : 'Video dokumentasi CSR',
      caption: '',
      order: form.mediaItems.length,
      isCover: false,
    };
    setForm((prev) => ({
      ...prev,
      videoUrl: prev.videoUrl || trimmed,
      mediaItems: [...prev.mediaItems, newVideo],
    }));
    setVideoLinkInput('');
  };

  const setCoverMedia = (id: string) => {
    setForm((prev) => ({
      ...prev,
      mediaItems: prev.mediaItems.map((m) => ({
        ...m,
        isCover: m.type === 'image' && m.id === id,
      })),
    }));
  };

  const moveMedia = (index: number, direction: -1 | 1) => {
    setForm((prev) => {
      const next = [...prev.mediaItems];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return {
        ...prev,
        mediaItems: next.map((m, i) => ({ ...m, order: i })),
      };
    });
  };

  const removeMedia = (id: string) => {
    setForm((prev) => {
      const remaining = prev.mediaItems.filter((m) => m.id !== id);
      const hasCover = remaining.some((m) => m.type === 'image' && m.isCover);
      if (!hasCover) {
        const firstImgIdx = remaining.findIndex((m) => m.type === 'image');
        if (firstImgIdx >= 0) {
          remaining[firstImgIdx] = { ...remaining[firstImgIdx], isCover: true };
        }
      }
      return {
        ...prev,
        mediaItems: remaining.map((m, i) => ({ ...m, order: i })),
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setFormError(null);

    if (form.judul.trim().length < 3) {
      setFormError('Judul program minimal 3 karakter.');
      return;
    }
    if (!form.tanggalKegiatan) {
      setFormError('Tanggal kegiatan wajib diisi.');
      return;
    }
    if (form.lokasi.trim().length < 2) {
      setFormError('Lokasi kegiatan wajib diisi.');
      return;
    }
    if (form.ringkasan.trim().length < 10) {
      setFormError('Ringkasan singkat minimal 10 karakter.');
      return;
    }
    if (form.deskripsi.trim().length < 15) {
      setFormError('Deskripsi kegiatan minimal 15 karakter.');
      return;
    }
    if (form.status === 'published' && !form.consentApproved) {
      setFormError(
        'Centang persetujuan publikasi (consent) sebelum mempublikasikan program ke Landing Page.'
      );
      return;
    }
    if (form.videoUrl.trim()) {
      const parsed = parseCsrVideoUrl(form.videoUrl.trim());
      if (parsed.provider === 'unsupported') {
        setFormError('Tautan video utama harus berasal dari YouTube, Vimeo, atau URL video HTTPS.');
        return;
      }
    }

    const coverMedia =
      form.mediaItems.find((m) => m.type === 'image' && m.isCover) ||
      form.mediaItems.find((m) => m.type === 'image');

    const payload: CsrProgramInput = {
      csrId: editingProgram?.csrId,
      judul: form.judul.trim(),
      kategori: form.kategori,
      tanggalKegiatan: form.tanggalKegiatan,
      lokasi: form.lokasi.trim(),
      ringkasan: form.ringkasan.trim(),
      deskripsi: form.deskripsi.trim(),
      latarBelakang: form.latarBelakang.trim() || null,
      tujuanProgram: form.tujuanProgram.trim() || null,
      penerimaManfaat: form.penerimaManfaat.trim() || null,
      jumlahPenerimaManfaat: form.jumlahPenerimaManfaat.trim()
        ? Number(form.jumlahPenerimaManfaat)
        : null,
      anggaranTerealisasi: form.anggaranTerealisasi.trim()
        ? Number(form.anggaranTerealisasi)
        : null,
      bentukBantuan: form.bentukBantuan.trim() || null,
      hasilKegiatan: form.hasilKegiatan.trim() || null,
      mitraPelaksana: form.mitraPelaksana.trim() || null,
      coverImageUrl: coverMedia?.url || null,
      coverAltText: coverMedia?.altText || form.judul.trim(),
      videoUrl: form.videoUrl.trim() || null,
      videoThumbnailUrl: form.videoUrl.trim()
        ? parseCsrVideoUrl(form.videoUrl.trim()).thumbnailUrl
        : null,
      mediaItems: form.mediaItems,
      consentApproved: form.consentApproved,
      status: form.status,
      isFeatured: form.isFeatured,
      sortOrder: Number(form.sortOrder) || 0,
    };

    setSaving(true);
    try {
      await saveProgram(payload, editingProgram);
      setModalOpen(false);
      showToast(
        'success',
        editingProgram
          ? 'Program CSR berhasil diperbarui.'
          : 'Program CSR baru berhasil ditambahkan.'
      );
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan program CSR.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFeatured = async (program: CsrProgram) => {
    if (!canManage) return;
    try {
      await saveProgram(
        {
          ...program,
          isFeatured: !program.isFeatured,
        },
        program
      );
      showToast(
        'success',
        !program.isFeatured
          ? 'Program ditandai sebagai CSR Unggulan.'
          : 'Status unggulan dicabut.'
      );
    } catch {
      showToast('error', 'Gagal memperbarui status unggulan.');
    }
  };

  const handleAdjustOrder = async (program: CsrProgram, delta: -1 | 1) => {
    if (!canManage) return;
    try {
      await saveProgram(
        {
          ...program,
          sortOrder: Math.max(0, (program.sortOrder ?? 0) + delta),
        },
        program
      );
    } catch {
      showToast('error', 'Gagal mengubah urutan tampil.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProgram(deleteTarget);
      showToast('success', 'Program CSR berhasil dihapus.');
      setDeleteTarget(null);
    } catch {
      showToast('error', 'Gagal menghapus program CSR.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen CSR Gallery"
        subtitle="Kelola dokumentasi foto, video, persetujuan publikasi (consent), dan urutan tampil galeri TJSL di Landing Page SIMAP."
        icon={HeartHandshake}
        badge={canManage ? 'Admin Control' : 'Mode Lihat'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadCsrBackupJson(programs, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0072BC] transition-colors"
            >
              <Download size={14} /> Backup JSON
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setShowSettingsPanel((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0072BC] transition-colors"
                >
                  <Settings2 size={14} /> Pengaturan Tampil
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-sm transition-colors"
                >
                  <Plus size={15} /> Tambah Program CSR
                </button>
              </>
            )}
          </div>
        }
      />

      {toast && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-xs font-bold border ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
              : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          title="Total Program"
          value={kpis.total}
          icon={HeartHandshake}
          accent="blue"
        />
        <MetricCard
          title="Published Publik"
          value={kpis.published}
          subtitle="Consent Disetujui"
          icon={CheckCircle2}
          accent="emerald"
        />
        <MetricCard
          title="Draft / Pending"
          value={kpis.draft}
          icon={FileCheck2}
          accent="amber"
        />
        <MetricCard
          title="Diarsipkan"
          value={kpis.archived}
          icon={Archive}
          accent="navy"
        />
        <MetricCard
          title="Unggulan"
          value={kpis.featured}
          icon={Sparkles}
          accent="yellow"
        />
      </div>

      {/* Display Settings Drawer */}
      {canManage && showSettingsPanel && (
        <SectionCard
          title="Pengaturan Tampilan Landing Page"
          subtitle="Kontrol batas jumlah kartu, statistik dampak, dan program unggulan di halaman publik."
          icon={Settings2}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Maksimal Kartu di Landing Page (1–12)
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={settingLimit}
                onChange={(e) =>
                  setSettingLimit(Math.min(12, Math.max(1, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-sm font-semibold tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Program CSR Unggulan Utama (Spotlight)
              </label>
              <select
                value={settingFeaturedId}
                onChange={(e) => setSettingFeaturedId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs font-semibold"
              >
                <option value="">Otomatis (program bertanda Unggulan)</option>
                {programs
                  .filter((p) => p.status === 'published' && p.consentApproved)
                  .map((p) => (
                    <option key={p.csrId} value={p.csrId}>
                      {p.judul} ({p.tahun})
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingShowStats}
                  onChange={(e) => setSettingShowStats(e.target.checked)}
                  className="rounded border-slate-300 text-[#0072BC] focus:ring-[#0072BC]"
                />
                <span>Tampilkan Statistik Dampak</span>
              </label>
              <button
                type="button"
                disabled={savingSettings}
                onClick={handleSaveSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50 transition-colors"
              >
                {savingSettings && <Loader2 size={13} className="animate-spin" />}
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Search & Filter */}
      <SectionCard bodyClassName="p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul program, lokasi, atau mitra..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs font-medium"
            />
          </div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value as 'ALL' | CsrCategory)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs font-semibold"
          >
            <option value="ALL">Semua Kategori</option>
            {CSR_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'ALL' | CsrPublishStatus)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs font-semibold"
          >
            <option value="ALL">Semua Status</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        {loading ? (
          <CardGridSkeleton count={3} />
        ) : filteredPrograms.length === 0 ? (
          <EmptyState
            icon={HeartHandshake}
            title={
              programs.length === 0
                ? 'Belum Ada Program CSR'
                : 'Tidak Ada Data yang Cocok'
            }
            description={
              programs.length === 0
                ? 'Tambahkan dokumentasi kegiatan CSR/TJSL PT PLN Nusantara Power UP Kapuas lengkap dengan foto, video, dan konfirmasi persetujuan publikasi.'
                : 'Ubah kata kunci pencarian atau filter status/kategori.'
            }
            action={
              canManage && programs.length === 0 ? (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                >
                  <Plus size={14} /> Tambah Program Pertama
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredPrograms.map((program) => {
              const cover = getCsrCoverImage(program);
              const catMeta = CSR_CATEGORY_META[program.kategori] || CSR_CATEGORY_META.Lainnya;
              const statusMeta = CSR_STATUS_LABELS[program.status] || CSR_STATUS_LABELS.draft;
              const needsConsent = program.status === 'published' && !program.consentApproved;

              return (
                <article
                  key={program.csrId}
                  className="corporate-card overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                      {cover ? (
                        <StoredImage
                          src={cover}
                          alt={program.coverAltText || program.judul}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          fallback={
                            <div className="w-full h-full flex items-center justify-center bg-[#173B65] text-white/40">
                              <HeartHandshake size={32} />
                            </div>
                          }
                        />
                      ) : (
                        <div className={`w-full h-full bg-gradient-to-br ${catMeta.surfaceGradient} bg-[#173B65] flex items-center justify-center text-white/40`}>
                          <HeartHandshake size={32} />
                        </div>
                      )}
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider backdrop-blur-xs ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-bold tabular-nums">
                          Urutan #{program.sortOrder ?? 0}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-bold">
                        <span className={catMeta.textClass}>{program.kategori}</span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {program.tanggalKegiatan}
                        </span>
                        {program.isFeatured && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="text-amber-600 dark:text-[#F9D423] inline-flex items-center gap-0.5">
                              <Sparkles size={11} /> Unggulan
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white line-clamp-2 leading-snug">
                        {program.judul}
                      </h3>

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {program.ringkasan}
                      </p>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                        <span className="truncate">{program.lokasi}</span>
                        <span className="tabular-nums shrink-0 font-semibold">
                          {(program.mediaItems || []).length} media
                        </span>
                      </div>

                      {!program.consentApproved && (
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1 pt-1">
                          <ShieldCheck size={12} />
                          {needsConsent
                            ? 'Belum disetujui publikasi (tersembunyi dari publik)'
                            : 'Consent publikasi belum dicentang'}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B172A]/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewProgram(program)}
                        title="Lihat Detail"
                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-[#0072BC] transition-colors"
                      >
                        <Eye size={15} />
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(program)}
                            title="Edit Program"
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-[#0072BC] transition-colors"
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFeatured(program)}
                            title={program.isFeatured ? 'Cabut Unggulan' : 'Tandai Unggulan'}
                            className={`p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors ${
                              program.isFeatured
                                ? 'text-amber-500'
                                : 'text-slate-400 hover:text-amber-500'
                            }`}
                          >
                            <Star size={15} className={program.isFeatured ? 'fill-amber-500' : ''} />
                          </button>
                        </>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleAdjustOrder(program, -1)}
                          title="Naikkan urutan tampil"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdjustOrder(program, 1)}
                          title="Turunkan urutan tampil"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(program)}
                          title="Hapus Program"
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#050C17]/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={() => !saving && !uploading && setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#0D1A2D] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]/60 shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-[#173B65] dark:text-white">
                  {editingProgram ? 'Edit Program CSR' : 'Tambah Program CSR Baru'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Lengkapi metadata kegiatan, dokumentasi foto/video, dan persetujuan publikasi.
                </p>
              </div>
              <button
                type="button"
                disabled={saving || uploading}
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              {formError && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Basic Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Nama / Judul Program CSR *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.judul}
                    onChange={(e) => setForm((prev) => ({ ...prev, judul: e.target.value }))}
                    placeholder="Contoh: Penanaman Pohon Penghijauan Sekitar Area Pembangkit"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Kategori Program *
                  </label>
                  <select
                    value={form.kategori}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, kategori: e.target.value as CsrCategory }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-sm font-semibold"
                  >
                    {CSR_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Tanggal Pelaksanaan *
                  </label>
                  <input
                    required
                    type="date"
                    value={form.tanggalKegiatan}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, tanggalKegiatan: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-sm"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Lokasi Kegiatan *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.lokasi}
                    onChange={(e) => setForm((prev) => ({ ...prev, lokasi: e.target.value }))}
                    placeholder="Desa / Kecamatan / Kota, Kalimantan Barat"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-sm"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Ringkasan Singkat (tampil di kartu galeri) *
                  </label>
                  <textarea
                    required
                    rows={2}
                    maxLength={500}
                    value={form.ringkasan}
                    onChange={(e) => setForm((prev) => ({ ...prev, ringkasan: e.target.value }))}
                    placeholder="Ringkasan 1–2 kalimat dampak utama kegiatan..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-sm resize-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Deskripsi Lengkap Kegiatan *
                  </label>
                  <textarea
                    required
                    rows={4}
                    maxLength={6000}
                    value={form.deskripsi}
                    onChange={(e) => setForm((prev) => ({ ...prev, deskripsi: e.target.value }))}
                    placeholder="Uraikan pelaksanaan kegiatan, keterlibatan pegawai/masyarakat, serta nilai manfaat..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-sm"
                  />
                </div>
              </div>

              {/* Extended Program Metadata */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <h4 className="text-xs font-extrabold uppercase tracking-widest text-[#0072BC] dark:text-[#72C8F1]">
                  Detail Dampak & Pelaksanaan (Opsional)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Penerima Manfaat
                    </label>
                    <input
                      type="text"
                      value={form.penerimaManfaat}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, penerimaManfaat: e.target.value }))
                      }
                      placeholder="Contoh: Masyarakat sekitar ring 1 / Siswa SD"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Jumlah Penerima Manfaat (Angka)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.jumlahPenerimaManfaat}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, jumlahPenerimaManfaat: e.target.value }))
                      }
                      placeholder="Kosongkan jika belum ada data"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Realisasi Anggaran (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.anggaranTerealisasi}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, anggaranTerealisasi: e.target.value }))
                      }
                      placeholder="Kosongkan jika tidak dipublikasikan"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Mitra Pelaksana
                    </label>
                    <input
                      type="text"
                      value={form.mitraPelaksana}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, mitraPelaksana: e.target.value }))
                      }
                      placeholder="Contoh: Pemerintah Desa / Komunitas Lingkungan"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Latar Belakang
                    </label>
                    <textarea
                      rows={2}
                      value={form.latarBelakang}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, latarBelakang: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Tujuan Program
                    </label>
                    <textarea
                      rows={2}
                      value={form.tujuanProgram}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, tujuanProgram: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Bentuk Bantuan
                    </label>
                    <textarea
                      rows={2}
                      value={form.bentukBantuan}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, bentukBantuan: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Hasil / Manfaat Kegiatan
                    </label>
                    <textarea
                      rows={2}
                      value={form.hasilKegiatan}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, hasilKegiatan: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Media Upload Manager */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-widest text-[#0072BC] dark:text-[#72C8F1]">
                      Dokumentasi Foto & Video ({form.mediaItems.length}/{CSR_MAX_MEDIA_ITEMS})
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Foto JPG/PNG/WebP (bisa pilih banyak sekaligus) &amp; Video MP4/WebM/MOV maks 50 MB per berkas, atau link resmi YouTube/Vimeo.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleUploadPhotos(e.target.files)}
                      className="hidden"
                    />
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={(e) => handleUploadVideo(e.target.files)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:opacity-90 disabled:opacity-50"
                    >
                      <Upload size={13} /> Unggah Foto (Banyak)
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => videoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:opacity-90 disabled:opacity-50"
                    >
                      <Video size={13} /> Unggah Video
                    </button>
                  </div>
                </div>

                {/* Drag & Drop Multi-Photo Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (uploading) return;
                    const dropped = Array.from<File>(e.dataTransfer.files);
                    const images = dropped.filter((f) => f.type.startsWith('image/'));
                    if (images.length > 0) {
                      void handleUploadPhotos(images);
                    }
                  }}
                  onClick={() => !uploading && photoInputRef.current?.click()}
                  className="cursor-pointer px-4 py-3.5 rounded-xl border border-dashed border-[#0072BC]/45 bg-[#F8FBFD] dark:bg-[#081322] hover:bg-[#EAF6FC]/50 dark:hover:bg-[#0072BC]/10 transition-colors flex flex-col sm:flex-row items-center justify-center gap-2 text-center text-xs text-slate-600 dark:text-slate-300"
                >
                  <Upload size={15} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                  <span>
                    <strong className="text-[#0072BC] dark:text-[#72C8F1]">Seret &amp; lepas banyak foto di sini</strong>{' '}
                    atau klik untuk memilih banyak berkas (JPG/PNG/WebP, maks 50 MB per berkas).
                  </span>
                </div>

                {/* Official Video URL Adder */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Link2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="url"
                      value={videoLinkInput}
                      onChange={(e) => setVideoLinkInput(e.target.value)}
                      placeholder="Tempel tautan resmi YouTube atau Vimeo (tanpa autoplay bersuara)"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVideoLink}
                    className="px-3.5 py-2 rounded-xl border border-[#0072BC] text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20 transition-colors shrink-0"
                  >
                    + Tambah Link Video
                  </button>
                </div>

                {uploading && (
                  <div className="p-3 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Loader2 size={13} className="animate-spin shrink-0" /> {uploadLabel}
                      </span>
                      <span className="tabular-nums">{uploadProgress}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#0072BC] transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {form.mediaItems.length > 0 && (
                  <div className="space-y-2.5">
                    {form.mediaItems.map((item, idx) => {
                      const parsedVid = item.type === 'video' ? parseCsrVideoUrl(item.url) : null;
                      const previewUrl =
                        item.type === 'image'
                          ? item.url
                          : item.thumbnailUrl || parsedVid?.thumbnailUrl || null;
                      return (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#081322] flex flex-col sm:flex-row gap-3 items-start"
                        >
                          <div className="relative w-full sm:w-28 aspect-[16/10] rounded-lg overflow-hidden bg-slate-900 shrink-0">
                            {previewUrl ? (
                              <StoredImage
                                src={previewUrl}
                                alt={item.altText}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#F9D423]">
                                <Video size={20} />
                              </div>
                            )}
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-bold uppercase">
                              {item.type}
                            </span>
                          </div>

                          <div className="flex-1 w-full space-y-2">
                            <input
                              type="text"
                              value={item.altText}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  mediaItems: prev.mediaItems.map((m) =>
                                    m.id === item.id ? { ...m, altText: e.target.value } : m
                                  ),
                                }))
                              }
                              placeholder="Alt text aksesibilitas / SEO gambar"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1A2D] text-xs"
                            />
                            <input
                              type="text"
                              value={item.caption || ''}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  mediaItems: prev.mediaItems.map((m) =>
                                    m.id === item.id ? { ...m, caption: e.target.value } : m
                                  ),
                                }))
                              }
                              placeholder="Keterangan / caption dokumentasi (opsional)"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1A2D] text-xs"
                            />
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {item.type === 'image' && (
                                <button
                                  type="button"
                                  onClick={() => setCoverMedia(item.id)}
                                  className={`px-2 py-1 rounded-md text-[10px] font-bold border ${
                                    item.isCover
                                      ? 'bg-amber-500 text-white border-amber-500'
                                      : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-[#0072BC]'
                                  }`}
                                >
                                  {item.isCover ? 'Foto Utama (Cover)' : 'Jadikan Cover'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => moveMedia(idx, -1)}
                                disabled={idx === 0}
                                className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30"
                                aria-label="Pindahkan ke atas"
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveMedia(idx, 1)}
                                disabled={idx === form.mediaItems.length - 1}
                                className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30"
                                aria-label="Pindahkan ke bawah"
                              >
                                <ArrowDown size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeMedia(item.id)}
                                className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 size={12} /> Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {form.mediaItems.length === 0 && (
                  <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
                    <ImageIcon size={20} className="text-slate-400" />
                    <span>Belum ada foto atau video terlampir.</span>
                  </div>
                )}
              </div>

              {/* Publish & Consent Gate */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Status Publikasi
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          status: e.target.value as CsrPublishStatus,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs font-bold"
                    >
                      <option value="draft">Draft (Internal)</option>
                      <option value="published">Published (Tampil di Landing Page)</option>
                      <option value="archived">Archived (Arsip)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Urutan Tampil (kecil di depan)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.sortOrder}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, sortOrder: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081322] text-xs tabular-nums"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, isFeatured: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                    />
                    <span>Tandai sebagai Program Unggulan</span>
                  </label>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consentApproved}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        consentApproved: e.target.checked,
                        status:
                          !e.target.checked && prev.status === 'published'
                            ? 'draft'
                            : prev.status,
                      }))
                    }
                    className="mt-0.5 rounded border-amber-400 text-[#0072BC] focus:ring-[#0072BC]"
                  />
                  <div className="space-y-0.5 text-xs">
                    <p className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <ShieldCheck size={14} /> Persetujuan Publikasi & Consent Dokumentasi
                    </p>
                    <p className="text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                      Saya menyatakan bahwa seluruh foto, video, dan informasi penerima manfaat pada
                      program ini telah diverifikasi dan memperoleh izin resmi untuk dipublikasikan
                      secara terbuka pada Landing Page SIMAP UP Kapuas.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={saving || uploading}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50 transition-colors"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  {editingProgram ? 'Simpan Perubahan' : 'Simpan Program CSR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Lightbox */}
      <CsrDetailModal
        program={previewProgram}
        onClose={() => setPreviewProgram(null)}
        onBackToGallery={() => setPreviewProgram(null)}
        backLabel="Tutup Pratinjau"
      />

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Program CSR?"
        description={
          <span>
            Anda yakin ingin menghapus dokumentasi{' '}
            <strong className="text-[#173B65] dark:text-white">
              {deleteTarget?.judul}
            </strong>
            ? Tindakan ini tercatat pada Activity Log dan tidak dapat dibatalkan.
          </span>
        }
        confirmLabel="Ya, Hapus Program"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
