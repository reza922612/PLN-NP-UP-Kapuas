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
  Sparkles,
} from 'lucide-react';
import {
  FtkFormationRecord,
  FtkWorkforceScenario,
  SppdUnitWork,
} from '../../types';
import { FTK_UNITS } from '../../data/ftkConstants';
import {
  downloadFtkExcelTemplate,
  FtkMasterColumnField,
  FtkPlanColumnField,
  FtkSheetRole,
  ParsedWorkbookSheet,
  parseFtkWorkbookFile,
  ValidatedMasterImportRow,
  ValidatedPlanImportRow,
  validateMasterImportRows,
  validatePlanningImportRows,
} from '../../lib/ftkExcelImport';
import { FtkImportCommitResult } from '../../hooks/useFtkPlanning';
import { cn } from '../../lib/utils';

interface FtkExcelImportModalProps {
  open: boolean;
  existingFormations: FtkFormationRecord[];
  scenarios: FtkWorkforceScenario[];
  selectedScenarioId: string;
  onClose: () => void;
  onCommitImport: (params: {
    fileName: string;
    masterRows: ValidatedMasterImportRow[];
    planRows: ValidatedPlanImportRow[];
    scenarioId: string;
  }) => Promise<FtkImportCommitResult>;
}

const MASTER_FIELD_LABELS: { key: FtkMasterColumnField; label: string; required?: boolean }[] = [
  { key: 'unitKerja', label: 'Unit Kerja' },
  { key: 'bidang', label: 'Bidang' },
  { key: 'subBidang', label: 'Subbidang' },
  { key: 'namaJabatan', label: 'Formasi Jabatan', required: true },
  { key: 'jenjangJabatan', label: 'Jenjang Jabatan' },
  { key: 'positionGrade', label: 'Position Grade' },
  { key: 'ftkIdeal', label: 'FTK Ideal' },
  { key: 'eksistingManual', label: 'FTK Pegawai Eksisting (Opsional)' },
  { key: 'keterangan', label: 'Keterangan' },
];

const PLAN_FIELD_LABELS: { key: FtkPlanColumnField; label: string; required?: boolean }[] = [
  { key: 'unitKerja', label: 'Unit Kerja' },
  { key: 'bidang', label: 'Bidang' },
  { key: 'namaJabatan', label: 'Formasi Jabatan', required: true },
  { key: 'rencanaPemenuhan', label: 'Rencana Pemenuhan (Qty)', required: true },
  { key: 'jenisPemenuhan', label: 'Jenis Pemenuhan' },
  { key: 'targetTahun', label: 'Target Tahun' },
  { key: 'targetPeriode', label: 'Periode / Gelombang' },
  { key: 'statusUsulan', label: 'Status Usulan' },
  { key: 'kandidatNama', label: 'Kandidat / Pengganti' },
  { key: 'catatan', label: 'Catatan' },
];

