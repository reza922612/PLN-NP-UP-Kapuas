import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EVALUATION_PREDIKAT_OPTIONS,
  EVALUATION_SEMESTERS,
  EVALUATION_STATUS_OPTIONS,
} from '../../../data/employeeHistoryConstants';
import {
  computeEvaluationSummary,
  formatDateId,
  sortEvaluationsChronological,
} from '../../../lib/employeeHistoryUtils';
import { uploadFileSmart } from '../../../lib/fileStorage';
import { cn } from '../../../lib/utils';
import { Employee, EmployeeEvaluationHistory, EvaluationSemester } from '../../../types';
import { ConfirmDialog, EmptyState } from '../../common/DashboardUI';
import { StoredFileFrame, StoredFileLink } from '../../common/StoredFileUI';

interface EvaluationHistorySectionProps {
  employee: Employee;
  records: EmployeeEvaluationHistory[];
  canManage: boolean;
  canView: boolean;
  onSave: (
    input: Omit<
      EmployeeEvaluationHistory,
      'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: EmployeeEvaluationHistory | null
  ) => Promise<string>;
  onDelete: (record: EmployeeEvaluationHistory) => Promise<void>;
}

const currentYear = new Date().getFullYear();

const buildEmptyEvalForm = () => ({
  tahunPenilaian: currentYear,
  semester: 'Semester 1' as EvaluationSemester,
  periodePenilaian: `Januari – Juni ${currentYear}`,
  nilaiPenilaian: '',
  predikat: 'Sangat Baik',
  gradePenilaian: '',
  statusPenilaian: 'Final',
  pejabatPenilai: '',
  atasanPenilai: '',
  tanggalPenilaian: '',
  catatan: '',
  dokumenUrl: '',
  dokumenName: '',
});

