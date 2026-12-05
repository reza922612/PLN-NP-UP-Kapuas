import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  X,
  Loader2,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { TRAINING_19_FIELD_SPECS } from '../../../data/employeeHistoryConstants';
import {
  AnalyzedTrainingImportRow,
  DuplicateImportPolicy,
  ParsedTrainingSheet,
  TrainingColumnMapping,
  TrainingImportAnalysisSummary,
  analyzeTrainingImportRows,
  autoMapTrainingColumns,
  downloadTrainingImportErrorReport,
  downloadTrainingImportTemplate,
  parseTrainingUploadFile,
} from '../../../lib/employeeTrainingImport';
import { cn } from '../../../lib/utils';
import { Employee, EmployeeTrainingHistory } from '../../../types';

interface TrainingImportModalProps {
  open: boolean;
  onClose: () => void;
  employees: Employee[];
  existingTrainings: EmployeeTrainingHistory[];
  defaultEmployee?: Employee | null;
  onCommitImport: (params: {
    validNewRows: AnalyzedTrainingImportRow[];
    duplicateRows: AnalyzedTrainingImportRow[];
    duplicatePolicy: DuplicateImportPolicy;
    fileName: string;
    onProgress?: (done: number, total: number) => void;
  }) => Promise<{ createdCount: number; updatedCount: number; skippedDuplicates: number }>;
}

