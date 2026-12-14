import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Edit3,
  Trash2,
  Lock,
  Layers,
  Grid3X3,
  Upload,
  SlidersHorizontal,
} from 'lucide-react';
import { WlaRiskItem, WlaRiskLevel, WlaMitigationStatus } from '../../types';
import {
  WLA_MITIGATION_CATEGORIES,
  WLA_MITIGATION_STATUS_OPTIONS,
} from '../../data/wlaConstants';
import { WlaWorkspaceEvaluation } from '../../lib/wlaEngine';
import { ConfirmDialog, EmptyState, SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface WlaRiskTabProps {
  evaluation: WlaWorkspaceEvaluation;
  canManage: boolean;
  isLocked: boolean;
  onAddRisk: () => void;
  onEditRisk: (risk: WlaRiskItem) => void;
  onDeleteRisk: (risk: WlaRiskItem) => Promise<void>;
  onOpenImport?: () => void;
}

const WlaRiskTab: React.FC<WlaRiskTabProps> = ({
  evaluation,
  canManage,
  isLocked,
  onAddRisk,
  onEditRisk,
  onDeleteRisk,
  onOpenImport,
}) => {
  const [levelFilter, setLevelFilter] = useState<'ALL' | WlaRiskLevel>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WlaMitigationStatus>('ALL');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<WlaRiskItem | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  // Configurable risk score thresholds
  const [ekstremMin, setEkstremMin] = useState(16);
  const [tinggiMin, setTinggiMin] = useState(10);
  const [sedangMin, setSedangMin] = useState(5);

  const canEdit = canManage && !isLocked;

  const classifyScore = (score: number): WlaRiskLevel => {
    if (score >= ekstremMin) return 'Ekstrem';
    if (score >= tinggiMin) return 'Tinggi';
    if (score >= sedangMin) return 'Sedang';
    return 'Rendah';
  };

  const filteredRisks = useMemo(
    () =>
      evaluation.filteredRisks.filter((r) => {
        const dynamicLevel = classifyScore(r.riskScore);
        if (levelFilter !== 'ALL' && dynamicLevel !== levelFilter) return false;
        if (statusFilter !== 'ALL' && r.statusMitigasi !== statusFilter) return false;
        return true;
      }),
    [evaluation.filteredRisks, levelFilter, statusFilter, ekstremMin, tinggiMin, sedangMin]
  );

  // 5x5 Matrix grid counts: row = Likelihood 5 down to 1, col = Impact 1 to 5
  const matrixCounts = useMemo(() => {
    const counts = new Map<string, number>();
    evaluation.filteredRisks.forEach((r) => {
      const key = `${r.likelihood}-${r.impact}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [evaluation.filteredRisks]);

  const categoryCounts = useMemo(
    () =>
      WLA_MITIGATION_CATEGORIES.map((cat) => ({
        category: cat,
        count: evaluation.filteredRisks.filter((r) => r.kategoriMitigasi === cat).length,
      })),
    [evaluation.filteredRisks]
  );

  const levelBadgeClass = (lvl: WlaRiskLevel) => {
    switch (lvl) {
      case 'Ekstrem':
        return 'bg-red-600 text-white';
      case 'Tinggi':
        return 'bg-orange-600 text-white';
      case 'Sedang':
        return 'bg-amber-500 text-white';
      default:
        return 'bg-emerald-600 text-white';
    }
  };

  const cellTone = (l: number, i: number) => {
    const score = l * i;
    if (score >= ekstremMin) {
      return 'bg-red-100 dark:bg-red-950/60 text-red-900 dark:text-red-200 border-red-200 dark:border-red-800/70';
    }
    if (score >= tinggiMin) {
      return 'bg-orange-100 dark:bg-orange-950/55 text-orange-900 dark:text-orange-200 border-orange-200 dark:border-orange-800/70';
    }
    if (score >= sedangMin) {
      return 'bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800/70';
    }
    return 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/70';
  };

  return (
    <div className="space-y-6">
      {isLocked && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-center gap-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <Lock size={15} className="shrink-0" />
          <span>
            Daftar Analisis Risiko terkunci karena kajian berstatus <strong>Final</strong>.
          </span>
        </div>
      )}

      {/* Configurable Risk Thresholds Bar */}
      <div className="corporate-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#173B65] dark:text-slate-100">
          <SlidersHorizontal size={15} className="text-[#0072BC] shrink-0" />
          <span>Ambang Batas Skor Risiko (Matriks 5×5):</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
            Sedang ≥
            <input
              type="number"
              min={2}
              max={tinggiMin - 1}
              value={sedangMin}
              onChange={(e) =>
                setSedangMin(Math.max(2, Math.min(tinggiMin - 1, Number(e.target.value) || 5)))
              }
              className="w-14 px-2 py-1 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-center tabular-nums"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 font-bold text-orange-700 dark:text-orange-300">
            Tinggi ≥
            <input
              type="number"
              min={sedangMin + 1}
              max={ekstremMin - 1}
              value={tinggiMin}
              onChange={(e) =>
                setTinggiMin(
                  Math.max(sedangMin + 1, Math.min(ekstremMin - 1, Number(e.target.value) || 10))
                )
              }
              className="w-14 px-2 py-1 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-center tabular-nums"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 font-bold text-red-700 dark:text-red-300">
            Ekstrem ≥
            <input
              type="number"
              min={tinggiMin + 1}
              max={25}
              value={ekstremMin}
              onChange={(e) =>
                setEkstremMin(Math.max(tinggiMin + 1, Math.min(25, Number(e.target.value) || 16)))
              }
              className="w-14 px-2 py-1 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-center tabular-nums"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setSedangMin(5);
              setTinggiMin(10);
              setEkstremMin(16);
            }}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap"
          >
            Reset (5/10/16)
          </button>
        </div>
      </div>

      {/* 5x5 Matrix + Non-Headcount Mitigation Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <SectionCard
          className="lg:col-span-3"
          title="Matriks Risiko Beban Kerja (Likelihood × Impact)"
          subtitle="Distribusi skor risiko operasional, keselamatan kerja, dan SLA pada ruang lingkup terpilih"
          icon={Grid3X3}
        >
          <div className="space-y-2">
            <div className="grid grid-cols-6 gap-1.5 text-[10px] font-bold text-center text-slate-400">
              <div className="py-1 text-left">L \ I</div>
              {[1, 2, 3, 4, 5].map((imp) => (
                <div key={imp} className="py-1">
                  Impact {imp}
                </div>
              ))}
            </div>
            {[5, 4, 3, 2, 1].map((lik) => (
              <div key={lik} className="grid grid-cols-6 gap-1.5 items-center">
                <div className="text-[10px] font-bold text-slate-500">Prob {lik}</div>
                {[1, 2, 3, 4, 5].map((imp) => {
                  const cnt = matrixCounts.get(`${lik}-${imp}`) || 0;
                  const score = lik * imp;
                  return (
                    <div
                      key={imp}
                      className={cn(
                        'p-2 rounded-lg border text-center tabular-nums transition-all',
                        cellTone(lik, imp)
                      )}
                      title={`Likelihood ${lik} × Impact ${imp} = Skor ${score} (${classifyScore(score)}, ${cnt} risiko)`}
                    >
                      <p className="text-[9.5px] font-semibold opacity-70">{score}</p>
                      <p className="text-sm font-extrabold leading-tight">
                        {cnt > 0 ? cnt : '·'}
                      </p>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          className="lg:col-span-2"
          title="Strategi Mitigasi (Non-Headcount & SDM)"
          subtitle="Alternatif penyelesaian beban kerja tanpa harus selalu menambah personel"
          icon={Layers}
        >
          <div className="space-y-2.5">
            {categoryCounts.map((c) => {
              const total = evaluation.filteredRisks.length || 1;
              const pct = Math.round((c.count / total) * 100);
              return (
                <div key={c.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#173B65] dark:text-slate-200">
                      {c.category}
                    </span>
                    <span className="font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                      {c.count} Risiko
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#0072BC] rounded-full transition-all"
                      style={{ width: `${evaluation.filteredRisks.length > 0 ? pct : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      </div>

      {/* Filters & Add Button */}
      <div className="corporate-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as 'ALL' | WlaRiskLevel)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Level Risiko</option>
            <option value="Ekstrem">Ekstrem ({ekstremMin}–25)</option>
            <option value="Tinggi">Tinggi ({tinggiMin}–{ekstremMin - 1})</option>
            <option value="Sedang">Sedang ({sedangMin}–{tinggiMin - 1})</option>
            <option value="Rendah">Rendah (1–{sedangMin - 1})</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | WlaMitigationStatus)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Status Mitigasi</option>
            {WLA_MITIGATION_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                <Upload size={14} />
                Impor Excel
              </button>
            )}
            <button
              type="button"
              onClick={onAddRisk}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              <Plus size={14} />
              Tambah Identifikasi Risiko
            </button>
          </div>
        )}
      </div>

      {/* Risk Register Table */}
      <SectionCard
        title="Register Analisis Risiko Beban Kerja (Analisa Resiko)"
        subtitle={`${filteredRisks.length} identifikasi risiko aktif pada kajian ini`}
        icon={ShieldAlert}
        bodyClassName="p-0"
      >
        {filteredRisks.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ShieldAlert}
              title="Belum Ada Data Risiko Beban Kerja"
              description="Tambahkan identifikasi risiko beban kerja & rencana mitigasi atau impor dari sheet Analisa Resiko."
              action={
                canEdit && onOpenImport ? (
                  <button
                    type="button"
                    onClick={onOpenImport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <Upload size={14} />
                    Impor Excel Analisa Resiko
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1220px]">
              <thead>
                <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">Unit / Lokasi / Jabatan / GAP</th>
                  <th className="py-3 px-3">Risiko &amp; Penyebab</th>
                  <th className="py-3 px-3">Dampak</th>
                  <th className="py-3 px-3">Mitigasi &amp; Tindak Lanjut</th>
                  <th className="py-3 px-3">PIC</th>
                  <th className="py-3 px-3 text-center">L × I</th>
                  <th className="py-3 px-3">Level</th>
                  <th className="py-3 px-3">Status</th>
                  {canEdit && <th className="py-3 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px] align-top">
                {filteredRisks.map((r, idx) => {
                  const dynLevel = classifyScore(r.riskScore);
                  return (
                    <tr key={r.riskId} className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-bold text-slate-400 tabular-nums">
                        {r.nomorUrut || idx + 1}
                      </td>
                      <td className="py-3 px-3 min-w-[200px] space-y-1">
                        <p className="font-extrabold text-[#173B65] dark:text-white">
                          {r.namaJabatan}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {r.unitKerja} · {r.bidang}
                        </p>
                        {r.lokasiPembangkit && r.lokasiPembangkit !== '-' && (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9.5px] font-bold text-slate-600 dark:text-slate-300 mr-1">
                            {r.lokasiPembangkit}
                          </span>
                        )}
                        {typeof r.gapPersonel === 'number' && (
                          <span
                            className={cn(
                              'inline-block px-1.5 py-0.5 rounded text-[9.5px] font-extrabold tabular-nums',
                              r.gapPersonel > 0
                                ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                                : r.gapPersonel < 0
                                ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            )}
                          >
                            {r.gapPersonel > 0
                              ? `GAP +${r.gapPersonel} Org`
                              : r.gapPersonel < 0
                              ? `Surplus ${Math.abs(r.gapPersonel)} Org`
                              : 'GAP 0'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-[240px]">
                        <p className="font-bold text-[#173B65] dark:text-slate-100">
                          {r.risikoBebanKerja}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          <strong>Penyebab:</strong> {r.penyebabRisiko}
                        </p>
                      </td>
                      <td className="py-3 px-3 max-w-[200px] text-slate-600 dark:text-slate-300">
                        {r.dampak}
                      </td>
                      <td className="py-3 px-3 max-w-[280px] space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold">
                          {r.kategoriMitigasi}
                        </span>
                        <p className="text-slate-700 dark:text-slate-200">{r.mitigasi}</p>
                        {r.rekomendasiTindakLanjut && (
                          <p className="text-[10px] text-[#0072BC] dark:text-[#72C8F1] font-semibold">
                            Tindak Lanjut: {r.rekomendasiTindakLanjut}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-200 max-w-[140px]">
                        {r.pic}
                      </td>
                      <td className="py-3 px-3 text-center font-extrabold tabular-nums whitespace-nowrap">
                        {r.likelihood} × {r.impact} = {r.riskScore}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[10px] font-extrabold',
                            levelBadgeClass(dynLevel)
                          )}
                        >
                          {dynLevel}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-bold text-slate-600 dark:text-slate-300">
                        {r.statusMitigasi}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditRisk(r)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#0072BC] hover:bg-[#EAF6FC] dark:hover:bg-slate-800"
                              title="Edit Risiko"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTarget(r)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                              title="Hapus Risiko"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <ConfirmDialog
        open={!!confirmDeleteTarget}
        title="Hapus Analisis Risiko?"
        description={
          confirmDeleteTarget
            ? `Risiko "${confirmDeleteTarget.risikoBebanKerja}" pada jabatan ${confirmDeleteTarget.namaJabatan} akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        loading={busyDelete}
        onCancel={() => setConfirmDeleteTarget(null)}
        onConfirm={async () => {
          if (!confirmDeleteTarget) return;
          setBusyDelete(true);
          try {
            await onDeleteRisk(confirmDeleteTarget);
            setConfirmDeleteTarget(null);
          } finally {
            setBusyDelete(false);
          }
        }}
      />
    </div>
  );
};

export default WlaRiskTab;