const FtkExcelImportModal: React.FC<FtkExcelImportModalProps> = ({
  open,
  existingFormations,
  scenarios,
  selectedScenarioId,
  onClose,
  onCommitImport,
}) => {
  const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'done'>('upload');
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<ParsedWorkbookSheet[]>([]);
  const [sheetRoles, setSheetRoles] = useState<Record<string, FtkSheetRole>>({});
  const [useNewStoSmartParser, setUseNewStoSmartParser] = useState<Record<string, boolean>>({});
  const [masterMappings, setMasterMappings] = useState<
    Record<string, Partial<Record<FtkMasterColumnField, number>>>
  >({});
  const [planMappings, setPlanMappings] = useState<
    Record<string, Partial<Record<FtkPlanColumnField, number>>>
  >({});
  const [defaultUnit, setDefaultUnit] = useState<SppdUnitWork>('UP Kapuas');
  const [applyManualEksisting, setApplyManualEksisting] = useState(false);
  const [targetScenarioId, setTargetScenarioId] = useState(selectedScenarioId);
  const [parsing, setParsing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [parseError, setParseError] = useState('');
  const [result, setResult] = useState<FtkImportCommitResult | null>(null);

  useEffect(() => {
    if (open && selectedScenarioId) {
      setTargetScenarioId(selectedScenarioId);
    }
  }, [open, selectedScenarioId]);

  const resetAll = () => {
    setStep('upload');
    setFileName('');
    setSheets([]);
    setSheetRoles({});
    setUseNewStoSmartParser({});
    setMasterMappings({});
    setPlanMappings({});
    setParseError('');
    setResult(null);
    setApplyManualEksisting(false);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setParsing(true);
    setParseError('');
    try {
      const parsed = await parseFtkWorkbookFile(file);
      if (parsed.length === 0) {
        setParseError('File Excel tidak memiliki sheet yang dapat dibaca.');
        return;
      }
      setFileName(file.name);
      setSheets(parsed);
      const roles: Record<string, FtkSheetRole> = {};
      const smartMap: Record<string, boolean> = {};
      const mMap: Record<string, Partial<Record<FtkMasterColumnField, number>>> = {};
      const pMap: Record<string, Partial<Record<FtkPlanColumnField, number>>> = {};
      let hasNewStoEksisting = false;

      parsed.forEach((s) => {
        roles[s.sheetName] = s.suggestedRole;
        smartMap[s.sheetName] = s.isNewStoLayout;
        mMap[s.sheetName] = s.masterMapping;
        pMap[s.sheetName] = s.planningMapping;
        if (
          s.isNewStoLayout &&
          s.newStoEntries.some((entry) => entry.eksistingRaw !== '')
        ) {
          hasNewStoEksisting = true;
        }
      });

      setSheetRoles(roles);
      setUseNewStoSmartParser(smartMap);
      setMasterMappings(mMap);
      setPlanMappings(pMap);
      setApplyManualEksisting(hasNewStoEksisting);
      setStep('map');
    } catch (err: any) {
      setParseError(err?.message || 'Gagal membaca workbook Excel.');
    } finally {
      setParsing(false);
    }
  };

  const validationPreview = useMemo(() => {
    const masterRows: ValidatedMasterImportRow[] = [];
    const planRows: ValidatedPlanImportRow[] = [];

    sheets.forEach((sheet) => {
      const role = sheetRoles[sheet.sheetName] || 'ignore';
      if (role === 'master' || role === 'eksisting') {
        const rows = validateMasterImportRows({
          sheet,
          mapping: masterMappings[sheet.sheetName] || {},
          mode: role,
          existingFormations,
          defaultUnit,
          applyManualEksisting,
          useNewStoSmartParser: useNewStoSmartParser[sheet.sheetName] ?? sheet.isNewStoLayout,
        });
        masterRows.push(...rows);
      } else if (role === 'planning') {
        const rows = validatePlanningImportRows({
          sheet,
          mapping: planMappings[sheet.sheetName] || {},
          existingFormations,
        });
        planRows.push(...rows);
      }
    });

    const masterCreateCount = masterRows.filter((r) => r.action === 'create').length;
    const masterUpdateCount = masterRows.filter((r) => r.action === 'update').length;
    const masterErrorCount = masterRows.filter((r) => r.action === 'error').length;
    const planValidCount = planRows.filter((r) => r.action === 'create').length;
    const planErrorCount = planRows.filter((r) => r.action === 'error').length;

    return {
      masterRows,
      planRows,
      masterCreateCount,
      masterUpdateCount,
      masterErrorCount,
      planValidCount,
      planErrorCount,
      totalValid: masterCreateCount + masterUpdateCount + planValidCount,
      totalErrors: masterErrorCount + planErrorCount,
    };
  }, [
    sheets,
    sheetRoles,
    masterMappings,
    planMappings,
    existingFormations,
    defaultUnit,
    applyManualEksisting,
    useNewStoSmartParser,
  ]);

  if (!open) return null;

  const handleExecuteImport = async () => {
    setCommitting(true);
    try {
      const res = await onCommitImport({
        fileName: fileName || 'FTK Ideal SIMAP.xlsx',
        masterRows: validationPreview.masterRows,
        planRows: validationPreview.planRows,
        scenarioId: targetScenarioId,
      });
      setResult(res);
      setStep('done');
    } catch (err: any) {
      setParseError(err?.message || 'Gagal menyimpan data impor.');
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
                Impor Workbook Excel FTK Ideal (SIMAP)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mendukung format standar &amp; format multi-unit NEW STO (.xlsx, .xls, .csv) dengan validasi otomatis.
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
            { id: 'upload', label: '1. Unggah File' },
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
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40">
                <div>
                  <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                    Butuh format acuan standar Excel FTK Ideal NEW STO?
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Unduh template resmi berisi formasi NEW STO 5 unit (UP Kapuas &amp; 4 Unit Layanan) serta sheet Perencanaan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadFtkExcelTemplate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-[#0072BC]/30 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#EAF6FC]"
                >
                  <Download size={14} />
                  Unduh Template Excel
                </button>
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
                    {parsing ? 'Membaca workbook Excel...' : 'Klik atau tarik file FTK Ideal NEW STO (.xlsx, .xls, .csv) ke sini'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mendukung file rekap NEW STO multi-unit (UPDK + ULPLTD/G) maupun file Excel daftar formasi biasa.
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F8FBFD] dark:bg-[#11223B]/60 border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Unit Default (Jika Kolom Unit Kosong)
                  </label>
                  <select
                    value={defaultUnit}
                    onChange={(e) => setDefaultUnit(e.target.value as SppdUnitWork)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                  >
                    {FTK_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Skenario Tujuan (Untuk Sheet Rencana)
                  </label>
                  <select
                    value={targetScenarioId}
                    onChange={(e) => setTargetScenarioId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                  >
                    {scenarios.map((s) => (
                      <option key={s.scenarioId} value={s.scenarioId}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyManualEksisting}
                      onChange={(e) => setApplyManualEksisting(e.target.checked)}
                      className="rounded border-slate-300 text-[#0072BC]"
                    />
                    Gunakan FTK Pegawai Eksisting dari Excel
                  </label>
                </div>
              </div>

              {sheets.map((sheet) => {
                const role = sheetRoles[sheet.sheetName] || 'ignore';
                const smartEnabled =
                  useNewStoSmartParser[sheet.sheetName] ?? sheet.isNewStoLayout;

                return (
                  <div
                    key={sheet.sheetName}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-slate-50 dark:bg-[#11223B] flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                            Sheet: {sheet.sheetName}
                          </p>
                          {sheet.isNewStoLayout && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              <Sparkles size={11} />
                              Format NEW STO Terdeteksi
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {sheet.isNewStoLayout && smartEnabled
                            ? `${sheet.newStoEntries.length} formasi jabatan terdeteksi lintas ${sheet.newStoUnitsDetected.length || 1} unit kerja (${sheet.newStoUnitsDetected.join(', ')})`
                            : `${sheet.rawRows.length} baris data terdeteksi · Header baris #${sheet.headerRowIndex + 1}`}
                        </p>
                      </div>
                      <select
                        value={role}
                        onChange={(e) =>
                          setSheetRoles((prev) => ({
                            ...prev,
                            [sheet.sheetName]: e.target.value as FtkSheetRole,
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-300 dark:border-slate-700 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1]"
                      >
                        <option value="master">Impor ke Master FTK Ideal</option>
                        <option value="eksisting">Impor sbg Kajian FTK Eksisting</option>
                        <option value="planning">Impor ke Perencanaan Kebutuhan</option>
                        <option value="ignore">Lewati Sheet Ini</option>
                      </select>
                    </div>

                    {(role === 'master' || role === 'eksisting') && sheet.isNewStoLayout && (
                      <div className="px-4 py-3 bg-emerald-50/70 dark:bg-emerald-950/20 border-b border-emerald-100 dark:border-emerald-900/40 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-emerald-800 dark:text-emerald-200 font-medium">
                          {smartEnabled
                            ? 'Mode Cerdas NEW STO aktif: menggabungkan kolom Formasi Jabatan, mendeteksi pergantian unit kerja (UPDK & ULPLTD/G), menyusun Bidang & Subbidang, serta melewati baris TOTAL/GAP.'
                            : 'Mode pemetaan manual kolom aktif.'}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setUseNewStoSmartParser((prev) => ({
                              ...prev,
                              [sheet.sheetName]: !smartEnabled,
                            }))
                          }
                          className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                        >
                          {smartEnabled ? 'Ubah ke Pemetaan Kolom Manual' : 'Gunakan Mode Cerdas NEW STO'}
                        </button>
                      </div>
                    )}

                    {(role === 'master' || role === 'eksisting') && !smartEnabled && (
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white dark:bg-[#0E1A2E]">
                        {MASTER_FIELD_LABELS.map((f) => (
                          <div key={f.key}>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              {f.label} {f.required ? '*' : ''}
                            </label>
                            <select
                              value={masterMappings[sheet.sheetName]?.[f.key] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? undefined : Number(e.target.value);
                                setMasterMappings((prev) => ({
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

                    {role === 'planning' && (
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white dark:bg-[#0E1A2E]">
                        {PLAN_FIELD_LABELS.map((f) => (
                          <div key={f.key}>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              {f.label} {f.required ? '*' : ''}
                            </label>
                            <select
                              value={planMappings[sheet.sheetName]?.[f.key] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? undefined : Number(e.target.value);
                                setPlanMappings((prev) => ({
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
                  </div>
                );
              })}
            </div>
          )}

          {step === 'preview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Formasi Baru
                  </p>
                  <p className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {validationPreview.masterCreateCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 border border-[#72C8F1]/40">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC] dark:text-[#72C8F1]">
                    Formasi Diperbarui
                  </p>
                  <p className="text-xl font-extrabold text-[#173B65] dark:text-white tabular-nums">
                    {validationPreview.masterUpdateCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                  <p className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                    Rencana Pemenuhan
                  </p>
                  <p className="text-xl font-extrabold text-indigo-800 dark:text-indigo-200 tabular-nums">
                    {validationPreview.planValidCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800">
                  <p className="text-[10px] font-bold uppercase text-red-700 dark:text-red-300">
                    Baris Gagal Validasi
                  </p>
                  <p className="text-xl font-extrabold text-red-700 dark:text-red-300 tabular-nums">
                    {validationPreview.totalErrors}
                  </p>
                </div>
              </div>

              {validationPreview.masterRows.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#11223B] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                      Preview Master FTK Ideal ({validationPreview.masterRows.length} formasi)
                    </span>
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyManualEksisting}
                        onChange={(e) => setApplyManualEksisting(e.target.checked)}
                        className="rounded border-slate-300 text-[#0072BC]"
                      />
                      Sertakan FTK Pegawai Eksisting dari File
                    </label>
                  </div>
                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800/70 text-[10px] uppercase text-slate-500 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">No</th>
                          <th className="px-3 py-2">Unit</th>
                          <th className="px-3 py-2">Bidang / Subbidang</th>
                          <th className="px-3 py-2">Formasi Jabatan</th>
                          <th className="px-3 py-2">Jenjang</th>
                          <th className="px-3 py-2">Grade</th>
                          <th className="px-3 py-2 text-right">Ideal</th>
                          <th className="px-3 py-2 text-right">Eksisting</th>
                          <th className="px-3 py-2">Pegawai / Catatan</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {validationPreview.masterRows.slice(0, 150).map((r) => (
                          <tr key={`${r.rowNumber}-${r.dedupeKey}`}>
                            <td className="px-3 py-2 tabular-nums text-slate-500 font-semibold">
                              {r.stoNo || `#${r.rowNumber}`}
                            </td>
                            <td className="px-3 py-2 font-semibold whitespace-nowrap">{r.unitKerja}</td>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-700 dark:text-slate-200">{r.bidang}</div>
                              {r.subBidang && r.subBidang !== '-' && (
                                <div className="text-[10px] text-slate-400">{r.subBidang}</div>
                              )}
                            </td>
                            <td className="px-3 py-2 font-bold text-[#173B65] dark:text-slate-100">
                              {r.namaJabatan || '-'}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">{r.jenjangJabatan}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{r.positionGrade}</td>
                            <td className="px-3 py-2 text-right font-extrabold tabular-nums">{r.ftkIdeal}</td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums">
                              {r.useManualEksisting ? r.manualEksisting : <span className="text-slate-400">SIMAP</span>}
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-500 max-w-[200px] truncate" title={r.namaPegawaiSummary || r.keterangan}>
                              {r.namaPegawaiSummary || r.keterangan || '-'}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {r.action === 'error' ? (
                                <span className="text-red-600 dark:text-red-400 font-semibold">
                                  {r.errors.join(' ')}
                                </span>
                              ) : r.action === 'update' ? (
                                <span className="text-[#0072BC] dark:text-[#72C8F1] font-bold">
                                  Perbarui
                                </span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  Baru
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

              {validationPreview.planRows.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#11223B] text-xs font-bold text-[#173B65] dark:text-slate-100">
                    Preview Rencana Pemenuhan ({validationPreview.planRows.length} baris)
                  </div>
                  <div className="overflow-x-auto max-h-52">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800/70 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Baris</th>
                          <th className="px-3 py-2">Unit</th>
                          <th className="px-3 py-2">Jabatan</th>
                          <th className="px-3 py-2">Jenis Pemenuhan</th>
                          <th className="px-3 py-2">Tahun</th>
                          <th className="px-3 py-2 text-right">Qty</th>
                          <th className="px-3 py-2">Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {validationPreview.planRows.slice(0, 80).map((r) => (
                          <tr key={r.rowNumber}>
                            <td className="px-3 py-2 tabular-nums text-slate-400">#{r.rowNumber}</td>
                            <td className="px-3 py-2 font-semibold">{r.unitKerja}</td>
                            <td className="px-3 py-2 font-bold text-[#173B65] dark:text-slate-100">
                              {r.namaJabatan || '-'}
                            </td>
                            <td className="px-3 py-2">{r.jenisPemenuhan}</td>
                            <td className="px-3 py-2 tabular-nums">{r.targetTahun} ({r.targetPeriode})</td>
                            <td className="px-3 py-2 text-right font-extrabold tabular-nums">{r.rencanaPemenuhan}</td>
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
                  Impor Excel FTK Ideal Selesai
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  File <strong>{fileName}</strong> telah diproses tanpa duplikasi dan tercatat dalam Audit Trail.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto pt-2">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">Formasi Baru</p>
                  <p className="text-lg font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {result.createdFormations}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC]">Diperbarui</p>
                  <p className="text-lg font-extrabold text-[#173B65] dark:text-white tabular-nums">
                    {result.updatedFormations}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40">
                  <p className="text-[10px] font-bold uppercase text-indigo-700">Rencana Baru</p>
                  <p className="text-lg font-extrabold text-indigo-800 dark:text-indigo-200 tabular-nums">
                    {result.createdPlans}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                  <p className="text-[10px] font-bold uppercase text-amber-700">Gagal Validasi</p>
                  <p className="text-lg font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
                    {result.skippedErrors}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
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
                  Validasi &amp; Preview ({validationPreview.totalValid} baris)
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
                  Simpan {validationPreview.totalValid} Baris Valid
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

export default FtkExcelImportModal;
