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
} from 'lucide-react';
import { WlaRoundingMode, WlaWorkTimeParams } from '../../types';
import {
  DEFAULT_WLA_WORKTIME_PARAMS,
  WLA_ROUNDING_OPTIONS,
} from '../../data/wlaConstants';
import {
  WlaWorkspaceEvaluation,
  applyHeadcountRounding,
  computeEffectiveWorkTime,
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
  const [catatanSimulasi, setCatatanSimulasi] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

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
    setCatatanSimulasi(src.catatanSimulasi || '');
    setSavedNotice('');
  }, [currentParams, studyId]);

  const canEdit = canManage && !isLocked;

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

  // Live what-if impact on total WLA headcount across evaluated positions
  const simulatedTotalWla = useMemo(() => {
    if (draftEffective.waktuKerjaEfektifMenit <= 0) return 0;
    return evaluation.jabatanEvaluations.reduce((sum, pos) => {
      const fte = pos.totalWorkhourMenit / draftEffective.waktuKerjaEfektifMenit;
      return sum + applyHeadcountRounding(fte, metodePembulatan);
    }, 0);
  }, [evaluation.jabatanEvaluations, draftEffective.waktuKerjaEfektifMenit, metodePembulatan]);

  const savedEffective = evaluation.effectiveWorkTime;
  const savedTotalWla = evaluation.kpis.totalKebutuhanPersonelWla;
  const deltaPersonel = simulatedTotalWla - savedTotalWla;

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
    setCatatanSimulasi(def.catatanSimulasi || '');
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
          catatanSimulasi: catatanSimulasi.trim() || null,
        },
        currentParams
      );
      setSavedNotice('Parameter SIMULASI waktu kerja efektif berhasil disimpan & diterapkan.');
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
            Parameter SIMULASI terkunci karena kajian berstatus <strong>Final</strong>. Anda tetap dapat menguji angka simulasi secara lokal atau membuat versi revisi baru.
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
          subtitle="Ubah asumsi hari kerja, cuti, hari libur, SPPD, kegiatan rutin, dan personal allowance"
          icon={Sliders}
          action={
            canEdit && (
              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold text-slate-600 dark:text-slate-300"
              >
                <RotateCcw size={13} />
                Reset Standar PLN NP
              </button>
            )
          }
        >
          <form onSubmit={handleSave} className="space-y-4">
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
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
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
            {/* Highlight Banner */}
            <div className="p-4 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/40">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                Waktu Kerja Efektif (Draft Simulasi)
              </p>
              <p className="text-2xl font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
                {fmt(draftEffective.waktuKerjaEfektifMenit, 0)} Menit / Thn
              </p>
              <p className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                {fmt(draftEffective.waktuKerjaEfektifJam, 1)} Jam/Thn ({draftEffective.persentaseWaktuEfektif}% dari waktu normal)
              </p>
            </div>

            {/* Breakdown Table */}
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

            {/* What-If Impact Box */}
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
    </div>
  );
};

export default WlaWorkTimeSimTab;
