import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  GitCommitHorizontal,
  Info,
  LayoutList,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { POSITION_CHANGE_TYPES } from '../../../data/employeeHistoryConstants';
import { SPPD_UNIT_KERJA_OPTIONS } from '../../../data/sppdConstants';
import {
  extractYearFromDate,
  formatDateId,
  getActivePositionRecord,
  sortPositionsDesc,
} from '../../../lib/employeeHistoryUtils';
import { uploadFileSmart } from '../../../lib/fileStorage';
import { cn } from '../../../lib/utils';
import { Employee, EmployeePositionHistory } from '../../../types';
import { ConfirmDialog, EmptyState } from '../../common/DashboardUI';
import { StoredFileFrame, StoredFileLink } from '../../common/StoredFileUI';

interface PositionHistorySectionProps {
  employee: Employee;
  records: EmployeePositionHistory[];
  canManage: boolean;
  onSave: (
    input: Omit<
      EmployeePositionHistory,
      'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: EmployeePositionHistory | null
  ) => Promise<string>;
  onDelete: (record: EmployeePositionHistory) => Promise<void>;
}

const buildEmptyPosForm = (employee: Employee) => ({
  jabatan: employee.jabatanLengkap || '',
  unitKerja: employee.unitPelaksana || 'UP Kapuas',
  bidang: employee.bidang || employee.subUnit || '',
  subbidang: employee.subUnit || '',
  lokasiPembangkit: employee.subUnit || employee.unitPelaksana || '',
  levelJabatan: employee.positionGrade || '',
  tanggalMulai: '',
  tanggalSelesai: '',
  isActivePosition: true,
  atasanLangsung: employee.atasanNama || '',
  nomorSk: '',
  tanggalSk: '',
  jenisPerubahan: 'Penugasan' as string,
  keterangan: '',
  dokumenSkUrl: '',
  dokumenSkName: '',
});

