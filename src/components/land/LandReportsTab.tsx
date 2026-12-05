import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Download,
  Upload,
  DatabaseBackup,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import {
  buildLandReportDataset,
  exportLandDatasetToCsv,
  exportLandDatasetToExcel,
  exportLandDatasetToPdf,
  exportLandJsonBackup,
  LAND_REPORT_PRESETS,
  LandJsonBackupPayload,
  LandReportType,
  parseLandJsonBackup,
  printLandDataset,
} from '../../lib/landExport';
import { LandAuditLogEntry, LandDistrict, LandRecord } from '../../types';
import { ConfirmDialog, SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface LandReportsTabProps {
  records: LandRecord[];
  districts: LandDistrict[];
  auditLogs: LandAuditLogEntry[];
  canManage: boolean;
  onRestoreBackup: (
    payload: LandJsonBackupPayload,
    overwriteExisting: boolean
  ) => Promise<{ restoredRecords: number; restoredDistricts: number; skipped: number }>;
}

const LandReportsTab: React.FC<LandReportsTabProps> = ({
  records,
  districts,
  auditLogs,
  canManage,
  onRestoreBackup,
}) => {
  const [selectedReport, setSelectedReport] = useState<LandReportType>('rekap_up');
  const [parsedBackup, setParsedBackup] = useState<LandJsonBackupPayload | null>(null);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const dataset = useMemo(
    () => buildLandReportDataset(selectedReport, records, districts, auditLogs),
    [selectedReport, records, districts, auditLogs]
  );

  const handleBackupFilePick = async (file: File | undefined) => {
    if (!file) return;
    setBackupMsg(null);
    try {
      const text = await file.text();
      const parsed = parseLandJsonBackup(text);
      setParsedBackup(parsed);
    } catch (err: any) {
      setBackupMsg({
        type: 'err',
        text: err?.message || 'File JSON backup tidak dapat dibaca.',
      });
    }
  };

  const confirmRestore = async () => {
    if (!parsedBackup) return;
    setRestoring(true);
    setBackupMsg(null);
    try {
      const res = await onRestoreBackup(parsedBackup, overwriteExisting);
      setBackupMsg({
        type: 'ok',
        text: `Restore selesai: ${res.restoredRecords} data pertanahan dan ${res.restoredDistricts} distrik dipulihkan (${res.skipped} dilewati).`,
      });
      setParsedBackup(null);
    } catch (err: any) {
      setBackupMsg({
        type: 'err',
        text: err?.message || 'Gagal melakukan restore JSON backup.',
      });
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 9 Report Presets */}
      <SectionCard
        title="Pusat Laporan Resmi Data Pertanahan UP Kapuas"
        subtitle="Pilih salah satu dari 9 jenis laporan untuk pratinjau dan ekspor ke Excel, PDF, CSV, atau Cetak"
        icon={FileText}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
          {LAND_REPORT_PRESETS.map((preset, idx) => {
            const active = selectedReport === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSelectedReport(preset.id)}
                className={cn(
                  'p-3.5 rounded-xl border text-left transition-all',
                  active
                    ? 'bg-[#0072BC] border-[#0072BC] text-white shadow-sm'
                    : 'bg-[#F8FBFD] dark:bg-[#0B172A] border-slate-200 dark:border-slate-800 hover:border-[#72C8F1]'
                )}
              >
                <p
                  className={cn(
                    'text-xs font-extrabold',
                    active ? 'text-white' : 'text-[#173B65] dark:text-slate-100'
                  )}
                >
                  {idx + 1}. {preset.title}
                </p>
                <p
                  className={cn(
                    'text-[11px] mt-1 line-clamp-2',
                    active ? 'text-white/80' : 'text-slate-400'
                  )}
                >
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Selected Report Preview & Export Bar */}
        <div className="p-4 rounded-xl bg-[#F8FBFD] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                {dataset.title}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {dataset.subtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => exportLandDatasetToExcel(dataset, `SIMAP_${selectedReport}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                <FileSpreadsheet size={14} />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                onClick={() => exportLandDatasetToPdf(dataset, `SIMAP_${selectedReport}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                <FileText size={14} />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => exportLandDatasetToCsv(dataset, `SIMAP_${selectedReport}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200"
              >
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => printLandDataset(dataset)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
              >
                <Printer size={14} />
                <span>Cetak</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0E1A2E] max-h-96">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-left text-[10.5px] uppercase text-slate-500">
                <tr>
                  {dataset.columns.map((col) => (
                    <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dataset.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={dataset.columns.length}
                      className="py-8 text-center text-slate-400"
                    >
                      Tidak ada data untuk laporan ini.
                    </td>
                  </tr>
                ) : (
                  dataset.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 px-3 text-[#173B65] dark:text-slate-200">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>

      {/* JSON Backup & Restore */}
      <SectionCard
        title="Backup & Restore Data Pertanahan (JSON)"
        subtitle="Cadangkan seluruh data pertanahan beserta histori dokumen dan master distrik dalam format JSON"
        icon={DatabaseBackup}
      >
        {backupMsg && (
          <div
            className={cn(
              'mb-4 p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2',
              backupMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-800 dark:text-red-300'
            )}
          >
            {backupMsg.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span>{backupMsg.text}</span>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <p>
              Total arsip siap dicadangkan: <strong>{records.length}</strong> data pertanahan &amp;{' '}
              <strong>{districts.length}</strong> distrik.
            </p>
            <p className="text-[11px] text-slate-400">
              File backup tidak mengubah data berjalan hingga Anda menjalankan Restore.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => exportLandJsonBackup(records, districts)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
            >
              <Download size={14} />
              <span>Download JSON Backup</span>
            </button>

            {canManage && (
              <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 text-xs font-bold cursor-pointer hover:brightness-95">
                <Upload size={14} />
                <span>Restore dari File JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    handleBackupFilePick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
        </div>
      </SectionCard>

      <ConfirmDialog
        open={Boolean(parsedBackup)}
        variant="info"
        title="Konfirmasi Restore Backup JSON"
        description={
          <div className="space-y-3">
            <p>
              File backup bertanggal{' '}
              <strong>{parsedBackup?.exportedAt?.slice(0, 10)}</strong> berisi{' '}
              <strong>{parsedBackup?.records.length || 0}</strong> data pertanahan dan{' '}
              <strong>{parsedBackup?.districts?.length || 0}</strong> master distrik.
            </p>
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
              <input
                type="checkbox"
                checked={overwriteExisting}
                onChange={(e) => setOverwriteExisting(e.target.checked)}
              />
              <span className="text-xs font-semibold text-[#173B65] dark:text-slate-200">
                Timpa data yang sudah ada dengan ID yang sama (jika tidak dicentang, hanya menambah data baru)
              </span>
            </label>
          </div>
        }
        confirmLabel={restoring ? 'Memulihkan...' : 'Ya, Jalankan Restore'}
        loading={restoring}
        onConfirm={confirmRestore}
        onCancel={() => setParsedBackup(null)}
      />
    </div>
  );
};

export default LandReportsTab;
