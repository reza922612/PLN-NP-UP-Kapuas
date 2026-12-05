import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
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
import { GRADE_CHANGE_TYPES } from '../../../data/employeeHistoryConstants';
import {
  extractYearFromDate,
  formatDateId,
  getCurrentGradeRecord,
  sortGradesDesc,
} from '../../../lib/employeeHistoryUtils';
import { uploadFileSmart } from '../../../lib/fileStorage';
import { cn } from '../../../lib/utils';
import { Employee, EmployeeGradeHistory } from '../../../types';
import { ConfirmDialog, EmptyState } from '../../common/DashboardUI';
import { StoredFileFrame, StoredFileLink } from '../../common/StoredFileUI';

interface GradeHistorySectionProps {
  employee: Employee;
  records: EmployeeGradeHistory[];
  canManage: boolean;
  onSave: (
    input: Omit<
      EmployeeGradeHistory,
      'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: EmployeeGradeHistory | null
  ) => Promise<string>;
  onDelete: (record: EmployeeGradeHistory) => Promise<void>;
}

const buildEmptyGradeForm = (employee: Employee, records: EmployeeGradeHistory[]) => {
  const current = getCurrentGradeRecord(records);
  return {
    gradeSebelumnya: current?.gradeBaru || employee.personGrade || '',
    gradeBaru: '',
    tanggalEfektif: '',
    tanggalPerubahan: '',
    jenisPerubahan: 'Kenaikan Grade' as string,
    nomorSk: '',
    isCurrentGrade: true,
    keterangan: '',
    dokumenUrl: '',
    dokumenName: '',
  };
};

