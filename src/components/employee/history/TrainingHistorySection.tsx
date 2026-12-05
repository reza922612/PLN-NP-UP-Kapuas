import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  GitCommitHorizontal,
  LayoutList,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatDateId,
  groupTrainingsByYear,
  hasTrainingCertificate,
  isTrainingPassed,
  sortTrainingsDesc,
} from '../../../lib/employeeHistoryUtils';
import { uploadFileSmart } from '../../../lib/fileStorage';
import { AnalyzedTrainingImportRow, DuplicateImportPolicy } from '../../../lib/employeeTrainingImport';
import { cn } from '../../../lib/utils';
import { Employee, EmployeeTrainingHistory } from '../../../types';
import { ConfirmDialog, EmptyState } from '../../common/DashboardUI';
import { StoredFileFrame, StoredFileLink } from '../../common/StoredFileUI';
import TrainingImportModal from './TrainingImportModal';

interface TrainingHistorySectionProps {
  employee: Employee;
  allEmployees?: Employee[];
  records: EmployeeTrainingHistory[];
  canManage: boolean;
  onSave: (
    input: Omit<
      EmployeeTrainingHistory,
      'id' | 'recordId' | 'dedupeKey' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: EmployeeTrainingHistory | null
  ) => Promise<string>;
  onDelete: (record: EmployeeTrainingHistory) => Promise<void>;
  onBulkImport?: (params: {
    validNewRows: AnalyzedTrainingImportRow[];
    duplicateRows: AnalyzedTrainingImportRow[];
    duplicatePolicy: DuplicateImportPolicy;
    fileName: string;
    onProgress?: (done: number, total: number) => void;
  }) => Promise<{ createdCount: number; updatedCount: number; skippedDuplicates: number }>;
}

const buildEmptyTrainingForm = (employee: Employee) => ({
  nip: employee.nip || '',
  nama: employee.fullName || '',
  updl: '',
  jnspermintaandiklat: '',
  kodeJudul: '',
  namaJudul: '',
  jnspenyelenggaraandiklat: '',
  rTglMulai: '',
  rTglSelesai: '',
  unitLevel1: employee.unitPelaksana || '',
  kehadiran: '',
  statusRealisasi: '',
  nilai: '',
  gradeNilai: '',
  kelulusan: '',
  kodeSertifikat: '',
  tglPenyelesaian: '',
  email: employee.emailKorporat || '',
  personelArea: employee.subUnit || employee.unitPelaksana || '',
  attachmentUrl: '',
  attachmentName: '',
});

