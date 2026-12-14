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
  RotateCcw,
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
  allLokasis: string[];
  allKategoris: string[];
  bidangFilter: string;
  jabatanFilter: string;
  gradeFilter: string;
  lokasiFilter: string;
  kategoriFilter: string;
  onChangeBidangFilter: (val: string) => void;
  onChangeJabatanFilter: (val: string) => void;
  onChangeGradeFilter: (val: string) => void;
  onChangeLokasiFilter: (val: string) => void;
  onChangeKategoriFilter: (val: string) => void;
  canManage: boolean;
  isLocked: boolean;
  onAddActivity: () => void;
  onEditActivity: (act: WlaActivity) => void;
  onDuplicateActivity: (act: WlaActivity) => Promise<void>;
  onDeleteActivity: (act: WlaActivity) => Promise<void>;
  onOpenImport: () => void;
  onDownloadMasterExcel: () => void;
  onResetToZero?: () => void;
  hasStudyItems?: boolean;
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const WlaMasterTab: React.FC<WlaMasterTabProps> = ({
  evaluation,
  allBidangs,
  allJabatans,
  allGrades,
  allLokasis,
  allKategoris,
  bidangFilter,
  jabatanFilter,
  gradeFilter,
  lokasiFilter,
  kategoriFilter,
  onChangeBidangFilter,
  onChangeJabatanFilter,
  onChangeGradeFilter,
  onChangeLokasiFilter,
  onChangeKategoriFilter,
  canManage,
  isLocked,
  onAddActivity,
  onEditActivity,
  onDuplicateActivity,
  onDeleteActivity,
  onOpenImport,
  onDownloadMasterExcel,
  onResetToZero,
  hasStudyItems = false,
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
        (a.lokasiPembangkit || '').toLowerCase().includes(q) ||
        (a.kategoriAktivitas || '').toLowerCase().includes(q) ||
        (a.roleMul || '').toLowerCase().includes(q) ||
        (a.roleTeamLeader || '').toLowerCase().includes(q) ||
        (a.roleStaff || '').toLowerCase().includes(q) ||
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
            Kajian ini berstatus <strong>Final</strong> sehingga Rekap Aktivitas terkunci. Buat versi revisi baru di tab <strong>Versi &amp; Audit</strong> untuk mengubah data.
          </span>
        </div>
      )}

      {evaluation.duplicateActivityCount > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <span>
            Terdeteksi <strong>{evaluation.duplicateActivityCount} baris</strong> dengan nama aktivitas identik pada jabatan, lokasi, dan unit yang sama. Engine WLA otomatis mencegah penghitungan ganda saat menjumlahkan beban kerja jabatan.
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
              placeholder="Cari aktivitas, jabatan, lokasi, kategori, MUL/TL/Staff..."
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
                    'px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0',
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet size={14} className="text-emerald-600" />
              Export WLA Excel
            </button>

            {canEdit && (
              <>
                {onResetToZero && hasStudyItems && (
                  <button
                    type="button"
                    onClick={onResetToZero}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    <RotateCcw size={14} />
                    Reset ke 0
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
                >
                  <Upload size={14} />
                  Impor Excel
                </button>
                <button
                  type="button"
                  onClick={onAddActivity}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap shrink-0"
                >
                  <Plus size={14} />
                  Tambah Aktivitas
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 items-center">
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
            value={lokasiFilter}
            onChange={(e) => onChangeLokasiFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Lokasi Pembangkit</option>
            {allLokasis.map((l) => (
              <option key={l} value={l}>
                {l}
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
            value={kategoriFilter}
            onChange={(e) => onChangeKategoriFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Kategori</option>
            {allKategoris.map((kat) => (
              <option key={kat} value={kat}>
                {kat}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => onChangeGradeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Grade</option>
            {allGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <div className="flex flex-col items-start lg:items-end text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
            <span>{filteredRows.length} Aktivitas</span>
            <span className="text-[#0072BC] dark:text-[#72C8F1]">
              {fmt(totalJamFiltered, 1)} Jam ({fmt(totalMenitFiltered, 0)} mnt)
            </span>
          </div>
        </div>
      </div>

      {/* 21-Column REKAP AKTIVITAS Table */}
      <SectionCard
        title="REKAP AKTIVITAS WLA (Terintegrasi Master SIMAP)"
        subtitle="Workhour (Menit) = Frekuensi/Tahun × Waktu/Satuan Tugas (Menit) × Jumlah Personil yang Dibutuhkan"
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
            <table className="w-full text-left border-collapse min-w-[1880px]">
              <thead>
                <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">Unit Kerja</th>
                  <th className="py-3 px-3">Bidang / Subbidang</th>
                  <th className="py-3 px-3">Lokasi Pembangkit</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">Jabatan</th>
                  <th className="py-3 px-3">Grade</th>
                  <th className="py-3 px-3">MUL / TL / Staff</th>
                  <th className="py-3 px-3">Aktivitas</th>
                  <th className="py-3 px-3 text-right">Frek/Thn</th>
                  <th className="py-3 px-3">Satuan</th>
                  <th className="py-3 px-3 text-right">Waktu (Mnt)</th>
                  <th className="py-3 px-3 text-right">Personel</th>
                  <th className="py-3 px-3">Hasil Kerja / Output</th>
                  <th className="py-3 px-3 text-right">Workhour</th>
                  <th className="py-3 px-3">Keterangan</th>
                  {canEdit && <th className="py-3 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                {filteredRows.map((ev, idx) => {
                  const a = ev.activity;
                  const roleSummary = [
                    a.roleMul ? `MUL: ${a.roleMul}` : null,
                    a.roleTeamLeader ? `TL: ${a.roleTeamLeader}` : null,
                    a.roleStaff ? `Staff: ${a.roleStaff}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');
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
                      <td className="py-2.5 px-3 max-w-[180px]">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">{a.bidang}</p>
                        <p className="text-[10px] text-slate-400">{a.subBidang || '-'}</p>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {a.lokasiPembangkit || '-'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold">
                          {a.kategoriAktivitas || 'Aktivitas Rutin'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-[190px]">
                        <p className="font-bold text-[#173B65] dark:text-slate-100">{a.namaJabatan}</p>
                        <p className="text-[10px] text-slate-400">{a.jenjangJabatan || '-'}</p>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                        {a.positionGrade || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[190px]">
                        <p className="line-clamp-2" title={roleSummary || '-'}>
                          {roleSummary || '-'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#173B65] dark:text-slate-100 max-w-[260px]">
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
              <tfoot>
                <tr className="bg-[#F4F8FB] dark:bg-[#11223B] border-t-2 border-slate-200 dark:border-slate-700 text-xs font-extrabold text-[#173B65] dark:text-white tabular-nums">
                  <td colSpan={14} className="py-3 px-3 text-right">
                    SUBTOTAL WORKHOUR ({filteredRows.length} Aktivitas):
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    {fmt(totalMenitFiltered, 0)} mnt · {fmt(totalJamFiltered, 1)} jam
                  </td>
                  <td colSpan={canEdit ? 2 : 1} />
                </tr>
              </tfoot>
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