const PositionHistorySection: React.FC<PositionHistorySectionProps> = ({
  employee,
  records,
  canManage,
  onSave,
  onDelete,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterYear, setFilterYear] = useState('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<EmployeePositionHistory | null>(null);
  const [form, setForm] = useState(() => buildEmptyPosForm(employee));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeePositionHistory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortedAll = useMemo(() => sortPositionsDesc(records), [records]);
  const activePos = useMemo(() => getActivePositionRecord(records), [records]);

  const yearOptions = useMemo(() => {
    const yrs = new Set<string>();
    sortedAll.forEach((p) => {
      const y = extractYearFromDate(p.tanggalMulai);
      if (y) yrs.add(y);
    });
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [sortedAll]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedAll.filter((r) => {
      if (filterType !== 'ALL' && r.jenisPerubahan !== filterType) return false;
      if (filterYear !== 'ALL' && extractYearFromDate(r.tanggalMulai) !== filterYear) return false;
      if (!q) return true;
      return (
        r.jabatan.toLowerCase().includes(q) ||
        r.unitKerja.toLowerCase().includes(q) ||
        (r.bidang || '').toLowerCase().includes(q) ||
        (r.nomorSk || '').toLowerCase().includes(q)
      );
    });
  }, [sortedAll, filterType, filterYear, searchTerm]);

  const openAdd = () => {
    setEditingRecord(null);
    setForm(buildEmptyPosForm(employee));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rec: EmployeePositionHistory) => {
    setEditingRecord(rec);
    setForm({
      jabatan: rec.jabatan || '',
      unitKerja: rec.unitKerja || '',
      bidang: rec.bidang || '',
      subbidang: rec.subbidang || '',
      lokasiPembangkit: rec.lokasiPembangkit || '',
      levelJabatan: rec.levelJabatan || '',
      tanggalMulai: rec.tanggalMulai || '',
      tanggalSelesai: rec.tanggalSelesai || '',
      isActivePosition: Boolean(rec.isActivePosition ?? !rec.tanggalSelesai),
      atasanLangsung: rec.atasanLangsung || '',
      nomorSk: rec.nomorSk || '',
      tanggalSk: rec.tanggalSk || '',
      jenisPerubahan: rec.jenisPerubahan || 'Penugasan',
      keterangan: rec.keterangan || '',
      dokumenSkUrl: rec.dokumenSkUrl || '',
      dokumenSkName: rec.dokumenSkName || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleUploadSk = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError(null);
    try {
      const uploaded = await uploadFileSmart({
        file,
        fileName: `SK_Jabatan_${employee.nip}_${file.name}`,
        storagePath: `employee_history/${employee.nip}/positions/${Date.now()}_${file.name}`,
        category: 'emp_position_sk',
        label: `SK Jabatan ${employee.fullName}`,
      });
      setForm((p) => ({ ...p, dokumenSkUrl: uploaded, dokumenSkName: file.name }));
    } catch (err: any) {
      setFormError(err?.message || 'Gagal mengunggah dokumen SK.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee.id) return;
    if (!form.jabatan.trim() || !form.unitKerja.trim() || !form.tanggalMulai.trim()) {
      setFormError('Jabatan, Unit Kerja, dan Tanggal Mulai wajib diisi.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await onSave(
        {
          employeeId: employee.id,
          nip: employee.nip,
          namaPegawai: employee.fullName,
          jabatan: form.jabatan.trim(),
          unitKerja: form.unitKerja.trim(),
          bidang: form.bidang.trim() || null,
          subbidang: form.subbidang.trim() || null,
          lokasiPembangkit: form.lokasiPembangkit.trim() || null,
          levelJabatan: form.levelJabatan.trim() || null,
          tanggalMulai: form.tanggalMulai.trim(),
          tanggalSelesai: form.tanggalSelesai.trim() || null,
          isActivePosition: Boolean(form.isActivePosition && !form.tanggalSelesai.trim()),
          atasanLangsung: form.atasanLangsung.trim() || null,
          nomorSk: form.nomorSk.trim() || null,
          tanggalSk: form.tanggalSk.trim() || null,
          jenisPerubahan: form.jenisPerubahan,
          keterangan: form.keterangan.trim() || null,
          dokumenSkUrl: form.dokumenSkUrl || null,
          dokumenSkName: form.dokumenSkName || null,
        },
        editingRecord
      );
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan riwayat jabatan.');
    } finally {
      setSaving(false);
    }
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
    <div className="space-y-6">
      {/* Banner explaining non-destructive separation */}
      <div className="px-4 py-3 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25 flex items-center gap-2.5 text-xs text-[#173B65] dark:text-[#EAF6FC]">
        <Info size={16} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
        <span>
          Tab ini mencatat <strong>arsip kronologis riwayat jabatan</strong> dan tidak otomatis mengubah jabatan aktif pada master Data Pegawai. Pembaruan penempatan resmi dilakukan melalui modul Mutasi Pegawai.
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-[#D5EAF7] dark:border-slate-700/80">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Total Riwayat Jabatan
          </p>
          <p className="text-xl font-black text-[#173B65] dark:text-white mt-1 tabular-nums">
            {records.length} Penugasan
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Master Aktif: {employee.jabatanLengkap}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 sm:col-span-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Jabatan Aktif pada Riwayat Terkini
          </p>
          <p className="text-sm font-extrabold text-[#173B65] dark:text-white mt-1 truncate">
            {activePos ? activePos.jabatan : employee.jabatanLengkap}
          </p>
          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5 truncate">
            {activePos
              ? `${activePos.unitKerja}${activePos.bidang ? ` · ${activePos.bidang}` : ''} (Mulai ${formatDateId(activePos.tanggalMulai)})`
              : `${employee.unitPelaksana} · ${employee.bidang || employee.subUnit || '-'}`}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari jabatan, unit, SK..."
              className="w-full pl-8 pr-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jenis Perubahan</option>
            {POSITION_CHANGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Tahun</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold',
                viewMode === 'timeline'
                  ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] shadow-xs'
                  : 'text-slate-500'
              )}
            >
              <GitCommitHorizontal size={13} /> Timeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold',
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] shadow-xs'
                  : 'text-slate-500'
              )}
            >
              <LayoutList size={13} /> Tabel
            </button>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] hover:bg-[#173B65] text-white rounded-xl text-xs font-bold shadow-xs"
            >
              <Plus size={14} /> Tambah Jabatan
            </button>
          )}
        </div>
      </div>

      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Belum Ada Riwayat Jabatan"
          description="Catat histori jabatan pegawai secara kronologis beserta dokumen SK penugasannya."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65]"
              >
                <Plus size={14} /> Tambah Riwayat Jabatan
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'timeline' ? (
        <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-[#D5EAF7] dark:before:bg-slate-700">
          {filteredRecords.map((pos) => {
            const isActive = Boolean(pos.isActivePosition || !pos.tanggalSelesai);
            return (
              <div key={pos.id || pos.recordId} className="relative">
                <span
                  className={cn(
                    'absolute -left-6 top-4 w-5 h-5 rounded-full border-2 border-white dark:border-[#0E1A2E] flex items-center justify-center shadow-xs',
                    isActive ? 'bg-emerald-500 text-white' : 'bg-[#0072BC] text-white'
                  )}
                >
                  <Briefcase size={10} />
                </span>

                <div
                  className={cn(
                    'p-4 sm:p-5 rounded-2xl border space-y-2.5',
                    isActive
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                      : 'bg-[#F4F8FB] dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-extrabold uppercase">
                          {pos.jenisPerubahan}
                        </span>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold uppercase">
                            Aktif
                          </span>
                        )}
                        {pos.levelJabatan && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                            Level: {pos.levelJabatan}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-black text-[#173B65] dark:text-white">
                        {pos.jabatan}
                      </h4>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {pos.dokumenSkUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: pos.dokumenSkUrl!,
                              name: pos.dokumenSkName || `SK_${pos.jabatan}`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#0072BC] hover:bg-[#0072BC] hover:text-white transition-colors"
                        >
                          <Eye size={13} /> SK
                        </button>
                      )}
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(pos)}
                            className="p-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0072BC]"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(pos)}
                            className="p-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Building2 size={12} /> {pos.unitKerja}
                      {pos.bidang ? ` · ${pos.bidang}` : ''}
                      {pos.subbidang ? ` / ${pos.subbidang}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={12} /> {formatDateId(pos.tanggalMulai)} –{' '}
                      {pos.tanggalSelesai ? formatDateId(pos.tanggalSelesai) : 'Sekarang'}
                    </span>
                    {pos.nomorSk && (
                      <span className="font-mono font-bold text-[#173B65] dark:text-slate-200">
                        SK: {pos.nomorSk} {pos.tanggalSk ? `(${formatDateId(pos.tanggalSk)})` : ''}
                      </span>
                    )}
                    {pos.atasanLangsung && <span>Atasan: {pos.atasanLangsung}</span>}
                  </div>
                  {pos.keterangan && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{pos.keterangan}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#173B65] text-white text-[10px] uppercase tracking-wider">
                <th className="py-3 px-3">Jabatan</th>
                <th className="py-3 px-3">Unit Kerja / Bidang</th>
                <th className="py-3 px-3">Periode</th>
                <th className="py-3 px-3">Jenis Perubahan</th>
                <th className="py-3 px-3">No. SK</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.map((pos) => (
                <tr key={pos.id || pos.recordId} className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40">
                  <td className="py-3 px-3 font-bold text-[#173B65] dark:text-white">
                    {pos.jabatan}
                    {(pos.isActivePosition || !pos.tanggalSelesai) && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">
                        AKTIF
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                    {pos.unitKerja}
                    {pos.bidang && <p className="text-[10px] text-slate-400">{pos.bidang}</p>}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    {formatDateId(pos.tanggalMulai)} –{' '}
                    {pos.tanggalSelesai ? formatDateId(pos.tanggalSelesai) : 'Sekarang'}
                  </td>
                  <td className="py-3 px-3 font-bold text-[#0072BC] dark:text-[#72C8F1]">
                    {pos.jenisPerubahan}
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px]">{pos.nomorSk || '-'}</td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {pos.dokumenSkUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: pos.dokumenSkUrl!,
                              name: pos.dokumenSkName || pos.jabatan,
                            })
                          }
                          className="p-1.5 rounded-lg text-[#0072BC] hover:bg-[#EAF6FC]"
                        >
                          <Eye size={14} />
                        </button>
                      )}
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(pos)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0072BC]"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(pos)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                          >
                            <Trash2 size={14} />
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-gradient-to-r from-[#173B65] to-[#0072BC] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Briefcase size={18} className="text-[#F9D423]" />
                <div>
                  <h4 className="text-sm font-black">
                    {editingRecord ? 'Perbarui Riwayat Jabatan' : 'Tambah Riwayat Jabatan'}
                  </h4>
                  <p className="text-[11px] text-[#EAF6FC]">
                    NIP {employee.nip} · {employee.fullName}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-white/15">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Nama Jabatan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.jabatan}
                    onChange={(e) => setForm((p) => ({ ...p, jabatan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Unit Kerja <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    list="simap-pos-units"
                    required
                    value={form.unitKerja}
                    onChange={(e) => setForm((p) => ({ ...p, unitKerja: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                  <datalist id="simap-pos-units">
                    {SPPD_UNIT_KERJA_OPTIONS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Jenis Perubahan <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={form.jenisPerubahan}
                    onChange={(e) => setForm((p) => ({ ...p, jenisPerubahan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  >
                    {POSITION_CHANGE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">Bidang</label>
                  <input
                    type="text"
                    value={form.bidang}
                    onChange={(e) => setForm((p) => ({ ...p, bidang: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">Sub Bidang</label>
                  <input
                    type="text"
                    value={form.subbidang}
                    onChange={(e) => setForm((p) => ({ ...p, subbidang: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Lokasi Pembangkit
                  </label>
                  <input
                    type="text"
                    value={form.lokasiPembangkit}
                    onChange={(e) => setForm((p) => ({ ...p, lokasiPembangkit: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Level / Grade Jabatan
                  </label>
                  <input
                    type="text"
                    value={form.levelJabatan}
                    onChange={(e) => setForm((p) => ({ ...p, levelJabatan: e.target.value }))}
                    placeholder="Contoh: Supervisor Atas / Spv"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Tanggal Mulai <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={form.tanggalMulai}
                    onChange={(e) => setForm((p) => ({ ...p, tanggalMulai: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Tanggal Selesai (Kosongkan jika aktif)
                  </label>
                  <input
                    type="date"
                    value={form.tanggalSelesai}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        tanggalSelesai: e.target.value,
                        isActivePosition: !e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Nomor SK
                  </label>
                  <input
                    type="text"
                    value={form.nomorSk}
                    onChange={(e) => setForm((p) => ({ ...p, nomorSk: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Tanggal SK
                  </label>
                  <input
                    type="date"
                    value={form.tanggalSk}
                    onChange={(e) => setForm((p) => ({ ...p, tanggalSk: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Atasan Langsung
                  </label>
                  <input
                    type="text"
                    value={form.atasanLangsung}
                    onChange={(e) => setForm((p) => ({ ...p, atasanLangsung: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Keterangan
                  </label>
                  <textarea
                    rows={2}
                    value={form.keterangan}
                    onChange={(e) => setForm((p) => ({ ...p, keterangan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 font-bold text-[#173B65] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActivePosition}
                  onChange={(e) => setForm((p) => ({ ...p, isActivePosition: e.target.checked }))}
                  className="rounded border-slate-300 text-[#0072BC]"
                />
                Tandai sebagai Jabatan Aktif pada Riwayat
              </label>

              <div className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/50 border border-dashed border-[#0072BC]/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#173B65] dark:text-slate-100">Dokumen SK Jabatan (Opsional)</p>
                  <p className="text-[11px] text-slate-500">
                    {form.dokumenSkName ? (
                      <span className="text-emerald-600 font-bold inline-flex items-center gap-1">
                        <CheckCircle2 size={12} /> {form.dokumenSkName}
                      </span>
                    ) : (
                      'PDF / Gambar SK'
                    )}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white font-bold cursor-pointer">
                  {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                  {uploading ? 'Mengunggah...' : 'Unggah SK'}
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={handleUploadSk}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white font-bold disabled:opacity-50"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan Jabatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 bg-[#173B65] text-white flex items-center justify-between">
              <span className="text-xs font-black truncate">{previewDoc.name}</span>
              <div className="flex items-center gap-3">
                <StoredFileLink
                  url={previewDoc.url}
                  fileName={previewDoc.name}
                  className="px-3 py-1 rounded-lg bg-[#F9D423] text-[#173B65] text-[11px] font-black"
                >
                  Buka / Unduh
                </StoredFileLink>
                <button type="button" onClick={() => setPreviewDoc(null)} className="p-1 rounded-lg hover:bg-white/15">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="p-4">
              <StoredFileFrame url={previewDoc.url} title={previewDoc.name} />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Riwayat Jabatan?"
        description={`Riwayat jabatan "${deleteTarget?.jabatan || ''}" akan dihapus dari profil pegawai.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default PositionHistorySection;
