import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Info,
  FileSpreadsheet,
  FileText,
  Printer,
  ClipboardCheck,
  ArrowUpRight,
} from 'lucide-react';
import { FTK_REPORT_PRESETS, FtkReportPresetId } from '../../data/ftkConstants';
import { FtkWorkspaceEvaluation } from '../../lib/ftkEngine';
import {
  buildFtkReportDocument,
  exportFtkReportToExcel,
  exportFtkReportToPdf,
  printFtkReportDocument,
} from '../../lib/ftkExport';
import { SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface FtkAnalysisReportTabProps {
  evaluation: FtkWorkspaceEvaluation;
  scenarioName: string;
}

const INSIGHT_STYLES = {
  red: {
    wrap: 'bg-red-50/90 dark:bg-red-950/35 border-red-200 dark:border-red-800/70',
    badge: 'bg-red-600 text-white',
    title: 'text-red-800 dark:text-red-200',
    icon: AlertTriangle,
    iconColor: 'text-red-600 dark:text-red-400',
  },
  green: {
    wrap: 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70',
    badge: 'bg-emerald-600 text-white',
    title: 'text-emerald-800 dark:text-emerald-200',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  yellow: {
    wrap: 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/70',
    badge: 'bg-amber-500 text-white',
    title: 'text-amber-800 dark:text-amber-200',
    icon: Info,
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  blue: {
    wrap: 'bg-[#EAF6FC]/90 dark:bg-[#0072BC]/20 border-[#72C8F1]/60 dark:border-[#0072BC]/60',
    badge: 'bg-[#0072BC] text-white',
    title: 'text-[#173B65] dark:text-[#72C8F1]',
    icon: TrendingUp,
    iconColor: 'text-[#0072BC] dark:text-[#72C8F1]',
  },
};

const FtkAnalysisReportTab: React.FC<FtkAnalysisReportTabProps> = ({
  evaluation,
  scenarioName,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<FtkReportPresetId>('ftk-up-kapuas');

  const reportDoc = useMemo(
    () => buildFtkReportDocument(selectedPreset, evaluation, scenarioName),
    [selectedPreset, evaluation, scenarioName]
  );

  return (
    <div className="space-y-6">
      {/* Section 1: Analisis Kebutuhan SDM (Auto Color-Coded Insights) */}
      <SectionCard
        title="Analisis Kebutuhan SDM & Rekomendasi Otomatis"
        subtitle="Indikator warna strategis: Merah (Kekurangan Kritis), Hijau (Terpenuhi), Kuning (Redistribusi / Perhatian), Biru (Proyeksi 2026–2027)"
        icon={ClipboardCheck}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {evaluation.insights.map((ins) => {
            const st = INSIGHT_STYLES[ins.severity];
            const Icon = st.icon;
            return (
              <div
                key={ins.id}
                className={cn(
                  'p-4 rounded-xl border flex items-start gap-3.5 transition-all',
                  st.wrap
                )}
              >
                <div className={cn('mt-0.5 shrink-0', st.iconColor)}>
                  <Icon size={18} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className={cn('text-xs font-extrabold', st.title)}>{ins.title}</h4>
                    {ins.metric && (
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums',
                          st.badge
                        )}
                      >
                        {ins.metric}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {ins.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Highlight Lists */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="rounded-xl border border-red-200/80 dark:border-red-900/50 p-4 bg-red-50/40 dark:bg-red-950/20">
            <h5 className="text-xs font-extrabold text-red-700 dark:text-red-300 mb-2.5 flex items-center justify-between">
              <span>Top Formasi Kekurangan Pegawai</span>
              <span className="tabular-nums">{evaluation.topShortages.length}</span>
            </h5>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {evaluation.topShortages.slice(0, 6).map((ev) => (
                <div
                  key={ev.formation.formationId}
                  className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#0E1A2E] p-2 rounded-lg border border-red-100 dark:border-red-900/40"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {ev.formation.namaJabatan}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {ev.formation.unitKerja} · Ideal {ev.formation.ftkIdeal} / Eks {ev.effectiveEksisting}
                    </p>
                  </div>
                  <span className="font-extrabold text-red-600 tabular-nums shrink-0">
                    -{ev.gap}
                  </span>
                </div>
              ))}
              {evaluation.topShortages.length === 0 && (
                <p className="text-[11px] text-slate-400">Tidak ada formasi kekurangan.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 p-4 bg-emerald-50/40 dark:bg-emerald-950/20">
            <h5 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 mb-2.5 flex items-center justify-between">
              <span>Formasi Terpenuhi (100%)</span>
              <span className="tabular-nums">{evaluation.fulfilledFormations.length}</span>
            </h5>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {evaluation.fulfilledFormations.slice(0, 6).map((ev) => (
                <div
                  key={ev.formation.formationId}
                  className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#0E1A2E] p-2 rounded-lg border border-emerald-100 dark:border-emerald-900/40"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {ev.formation.namaJabatan}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {ev.formation.unitKerja}
                    </p>
                  </div>
                  <span className="font-extrabold text-emerald-600 tabular-nums shrink-0">
                    {ev.effectiveEksisting}/{ev.formation.ftkIdeal}
                  </span>
                </div>
              ))}
              {evaluation.fulfilledFormations.length === 0 && (
                <p className="text-[11px] text-slate-400">Belum ada formasi terpenuhi penuh.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 p-4 bg-amber-50/40 dark:bg-amber-950/20">
            <h5 className="text-xs font-extrabold text-amber-700 dark:text-amber-300 mb-2.5 flex items-center justify-between">
              <span>Formasi Kelebihan (Surplus)</span>
              <span className="tabular-nums">{evaluation.surplusFormations.length}</span>
            </h5>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {evaluation.surplusFormations.slice(0, 6).map((ev) => (
                <div
                  key={ev.formation.formationId}
                  className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#0E1A2E] p-2 rounded-lg border border-amber-100 dark:border-amber-900/40"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {ev.formation.namaJabatan}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {ev.formation.unitKerja} · Ideal {ev.formation.ftkIdeal} / Eks {ev.effectiveEksisting}
                    </p>
                  </div>
                  <span className="font-extrabold text-amber-600 tabular-nums shrink-0">
                    +{Math.abs(ev.gap)}
                  </span>
                </div>
              ))}
              {evaluation.surplusFormations.length === 0 && (
                <p className="text-[11px] text-slate-400">Tidak ada formasi kelebihan pegawai.</p>
              )}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Section 2: 8-Preset Report Generator (Excel, PDF, Print) */}
      <SectionCard
        title="Pusat Laporan & Ekspor Dokumen FTK Ideal"
        subtitle="Pilih salah satu dari 8 format laporan resmi untuk meninjau, mengunduh Excel/PDF, atau mencetak langsung"
        icon={FileText}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportFtkReportToExcel(reportDoc)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              <FileSpreadsheet size={14} />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => exportFtkReportToPdf(reportDoc)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
            >
              <FileText size={14} />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => printFtkReportDocument(reportDoc)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#173B65] dark:text-slate-100 text-xs font-bold"
            >
              <Printer size={14} />
              Cetak
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* 8 Report Presets Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FTK_REPORT_PRESETS.map((preset) => {
              const active = preset.id === selectedPreset;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedPreset(preset.id)}
                  className={cn(
                    'p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2',
                    active
                      ? 'bg-[#EAF6FC]/80 dark:bg-[#0072BC]/20 border-[#0072BC] dark:border-[#72C8F1] shadow-xs'
                      : 'bg-[#F8FBFD] dark:bg-[#091426] border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      {preset.badge}
                    </span>
                    <ArrowUpRight
                      size={14}
                      className={active ? 'text-[#0072BC]' : 'text-slate-300'}
                    />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 leading-snug">
                      {preset.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {preset.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Document Preview */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 bg-[#173B65] text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-[#72C8F1] font-bold">
                  Preview Dokumen Laporan
                </p>
                <h4 className="text-sm font-extrabold">{reportDoc.title}</h4>
              </div>
              <div className="text-right text-[11px] text-white/80">
                <p>Cakupan: {reportDoc.unitScopeLabel}</p>
                <p>Skenario: {reportDoc.scenarioName}</p>
              </div>
            </div>

            <div className="p-4 bg-[#F8FBFD] dark:bg-[#091426] grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-200 dark:border-slate-800">
              {reportDoc.kpis.slice(0, 4).map((k) => (
                <div
                  key={k.label}
                  className="p-2.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800"
                >
                  <p className="text-[10px] font-bold uppercase text-slate-400">{k.label}</p>
                  <p className="text-sm font-extrabold text-[#173B65] dark:text-white tabular-nums">
                    {k.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#11223B] text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                  <tr>
                    {reportDoc.columns.map((col, idx) => (
                      <th key={idx} className="px-3.5 py-2.5 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reportDoc.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={reportDoc.columns.length}
                        className="py-10 text-center text-slate-400"
                      >
                        Tidak ada baris data pada cakupan laporan ini.
                      </td>
                    </tr>
                  ) : (
                    reportDoc.rows.slice(0, 50).map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {reportDoc.rows.length > 50 && (
              <div className="px-4 py-2 bg-slate-50 dark:bg-[#11223B] border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                Preview menampilkan 50 dari {reportDoc.rows.length} baris. Export Excel / PDF / Cetak menyertakan seluruh {reportDoc.rows.length} baris.
              </div>
            )}
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

export default FtkAnalysisReportTab;