const TrainingImportModal: React.FC<TrainingImportModalProps> = ({
  open,
  onClose,
  employees,
  existingTrainings,
  defaultEmployee,
  onCommitImport,
}) => {
  const [step, setStep] = useState<'upload' | 'mapping' | 'preview' | 'result'>('upload');
  const [parsedSheet, setParsedSheet] = useState<ParsedTrainingSheet | null>(null);
  const [columnMapping, setColumnMapping] = useState<TrainingColumnMapping | null>(null);
  const [analysis, setAnalysis] = useState<TrainingImportAnalysisSummary | null>(null);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicateImportPolicy>('skip');
  const [previewTab, setPreviewTab] = useState<'all' | 'valid' | 'duplicate' | 'error'>('all');
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<{
    createdCount: number;
    updatedCount: number;
    skippedDuplicates: number;
  } | null>(null);

  const sampleEmployee = useMemo(
    () => defaultEmployee || employees[0] || null,
    [defaultEmployee, employees]
  );

  const visiblePreviewRows = useMemo(() => {
    if (!analysis) return [];
    const pool =
      previewTab === 'valid'
        ? analysis.validNewRows
        : previewTab === 'duplicate'
        ? analysis.duplicateRows
        : previewTab === 'error'
        ? analysis.errorRows
        : analysis.allRows;
    return pool.slice(0, 150);
  }, [analysis, previewTab]);

  if (!open) return null;

  const resetAll = () => {
    setStep('upload');
    setParsedSheet(null);
    setColumnMapping(null);
    setAnalysis(null);
    setDuplicatePolicy('skip');
    setPreviewTab('all');
    setConfirmChecked(false);
    setParseError(null);
    setCommitResult(null);
  };

  const handleClose = () => {
    if (committing) return;
    resetAll();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setParseError(null);
    try {
      const parsed = await parseTrainingUploadFile(file);
      if (parsed.rawRows.length === 0) {
        setParseError('File kosong atau tidak memiliki baris data yang dapat dibaca.');
        return;
      }
      const mapped = autoMapTrainingColumns(parsed.headers);
      setParsedSheet(parsed);
      setColumnMapping(mapped);
      setStep('mapping');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal membaca file Excel / CSV.');
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const runValidationPreview = () => {
    if (!parsedSheet || !columnMapping) return;
    const summary = analyzeTrainingImportRows({
      rawRows: parsedSheet.rawRows,
      columnMapping,
      employees,
      existingTrainings,
    });
    setAnalysis(summary);
    setConfirmChecked(false);
    setStep('preview');
  };

  const handleConfirmImport = async () => {
    if (!analysis || !parsedSheet) return;
    setCommitting(true);
    setProgress({ done: 0, total: analysis.validNewRows.length });
    try {
      const res = await onCommitImport({
        validNewRows: analysis.validNewRows,
        duplicateRows: analysis.duplicateRows,
        duplicatePolicy,
        fileName: parsedSheet.fileName,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setCommitResult(res);
      setStep('result');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan impor.');
    } finally {
      setCommitting(false);
    }
  };

  const importableCount = analysis
    ? analysis.validNewRows.length + (duplicatePolicy === 'update' ? analysis.duplicateRows.length : 0)
    : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-6">
        {/* Header */}
        <div className="px-6 py-4 bg-[#173B65] text-white flex items-center justify-between border-b-4 border-[#F9D423]">
          <div className="flex items-center gap-3">
            <FileSpreadsheet size={22} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-black uppercase tracking-wide">
                Impor Massal History Pelatihan / Pembelajaran (CSV &amp; Excel)
              </h3>
              <p className="text-[11px] text-sky-100">
                Validasi otomatis 19 kolom standar diklat · Terhubung NIP Master Data Pegawai SIMAP
              </p>
            </div>
          </div>
          <button type="button" onClick={handleClose} className="p-1.5 rounded-lg hover:bg-white/15">
            <X size={18} />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-6 py-3 bg-[#F8FBFD] dark:bg-[#0B172A] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs font-bold">
          {[
            { id: 'upload', label: '1. Template & Upload' },
            { id: 'mapping', label: '2. Mapping 19 Kolom' },
            { id: 'preview', label: '3. Validasi & Konfirmasi' },
            { id: 'result', label: '4. Ringkasan Hasil' },
          ].map((s, idx) => (
            <React.Fragment key={s.id}>
              <span
                className={cn(
                  'px-3 py-1 rounded-lg',
                  step === s.id
                    ? 'bg-[#0072BC] text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-400 border border-slate-200 dark:border-slate-800'
                )}
              >
                {s.label}
              </span>
              {idx < 3 && <ArrowRight size={14} className="text-slate-300" />}
            </React.Fragment>
          ))}
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
          {parseError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
              <XCircle size={16} /> {parseError}
            </div>
          )}

          {/* STEP 1 */}
          {step === 'upload' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-black text-[#173B65] dark:text-white">
                    Unduh Template Resmi 19 Kolom Diklat
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Mencakup NIP, NAMA, UPDL, Jnspermintaandiklat, Kode Judul, Nama Judul,
                    Jnspenyelenggaraandiklat, R.Tgl_Mulai, R.Tgl_Selesai, Unit_Level1, Kehadiran,
                    Status Realisasi, Nilai, Grade Nilai, Kelulusan, Kode Sertifikat,
                    Tgl_Penyelesaian, Email, dan Personel Area.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadTrainingImportTemplate('xlsx', sampleEmployee)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                  >
                    <Download size={14} /> Template .XLSX
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTrainingImportTemplate('csv', sampleEmployee)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200 text-xs font-bold"
                  >
                    <Download size={14} /> Template .CSV
                  </button>
                </div>
              </div>

              <label className="flex flex-col items-center justify-center p-10 rounded-2xl border-2 border-dashed border-[#0072BC]/50 bg-[#F8FBFD] dark:bg-[#0B172A] hover:border-[#0072BC] cursor-pointer transition-colors">
                {parsing ? (
                  <Loader2 size={36} className="text-[#0072BC] animate-spin mb-3" />
                ) : (
                  <Upload size={36} className="text-[#0072BC] mb-3" />
                )}
                <p className="text-sm font-black text-[#173B65] dark:text-white">
                  {parsing ? 'Membaca file pelatihan...' : 'Klik atau pilih file .CSV, .XLSX, atau .XLS'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Setiap baris akan divalidasi terhadap {employees.length} NIP Pegawai aktif SIMAP (pegawai baru tidak akan dibuat otomatis).
                </p>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFileChange}
                  className="hidden"
                  disabled={parsing}
                />
              </label>
            </div>
          )}

          {/* STEP 2 */}
          {step === 'mapping' && parsedSheet && columnMapping && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-black uppercase text-[#173B65] dark:text-white">
                    Pemetaan Kolom File: {parsedSheet.fileName} ({parsedSheet.rawRows.length} Baris)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Periksa pemetaan otomatis antara kolom file Anda dan 19 field standar pelatihan SIMAP.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="text-xs font-bold text-[#0072BC] hover:underline"
                >
                  Ganti File
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {TRAINING_19_FIELD_SPECS.map((spec) => (
                  <div
                    key={spec.key}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]"
                  >
                    <label className="block text-[11px] font-black text-[#173B65] dark:text-slate-200 mb-1">
                      {spec.header}{' '}
                      {spec.required && <span className="text-red-500">*</span>}
                    </label>
                    <select
                      value={columnMapping[spec.key] || ''}
                      onChange={(e) =>
                        setColumnMapping((prev) =>
                          prev ? { ...prev, [spec.key]: e.target.value || null } : prev
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-[#173B65] dark:text-slate-100"
                    >
                      <option value="">-- Tidak Dipetakan / Kosong --</option>
                      {parsedSheet.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={runValidationPreview}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                >
                  Validasi &amp; Pratinjau Data <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 'preview' && analysis && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Total Baris File</p>
                  <p className="text-xl font-black text-[#173B65] dark:text-white tabular-nums">
                    {analysis.totalRows}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Valid (Baru)
                  </p>
                  <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {analysis.validNewRows.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
                  <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                    Duplikat Terdeteksi
                  </p>
                  <p className="text-xl font-black text-amber-700 dark:text-amber-300 tabular-nums">
                    {analysis.duplicateRows.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900">
                  <p className="text-[10px] font-bold uppercase text-red-700 dark:text-red-300">
                    Error / NIP Tidak Dikenal
                  </p>
                  <p className="text-xl font-black text-red-700 dark:text-red-300 tabular-nums">
                    {analysis.errorRows.length}
                  </p>
                </div>
              </div>

              {/* Duplicate Handling Policy */}
              <div className="p-4 rounded-xl bg-[#F8FBFD] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="text-xs">
                  <p className="font-black text-[#173B65] dark:text-white">
                    Kebijakan Penanganan Duplikat (NIP + Kode/Nama Judul + Tanggal)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Data lama yang sudah ada tidak akan dihapus otomatis saat proses impor berlangsung.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDuplicatePolicy('skip')}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-xs font-bold border',
                      duplicatePolicy === 'skip'
                        ? 'bg-[#0072BC] text-white border-[#0072BC]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    )}
                  >
                    Skip Duplicate (Lewati)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicatePolicy('update')}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-xs font-bold border',
                      duplicatePolicy === 'update'
                        ? 'bg-[#0072BC] text-white border-[#0072BC]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    )}
                  >
                    Update Existing (Perbarui)
                  </button>
                </div>
              </div>

              {/* Preview Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', `Semua (${analysis.totalRows})`],
                      ['valid', `Valid (${analysis.validNewRows.length})`],
                      ['duplicate', `Duplikat (${analysis.duplicateRows.length})`],
                      ['error', `Error (${analysis.errorRows.length})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewTab(id)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-[11px] font-bold',
                        previewTab === id
                          ? 'bg-[#173B65] text-white'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {analysis.errorRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => downloadTrainingImportErrorReport(analysis.errorRows, 'xlsx')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold hover:bg-red-100"
                  >
                    <Download size={13} /> Unduh Daftar Error (.xlsx)
                  </button>
                )}
              </div>

              {/* Preview Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-64">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#173B65] text-white sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Baris</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">NIP</th>
                      <th className="px-3 py-2">NAMA</th>
                      <th className="px-3 py-2">Nama Judul</th>
                      <th className="px-3 py-2">R.Tgl_Mulai</th>
                      <th className="px-3 py-2">Kelulusan / Nilai</th>
                      <th className="px-3 py-2">Keterangan Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#0B172A]">
                    {visiblePreviewRows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                        <td className="px-3 py-2">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded font-bold uppercase text-[10px]',
                              r.status === 'valid'
                                ? 'bg-emerald-50 text-emerald-700'
                                : r.status === 'duplicate'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-red-50 text-red-700'
                            )}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono font-bold">{r.payload.nip || '-'}</td>
                        <td className="px-3 py-2">{r.payload.nama || '-'}</td>
                        <td className="px-3 py-2 font-semibold">{r.payload.namaJudul || '-'}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{r.payload.rTglMulai || r.payload.tglPenyelesaian || '-'}</td>
                        <td className="px-3 py-2">
                          {r.payload.kelulusan || '-'} {r.payload.nilai ? `(${r.payload.nilai})` : ''}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {r.errors.length > 0 ? r.errors.join('; ') : 'Siap diimpor & tervalidasi'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Explicit Confirmation */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="font-semibold text-[#173B65] dark:text-slate-200">
                  Saya telah meninjau hasil pratinjau validasi ({importableCount} baris siap diproses,{' '}
                  {analysis.errorRows.length} baris error akan dilewati) dan mengonfirmasi penyimpanan data pelatihan ke SIMAP.
                </span>
              </label>

              {committing && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-[#0072BC]">
                    <span>Menyimpan riwayat pelatihan ke Firestore...</span>
                    <span>
                      {progress.done} / {progress.total}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#0072BC] transition-all"
                      style={{
                        width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={committing}
                  onClick={() => setStep('mapping')}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Kembali ke Mapping
                </button>
                <button
                  type="button"
                  disabled={!confirmChecked || importableCount === 0 || committing}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-40"
                >
                  {committing ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={15} />}
                  Konfirmasi &amp; Proses Impor ({importableCount} Data)
                </button>
              </div>
            </div>
          )}

          {/* STEP 4 */}
          {step === 'result' && commitResult && analysis && (
            <div className="space-y-5 text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 mx-auto flex items-center justify-center">
                <CheckCircle2 size={34} />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-black text-[#173B65] dark:text-white">
                  Impor History Pelatihan Selesai
                </h4>
                <p className="text-xs text-slate-500">
                  Seluruh data pelatihan valid telah terhubung otomatis dengan profil pegawai SIMAP berdasarkan NIP.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto text-left">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">Berhasil Ditambah</p>
                  <p className="text-xl font-black text-emerald-700 tabular-nums">{commitResult.createdCount}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#EAF6FC] border border-[#72C8F1]">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC]">Diperbarui</p>
                  <p className="text-xl font-black text-[#173B65] tabular-nums">{commitResult.updatedCount}</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-[10px] font-bold uppercase text-amber-700">Duplikat Dilewati</p>
                  <p className="text-xl font-black text-amber-700 tabular-nums">{commitResult.skippedDuplicates}</p>
                </div>
                <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                  <p className="text-[10px] font-bold uppercase text-red-700">Gagal / Error</p>
                  <p className="text-xl font-black text-red-700 tabular-nums">{analysis.errorRows.length}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {analysis.errorRows.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadTrainingImportErrorReport(analysis.errorRows, 'xlsx')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold"
                    >
                      <AlertTriangle size={14} /> Download Error Report (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTrainingImportErrorReport(analysis.errorRows, 'csv')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-red-300 text-red-700 text-xs font-bold"
                    >
                      <Download size={14} /> Error Report (.csv)
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <RefreshCw size={14} /> Impor File Lain
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold"
                >
                  Selesai
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TrainingImportModal;
