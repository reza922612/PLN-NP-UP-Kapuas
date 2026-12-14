import React, { useEffect, useMemo, useState } from 'react';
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
import { SppdUnitWork, WlaActivity } from '../../types';
import { getAllBidangOptionsForUnit, WLA_UNITS } from '../../data/wlaConstants';
import {
  downloadWlaExcelTemplate,
  downloadWlaImportErrorReport,
  ParsedWlaWorkbookSheet,
  parseWlaWorkbookFile,
  ValidatedWlaActivityImportRow,
  ValidatedWlaRiskImportRow,
  validateWlaActivityImportRows,
  validateWlaRiskImportRows,
  WlaActivityColumnField,
  WlaRiskColumnField,
  WlaSheetRole,
} from '../../lib/wlaExcelImport';
import { WlaExcelImportMode, WlaImportCommitResult } from '../../hooks/useWla';
import { cn } from '../../lib/utils';

interface WlaExcelImportModalProps {
  open: boolean;
  studyId: string;
  hasActiveStudy: boolean;
  studyTitle: string;
  existingActivities: WlaActivity[];
  defaultScopeUnit?: SppdUnitWork;
  onClose: () => void;
  onCommitImport: (params: {
    studyId: string;
    fileName: string;
    importMode?: WlaExcelImportMode;
    newStudyTitle?: string;
    newStudyYear?: number;
    activityRows: ValidatedWlaActivityImportRow[];
    riskRows: ValidatedWlaRiskImportRow[];
    simulasiPatch?: ParsedWlaWorkbookSheet['extractedSimulasi'];
  }) => Promise<WlaImportCommitResult>;
  onImportSuccess?: (studyId: string) => void;
}

const ACTIVITY_FIELD_LABELS: {
  key: WlaActivityColumnField;
  label: string;
  required?: boolean;
}[] = [
  { key: 'nomorUrut', label: 'No Aktivitas' },
  { key: 'unitKerja', label: 'Unit Kerja' },
  { key: 'bidang', label: 'Bidang' },
  { key: 'subBidang', label: 'Subbidang' },
  { key: 'lokasiPembangkit', label: 'Lokasi Pembangkit' },
  { key: 'kategoriAktivitas', label: 'Kategori Aktivitas' },
  { key: 'namaJabatan', label: 'Nama Jabatan', required: true },
  { key: 'jenjangJabatan', label: 'Jenjang Jabatan' },
  { key: 'positionGrade', label: 'Position Grade' },
  { key: 'roleMul', label: 'MUL' },
  { key: 'roleTeamLeader', label: 'Team Leader' },
  { key: 'roleStaff', label: 'Staff' },
  { key: 'uraianJabatan', label: 'Uraian Jabatan' },
  { key: 'targetKinerja', label: 'Target Kinerja' },
  { key: 'namaAktivitas', label: 'Aktivitas / Pekerjaan', required: true },
  { key: 'frekuensiPerTahun', label: 'Frekuensi/Tahun', required: true },
  { key: 'satuanPekerjaan', label: 'Satuan Pekerjaan' },
  { key: 'waktuMenit', label: 'Waktu/Satuan Tugas (Mnt)', required: true },
  { key: 'jumlahPersonelDibutuhkan', label: 'Jml Personil Dibutuhkan' },
  { key: 'hasilKerjaOutput', label: 'Hasil Kerja / Output' },
  { key: 'keterangan', label: 'Keterangan' },
];

const RISK_FIELD_LABELS: {
  key: WlaRiskColumnField;
  label: string;
  required?: boolean;
}[] = [
  { key: 'unitKerja', label: 'Unit Kerja' },
  { key: 'bidang', label: 'Bidang' },
  { key: 'lokasiPembangkit', label: 'Lokasi Pembangkit' },
  { key: 'namaJabatan', label: 'Jabatan' },
  { key: 'risikoBebanKerja', label: 'Risiko Beban Kerja', required: true },
  { key: 'penyebabRisiko', label: 'Penyebab Risiko' },
  { key: 'dampak', label: 'Dampak' },
  { key: 'mitigasi', label: 'Mitigasi' },
  { key: 'rekomendasiTindakLanjut', label: 'Rekomendasi Tindak Lanjut' },
  { key: 'kategoriMitigasi', label: 'Kategori Mitigasi' },
  { key: 'pic', label: 'PIC' },
  { key: 'statusMitigasi', label: 'Status Mitigasi' },
  { key: 'likelihood', label: 'Likelihood (1-5)' },
  { key: 'impact', label: 'Impact (1-5)' },
  { key: 'keterangan', label: 'Keterangan' },
];

