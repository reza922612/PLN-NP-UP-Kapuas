import React, { useMemo, useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { LAND_IMPORT_FIELDS, LandImportFieldKey } from '../../data/landConstants';
import {
  downloadLandCsvTemplate,
  downloadLandExcelTemplate,
  downloadLandImportErrorReport,
  LandDuplicateStrategy,
  LandImportCommitResult,
  ParsedLandImportSheet,
  parseLandImportFile,
  ValidatedLandImportRow,
  validateLandImportRows,
} from '../../lib/landImport';
import { displayLandOrDash, formatLandDate } from '../../lib/landUtils';
import { LandRecord } from '../../types';
import LandStatusBadge from './LandStatusBadge';
import { cn } from '../../lib/utils';

interface LandImportModalProps {
  open: boolean;
  existingRecords: LandRecord[];
  onClose: () => void;
  onCommitImport: (params: {
    fileName: string;
    rows: ValidatedLandImportRow[];
    duplicateStrategy: LandDuplicateStrategy;
  }) => Promise<LandImportCommitResult>;
}

const LandImportModal: React.FC<LandImportModalProps> = ({
  open,
  existingRecords,
  onClose,
  onCommitImport,
}) => {
  const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'done'>('upload');
  const [parsedSheet, setParsedSheet] = useState<ParsedLandImportSheet | null>(null);
  const [mapping, setMapping] = useState<Partial<Record<LandImportFieldKey, string>>>({});
  const [duplicateStrategy, setDuplicateStrategy] =
    useState<LandDuplicateStrategy>('skip');
  const [selectedRowIndices, setSelectedRowIndices] = useState<Set<number>>(new Set());
  const [adminConfirmed, setAdminConfirmed] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [parseError, setParseError] = useState('');
  const [result, setResult] = useState<LandImportCommitResult | null>(null);

  const resetAll = () => {
    setStep('upload');
    setParsedSheet(null);
    setMapping({});
    setDuplicateStrategy('skip');
    setSelectedRowIndices(new Set());
    setAdminConfirmed(false);
    setParseError('');
    setResult(null);
  };

  const handleClose = () => {
    if (committing) return;
    resetAll();
    onClose();
  };

  const handleFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setParsing(true);
    setParseError('');
    try {
      const sheet = await parseLandImportFile(file);
      if (sheet.rawRows.length === 0) {
        setParseError('File tidak berisi baris data yang dapat diimpor.');
        return;
      }
      setParsedSheet(sheet);
      setMapping(sheet.suggestedMapping);
      setStep('map');
    } catch (err: any) {
      setParseError(err?.message || 'Gagal membaca file Excel / CSV.');
    } finally {
      setParsing(false);
    }
  };

  const validatedRows = useMemo(() => {
    if (!parsedSheet) return [];
    return validateLandImportRows(parsedSheet.rawRows, mapping, existingRecords);
  }, [parsedSheet, mapping, existingRecords]);

  const enterPreviewStep = () => {
    const validIds = new Set<number>();
    validatedRows.forEach((r) => {
      if (r.isValid) validIds.add(r.rowIndex);
    });
    setSelectedRowIndices(validIds);
    setAdminConfirmed(false);
    setStep('preview');
  };

  const toggleRow = (rowIndex: number) => {
    setSelectedRowIndices((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const selectAllValid = () => {
    const validIds = new Set<number>();
    validatedRows.forEach((r) => {
      if (r.isValid) validIds.add(r.rowIndex);
    });
    setSelectedRowIndices(validIds);
  };

  const deselectAll = () => {
    setSelectedRowIndices(new Set());
  };

  const summary = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    let duplicate = 0;
    validatedRows.forEach((r) => {
      if (r.isValid) valid += 1;
      else invalid += 1;
      if (r.duplicateOfId || r.isIntraFileDuplicate) duplicate += 1;
    });
    return {
      total: validatedRows.length,
      valid,
      invalid,
      duplicate,
      selected: selectedRowIndices.size,
    };
  }, [validatedRows, selectedRowIndices]);

  const handleCommit = async () => {
    if (!parsedSheet || !adminConfirmed) return;
    const chosenRows = validatedRows.filter((r) =>
      selectedRowIndices.has(r.rowIndex)
    );
    if (chosenRows.length === 0) return;

    setCommitting(true);
    try {
      const res = await onCommitImport({
        fileName: parsedSheet.fileName,
        rows: chosenRows,
        duplicateStrategy,
      });
      setResult(res);
      setStep('done');
    } catch (err: any) {
      setParseError(err?.message || 'Gagal melakukan import massal.');
    } finally {
      setCommitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
          <div>
            <h3 className="text-base font-extrabold text-[#173B65] dark:text-slate-100">
              Import Massal Data Pertanahan (Excel / CSV)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Langkah:{' '}
              <strong className="text-[#0072BC] dark:text-[#72C8F1]">
                {step === 'upload'
                  ? '1. Unggah File / Template'
                  : step === 'map'
                  ? '2. Pemetaan Kolom'
                  : step === 'preview'
                  ? '3. Pratinjau, Validasi & Kebijakan Duplikat'
                  : '4. Ringkasan Hasil Import'}
              </strong>
            </p>
          </div>
          <button
            type="button"
            disabled={committing}
            onClick={handleClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {parseError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* STEP 1: UPLOAD & TEMPLATE */}
          {step === 'upload' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                    Unduh Template Resmi Pertanahan SIMAP
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Gunakan template Excel (.xlsx) atau CSV (.csv) dengan 13 kolom input (Status Expired dihitung otomatis oleh sistem).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={downloadLandExcelTemplate}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                  >
                    <Download size={14} />
                    <span>Template Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadLandCsvTemplate}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC]"
                  >
                    <Download size={14} />
                    <span>Template CSV (.csv)</span>
                  </button>
                </div>
              </div>

              <label className="block border-2 border-dashed border-[#72C8F1] dark:border-[#0072BC]/60 rounded-2xl p-10 text-center cursor-pointer hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10 transition-colors">
                {parsing ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 size={32} className="animate-spin text-[#0072BC]" />
                    <p className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                      Membaca struktur kolom &amp; baris data...
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center">
                      <Upload size={24} />
                    </div>
                    <p className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                      Klik untuk memilih file Excel (.xlsx, .xls) atau CSV (.csv)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Mendukung format tanggal YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, dan angka serial tanggal Excel.
                    </p>
                  </div>
                )}
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={parsing}
                  className="hidden"
                  onChange={(e) => {
                    handleFileSelect(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}

          {/* STEP 2: COLUMN MAPPING */}
          {step === 'map' && parsedSheet && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  File: <strong>{parsedSheet.fileName}</strong> ({parsedSheet.sheetName}) ·{' '}
                  <strong>{parsedSheet.rawRows.length}</strong> baris data ditemukan
                </span>
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1 text-[#0072BC] dark:text-[#72C8F1] font-bold hover:underline"
                >
                  <RotateCcw size={12} />
                  <span>Ganti File</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-500">
                      <th className="py-2.5 px-4">Field SIMAP Pertanahan</th>
                      <th className="py-2.5 px-4">Kolom pada File Anda</th>
                      <th className="py-2.5 px-4">Contoh Nilai (Baris Pertama)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {LAND_IMPORT_FIELDS.map((field) => {
                      const mappedCol = mapping[field.key] || '';
                      const sampleVal = mappedCol
                        ? String(parsedSheet.rawRows[0]?.[mappedCol] ?? '').trim()
                        : '';
                      return (
                        <tr key={field.key}>
                          <td className="py-2.5 px-4 font-bold text-[#173B65] dark:text-slate-100">
                            {field.label}
                          </td>
                          <td className="py-2.5 px-4">
                            <select
                              value={mappedCol}
                              onChange={(e) =>
                                setMapping((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value || undefined,
                                }))
                              }
                              className="w-full max-w-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium"
                            >
                              <option value="">-- Tidak Dipetakan --</option>
                              {parsedSheet.headers.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                            {sampleVal || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 3: PREVIEW & VALIDATION */}
          {step === 'preview' && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Total Baris</p>
                  <p className="text-lg font-extrabold text-[#173B65] dark:text-white">{summary.total}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
                  <p className="text-[10px] font-bold uppercase text-emerald-600">Valid</p>
                  <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">{summary.valid}</p>
                </div>
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60">
                  <p className="text-[10px] font-bold uppercase text-red-600">Error Format</p>
                  <p className="text-lg font-extrabold text-red-700 dark:text-red-300">{summary.invalid}</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
                  <p className="text-[10px] font-bold uppercase text-amber-600">Terdeteksi Duplikat</p>
                  <p className="text-lg font-extrabold text-amber-700 dark:text-amber-300">{summary.duplicate}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 border border-[#72C8F1]/50">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC] dark:text-[#72C8F1]">Dipilih Simpan</p>
                  <p className="text-lg font-extrabold text-[#0072BC] dark:text-[#72C8F1]">{summary.selected}</p>
                </div>
              </div>

              {/* Duplicate Handling Policy */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                    Kebijakan Penanganan Nomor Sertifikat Duplikat
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tentukan tindakan jika Nomor Sertifikat sudah ada di database SIMAP.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                  <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E]">
                    <input
                      type="radio"
                      name="dupPolicy"
                      checked={duplicateStrategy === 'skip'}
                      onChange={() => setDuplicateStrategy('skip')}
                    />
                    <span>Skip Duplicate (Lewati)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E]">
                    <input
                      type="radio"
                      name="dupPolicy"
                      checked={duplicateStrategy === 'update'}
                      onChange={() => setDuplicateStrategy('update')}
                    />
                    <span>Update Existing Data (Perbarui)</span>
                  </label>
                </div>
              </div>

              {/* Preview Table */}
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllValid}
                    className="px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-bold"
                  >
                    Pilih Semua Valid ({summary.valid})
                  </button>
                  <button
                    type="button"
                    onClick={deselectAll}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold"
                  >
                    Kosongkan Pilihan
                  </button>
                </div>
                <span className="text-[11px] text-slate-400">
                  Centang baris yang akan disimpan ke database
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-[340px]">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[#F8FBFD] dark:bg-[#11223B] z-10 border-b border-slate-200 dark:border-slate-800 text-left text-[10.5px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">Pilih</th>
                      <th className="py-2.5 px-3">Baris</th>
                      <th className="py-2.5 px-3">Distrik &amp; Jenis</th>
                      <th className="py-2.5 px-3">Nomor &amp; Lokasi Sertifikat</th>
                      <th className="py-2.5 px-3">Terbit / Berakhir</th>
                      <th className="py-2.5 px-3">Status Otomatis</th>
                      <th className="py-2.5 px-3">Validasi / Peringatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {validatedRows.map((row) => {
                      const checked = selectedRowIndices.has(row.rowIndex);
                      return (
                        <tr
                          key={row.rowIndex}
                          className={cn(
                            !row.isValid && 'bg-red-50/40 dark:bg-red-950/20'
                          )}
                        >
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              disabled={!row.isValid}
                              checked={checked}
                              onChange={() => toggleRow(row.rowIndex)}
                            />
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-400">#{row.rowIndex}</td>
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-[#173B65] dark:text-slate-100">
                              {displayLandOrDash(row.payload.distrik)}
                            </p>
                            <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1]">
                              {displayLandOrDash(row.payload.jenisSertifikat)}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 max-w-[220px]">
                            <p className="font-bold text-[#173B65] dark:text-slate-100">
                              {displayLandOrDash(row.payload.nomorSertifikat)}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {displayLandOrDash(row.payload.lokasiSertifikat)}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                            <div>{formatLandDate(row.payload.tanggalTerbit)}</div>
                            <div className="text-slate-400">
                              s/d {formatLandDate(row.payload.tanggalBerakhir)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <LandStatusBadge
                              status={row.validity.status}
                              daysRemaining={row.validity.daysRemaining}
                              compact
                            />
                          </td>
                          <td className="py-2.5 px-3 max-w-[260px]">
                            {row.errors.length > 0 ? (
                              <span className="text-[11px] font-bold text-red-600 dark:text-red-400">
                                {row.errors.join('; ')}
                              </span>
                            ) : row.warnings.length > 0 ? (
                              <span className="text-[11px] text-amber-700 dark:text-amber-300">
                                {row.warnings.join(' · ')}
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-emerald-600">
                                Siap diimpor
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Explicit Admin Confirmation */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={adminConfirmed}
                  onChange={(e) => setAdminConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="font-semibold text-[#173B65] dark:text-slate-200">
                  Saya telah meninjau pratinjau data di atas dan mengonfirmasi penyimpanan{' '}
                  <strong>{summary.selected}</strong> baris data pertanahan dengan kebijakan duplikat{' '}
                  <strong>
                    {duplicateStrategy === 'skip' ? 'Skip Duplicate' : 'Update Existing Data'}
                  </strong>
                  .
                </span>
              </label>
            </div>
          )}

          {/* STEP 4: DONE */}
          {step === 'done' && result && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-3.5">
                <CheckCircle2 size={28} className="text-emerald-600 shrink-0" />
                <div>
                  <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                    Proses Import Data Pertanahan Selesai
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Log import tercatat pada Audit Trail sistem SIMAP.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Total Diproses</p>
                  <p className="text-xl font-extrabold text-[#173B65] dark:text-white">{result.totalSelected}</p>
                </div>
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <p className="text-[10px] font-bold uppercase text-emerald-600">Berhasil Baru</p>
                  <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{result.createdCount}</p>
                </div>
                <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/50 dark:bg-sky-950/20">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC]">Diperbarui</p>
                  <p className="text-xl font-extrabold text-[#0072BC] dark:text-[#72C8F1]">{result.updatedCount}</p>
                </div>
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20">
                  <p className="text-[10px] font-bold uppercase text-amber-600">Duplikat Dilewati</p>
                  <p className="text-xl font-extrabold text-amber-700 dark:text-amber-300">{result.skippedDuplicateCount}</p>
                </div>
                <div className="p-3.5 rounded-xl border border-red-200 bg-red-50/50 dark:bg-red-950/20">
                  <p className="text-[10px] font-bold uppercase text-red-600">Gagal</p>
                  <p className="text-xl font-extrabold text-red-700 dark:text-red-300">{result.failedCount}</p>
                </div>
              </div>

              {result.failedRows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-xs font-extrabold text-red-600">
                      Detail Baris Gagal ({result.failedRows.length})
                    </h5>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadLandImportErrorReport(result.failedRows, 'xlsx')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold"
                      >
                        <Download size={13} />
                        <span>Download Error Report (.xlsx)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadLandImportErrorReport(result.failedRows, 'csv')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                      >
                        <span>Download (.csv)</span>
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto border border-red-200 dark:border-red-900 rounded-xl max-h-56">
                    <table className="w-full text-xs">
                      <thead className="bg-red-50 dark:bg-red-950/40 text-left text-[11px]">
                        <tr>
                          <th className="py-2 px-3">Baris</th>
                          <th className="py-2 px-3">Nomor Sertifikat</th>
                          <th className="py-2 px-3">Distrik</th>
                          <th className="py-2 px-3">Penyebab Gagal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-red-100 dark:divide-red-950">
                        {result.failedRows.map((f) => (
                          <tr key={f.rowIndex}>
                            <td className="py-2 px-3 font-bold">#{f.rowIndex}</td>
                            <td className="py-2 px-3">{f.nomorSertifikat || '—'}</td>
                            <td className="py-2 px-3">{f.distrik || '—'}</td>
                            <td className="py-2 px-3 text-red-600">{f.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B] flex items-center justify-between gap-3">
          <div>
            {step === 'map' && (
              <button
                type="button"
                onClick={resetAll}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                Kembali
              </button>
            )}
            {step === 'preview' && (
              <button
                type="button"
                disabled={committing}
                onClick={() => setStep('map')}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                Ubah Mapping
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step === 'done' ? (
              <>
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-4 py-2 rounded-xl bg-[#EAF6FC] text-[#0072BC] text-xs font-bold"
                >
                  Import File Lain
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold"
                >
                  Selesai
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={committing}
                  onClick={handleClose}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Batal
                </button>
                {step === 'map' && (
                  <button
                    type="button"
                    onClick={enterPreviewStep}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                  >
                    <span>Lanjut ke Pratinjau &amp; Validasi</span>
                    <ArrowRight size={14} />
                  </button>
                )}
                {step === 'preview' && (
                  <button
                    type="button"
                    disabled={committing || summary.selected === 0 || !adminConfirmed}
                    onClick={handleCommit}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
                  >
                    {committing ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <FileSpreadsheet size={14} />
                    )}
                    <span>Konfirmasi &amp; Simpan ({summary.selected} Baris)</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LandImportModal;