const TrainingHistorySection: React.FC<TrainingHistorySectionProps> = ({
  employee,
  allEmployees,
  records,
  canManage,
  onSave,
  onDelete,
  onBulkImport,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterYear, setFilterYear] = useState('ALL');
  const [filterKelulusan, setFilterKelulusan] = useState<'ALL' | 'LULUS' | 'TIDAK' | 'CERT'>('ALL');
  const [filterUpdl, setFilterUpdl] = useState('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');
  const [collapsedYears, setCollapsedYears] = useState<Record<string, boolean>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<EmployeeTrainingHistory | null>(null);
  const [form, setForm] = useState(() => buildEmptyTrainingForm(employee));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailRecord, setDetailRecord] = useState<EmployeeTrainingHistory | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeTrainingHistory | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const sortedAll = useMemo(() => sortTrainingsDesc(records), [records]);

  const yearOptions = useMemo(() => {
    const groups = groupTrainingsByYear(sortedAll);
    return groups.map((g) => g.year);
  }, [sortedAll]);

  const updlOptions = useMemo(() => {
    const set = new Set<string>();
    sortedAll.forEach((r) => {
      if (r.updl?.trim()) set.add(r.updl.trim());
    });
    return Array.from(set).sort();
  }, [sortedAll]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedAll.filter((r) => {
      if (filterYear !== 'ALL') {
        const y =
          (r.tglPenyelesaian || '').slice(0, 4) ||
          (r.rTglMulai || '').slice(0, 4) ||
          (r.rTglSelesai || '').slice(0, 4) ||
          'Lainnya';
        if (y !== filterYear) return false;
      }
      if (filterUpdl !== 'ALL' && (r.updl || '').trim() !== filterUpdl) return false;
      if (filterKelulusan === 'LULUS' && !isTrainingPassed(r.kelulusan, r.statusRealisasi)) return false;
      if (filterKelulusan === 'TIDAK' && isTrainingPassed(r.kelulusan, r.statusRealisasi)) return false;
      if (filterKelulusan === 'CERT' && !hasTrainingCertificate(r)) return false;
      if (!q) return true;
      return (
        (r.namaJudul || '').toLowerCase().includes(q) ||
        (r.kodeJudul || '').toLowerCase().includes(q) ||
        (r.updl || '').toLowerCase().includes(q) ||
        (r.kodeSertifikat || '').toLowerCase().includes(q) ||
        (r.jnspenyelenggaraandiklat || '').toLowerCase().includes(q)
      );
    });
  }, [sortedAll, filterYear, filterUpdl, filterKelulusan, searchTerm]);

  const groupedByYear = useMemo(() => groupTrainingsByYear(filteredRecords), [filteredRecords]);
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginatedRows = useMemo(
    () => filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredRecords, currentPage]
  );

  const stats = useMemo(() => {
    const passed = sortedAll.filter((r) => isTrainingPassed(r.kelulusan, r.statusRealisasi)).length;
    const cert = sortedAll.filter(hasTrainingCertificate).length;
    const latest = sortedAll[0] || null;
    return { total: sortedAll.length, passed, cert, latest };
  }, [sortedAll]);

  const openAdd = () => {
    setEditingRecord(null);
    setForm(buildEmptyTrainingForm(employee));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rec: EmployeeTrainingHistory) => {
    setEditingRecord(rec);
    setForm({
      nip: employee.nip || rec.nip,
      nama: employee.fullName || rec.nama,
      updl: rec.updl || '',
      jnspermintaandiklat: rec.jnspermintaandiklat || '',
      kodeJudul: rec.kodeJudul || '',
      namaJudul: rec.namaJudul || '',
      jnspenyelenggaraandiklat: rec.jnspenyelenggaraandiklat || '',
      rTglMulai: rec.rTglMulai || '',
      rTglSelesai: rec.rTglSelesai || '',
      unitLevel1: rec.unitLevel1 || employee.unitPelaksana || '',
      kehadiran: rec.kehadiran || '',
      statusRealisasi: rec.statusRealisasi || '',
      nilai: rec.nilai || '',
      gradeNilai: rec.gradeNilai || '',
      kelulusan: rec.kelulusan || '',
      kodeSertifikat: rec.kodeSertifikat || '',
      tglPenyelesaian: rec.tglPenyelesaian || '',
      email: rec.email || employee.emailKorporat || '',
      personelArea: rec.personelArea || employee.subUnit || employee.unitPelaksana || '',
      attachmentUrl: rec.attachmentUrl || '',
      attachmentName: rec.attachmentName || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError(null);
    try {
      const uploaded = await uploadFileSmart({
        file,
        fileName: `Sertifikat_Diklat_${employee.nip}_${file.name}`,
        storagePath: `employee_history/${employee.nip}/trainings/${Date.now()}_${file.name}`,
        category: 'emp_training_cert',
        label: `Sertifikat Pelatihan ${employee.fullName}`,
      });
      setForm((prev) => ({ ...prev, attachmentUrl: uploaded, attachmentName: file.name }));
    } catch (err: any) {
      setFormError(err?.message || 'Gagal mengunggah sertifikat pelatihan.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee.id) return;
    if (!form.namaJudul.trim()) {
      setFormError('Nama Judul Pelatihan wajib diisi.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await onSave(
        {
          employeeId: employee.id,
          nip: employee.nip,
          nama: employee.fullName,
          updl: form.updl.trim() || null,
          jnspermintaandiklat: form.jnspermintaandiklat.trim() || null,
          kodeJudul: form.kodeJudul.trim() || null,
          namaJudul: form.namaJudul.trim(),
          jnspenyelenggaraandiklat: form.jnspenyelenggaraandiklat.trim() || null,
          rTglMulai: form.rTglMulai.trim() || null,
          rTglSelesai: form.rTglSelesai.trim() || null,
          unitLevel1: form.unitLevel1.trim() || null,
          kehadiran: form.kehadiran.trim() || null,
          statusRealisasi: form.statusRealisasi.trim() || null,
          nilai: form.nilai.trim() || null,
          gradeNilai: form.gradeNilai.trim() || null,
          kelulusan: form.kelulusan.trim() || null,
          kodeSertifikat: form.kodeSertifikat.trim() || null,
          tglPenyelesaian: form.tglPenyelesaian.trim() || null,
          email: form.email.trim() || null,
          personelArea: form.personelArea.trim() || null,
          attachmentUrl: form.attachmentUrl || null,
          attachmentName: form.attachmentName || null,
          sourceType: editingRecord?.sourceType || 'manual',
        },
        editingRecord
      );
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan riwayat pelatihan.');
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
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-[#D5EAF7] dark:border-slate-700/80">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Total Pelatihan
          </p>
          <p className="text-xl font-black text-[#173B65] dark:text-white mt-1 tabular-nums">
            {stats.total} Program
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            NIP {employee.nip}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Kelulusan Tercatat
          </p>
          <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {stats.passed} Lulus
          </p>
          <p className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
            {stats.total > 0 ? `${Math.round((stats.passed / stats.total) * 100)}% tingkat kelulusan` : 'Belum ada data'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
            Sertifikat Diklat
          </p>
          <p className="text-xl font-black text-[#173B65] dark:text-white mt-1 tabular-nums">
            {stats.cert} Dokumen
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Kode sertifikat / lampiran
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-[#F9D423]/10 border border-amber-200 dark:border-[#F9D423]/30">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#F9D423]">
            Diklat Terbaru
          </p>
          <p className="text-xs font-extrabold text-[#173B65] dark:text-white mt-1.5 line-clamp-2">
            {stats.latest ? stats.latest.namaJudul : 'Belum ada riwayat'}
          </p>
          {stats.latest && (
            <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 mt-1">
              {formatDateId(stats.latest.tglPenyelesaian || stats.latest.rTglMulai)}
            </p>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1 sm:flex-initial">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari judul, kode, sertifikat..."
              className="w-full pl-8 pr-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 focus:outline-none focus:border-[#0072BC]"
            />
          </div>

          <select
            value={filterYear}
            onChange={(e) => {
              setFilterYear(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:outline-none focus:border-[#0072BC]"
          >
            <option value="ALL">Semua Tahun</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          <select
            value={filterKelulusan}
            onChange={(e) => {
              setFilterKelulusan(e.target.value as any);
              setCurrentPage(1);
            }}
            className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:outline-none focus:border-[#0072BC]"
          >
            <option value="ALL">Semua Kelulusan</option>
            <option value="LULUS">Lulus</option>
            <option value="TIDAK">Belum / Tidak Lulus</option>
            <option value="CERT">Memiliki Sertifikat</option>
          </select>

          {updlOptions.length > 0 && (
            <select
              value={filterUpdl}
              onChange={(e) => {
                setFilterUpdl(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:outline-none focus:border-[#0072BC]"
            >
              <option value="ALL">Semua UPDL</option>
              {updlOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors',
                viewMode === 'timeline'
                  ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              <GitCommitHorizontal size={13} />
              Per Tahun
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors',
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              <LayoutList size={13} />
              Tabel 19 Field
            </button>
          </div>

          {canManage && onBulkImport && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
            >
              <FileSpreadsheet size={14} />
              Import CSV / Excel
            </button>
          )}

          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] hover:bg-[#173B65] text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
            >
              <Plus size={14} />
              Tambah Pelatihan
            </button>
          )}
        </div>
      </div>

      {/* Main View */}
      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Belum Ada Riwayat Pelatihan Terstruktur"
          description={
            records.length === 0
              ? `Pegawai ${employee.fullName} (NIP ${employee.nip}) belum memiliki data pembelajaran terstruktur 19 field.`
              : 'Tidak ada data pelatihan yang sesuai dengan filter atau pencarian Anda.'
          }
          action={
            canManage ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openAdd}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65]"
                >
                  <Plus size={14} />
                  Input Manual Pelatihan
                </button>
                {onBulkImport && (
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700"
                  >
                    <FileSpreadsheet size={14} />
                    Import CSV / Excel
                  </button>
                )}
              </div>
            ) : undefined
          }
        />
      ) : viewMode === 'timeline' ? (
        <div className="space-y-4">
          {groupedByYear.map((group) => {
            const isCollapsed = Boolean(collapsedYears[group.year]);
            return (
              <div
                key={group.year}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-[#0E1A2E]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedYears((prev) => ({ ...prev, [group.year]: !prev[group.year] }))
                  }
                  className="w-full px-5 py-3.5 bg-[#F8FBFD] dark:bg-[#11223B]/70 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 hover:bg-[#EAF6FC]/50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronRight size={16} className="text-[#0072BC]" />
                    ) : (
                      <ChevronDown size={16} className="text-[#0072BC]" />
                    )}
                    <span className="text-sm font-black text-[#173B65] dark:text-white">
                      Tahun {group.year}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-extrabold">
                      {group.items.length} Pelatihan
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {group.items.filter((i) => isTrainingPassed(i.kelulusan, i.statusRealisasi)).length} Lulus ·{' '}
                    {group.items.filter(hasTrainingCertificate).length} Bersertifikat
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {group.items.map((item) => {
                      const passed = isTrainingPassed(item.kelulusan, item.statusRealisasi);
                      const hasCert = hasTrainingCertificate(item);
                      return (
                        <div
                          key={item.id || item.recordId}
                          className="p-4 sm:p-5 hover:bg-[#F8FBFD]/70 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {item.kodeJudul && (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px] font-bold">
                                    {item.kodeJudul}
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    'px-2 py-0.5 rounded text-[10px] font-extrabold uppercase',
                                    passed
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : item.kelulusan
                                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                  )}
                                >
                                  {item.kelulusan || item.statusRealisasi || 'Tercatat'}
                                </span>
                                {item.sourceType === 'import' && (
                                  <span className="px-2 py-0.5 rounded bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold">
                                    Import
                                  </span>
                                )}
                              </div>

                              <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white leading-snug">
                                {item.namaJudul}
                              </h4>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {(item.updl || item.jnspenyelenggaraandiklat) && (
                                  <span>
                                    Penyelenggara: <strong className="text-[#173B65] dark:text-slate-200">{item.updl || '-'}</strong>
                                    {item.jnspenyelenggaraandiklat ? ` (${item.jnspenyelenggaraandiklat})` : ''}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1">
                                  <Calendar size={12} />
                                  {formatDateId(item.rTglMulai)} – {formatDateId(item.rTglSelesai || item.tglPenyelesaian)}
                                </span>
                                {item.nilai && (
                                  <span>
                                    Nilai: <strong className="text-[#0072BC] dark:text-[#72C8F1]">{item.nilai}</strong>
                                    {item.gradeNilai ? ` (${item.gradeNilai})` : ''}
                                  </span>
                                )}
                                {hasCert && item.kodeSertifikat && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-mono font-bold">
                                    <Award size={12} /> {item.kodeSertifikat}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setDetailRecord(item)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC]"
                              >
                                Detail 19 Field
                              </button>
                              {item.attachmentUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      url: item.attachmentUrl!,
                                      name: item.attachmentName || item.namaJudul,
                                    })
                                  }
                                  className="p-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#0072BC] hover:text-white transition-colors"
                                  title="Lihat Sertifikat"
                                >
                                  <Eye size={14} />
                                </button>
                              )}
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEdit(item)}
                                    className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0072BC]"
                                    title="Edit Pelatihan"
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(item)}
                                    className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50"
                                    title="Hapus Pelatihan"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#173B65] text-white text-[10px] uppercase tracking-wider">
                  <th className="py-3 px-3">Kode</th>
                  <th className="py-3 px-3">Nama Judul</th>
                  <th className="py-3 px-3">UPDL / Penyelenggara</th>
                  <th className="py-3 px-3">Tgl Mulai - Selesai</th>
                  <th className="py-3 px-3">Kehadiran / Realisasi</th>
                  <th className="py-3 px-3">Nilai / Grade</th>
                  <th className="py-3 px-3">Kelulusan</th>
                  <th className="py-3 px-3">Kode Sertifikat</th>
                  <th className="py-3 px-3">Tgl Penyelesaian</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedRows.map((item) => (
                  <tr key={item.id || item.recordId} className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-mono font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {item.kodeJudul || '-'}
                    </td>
                    <td className="py-3 px-3 font-bold text-[#173B65] dark:text-white min-w-[200px]">
                      {item.namaJudul}
                      {item.jnspermintaandiklat && (
                        <p className="text-[10px] font-normal text-slate-400">{item.jnspermintaandiklat}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">{item.updl || '-'}</span>
                      {item.jnspenyelenggaraandiklat && (
                        <p className="text-[10px] text-slate-400">{item.jnspenyelenggaraandiklat}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {formatDateId(item.rTglMulai)} – {formatDateId(item.rTglSelesai)}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                      {item.kehadiran || '-'} / {item.statusRealisasi || '-'}
                    </td>
                    <td className="py-3 px-3 font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                      {item.nilai || '-'} {item.gradeNilai ? `(${item.gradeNilai})` : ''}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-bold">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded text-[10px]',
                          isTrainingPassed(item.kelulusan, item.statusRealisasi)
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {item.kelulusan || '-'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {item.kodeSertifikat || '-'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {formatDateId(item.tglPenyelesaian)}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailRecord(item)}
                          className="p-1.5 rounded-lg text-[#0072BC] hover:bg-[#EAF6FC]"
                          title="Detail Lengkap"
                        >
                          <Eye size={14} />
                        </button>
                        {item.attachmentUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                url: item.attachmentUrl!,
                                name: item.attachmentName || item.namaJudul,
                              })
                            }
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                            title="Lihat Lampiran"
                          >
                            <FileText size={14} />
                          </button>
                        )}
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#0072BC]"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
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

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                Menampilkan {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredRecords.length)} dari {filteredRecords.length} pelatihan
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                <span className="px-2 font-bold text-[#173B65] dark:text-slate-200">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Read-only Legacy Summary Notice if legacy arrays exist */}
      {((employee.trainings?.length || 0) > 0 || (employee.certifications?.length || 0) > 0) && (
        <div className="p-4 rounded-2xl bg-[#F8FBFD] dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Arsip Ringkas Sertifikasi &amp; Pelatihan Profil Awal ({(employee.certifications?.length || 0) + (employee.trainings?.length || 0)})
            </h5>
            <span className="text-[10px] font-semibold text-slate-400">Read-Only Referensi</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(employee.certifications || []).map((c, idx) => (
              <div
                key={`cert_${idx}`}
                className="p-3 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">{c.namaSertifikasi}</p>
                  <p className="text-[10px] text-slate-400">
                    Sertifikasi · {formatDateId(c.tanggalPelaksanaan)} s/d {formatDateId(c.masaBerlaku)}
                  </p>
                </div>
                {c.certificateUrl && (
                  <StoredFileLink
                    url={c.certificateUrl}
                    fileName={c.namaSertifikasi}
                    className="p-1.5 rounded-lg text-[#0072BC] hover:bg-[#EAF6FC]"
                  >
                    <FileText size={14} />
                  </StoredFileLink>
                )}
              </div>
            ))}
            {(employee.trainings || []).map((t, idx) => (
              <div
                key={`leg_${idx}`}
                className="p-3 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">{t.namaPelatihan}</p>
                  <p className="text-[10px] text-slate-400">Pelatihan Awal · {formatDateId(t.tanggalPelaksanaan)}</p>
                </div>
                {t.certificateUrl && (
                  <StoredFileLink
                    url={t.certificateUrl}
                    fileName={t.namaPelatihan}
                    className="p-1.5 rounded-lg text-[#0072BC] hover:bg-[#EAF6FC]"
                  >
                    <FileText size={14} />
                  </StoredFileLink>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detail 19-Field Modal */}
      {detailRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#173B65] text-white flex items-center justify-between">
              <div className="min-w-0">
                <h4 className="text-sm font-black truncate">{detailRecord.namaJudul}</h4>
                <p className="text-[11px] text-[#72C8F1] font-mono">
                  NIP {detailRecord.nip} · {detailRecord.nama}
                </p>
              </div>
              <button type="button" onClick={() => setDetailRecord(null)} className="p-1 rounded-lg hover:bg-white/15">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
              {[
                ['1. NIP', detailRecord.nip],
                ['2. NAMA', detailRecord.nama],
                ['3. UPDL', detailRecord.updl],
                ['4. Jnspermintaandiklat', detailRecord.jnspermintaandiklat],
                ['5. Kode Judul', detailRecord.kodeJudul],
                ['6. Nama Judul', detailRecord.namaJudul],
                ['7. Jnspenyelenggaraandiklat', detailRecord.jnspenyelenggaraandiklat],
                ['8. R.Tgl_Mulai', formatDateId(detailRecord.rTglMulai)],
                ['9. R.Tgl_Selesai', formatDateId(detailRecord.rTglSelesai)],
                ['10. Unit_Level1', detailRecord.unitLevel1],
                ['11. Kehadiran', detailRecord.kehadiran],
                ['12. Status Realisasi', detailRecord.statusRealisasi],
                ['13. Nilai', detailRecord.nilai],
                ['14. Grade Nilai', detailRecord.gradeNilai],
                ['15. Kelulusan', detailRecord.kelulusan],
                ['16. Kode Sertifikat', detailRecord.kodeSertifikat],
                ['17. Tgl_Penyelesaian', formatDateId(detailRecord.tglPenyelesaian)],
                ['18. Email', detailRecord.email],
                ['19. Personel Area', detailRecord.personelArea],
              ].map(([label, val]) => (
                <div key={label as string} className="p-3 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">{label}</p>
                  <p className="font-bold text-[#173B65] dark:text-slate-100 mt-0.5 break-words">
                    {val || '-'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit 19-Field Training Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-gradient-to-r from-[#173B65] to-[#0072BC] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BookOpen size={18} className="text-[#F9D423]" />
                <div>
                  <h4 className="text-sm font-black">
                    {editingRecord ? 'Perbarui Riwayat Pelatihan' : 'Tambah Riwayat Pelatihan / Pembelajaran'}
                  </h4>
                  <p className="text-[11px] text-[#EAF6FC]">
                    Terhubung ke NIP {employee.nip} · {employee.fullName}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg hover:bg-white/15">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 font-bold">
                  {formError}
                </div>
              )}

              {/* Identitas Pegawai & Unit (Auto-synced from Master) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">1. NIP (Master)</label>
                  <input
                    type="text"
                    readOnly
                    value={form.nip}
                    className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-600 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">2. NAMA (Master)</label>
                  <input
                    type="text"
                    readOnly
                    value={form.nama}
                    className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-600 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">10. Unit_Level1</label>
                  <input
                    type="text"
                    value={form.unitLevel1}
                    onChange={(e) => setForm((p) => ({ ...p, unitLevel1: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">19. Personel Area</label>
                  <input
                    type="text"
                    value={form.personelArea}
                    onChange={(e) => setForm((p) => ({ ...p, personelArea: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-[#173B65] dark:text-white"
                  />
                </div>
              </div>

              {/* Detail Program Diklat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    6. Nama Judul Pelatihan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaJudul}
                    onChange={(e) => setForm((p) => ({ ...p, namaJudul: e.target.value }))}
                    placeholder="Contoh: Pembangkitan Tenaga Listrik Lanjutan"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">5. Kode Judul</label>
                  <input
                    type="text"
                    value={form.kodeJudul}
                    onChange={(e) => setForm((p) => ({ ...p, kodeJudul: e.target.value }))}
                    placeholder="PLT-2026-01"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">3. UPDL</label>
                  <input
                    type="text"
                    value={form.updl}
                    onChange={(e) => setForm((p) => ({ ...p, updl: e.target.value }))}
                    placeholder="UPDL Banjarbaru / Jakarta"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">4. Jnspermintaandiklat</label>
                  <input
                    type="text"
                    value={form.jnspermintaandiklat}
                    onChange={(e) => setForm((p) => ({ ...p, jnspermintaandiklat: e.target.value }))}
                    placeholder="TNA / Reguler / Mandatory"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">7. Jnspenyelenggaraandiklat</label>
                  <input
                    type="text"
                    value={form.jnspenyelenggaraandiklat}
                    onChange={(e) => setForm((p) => ({ ...p, jnspenyelenggaraandiklat: e.target.value }))}
                    placeholder="Klasikal / E-Learning / Blended"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">8. R.Tgl_Mulai</label>
                  <input
                    type="date"
                    value={form.rTglMulai}
                    onChange={(e) => setForm((p) => ({ ...p, rTglMulai: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">9. R.Tgl_Selesai</label>
                  <input
                    type="date"
                    value={form.rTglSelesai}
                    onChange={(e) => setForm((p) => ({ ...p, rTglSelesai: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">17. Tgl_Penyelesaian</label>
                  <input
                    type="date"
                    value={form.tglPenyelesaian}
                    onChange={(e) => setForm((p) => ({ ...p, tglPenyelesaian: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">11. Kehadiran</label>
                  <input
                    type="text"
                    value={form.kehadiran}
                    onChange={(e) => setForm((p) => ({ ...p, kehadiran: e.target.value }))}
                    placeholder="100% / Hadir"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">12. Status Realisasi</label>
                  <input
                    type="text"
                    value={form.statusRealisasi}
                    onChange={(e) => setForm((p) => ({ ...p, statusRealisasi: e.target.value }))}
                    placeholder="Terlaksana / Selesai"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">15. Kelulusan</label>
                  <input
                    type="text"
                    value={form.kelulusan}
                    onChange={(e) => setForm((p) => ({ ...p, kelulusan: e.target.value }))}
                    placeholder="Lulus / Tidak Lulus"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">13. Nilai</label>
                  <input
                    type="text"
                    value={form.nilai}
                    onChange={(e) => setForm((p) => ({ ...p, nilai: e.target.value }))}
                    placeholder="90"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">14. Grade Nilai</label>
                  <input
                    type="text"
                    value={form.gradeNilai}
                    onChange={(e) => setForm((p) => ({ ...p, gradeNilai: e.target.value }))}
                    placeholder="A / Baik Sekali"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">16. Kode Sertifikat</label>
                  <input
                    type="text"
                    value={form.kodeSertifikat}
                    onChange={(e) => setForm((p) => ({ ...p, kodeSertifikat: e.target.value }))}
                    placeholder="CERT-2026-XXX"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[#173B65] dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">18. Email Peserta</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
              </div>

              {/* Attachment upload */}
              <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/50 border border-dashed border-[#0072BC]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-bold text-[#173B65] dark:text-slate-100">Lampiran Sertifikat Pelatihan (Opsional)</p>
                  <p className="text-[11px] text-slate-500">
                    {form.attachmentName ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold inline-flex items-center gap-1">
                        <CheckCircle2 size={12} /> {form.attachmentName}
                      </span>
                    ) : (
                      'PDF atau gambar sertifikat diklat'
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {form.attachmentUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, attachmentUrl: '', attachmentName: '' }))}
                      className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-[11px] font-bold"
                    >
                      Hapus File
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white font-bold cursor-pointer">
                    {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                    {uploading ? 'Mengunggah...' : 'Pilih Sertifikat'}
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      onChange={handleUploadAttachment}
                      className="hidden"
                      disabled={uploading}
                    />
                  </label>
                </div>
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
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan Pelatihan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {onBulkImport && (
        <TrainingImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          employees={allEmployees && allEmployees.length > 0 ? allEmployees : [employee]}
          existingTrainings={records}
          defaultEmployee={employee}
          onCommitImport={onBulkImport}
        />
      )}

      {/* Preview Document Modal */}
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
        title="Hapus Riwayat Pelatihan?"
        description={`Data pelatihan "${deleteTarget?.namaJudul || ''}" akan dihapus dari riwayat pegawai.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default TrainingHistorySection;