const WlaExcelImportModal: React.FC<WlaExcelImportModalProps> = ({
  open,
  studyId,
  hasActiveStudy,
  studyTitle,
  existingActivities,
  defaultScopeUnit = 'UP Kapuas',
  onClose,
  onCommitImport,
  onImportSuccess,
}) => {
  const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'done'>('upload');
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<ParsedWlaWorkbookSheet[]>([]);
  const [sheetRoles, setSheetRoles] = useState<Record<string, WlaSheetRole>>({});
  const [activityMappings, setActivityMappings] = useState<
    Record<string, Partial<Record<WlaActivityColumnField, number>>>
  >({});
  const [riskMappings, setRiskMappings] = useState<
    Record<string, Partial<Record<WlaRiskColumnField, number>>>
  >({});
  const [defaultUnit, setDefaultUnit] = useState<SppdUnitWork>(defaultScopeUnit);
  const [defaultBidang, setDefaultBidang] = useState('');
  const [defaultJabatan, setDefaultJabatan] = useState('');
  const [duplicatePolicy, setDuplicatePolicy] = useState<'update' | 'skip'>('update');
  const [importMode, setImportMode] = useState<WlaExcelImportMode>(
    hasActiveStudy ? 'merge' : 'new_study'
  );
  const [newStudyTitle, setNewStudyTitle] = useState('');
  const [newStudyYear, setNewStudyYear] = useState(2026);
  const [fillDownMergedCells, setFillDownMergedCells] = useState(true);
  const [convertHoursToMinutes, setConvertHoursToMinutes] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [parseError, setParseError] = useState('');
  const [result, setResult] = useState<WlaImportCommitResult | null>(null);

  useEffect(() => {
    if (open) {
      setImportMode(hasActiveStudy ? 'merge' : 'new_study');
      setDefaultUnit(defaultScopeUnit);
    }
  }, [open, hasActiveStudy, defaultScopeUnit]);

  const bidangOptions = useMemo(
    () => getAllBidangOptionsForUnit(defaultUnit),
    [defaultUnit]
  );

  const resetAll = () => {
    setStep('upload');
    setFileName('');
    setSheets([]);
    setSheetRoles({});
    setActivityMappings({});
    setRiskMappings({});
    setImportMode(hasActiveStudy ? 'merge' : 'new_study');
    setDuplicatePolicy('update');
    setDefaultBidang('');
    setDefaultJabatan('');
    setNewStudyTitle('');
    setNewStudyYear(2026);
    setFillDownMergedCells(true);
    setConvertHoursToMinutes(false);
    setParseError('');
    setResult(null);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setParsing(true);
    setParseError('');
    try {
      const parsed = await parseWlaWorkbookFile(file);
      if (parsed.length === 0) {
        setParseError('File Excel tidak memiliki sheet yang dapat dibaca.');
        return;
      }
      setFileName(file.name);
      const cleanBaseTitle = file.name.replace(/\.(xlsx|xls|csv)$/i, '').trim();
      setNewStudyTitle((prev) => prev || cleanBaseTitle || 'Kajian WLA Impor Excel');
      setSheets(parsed);
      const roles: Record<string, WlaSheetRole> = {};
      const aMap: Record<string, Partial<Record<WlaActivityColumnField, number>>> = {};
      const rMap: Record<string, Partial<Record<WlaRiskColumnField, number>>> = {};
      parsed.forEach((s) => {
        roles[s.sheetName] = s.suggestedRole;
        aMap[s.sheetName] = s.activityMapping;
        rMap[s.sheetName] = s.riskMapping;
      });
      setSheetRoles(roles);
      setActivityMappings(aMap);
      setRiskMappings(rMap);
      const detectedUnit = parsed.find((s) => s.detectedSheetUnit)?.detectedSheetUnit;
      const detectedBidang = parsed.find((s) => s.extractedMeta?.detectedBidang)?.extractedMeta?.detectedBidang;
      const detectedJabatan = parsed.find((s) => s.extractedMeta?.detectedJabatan)?.extractedMeta?.detectedJabatan;
      if (detectedUnit) setDefaultUnit(detectedUnit);
      if (detectedBidang) setDefaultBidang(detectedBidang);
      if (detectedJabatan) setDefaultJabatan(detectedJabatan);
      setFillDownMergedCells(true);
      setConvertHoursToMinutes(parsed.some((s) => s.detectedDurationInHours));
      setStep('map');
    } catch (err: any) {
      setParseError(err?.message || 'Gagal membaca workbook Excel.');
    } finally {
      setParsing(false);
    }
  };

  const validationPreview = useMemo(() => {
    const activityRows: ValidatedWlaActivityImportRow[] = [];
    const riskRows: ValidatedWlaRiskImportRow[] = [];
    let simulasiPatch: ParsedWlaWorkbookSheet['extractedSimulasi'];
    const compareExisting = importMode === 'merge' ? existingActivities : [];

    sheets.forEach((sheet) => {
      const role = sheetRoles[sheet.sheetName] || 'ignore';
      if (role === 'rekap_aktivitas') {
        activityRows.push(
          ...validateWlaActivityImportRows({
            sheet,
            mapping: activityMappings[sheet.sheetName] || {},
            studyId: importMode === 'new_study' ? '' : studyId,
            existingActivities: compareExisting,
            defaultUnit,
            defaultBidang: defaultBidang || undefined,
            defaultJabatan: defaultJabatan || undefined,
            duplicatePolicy,
            fillDownMergedCells,
            convertHoursToMinutes,
          })
        );
      } else if (role === 'analisa_resiko') {
        riskRows.push(
          ...validateWlaRiskImportRows({
            sheet,
            mapping: riskMappings[sheet.sheetName] || {},
            defaultUnit,
            defaultBidang: defaultBidang || undefined,
            defaultJabatan: defaultJabatan || undefined,
          })
        );
      } else if (role === 'simulasi' && sheet.extractedSimulasi) {
        simulasiPatch = { ...(simulasiPatch || {}), ...sheet.extractedSimulasi };
      }
    });

    const actCreateCount = activityRows.filter((r) => r.action === 'create').length;
    const actUpdateCount = activityRows.filter((r) => r.action === 'update').length;
    const actSkipCount = activityRows.filter((r) => r.action === 'skip').length;
    const actErrorCount = activityRows.filter((r) => r.action === 'error').length;
    const actWarningCount = activityRows.filter((r) => r.warnings.length > 0).length;
    const riskValidCount = riskRows.filter((r) => r.action === 'create').length;
    const riskErrorCount = riskRows.filter((r) => r.action === 'error').length;
    const hasSimulasi = Boolean(simulasiPatch && Object.keys(simulasiPatch).length > 0);

    return {
      activityRows,
      riskRows,
      simulasiPatch,
      hasSimulasi,
      actCreateCount,
      actUpdateCount,
      actSkipCount,
      actErrorCount,
      actWarningCount,
      riskValidCount,
      riskErrorCount,
      totalValid: actCreateCount + actUpdateCount + riskValidCount + (hasSimulasi ? 1 : 0),
      totalErrors: actErrorCount + riskErrorCount,
    };
  }, [
    sheets,
    sheetRoles,
    activityMappings,
    riskMappings,
    studyId,
    existingActivities,
    defaultUnit,
    defaultBidang,
    defaultJabatan,
    duplicatePolicy,
    importMode,
    fillDownMergedCells,
    convertHoursToMinutes,
  ]);

  if (!open) return null;

  const handleExecuteImport = async () => {
    setCommitting(true);
    setParseError('');
    try {
      const effectiveMode: WlaExcelImportMode = !hasActiveStudy ? 'new_study' : importMode;
      const res = await onCommitImport({
        studyId: effectiveMode === 'new_study' ? '' : studyId,
        fileName: fileName || 'Work Load Analysis.xlsx',
        importMode: effectiveMode,
        newStudyTitle: newStudyTitle.trim() || undefined,
        newStudyYear,
        activityRows: validationPreview.activityRows,
        riskRows: validationPreview.riskRows,
        simulasiPatch: validationPreview.simulasiPatch,
      });
      setResult(res);
      setStep('done');
      if (res.studyId) {
        onImportSuccess?.(res.studyId);
      }
    } catch (err: any) {
      setParseError(err?.message || 'Gagal menyimpan data impor WLA.');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-5xl w-full overflow-hidden my-6">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                Impor Workbook Excel Work Load Analysis (WLA)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Target Kajian:{' '}
                <strong>
                  {importMode === 'new_study'
                    ? newStudyTitle || 'Kajian Baru Otomatis'
                    : studyTitle}
                </strong>{' '}
                · Kompatibel format Work Load Analysis.xlsx &amp; multi-sheet SIMAP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              resetAll();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs font-bold bg-slate-50/70 dark:bg-[#091426]/60">
          {[
            { id: 'upload', label: '1. Template & Unggah File' },
            { id: 'map', label: '2. Pemetaan Sheet & Kolom' },
            { id: 'preview', label: '3. Preview & Validasi' },
            { id: 'done', label: '4. Laporan Impor' },
          ].map((s, idx) => (
            <React.Fragment key={s.id}>
              <span
                className={cn(
                  'px-2.5 py-1 rounded-lg',
                  step === s.id
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-400 dark:text-slate-500'
                )}
              >
                {s.label}
              </span>
              {idx < 3 && <ArrowRight size={13} className="text-slate-300" />}
            </React.Fragment>
          ))}
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
          {parseError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {parseError}
            </div>
          )}

          {step === 'upload' && (
            <div className="space-y-5">
              {/* Template generator pre-filled with Unit & Bidang */}
              <div className="p-4 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                      Unduh Template WLA Excel (Dengan Referensi Master Organisasi SIMAP)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Pilih Unit Kerja &amp; Bidang tujuan terlebih dahulu agar template sudah berisi baris contoh sesuai struktur organisasi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadWlaExcelTemplate({
                        unitKerja: defaultUnit,
                        bidang: defaultBidang || undefined,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-[#0072BC]/30 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#EAF6FC] whitespace-nowrap shrink-0"
                  >
                    <Download size={14} />
                    Download Template WLA
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#72C8F1]/30">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Unit Kerja Acuan
                    </label>
                    <select
                      value={defaultUnit}
                      onChange={(e) => {
                        setDefaultUnit(e.target.value as SppdUnitWork);
                        setDefaultBidang('');
                      }}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    >
                      {WLA_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Bidang Acuan (Opsional)
                    </label>
                    <select
                      value={defaultBidang}
                      onChange={(e) => setDefaultBidang(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    >
                      <option value="">Semua / Sesuai Kolom File</option>
                      {bidangOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                  const droppedFile = e.dataTransfer.files?.[0];
                  if (droppedFile) handleFileChange(droppedFile);
                }}
                className={cn(
                  'flex flex-col items-center justify-center gap-3 p-10 border-2 border-dashed rounded-2xl cursor-pointer transition-colors text-center',
                  dragActive
                    ? 'border-[#0072BC] bg-[#EAF6FC]/60 dark:bg-[#0072BC]/20'
                    : 'border-slate-300 dark:border-slate-700 hover:border-[#0072BC] dark:hover:border-[#72C8F1] hover:bg-[#F8FBFD] dark:hover:bg-[#11223B]/40'
                )}
              >
                {parsing ? (
                  <Loader2 size={32} className="animate-spin text-[#0072BC]" />
                ) : (
                  <Upload size={32} className="text-[#0072BC] dark:text-[#72C8F1]" />
                )}
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#173B65] dark:text-slate-100">
                    {parsing
                      ? 'Membaca workbook Excel WLA...'
                      : 'Klik atau tarik file Work Load Analysis (.xlsx, .xls, .csv) ke sini'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sistem akan mendeteksi otomatis sheet REKAP AKTIVITAS, SIMULASI, dan Analisa Resiko.
                  </p>
                </div>
                <input
                  type="file"
                  accept=".xlsx,.xls,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}

          {step === 'map' && (
            <div className="space-y-5">
              {/* Mode Penyesuaian Kajian */}
              <div className="p-4 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 space-y-3">
                <div>
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                    Mode Penyesuaian Kajian WLA
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Pilih apakah data Excel memperbarui data existing, mengganti isi kajian, atau membuat kajian baru.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {hasActiveStudy && (
                    <label
                      className={cn(
                        'p-3 rounded-xl border cursor-pointer transition-all text-xs',
                        importMode === 'merge'
                          ? 'bg-white dark:bg-[#0E1A2E] border-[#0072BC] ring-1 ring-[#0072BC]'
                          : 'bg-white/60 dark:bg-[#0E1A2E]/60 border-slate-200 dark:border-slate-700'
                      )}
                    >
                      <div className="flex items-center gap-2 font-bold text-[#173B65] dark:text-slate-100">
                        <input
                          type="radio"
                          name="wla-import-mode"
                          checked={importMode === 'merge'}
                          onChange={() => setImportMode('merge')}
                        />
                        Update Existing &amp; Tambah Baru
                      </div>
                      <p className="text-[10.5px] text-slate-500 mt-1 pl-5">
                        Mengupdate aktivitas cocok atau melewatinya tanpa menghapus data lain.
                      </p>
                    </label>
                  )}

                  {hasActiveStudy && (
                    <label
                      className={cn(
                        'p-3 rounded-xl border cursor-pointer transition-all text-xs',
                        importMode === 'replace_study'
                          ? 'bg-white dark:bg-[#0E1A2E] border-amber-500 ring-1 ring-amber-500'
                          : 'bg-white/60 dark:bg-[#0E1A2E]/60 border-slate-200 dark:border-slate-700'
                      )}
                    >
                      <div className="flex items-center gap-2 font-bold text-[#173B65] dark:text-slate-100">
                        <input
                          type="radio"
                          name="wla-import-mode"
                          checked={importMode === 'replace_study'}
                          onChange={() => setImportMode('replace_study')}
                        />
                        Sesuaikan Penuh dengan File Ini
                      </div>
                      <p className="text-[10.5px] text-slate-500 mt-1 pl-5">
                        Mengganti aktivitas/risiko pada kajian aktif agar isinya mengikuti file Excel.
                      </p>
                    </label>
                  )}

                  <label
                    className={cn(
                      'p-3 rounded-xl border cursor-pointer transition-all text-xs',
                      importMode === 'new_study'
                        ? 'bg-white dark:bg-[#0E1A2E] border-emerald-600 ring-1 ring-emerald-600'
                        : 'bg-white/60 dark:bg-[#0E1A2E]/60 border-slate-200 dark:border-slate-700'
                    )}
                  >
                    <div className="flex items-center gap-2 font-bold text-[#173B65] dark:text-slate-100">
                      <input
                        type="radio"
                        name="wla-import-mode"
                        checked={importMode === 'new_study'}
                        onChange={() => setImportMode('new_study')}
                      />
                      Buat Kajian WLA Baru dari File
                    </div>
                    <p className="text-[10.5px] text-slate-500 mt-1 pl-5">
                      Otomatis membuat dokumen kajian Draft baru beserta parameter SIMULASI &amp; seluruh datanya.
                    </p>
                  </label>
                </div>

                {importMode === 'merge' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <span className="text-[11px] font-bold text-[#173B65] dark:text-slate-200">
                      Kebijakan Data Aktivitas Existing:
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                      <input
                        type="radio"
                        name="wla-dup-policy"
                        checked={duplicatePolicy === 'update'}
                        onChange={() => setDuplicatePolicy('update')}
                      />
                      Perbarui Data Existing (Update Existing Data)
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                      <input
                        type="radio"
                        name="wla-dup-policy"
                        checked={duplicatePolicy === 'skip'}
                        onChange={() => setDuplicatePolicy('skip')}
                      />
                      Lewati Jika Sudah Ada (Skip Duplicate)
                    </label>
                  </div>
                )}

                {importMode === 'new_study' && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Judul Kajian Baru
                      </label>
                      <input
                        type="text"
                        value={newStudyTitle}
                        onChange={(e) => setNewStudyTitle(e.target.value)}
                        placeholder="Contoh: Kajian WLA UP Kapuas 2026"
                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Tahun Kajian
                      </label>
                      <input
                        type="number"
                        min={2024}
                        max={2050}
                        value={newStudyYear}
                        onChange={(e) => setNewStudyYear(Number(e.target.value) || 2026)}
                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                      />
                    </div>
                  </div>
                )}

                {importMode === 'replace_study' && (
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    Perhatian: Mode ini akan mengganti seluruh aktivitas (dan risiko bila ada sheet Analisa Resiko) pada kajian aktif sesuai isi file Excel yang diunggah.
                  </p>
                )}
              </div>

              {/* Opsi Penyesuaian Format File */}
              <div className="p-4 rounded-xl bg-[#F8FBFD] dark:bg-[#11223B]/60 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Unit Kerja Default (jika kolom kosong)
                    </label>
                    <select
                      value={defaultUnit}
                      onChange={(e) => {
                        setDefaultUnit(e.target.value as SppdUnitWork);
                        setDefaultBidang('');
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    >
                      {WLA_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Bidang Default (jika kolom kosong)
                    </label>
                    <select
                      value={defaultBidang}
                      onChange={(e) => setDefaultBidang(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    >
                      <option value="">Otomatis / Bidang Operasi</option>
                      {bidangOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Jabatan Default (jika kolom Jabatan/Role kosong)
                    </label>
                    <input
                      type="text"
                      value={defaultJabatan}
                      onChange={(e) => setDefaultJabatan(e.target.value)}
                      placeholder="Contoh: Staff Pemeliharaan"
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#173B65] dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fillDownMergedCells}
                      onChange={(e) => setFillDownMergedCells(e.target.checked)}
                    />
                    Pewarisan otomatis sel merge/kosong (Unit, Bidang, Lokasi, Jabatan, Grade)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#173B65] dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={convertHoursToMinutes}
                      onChange={(e) => setConvertHoursToMinutes(e.target.checked)}
                    />
                    Konversi kolom Waktu dari Jam ke Menit (× 60)
                  </label>
                </div>
              </div>

              {sheets.map((sheet) => {
                const role = sheetRoles[sheet.sheetName] || 'ignore';
                return (
                  <div
                    key={sheet.sheetName}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-slate-50 dark:bg-[#11223B] flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                            Sheet: {sheet.sheetName}
                          </p>
                          {sheet.detectedSheetUnit && (
                            <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold">
                              Unit Terdeteksi: {sheet.detectedSheetUnit}
                            </span>
                          )}
                          {sheet.extractedMeta?.detectedLokasi && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              Lokasi: {sheet.extractedMeta.detectedLokasi}
                            </span>
                          )}
                          {sheet.extractedMeta?.detectedBidang && (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold">
                              Bidang: {sheet.extractedMeta.detectedBidang}
                            </span>
                          )}
                          {(sheet.extractedMeta?.mulCode ||
                            sheet.extractedMeta?.tlCode ||
                            sheet.extractedMeta?.staffCode) && (
                            <span className="px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-[10px] font-bold">
                              Kode Role:{' '}
                              {[
                                sheet.extractedMeta?.mulCode && `MUL ${sheet.extractedMeta.mulCode}`,
                                sheet.extractedMeta?.tlCode && `TL ${sheet.extractedMeta.tlCode}`,
                                sheet.extractedMeta?.staffCode && `Staff ${sheet.extractedMeta.staffCode}`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                          {sheet.hasGroupedBlankCells && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Sel Merge/Kelompok
                            </span>
                          )}
                          {sheet.detectedDurationInHours && (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                              Durasi dalam Jam
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {sheet.rawRows.length} baris data · Header baris #{sheet.headerRowIndex + 1}
                          {sheet.extractedMeta?.uraianJabatan
                            ? ` · ${sheet.extractedMeta.uraianJabatan}`
                            : ''}
                        </p>
                      </div>
                      <select
                        value={role}
                        onChange={(e) =>
                          setSheetRoles((prev) => ({
                            ...prev,
                            [sheet.sheetName]: e.target.value as WlaSheetRole,
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-300 dark:border-slate-700 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1]"
                      >
                        <option value="rekap_aktivitas">Impor ke REKAP AKTIVITAS (Master WLA)</option>
                        <option value="simulasi">Impor ke SIMULASI Waktu Kerja Efektif</option>
                        <option value="analisa_resiko">Impor ke Analisa Resiko Beban Kerja</option>
                        <option value="ignore">Lewati Sheet Ini</option>
                      </select>
                    </div>

                    {role === 'rekap_aktivitas' && (
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white dark:bg-[#0E1A2E]">
                        {ACTIVITY_FIELD_LABELS.map((f) => (
                          <div key={f.key}>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              {f.label} {f.required ? '*' : ''}
                            </label>
                            <select
                              value={activityMappings[sheet.sheetName]?.[f.key] ?? ''}
                              onChange={(e) => {
                                const val =
                                  e.target.value === '' ? undefined : Number(e.target.value);
                                setActivityMappings((prev) => ({
                                  ...prev,
                                  [sheet.sheetName]: {
                                    ...prev[sheet.sheetName],
                                    [f.key]: val,
                                  },
                                }));
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
                            >
                              <option value="">-- Tidak Dipetakan --</option>
                              {sheet.headers.map((h, idx) => (
                                <option key={idx} value={idx}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}

                    {role === 'analisa_resiko' && (
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white dark:bg-[#0E1A2E]">
                        {RISK_FIELD_LABELS.map((f) => (
                          <div key={f.key}>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              {f.label} {f.required ? '*' : ''}
                            </label>
                            <select
                              value={riskMappings[sheet.sheetName]?.[f.key] ?? ''}
                              onChange={(e) => {
                                const val =
                                  e.target.value === '' ? undefined : Number(e.target.value);
                                setRiskMappings((prev) => ({
                                  ...prev,
                                  [sheet.sheetName]: {
                                    ...prev[sheet.sheetName],
                                    [f.key]: val,
                                  },
                                }));
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
                            >
                              <option value="">-- Tidak Dipetakan --</option>
                              {sheet.headers.map((h, idx) => (
                                <option key={idx} value={idx}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}

                    {role === 'simulasi' && (
                      <div className="p-4 bg-white dark:bg-[#0E1A2E] text-xs text-slate-600 dark:text-slate-300">
                        {sheet.extractedSimulasi ? (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {Object.entries(sheet.extractedSimulasi).map(([k, v]) => (
                              <div
                                key={k}
                                className="p-2 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-800"
                              >
                                <p className="text-[10px] font-bold uppercase text-slate-400">{k}</p>
                                <p className="text-xs font-extrabold text-[#173B65] dark:text-white tabular-nums">
                                  {String(v)}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-amber-600">
                            Parameter numerik SIMULASI tidak terdeteksi otomatis pada sheet ini.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {step === 'preview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Aktivitas Baru
                  </p>
                  <p className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {validationPreview.actCreateCount}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 border border-[#72C8F1]/40">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC] dark:text-[#72C8F1]">
                    Update Existing
                  </p>
                  <p className="text-xl font-extrabold text-[#173B65] dark:text-white tabular-nums">
                    {validationPreview.actUpdateCount}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Dilewati (Skip)
                  </p>
                  <p className="text-xl font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                    {validationPreview.actSkipCount}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                  <p className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                    Baris Risiko
                  </p>
                  <p className="text-xl font-extrabold text-indigo-800 dark:text-indigo-200 tabular-nums">
                    {validationPreview.riskValidCount}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                  <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                    Peringatan
                  </p>
                  <p className="text-xl font-extrabold text-amber-700 dark:text-amber-200 tabular-nums">
                    {validationPreview.actWarningCount}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800">
                  <p className="text-[10px] font-bold uppercase text-red-700 dark:text-red-300">
                    Gagal Validasi
                  </p>
                  <p className="text-xl font-extrabold text-red-700 dark:text-red-300 tabular-nums">
                    {validationPreview.totalErrors}
                  </p>
                </div>
              </div>

              {(validationPreview.totalErrors > 0 || validationPreview.actWarningCount > 0) && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <span>
                    Ditemukan <strong>{validationPreview.totalErrors} error</strong> dan{' '}
                    <strong>{validationPreview.actWarningCount} peringatan struktur</strong> pada baris impor.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadWlaImportErrorReport(
                        validationPreview.activityRows,
                        validationPreview.riskRows,
                        fileName || 'WLA'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-bold"
                  >
                    <Download size={13} />
                    Download Error Report
                  </button>
                </div>
              )}

              {validationPreview.activityRows.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#11223B] text-xs font-bold text-[#173B65] dark:text-slate-100">
                    Preview REKAP AKTIVITAS ({validationPreview.activityRows.length} baris)
                  </div>
                  <div className="overflow-x-auto max-h-60">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800/70 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Baris</th>
                          <th className="px-3 py-2">Unit / Lokasi</th>
                          <th className="px-3 py-2">Bidang / Jabatan</th>
                          <th className="px-3 py-2">Aktivitas</th>
                          <th className="px-3 py-2 text-right">Frek</th>
                          <th className="px-3 py-2 text-right">Mnt</th>
                          <th className="px-3 py-2 text-right">Pers</th>
                          <th className="px-3 py-2 text-right">Workhour</th>
                          <th className="px-3 py-2">Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {validationPreview.activityRows.slice(0, 60).map((r) => (
                          <tr key={r.rowNumber}>
                            <td className="px-3 py-2 tabular-nums text-slate-400">#{r.rowNumber}</td>
                            <td className="px-3 py-2">
                              <p className="font-semibold text-[#173B65] dark:text-slate-100">{r.unitKerja}</p>
                              <p className="text-[10px] text-slate-400">{r.lokasiPembangkit || '-'}</p>
                            </td>
                            <td className="px-3 py-2">
                              <p className="font-bold text-[#173B65] dark:text-slate-100">{r.namaJabatan || '-'}</p>
                              <p className="text-[10px] text-slate-400">{r.bidang}</p>
                            </td>
                            <td className="px-3 py-2 max-w-[240px] truncate">{r.namaAktivitas || '-'}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{r.frekuensiPerTahun}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{r.waktuMenit}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{r.jumlahPersonelDibutuhkan}</td>
                            <td className="px-3 py-2 text-right font-extrabold tabular-nums">
                              {r.totalWorkhourMenit.toLocaleString('id-ID')}
                            </td>
                            <td className="px-3 py-2">
                              {r.action === 'error' ? (
                                <span className="text-red-600 font-semibold">
                                  {r.errors.join(' ')}
                                </span>
                              ) : r.action === 'skip' ? (
                                <span className="text-slate-500 font-semibold">Dilewati</span>
                              ) : r.action === 'update' ? (
                                <span className="text-[#0072BC] font-bold">
                                  Update Existing{r.warnings.length > 0 ? ` (${r.warnings.length} warn)` : ''}
                                </span>
                              ) : (
                                <span className="text-emerald-600 font-bold">
                                  Siap Tambah{r.warnings.length > 0 ? ` (${r.warnings.length} warn)` : ''}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {validationPreview.riskRows.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#11223B] text-xs font-bold text-[#173B65] dark:text-slate-100">
                    Preview Analisa Resiko ({validationPreview.riskRows.length} baris)
                  </div>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800/70 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Baris</th>
                          <th className="px-3 py-2">Unit</th>
                          <th className="px-3 py-2">Jabatan</th>
                          <th className="px-3 py-2">Risiko Beban Kerja</th>
                          <th className="px-3 py-2 text-right">Skor</th>
                          <th className="px-3 py-2">Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {validationPreview.riskRows.slice(0, 40).map((r) => (
                          <tr key={r.rowNumber}>
                            <td className="px-3 py-2 tabular-nums text-slate-400">#{r.rowNumber}</td>
                            <td className="px-3 py-2">{r.unitKerja}</td>
                            <td className="px-3 py-2 font-bold">{r.namaJabatan}</td>
                            <td className="px-3 py-2 max-w-[260px] truncate">{r.risikoBebanKerja}</td>
                            <td className="px-3 py-2 text-right font-extrabold tabular-nums">{r.riskScore}</td>
                            <td className="px-3 py-2">
                              {r.action === 'error' ? (
                                <span className="text-red-600 font-semibold">{r.errors.join(' ')}</span>
                              ) : (
                                <span className="text-emerald-600 font-bold">Siap Impor</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 'done' && result && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 size={28} />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-[#173B65] dark:text-slate-100">
                  Impor Excel Work Load Analysis Selesai
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  File <strong>{fileName}</strong> telah diproses ke kajian WLA dan tercatat pada Audit Trail WLA.
                  {result.deletedActivities > 0
                    ? ` (${result.deletedActivities} data lama diganti dengan isi file terbaru.)`
                    : ''}
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto pt-2">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">Aktivitas Baru</p>
                  <p className="text-lg font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {result.createdActivities}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC]">Diperbarui</p>
                  <p className="text-lg font-extrabold text-[#173B65] dark:text-white tabular-nums">
                    {result.updatedActivities}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40">
                  <p className="text-[10px] font-bold uppercase text-indigo-700">Risiko Ditambah</p>
                  <p className="text-lg font-extrabold text-indigo-800 dark:text-indigo-200 tabular-nums">
                    {result.createdRisks}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                  <p className="text-[10px] font-bold uppercase text-amber-700">Gagal Validasi</p>
                  <p className="text-lg font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
                    {result.skippedErrors}
                  </p>
                </div>
              </div>
              {result.skippedErrors > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadWlaImportErrorReport(
                      validationPreview.activityRows,
                      validationPreview.riskRows,
                      fileName || 'WLA'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                >
                  <Download size={14} />
                  Download Error Report (.xlsx)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]/60">
          <div>
            {step !== 'upload' && step !== 'done' && (
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#173B65]"
              >
                <RotateCcw size={13} />
                Pilih File Lain
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {step === 'map' && (
              <>
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={() => setStep('preview')}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                >
                  Validasi &amp; Preview ({validationPreview.totalValid} item)
                </button>
              </>
            )}
            {step === 'preview' && (
              <>
                <button
                  type="button"
                  onClick={() => setStep('map')}
                  disabled={committing}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Ubah Pemetaan
                </button>
                <button
                  type="button"
                  onClick={handleExecuteImport}
                  disabled={committing || validationPreview.totalValid === 0}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {committing ? <Loader2 size={14} className="animate-spin" /> : <AlertTriangle size={14} />}
                  Import Data ke Kajian WLA
                </button>
              </>
            )}
            {step === 'done' && (
              <button
                type="button"
                onClick={() => {
                  resetAll();
                  onClose();
                }}
                className="px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
              >
                Selesai
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default WlaExcelImportModal;
