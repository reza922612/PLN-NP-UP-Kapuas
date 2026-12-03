import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Upload,
  Download,
  Pencil,
  Trash2,
  ArrowUpDown,
  Users,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  PlusCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  Employee,
  FtkFormationRecord,
  FtkFulfillmentStatus,
  SppdUnitWork,
} from '../../types';
import { FTK_UNITS } from '../../data/ftkConstants';
import { EvaluatedFtkFormation, FtkWorkspaceEvaluation } from '../../lib/ftkEngine';
import { SectionCard, ConfirmDialog } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface FtkMasterTabProps {
  evaluation: FtkWorkspaceEvaluation;
  canManage: boolean;
  onAddFormation: (prefill?: Partial<FtkFormationRecord>) => void;
  onEditFormation: (formation: FtkFormationRecord) => void;
  onDeleteFormation: (formation: FtkFormationRecord) => Promise<void>;
  onOpenImport: () => void;
  onSeedTemplates: () => Promise<void>;
  onQuickCreatePlan: (ev: EvaluatedFtkFormation) => void;
}

type SortKey =
  | 'nomorUrut'
  | 'unitKerja'
  | 'bidang'
  | 'namaJabatan'
  | 'ftkIdeal'
  | 'effectiveEksisting'
  | 'gap'
  | 'fulfillmentPct';

