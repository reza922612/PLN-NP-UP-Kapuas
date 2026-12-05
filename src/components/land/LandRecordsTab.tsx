import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Upload,
  FileSpreadsheet,
  FileText,
  Printer,
  Eye,
  Edit3,
  Trash2,
  RotateCcw,
  MapPin,
} from 'lucide-react';
import { LAND_STATUS_ORDER } from '../../data/landConstants';
import {
  displayLandOrDash,
  EvaluatedLandRecord,
  formatLandDate,
  formatLandDateTime,
} from '../../lib/landUtils';
import {
  buildFilteredRecordsDataset,
  exportLandDatasetToCsv,
  exportLandDatasetToExcel,
  exportLandDatasetToPdf,
  printLandDataset,
} from '../../lib/landExport';
import { LandDistrict, LandRecord } from '../../types';
import { ConfirmDialog, EmptyState, SectionCard } from '../common/DashboardUI';
import LandStatusBadge from './LandStatusBadge';

interface LandRecordsTabProps {
  evaluatedRecords: EvaluatedLandRecord[];
  districts: LandDistrict[];
  canManage: boolean;
  initialStatusFilter?: string;
  onAdd: () => void;
  onImport: () => void;
  onView: (record: LandRecord) => void;
  onEdit: (record: LandRecord) => void;
  onDelete: (record: LandRecord) => Promise<void>;
}

