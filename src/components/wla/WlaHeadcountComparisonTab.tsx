import React, { useMemo, useState } from 'react';
import {
  Users,
  CheckCircle2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Search,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { WlaJabatanEvaluation, WlaWorkspaceEvaluation } from '../../lib/wlaEngine';
import { formatHeadcountModeLabel } from '../../lib/wlaExport';
import { ConfirmDialog, EmptyState, SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface WlaHeadcountComparisonTabProps {
  studyId: string;
  evaluation: WlaWorkspaceEvaluation;
  canManage: boolean;
  onSyncToFtk: (
    studyId: string,
    selectedPositions: WlaJabatanEvaluation[]
  ) => Promise<{ updated: number; created: number }>;
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const WlaHeadcountComparisonTab: React.FC<WlaHeadcountComparisonTabProps> = ({
  studyId,
  evaluation,
  canManage,
  onSyncToFtk,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'Kekurangan Personel' | 'Kebutuhan Terpenuhi' | 'Kelebihan Personel'
  >('ALL');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState('');

  const modeLabel = formatHeadcountModeLabel(evaluation.headcountMode);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluation.jabatanEvaluations.filter((pos) => {
      if (statusFilter !== 'ALL' && pos.statusKebutuhan !== statusFilter) return false;
      if (!q) return true;
      return (
        pos.namaJabatan.toLowerCase().includes(q) ||
        pos.unitKerja.toLowerCase().includes(q) ||
        pos.bidang.toLowerCase().includes(q) ||
        (pos.lokasiPembangkit || '').toLowerCase().includes(q)
      );
    });
  }, [evaluation.jabatanEvaluations, searchQuery, statusFilter]);

  const selectedPositions = useMemo(
    () => evaluation.jabatanEvaluations.filter((p) => selectedKeys.has(p.key)),
    [evaluation.jabatanEvaluations, selectedKeys]
  );

  const toggleAllVisible = () => {
    const allVisibleSelected =
      filteredPositions.length > 0 && filteredPositions.every((p) => selectedKeys.has(p.key));
    const next = new Set(selectedKeys);
    if (allVisibleSelected) {
      filteredPositions.forEach((p) => next.delete(p.key));
    } else {
      filteredPositions.forEach((p) => next.add(p.key));
    }
    setSelectedKeys(next);
  };

  const toggleOne = (key: string) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelectedKeys(next);
  };

  const handleConfirmSync = async () => {
    if (selectedPositions.length === 0) return;
    setSyncing(true);
    setSyncBanner('');
    try {
      const res = await onSyncToFtk(studyId, selectedPositions);
      setConfirmOpen(false);
      setSelectedKeys(new Set());
      setSyncBanner(
        `Sinkronisasi disetujui Admin berhasil: ${res.updated} formasi FTK Ideal diperbarui dan ${res.created} formasi baru dibuat di modul FTK Ideal.`
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      {syncBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 size={16} />
          <span>{syncBanner}</span>
        </div>
      )}

      {/* Governance info banner */}
      <div className="p-4 rounded-xl bg-[#EAF6FC]/75 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-[#173B65] dark:text-slate-200">
          <ShieldCheck size={17} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">
              Integrasi Pegawai PLN + TAD SIMAP &amp; Tata Kelola Sinkronisasi FTK Ideal ({modeLabel})
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              GAP dihitung dengan rumus <strong>Kebutuhan WLA − Existing ({modeLabel})</strong>: angka positif (+) berarti <strong>Kekurangan Personel</strong>, 0 berarti <strong>Terpenuhi</strong>, dan negatif (−) berarti <strong>Surplus / Kelebihan</strong>. Sinkronisasi ke FTK Ideal tetap memerlukan persetujuan eksplisit Admin.
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={selectedPositions.length === 0}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shrink-0 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <RefreshCw size={14} />
            Sinkronkan ke FTK Ideal ({selectedPositions.length})
          </button>
        )}
      </div>

      {/* Filter Strip */}
      <div className="corporate-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari jabatan, unit kerja, bidang, atau lokasi pembangkit..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            ['ALL', 'Kekurangan Personel', 'Kebutuhan Terpenuhi', 'Kelebihan Personel'] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0',
                statusFilter === st
                  ? 'bg-[#173B65] text-white'
                  : 'bg-[#F4F8FB] dark:bg-[#091426] text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
              )}
            >
              {st === 'ALL' ? 'Semua Status' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Evaluation Table */}
      <SectionCard
        title="Rekap Evaluasi Kebutuhan Personel WLA vs Existing PLN & TAD vs FTK Ideal"
        subtitle={`Kapasitas efektif acuan: ${fmt(evaluation.effectiveWorkTime.waktuKerjaEfektifJam, 1)} Jam/Pegawai/Thn · Mode pembanding: ${modeLabel} · Klik baris untuk detail personel PLN & TAD`}
        icon={Users}
        bodyClassName="p-0"
      >
        {filteredPositions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="Belum Ada Jabatan Teranalisis"
              description="Tambahkan aktivitas pada Rekap Aktivitas WLA atau sesuaikan filter status di atas."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1260px]">
              <thead>
                <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {canManage && (
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredPositions.length > 0 &&
                          filteredPositions.every((p) => selectedKeys.has(p.key))
                        }
                        onChange={toggleAllVisible}
                        aria-label="Pilih semua jabatan"
                        className="rounded border-slate-300 text-[#0072BC]"
                      />
                    </th>
                  )}
                  <th className="py-3 px-3">Unit Kerja</th>
                  <th className="py-3 px-3">Bidang / Jabatan / Lokasi</th>
                  <th className="py-3 px-3">Grade</th>
                  <th className="py-3 px-3 text-right">Workhour (Jam)</th>
                  <th className="py-3 px-3 text-right">FTE Mentah</th>
                  <th className="py-3 px-3 text-right">Keb. WLA</th>
                  <th className="py-3 px-3 text-right">Eks. PLN</th>
                  <th className="py-3 px-3 text-right">Eks. TAD</th>
                  <th className="py-3 px-3 text-right">Eks. Aktif</th>
                  <th className="py-3 px-3 text-right">GAP (Keb−Eks)</th>
                  <th className="py-3 px-3 text-right">Utilisasi</th>
                  <th className="py-3 px-3 text-right">FTK Ideal</th>
                  <th className="py-3 px-3 text-right">WLA−FTK</th>
                  <th className="py-3 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredPositions.map((pos) => {
                  const expanded = expandedKey === pos.key;
                  const checked = selectedKeys.has(pos.key);
                  return (
                    <React.Fragment key={pos.key}>
                      <tr
                        onClick={() => setExpandedKey(expanded ? null : pos.key)}
                        className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40 cursor-pointer"
                      >
                        {canManage && (
                          <td
                            className="py-3 px-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOne(pos.key)}
                              aria-label={`Pilih ${pos.namaJabatan}`}
                              className="rounded border-slate-300 text-[#0072BC]"
                            />
                          </td>
                        )}
                        <td className="py-3 px-3 font-bold text-[#173B65] dark:text-slate-100 whitespace-nowrap">
                          {pos.unitKerja}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-[#173B65] dark:text-white">
                              {pos.namaJabatan}
                            </span>
                            {expanded ? (
                              <ChevronUp size={13} className="text-slate-400" />
                            ) : (
                              <ChevronDown size={13} className="text-slate-400" />
                            )}
                          </div>
                          <p className="text-[10.5px] text-slate-400">
                            {pos.bidang}
                            {pos.lokasiPembangkit && pos.lokasiPembangkit !== '-'
                              ? ` · ${pos.lokasiPembangkit}`
                              : ''}{' '}
                            · {pos.activityCount} aktivitas
                          </p>
                        </td>
                        <td className="py-3 px-3 font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                          {pos.positionGrade || '-'}
                        </td>
                        <td className="py-3 px-3 text-right font-bold tabular-nums">
                          {fmt(pos.totalWorkhourJam, 1)}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-500 tabular-nums">
                          {pos.fteMentah.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-[#173B65] dark:text-white tabular-nums">
                          {pos.kebutuhanPersonelWla}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                          {pos.existingPln}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                          {pos.existingTad}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {pos.pegawaiEksisting}
                        </td>
                        <td
                          className={cn(
                            'py-3 px-3 text-right font-extrabold tabular-nums',
                            pos.gapPersonel > 0
                              ? 'text-red-600 dark:text-red-400'
                              : pos.gapPersonel < 0
                              ? 'text-sky-600 dark:text-sky-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {pos.gapPersonel > 0 ? `+${pos.gapPersonel}` : pos.gapPersonel}
                        </td>
                        <td
                          className={cn(
                            'py-3 px-3 text-right font-bold tabular-nums',
                            pos.tingkatUtilisasiPct > 110
                              ? 'text-red-600 dark:text-red-400'
                              : pos.tingkatUtilisasiPct >= 80
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {pos.tingkatUtilisasiPct}%
                        </td>
                        <td className="py-3 px-3 text-right font-bold tabular-nums">
                          {pos.ftkIdeal}
                        </td>
                        <td
                          className={cn(
                            'py-3 px-3 text-right font-bold tabular-nums',
                            pos.selisihWlaVsFtk > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : pos.selisihWlaVsFtk < 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          )}
                        >
                          {pos.selisihWlaVsFtk > 0
                            ? `+${pos.selisihWlaVsFtk}`
                            : pos.selisihWlaVsFtk}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-md text-[10px] font-extrabold',
                              pos.gapPersonel > 0
                                ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                                : pos.gapPersonel === 0
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                            )}
                          >
                            {pos.statusKebutuhan}
                          </span>
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="bg-[#F4F8FB]/70 dark:bg-[#091426]/80">
                          <td colSpan={canManage ? 15 : 14} className="px-6 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <p className="text-[11px] font-extrabold text-[#173B65] dark:text-slate-200">
                                  Pegawai Organik PLN Terpetakan ({pos.matchedEmployees.length} Orang):
                                </p>
                                {pos.matchedEmployees.length === 0 ? (
                                  <p className="text-[11px] text-slate-500">
                                    Belum ada pegawai aktif PLN SIMAP yang cocok dengan jabatan &amp; unit kerja ini.
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-2">
                                    {pos.matchedEmployees.map((emp) => (
                                      <div
                                        key={emp.id || emp.nip}
                                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px]"
                                      >
                                        <span className="font-bold text-[#173B65] dark:text-white">
                                          {emp.fullName}
                                        </span>
                                        <span className="text-slate-400 ml-1.5 tabular-nums">
                                          ({emp.nip} · {emp.jabatanLengkap})
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="space-y-2">
                                <p className="text-[11px] font-extrabold text-[#0072BC] dark:text-[#72C8F1]">
                                  Tenaga Alih Daya (TAD) Terpetakan ({pos.matchedTadEmployees.length} Orang):
                                </p>
                                {pos.matchedTadEmployees.length === 0 ? (
                                  <p className="text-[11px] text-slate-500">
                                    Belum ada personel TAD yang terpetakan pada posisi dan lokasi pembangkit ini.
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-2">
                                    {pos.matchedTadEmployees.map((tad) => (
                                      <div
                                        key={tad.tadId}
                                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-[#0072BC]/30 text-[11px]"
                                      >
                                        <span className="font-bold text-[#173B65] dark:text-white">
                                          {tad.nama || '-'}
                                        </span>
                                        <span className="text-slate-400 ml-1.5 tabular-nums">
                                          ({tad.nid || '-'} · {tad.jabatan || '-'}
                                          {tad.lokasiPembangkit ? ` · ${tad.lokasiPembangkit}` : ''})
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Unmatched PLN & TAD Helpers */}
      {(evaluation.unmatchedEmployeesInScope.length > 0 ||
        evaluation.unmatchedTadInScope.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {evaluation.unmatchedEmployeesInScope.length > 0 && (
            <SectionCard
              title={`Pegawai PLN Belum Terpetakan (${evaluation.unmatchedEmployeesInScope.length} Orang)`}
              subtitle="Pegawai aktif PLN pada unit terkait yang jabatannya belum memiliki baris aktivitas WLA"
              icon={Info}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {evaluation.unmatchedEmployeesInScope.map((emp) => (
                  <div
                    key={emp.id || emp.nip}
                    className="p-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-800 text-[11px]"
                  >
                    <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {emp.fullName}
                    </p>
                    <p className="text-slate-500 truncate">
                      {emp.jabatanLengkap || '-'} · {emp.unitPelaksana}
                    </p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {evaluation.unmatchedTadInScope.length > 0 && (
            <SectionCard
              title={`Personel TAD Belum Terpetakan (${evaluation.unmatchedTadInScope.length} Orang)`}
              subtitle="Personel TAD pada unit terkait yang perannya belum terhubung ke jabatan WLA"
              icon={Info}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {evaluation.unmatchedTadInScope.map((tad) => (
                  <div
                    key={tad.tadId}
                    className="p-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-800 text-[11px]"
                  >
                    <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {tad.nama || '-'}
                    </p>
                    <p className="text-slate-500 truncate">
                      {tad.jabatan || '-'} · {tad.unitKerja || '-'}
                      {tad.lokasiPembangkit ? ` (${tad.lokasiPembangkit})` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* Explicit Admin Governance Modal before syncing to FTK Ideal */}
      <ConfirmDialog
        open={confirmOpen}
        variant="info"
        title="Konfirmasi Persetujuan Sinkronisasi WLA → FTK Ideal"
        description={
          <div className="space-y-2">
            <p>
              Anda akan menyinkronkan <strong>{selectedPositions.length} rekomendasi kebutuhan personel WLA</strong> ke data master <strong>FTK Ideal (ftk_formations)</strong> dan mencatat audit log di kedua modul.
            </p>
            <div className="max-h-36 overflow-y-auto p-2.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 space-y-1 text-[11px]">
              {selectedPositions.map((p) => (
                <div key={p.key} className="flex justify-between gap-2 tabular-nums">
                  <span className="truncate font-semibold text-[#173B65] dark:text-slate-200">
                    {p.namaJabatan} ({p.unitKerja})
                  </span>
                  <span className="font-extrabold text-[#0072BC] shrink-0">
                    FTK {p.ftkIdeal} → WLA {p.kebutuhanPersonelWla} org
                  </span>
                </div>
              ))}
            </div>
          </div>
        }
        confirmLabel="Ya, Setujui & Sinkronkan"
        loading={syncing}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSync}
      />
    </div>
  );
};

export default WlaHeadcountComparisonTab;
