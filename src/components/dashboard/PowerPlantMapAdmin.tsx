import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Activity,
  CheckCircle2,
  Compass,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePowerPlants } from '../../hooks/usePowerPlants';
import {
  getSystemVisualMeta,
  INITIAL_POWER_PLANTS,
  PLANT_TYPE_OPTIONS,
  POWER_SYSTEM_OPTIONS,
  UNIT_LAYANAN_OPTIONS,
} from '../../data/powerPlantNetwork';
import {
  buildGoogleMapsSearchUrl,
  computePowerPlantNetworkSummary,
  formatGpsCoords,
  formatKw,
  formatPercentId,
} from '../../lib/powerPlantMetrics';
import { PowerPlantNode } from '../../types';
import {
  CardGridSkeleton,
  ConfirmDialog,
  EmptyState,
  MetricCard,
  SectionCard,
} from '../common/DashboardUI';
import { cn } from '../../lib/utils';

const plantFormSchema = z.object({
  namaPembangkit: z
    .string()
    .trim()
    .min(1, 'Nama pembangkit wajib diisi')
    .max(200, 'Maksimal 200 karakter'),
  unitLayanan: z
    .string()
    .trim()
    .min(1, 'Unit layanan wajib diisi')
    .max(200, 'Maksimal 200 karakter'),
  sistemKelistrikan: z
    .string()
    .trim()
    .min(1, 'Sistem kelistrikan wajib diisi')
    .max(128, 'Maksimal 128 karakter'),
  jenisPembangkit: z
    .string()
    .trim()
    .min(1, 'Jenis pembangkit wajib diisi')
    .max(32, 'Maksimal 32 karakter'),
  dmnKw: z.coerce.number().min(0, 'DMN tidak boleh negatif'),
  bebanPuncakKw: z.coerce.number().min(0, 'Beban puncak tidak boleh negatif'),
  latitude: z.coerce
    .number()
    .min(-90, 'Latitude antara -90 s.d. 90')
    .max(90, 'Latitude antara -90 s.d. 90'),
  longitude: z.coerce
    .number()
    .min(-180, 'Longitude antara -180 s.d. 180')
    .max(180, 'Longitude antara -180 s.d. 180'),
  alamat: z
    .string()
    .trim()
    .min(1, 'Alamat lokasi wajib diisi')
    .max(512, 'Maksimal 512 karakter'),
  showOnLanding: z.boolean(),
});

type PlantFormValues = z.infer<typeof plantFormSchema>;

