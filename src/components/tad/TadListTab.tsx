import React, { useMemo, useState } from 'react';
import {
  Search,
  Filter,
  MapPin,
  Building2,
  Briefcase,
  FileSpreadsheet,
  FileText,
  Printer,
  Eye,
  Edit,
  Trash2,
  Plus,
  ChevronLeft,
  ChevronRight,
  Users,
} from 'lucide-react';
import { TadEmployee, TadVendorMaster } from '../../types';
import {
  getAllTadLocations,
  getLocationsForTadUnit,
  TAD_UNIT_OPTIONS,
} from '../../data/tadConstants';
import {
  displayOrDash,
  formatTadDate,
  getTadDisplayLabel,
  resolveTadLogoUrl,
} from '../../lib/tadUtils';
import {
  exportTadToExcel,
  exportTadToPdf,
  printTadList,
} from '../../lib/tadExport';
import { ConfirmDialog, EmptyState } from '../common/DashboardUI';
import { TadAvatar, TadLogoBadge } from './TadLogoBadge';

interface TadListTabProps {
  records: TadEmployee[];
  vendors: TadVendorMaster[];
  canEdit: boolean;
  onCreateNew: () => void;
  onViewDetail: (record: TadEmployee) => void;
  onEdit: (record: TadEmployee) => void;
  onDelete: (record: TadEmployee) => Promise<void>;
}