const EvaluationHistorySection: React.FC<EvaluationHistorySectionProps> = ({
  employee,
  records,
  canManage,
  canView,
  onSave,
  onDelete,
}) => {
  const [filterYear, setFilterYear] = useState('ALL');
  const [filterSemester, setFilterSemester] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<EmployeeEvaluationHistory | null>(null);
  const [form, setForm] = useState(buildEmptyEvalForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeEvaluationHistory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortedDesc = useMemo(() => sortEvaluationsChronological(records, 'desc'), [records]);
  const sortedAsc = useMemo(() => sortEvaluationsChronological(records, 'asc'), [records]);

  const yearOptions = useMemo(() => {
    const yrs = new Set<number>();
    records.forEach((r) => yrs.add(Number(r.tahunPenilaian)));
    return Array.from(yrs).sort((a, b) => b - a);
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedDesc.filter((r) => {
      if (filterYear !== 'ALL' && String(r.tahunPenilaian) !== filterYear) return false;
      if (filterSemester !== 'ALL' && r.semester !== filterSemester) return false;
      if (!q) return true;
      return (
        (r.predikat || '').toLowerCase().includes(q) ||
        (r.periodePenilaian || '').toLowerCase().includes(q) ||
        (r.pejabatPenilai || '').toLowerCase().includes(q) ||
        (r.gradePenilaian || '').toLowerCase().includes(q)
      );
    });
  }, [sortedDesc, filterYear, filterSemester, searchTerm]);

  const summary = useMemo(() => computeEvaluationSummary(filteredRecords), [filteredRecords]);

  // Strict real recorded data points only (never synthetic/extrapolated points)
  const chartData = useMemo(
    () =>
      sortedAsc
        .filter((r) => filterYear === 'ALL' || String(r.tahunPenilaian) === filterYear)
        .filter((r) => filterSemester === 'ALL' || r.semester === filterSemester)
        .map((r) => ({
          label: `${r.tahunPenilaian} ${r.semester === 'Semester 1' ? 'S1' : 'S2'}`,
          nilai: Number(r.nilaiPenilaian),
          predikat: r.predikat,
        })),
    [sortedAsc, filterYear, filterSemester]
  );

  // Strict RBAC Screen
  if (!canView) {
    return (
      <div className="p-10 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
          <Lock size={22} />
        </div>
        <h4 className="text-sm font-black text-[#173B65] dark:text-white">
          Akses Terbatas — Data Penilaian Semester Rahasia
        </h4>
        <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
          Berdasarkan kebijakan privasi dan kontrol akses SIMAP, riwayat penilaian semester hanya dapat
          diakses oleh Super Admin, Administrator SDM, serta pegawai pemilik profil yang bersangkutan.
        </p>
      </div>
    );
  }

  const openAdd = () => {
    setEditingRecord(null);
    setForm(buildEmptyEvalForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rec: EmployeeEvaluationHistory) => {
    setEditingRecord(rec);
    setForm({
      tahunPenilaian: Number(rec.tahunPenilaian) || currentYear,
      semester: rec.semester || 'Semester 1',
      periodePenilaian: rec.periodePenilaian || '',
      nilaiPenilaian: String(rec.nilaiPenilaian ?? ''),
      predikat: rec.predikat || 'Sangat Baik',
      gradePenilaian: rec.gradePenilaian || '',
      statusPenilaian: rec.statusPenilaian || 'Final',
      pejabatPenilai: rec.pejabatPenilai || '',
      atasanPenilai: rec.atasanPenilai || '',
      tanggalPenilaian: rec.tanggalPenilaian || '',
      catatan: rec.catatan || '',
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
        fileName: `Penilaian_${employee.nip}_${form.tahunPenilaian}_${file.name}`,
        storagePath: `employee_history/${employee.nip}/evaluations/${Date.now()}_${file.name}`,
        category: 'emp_evaluation_doc',
        label: `Dokumen Penilaian ${employee.fullName}`,
      });
      setForm((p) => ({ ...p, dokumenUrl: uploaded, dokumenName: file.name }));
    } catch (err: any) {
      setFormError(err?.message || 'Gagal mengunggah dokumen penilaian.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee.id) return;
    const score = Number(form.nilaiPenilaian);
    if (!Number.isFinite(score) || score < 0 || score > 200) {
      setFormError('Nilai penilaian harus berupa angka valid (0 – 200).');
      return;
    }
    if (!form.periodePenilaian.trim() || !form.predikat.trim()) {
      setFormError('Periode penilaian dan predikat wajib diisi.');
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
          unitKerja: employee.unitPelaksana,
          bidang: employee.bidang || employee.subUnit || null,
          tahunPenilaian: Number(form.tahunPenilaian),
          semester: form.semester,
          periodePenilaian: form.periodePenilaian.trim(),
          nilaiPenilaian: score,
          predikat: form.predikat.trim(),
          gradePenilaian: form.gradePenilaian.trim() || '-',
          statusPenilaian: form.statusPenilaian,
          pejabatPenilai: form.pejabatPenilai.trim() || null,
          atasanPenilai: form.atasanPenilai.trim() || null,
          tanggalPenilaian: form.tanggalPenilaian.trim() || null,
          catatan: form.catatan.trim() || null,
          dokumenUrl: form.dokumenUrl || null,
          dokumenName: form.dokumenName || null,
        },
        editingRecord
      );
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan data penilaian semester.');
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
      {/* Privacy Notice Banner */}
      <div className="px-4 py-3 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25 flex items-center gap-2.5 text-xs text-[#173B65] dark:text-[#EAF6FC]">
        <ShieldAlert size={16} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
        <span>
          <strong>Akses Terkendali RBAC:</strong> Data penilaian kinerja semester terlindungi dan hanya ditampilkan kepada Admin serta pemilik akun pegawai terkait.
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-[#D5EAF7] dark:border-slate-700/80">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Total Periode Penilaian
          </p>
          <p className="text-xl font-black text-[#173B65] dark:text-white mt-1 tabular-nums">
            {summary.count} Periode
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            NIP {employee.nip}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
            Rata-Rata Nilai
          </p>
          <p className="text-xl font-black text-[#173B65] dark:text-white mt-1 tabular-nums">
            {summary.averageScore !== null ? summary.averageScore : '-'}
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Dari seluruh rekaman terfilter
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Skor Tertinggi
          </p>
          <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {summary.highestScore !== null ? summary.highestScore : '-'}
          </p>
          <p className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
            Terendah: {summary.lowestScore !== null ? summary.lowestScore : '-'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-[#F9D423]/10 border border-amber-200 dark:border-[#F9D423]/30">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#F9D423]">
            Evaluasi Terbaru
          </p>
          <p className="text-base font-black text-[#173B65] dark:text-white mt-1 truncate">
            {summary.latestRecord ? summary.latestRecord.predikat : '-'}
          </p>
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">
            {summary.latestRecord
              ? `${summary.latestRecord.tahunPenilaian} · ${summary.latestRecord.semester} (${summary.latestRecord.nilaiPenilaian})`
              : 'Belum ada evaluasi'}
          </p>
        </div>
      </div>

      {/* Filters & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari predikat / penilai..."
              className="w-full pl-8 pr-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 focus:outline-none focus:border-[#0072BC]"
            />
          </div>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Tahun</option>
            {yearOptions.map((y) => (
              <option key={y} value={String(y)}>
                Tahun {y}
              </option>
            ))}
          </select>
          <select
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value)}
            className="px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Semester</option>
            {EVALUATION_SEMESTERS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] hover:bg-[#173B65] text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
          >
            <Plus size={14} />
            Tambah Penilaian Semester
          </button>
        )}
      </div>

      {/* Real Recorded Trend Chart */}
      {chartData.length > 0 && (
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1A2E] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp size={16} className="text-[#0072BC]" />
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#173B65] dark:text-slate-100">
                Grafik Tren Nilai Penilaian Semester
              </h4>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              {chartData.length} titik data aktual tercatat
            </span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} domain={['auto', 'auto']} />
                <Tooltip
                  formatter={(val: any, _name: any, props: any) => [
                    `${val} (${props?.payload?.predikat || '-'})`,
                    'Nilai Penilaian',
                  ]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="nilai"
                  stroke="#0072BC"
                  strokeWidth={3}
                  dot={{ r: 5, fill: '#F9D423', stroke: '#173B65', strokeWidth: 2 }}
                  activeDot={{ r: 7 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Records List */}
      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum Ada Riwayat Penilaian Semester"
          description="Tambahkan rekaman evaluasi kinerja semester resmi untuk melacak tren prestasi pegawai."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65]"
              >
                <Plus size={14} />
                Input Penilaian Pertama
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((ev) => (
            <div
              key={ev.id || ev.recordId}
              className="p-4 sm:p-5 rounded-2xl bg-[#F4F8FB] dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#173B65] text-white text-[11px] font-black">
                    {ev.tahunPenilaian} · {ev.semester}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-extrabold">
                    Nilai: {ev.nilaiPenilaian}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                    {ev.predikat} {ev.gradePenilaian && ev.gradePenilaian !== '-' ? `(${ev.gradePenilaian})` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                    {ev.statusPenilaian}
                  </span>
                </div>

                <p className="text-xs font-bold text-[#173B65] dark:text-white">
                  Periode: {ev.periodePenilaian}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {ev.pejabatPenilai && <span>Pejabat Penilai: <strong>{ev.pejabatPenilai}</strong></span>}
                  {ev.atasanPenilai && <span>Atasan Penilai: <strong>{ev.atasanPenilai}</strong></span>}
                  {ev.tanggalPenilaian && <span>Tgl Penilaian: {formatDateId(ev.tanggalPenilaian)}</span>}
                </div>
                {ev.catatan && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 italic pt-0.5">
                    "{ev.catatan}"
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {ev.dokumenUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewDoc({
                        url: ev.dokumenUrl!,
                        name: ev.dokumenName || `Penilaian_${ev.tahunPenilaian}_${ev.semester}`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#0072BC] hover:bg-[#0072BC] hover:text-white transition-colors"
                  >
                    <Eye size={13} /> Dokumen
                  </button>
                )}
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      className="p-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0072BC]"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ev)}
                      className="p-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && canManage && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-gradient-to-r from-[#173B65] to-[#0072BC] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BarChart3 size={18} className="text-[#F9D423]" />
                <div>
                  <h4 className="text-sm font-black">
                    {editingRecord ? 'Perbarui Penilaian Semester' : 'Input Penilaian Semester'}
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
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 text-red-700 dark:text-red-300 font-bold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Tahun Penilaian <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    required
                    value={form.tahunPenilaian}
                    onChange={(e) => setForm((p) => ({ ...p, tahunPenilaian: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Semester <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={form.semester}
                    onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value as EvaluationSemester }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  >
                    {EVALUATION_SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Periode Penilaian <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.periodePenilaian}
                    onChange={(e) => setForm((p) => ({ ...p, periodePenilaian: e.target.value }))}
                    placeholder="Contoh: Januari – Juni 2026"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Nilai Penilaian (Angka) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={200}
                    required
                    value={form.nilaiPenilaian}
                    onChange={(e) => setForm((p) => ({ ...p, nilaiPenilaian: e.target.value }))}
                    placeholder="94.5"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Predikat <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={form.predikat}
                    onChange={(e) => setForm((p) => ({ ...p, predikat: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  >
                    {EVALUATION_PREDIKAT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Grade Penilaian
                  </label>
                  <input
                    type="text"
                    value={form.gradePenilaian}
                    onChange={(e) => setForm((p) => ({ ...p, gradePenilaian: e.target.value }))}
                    placeholder="A / Talenta Optimal"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Status Penilaian
                  </label>
                  <select
                    value={form.statusPenilaian}
                    onChange={(e) => setForm((p) => ({ ...p, statusPenilaian: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-white"
                  >
                    {EVALUATION_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Pejabat Penilai
                  </label>
                  <input
                    type="text"
                    value={form.pejabatPenilai}
                    onChange={(e) => setForm((p) => ({ ...p, pejabatPenilai: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Atasan Penilai
                  </label>
                  <input
                    type="text"
                    value={form.atasanPenilai}
                    onChange={(e) => setForm((p) => ({ ...p, atasanPenilai: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Tanggal Penilaian
                  </label>
                  <input
                    type="date"
                    value={form.tanggalPenilaian}
                    onChange={(e) => setForm((p) => ({ ...p, tanggalPenilaian: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Catatan Evaluasi
                  </label>
                  <textarea
                    rows={2}
                    value={form.catatan}
                    onChange={(e) => setForm((p) => ({ ...p, catatan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-white"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/50 border border-dashed border-[#0072BC]/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#173B65] dark:text-slate-100">Dokumen Hasil Penilaian (Opsional)</p>
                  <p className="text-[11px] text-slate-500">
                    {form.dokumenName ? (
                      <span className="text-emerald-600 font-bold inline-flex items-center gap-1">
                        <CheckCircle2 size={12} /> {form.dokumenName}
                      </span>
                    ) : (
                      'PDF / Gambar'
                    )}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white font-bold cursor-pointer">
                  {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                  {uploading ? 'Mengunggah...' : 'Unggah Dokumen'}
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
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan Penilaian'}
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
        title="Hapus Data Penilaian Semester?"
        description={`Penilaian ${deleteTarget?.tahunPenilaian || ''} ${deleteTarget?.semester || ''} akan dihapus secara permanen.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default EvaluationHistorySection;
