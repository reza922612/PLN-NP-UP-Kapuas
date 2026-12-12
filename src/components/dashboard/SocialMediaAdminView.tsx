import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Server,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X as CloseIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  PLATFORM_VISUAL_META,
  SOCIAL_MEDIA_CATEGORIES,
  SOCIAL_MEDIA_DATA_MODES,
  SOCIAL_MEDIA_DISPLAY_MODES,
  SOCIAL_MEDIA_MEDIA_TYPES,
  SOCIAL_MEDIA_PLATFORMS,
  SOCIAL_MEDIA_REFRESH_OPTIONS,
  formatCompactMetric,
  formatSocialDate,
  sanitizeExternalHref,
} from '../../data/socialMediaDefaults';
import {
  SocialPostFormInput,
  useSocialMediaHub,
} from '../../hooks/useSocialMediaHub';
import {
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
  uploadFileSmart,
} from '../../lib/fileStorage';
import {
  SocialMediaAccount,
  SocialMediaMediaType,
  SocialMediaPlatform,
  SocialMediaPost,
} from '../../types';
import { MetricCard, PageHeader, SectionCard } from '../common/DashboardUI';
import { SocialPlatformIcon } from '../common/SocialPlatformIcon';
import { StoredImage } from '../common/StoredFileUI';

interface SocialMediaAdminViewProps {
  canManage: boolean;
}

type AdminSubTab = 'feed' | 'accounts' | 'analytics';

const getTodayIso = () => new Date().toISOString().split('T')[0];

const SOURCE_LABELS: Record<string, string> = {
  live: 'Live API',
  cache: 'Cache Tersimpan',
  manual: 'Kurasi Resmi',
};

