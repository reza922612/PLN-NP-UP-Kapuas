import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  RotateCcw,
  Save,
  Loader2,
  CheckCircle2,
  Lock,
  Calculator,
  Sliders,
  Plus,
  Trash2,
  Sparkles,
  Building2,
} from 'lucide-react';
import {
  SppdUnitWork,
  WlaBidangWorkTimeOverride,
  WlaRoundingMode,
  WlaWorkTimeParams,
} from '../../types';
import {
  DEFAULT_WLA_WORKTIME_PARAMS,
  WLA_ROUNDING_OPTIONS,
  WLA_UNITS,
  WLA_WORKTIME_PRESETS,
  getAllBidangOptionsForUnit,
} from '../../data/wlaConstants';
import {
  WlaWorkspaceEvaluation,
  applyHeadcountRounding,
  computeEffectiveWorkTime,
  simulateWhatIfScenario,
} from '../../lib/wlaEngine';
import { SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface WlaWorkTimeSimTabProps {
  studyId: string;
  tahunKajian: number;
  currentParams: WlaWorkTimeParams | null;
  evaluation: WlaWorkspaceEvaluation;
  canManage: boolean;
  isLocked: boolean;
  onSaveParams: (
    studyId: string,
    input: Omit<
      WlaWorkTimeParams,
      'id' | 'paramId' | 'studyId' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: WlaWorkTimeParams | null
  ) => Promise<void>;
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const WlaWorkTimeSimTab: React.FC<WlaWorkTimeSimTabProps> = ({
  studyId,
  tahunKajian,
  currentParams,
  evaluation,
  canManage,
  isLocked,
  onSaveParams,
}) => {
  const [hariKerjaPertahun, setHariKerjaPertahun] = useState(260);
  const [cutiTahunan, setCutiTahunan] = useState(12);
  const [cutiBesar, setCutiBesar] = useState(0);
  const [hariLiburNasional, setHariLiburNasional] = useState(16);
  const [estimasiSppdDinasLuar, setEstimasiSppdDinasLuar] = useState(6);
  const [upacaraNasional, setUpacaraNasional] = useState(4);
  const [kegiatanRutinPerusahaan, setKegiatanRutinPerusahaan] = useState(6);
  const [kelonggaranPribadiPct, setKelonggaranPribadiPct] = useState(5);
  const [jamKerjaPerHari, setJamKerjaPerHari] = useState(8);
  const [metodePembulatan, setMetodePembulatan] = useState<WlaRoundingMode>('ceil');
  const [skenarioLabel, setSkenarioLabel] = useState('Standar 8 Jam Kerja/Hari');
  const [bidangOverrides, setBidangOverrides] = useState<WlaBidangWorkTimeOverride[]>([]);
  const [catatanSimulasi, setCatatanSimulasi] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  // New Bidang Override Editor state
  const [ovUnit, setOvUnit] = useState<SppdUnitWork>('UP Kapuas');
  const [ovBidang, setOvBidang] = useState('Bidang Operasi');
  const [ovHours, setOvHours] = useState(6);
  const [ovAllowance, setOvAllowance] = useState(5);
  const [ovCatatan, setOvCatatan] = useState('');

  // Interactive What-If Simulator state
  const [whatIfHours, setWhatIfHours] = useState(6);
  const [whatIfAllowance, setWhatIfAllowance] = useState(5);
  const [workloadMultiplierPct, setWorkloadMultiplierPct] = useState(100);
  const [additionalPersonnel, setAdditionalPersonnel] = useState(0);
  const [whatIfRounding, setWhatIfRounding] = useState<WlaRoundingMode>('ceil');

  useEffect(() => {
    const src = currentParams || DEFAULT_WLA_WORKTIME_PARAMS;
    setHariKerjaPertahun(src.hariKerjaPertahun);
    setCutiTahunan(src.cutiTahunan);
    setCutiBesar(src.cutiBesar);
    setHariLiburNasional(src.hariLiburNasional);
    setEstimasiSppdDinasLuar(src.estimasiSppdDinasLuar);
    setUpacaraNasional(src.upacaraNasional);
    setKegiatanRutinPerusahaan(src.kegiatanRutinPerusahaan);
    setKelonggaranPribadiPct(src.kelonggaranPribadiPct);
    setJamKerjaPerHari(src.jamKerjaPerHari);
    setMetodePembulatan(src.metodePembulatan || 'ceil');
    setSkenarioLabel(src.skenarioLabel || `${src.jamKerjaPerHari} Jam Kerja/Hari`);
    setBidangOverrides(Array.isArray(src.bidangOverrides) ? src.bidangOverrides : []);
    setCatatanSimulasi(src.catatanSimulasi || '');
    setWhatIfHours(src.jamKerjaPerHari);
    setWhatIfAllowance(src.kelonggaranPribadiPct);
    setWhatIfRounding(src.metodePembulatan || 'ceil');
    setSavedNotice('');
  }, [currentParams, studyId]);

  const canEdit = canManage && !isLocked;

  const ovBidangOptions = useMemo(() => getAllBidangOptionsForUnit(ovUnit), [ovUnit]);

  useEffect(() => {
    if (!ovBidangOptions.includes(ovBidang)) {
      setOvBidang(ovBidangOptions[0] || 'Bidang Operasi');
    }
  }, [ovBidangOptions, ovBidang]);

  const draftEffective = useMemo(
    () =>
      computeEffectiveWorkTime({
        hariKerjaPertahun,
        cutiTahunan,
        cutiBesar,
        hariLiburNasional,
        estimasiSppdDinasLuar,
        upacaraNasional,
        kegiatanRutinPerusahaan,
        kelonggaranPribadiPct,
        jamKerjaPerHari,
        menitKerjaPerHari: Math.round(jamKerjaPerHari * 60),
      }),
    [
      hariKerjaPertahun,
      cutiTahunan,
      cutiBesar,
      hariLiburNasional,
      estimasiSppdDinasLuar,
      upacaraNasional,
      kegiatanRutinPerusahaan,
      kelonggaranPribadiPct,
      jamKerjaPerHari,
    ]
  );

  // Live impact on total WLA headcount across evaluated positions (respecting overrides when applicable)
  const simulatedTotalWla = useMemo(() => {
    if (draftEffective.waktuKerjaEfektifMenit <= 0) return 0;
    return evaluation.jabatanEvaluations.reduce((sum, pos) => {
      const ov = bidangOverrides.find(
        (o) =>
          o.unitKerja === pos.unitKerja &&
          o.bidang.toLowerCase() === pos.bidang.toLowerCase()
      );
      const effMenit = ov
        ? computeEffectiveWorkTime({
            hariKerjaPertahun,
            cutiTahunan,
            cutiBesar,
            hariLiburNasional,
            estimasiSppdDinasLuar,
            upacaraNasional,
            kegiatanRutinPerusahaan,
            kelonggaranPribadiPct: ov.kelonggaranPribadiPct,
            jamKerjaPerHari: ov.jamKerjaPerHari,
          }).waktuKerjaEfektifMenit
        : draftEffective.waktuKerjaEfektifMenit;
      const fte = effMenit > 0 ? pos.totalWorkhourMenit / effMenit : 0;
      return sum + applyHeadcountRounding(fte, metodePembulatan);
    }, 0);
  }, [
    evaluation.jabatanEvaluations,
    draftEffective.waktuKerjaEfektifMenit,
    metodePembulatan,
    bidangOverrides,
    hariKerjaPertahun,
    cutiTahunan,
    cutiBesar,
    hariLiburNasional,
    estimasiSppdDinasLuar,
    upacaraNasional,
    kegiatanRutinPerusahaan,
  ]);

  const whatIfComparison = useMemo(
    () =>
      simulateWhatIfScenario(
        evaluation,
        {
          hariKerjaPertahun,
          cutiTahunan,
          cutiBesar,
          hariLiburNasional,
          estimasiSppdDinasLuar,
          upacaraNasional,
          kegiatanRutinPerusahaan,
          kelonggaranPribadiPct,
          jamKerjaPerHari,
          metodePembulatan,
        },
        {
          jamKerjaPerHari: whatIfHours,
          kelonggaranPribadiPct: whatIfAllowance,
          workloadMultiplierPct,
          additionalPersonnel,
          metodePembulatan: whatIfRounding,
        }
      ),
    [
      evaluation,
      hariKerjaPertahun,
      cutiTahunan,
      cutiBesar,
      hariLiburNasional,
      estimasiSppdDinasLuar,
      upacaraNasional,
      kegiatanRutinPerusahaan,
      kelonggaranPribadiPct,
      jamKerjaPerHari,
      metodePembulatan,
      whatIfHours,
      whatIfAllowance,
      workloadMultiplierPct,
      additionalPersonnel,
      whatIfRounding,
    ]
  );

  const savedEffective = evaluation.effectiveWorkTime;
  const savedTotalWla = evaluation.kpis.totalKebutuhanPersonelWla;
  const deltaPersonel = simulatedTotalWla - savedTotalWla;

  const handleApplyPreset = (preset: (typeof WLA_WORKTIME_PRESETS)[number]) => {
    setJamKerjaPerHari(preset.jamKerjaPerHari);
    setKelonggaranPribadiPct(preset.kelonggaranPribadiPct);
    setSkenarioLabel(preset.label);
  };

  const handleResetDefault = () => {
    const def = DEFAULT_WLA_WORKTIME_PARAMS;
    setHariKerjaPertahun(def.hariKerjaPertahun);
    setCutiTahunan(def.cutiTahunan);
    setCutiBesar(def.cutiBesar);
    setHariLiburNasional(def.hariLiburNasional);
    setEstimasiSppdDinasLuar(def.estimasiSppdDinasLuar);
    setUpacaraNasional(def.upacaraNasional);
    setKegiatanRutinPerusahaan(def.kegiatanRutinPerusahaan);
    setKelonggaranPribadiPct(def.kelonggaranPribadiPct);
    setJamKerjaPerHari(def.jamKerjaPerHari);
    setMetodePembulatan(def.metodePembulatan);
    setSkenarioLabel(def.skenarioLabel || 'Standar 8 Jam Kerja/Hari');
    setBidangOverrides([]);
    setCatatanSimulasi(def.catatanSimulasi || '');
  };

  const handleAddOverride = () => {
    if (!canEdit) return;
    const entry: WlaBidangWorkTimeOverride = {
      unitKerja: ovUnit,
      bidang: ovBidang,
      jamKerjaPerHari: Math.max(1, Math.min(24, Number(ovHours) || 6)),
      kelonggaranPribadiPct: Math.max(0, Math.min(50, Number(ovAllowance) || 5)),
      ...(ovCatatan.trim() ? { catatan: ovCatatan.trim() } : {}),
    };
    setBidangOverrides((prev) => {
      const filtered = prev.filter(
        (p) =>
          !(
            p.unitKerja === entry.unitKerja &&
            p.bidang.toLowerCase() === entry.bidang.toLowerCase()
          )
      );
      return [...filtered, entry];
    });
    setOvCatatan('');
  };

  const handleRemoveOverride = (unitKerja: SppdUnitWork, bidang: string) => {
    setBidangOverrides((prev) =>
      prev.filter(
        (p) => !(p.unitKerja === unitKerja && p.bidang.toLowerCase() === bidang.toLowerCase())
      )
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setSavedNotice('');
    try {
      await onSaveParams(
        studyId,
        {
          tahunKajian,
          hariKerjaPertahun,
          cutiTahunan,
          cutiBesar,
          hariLiburNasional,
          estimasiSppdDinasLuar,
          upacaraNasional,
          kegiatanRutinPerusahaan,
          kelonggaranPribadiPct,
          jamKerjaPerHari,
          menitKerjaPerHari: Math.round(jamKerjaPerHari * 60),
          metodePembulatan,
          skenarioLabel: skenarioLabel.trim() || `${jamKerjaPerHari} Jam Kerja/Hari`,
          bidangOverrides,
          catatanSimulasi: catatanSimulasi.trim() || null,
        },
        currentParams
      );
      setSavedNotice('Parameter SIMULASI waktu kerja efektif & override bidang berhasil disimpan dan diterapkan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {isLocked && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-center gap-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <Lock size={15} className="shrink-0" />
          <span>
            Parameter SIMULASI terkunci karena kajian berstatus <strong>Final</strong>. Anda tetap dapat menggunakan Simulator What-If di bawah secara lokal atau membuat versi revisi baru.
          </span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 size={16} />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Editable Form */}
        <SectionCard
          className="lg:col-span-3"
          title="Parameter Simulasi Waktu Kerja Efektif (Sheet SIMULASI)"
          subtitle="Preset 8 Jam / 6 Jam / 7 Jam kerja efektif, hari pengurang, allowance, dan penyesuaian khusus per Bidang"
          icon={Sliders}
          action={
            canEdit && (
              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
              >
                <RotateCcw size={13} />
                Reset Standar PLN NP
              </button>
            )
          }
        >
          <form onSubmit={handleSave} className="space-y-5">
            {/* Quick Presets */}
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Preset Cepat Skenario Waktu Kerja Efektif
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {WLA_WORKTIME_PRESETS.map((preset) => {
                  const isActivePreset =
                    jamKerjaPerHari === preset.jamKerjaPerHari &&
                    kelonggaranPribadiPct === preset.kelonggaranPribadiPct;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleApplyPreset(preset)}
                      className={cn(
                        'p-3 rounded-xl border text-left transition-all',
                        isActivePreset
                          ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 border-[#0072BC] text-[#173B65] dark:text-white'
                          : 'bg-[#F8FBFD] dark:bg-[#091426] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#0072BC]/40'
                      )}
                    >
                      <p className="text-xs font-extrabold">{preset.label}</p>
                      <p className="text-[10.5px] opacity-80 mt-0.5 leading-snug">{preset.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Label Skenario Aktif
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={skenarioLabel}
                onChange={(e) => setSkenarioLabel(e.target.value)}
                placeholder="Contoh: Standar 8 Jam Kerja / Simulasi 6 Jam Efektif"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Hari Kerja / Tahun
                </label>
                <input
                  type="number"
                  min={1}
                  max={366}
                  disabled={!canEdit}
                  value={hariKerjaPertahun}
                  onChange={(e) => setHariKerjaPertahun(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Cuti Tahunan (Hari)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canEdit}
                  value={cutiTahunan}
                  onChange={(e) => setCutiTahunan(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Cuti Besar (Hari)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canEdit}
                  value={cutiBesar}
                  onChange={(e) => setCutiBesar(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Hari Libur Nasional (Hari)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canEdit}
                  value={hariLiburNasional}
                  onChange={(e) => setHariLiburNasional(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Estimasi SPPD / Dinas (Hari)
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  disabled={!canEdit}
                  value={estimasiSppdDinasLuar}
                  onChange={(e) =>
                    setEstimasiSppdDinasLuar(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Upacara Nasional (Hari)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  disabled={!canEdit}
                  value={upacaraNasional}
                  onChange={(e) => setUpacaraNasional(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Kegiatan Rutin / Senam (Hari)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  disabled={!canEdit}
                  value={kegiatanRutinPerusahaan}
                  onChange={(e) =>
                    setKegiatanRutinPerusahaan(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Personal Allowance (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  disabled={!canEdit}
                  value={kelonggaranPribadiPct}
                  onChange={(e) =>
                    setKelonggaranPribadiPct(
                      Math.max(0, Math.min(50, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Jam Kerja / Hari
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  step="0.5"
                  disabled={!canEdit}
                  value={jamKerjaPerHari}
                  onChange={(e) =>
                    setJamKerjaPerHari(Math.max(1, Math.min(24, Number(e.target.value) || 8)))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-2">
                Metode Pembulatan Kebutuhan Personel
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {WLA_ROUNDING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setMetodePembulatan(opt.value)}
                    className={cn(
                      'p-3 rounded-xl border text-left transition-all',
                      metodePembulatan === opt.value
                        ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 border-[#0072BC] text-[#173B65] dark:text-white'
                        : 'bg-[#F8FBFD] dark:bg-[#091426] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    <p className="text-xs font-extrabold">{opt.label}</p>
                    <p className="text-[10.5px] opacity-80 mt-0.5 leading-snug">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Per-Bidang Overrides */}
            <div className="p-4 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 size={14} className="text-[#0072BC]" />
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                    Override Waktu Kerja Khusus per Bidang ({bidangOverrides.length})
                  </p>
                </div>
                <span className="text-[10px] text-slate-400">
                  Opsional untuk unit/bidang dengan jam efektif berbeda
                </span>
              </div>

              {canEdit && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">
                      Unit Kerja
                    </label>
                    <select
                      value={ovUnit}
                      onChange={(e) => setOvUnit(e.target.value as SppdUnitWork)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                    >
                      {WLA_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">
                      Bidang
                    </label>
                    <select
                      value={ovBidang}
                      onChange={(e) => setOvBidang(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                    >
                      {ovBidangOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">
                      Jam/Hari
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      step="0.5"
                      value={ovHours}
                      onChange={(e) => setOvHours(Number(e.target.value) || 6)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">
                      Allow (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={ovAllowance}
                      onChange={(e) => setOvAllowance(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddOverride}
                      className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0072BC] hover:bg-[#173B65] text-white text-[11px] font-bold whitespace-nowrap"
                    >
                      <Plus size={12} />
                      Tambah
                    </button>
                  </div>
                  <div className="sm:col-span-12">
                    <input
                      type="text"
                      value={ovCatatan}
                      onChange={(e) => setOvCatatan(e.target.value)}
                      placeholder="Catatan penyesuaian bidang (opsional, misal: waktu perjalanan ke lokasi pembangkit)..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px]"
                    />
                  </div>
                </div>
              )}

              {bidangOverrides.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {bidangOverrides.map((ov) => (
                    <div
                      key={`${ov.unitKerja}-${ov.bidang}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-extrabold text-[#173B65] dark:text-white">
                          {ov.unitKerja} · {ov.bidang}
                        </span>
                        <span className="ml-2 font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {ov.jamKerjaPerHari} jam/hari · allowance {ov.kelonggaranPribadiPct}%
                        </span>
                        {ov.catatan && (
                          <span className="block text-[10px] text-slate-400 truncate">
                            {ov.catatan}
                          </span>
                        )}
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOverride(ov.unitKerja, ov.bidang)}
                          className="p-1 rounded text-slate-400 hover:text-red-600 shrink-0"
                          title="Hapus Override"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Catatan Asumsi Simulasi
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={catatanSimulasi}
                onChange={(e) => setCatatanSimulasi(e.target.value)}
                placeholder="Dokumentasikan dasar kebijakan jam kerja efektif..."
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>

            {canEdit && (
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Simpan &amp; Terapkan Parameter Simulasi
                </button>
              </div>
            )}
          </form>
        </SectionCard>

        {/* Live Calculation Comparison Panel */}
        <SectionCard
          className="lg:col-span-2"
          title="Hasil Waktu Kerja Efektif & Simulasi Dampak"
          subtitle="Perbandingan waktu normal vs waktu kerja efektif per pegawai per tahun"
          icon={Calculator}
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/40">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                Waktu Kerja Efektif ({skenarioLabel || 'Draft Simulasi'})
              </p>
              <p className="text-2xl font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
                {fmt(draftEffective.waktuKerjaEfektifMenit, 0)} Menit / Thn
              </p>
              <p className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                {fmt(draftEffective.waktuKerjaEfektifJam, 1)} Jam/Thn ({draftEffective.persentaseWaktuEfektif}% dari waktu normal)
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Hari Kerja Normal / Thn</span>
                <span className="font-bold text-[#173B65] dark:text-slate-100">
                  {draftEffective.hariKerjaPertahun} Hari
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Total Hari Pengurang</span>
                <span className="font-bold text-red-600 dark:text-red-400">
                  -{draftEffective.totalHariPengurang} Hari
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Hari Kerja Efektif Bersih</span>
                <span className="font-extrabold text-[#173B65] dark:text-slate-100">
                  {draftEffective.hariKerjaEfektif} Hari
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Waktu Normal (Menit / Jam)</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {fmt(draftEffective.waktuKerjaNormalMenit)} mnt ({fmt(draftEffective.waktuKerjaNormalJam, 1)} jam)
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Sebelum Allowance</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {fmt(draftEffective.waktuSebelumAllowanceMenit)} mnt
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Potongan Allowance ({kelonggaranPribadiPct}%)</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  -{fmt(draftEffective.potonganAllowanceMenit)} mnt
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                <Clock size={14} className="text-[#0072BC]" />
                <span>Simulasi Dampak Kebutuhan Personel WLA</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="p-2.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Tersimpan Saat Ini</p>
                  <p className="text-lg font-extrabold text-[#173B65] dark:text-white mt-0.5">
                    {savedTotalWla} Org
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {fmt(savedEffective.waktuKerjaEfektifJam, 1)} jam/org
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-[#0072BC]/40">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC]">Proyeksi Draft Ini</p>
                  <p className="text-lg font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-0.5">
                    {simulatedTotalWla} Org
                  </p>
                  <p
                    className={cn(
                      'text-[10px] font-bold',
                      deltaPersonel > 0
                        ? 'text-red-600'
                        : deltaPersonel < 0
                        ? 'text-emerald-600'
                        : 'text-slate-400'
                    )}
                  >
                    Selisih: {deltaPersonel > 0 ? `+${deltaPersonel}` : deltaPersonel} org
                  </p>
                </div>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Interactive What-If Scenario Simulator */}
      <SectionCard
        title="Simulator Skenario What-If Kebutuhan FTK & Utilisasi"
        subtitle="Uji sensitivitas beban kerja, perubahan jam kerja efektif (misal 8 jam vs 6 jam), dan skenario penambahan/pengurangan personel tanpa mengubah data tersimpan"
        icon={Sparkles}
        action={
          <button
            type="button"
            onClick={() => {
              setWhatIfHours(jamKerjaPerHari);
              setWhatIfAllowance(kelonggaranPribadiPct);
              setWorkloadMultiplierPct(100);
              setAdditionalPersonnel(0);
              setWhatIfRounding(metodePembulatan);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
          >
            Reset Simulator
          </button>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-bold text-[#173B65] dark:text-slate-200">
                  Jam Kerja Efektif / Hari
                </span>
                <span className="font-extrabold text-[#0072BC] tabular-nums">
                  {whatIfHours} Jam
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={10}
                step={0.5}
                value={whatIfHours}
                onChange={(e) => setWhatIfHours(Number(e.target.value))}
                className="w-full accent-[#0072BC]"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
                <span>4 Jam</span>
                <span>6 Jam</span>
                <span>8 Jam</span>
                <span>10 Jam</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-bold text-[#173B65] dark:text-slate-200">
                  Personal Allowance
                </span>
                <span className="font-extrabold text-[#0072BC] tabular-nums">
                  {whatIfAllowance}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={1}
                value={whatIfAllowance}
                onChange={(e) => setWhatIfAllowance(Number(e.target.value))}
                className="w-full accent-[#0072BC]"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
                <span>0%</span>
                <span>5%</span>
                <span>15%</span>
                <span>25%</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-bold text-[#173B65] dark:text-slate-200">
                  Proyeksi Volume Beban Kerja
                </span>
                <span className="font-extrabold text-[#0072BC] tabular-nums">
                  {workloadMultiplierPct}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={180}
                step={5}
                value={workloadMultiplierPct}
                onChange={(e) => setWorkloadMultiplierPct(Number(e.target.value))}
                className="w-full accent-[#0072BC]"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
                <span>50%</span>
                <span>100% (Aktual)</span>
                <span>140%</span>
                <span>180%</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-bold text-[#173B65] dark:text-slate-200">
                  Simulasi Penambahan / Pengurangan Personel
                </span>
                <span className="font-extrabold text-[#0072BC] tabular-nums">
                  {additionalPersonnel > 0 ? `+${additionalPersonnel}` : additionalPersonnel} Org
                </span>
              </div>
              <input
                type="range"
                min={-15}
                max={40}
                step={1}
                value={additionalPersonnel}
                onChange={(e) => setAdditionalPersonnel(Number(e.target.value))}
                className="w-full accent-[#0072BC]"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
                <span>-15 Org</span>
                <span>0</span>
                <span>+20 Org</span>
                <span>+40 Org</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3 tabular-nums">
            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-400">Jam Efektif / Org</p>
              <p className="text-lg font-extrabold text-[#173B65] dark:text-white mt-0.5">
                {fmt(whatIfComparison.scenarioEffectiveHours, 1)} Jam
              </p>
              <p className="text-[10px] text-slate-400">
                Baseline: {fmt(whatIfComparison.baselineEffectiveHours, 1)} jam
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-400">Kebutuhan WLA Skenario</p>
              <p className="text-lg font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-0.5">
                {whatIfComparison.scenarioKebutuhanWla} Org
              </p>
              <p className="text-[10px] text-slate-400">
                Baseline: {whatIfComparison.baselineKebutuhanWla} org
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                GAP (Kebutuhan − Existing)
              </p>
              <p
                className={cn(
                  'text-lg font-extrabold mt-0.5',
                  whatIfComparison.scenarioGap > 0
                    ? 'text-red-600 dark:text-red-400'
                    : whatIfComparison.scenarioGap < 0
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                )}
              >
                {whatIfComparison.scenarioGap > 0
                  ? `+${whatIfComparison.scenarioGap}`
                  : whatIfComparison.scenarioGap}{' '}
                Org
              </p>
              <p className="text-[10px] text-slate-400">
                {whatIfComparison.scenarioGap > 0
                  ? 'Kekurangan Personel'
                  : whatIfComparison.scenarioGap < 0
                  ? 'Surplus Kapasitas'
                  : 'Terpenuhi'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-400">Utilisasi Skenario</p>
              <p
                className={cn(
                  'text-lg font-extrabold mt-0.5',
                  whatIfComparison.scenarioUtilisasiPct > 110
                    ? 'text-red-600 dark:text-red-400'
                    : whatIfComparison.scenarioUtilisasiPct >= 80
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                )}
              >
                {whatIfComparison.scenarioUtilisasiPct}%
              </p>
              <p className="text-[10px] text-slate-400">
                Existing simulasi: {whatIfComparison.scenarioExisting} org
              </p>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

export default WlaWorkTimeSimTab;