const LandRecordsTab: React.FC<LandRecordsTabProps> = ({
  evaluatedRecords,
  districts,
  canManage,
  initialStatusFilter = 'ALL',
  onAdd,
  onImport,
  onView,
  onEdit,
  onDelete,
}) => {
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [jenisFilter, setJenisFilter] = useState('ALL');
  const [lembagaFilter, setLembagaFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [deleteTarget, setDeleteTarget] = useState<LandRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const districtOptions = useMemo(() => {
    const set = new Set<string>(districts.map((d) => d.name));
    evaluatedRecords.forEach((e) => {
      if (e.record.distrik) set.add(e.record.distrik);
    });
    return Array.from(set);
  }, [districts, evaluatedRecords]);

  const jenisOptions = useMemo(() => {
    const set = new Set<string>();
    evaluatedRecords.forEach((e) => {
      if (e.record.jenisSertifikat) set.add(e.record.jenisSertifikat);
    });
    return Array.from(set).sort();
  }, [evaluatedRecords]);

  const lembagaOptions = useMemo(() => {
    const set = new Set<string>();
    evaluatedRecords.forEach((e) => {
      if (e.record.lembaga) set.add(e.record.lembaga);
    });
    return Array.from(set).sort();
  }, [evaluatedRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluatedRecords.filter(({ record, validity, hasRemark }) => {
      if (districtFilter !== 'ALL' && (record.distrik || '') !== districtFilter) {
        return false;
      }
      if (jenisFilter !== 'ALL' && (record.jenisSertifikat || '') !== jenisFilter) {
        return false;
      }
      if (lembagaFilter !== 'ALL' && (record.lembaga || '') !== lembagaFilter) {
        return false;
      }
      if (statusFilter === 'REMARK_ONLY') {
        if (!hasRemark) return false;
      } else if (statusFilter !== 'ALL' && validity.status !== statusFilter) {
        return false;
      }

      if (!q) return true;
      return (
        (record.nomorSertifikat || '').toLowerCase().includes(q) ||
        (record.lokasiSertifikat || '').toLowerCase().includes(q) ||
        (record.distrik || '').toLowerCase().includes(q) ||
        (record.jenisSertifikat || '').toLowerCase().includes(q) ||
        (record.kodeDasarHukum || '').toLowerCase().includes(q) ||
        (record.keteranganDasarHukum || '').toLowerCase().includes(q) ||
        (record.lembaga || '').toLowerCase().includes(q) ||
        (record.keteranganRemark || '').toLowerCase().includes(q)
      );
    });
  }, [evaluatedRecords, search, districtFilter, jenisFilter, lembagaFilter, statusFilter]);

  const filteredRecordsOnly = useMemo(
    () => filtered.map((item) => item.record),
    [filtered]
  );

  const filterLabel = useMemo(() => {
    const parts: string[] = [];
    if (districtFilter !== 'ALL') parts.push(`Distrik: ${districtFilter}`);
    if (jenisFilter !== 'ALL') parts.push(`Jenis: ${jenisFilter}`);
    if (lembagaFilter !== 'ALL') parts.push(`Lembaga: ${lembagaFilter}`);
    if (statusFilter !== 'ALL') parts.push(`Status: ${statusFilter}`);
    if (search.trim()) parts.push(`Cari: "${search.trim()}"`);
    return parts.length > 0 ? parts.join(' | ') : 'Semua Data Pertanahan UP Kapuas';
  }, [districtFilter, jenisFilter, lembagaFilter, statusFilter, search]);

  const resetFilters = () => {
    setSearch('');
    setDistrictFilter('ALL');
    setJenisFilter('ALL');
    setLembagaFilter('ALL');
    setStatusFilter('ALL');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDelete(deleteTarget);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar & Filters */}
      <div className="corporate-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-xl">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor sertifikat, lokasi, dasar hukum, lembaga, atau remark..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FBFD] dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
            />
          </div>

          {/* Primary & Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportLandDatasetToExcel(
                  buildFilteredRecordsDataset(filteredRecordsOnly, filterLabel),
                  'Data_Pertanahan_UP_Kapuas'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-xs font-bold hover:brightness-95"
            >
              <FileSpreadsheet size={14} />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportLandDatasetToPdf(
                  buildFilteredRecordsDataset(filteredRecordsOnly, filterLabel),
                  'Data_Pertanahan_UP_Kapuas'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/70 text-xs font-bold hover:brightness-95"
            >
              <FileText size={14} />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportLandDatasetToCsv(
                  buildFilteredRecordsDataset(filteredRecordsOnly, filterLabel),
                  'Data_Pertanahan_UP_Kapuas'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:brightness-95"
            >
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                printLandDataset(
                  buildFilteredRecordsDataset(filteredRecordsOnly, filterLabel)
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] text-[#173B65] dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-[#0072BC]"
            >
              <Printer size={14} />
              <span>Cetak</span>
            </button>

            {canManage && (
              <>
                <button
                  type="button"
                  onClick={onImport}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 text-xs font-bold hover:brightness-95"
                >
                  <Upload size={14} />
                  <span>Import Excel / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={onAdd}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <Plus size={14} />
                  <span>Tambah Data</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Multi-Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Distrik</option>
            {districtOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={jenisFilter}
            onChange={(e) => setJenisFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jenis Sertifikat</option>
            {jenisOptions.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>

          <select
            value={lembagaFilter}
            onChange={(e) => setLembagaFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Lembaga</option>
            {lembagaOptions.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Status Masa Berlaku</option>
            {LAND_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value="REMARK_ONLY">Hanya Data Memiliki Remark</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <RotateCcw size={13} />
            <span>Reset ({filtered.length}/{evaluatedRecords.length})</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <SectionCard bodyClassName="p-0">
        {filtered.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="Data Pertanahan Tidak Ditemukan"
            description={
              evaluatedRecords.length === 0
                ? 'Belum ada data pertanahan yang tersimpan. Mulai dengan menambah data secara manual atau impor file Excel/CSV.'
                : 'Tidak ada data yang cocok dengan kata kunci atau filter yang dipilih.'
            }
            action={
              canManage && evaluatedRecords.length === 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onAdd}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold"
                  >
                    <Plus size={14} />
                    <span>Input Data Pertama</span>
                  </button>
                  <button
                    type="button"
                    onClick={onImport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EAF6FC] text-[#0072BC] text-xs font-bold"
                  >
                    <Upload size={14} />
                    <span>Import Excel / CSV</span>
                  </button>
                </div>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-left text-[10.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">No</th>
                  <th className="py-3 px-4">Distrik &amp; Jenis</th>
                  <th className="py-3 px-4">Nomor &amp; Lokasi Sertifikat</th>
                  <th className="py-3 px-4">Dasar Hukum &amp; Lembaga</th>
                  <th className="py-3 px-4">Terbit / Berakhir</th>
                  <th className="py-3 px-4">Status Expired (Otomatis)</th>
                  <th className="py-3 px-4">Remark</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map(({ record, validity }, idx) => (
                  <tr
                    key={record.landId || record.id}
                    className="hover:bg-[#EAF6FC]/35 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-bold text-slate-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 min-w-[150px]">
                      <p className="font-extrabold text-[#173B65] dark:text-slate-100">
                        {displayLandOrDash(record.distrik)}
                      </p>
                      <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1] font-semibold">
                        {displayLandOrDash(record.jenisSertifikat)}
                      </p>
                    </td>
                    <td className="py-3 px-4 min-w-[220px] max-w-[300px]">
                      <p className="font-bold text-[#173B65] dark:text-slate-100">
                        {displayLandOrDash(record.nomorSertifikat)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {displayLandOrDash(record.lokasiSertifikat)}
                      </p>
                    </td>
                    <td className="py-3 px-4 min-w-[170px] max-w-[240px]">
                      <p className="font-semibold text-[#173B65] dark:text-slate-200 truncate">
                        {displayLandOrDash(record.kodeDasarHukum)}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {displayLandOrDash(record.lembaga)}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Terbit: <strong className="text-[#173B65] dark:text-slate-200">{formatLandDate(record.tanggalTerbit)}</strong>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Akhir: <strong className="text-[#173B65] dark:text-slate-200">{formatLandDate(record.tanggalBerakhir)}</strong>
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        <LandStatusBadge
                          status={validity.status}
                          daysRemaining={validity.daysRemaining}
                        />
                        <p className="text-[10px] text-slate-400">
                          {validity.remainingLabel}
                        </p>
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-[180px]">
                      {record.keteranganRemark ? (
                        <div>
                          <p className="text-[11px] text-[#173B65] dark:text-slate-200 line-clamp-2 font-medium">
                            {record.keteranganRemark}
                          </p>
                          {record.waktuRemark && (
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {formatLandDateTime(record.waktuRemark)}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onView(record)}
                          title="Detail & Pratinjau Dokumen"
                          className="p-2 rounded-lg text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20"
                        >
                          <Eye size={15} />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEdit(record)}
                              title="Edit Data"
                              className="p-2 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(record)}
                              title="Hapus Data"
                              className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data Pertanahan?"
        description={
          <>
            Data pertanahan{' '}
            <strong>
              {deleteTarget?.nomorSertifikat || deleteTarget?.lokasiSertifikat || 'terpilih'}
            </strong>{' '}
            akan dihapus permanen dari database, sementara histori penghapusan tetap dicatat pada Audit Trail.
          </>
        }
        confirmLabel="Ya, Hapus Data"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default LandRecordsTab;