const SocialMediaAdminView: React.FC<SocialMediaAdminViewProps> = ({ canManage }) => {
  const {
    accounts,
    posts,
    loading,
    isSeededInFirestore,
    envStatus,
    syncing,
    fetchEnvStatus,
    seedDefaultAccounts,
    saveAccount,
    savePost,
    deletePost,
    togglePostPublished,
    resolveOembedUrl,
    syncPlatformsNow,
  } = useSocialMediaHub('admin', true);

  const [subTab, setSubTab] = useState<AdminSubTab>('feed');
  const [platformFilter, setPlatformFilter] = useState<'Semua' | SocialMediaPlatform>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Status banner / feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [seeding, setSeeding] = useState(false);

  // Account Edit Modal State
  const [editingAccount, setEditingAccount] = useState<SocialMediaAccount | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  // Post Add/Edit Modal State
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<SocialMediaPost | null>(null);
  const [postForm, setPostForm] = useState<SocialPostFormInput>({
    accountId: 'instagram',
    platform: 'Instagram',
    mediaType: 'image',
    title: '',
    caption: '',
    category: SOCIAL_MEDIA_CATEGORIES[0],
    postUrl: '',
    embedUrl: '',
    thumbnailUrl: '',
    durationLabel: '',
    publishedAt: getTodayIso(),
    sourceType: 'manual',
    externalPostId: '',
    isPublished: true,
    isFeatured: false,
  });
  const [resolvingOembed, setResolvingOembed] = useState(false);
  const [oembedNote, setOembedNote] = useState<string | null>(null);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [thumbProgress, setThumbProgress] = useState(0);
  const [savingPost, setSavingPost] = useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<SocialMediaPost | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
  };

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (platformFilter !== 'Semua' && p.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.platform.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [posts, platformFilter, searchQuery]);

  const statsSummary = useMemo(() => {
    const activeAccounts = accounts.filter((a) => a.isActive).length;
    const publishedPosts = posts.filter((p) => p.isPublished).length;
    const liveApiCount = posts.filter((p) => p.sourceType === 'live').length;
    const curatedCount = posts.filter((p) => p.sourceType === 'manual').length;
    return { activeAccounts, publishedPosts, liveApiCount, curatedCount };
  }, [accounts, posts]);

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const created = await seedDefaultAccounts();
      showToast(
        'success',
        created > 0
          ? `${created} kanal media sosial resmi berhasil diinisialisasi ke Firestore.`
          : 'Seluruh 5 kanal media sosial sudah tersedia di Firestore.'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menginisialisasi akun default.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSyncAll = async (targetAccountIds?: string[]) => {
    try {
      const res = await syncPlatformsNow(targetAccountIds);
      const summaryParts: string[] = [];
      let anySuccess = false;
      for (const [accId, info] of Object.entries<any>(res.details || {})) {
        const label = accId.toUpperCase();
        if (info.status === 'success') {
          anySuccess = true;
          summaryParts.push(`${label}: ${info.posts?.length || 0} konten`);
        } else {
          summaryParts.push(`${label}: ${info.message || info.status}`);
        }
      }
      if (!anySuccess && res.postUpserts === 0) {
        showToast(
          'error',
          `Belum ada konten yang berhasil disinkronkan (0 konten). ${summaryParts.join(' · ') || 'Periksa konfigurasi API / Channel ID atau gunakan fitur Tambah Konten / oEmbed.'}`
        );
      } else {
        showToast(
          'success',
          `Sinkronisasi selesai (${res.postUpserts} konten diperbarui). ${summaryParts.join(' · ')}`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyinkronkan feed media sosial.');
    }
  };

  const openCreatePostModal = (presetPlatform: SocialMediaPlatform = 'YouTube') => {
    const matchedAcc =
      accounts.find((a) => a.platform === presetPlatform) || accounts[0];
    setEditingPost(null);
    setOembedNote(null);
    setPostForm({
      accountId: matchedAcc?.accountId || presetPlatform.toLowerCase(),
      platform: presetPlatform,
      mediaType: presetPlatform === 'YouTube' ? 'video' : presetPlatform === 'TikTok' ? 'reel' : 'image',
      title: '',
      caption: '',
      category: matchedAcc?.defaultCategory || SOCIAL_MEDIA_CATEGORIES[0],
      postUrl: '',
      embedUrl: '',
      thumbnailUrl: '',
      durationLabel: '',
      publishedAt: getTodayIso(),
      sourceType: 'manual',
      externalPostId: '',
      isPublished: true,
      isFeatured: false,
    });
    setPostModalOpen(true);
  };

  const openEditPostModal = (post: SocialMediaPost) => {
    setEditingPost(post);
    setOembedNote(null);
    setPostForm({
      postId: post.postId,
      accountId: post.accountId,
      platform: post.platform,
      mediaType: post.mediaType,
      title: post.title,
      caption: post.caption,
      category: post.category || SOCIAL_MEDIA_CATEGORIES[0],
      postUrl: post.postUrl,
      embedUrl: post.embedUrl || '',
      thumbnailUrl: post.thumbnailUrl || '',
      durationLabel: post.durationLabel || '',
      publishedAt: (post.publishedAt || getTodayIso()).slice(0, 10),
      sourceType: post.sourceType,
      externalPostId: post.externalPostId || '',
      likesCount: post.likesCount ?? null,
      viewsCount: post.viewsCount ?? null,
      commentsCount: post.commentsCount ?? null,
      isPublished: post.isPublished,
      isFeatured: Boolean(post.isFeatured),
    });
    setPostModalOpen(true);
  };

  const handleResolveOembed = async () => {
    if (!postForm.postUrl.trim()) {
      setOembedNote('Masukkan URL postingan resmi terlebih dahulu.');
      return;
    }
    setResolvingOembed(true);
    setOembedNote(null);
    try {
      const resolved = await resolveOembedUrl(postForm.platform, postForm.postUrl.trim());
      if (resolved.resolved) {
        setPostForm((prev) => ({
          ...prev,
          platform: resolved.platform || prev.platform,
          accountId:
            accounts.find((a) => a.platform === (resolved.platform || prev.platform))?.accountId ||
            prev.accountId,
          mediaType: (resolved.mediaType as SocialMediaMediaType) || prev.mediaType,
          title: resolved.title || prev.title,
          caption: resolved.caption || prev.caption,
          thumbnailUrl: resolved.thumbnailUrl || prev.thumbnailUrl,
          embedUrl: resolved.embedUrl || prev.embedUrl,
          externalPostId: resolved.externalPostId || prev.externalPostId,
        }));
        setOembedNote('Metadata resmi berhasil diambil via oEmbed. Anda masih dapat menyunting judul/caption sebelum menyimpan.');
      } else {
        setOembedNote(
          resolved.message ||
            'URL tervalidasi aman. Silakan lengkapi judul, caption, dan thumbnail secara manual.'
        );
      }
    } catch (err: any) {
      setOembedNote(err?.message || 'Gagal mengambil metadata oEmbed.');
    } finally {
      setResolvingOembed(false);
    }
  };

  const handleUploadThumbnail = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      setOembedNote(`Ukuran gambar maksimal ${MAX_UPLOAD_SIZE_MB} MB.`);
      return;
    }
    setUploadingThumb(true);
    setThumbProgress(0);
    try {
      const uploadedUrl = await uploadFileSmart({
        file,
        storagePath: 'social_media/thumbnails',
        category: 'publication_media',
        onProgress: setThumbProgress,
      });
      setPostForm((prev) => ({ ...prev, thumbnailUrl: uploadedUrl }));
      setOembedNote('Gambar thumbnail berhasil diunggah ke penyimpanan SIMAP.');
    } catch (err: any) {
      setOembedNote(err?.message || 'Gagal mengunggah gambar thumbnail.');
    } finally {
      setUploadingThumb(false);
      e.target.value = '';
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postForm.title.trim() || !postForm.postUrl.trim()) {
      setOembedNote('Judul konten dan URL postingan resmi wajib diisi.');
      return;
    }
    setSavingPost(true);
    try {
      await savePost(postForm, editingPost?.id || editingPost?.postId);
      setPostModalOpen(false);
      showToast(
        'success',
        editingPost ? 'Konten media sosial berhasil diperbarui.' : 'Konten media sosial berhasil ditambahkan.'
      );
    } catch (err: any) {
      setOembedNote(err?.message || 'Gagal menyimpan konten media sosial.');
    } finally {
      setSavingPost(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setSavingAccount(true);
    try {
      await saveAccount(editingAccount);
      setEditingAccount(null);
      showToast('success', `Konfigurasi kanal ${editingAccount.platform} berhasil disimpan.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyimpan konfigurasi akun.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingPost(true);
    try {
      await deletePost(deleteTarget);
      setDeleteTarget(null);
      showToast('success', 'Konten media sosial berhasil dihapus.');
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menghapus konten.');
    } finally {
      setDeletingPost(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Social Media Integration Hub"
        subtitle="Kelola 5 kanal media sosial resmi PLN Nusantara Power UP Kapuas (Instagram, Facebook, X, TikTok, YouTube), sinkronisasi API, oEmbed, dan kurasi feed Landing Page."
        icon={Share2}
        badge="5 Kanal Resmi"
        actions={
          canManage ? (
            <>
              <button
                type="button"
                onClick={() => handleSyncAll()}
                disabled={syncing}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-[#173B65] dark:text-slate-100 hover:border-[#0072BC] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                <span>{syncing ? 'Menyinkronkan...' : 'Sinkronkan API Resmi'}</span>
              </button>
              <button
                type="button"
                onClick={() => openCreatePostModal('YouTube')}
                className="px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-sm"
              >
                <Plus size={15} />
                <span>Tambah Konten / oEmbed</span>
              </button>
            </>
          ) : null
        }
      />

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Tutup notifikasi"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      {/* Unseeded Accounts Prompt */}
      {!loading && !isSeededInFirestore && canManage && (
        <div className="p-5 rounded-2xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-[#173B65] dark:text-white">
              Konfigurasi 5 Kanal Resmi Belum Disimpan ke Firestore
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Inisialisasi 5 akun resmi (Instagram, Facebook, X, TikTok, YouTube) agar pengaturan Landing Page, Footer, dan sinkronisasi feed tersimpan terpusat.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeedDefaults}
            disabled={seeding}
            className="px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {seeding ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            <span>Inisialisasi 5 Akun Default</span>
          </button>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Kanal Aktif"
          value={statsSummary.activeAccounts}
          unit="dari 5 Platform"
          icon={Share2}
          accent="blue"
        />
        <MetricCard
          title="Konten Tayang Landing"
          value={statsSummary.publishedPosts}
          unit={`dari ${posts.length} tersimpan`}
          icon={Eye}
          accent="emerald"
        />
        <MetricCard
          title="Sinkronisasi Live API"
          value={statsSummary.liveApiCount}
          unit="Konten otomatis"
          icon={RefreshCw}
          accent="cyan"
        />
        <MetricCard
          title="Kurasi & oEmbed Resmi"
          value={statsSummary.curatedCount}
          unit="Konten pilihan"
          icon={Sparkles}
          accent="yellow"
        />
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit overflow-x-auto max-w-full">
        {(
          [
            { id: 'feed', label: 'Konten & Sinkronisasi Feed' },
            { id: 'accounts', label: 'Konfigurasi 5 Akun Platform' },
            { id: 'analytics', label: 'Analitik & Status API Server' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              subTab === tab.id
                ? 'bg-[#0072BC] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: FEED & CURATED CONTENT */}
      {subTab === 'feed' && (
        <SectionCard
          title="Daftar Konten Media Sosial (Live API, Cache & Kurasi Resmi)"
          subtitle="Klik Tambah Konten / oEmbed untuk mengimpor otomatis tautan YouTube, TikTok, X, atau menambahkan unggahan Instagram & Facebook."
        >
          <div className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['Semua', ...SOCIAL_MEDIA_PLATFORMS] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setPlatformFilter(plat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      platformFilter === plat
                        ? 'bg-[#173B65] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {plat !== 'Semua' && <SocialPlatformIcon platform={plat} size={12} />}
                    <span>{plat}</span>
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari judul, caption, kategori..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              </div>
            </div>

            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 size={16} className="animate-spin text-[#0072BC]" />
                <span>Memuat konten media sosial...</span>
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Belum ada konten media sosial yang tersimpan
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Gunakan tombol Sinkronkan API Resmi atau Tambah Konten / oEmbed untuk menampilkan konten di Landing Page SIMAP.
                </p>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openCreatePostModal(platformFilter === 'Semua' ? 'YouTube' : platformFilter)}
                    className="px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus size={14} />
                    Tambah Konten Pertama
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredPosts.map((post) => {
                  const meta = PLATFORM_VISUAL_META[post.platform];
                  const isStored = Boolean(post.thumbnailUrl?.startsWith('stored://'));
                  return (
                    <div
                      key={post.postId}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative h-40 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          {post.thumbnailUrl ? (
                            isStored ? (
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
                                className="w-full h-full object-cover"
                              />
                            )
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#173B65] to-[#0072BC] text-white">
                              <SocialPlatformIcon platform={post.platform} size={32} />
                            </div>
                          )}

                          <span
                            className={`absolute top-3 left-3 w-8 h-8 rounded-xl flex items-center justify-center shadow ${meta.iconBgClass}`}
                          >
                            <SocialPlatformIcon platform={post.platform} size={14} />
                          </span>

                          {post.isFeatured && (
                            <span className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-[#F9D423] text-[#173B65] text-[10px] font-extrabold inline-flex items-center gap-1">
                              <Star size={11} fill="currentColor" />
                              Unggulan
                            </span>
                          )}
                        </div>

                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-bold text-[#0072BC] dark:text-[#72C8F1]">
                              {post.platform} · {SOURCE_LABELS[post.sourceType] || 'Kurasi'}
                            </span>
                            <span>{formatSocialDate(post.publishedAt)}</span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                            {post.title}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                            {post.caption || 'Tidak ada deskripsi tambahan.'}
                          </p>
                        </div>
                      </div>

                      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <a
                          href={sanitizeExternalHref(post.postUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Buka Asli</span>
                          <ExternalLink size={12} />
                        </a>

                        {canManage && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => togglePostPublished(post)}
                              title={post.isPublished ? 'Sembunyikan dari Landing Page' : 'Tampilkan di Landing Page'}
                              className={`p-1.5 rounded-lg border text-xs transition-colors ${
                                post.isPublished
                                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-400'
                              }`}
                            >
                              {post.isPublished ? <Eye size={14} /> : <EyeOff size={14} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditPostModal(post)}
                              title="Edit konten"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#0072BC] hover:text-[#0072BC]"
                            >
                              <Edit size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(post)}
                              title="Hapus konten"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* TAB 2: 5 PLATFORM ACCOUNTS CONFIGURATION */}
      {subTab === 'accounts' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {accounts.map((acc) => {
            const meta = PLATFORM_VISUAL_META[acc.platform];
            return (
              <div
                key={acc.accountId}
                className="corporate-card p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBgClass}`}
                      >
                        <SocialPlatformIcon platform={acc.platform} size={20} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                          {acc.displayName} ({acc.platform})
                        </h3>
                        <p className="text-xs font-semibold text-[#0072BC] dark:text-[#72C8F1] truncate">
                          {acc.accountName} · Urutan #{acc.sortOrder}
                        </p>
                      </div>
                    </div>

                    <div className="text-right text-[11px] font-bold shrink-0">
                      <span
                        className={
                          acc.isActive && acc.showOnLanding
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-400'
                        }
                      >
                        {acc.isActive && acc.showOnLanding
                          ? 'Aktif di Landing & Footer'
                          : acc.isActive
                          ? 'Aktif (Tersembunyi)'
                          : 'Nonaktif'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {acc.description || '-'}
                  </p>

                  <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-[11px] text-slate-400">URL Resmi</p>
                      <a
                        href={sanitizeExternalHref(acc.accountUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#0072BC] dark:text-[#72C8F1] hover:underline truncate block"
                      >
                        {acc.accountUrl}
                      </a>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Mode &amp; Maksimal Feed</p>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {acc.contentMode || 'auto_api'} · Maks {acc.maxPosts} post
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Platform / Channel ID</p>
                      <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">
                        {acc.platformId || 'Belum diisi'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Sinkronisasi Terakhir</p>
                      <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                        {acc.lastSyncedAt ? formatSocialDate(acc.lastSyncedAt) : 'Belum pernah'}
                      </p>
                    </div>
                  </div>

                  {acc.lastSyncMessage && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Catatan Sync: {acc.lastSyncMessage}
                    </p>
                  )}
                </div>

                {canManage && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleSyncAll([acc.accountId])}
                      disabled={syncing}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0072BC] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                      Sync Kanal
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingAccount({ ...acc })}
                      className="px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Edit size={13} />
                      Edit Pengaturan
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: ANALYTICS & SERVER API STATUS */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          <SectionCard
            title="Status Kredensial API Resmi di Server"
            subtitle="Status read-only variabel lingkungan server. Token dan kredensial API tidak pernah disimpan di database atau dikirim ke browser."
            actions={
              <button
                type="button"
                onClick={() => void fetchEnvStatus()}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0072BC] inline-flex items-center gap-1.5"
              >
                <RefreshCw size={12} />
                Cek Ulang Status Server
              </button>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {SOCIAL_MEDIA_PLATFORMS.map((plat) => {
                const meta = PLATFORM_VISUAL_META[plat];
                const configured = Boolean(
                  plat === 'YouTube'
                    ? envStatus?.youtubeApiConfigured
                    : plat === 'Instagram'
                    ? envStatus?.instagramApiConfigured
                    : plat === 'Facebook'
                    ? envStatus?.facebookApiConfigured
                    : plat === 'X'
                    ? envStatus?.xApiConfigured
                    : envStatus?.tiktokApiConfigured
                );
                return (
                  <div
                    key={plat}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                        <SocialPlatformIcon platform={plat} size={15} />
                        {plat}
                      </span>
                      <Server
                        size={14}
                        className={configured ? 'text-emerald-600' : 'text-slate-400'}
                      />
                    </div>
                    <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {meta.envHint}
                    </p>
                    <p
                      className={`text-[11px] font-bold ${
                        configured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {configured
                        ? 'Terkonfigurasi di Server'
                        : plat === 'YouTube'
                        ? 'Publik RSS / oEmbed Aktif'
                        : 'Fallback oEmbed / Kurasi'}
                    </p>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          <SectionCard
            title="Ringkasan Analitik per Platform"
            subtitle="Data aktual dari API resmi atau cache terakhir. Platform tanpa token API menampilkan Data Tidak Tersedia."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4 font-bold">Platform</th>
                    <th className="py-3 px-4 font-bold">Akun</th>
                    <th className="py-3 px-4 font-bold">Sumber Data</th>
                    <th className="py-3 px-4 font-bold text-right">Followers / Subs</th>
                    <th className="py-3 px-4 font-bold text-right">Postingan</th>
                    <th className="py-3 px-4 font-bold text-right">Total Views</th>
                    <th className="py-3 pl-4 font-bold text-right">Pembaruan Terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {accounts.map((acc) => {
                    const audience = acc.followersCount ?? acc.subscribersCount ?? null;
                    return (
                      <tr key={acc.accountId}>
                        <td className="py-3.5 pr-4 font-bold text-slate-900 dark:text-white">
                          <span className="inline-flex items-center gap-2">
                            <SocialPlatformIcon platform={acc.platform} size={14} />
                            {acc.platform}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          {acc.accountName}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-300">
                          {acc.analyticsSource === 'live'
                            ? 'Live API'
                            : acc.analyticsSource === 'cache'
                            ? 'Cache Tersimpan'
                            : 'Data Tidak Tersedia'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCompactMetric(audience)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCompactMetric(acc.postsCount)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCompactMetric(acc.totalViewsCount)}
                        </td>
                        <td className="py-3.5 pl-4 text-right text-slate-500">
                          {acc.lastSyncedAt ? formatSocialDate(acc.lastSyncedAt) : 'Belum Disinkronkan'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* MODAL: ADD / EDIT POST + OEMBED RESOLVER */}
      <AnimatePresence>
        {postModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPostModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {editingPost ? 'Edit Konten Media Sosial' : 'Tambah Konten / Impor oEmbed Resmi'}
                </h3>
                <button
                  type="button"
                  onClick={() => setPostModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <CloseIcon size={18} />
                </button>
              </div>

              <form onSubmit={handleSavePost} className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Platform Media Sosial
                    </label>
                    <select
                      value={postForm.platform}
                      onChange={(e) => {
                        const nextPlat = e.target.value as SocialMediaPlatform;
                        const matched = accounts.find((a) => a.platform === nextPlat);
                        setPostForm((prev) => ({
                          ...prev,
                          platform: nextPlat,
                          accountId: matched?.accountId || nextPlat.toLowerCase(),
                        }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    >
                      {SOCIAL_MEDIA_PLATFORMS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Jenis Media
                    </label>
                    <select
                      value={postForm.mediaType}
                      onChange={(e) =>
                        setPostForm((prev) => ({
                          ...prev,
                          mediaType: e.target.value as SocialMediaMediaType,
                        }))
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    >
                      {SOCIAL_MEDIA_MEDIA_TYPES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Official URL + 1-Click oEmbed Resolver */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    URL Postingan Resmi (YouTube / TikTok / X / Instagram / Facebook)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Link2
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="url"
                        required
                        value={postForm.postUrl}
                        onChange={(e) =>
                          setPostForm((prev) => ({ ...prev, postUrl: e.target.value }))
                        }
                        placeholder="https://www.youtube.com/watch?v=... atau https://www.tiktok.com/..."
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleResolveOembed}
                      disabled={resolvingOembed}
                      className="px-4 py-2.5 rounded-xl bg-[#173B65] hover:bg-[#0072BC] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {resolvingOembed ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Sparkles size={14} />
                      )}
                      <span>Ambil Metadata oEmbed</span>
                    </button>
                  </div>
                  {oembedNote && (
                    <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1] mt-1.5 font-medium">
                      {oembedNote}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Judul / Headline Konten
                  </label>
                  <input
                    type="text"
                    required
                    value={postForm.title}
                    onChange={(e) => setPostForm((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="Judul publikasi atau aktivitas resmi UP Kapuas"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Caption / Deskripsi Ringkas
                  </label>
                  <textarea
                    rows={3}
                    value={postForm.caption}
                    onChange={(e) => setPostForm((prev) => ({ ...prev, caption: e.target.value }))}
                    placeholder="Isi caption atau ringkasan informasi..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Kategori
                    </label>
                    <select
                      value={postForm.category || SOCIAL_MEDIA_CATEGORIES[0]}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, category: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    >
                      {SOCIAL_MEDIA_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Tanggal Publikasi
                    </label>
                    <input
                      type="date"
                      value={postForm.publishedAt.slice(0, 10)}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, publishedAt: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Durasi Video (Opsional)
                    </label>
                    <input
                      type="text"
                      value={postForm.durationLabel || ''}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, durationLabel: e.target.value }))
                      }
                      placeholder="Contoh: 02:15"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    />
                  </div>
                </div>

                {/* Thumbnail URL or Upload */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                      <ImageIcon size={14} className="text-[#0072BC]" />
                      <span>Thumbnail / Poster Konten</span>
                    </label>
                    <label className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:border-[#0072BC] cursor-pointer inline-flex items-center gap-1.5">
                      {uploadingThumb ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Upload size={12} />
                      )}
                      <span>{uploadingThumb ? `${thumbProgress}%` : 'Unggah Gambar'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadThumbnail}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={postForm.thumbnailUrl || ''}
                    onChange={(e) =>
                      setPostForm((prev) => ({ ...prev, thumbnailUrl: e.target.value }))
                    }
                    placeholder="https://... atau unggah poster melalui tombol di atas"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={postForm.isPublished}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, isPublished: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-[#0072BC]"
                    />
                    Tampilkan di Landing Page
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(postForm.isFeatured)}
                      onChange={(e) =>
                        setPostForm((prev) => ({ ...prev, isFeatured: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-[#0072BC]"
                    />
                    Tandai sebagai Konten Unggulan
                  </label>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPostModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingPost}
                    className="px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {savingPost && <Loader2 size={14} className="animate-spin" />}
                    <span>{editingPost ? 'Simpan Perubahan' : 'Publikasikan Konten'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: EDIT ACCOUNT CONFIGURATION */}
      <AnimatePresence>
        {editingAccount && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setEditingAccount(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <SocialPlatformIcon platform={editingAccount.platform} size={18} />
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Pengaturan Kanal {editingAccount.platform}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingAccount(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <CloseIcon size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveAccount} className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Nama Tampilan Kanal
                    </label>
                    <input
                      type="text"
                      required
                      value={editingAccount.displayName}
                      onChange={(e) =>
                        setEditingAccount({ ...editingAccount, displayName: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Handle / Nama Akun Resmi
                    </label>
                    <input
                      type="text"
                      required
                      value={editingAccount.accountName}
                      onChange={(e) =>
                        setEditingAccount({ ...editingAccount, accountName: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    URL Akun Resmi
                  </label>
                  <input
                    type="url"
                    required
                    value={editingAccount.accountUrl}
                    onChange={(e) =>
                      setEditingAccount({ ...editingAccount, accountUrl: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {PLATFORM_VISUAL_META[editingAccount.platform].platformIdLabel}
                  </label>
                  <input
                    type="text"
                    value={editingAccount.platformId || ''}
                    onChange={(e) =>
                      setEditingAccount({ ...editingAccount, platformId: e.target.value })
                    }
                    placeholder={PLATFORM_VISUAL_META[editingAccount.platform].platformIdPlaceholder}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Deskripsi Singkat Kanal
                  </label>
                  <textarea
                    rows={2}
                    value={editingAccount.description || ''}
                    onChange={(e) =>
                      setEditingAccount({ ...editingAccount, description: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Urutan Tampil
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={editingAccount.sortOrder}
                      onChange={(e) =>
                        setEditingAccount({
                          ...editingAccount,
                          sortOrder: Number(e.target.value) || 1,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Maksimal Post
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={editingAccount.maxPosts}
                      onChange={(e) =>
                        setEditingAccount({
                          ...editingAccount,
                          maxPosts: Number(e.target.value) || 6,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Frekuensi Refresh
                    </label>
                    <select
                      value={editingAccount.refreshFrequencyMinutes || 30}
                      onChange={(e) =>
                        setEditingAccount({
                          ...editingAccount,
                          refreshFrequencyMinutes: Number(e.target.value) || 30,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    >
                      {SOCIAL_MEDIA_REFRESH_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Mode Tampilan
                    </label>
                    <select
                      value={editingAccount.displayMode || 'carousel'}
                      onChange={(e) =>
                        setEditingAccount({
                          ...editingAccount,
                          displayMode: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    >
                      {SOCIAL_MEDIA_DISPLAY_MODES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Sumber Konten
                    </label>
                    <select
                      value={editingAccount.contentMode || 'auto_api'}
                      onChange={(e) =>
                        setEditingAccount({
                          ...editingAccount,
                          contentMode: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0072BC]"
                    >
                      {SOCIAL_MEDIA_DATA_MODES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingAccount.isActive}
                      onChange={(e) =>
                        setEditingAccount({ ...editingAccount, isActive: e.target.checked })
                      }
                      className="rounded border-slate-300 text-[#0072BC]"
                    />
                    Akun Aktif
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingAccount.showOnLanding}
                      onChange={(e) =>
                        setEditingAccount({ ...editingAccount, showOnLanding: e.target.checked })
                      }
                      className="rounded border-slate-300 text-[#0072BC]"
                    />
                    Tampilkan di Landing Page &amp; Footer
                  </label>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingAccount(null)}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {savingAccount && <Loader2 size={14} className="animate-spin" />}
                    <span>Simpan Pengaturan</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: DELETE CONFIRMATION */}
      <AnimatePresence>
        {deleteTarget && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setDeleteTarget(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
            >
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                Hapus Konten Media Sosial?
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Konten <strong>&ldquo;{deleteTarget.title}&rdquo;</strong> ({deleteTarget.platform}) akan dihapus dari Landing Page SIMAP.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deletingPost}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {deletingPost && <Loader2 size={13} className="animate-spin" />}
                  <span>Hapus Permanen</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SocialMediaAdminView;