export const TadListTab: React.FC<TadListTabProps> = ({
  records,
  vendors,
  canEdit,
  onCreateNew,
  onViewDetail,
  onEdit,
  onDelete,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [vendorFilter, setVendorFilter] = useState('ALL');
  const [jabatanFilter, setJabatanFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState<TadEmployee | null>(null);
  const [deleting, setDeleting] = useState(false);

  const itemsPerPage = 12;

  const locationOptions = useMemo(() => {
    if (unitFilter === 'ALL') return getAllTadLocations();
    return getLocationsForTadUnit(unitFilter);
  }, [unitFilter]);

  const jabatanOptions = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.jabatan && r.jabatan.trim()) set.add(r.jabatan.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((r) => {
      const matchSearch =
        !q ||
        (r.nama || '').toLowerCase().includes(q) ||
        (r.nid || '').toLowerCase().includes(q) ||
        (r.jabatan || '').toLowerCase().includes(q) ||
        (r.atasanNama || '').toLowerCase().includes(q) ||
        (r.atasanJabatan || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q);
      const matchUnit = unitFilter === 'ALL' || (r.unitKerja || '') === unitFilter;
      const matchLocation =
        locationFilter === 'ALL' || (r.lokasiPembangkit || '') === locationFilter;
      const matchVendor =
        vendorFilter === 'ALL' || (r.perusahaan || '') === vendorFilter;
      const matchJabatan =
        jabatanFilter === 'ALL' || (r.jabatan || '').trim() === jabatanFilter;
      return (
        matchSearch &&
        matchUnit &&
        matchLocation &&
        matchVendor &&
        matchJabatan
      );
    });
  }, [records, searchTerm, unitFilter, locationFilter, vendorFilter, jabatanFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * itemsPerPage;
  const pageItems = filteredRecords.slice(startIdx, startIdx + itemsPerPage);

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (unitFilter !== 'ALL') parts.push(unitFilter);
    if (locationFilter !== 'ALL') parts.push(locationFilter);
    if (vendorFilter !== 'ALL') parts.push(vendorFilter);
    if (jabatanFilter !== 'ALL') parts.push(jabatanFilter);
    return parts.length > 0 ? parts.join(' · ') : 'Semua Unit & Perusahaan';
  }, [unitFilter, locationFilter, vendorFilter, jabatanFilter]);

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await onDelete(confirmDelete);
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="corporate-card overflow-hidden">
        {/* Filter & Export Toolbar */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B]/60 space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari Nama, NID, Jabatan, atau Email TAD..."
                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={filteredRecords.length === 0}
                onClick={() => exportTadToExcel(filteredRecords)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-bold hover:border-emerald-500 transition-colors disabled:opacity-40"
              >
                <FileSpreadsheet size={14} />
                Excel
              </button>
              <button
                type="button"
                disabled={filteredRecords.length === 0}
                onClick={() => exportTadToPdf(filteredRecords, activeFilterSummary)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold hover:border-red-400 transition-colors disabled:opacity-40"
              >
                <FileText size={14} />
                PDF
              </button>
              <button
                type="button"
                disabled={filteredRecords.length === 0}
                onClick={() => printTadList(filteredRecords, activeFilterSummary)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200 rounded-xl text-xs font-bold hover:border-[#0072BC] transition-colors disabled:opacity-40"
              >
                <Printer size={14} />
                Cetak
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] hover:bg-[#173B65] text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
                >
                  <Plus size={15} />
                  Tambah Data TAD
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <Filter size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={unitFilter}
                onChange={(e) => {
                  setUnitFilter(e.target.value);
                  setLocationFilter('ALL');
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
              >
                <option value="ALL" className="dark:bg-slate-900">
                  Semua Unit Kerja
                </option>
                {TAD_UNIT_OPTIONS.map((unit) => (
                  <option key={unit} value={unit} className="dark:bg-slate-900">
                    {unit}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <MapPin size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={locationFilter}
                onChange={(e) => {
                  setLocationFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
              >
                <option value="ALL" className="dark:bg-slate-900">
                  Semua Lokasi Pembangkit
                </option>
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc} className="dark:bg-slate-900">
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <Building2 size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={vendorFilter}
                onChange={(e) => {
                  setVendorFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none max-w-[230px]"
              >
                <option value="ALL" className="dark:bg-slate-900">
                  Semua Perusahaan Penyedia
                </option>
                {vendors.map((v) => (
                  <option key={v.vendorId} value={v.namaPerusahaan} className="dark:bg-slate-900">
                    {v.namaPerusahaan}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <Briefcase size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={jabatanFilter}
                onChange={(e) => {
                  setJabatanFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none max-w-[200px]"
              >
                <option value="ALL" className="dark:bg-slate-900">
                  Semua Jabatan
                </option>
                {jabatanOptions.map((j) => (
                  <option key={j} value={j} className="dark:bg-slate-900">
                    {j}
                  </option>
                ))}
              </select>
            </div>

            {(searchTerm ||
              unitFilter !== 'ALL' ||
              locationFilter !== 'ALL' ||
              vendorFilter !== 'ALL' ||
              jabatanFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setUnitFilter('ALL');
                  setLocationFilter('ALL');
                  setVendorFilter('ALL');
                  setJabatanFilter('ALL');
                  setCurrentPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#0072BC]"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        {pageItems.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              records.length === 0
                ? 'Belum Ada Data Tenaga Alih Daya'
                : 'Tidak Ada Data TAD yang Cocok'
            }
            description={
              records.length === 0
                ? 'Tambahkan data Tenaga Alih Daya pertama. Seluruh field form bersifat opsional sehingga Anda dapat menyimpan data kapan saja.'
                : 'Ubah kata kunci pencarian atau filter unit/perusahaan untuk melihat data lainnya.'
            }
            action={
              canEdit && records.length === 0 ? (
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0072BC] hover:bg-[#173B65] text-white rounded-xl text-xs font-bold"
                >
                  <Plus size={15} />
                  Tambah Data TAD
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8FB] dark:bg-[#0B172A] border-b border-slate-200/80 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Personel &amp; Foto</th>
                  <th className="py-3.5 px-4">NID</th>
                  <th className="py-3.5 px-4">Jabatan</th>
                  <th className="py-3.5 px-4">Unit Kerja &amp; Lokasi Pembangkit</th>
                  <th className="py-3.5 px-4">Perusahaan Penyedia</th>
                  <th className="py-3.5 px-4">Pendidikan &amp; Masuk</th>
                  <th className="py-3.5 px-4 text-center">Sertifikasi</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {pageItems.map((rec) => {
                  const logoUrl = resolveTadLogoUrl(rec, vendors);
                  const certCount = rec.riwayatSertifikasi?.length || 0;
                  return (
                    <tr
                      key={rec.tadId || rec.id}
                      className="hover:bg-[#EAF6FC]/40 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <TadAvatar fotoUrl={rec.fotoUrl} nama={rec.nama} size="sm" />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onViewDetail(rec)}
                              className="text-left font-extrabold text-[#173B65] dark:text-slate-100 hover:text-[#0072BC] dark:hover:text-[#72C8F1] truncate block max-w-[210px]"
                            >
                              {displayOrDash(rec.nama)}
                            </button>
                            <p className="text-[11px] text-slate-400 truncate max-w-[210px]">
                              {displayOrDash(rec.email)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-bold text-[#173B65] dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {displayOrDash(rec.nid)}
                      </td>
                      <td className="py-3 px-4 min-w-[160px]">
                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                          {displayOrDash(rec.jabatan)}
                        </p>
                        {rec.atasanNama && (
                          <p className="text-[11px] text-slate-400 truncate max-w-[200px]">
                            Atasan: {rec.atasanNama}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <p className="font-bold text-[#173B65] dark:text-slate-200">
                          {displayOrDash(rec.unitKerja)}
                        </p>
                        <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1] font-semibold">
                          {displayOrDash(rec.lokasiPembangkit)}
                        </p>
                      </td>
                      <td className="py-3 px-4 min-w-[210px]">
                        <div className="flex items-center gap-2.5">
                          <TadLogoBadge
                            logoUrl={logoUrl}
                            companyName={rec.perusahaan}
                            size="sm"
                          />
                          <span className="font-semibold text-slate-700 dark:text-slate-200 line-clamp-2">
                            {displayOrDash(rec.perusahaan)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-bold text-[#173B65] dark:text-slate-200">
                          {displayOrDash(rec.pendidikanTerakhir)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatTadDate(rec.tanggalMasukKerja)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-extrabold tabular-nums">
                          {certCount}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewDetail(rec)}
                            title="Detail Profil TAD"
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/30 transition-colors"
                          >
                            <Eye size={14} />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEdit(rec)}
                                title="Edit Data TAD"
                                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors"
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(rec)}
                                title="Hapus Data TAD"
                                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filteredRecords.length > itemsPerPage && (
          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B]/40 flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-slate-500 dark:text-slate-400 font-medium">
              Menampilkan{' '}
              <strong className="text-[#173B65] dark:text-slate-100">
                {startIdx + 1}–{Math.min(startIdx + itemsPerPage, filteredRecords.length)}
              </strong>{' '}
              dari{' '}
              <strong className="text-[#173B65] dark:text-slate-100">
                {filteredRecords.length}
              </strong>{' '}
              data TAD
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-slate-600 dark:text-slate-300 disabled:opacity-40"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-3 py-1 font-bold text-[#173B65] dark:text-slate-200 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-slate-600 dark:text-slate-300 disabled:opacity-40"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Hapus Data Tenaga Alih Daya"
        description={
          <span>
            Apakah Anda yakin ingin menghapus data TAD{' '}
            <strong>{confirmDelete ? getTadDisplayLabel(confirmDelete) : ''}</strong>?
            Tindakan ini tercatat pada audit log sistem.
          </span>
        }
        confirmLabel="Ya, Hapus Data"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setConfirmDelete(null)}
      />
    </div>
  );
};
