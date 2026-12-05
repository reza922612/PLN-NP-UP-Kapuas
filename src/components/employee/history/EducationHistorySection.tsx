import React, { useMemo, useState } from 'react';
import {
  GraduationCap,
  Plus,
  Search,
  Edit3,
  Trash2,
  FileText,
  Upload,
  CheckCircle2,
  Award,
  MapPin,
  Calendar,
  X,
  Loader2,
  Eye,
  LayoutList,
  GitCommitHorizontal,
} from 'lucide-react';
import {
  EDUCATION_LEVELS,
  EDUCATION_STATUS_OPTIONS,
} from '../../../data/employeeHistoryConstants';
import {
  getHighestEducationRecord,
  sortEducationsChronological,
} from '../../../lib/employeeHistoryUtils';
import { uploadFileSmart } from '../../../lib/fileStorage';
import { cn } from '../../../lib/utils';
import { Employee, EmployeeEducationHistory } from '../../../types';
import { ConfirmDialog, EmptyState } from '../../common/DashboardUI';
import { StoredFileFrame, StoredFileLink } from '../../common/StoredFileUI';

interface EducationHistorySectionProps {
  employee: Employee;
  records: EmployeeEducationHistory[];
  canManage: boolean;
  onSave: (
    input: Omit<
      EmployeeEducationHistory,
      'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: EmployeeEducationHistory | null
  ) => Promise<string>;
  onDelete: (record: EmployeeEducationHistory) => Promise<void>;
}

const emptyForm = (employee: Employee) => ({
  jenjangPendidikan: 'S1' as string,
  namaInstitusi: '',
  jurusan: '',
  kotaLokasi: '',
  tahunMasuk: '',
  tahunLulus: '',
  statusPendidikan: 'Lulus' as string,
  gelarPendidikan: '',
  nomorIjazah: '',
  keterangan: '',
  ijazahUrl: '',
  ijazahName: '',
});

