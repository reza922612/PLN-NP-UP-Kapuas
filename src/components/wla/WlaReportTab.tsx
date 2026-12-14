import React, { useMemo, useState } from 'react';
import {
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  Printer,
  Download,
  Sparkles,
  BookOpen,
  Loader2,
} from 'lucide-react';
import {
  WlaFulfillmentRecommendation,
  WlaStudy,
  WlaWorkTimeParams,
} from '../../types';
import { WLA_REPORT_PRESETS, WlaReportPresetId } from '../../data/wlaConstants';
import { WlaWorkspaceEvaluation } from '../../lib/wlaEngine';
import {
  buildWlaReportDocument,
  downloadWlaMasterWorkbook,
  exportWlaReportToExcel,
  exportWlaReportToPdf,
  printWlaReportDocument,
} from '../../lib/wlaExport';
import {
  KajianVariantMode,
  buildWlaKajianDocument,
  exportKajianToPdf,
  exportKajianToWord,
} from '../../lib/wlaKajianBuilder';
import { SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface WlaReportTabProps {
  evaluation: WlaWorkspaceEvaluation;
  study?: WlaStudy | null;
  workTimeParams?: WlaWorkTimeParams | null;
  recommendations?: WlaFulfillmentRecommendation[];
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const mapPresetToKajianVariant = (presetId: WlaReportPresetId): KajianVariantMode => {
  if (presetId === 'kajian-pln') return 'pln';
  if (presetId === 'kajian-tad') return 'tad';
  if (presetId === 'ringkasan-eksekutif') return 'executive';
  return 'all';
};

const WlaReportTab: React.FC<WlaReportTabProps> = ({
  evaluation,
  study,
  workTimeParams,
  recommendations = [],
}) => {
  const [selectedPreset, setSelectedPreset] = useState<WlaReportPresetId>('kajian-kebutuhan-sdm');
  const [exportingWord, setExportingWord] = useState(false);

  const selectedPresetMeta = useMemo(
    () => WLA_REPORT_PRESETS.find((p) => p.id === selectedPreset) || WLA_REPORT_PRESETS[0],
    [selectedPreset]
  );

  const activeDoc = useMemo(
    () => buildWlaReportDocument(selectedPreset, evaluation, study, recommendations),
    [selectedPreset, evaluation, study, recommendations]
  );

  const k = evaluation.kpis;
  const narrative = useMemo(() => {
    const gapText =
      k.totalGapPersonel > 0
        ? `kekurangan ${k.totalGapPersonel} personel`
        : k.totalGapPersonel < 0
        ? `kelebihan/surplus ${Math.abs(k.totalGapPersonel)} personel`
        : 'jumlah personel tepat terpenuhi';
    const topBidangText = k.bidangBebanTertinggi
      ? `Bidang dengan beban kerja tertinggi adalah ${k.bidangBebanTertinggi.label} (${fmt(k.bidangBebanTertinggi.jam, 0)} jam/tahun).`
      : '';
    return `Berdasarkan kajian ${study?.title || 'WLA UP Kapuas'} dengan kapasitas waktu efektif ${fmt(evaluation.effectiveWorkTime.waktuKerjaEfektifJam, 1)} jam/pegawai/tahun, total beban kerja tercatat sebesar ${fmt(k.totalWorkhourJam, 1)} jam/tahun (${k.totalAktivitas} aktivitas) dengan kebutuhan WLA sebanyak ${k.totalKebutuhanPersonelWla} personel dibandingkan ${k.totalPegawaiEksisting} pegawai eksisting SIMAP (${gapText}, tingkat pemenuhan ${k.persentasePemenuhanKebutuhan}%, utilisasi rata-rata ${k.tingkatUtilisasiRataRata}%). ${topBidangText}`;
  }, [k, evaluation.effectiveWorkTime.waktuKerjaEfektifJam, study?.title]);

  const handleExportKajianWord = async () => {
    setExportingWord(true);
    try {
      const model = buildWlaKajianDocument({
        evaluation,
        study,
        workTimeParams,
        persistedRecommendations: recommendations,
        variant: mapPresetToKajianVariant(selectedPreset),
      });
      await exportKajianToWord(model);
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportKajianPdf = () => {
    const model = buildWlaKajianDocument({
      evaluation,
      study,
      workTimeParams,
      persistedRecommendations: recommendations,
      variant: mapPresetToKajianVariant(selectedPreset),
    });
    exportKajianToPdf(model);
  };

  return (
    <div className="space-y-6">
      {/* Master Workbook Live Formula Banner */}
      <div className="corporate-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-[#173B65] to-[#0072BC] text-white border-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#72C8F1]">
            <Sparkles size={14} />
            <span>Workbook Master Multi-Sheet (Formula Aktif Excel)</span>
          </div>
          <h3 className="text-base font-extrabold">
            Unduh Workbook Lengkap WLA PT PLN Nusantara Power UP Kapuas (.xlsx)
          </h3>
          <p className="text-xs text-white/80 max-w-2xl">
            Berisi sheet terhubung rumus Excel aktif (=O*Q*R, =SUM, =ROUNDUP, SIMULASI!$C$19): Ringkasan Eksekutif, SIMULASI, REKAP AKTIVITAS, Rekap per Jabatan &amp; FTK, Rekap per Bidang, Rekap per Unit, Lokasi Pembangkit, Prioritas Usulan SDM, dan Analisa Resiko.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadWlaMasterWorkbook({
              evaluation,
              study,
              workTimeParams,
              recommendations,
            })
          }
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F9D423] hover:bg-amber-300 text-[#173B65] text-xs font-extrabold shrink-0 shadow-md transition-colors whitespace-nowrap"
        >
          <Download size={15} />
          Unduh Workbook Excel Master
        </button>
      </div>

      {/* Executive Summary Narrative */}
      <div className="p-4 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 text-xs text-[#173B65] dark:text-slate-200 leading-relaxed">
        <p className="font-extrabold uppercase text-[10px] tracking-wider text-[#0072BC] dark:text-[#72C8F1] mb-1">
          Ringkasan Eksekutif Otomatis Kajian WLA
        </p>
        <p>{narrative}</p>
      </div>

      {/* 15 Report Presets Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {WLA_REPORT_PRESETS.map((preset) => {
          const active = selectedPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setSelectedPreset(preset.id)}
              className={cn(
                'p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between',
                active
                  ? 'bg-[#0072BC] text-white border-[#0072BC] shadow-md'
                  : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/50'
              )}
            >
              <div>
                <span
                  className={cn(
                    'inline-block text-[9.5px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded mb-1.5',
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]'
                  )}
                >
                  {preset.category}
                </span>
                <p className="text-xs font-extrabold leading-snug">{preset.title}</p>
              </div>
              {preset.supportsWordKajian && (
                <p
                  className={cn(
                    'text-[10px] font-bold mt-2',
                    active ? 'text-white/90' : 'text-[#0072BC] dark:text-[#72C8F1]'
                  )}
                >
                  Dukungan Word (.docx) &amp; PDF BAB I–VII
                </p>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Report Preview & Exports */}
      <SectionCard
        title={activeDoc.title}
        subtitle={`${activeDoc.studyTitle} · Cakupan: ${activeDoc.unitScopeLabel}`}
        icon={FileBarChart2}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {selectedPresetMeta?.supportsWordKajian && (
              <>
                <button
                  type="button"
                  disabled={exportingWord}
                  onClick={handleExportKajianWord}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                >
                  {exportingWord ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <BookOpen size={14} />
                  )}
                  Word (.docx)
                </button>
                <button
                  type="button"
                  onClick={handleExportKajianPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  <FileText size={14} />
                  Kajian PDF
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => exportWlaReportToExcel(activeDoc)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
            >
              <FileSpreadsheet size={14} />
              Excel
            </button>
            <button
              type="button"
              onClick={() => exportWlaReportToPdf(activeDoc)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold whitespace-nowrap"
            >
              <FileText size={14} />
              PDF Tabel
            </button>
            <button
              type="button"
              onClick={() => printWlaReportDocument(activeDoc)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#173B65] hover:bg-[#0072BC] text-white text-xs font-bold whitespace-nowrap"
            >
              <Printer size={14} />
              Cetak
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {activeDoc.kpis.map((kpi) => (
              <div
                key={kpi.label}
                className="p-3 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800"
              >
                <p className="text-[10px] font-bold uppercase text-slate-400">{kpi.label}</p>
                <p className="text-sm font-extrabold text-[#173B65] dark:text-white mt-0.5 tabular-nums">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-[460px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#173B65] text-white text-[10px] font-extrabold uppercase tracking-wider">
                  {activeDoc.columns.map((col) => (
                    <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                {activeDoc.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={activeDoc.columns.length}
                      className="py-8 text-center text-slate-400"
                    >
                      Belum ada baris data untuk laporan ini.
                    </td>
                  </tr>
                ) : (
                  activeDoc.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40"
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2.5 px-3 tabular-nums">
                          {typeof cell === 'number' ? fmt(cell, Number.isInteger(cell) ? 0 : 2) : cell}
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
    </div>
  );
};

export default WlaReportTab;
