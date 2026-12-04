import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Edit3,
  Copy,
  Trash2,
  AlertTriangle,
  Clock,
  Lock,
  Upload,
  FileSpreadsheet,
} from 'lucide-react';
import { WlaActivity } from '../../types';
import { WlaWorkspaceEvaluation } from '../../lib/wlaEngine';
import { ConfirmDialog, EmptyState, SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface WlaMasterTabProps {
  evaluation: WlaWorkspaceEvaluation;
  allBidangs: string[];
  allJabatans: string[];
  allGrades: string[];
  bidangFilter: string;
  jabatanFilter: string;
  gradeFilter: string;
  onChangeBidangFilter: (val: string) => void;
  onChangeJabatanFilter: (val: string) => void;
  onChangeGradeFilter: (val: string) => void;
  canManage: boolean;
  isLocked: boolean;
  onAddActivity: () => void;
  onEditActivity: (act: WlaActivity) => void;
  onDuplicateActivity: (act: WlaActivity) => Promise<void>;
  onDeleteActivity: (act: WlaActivity) => Promise<void>;
  onOpenImport: () => void;
  onDownloadMasterExcel: () => void;
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const WlaMasterTab: React.FC<WlaMasterTabProps> = ({
  evaluation,
  allBidangs,
  allJabatans,
  allGrades,
  bidangFilter,
  jabatanFilter,
  gradeFilter,
  onChangeBidangFilter,
  onChangeJabatanFilter,
  onChangeGradeFilter,
  canManage,
  isLocked,
  onAddActivity,
  onEditActivity,
  onDuplicateActivity,
  onDeleteActivity,
  onOpenImport,
  onDownloadMasterExcel,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [workhourDisplay, setWorkhourDisplay] = useState<'both' | 'minutes' | 'hours'>('both');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<WlaActivity | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canEdit = canManage && !isLocked;

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return evaluation.evaluatedActivities;
    return evaluation.evaluatedActivities.filter((ev) => {
      const a = ev.activity;
      return (
        a.namaAktivitas.toLowerCase().includes(q) ||
        a.namaJabatan.toLowerCase().includes(q) ||
        a.bidang.toLowerCase().includes(q) ||
        a.subBidang.toLowerCase().includes(q) ||
        a.unitKerja.toLowerCase().includes(q) ||
        a.hasilKerjaOutput.toLowerCase().includes(q)
      );
    });
  }, [evaluation.evaluatedActivities, searchQuery]);

  const totalMenitFiltered = useMemo(
    () => filteredRows.reduce((s, r) => s + r.totalWorkhourMenit, 0),
    [filteredRows]
  );
  const totalJamFiltered = Math.round((totalMenitFiltered / 60) * 100) / 100;

  return (
    <div className="space-y-4">
      {isLocked && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-center gap-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <Lock size={15} className="shrink-0" />
          <span>
            Kajian ini berstatus <strong>Final</strong> sehingga Master Data Aktivitas terkunci. Buat versi revisi baru di tab <strong>Kajian &amp; Versi</strong> untuk mengubah data.
          </span>
        </div>
      )}

      {evaluation.duplicateActivityCount > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <span>
            Terdeteksi <strong>{evaluation.duplicateActivityCount} baris</strong> dengan nama aktivitas identik pada jabatan dan unit yang sama. Engine WLA otomatis mencegah penghitungan ganda saat menjumlahkan beban kerja jabatan, namun disarankan menggabungkan atau merapikan duplikasi tersebut.
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div className="corporate-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari aktivitas, jabatan, bidang, output..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Display unit toggle */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-[11px] font-bold">
              {(['both', 'minutes', 'hours'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setWorkhourDisplay(mode)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg transition-colors',
                    workhourDisplay === mode
                      ? 'bg-[#0072BC] text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  {mode === 'both' ? 'Menit & Jam' : mode === 'minutes' ? 'Menit' : 'Jam / Manhour'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onDownloadMasterExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200"
            >
              <FileSpreadsheet size={14} className="text-emerald-600" />
              Ekspor Excel (Formula)
            </button>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Upload size={14} />
                  Impor Excel
                </button>
                <button
                  type="button"
                  onClick={onAddActivity}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                >
                  <Plus size={14} />
                  Tambah Aktivitas
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 items-center">
          <select
            value={bidangFilter}
            onChange={(e) => onChangeBidangFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Bidang</option>
            {allBidangs.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={jabatanFilter}
            onChange={(e) => onChangeJabatanFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jabatan</option>
            {allJabatans.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => onChangeGradeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Position Grade</option>
            {allGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
            <span>{filteredRows.length} Aktivitas</span>
            <span className="text-[#0072BC] dark:text-[#72C8F1]">
              Total: {fmt(totalJamFiltered, 1)} Jam ({fmt(totalMenitFiltered, 0)} mnt)
            </span>
          </div>
        </div>
      </div>

      {/* 17-Column Master Data WLA Table */}
      <SectionCard
        title="Master Data Aktivitas Pekerjaan (17 Kolom WLA)"
        subtitle="Total Workhour = Frekuensi per Tahun × Waktu/Satuan (Menit) × Jumlah Personel Dibutuhkan"
        icon={Clock}
        bodyClassName="p-0"
      >
        {filteredRows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Clock}
              title="Tidak Ada Aktivitas Ditemukan"
              description="Sesuaikan pencarian/filter atau tambahkan aktivitas beban kerja baru."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1650px]">
              <thead>
                <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">Unit Kerja</th>
                  <th className="py-3 px-3">Bidang</th>
                  <th className="py-3 px-3">Subbidang</th>
                  <th className="py-3 px-3">Nama Jabatan</th>
                  <th className="py-3 px-3">Jenjang</th>
                  <th className="py-3 px-3">Grade</th>
                  <th className="py-3 px-3">Uraian Jabatan</th>
                  <th className="py-3 px-3">Target Kinerja</th>
                  <th className="py-3 px-3">Nama Aktivitas / Pekerjaan</th>
                  <th className="py-3 px-3 text-right">Frek/Thn</th>
                  <th className="py-3 px-3">Satuan</th>
                  <th className="py-3 px-3 text-right">Waktu (Mnt)</th>
                  <th className="py-3 px-3 text-right">Personel</th>
                  <th className="py-3 px-3">Hasil Kerja / Output</th>
                  <th className="py-3 px-3 text-right">Total Workhour</th>
                  <th className="py-3 px-3">Keterangan</th>
                  {canEdit && <th className="py-3 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                {filteredRows.map((ev, idx) => {
                  const a = ev.activity;
                  return (
                    <tr
                      key={a.activityId}
                      className={cn(
                        'hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40 align-top',
                        ev.isDuplicateActivity && 'bg-amber-50/50 dark:bg-amber-950/20'
                      )}
                    >
                      <td className="py-2.5 px-3 font-bold text-slate-500 tabular-nums">
                        {a.nomorUrut || idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#173B65] dark:text-slate-100 whitespace-nowrap">
                        {a.unitKerja}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 max-w-[160px]">
                        {a.bidang}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[160px]">
                        {a.subBidang || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#173B65] dark:text-slate-100 max-w-[180px]">
                        {a.namaJabatan}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {a.jenjangJabatan || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                        {a.positionGrade || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[200px]">
                        <p className="line-clamp-2" title={a.uraianJabatan}>
                          {a.uraianJabatan || '-'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[180px]">
                        <p className="line-clamp-2" title={a.targetKinerja}>
                          {a.targetKinerja || '-'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#173B65] dark:text-slate-100 max-w-[240px]">
                        <div className="space-y-1">
                          <p>{a.namaAktivitas}</p>
                          {ev.isDuplicateActivity && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              <AlertTriangle size={10} /> Duplikat ({ev.duplicateGroupCount}x)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                        {fmt(a.frekuensiPerTahun, 0)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {a.satuanPekerjaan}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                        {fmt(a.waktuMenit, 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                        {a.jumlahPersonelDibutuhkan}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-[200px]">
                        <p className="line-clamp-2" title={a.hasilKerjaOutput}>
                          {a.hasilKerjaOutput || '-'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                        {workhourDisplay !== 'hours' && (
                          <p className="font-extrabold text-[#173B65] dark:text-white">
                            {fmt(ev.totalWorkhourMenit, 0)} mnt
                          </p>
                        )}
                        {workhourDisplay !== 'minutes' && (
                          <p className="text-[10.5px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                            {fmt(ev.totalWorkhourJam, 1)} jam
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[180px]">
                        {a.keterangan || '-'}
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditActivity(a)}
                              title="Edit Aktivitas"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#0072BC] hover:bg-[#EAF6FC] dark:hover:bg-slate-800"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === a.activityId}
                              onClick={async () => {
                                setBusyId(a.activityId);
                                try {
                                  await onDuplicateActivity(a);
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              title="Duplikasi Aktivitas"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 disabled:opacity-40"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTarget(a)}
                              title="Hapus Aktivitas"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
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
        title="Hapus Aktivitas Beban Kerja?"
        description={
          confirmDeleteTarget
            ? `Aktivitas "${confirmDeleteTarget.namaAktivitas}" pada jabatan ${confirmDeleteTarget.namaJabatan} (${confirmDeleteTarget.unitKerja}) akan dihapus dari kajian aktif.`
            : ''
        }
        confirmLabel="Hapus Aktivitas"
        loading={busyId === confirmDeleteTarget?.activityId}
        onCancel={() => setConfirmDeleteTarget(null)}
        onConfirm={async () => {
          if (!confirmDeleteTarget) return;
          setBusyId(confirmDeleteTarget.activityId);
          try {
            await onDeleteActivity(confirmDeleteTarget);
            setConfirmDeleteTarget(null);
          } finally {
            setBusyId(null);
          }
        }}
      />
    </div>
  );
};

export default WlaMasterTab;