const GradeHistorySection: React.FC<GradeHistorySectionProps> = ({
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
  const [editingRecord, setEditingRecord] = useState<EmployeeGradeHistory | null>(null);
  const [form, setForm] = useState(() => buildEmptyGradeForm(employee, records));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeGradeHistory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortedAll = useMemo(() => sortGradesDesc(records), [records]);
  const activeGrade = useMemo(() => getCurrentGradeRecord(records), [records]);

  const yearOptions = useMemo(() => {
    const yrs = new Set<string>();
    sortedAll.forEach((g) => {
      const y = extractYearFromDate(g.tanggalEfektif || g.tanggalPerubahan);
      if (y) yrs.add(y);
    });
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [sortedAll]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedAll.filter((r) => {
      if (filterType !== 'ALL' && r.jenisPerubahan !== filterType) return false;
      if (filterYear !== 'ALL' && extractYearFromDate(r.tanggalEfektif || r.tanggalPerubahan) !== filterYear) {
        return false;
      }
      if (!q) return true;
      return (
        (r.gradeBaru || r.grade).toLowerCase().includes(q) ||
        (r.gradeSebelumnya || '').toLowerCase().includes(q) ||
        (r.nomorSk || '').toLowerCase().includes(q) ||
        (r.keterangan || '').toLowerCase().includes(q)
      );
    });
  }, [sortedAll, filterType, filterYear, searchTerm]);

  const openAdd = () => {
    setEditingRecord(null);
    setForm(buildEmptyGradeForm(employee, records));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rec: EmployeeGradeHistory) => {
    setEditingRecord(rec);
    setForm({
      gradeSebelumnya: rec.gradeSebelumnya || '',
      gradeBaru: rec.gradeBaru || rec.grade || '',
      tanggalEfektif: rec.tanggalEfektif || '',
      tanggalPerubahan: rec.tanggalPerubahan || '',
      jenisPerubahan: rec.jenisPerubahan || 'Kenaikan Grade',
      nomorSk: rec.nomorSk || '',
      isCurrentGrade: Boolean(rec.isCurrentGrade),
      keterangan: rec.keterangan || '',
      dokumenUrl: rec.dokumenUrl || '',
      dokumenName: rec.dokumenName || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError(null);
    try {
      const uploaded = await uploadFileSmart({
        file,
        fileName: `SK_Grade_${employee.nip}_${file.name}`,
        storagePath: `employee_history/${employee.nip}/grades/${Date.now()}_${file.name}`,
        category: 'emp_grade_sk',
        label: `SK Grade ${employee.fullName}`,
      });
      setForm((p) => ({ ...p, dokumenUrl: uploaded, dokumenName: file.name }));
    } catch (err: any) {
      setFormError(err?.message || 'Gagal mengunggah dokumen SK grade.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee.id) return;
    if (!form.gradeBaru.trim() || !form.tanggalEfektif.trim()) {
      setFormError('Grade Baru dan Tanggal Efektif wajib diisi.');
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
          grade: form.gradeBaru.trim(),
          gradeSebelumnya: form.gradeSebelumnya.trim() || null,
          gradeBaru: form.gradeBaru.trim(),
          tanggalEfektif: form.tanggalEfektif.trim(),
          tanggalPerubahan: form.tanggalPerubahan.trim() || form.tanggalEfektif.trim(),
          jenisPerubahan: form.jenisPerubahan,
          nomorSk: form.nomorSk.trim() || null,
          isCurrentGrade: Boolean(form.isCurrentGrade),
          keterangan: form.keterangan.trim() || null,
          dokumenUrl: form.dokumenUrl || null,
          dokumenName: form.dokumenName || null,
        },
        editingRecord
      );
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan riwayat grade.');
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
      {/* Info Banner */}
      <div className="px-4 py-3 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25 flex items-center gap-2.5 text-xs text-[#173B65] dark:text-[#EAF6FC]">
        <Info size={16} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
        <span>
          Riwayat perubahan grade ini bersifat historis dan tidak otomatis menimpa field Person Grade master pada profil utama Pegawai.
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-[#D5EAF7] dark:border-slate-700/80">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Total Riwayat Grade
          </p>
          <p className="text-xl font-black text-[#173B65] dark:text-white mt-1 tabular-nums">
            {records.length} Perubahan
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Master Person Grade: {employee.personGrade || '-'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 sm:col-span-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Grade Terkini pada Riwayat
          </p>
          <p className="text-xl font-black text-[#173B65] dark:text-white mt-1">
            {activeGrade ? activeGrade.gradeBaru || activeGrade.grade : employee.personGrade || '-'}
          </p>
          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
            {activeGrade
              ? `Efektif ${formatDateId(activeGrade.tanggalEfektif)} · ${activeGrade.jenisPerubahan}`
              : 'Belum ada histori perubahan grade tercatat'}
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
              placeholder="Cari grade atau nomor SK..."
              className="w-full pl-8 pr-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jenis Perubahan</option>
            {GRADE_CHANGE_TYPES.map((t) => (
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
              <Plus size={14} /> Tambah Riwayat Grade
            </button>
          )}
        </div>
      </div>

      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={Award}
          title="Belum Ada Riwayat Grade"
          description="Tambahkan riwayat penetapan dan kenaikan grade pegawai secara kronologis."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65]"
              >
                <Plus size={14} /> Input Riwayat Grade
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'timeline' ? (
        <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-[#D5EAF7] dark:before:bg-slate-700">
          {filteredRecords.map((g) => (
            <div key={g.id || g.recordId} className="relative">
              <span
                className={cn(
                  'absolute -left-6 top-4 w-5 h-5 rounded-full border-2 border-white dark:border-[#0E1A2E] flex items-center justify-center shadow-xs',
                  g.isCurrentGrade ? 'bg-emerald-500 text-white' : 'bg-[#0072BC] text-white'
                )}
              >
                <Award size={10} />
              </span>

              <div
                className={cn(
                  'p-4 sm:p-5 rounded-2xl border space-y-2.5',
                  g.isCurrentGrade
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                    : 'bg-[#F4F8FB] dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-extrabold uppercase">
                        {g.jenisPerubahan}
                      </span>
                      {g.isCurrentGrade && (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold uppercase">
                          Grade Saat Ini
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-sm font-black text-[#173B65] dark:text-white pt-0.5">
                      {g.gradeSebelumnya ? (
                        <>
                          <span className="text-slate-500 dark:text-slate-400 font-bold">
                            {g.gradeSebelumnya}
                          </span>
                          <ArrowRight size={14} className="text-[#0072BC]" />
                        </>
                      ) : null}
                      <span className="text-[#0072BC] dark:text-[#72C8F1]">{g.gradeBaru || g.grade}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {g.dokumenUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            url: g.dokumenUrl!,
                            name: g.dokumenName || `SK_Grade_${g.gradeBaru}`,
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
                          onClick={() => openEdit(g)}
                          className="p-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0072BC]"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(g)}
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
                    <Calendar size={12} /> Efektif: <strong className="text-[#173B65] dark:text-slate-200">{formatDateId(g.tanggalEfektif)}</strong>
                  </span>
                  {g.nomorSk && (
                    <span className="font-mono font-bold text-[#173B65] dark:text-slate-200">
                      SK: {g.nomorSk}
                    </span>
                  )}
                </div>
                {g.keterangan && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{g.keterangan}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#173B65] text-white text-[10px] uppercase tracking-wider">
                <th className="py-3 px-3">Grade Sebelumnya</th>
                <th className="py-3 px-3">Grade Baru</th>
                <th className="py-3 px-3">Tanggal Efektif</th>
                <th className="py-3 px-3">Jenis Perubahan</th>
                <th className="py-3 px-3">Nomor SK</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.map((g) => (
                <tr key={g.id || g.recordId} className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40">
                  <td className="py-3 px-3 text-slate-500">{g.gradeSebelumnya || '-'}</td>
                  <td className="py-3 px-3 font-black text-[#173B65] dark:text-white">
                    {g.gradeBaru || g.grade}
                    {g.isCurrentGrade && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px]">
                        SAAT INI
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">{formatDateId(g.tanggalEfektif)}</td>
                  <td className="py-3 px-3 font-bold text-[#0072BC]">{g.jenisPerubahan}</td>
                  <td className="py-3 px-3 font-mono text-[11px]">{g.nomorSk || '-'}</td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {g.dokumenUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: g.dokumenUrl!,
                              name: g.dokumenName || g.gradeBaru,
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
                            onClick={() => openEdit(g)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0072BC]"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(g)}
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
          <div className="w-full max-w-xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-gradient-to-r from-[#173B65] to-[#0072BC] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Award size={18} className="text-[#F9D423]" />
                <div>
                  <h4 className="text-sm font-black">
                    {editingRecord ? 'Perbarui Riwayat Grade' : 'Tambah Riwayat Grade'}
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
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Grade Sebelumnya
                  </label>
                  <input
                    type="text"
                    value={form.gradeSebelumnya}
                    onChange={(e) => setForm((p) => ({ ...p, gradeSebelumnya: e.target.value }))}
                    placeholder="Contoh: Basic 2"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Grade Baru <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.gradeBaru}
                    onChange={(e) => setForm((p) => ({ ...p, gradeBaru: e.target.value }))}
                    placeholder="Contoh: Specific 1"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Tanggal Efektif <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={form.tanggalEfektif}
                    onChange={(e) => setForm((p) => ({ ...p, tanggalEfektif: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Tanggal Perubahan / SK
                  </label>
                  <input
                    type="date"
                    value={form.tanggalPerubahan}
                    onChange={(e) => setForm((p) => ({ ...p, tanggalPerubahan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Jenis Perubahan
                  </label>
                  <select
                    value={form.jenisPerubahan}
                    onChange={(e) => setForm((p) => ({ ...p, jenisPerubahan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  >
                    {GRADE_CHANGE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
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
                  checked={form.isCurrentGrade}
                  onChange={(e) => setForm((p) => ({ ...p, isCurrentGrade: e.target.checked }))}
                  className="rounded border-slate-300 text-[#0072BC]"
                />
                Tandai sebagai Grade Saat Ini pada Riwayat
              </label>

              <div className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/50 border border-dashed border-[#0072BC]/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#173B65] dark:text-slate-100">Dokumen SK Grade (Opsional)</p>
                  <p className="text-[11px] text-slate-500">
                    {form.dokumenName ? (
                      <span className="text-emerald-600 font-bold inline-flex items-center gap-1">
                        <CheckCircle2 size={12} /> {form.dokumenName}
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
                    onChange={handleUploadDoc}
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
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan Grade'}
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
        title="Hapus Riwayat Grade?"
        description={`Riwayat perubahan grade "${deleteTarget?.gradeBaru || ''}" akan dihapus.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default GradeHistorySection;