const PowerPlantMapAdmin: React.FC = () => {
  const {
    plants,
    loading,
    error,
    isSeededInDb,
    seedInitialPlants,
    savePlant,
    togglePlantVisibility,
    deletePlant,
  } = usePowerPlants('admin', true);

  const [searchQuery, setSearchQuery] = useState('');
  const [systemFilter, setSystemFilter] = useState('Semua');
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [formOpen, setFormOpen] = useState(false);
  const [editingPlant, setEditingPlant] = useState<PowerPlantNode | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PowerPlantNode | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<PlantFormValues>({
    resolver: zodResolver(plantFormSchema) as any,
    defaultValues: {
      namaPembangkit: '',
      unitLayanan: 'ULPLTD Sei Raya',
      sistemKelistrikan: 'Sistem Khatulistiwa',
      jenisPembangkit: 'PLTD',
      dmnKw: 0,
      bebanPuncakKw: 0,
      latitude: -0.0024,
      longitude: 109.3275,
      alamat: '',
      showOnLanding: true,
    },
  });

  const watchLat = watch('latitude');
  const watchLng = watch('longitude');

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  const summary = useMemo(
    () => computePowerPlantNetworkSummary(plants),
    [plants]
  );

  const visibleCount = useMemo(
    () => plants.filter((p) => p.showOnLanding).length,
    [plants]
  );

  const missingDefaultsCount = useMemo(() => {
    const existingIds = new Set(plants.map((p) => p.plantId || p.id));
    return INITIAL_POWER_PLANTS.filter((p) => !existingIds.has(p.plantId)).length;
  }, [plants]);

  const filteredPlants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plants.filter((p) => {
      if (systemFilter !== 'Semua' && p.sistemKelistrikan !== systemFilter) return false;
      if (typeFilter !== 'Semua' && p.jenisPembangkit !== typeFilter) return false;
      if (!q) return true;
      return (
        p.namaPembangkit.toLowerCase().includes(q) ||
        p.unitLayanan.toLowerCase().includes(q) ||
        p.sistemKelistrikan.toLowerCase().includes(q) ||
        p.alamat.toLowerCase().includes(q)
      );
    });
  }, [plants, searchQuery, systemFilter, typeFilter]);

  const openCreateForm = () => {
    setEditingPlant(null);
    reset({
      namaPembangkit: '',
      unitLayanan: 'ULPLTD Sei Raya',
      sistemKelistrikan: 'Sistem Khatulistiwa',
      jenisPembangkit: 'PLTD',
      dmnKw: 0,
      bebanPuncakKw: 0,
      latitude: -0.0024,
      longitude: 109.3275,
      alamat: '',
      showOnLanding: true,
    });
    setFormOpen(true);
  };

  const openEditForm = (plant: PowerPlantNode) => {
    setEditingPlant(plant);
    reset({
      namaPembangkit: plant.namaPembangkit,
      unitLayanan: plant.unitLayanan,
      sistemKelistrikan: plant.sistemKelistrikan,
      jenisPembangkit: plant.jenisPembangkit,
      dmnKw: plant.dmnKw,
      bebanPuncakKw: plant.bebanPuncakKw,
      latitude: plant.latitude,
      longitude: plant.longitude,
      alamat: plant.alamat,
      showOnLanding: Boolean(plant.showOnLanding),
    });
    setFormOpen(true);
  };

  const onSubmit = async (values: PlantFormValues) => {
    setSaving(true);
    try {
      await savePlant(values, editingPlant);
      showToast(
        editingPlant
          ? `Data peta ${values.namaPembangkit} berhasil diperbarui.`
          : `Lokasi pembangkit ${values.namaPembangkit} berhasil ditambahkan ke peta.`
      );
      setFormOpen(false);
      setEditingPlant(null);
      reset();
    } finally {
      setSaving(false);
    }
  };

  const handleSeedInitial = async () => {
    setSeeding(true);
    try {
      const added = await seedInitialPlants();
      showToast(
        added && added > 0
          ? `${added} lokasi pembangkit resmi UP Kapuas berhasil disinkronkan ke Firestore.`
          : 'Konfigurasi data awal peta UP Kapuas telah disinkronkan.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleVisibility = async (plant: PowerPlantNode) => {
    const id = plant.plantId || plant.id || plant.namaPembangkit;
    setTogglingId(id);
    try {
      await togglePlantVisibility(plant);
      showToast(
        `${plant.namaPembangkit} sekarang ${
          plant.showOnLanding ? 'disembunyikan dari' : 'ditampilkan di'
        } Peta Landing Page.`
      );
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Lokasi Peta Terdaftar"
          value={plants.length}
          subtitle={`${visibleCount} tampil di Landing Page`}
          icon={Compass}
          accent="blue"
        />
        <MetricCard
          title="Total Sistem Kelistrikan"
          value={summary.totalSystems}
          subtitle="Khatulistiwa · Ketapang · Putussibau"
          icon={MapPin}
          accent="cyan"
        />
        <MetricCard
          title="Total DMN Peta"
          value={new Intl.NumberFormat('id-ID').format(Math.round(summary.totalDmnKw))}
          unit="KW"
          subtitle="Akumulasi kapasitas terdata"
          icon={Zap}
          accent="yellow"
        />
        <MetricCard
          title="Total Beban Puncak"
          value={new Intl.NumberFormat('id-ID').format(Math.round(summary.totalPeakLoadKw))}
          unit="KW"
          subtitle={`Utilisasi ${formatPercentId(summary.peakUtilizationPct, 1)}`}
          icon={Activity}
          accent="navy"
        />
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5 text-xs font-bold">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-xs font-bold">
          Terjadi kesalahan memuat data peta pembangkit: {error}
        </div>
      )}

      {/* Action Toolbar */}
      <SectionCard
        title="Kelola Titik Peta Visual Pembangkit (Landing Page)"
        subtitle="Tambah, edit koordinat GPS, kapasitas DMN/Beban Puncak, dan atur visibilitas titik pembangkit pada Peta Kalimantan Barat"
        icon={Compass}
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            {(missingDefaultsCount > 0 || !isSeededInDb) && (
              <button
                type="button"
                onClick={handleSeedInitial}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {seeding ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Database size={14} />
                )}
                <span>
                  {plants.length === 0
                    ? 'Inisialisasi 8 Data UP Kapuas'
                    : `Sinkronkan Data Default (${missingDefaultsCount})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus size={15} />
              <span>Tambah Titik Pembangkit</span>
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Search & Filter Controls */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama pembangkit, unit layanan, atau alamat..."
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={systemFilter}
                onChange={(e) => setSystemFilter(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                <option value="Semua">Semua Sistem Kelistrikan</option>
                {POWER_SYSTEM_OPTIONS.map((sys) => (
                  <option key={sys} value={sys}>
                    {sys}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                <option value="Semua">Semua Jenis Pembangkit</option>
                {PLANT_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Plant List */}
          {loading ? (
            <CardGridSkeleton count={4} />
          ) : plants.length === 0 ? (
            <EmptyState
              icon={Compass}
              title="Database peta pembangkit masih kosong"
              description="Klik 'Inisialisasi 8 Data UP Kapuas' untuk memuat data resmi 8 unit pembangkit pada 3 sistem kelistrikan ke Firestore, atau tambahkan lokasi baru secara manual."
              action={
                <button
                  type="button"
                  onClick={handleSeedInitial}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors"
                >
                  {seeding ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Database size={14} />
                  )}
                  <span>Inisialisasi 8 Data UP Kapuas</span>
                </button>
              }
            />
          ) : filteredPlants.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Tidak ada lokasi yang cocok"
              description="Coba ubah kata kunci pencarian atau pilih filter sistem kelistrikan lainnya."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPlants.map((plant) => {
                const sysMeta = getSystemVisualMeta(plant.sistemKelistrikan);
                const plantKey = plant.plantId || plant.id || plant.namaPembangkit;
                const dmn = Number(plant.dmnKw) || 0;
                const bp = Number(plant.bebanPuncakKw) || 0;
                const util = dmn > 0 ? Math.min(100, (bp / dmn) * 100) : 0;
                return (
                  <div
                    key={plantKey}
                    className={cn(
                      'rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all',
                      plant.showOnLanding
                        ? 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                        : 'bg-slate-50/80 dark:bg-slate-950/60 border-dashed border-slate-300 dark:border-slate-700 opacity-85'
                    )}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: sysMeta.strokeColor }}
                            />
                            <span className={cn('text-[10.5px] font-extrabold uppercase tracking-wider', sysMeta.badgeText)}>
                              {plant.sistemKelistrikan}
                            </span>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md text-[10px] font-extrabold',
                                plant.jenisPembangkit === 'PLTG'
                                  ? 'bg-[#F9D423] text-[#173B65]'
                                  : 'bg-[#0072BC] text-white'
                              )}
                            >
                              {plant.jenisPembangkit}
                            </span>
                          </div>
                          <h4 className="text-base font-extrabold text-[#173B65] dark:text-white truncate">
                            {plant.namaPembangkit}
                          </h4>
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {plant.unitLayanan}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleVisibility(plant)}
                            disabled={togglingId === plantKey}
                            title={
                              plant.showOnLanding
                                ? 'Sembunyikan dari Landing Page'
                                : 'Tampilkan di Landing Page'
                            }
                            className={cn(
                              'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors',
                              plant.showOnLanding
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300'
                            )}
                          >
                            {togglingId === plantKey ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : plant.showOnLanding ? (
                              <Eye size={12} />
                            ) : (
                              <EyeOff size={12} />
                            )}
                            <span>{plant.showOnLanding ? 'Tampil' : 'Tersembunyi'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditForm(plant)}
                            title="Edit Titik Pembangkit"
                            className="p-2 rounded-lg text-slate-400 hover:text-[#0072BC] hover:bg-[#EAF6FC] dark:hover:bg-slate-800 transition-colors"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(plant)}
                            title="Hapus Titik Pembangkit"
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 p-3 text-center">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-400">DMN</p>
                          <p className="text-xs font-extrabold font-mono tabular-nums text-[#173B65] dark:text-white mt-0.5">
                            {formatKw(dmn)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-400">Beban Puncak</p>
                          <p className="text-xs font-extrabold font-mono tabular-nums text-[#0072BC] dark:text-[#72C8F1] mt-0.5">
                            {formatKw(bp)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-400">Rasio</p>
                          <p className="text-xs font-extrabold font-mono tabular-nums text-[#173B65] dark:text-white mt-0.5">
                            {formatPercentId(util, 1)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <p className="line-clamp-2 leading-relaxed">{plant.alamat}</p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="font-mono text-[11px] text-slate-400">
                            {formatGpsCoords(plant.latitude, plant.longitude)}
                          </span>
                          <a
                            href={buildGoogleMapsSearchUrl(plant.latitude, plant.longitude)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                          >
                            <span>Cek Maps</span>
                            <ExternalLink size={11} />
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SectionCard>

      {/* Add / Edit Modal */}
      <AnimatePresence>
        {formOpen && (
          <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]/60">
                <div className="flex items-center gap-2.5">
                  <Gauge size={18} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  <div>
                    <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                      {editingPlant ? 'Edit Titik Peta Pembangkit' : 'Tambah Titik Peta Pembangkit'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Data akan tersinkronisasi ke Peta Visual Landing Page SIMAP
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Nama Pembangkit *
                    </label>
                    <input
                      type="text"
                      {...register('namaPembangkit')}
                      placeholder="Contoh: PLTD Sei Raya"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                    {errors.namaPembangkit && (
                      <p className="text-[11px] text-red-500 font-semibold">
                        {errors.namaPembangkit.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Unit Layanan *
                    </label>
                    <input
                      list="simap-ul-list"
                      {...register('unitLayanan')}
                      placeholder="Pilih atau ketik Unit Layanan"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                    <datalist id="simap-ul-list">
                      {UNIT_LAYANAN_OPTIONS.map((ul) => (
                        <option key={ul} value={ul} />
                      ))}
                    </datalist>
                    {errors.unitLayanan && (
                      <p className="text-[11px] text-red-500 font-semibold">
                        {errors.unitLayanan.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Sistem Kelistrikan *
                    </label>
                    <input
                      list="simap-sys-list"
                      {...register('sistemKelistrikan')}
                      placeholder="Pilih atau ketik Sistem"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                    <datalist id="simap-sys-list">
                      {POWER_SYSTEM_OPTIONS.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                    {errors.sistemKelistrikan && (
                      <p className="text-[11px] text-red-500 font-semibold">
                        {errors.sistemKelistrikan.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Jenis Pembangkit *
                    </label>
                    <select
                      {...register('jenisPembangkit')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                    >
                      {PLANT_TYPE_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    {errors.jenisPembangkit && (
                      <p className="text-[11px] text-red-500 font-semibold">
                        {errors.jenisPembangkit.message}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        DMN (KW) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        {...register('dmnKw')}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                      />
                      {errors.dmnKw && (
                        <p className="text-[11px] text-red-500 font-semibold">
                          {errors.dmnKw.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Beban Puncak (KW) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        {...register('bebanPuncakKw')}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                      />
                      {errors.bebanPuncakKw && (
                        <p className="text-[11px] text-red-500 font-semibold">
                          {errors.bebanPuncakKw.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Latitude GPS *
                    </label>
                    <input
                      type="number"
                      step="any"
                      {...register('latitude')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                    {errors.latitude && (
                      <p className="text-[11px] text-red-500 font-semibold">
                        {errors.latitude.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Longitude GPS *
                    </label>
                    <input
                      type="number"
                      step="any"
                      {...register('longitude')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                    {errors.longitude && (
                      <p className="text-[11px] text-red-500 font-semibold">
                        {errors.longitude.message}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-between text-[11px] bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 px-3.5 py-2 rounded-xl border border-[#72C8F1]/40">
                    <span className="font-mono text-[#173B65] dark:text-[#72C8F1]">
                      Pratinjau Koordinat: {formatGpsCoords(Number(watchLat), Number(watchLng))}
                    </span>
                    <a
                      href={buildGoogleMapsSearchUrl(Number(watchLat) || 0, Number(watchLng) || 0)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline inline-flex items-center gap-1"
                    >
                      Verifikasi di Google Maps <ExternalLink size={11} />
                    </a>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Alamat Lengkap Lokasi *
                    </label>
                    <textarea
                      rows={2}
                      {...register('alamat')}
                      placeholder="Masukkan alamat operasional lengkap pembangkit..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                    {errors.alamat && (
                      <p className="text-[11px] text-red-500 font-semibold">
                        {errors.alamat.message}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div>
                      <p className="text-xs font-bold text-[#173B65] dark:text-white">
                        Tampilkan pada Peta Visual Landing Page
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Aktifkan agar titik lokasi ini muncul di peta interaktif publik SIMAP
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      {...register('showOnLanding')}
                      className="w-4 h-4 accent-[#0072BC] rounded cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors disabled:opacity-50"
                  >
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{editingPlant ? 'Simpan Perubahan' : 'Simpan Titik Pembangkit'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={!!confirmDelete}
        title="Hapus Titik Peta Pembangkit?"
        description={
          confirmDelete ? (
            <>
              Anda akan menghapus lokasi{' '}
              <span className="font-bold text-[#173B65] dark:text-white">
                {confirmDelete.namaPembangkit}
              </span>{' '}
              dari peta visual Landing Page. Tindakan ini dicatat di Activity Log.
            </>
          ) : null
        }
        loading={deleting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setDeleting(true);
          try {
            await deletePlant(confirmDelete);
            showToast(`Lokasi ${confirmDelete.namaPembangkit} berhasil dihapus.`);
            setConfirmDelete(null);
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
};

export default PowerPlantMapAdmin;
