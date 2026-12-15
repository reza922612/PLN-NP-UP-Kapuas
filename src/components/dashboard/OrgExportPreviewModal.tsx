import React, { useEffect, useState } from 'react';
import {
  X,
  FileText,
  FileImage,
  Printer,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  SlidersHorizontal,
  AlertCircle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  exportOrgChart,
  ExportOrgChartOptions,
  ExportPresetOptions,
  OrientationOption,
  PaperSizeOption,
  PdfPageMode,
  renderOrgChartPages,
  RenderOrgChartResult,
} from '../../lib/orgChartExport';

interface OrgExportPreviewModalProps {
  open: boolean;
  initialFocusAction?: 'png' | 'pdf' | 'print';
  baseOptions: Omit<ExportOrgChartOptions, 'format' | 'preset'>;
  onClose: () => void;
}

const OrgExportPreviewModal: React.FC<OrgExportPreviewModalProps> = ({
  open,
  initialFocusAction = 'pdf',
  baseOptions,
  onClose,
}) => {
  const isUpKapuasTree =
    baseOptions.viewMode === 'tree' &&
    baseOptions.selectedUnit !== 'ALL' &&
    baseOptions.selectedUnit !== 'OVERVIEW';

  const [paperSize, setPaperSize] = useState<PaperSizeOption>('auto');
  const [orientation, setOrientation] = useState<OrientationOption>('auto');
  const [pdfPageMode, setPdfPageMode] = useState<PdfPageMode>('single');
  const [customWidthMm, setCustomWidthMm] = useState<number>(420);
  const [customHeightMm, setCustomHeightMm] = useState<number>(297);
  const [columnsPerPage, setColumnsPerPage] = useState<number>(3);

  const [previewResult, setPreviewResult] = useState<RenderOrgChartResult | null>(null);
  const [renderingPreview, setRenderingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [previewZoomFit, setPreviewZoomFit] = useState(true);
  const [activeAction, setActiveAction] = useState<'png' | 'pdf' | 'print' | null>(null);

  useEffect(() => {
    if (!open) return;
    setCurrentPageIdx(0);
    setPreviewError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const timer = setTimeout(async () => {
      setRenderingPreview(true);
      setPreviewError(null);
      try {
        const preset: ExportPresetOptions = {
          paperSize,
          orientation,
          pdfPageMode,
          customWidthMm,
          customHeightMm,
          columnsPerPage,
        };
        const res = await renderOrgChartPages({
          ...baseOptions,
          format: initialFocusAction === 'png' && pdfPageMode === 'single' ? 'png' : 'pdf',
          preset,
        });
        if (!cancelled) {
          setPreviewResult(res);
          setCurrentPageIdx((prev) => Math.min(prev, Math.max(0, res.pages.length - 1)));
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : 'Gagal membuat pratinjau bagan struktur.'
          );
        }
      } finally {
        if (!cancelled) setRenderingPreview(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    open,
    paperSize,
    orientation,
    pdfPageMode,
    customWidthMm,
    customHeightMm,
    columnsPerPage,
    baseOptions,
    initialFocusAction,
  ]);

  if (!open) return null;

  const currentPage = previewResult?.pages[currentPageIdx] || null;
  const totalPages = previewResult?.pages.length || 0;

  const buildCurrentPreset = (forFormat: 'png' | 'pdf' | 'print'): ExportPresetOptions => ({
    paperSize,
    orientation,
    pdfPageMode: forFormat === 'png' ? 'single' : pdfPageMode,
    customWidthMm,
    customHeightMm,
    columnsPerPage,
  });

  const handleRunExport = async (format: 'png' | 'pdf' | 'print') => {
    if (activeAction) return;
    setActiveAction(format);
    setPreviewError(null);
    try {
      const preset = buildCurrentPreset(format);
      // Reuse preRendered when exporting PDF/Print with exact same settings, otherwise render fresh at target 300 DPI PNG scale
      const canReuse =
        format !== 'png' &&
        previewResult !== null &&
        (format === 'pdf' || format === 'print');

      await exportOrgChart(
        {
          ...baseOptions,
          format,
          preset,
        },
        canReuse ? previewResult : undefined
      );
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : `Gagal memproses ekspor ${format.toUpperCase()}.`
      );
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
              Studio Pratinjau Ekspor &amp; Cetak SIMAP
            </p>
            <h3 className="text-base font-extrabold text-[#173B65] dark:text-slate-100 truncate mt-0.5">
              Preview Struktur Organisasi —{' '}
              {baseOptions.selectedUnit === 'ALL' ? 'Semua Unit' : baseOptions.selectedUnit}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Tutup Preview"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body: Left Controls + Right Live Preview */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Configuration Sidebar */}
          <div className="w-full lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800 p-4 sm:p-5 space-y-5 overflow-y-auto bg-[#F8FBFD] dark:bg-[#091322]">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#173B65] dark:text-slate-100">
              <SlidersHorizontal size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              Pengaturan Kertas &amp; Halaman
            </div>

            {/* Paper Size */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                Ukuran Kertas (PDF &amp; Cetak)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Otomatis' },
                    { id: 'a3', label: 'A3' },
                    { id: 'a2', label: 'A2' },
                    { id: 'a4', label: 'A4' },
                    { id: 'custom', label: 'Kustom' },
                  ] as Array<{ id: PaperSizeOption; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaperSize(opt.id)}
                    className={cn(
                      'px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors',
                      paperSize === opt.id
                        ? 'bg-[#0072BC] border-[#0072BC] text-white'
                        : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200 hover:border-[#0072BC]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {paperSize === 'custom' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 block mb-1">
                      Lebar (mm)
                    </span>
                    <input
                      type="number"
                      min={120}
                      max={1600}
                      value={customWidthMm}
                      onChange={(e) => setCustomWidthMm(Number(e.target.value) || 420)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-[#173B65] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 block mb-1">
                      Tinggi (mm)
                    </span>
                    <input
                      type="number"
                      min={120}
                      max={1600}
                      value={customHeightMm}
                      onChange={(e) => setCustomHeightMm(Number(e.target.value) || 297)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-[#173B65] dark:text-slate-100"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Orientation */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                Orientasi Halaman
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Otomatis' },
                    { id: 'landscape', label: 'Landscape' },
                    { id: 'portrait', label: 'Portrait' },
                  ] as Array<{ id: OrientationOption; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOrientation(opt.id)}
                    className={cn(
                      'px-2 py-2 rounded-xl border text-xs font-bold transition-colors',
                      orientation === opt.id
                        ? 'bg-[#0072BC] border-[#0072BC] text-white'
                        : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200 hover:border-[#0072BC]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Single vs Multi Page (PDF & Print) */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                Mode Halaman (PDF &amp; Print)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPdfPageMode('single')}
                  className={cn(
                    'px-3 py-2.5 rounded-xl border text-left transition-colors',
                    pdfPageMode === 'single'
                      ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 border-[#0072BC] text-[#0072BC] dark:text-[#72C8F1]'
                      : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  <p className="text-xs font-extrabold">Single Page</p>
                  <p className="text-[10px] opacity-80 mt-0.5">1 halaman utuh proporsional</p>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfPageMode('multi')}
                  disabled={!isUpKapuasTree}
                  className={cn(
                    'px-3 py-2.5 rounded-xl border text-left transition-colors disabled:opacity-45 disabled:cursor-not-allowed',
                    pdfPageMode === 'multi'
                      ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 border-[#0072BC] text-[#0072BC] dark:text-[#72C8F1]'
                      : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  <p className="text-xs font-extrabold">Multi Page</p>
                  <p className="text-[10px] opacity-80 mt-0.5">Pisah per kelompok bidang</p>
                </button>
              </div>
              {isUpKapuasTree && pdfPageMode === 'multi' && (
                <div className="pt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Kolom Bidang / Halaman:
                  </span>
                  <div className="inline-flex items-center gap-1">
                    {[2, 3, 4].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setColumnsPerPage(cnt)}
                        className={cn(
                          'w-8 h-7 rounded-lg border text-xs font-extrabold tabular-nums transition-colors',
                          columnsPerPage === cnt
                            ? 'bg-[#0072BC] border-[#0072BC] text-white'
                            : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200'
                        )}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Specs Readout */}
            {currentPage && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
                <div className="flex items-center gap-1.5 font-extrabold text-[#173B65] dark:text-slate-100">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Kesiapan Dokumen
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-slate-500 dark:text-slate-400">
                  <span>Format Kertas</span>
                  <span className="font-bold text-right text-[#173B65] dark:text-slate-200">
                    {previewResult?.resolvedPaperLabel}
                  </span>
                  <span>Dimensi Cetak</span>
                  <span className="font-mono font-bold text-right tabular-nums text-[#173B65] dark:text-slate-200">
                    {currentPage.pageWmm}×{currentPage.pageHmm} mm
                  </span>
                  <span>Resolusi Kanvas</span>
                  <span className="font-mono font-bold text-right tabular-nums text-[#173B65] dark:text-slate-200">
                    {currentPage.pixelW}×{currentPage.pixelH} px
                  </span>
                  <span>Ketajaman PNG</span>
                  <span className="font-mono font-bold text-right tabular-nums text-[#0072BC] dark:text-[#72C8F1]">
                    ~300 DPI · Putih Bersih
                  </span>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={renderingPreview || Boolean(activeAction) || !previewResult}
                onClick={() => handleRunExport('pdf')}
                className={cn(
                  'w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-colors disabled:opacity-50',
                  initialFocusAction === 'pdf'
                    ? 'bg-[#0072BC] text-white hover:bg-[#173B65] shadow-sm'
                    : 'bg-[#0072BC] text-white hover:bg-[#173B65]'
                )}
              >
                {activeAction === 'pdf' ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <FileText size={15} />
                )}
                Download PDF ({totalPages > 1 ? `${totalPages} Halaman` : '1 Halaman'})
              </button>

              <button
                type="button"
                disabled={renderingPreview || Boolean(activeAction) || !previewResult}
                onClick={() => handleRunExport('png')}
                className={cn(
                  'w-full py-2.5 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition-colors disabled:opacity-50',
                  initialFocusAction === 'png'
                    ? 'bg-[#F9D423] border-[#F9D423] text-[#173B65] hover:bg-amber-400'
                    : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 hover:border-[#0072BC]'
                )}
              >
                {activeAction === 'png' ? (
                  <Loader2 size={15} className="animate-spin text-[#0072BC]" />
                ) : (
                  <FileImage size={15} className="text-[#0072BC] dark:text-[#72C8F1]" />
                )}
                Download PNG Resolusi Tinggi (300 DPI)
              </button>

              <button
                type="button"
                disabled={renderingPreview || Boolean(activeAction) || !previewResult}
                onClick={() => handleRunExport('print')}
                className={cn(
                  'w-full py-2.5 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition-colors disabled:opacity-50',
                  initialFocusAction === 'print'
                    ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 hover:border-[#0072BC]'
                )}
              >
                {activeAction === 'print' ? (
                  <Loader2 size={15} className="animate-spin text-[#0072BC]" />
                ) : (
                  <Printer size={15} className="text-[#0072BC] dark:text-[#72C8F1]" />
                )}
                Cetak Struktur Sekarang
              </button>
            </div>
          </div>

          {/* Right Live Sheet Preview Viewport */}
          <div className="flex-1 min-w-0 flex flex-col bg-slate-100 dark:bg-[#07101E]">
            {/* Preview Top Controls */}
            <div className="px-4 py-2.5 bg-white/90 dark:bg-[#0E1A2E]/90 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#173B65] dark:text-slate-200">
                {totalPages > 1 ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPageIdx === 0}
                      onClick={() => setCurrentPageIdx((i) => Math.max(0, i - 1))}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:border-[#0072BC]"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <span className="tabular-nums px-1.5">
                      Halaman {currentPageIdx + 1} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPageIdx >= totalPages - 1}
                      onClick={() => setCurrentPageIdx((i) => Math.min(totalPages - 1, i + 1))}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:border-[#0072BC]"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                ) : (
                  <span>Pratinjau Lembar Cetak</span>
                )}
                {currentPage && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[260px] hidden sm:inline">
                    · {currentPage.label}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPreviewZoomFit((f) => !f)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] transition-colors"
              >
                {previewZoomFit ? <ZoomIn size={13} /> : <ZoomOut size={13} />}
                {previewZoomFit ? 'Perbesar 100%' : 'Sesuaikan Layar'}
              </button>
            </div>

            {/* Canvas Image Viewport */}
            <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-start justify-center">
              {previewError ? (
                <div className="m-auto p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-center gap-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
                  <AlertCircle size={16} />
                  <span>{previewError}</span>
                </div>
              ) : renderingPreview && !currentPage ? (
                <div className="m-auto flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
                  <Loader2 size={28} className="animate-spin text-[#0072BC]" />
                  <p className="text-xs font-bold">Menyusun pratinjau bagan resolusi tinggi...</p>
                </div>
              ) : currentPage ? (
                <div className="relative">
                  {renderingPreview && (
                    <div className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-lg bg-[#173B65]/90 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-md">
                      <Loader2 size={12} className="animate-spin" />
                      Memperbarui...
                    </div>
                  )}
                  <img
                    src={currentPage.dataUrl}
                    alt={`Pratinjau Halaman ${currentPage.pageNumber}`}
                    className={cn(
                      'bg-white rounded-xl shadow-xl border border-slate-200/80 transition-all',
                      previewZoomFit ? 'max-w-full max-h-[68vh] w-auto h-auto' : 'max-w-none w-auto'
                    )}
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrgExportPreviewModal;