const FtkMasterTab: React.FC<FtkMasterTabProps> = ({
  evaluation,
  canManage,
  onAddFormation,
  onEditFormation,
  onDeleteFormation,
  onOpenImport,
  onSeedTemplates,
  onQuickCreatePlan,
}) => {
  const [search, setSearch] = useState('');
  const [filterUnit, setFilterUnit] = useState<'ALL' | SppdUnitWork>('ALL');
  const [filterBidang, setFilterBidang] = useState('ALL');
  const [filterGrade, setFilterGrade] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | FtkFulfillmentStatus>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('nomorUrut');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [deletingTarget, setDeletingTarget] = useState<FtkFormationRecord | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [inspectingEmployees, setInspectingEmployees] = useState<EvaluatedFtkFormation | null>(null);
  const [showUnmatched, setShowUnmatched] = useState(false);

  const bidangOptions = useMemo(() => {
    const set = new Set<string>();
    evaluation.evaluatedFormations.forEach((e) => set.add(e.formation.bidang));
    return Array.from(set).sort();
  }, [evaluation.evaluatedFormations]);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>();
    evaluation.evaluatedFormations.forEach((e) => {
      if (e.formation.positionGrade) set.add(e.formation.positionGrade);
    });
    return Array.from(set).sort();
  }, [evaluation.evaluatedFormations]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = evaluation.evaluatedFormations.filter((ev) => {
      const f = ev.formation;
      if (filterUnit !== 'ALL' && f.unitKerja !== filterUnit) return false;
      if (filterBidang !== 'ALL' && f.bidang !== filterBidang) return false;
      if (filterGrade !== 'ALL' && f.positionGrade !== filterGrade) return false;
      if (filterStatus !== 'ALL' && ev.statusKebutuhan !== filterStatus) return false;
      if (!q) return true;
      return (
        f.namaJabatan.toLowerCase().includes(q) ||
        f.bidang.toLowerCase().includes(q) ||
        f.subBidang.toLowerCase().includes(q) ||
        f.unitKerja.toLowerCase().includes(q) ||
        f.positionGrade.toLowerCase().includes(q) ||
        (f.keterangan || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'nomorUrut':
          cmp = (a.formation.nomorUrut || 0) - (b.formation.nomorUrut || 0);
          break;
        case 'unitKerja':
          cmp = a.formation.unitKerja.localeCompare(b.formation.unitKerja);
          break;
        case 'bidang':
          cmp = a.formation.bidang.localeCompare(b.formation.bidang);
          break;
        case 'namaJabatan':
          cmp = a.formation.namaJabatan.localeCompare(b.formation.namaJabatan);
          break;
        case 'ftkIdeal':
          cmp = a.formation.ftkIdeal - b.formation.ftkIdeal;
          break;
        case 'effectiveEksisting':
          cmp = a.effectiveEksisting - b.effectiveEksisting;
          break;
        case 'gap':
          cmp = a.gap - b.gap;
          break;
        case 'fulfillmentPct':
          cmp = a.fulfillmentPct - b.fulfillmentPct;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [
    evaluation.evaluatedFormations,
    search,
    filterUnit,
    filterBidang,
    filterGrade,
    filterStatus,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleExportMasterExcel = () => {
    const rows = filteredRows.map((ev, idx) => ({
      Nomor: idx + 1,
      'Unit Kerja': ev.formation.unitKerja,
      Bidang: ev.formation.bidang,
      Subbidang: ev.formation.subBidang,
      'Formasi Jabatan': ev.formation.namaJabatan,
      'Jenjang Jabatan': ev.formation.jenjangJabatan,
      'Position Grade': ev.formation.positionGrade,
      'FTK Ideal': ev.formation.ftkIdeal,
      'FTK Eksisting': ev.effectiveEksisting,
      'Sumber Data Eksisting': ev.eksistingSource === 'manual' ? 'Kajian Manual' : 'Aktual SIMAP',
      GAP: ev.gap,
      'Persentase Pemenuhan (%)': ev.fulfillmentPct,
      'Status Kebutuhan': ev.statusKebutuhan,
      Keterangan: ev.formation.keterangan || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 8 },
      { wch: 26 },
      { wch: 24 },
      { wch: 24 },
      { wch: 32 },
      { wch: 22 },
      { wch: 16 },
      { wch: 12 },
      { wch: 14 },
      { wch: 18 },
      { wch: 10 },
      { wch: 20 },
      { wch: 22 },
      { wch: 32 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master FTK Ideal');
    XLSX.writeFile(wb, 'Master-FTK-Ideal-SIMAP.xlsx');
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeletingLoading(true);
    try {
      await onDeleteFormation(deletingTarget);
      setDeletingTarget(null);
    } finally {
      setDeletingLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar & Filters */}
      <div className="corporate-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari formasi jabatan, bidang, grade, atau keterangan..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && evaluation.evaluatedFormations.length === 0 && (
              <button
                type="button"
                onClick={onSeedTemplates}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-[#F9D423]/15 text-amber-800 dark:text-[#F9D423] border border-amber-200 dark:border-[#F9D423]/30 text-xs font-bold"
              >
                <Sparkles size={14} />
                Muat Template Standar
              </button>
            )}
            <button
              type="button"
              onClick={handleExportMasterExcel}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#72C8F1]/25 disabled:opacity-50"
            >
              <Download size={14} />
              Export Excel
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Upload size={14} />
                  Impor Excel
                </button>
                <button
                  type="button"
                  onClick={() => onAddFormation()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                >
                  <Plus size={14} />
                  Tambah Formasi
                </button>
              </>
            )}
          </div>
        </div>

        {/* Multi-Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={filterUnit}
            onChange={(e) => {
              setFilterUnit(e.target.value as any);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Unit Kerja</option>
            {FTK_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={filterBidang}
            onChange={(e) => {
              setFilterBidang(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Bidang</option>
            {bidangOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={filterGrade}
            onChange={(e) => {
              setFilterGrade(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Position Grade</option>
            {gradeOptions.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value as any);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Status Kebutuhan</option>
            <option value="Kekurangan Pegawai">Kekurangan Pegawai</option>
            <option value="Formasi Terpenuhi">Formasi Terpenuhi</option>
            <option value="Kelebihan Pegawai">Kelebihan Pegawai</option>
          </select>
        </div>
      </div>

      {/* Unmatched Active Employees Alert (Integrasi Data Pegawai SIMAP) */}
      {evaluation.unmatchedActiveEmployees.length > 0 && (
        <div className="corporate-card p-4 border-l-4 border-l-[#0072BC]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Users size={16} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                {evaluation.unmatchedActiveEmployees.length} pegawai aktif SIMAP belum cocok dengan nama jabatan di Master FTK Ideal
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowUnmatched((p) => !p)}
              className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
            >
              {showUnmatched ? 'Sembunyikan Daftar' : 'Lihat & Petakan Pegawai'}
            </button>
          </div>
          {showUnmatched && (
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto">
              {evaluation.unmatchedActiveEmployees.map((emp) => (
                <div
                  key={emp.id}
                  className="p-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {emp.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {emp.jabatanLengkap || 'Tanpa Jabatan'} · {emp.unitPelaksana}
                    </p>
                  </div>
                  {canManage && emp.jabatanLengkap && (
                    <button
                      type="button"
                      onClick={() =>
                        onAddFormation({
                          unitKerja: (FTK_UNITS.includes(emp.unitPelaksana as any)
                            ? emp.unitPelaksana
                            : 'UP Kapuas') as SppdUnitWork,
                          namaJabatan: emp.jabatanLengkap,
                          bidang: emp.bidang || emp.subUnit || 'Penempatan Umum',
                          positionGrade: emp.positionGrade || '-',
                          ftkIdeal: 1,
                        })
                      }
                      title="Buat formasi FTK untuk jabatan ini"
                      className="shrink-0 p-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#0072BC] hover:text-white"
                    >
                      <PlusCircle size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Master Data Table */}
      <SectionCard
        title="Tabel Master Data FTK Ideal"
        subtitle={`Menampilkan ${filteredRows.length} formasi jabatan · Sumber eksisting otomatis dari Data Pegawai Aktif SIMAP`}
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-[#11223B] text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => toggleSort('nomorUrut')} className="inline-flex items-center gap-1">
                    No <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => toggleSort('unitKerja')} className="inline-flex items-center gap-1">
                    Unit Kerja <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => toggleSort('bidang')} className="inline-flex items-center gap-1">
                    Bidang / Subbidang <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => toggleSort('namaJabatan')} className="inline-flex items-center gap-1">
                    Formasi Jabatan <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3">Jenjang / Grade</th>
                <th className="px-4 py-3 text-right">
                  <button type="button" onClick={() => toggleSort('ftkIdeal')} className="inline-flex items-center gap-1 ml-auto">
                    Ideal <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button type="button" onClick={() => toggleSort('effectiveEksisting')} className="inline-flex items-center gap-1 ml-auto">
                    Eksisting <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button type="button" onClick={() => toggleSort('gap')} className="inline-flex items-center gap-1 ml-auto">
                    GAP <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button type="button" onClick={() => toggleSort('fulfillmentPct')} className="inline-flex items-center gap-1 ml-auto">
                    Pemenuhan <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3">Status Kebutuhan</th>
                <th className="px-4 py-3">Keterangan</th>
                {canManage && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 12 : 11} className="py-12 text-center text-slate-400">
                    Tidak ada formasi FTK Ideal yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                pagedRows.map((ev) => {
                  const f = ev.formation;
                  return (
                    <tr
                      key={f.formationId}
                      className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3 tabular-nums text-slate-400 font-semibold">
                        {f.nomorUrut}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {f.unitKerja}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#173B65] dark:text-slate-200">{f.bidang}</p>
                        {f.subBidang && f.subBidang !== '-' && (
                          <p className="text-[11px] text-slate-400">{f.subBidang}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#173B65] dark:text-white">
                        {f.namaJabatan}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-600 dark:text-slate-300">{f.jenjangJabatan}</p>
                        <span className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                          {f.positionGrade || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold tabular-nums text-[#173B65] dark:text-white">
                        {f.ftkIdeal}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => setInspectingEmployees(ev)}
                            className="font-extrabold tabular-nums text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                            title="Lihat daftar pegawai SIMAP yang mengisi formasi ini"
                          >
                            {ev.effectiveEksisting}
                          </button>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded text-[9px] font-bold uppercase',
                              ev.eksistingSource === 'manual'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                : 'bg-[#EAF6FC] text-[#0072BC] dark:bg-[#0072BC]/20 dark:text-[#72C8F1]'
                            )}
                          >
                            {ev.eksistingSource === 'manual' ? 'Kajian Manual' : 'Aktual SIMAP'}
                          </span>
                        </div>
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-extrabold tabular-nums',
                          ev.gap > 0
                            ? 'text-red-600 dark:text-red-400'
                            : ev.gap === 0
                            ? 'text-emerald-600'
                            : 'text-amber-600'
                        )}
                      >
                        {ev.gap > 0 ? `+${ev.gap}` : ev.gap}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {ev.fulfillmentPct}%
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[10px] font-bold',
                            ev.statusKebutuhan === 'Kekurangan Pegawai'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : ev.statusKebutuhan === 'Formasi Terpenuhi'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          )}
                        >
                          {ev.statusKebutuhan}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-[200px] truncate text-slate-500" title={f.keterangan || ''}>
                        {f.keterangan || '-'}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {ev.gap > 0 && (
                              <button
                                type="button"
                                onClick={() => onQuickCreatePlan(ev)}
                                title="Buat Rencana Pemenuhan"
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              >
                                <PlusCircle size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEditFormation(f)}
                              title="Edit Formasi"
                              className="p-1.5 rounded-lg text-[#0072BC] hover:bg-[#EAF6FC] dark:hover:bg-slate-800"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingTarget(f)}
                              title="Hapus Formasi"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-500">
            <span>Baris per halaman:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-[#173B65] dark:text-slate-100"
            >
              {[10, 15, 25, 50].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="ml-2">
              Halaman {safePage} dari {totalPages}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </SectionCard>

      {/* Matched Employees Drawer Modal */}
      {inspectingEmployees && (
        <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
              <div>
                <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                  Pegawai Pengisi Formasi
                </h4>
                <p className="text-[11px] text-slate-500">
                  {inspectingEmployees.formation.namaJabatan} · {inspectingEmployees.formation.unitKerja}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingEmployees(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-96 overflow-y-auto">
              <div className="p-3 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] flex items-center justify-between text-xs">
                <span>Sumber Perhitungan Aktif:</span>
                <span className="font-bold text-[#0072BC] dark:text-[#72C8F1]">
                  {inspectingEmployees.eksistingSource === 'manual'
                    ? `Kajian Manual (${inspectingEmployees.effectiveEksisting} org) · Aktual SIMAP: ${inspectingEmployees.eksistingAktual} org`
                    : `Aktual Database SIMAP (${inspectingEmployees.eksistingAktual} org)`}
                </span>
              </div>
              {inspectingEmployees.formation.manualAdjustmentNote && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl">
                  Catatan Kajian: {inspectingEmployees.formation.manualAdjustmentNote}
                </p>
              )}
              {inspectingEmployees.matchedEmployees.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Belum ada pegawai aktif di database SIMAP yang cocok dengan nama jabatan ini.
                </p>
              ) : (
                inspectingEmployees.matchedEmployees.map((emp: Employee) => (
                  <div
                    key={emp.id}
                    className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#173B65] dark:text-slate-100">
                        {emp.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        NIP: {emp.nip} · {emp.jabatanLengkap}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold">
                      {emp.positionGrade || emp.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title="Hapus Formasi FTK Ideal?"
        description={
          deletingTarget ? (
            <>
              Formasi <strong>{deletingTarget.namaJabatan}</strong> pada{' '}
              <strong>{deletingTarget.unitKerja}</strong> akan dihapus dari Master FTK Ideal (Data Pegawai SIMAP tidak akan terhapus).
            </>
          ) : (
            ''
          )
        }
        loading={deletingLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
};

export default FtkMasterTab;