const EducationHistorySection: React.FC<EducationHistorySectionProps> = ({
  employee,
  records,
  canManage,
  onSave,
  onDelete,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterLevel, setFilterLevel] = useState('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<EmployeeEducationHistory | null>(null);
  const [form, setForm] = useState(() => emptyForm(employee));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeEducationHistory | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string } | null>(null);

  const sortedAll = useMemo(() => sortEducationsChronological(records), [records]);
  const highestEdu = useMemo(() => getHighestEducationRecord(records), [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedAll.filter((r) => {
      if (filterLevel !== 'ALL' && r.jenjangPendidikan !== filterLevel) return false;
      if (!q) return true;
      return (
        r.jenjangPendidikan.toLowerCase().includes(q) ||
        r.namaInstitusi.toLowerCase().includes(q) ||
        (r.jurusan || '').toLowerCase().includes(q) ||
        (r.gelarPendidikan || '').toLowerCase().includes(q) ||
        (r.nomorIjazah || '').toLowerCase().includes(q)
      );
    });
  }, [sortedAll, filterLevel, searchTerm]);

  const openAdd = () => {
    setEditingRecord(null);
    setForm(emptyForm(employee));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rec: EmployeeEducationHistory) => {
    setEditingRecord(rec);
    setForm({
      jenjangPendidikan: rec.jenjangPendidikan,
      namaInstitusi: rec.namaInstitusi,
      jurusan: rec.jurusan || '',
      kotaLokasi: rec.kotaLokasi || '',
      tahunMasuk: rec.tahunMasuk || '',
      tahunLulus: rec.tahunLulus || '',
      statusPendidikan: rec.statusPendidikan || 'Lulus',
      gelarPendidikan: rec.gelarPendidikan || '',
      nomorIjazah: rec.nomorIjazah || '',
      keterangan: rec.keterangan || '',
      ijazahUrl: rec.ijazahUrl || '',
      ijazahName: rec.ijazahName || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleUploadIjazah = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError(null);
    try {
      const url = await uploadFileSmart({
        file,
        fileName: file.name,
        storagePath: `employee_history/${employee.nip}/education`,
        category: 'emp_education_doc',
        label: 'Dokumen Ijazah',
      });
      setForm((prev) => ({ ...prev, ijazahUrl: url, ijazahName: file.name }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunggah dokumen ijazah.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee.id) return;
    if (!form.namaInstitusi.trim()) {
      setFormError('Nama sekolah / universitas / institusi wajib diisi.');
      return;
    }
    if (!form.tahunMasuk.trim()) {
      setFormError('Tahun masuk wajib diisi.');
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
          jenjangPendidikan: form.jenjangPendidikan,
          namaInstitusi: form.namaInstitusi.trim(),
          jurusan: form.jurusan.trim() || null,
          kotaLokasi: form.kotaLokasi.trim() || null,
          tahunMasuk: form.tahunMasuk.trim(),
          tahunLulus: form.tahunLulus.trim() || null,
          statusPendidikan: form.statusPendidikan,
          gelarPendidikan: form.gelarPendidikan.trim() || null,
          nomorIjazah: form.nomorIjazah.trim() || null,
          keterangan: form.keterangan.trim() || null,
          ijazahUrl: form.ijazahUrl || null,
          ijazahName: form.ijazahName || null,
        },
        editingRecord
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan riwayat pendidikan.');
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
      {/* Header Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-[#0072BC] text-white shrink-0">
            <GraduationCap size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
              Pendidikan Tertinggi
            </p>
            <p className="text-sm font-black text-[#173B65] dark:text-white truncate">
              {highestEdu
                ? `${highestEdu.jenjangPendidikan}${highestEdu.jurusan ? ` · ${highestEdu.jurusan}` : ''}`
                : employee.pendidikanTerakhir || 'Belum Tercatat'}
            </p>
            {highestEdu && (
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {highestEdu.namaInstitusi} {highestEdu.tahunLulus ? `(${highestEdu.tahunLulus})` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-[#F9D423]/25 text-[#173B65] dark:text-[#F9D423] shrink-0">
            <Award size={20} />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Riwayat Pendidikan
            </p>
            <p className="text-xl font-black text-[#173B65] dark:text-white tabular-nums">
              {records.length} <span className="text-xs font-semibold text-slate-400">Jenjang</span>
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
            <FileText size={20} />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Dokumen Ijazah Terunggah
            </p>
            <p className="text-xl font-black text-[#173B65] dark:text-white tabular-nums">
              {records.filter((r) => Boolean(r.ijazahUrl)).length}{' '}
              <span className="text-xs font-semibold text-slate-400">Berkas</span>
            </p>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari institusi, jurusan, ijazah..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
            />
          </div>
          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
          >
            <option value="ALL">Semua Jenjang</option>
            {EDUCATION_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-[#0B172A]">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={cn(
                'px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors',
                viewMode === 'timeline'
                  ? 'bg-[#0072BC] text-white'
                  : 'text-slate-500 hover:text-[#0072BC]'
              )}
            >
              <GitCommitHorizontal size={13} /> Timeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors',
                viewMode === 'table'
                  ? 'bg-[#0072BC] text-white'
                  : 'text-slate-500 hover:text-[#0072BC]'
              )}
            >
              <LayoutList size={13} /> Tabel
            </button>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors shadow-sm"
          >
            <Plus size={15} /> Tambah Pendidikan
          </button>
        )}
      </div>

      {/* Content */}
      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={records.length === 0 ? 'Belum Ada Riwayat Pendidikan' : 'Tidak Ada Data Pendidikan'}
          description={
            records.length === 0
              ? 'Tambahkan riwayat pendidikan formal pegawai mulai dari jenjang awal hingga pendidikan terakhir sebagai bagian dari CV Digital.'
              : 'Coba ubah kata kunci pencarian atau filter jenjang.'
          }
          action={
            canManage && records.length === 0 ? (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold"
              >
                <Plus size={14} /> Tambah Pendidikan Pertama
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'timeline' ? (
        <div className="relative pl-6 sm:pl-8 space-y-4 before:content-[''] before:absolute before:left-2.5 sm:before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#D5EAF7] dark:before:bg-slate-800">
          {filteredRecords.map((item) => {
            const isHighest = highestEdu && (highestEdu.recordId || highestEdu.id) === (item.recordId || item.id);
            return (
              <div
                key={item.recordId || item.id}
                className={cn(
                  'relative p-4 rounded-xl border transition-all',
                  isHighest
                    ? 'bg-[#EAF6FC]/60 dark:bg-[#0072BC]/15 border-[#0072BC]/40 shadow-sm'
                    : 'bg-white dark:bg-[#0B172A] border-slate-200 dark:border-slate-800'
                )}
              >
                <div
                  className={cn(
                    'absolute -left-6 sm:-left-8 top-4 w-5 h-5 sm:w-7 sm:h-7 rounded-full flex items-center justify-center ring-4 ring-white dark:ring-[#0E1A2E] text-[10px] font-black',
                    isHighest
                      ? 'bg-[#F9D423] text-[#173B65]'
                      : 'bg-[#0072BC] text-white'
                  )}
                >
                  <GraduationCap size={13} />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#173B65] text-white text-[11px] font-black">
                        {item.jenjangPendidikan}
                      </span>
                      {isHighest && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#F9D423] text-[#173B65] text-[10px] font-black uppercase">
                          Pendidikan Tertinggi
                        </span>
                      )}
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[10px] font-bold',
                          item.statusPendidikan === 'Lulus'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : item.statusPendidikan === 'Sedang Menempuh'
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {item.statusPendidikan}
                      </span>
                    </div>

                    <h4 className="text-sm font-black text-[#173B65] dark:text-white">
                      {item.namaInstitusi}
                      {item.gelarPendidikan ? (
                        <span className="text-[#0072BC] dark:text-[#72C8F1] font-bold ml-1.5">
                          ({item.gelarPendidikan})
                        </span>
                      ) : null}
                    </h4>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {item.jurusan && <span className="font-semibold">{item.jurusan}</span>}
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Calendar size={12} /> {item.tahunMasuk || '-'} – {item.tahunLulus || 'Sekarang'}
                      </span>
                      {item.kotaLokasi && (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <MapPin size={12} /> {item.kotaLokasi}
                        </span>
                      )}
                    </div>

                    {(item.nomorIjazah || item.keterangan) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.nomorIjazah ? `No. Ijazah: ${item.nomorIjazah}` : ''}
                        {item.nomorIjazah && item.keterangan ? ' · ' : ''}
                        {item.keterangan || ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.ijazahUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            url: item.ijazahUrl!,
                            name: item.ijazahName || `Ijazah_${item.jenjangPendidikan}`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold hover:bg-[#0072BC] hover:text-white transition-colors"
                      >
                        <Eye size={13} /> Ijazah
                      </button>
                    )}
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0072BC] hover:border-[#0072BC]"
                          title="Edit Pendidikan"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:border-red-300"
                          title="Hapus Pendidikan"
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
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#173B65] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Jenjang</th>
                <th className="px-4 py-3">Institusi &amp; Lokasi</th>
                <th className="px-4 py-3">Jurusan / Gelar</th>
                <th className="px-4 py-3">Tahun</th>
                <th className="px-4 py-3">Status / No. Ijazah</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#0B172A]">
              {filteredRecords.map((item) => (
                <tr key={item.recordId || item.id} className="hover:bg-[#F8FBFD] dark:hover:bg-slate-900/50">
                  <td className="px-4 py-3 font-black text-[#173B65] dark:text-white">
                    {item.jenjangPendidikan}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#173B65] dark:text-slate-100">{item.namaInstitusi}</div>
                    {item.kotaLokasi && <div className="text-[11px] text-slate-400">{item.kotaLokasi}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div>{item.jurusan || '-'}</div>
                    {item.gelarPendidikan && (
                      <div className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                        {item.gelarPendidikan}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                    {item.tahunMasuk} – {item.tahunLulus || 'Sekarang'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold">{item.statusPendidikan}</div>
                    {item.nomorIjazah && (
                      <div className="text-[11px] font-mono text-slate-400">{item.nomorIjazah}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    {item.ijazahUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            url: item.ijazahUrl!,
                            name: item.ijazahName || 'Dokumen Ijazah',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAF6FC] text-[#0072BC] font-bold"
                      >
                        <Eye size={12} /> Ijazah
                      </button>
                    )}
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0072BC]"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Form Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-8">
            <div className="px-6 py-4 bg-[#173B65] text-white flex items-center justify-between border-b-4 border-[#F9D423]">
              <div className="flex items-center gap-2.5">
                <GraduationCap size={20} className="text-[#F9D423]" />
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide">
                    {editingRecord ? 'Edit Riwayat Pendidikan' : 'Tambah Riwayat Pendidikan'}
                  </h3>
                  <p className="text-[11px] text-sky-100">
                    {employee.fullName} · NIP {employee.nip}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-bold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    NIP (Otomatis)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={employee.nip}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-600 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Nama Pegawai (Master SIMAP)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={employee.fullName}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-600 dark:text-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Jenjang Pendidikan *
                  </label>
                  <select
                    value={form.jenjangPendidikan}
                    onChange={(e) => setForm((p) => ({ ...p, jenjangPendidikan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-bold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    {EDUCATION_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Status Pendidikan *
                  </label>
                  <select
                    value={form.statusPendidikan}
                    onChange={(e) => setForm((p) => ({ ...p, statusPendidikan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-bold text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    {EDUCATION_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Nama Sekolah / Universitas / Institusi *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaInstitusi}
                    onChange={(e) => setForm((p) => ({ ...p, namaInstitusi: e.target.value }))}
                    placeholder="Contoh: Universitas Tanjungpura"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Jurusan / Program Studi
                  </label>
                  <input
                    type="text"
                    value={form.jurusan}
                    onChange={(e) => setForm((p) => ({ ...p, jurusan: e.target.value }))}
                    placeholder="Contoh: Teknik Elektro"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Kota / Lokasi Institusi
                  </label>
                  <input
                    type="text"
                    value={form.kotaLokasi}
                    onChange={(e) => setForm((p) => ({ ...p, kotaLokasi: e.target.value }))}
                    placeholder="Contoh: Pontianak"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Tahun Masuk *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.tahunMasuk}
                    onChange={(e) => setForm((p) => ({ ...p, tahunMasuk: e.target.value }))}
                    placeholder="Contoh: 2015"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Tahun Lulus
                  </label>
                  <input
                    type="text"
                    value={form.tahunLulus}
                    onChange={(e) => setForm((p) => ({ ...p, tahunLulus: e.target.value }))}
                    placeholder="Contoh: 2019 (kosongkan jika sedang menempuh)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Gelar Pendidikan
                  </label>
                  <input
                    type="text"
                    value={form.gelarPendidikan}
                    onChange={(e) => setForm((p) => ({ ...p, gelarPendidikan: e.target.value }))}
                    placeholder="Contoh: S.T., M.T., A.Md."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Nomor Ijazah
                  </label>
                  <input
                    type="text"
                    value={form.nomorIjazah}
                    onChange={(e) => setForm((p) => ({ ...p, nomorIjazah: e.target.value }))}
                    placeholder="Nomor seri ijazah resmi"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Upload Dokumen Ijazah (PDF / Gambar)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-dashed border-[#0072BC] bg-[#EAF6FC]/60 dark:bg-[#0072BC]/15 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold cursor-pointer hover:bg-[#EAF6FC]">
                      {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                      {uploading ? 'Mengunggah...' : 'Pilih Berkas Ijazah'}
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={handleUploadIjazah}
                        className="hidden"
                        disabled={uploading}
                      />
                    </label>
                    {form.ijazahUrl && (
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 size={14} />
                        <span className="truncate max-w-[240px]">{form.ijazahName || 'Berkas terunggah'}</span>
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, ijazahUrl: '', ijazahName: '' }))}
                          className="text-red-500 hover:underline text-[11px]"
                        >
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Keterangan
                  </label>
                  <textarea
                    rows={2}
                    value={form.keterangan}
                    onChange={(e) => setForm((p) => ({ ...p, keterangan: e.target.value }))}
                    placeholder="Catatan tambahan (misal: Tugas Belajar / Izin Belajar)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium text-[#173B65] dark:text-white outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan Riwayat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Ijazah Modal */}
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
        title="Hapus Riwayat Pendidikan?"
        description={`Data pendidikan ${deleteTarget?.jenjangPendidikan || ''} di ${deleteTarget?.namaInstitusi || ''} akan dihapus secara permanen dari profil pegawai.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default EducationHistorySection;
