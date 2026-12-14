import React, { useMemo, useState } from 'react';
import {
  FileText,
  Download,
  Printer,
  Edit3,
  CheckCircle2,
  Search,
  BookOpen,
  ListChecks,
  X,
  Save,
} from 'lucide-react';
import {
  WlaFulfillmentPriority,
  WlaFulfillmentRecommendation,
  WlaFulfillmentStrategy,
  WlaRecommendationStatus,
  WlaStudy,
  WlaWorkTimeParams,
} from '../../types';
import {
  WLA_FULFILLMENT_PRIORITIES,
  WLA_FULFILLMENT_STRATEGIES,
} from '../../data/wlaConstants';
import { WlaWorkspaceEvaluation } from '../../lib/wlaEngine';
import {
  KajianVariantMode,
  buildWlaKajianDocument,
  exportKajianToPdf,
  exportKajianToWord,
  printWlaKajianDocument,
} from '../../lib/wlaKajianBuilder';
import { cn } from '../../lib/utils';

interface WlaKajianTabProps {
  study: WlaStudy | null;
  workTimeParams: WlaWorkTimeParams | null;
  evaluation: WlaWorkspaceEvaluation;
  recommendations: WlaFulfillmentRecommendation[];
  canManage: boolean;
  isLocked: boolean;
  onSaveRecommendation: (
    studyId: string,
    input: Omit<
      WlaFulfillmentRecommendation,
      'id' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: WlaFulfillmentRecommendation | null
  ) => Promise<void>;
}

const RECOMMENDATION_STATUSES: WlaRecommendationStatus[] = [
  'Usulan Analitik',
  'Dalam Review',
  'Disetujui',
  'Ditolak',
];

const VARIANT_OPTIONS: { id: KajianVariantMode; label: string }[] = [
  { id: 'all', label: 'Kajian Lengkap (PLN + TAD)' },
  { id: 'pln', label: 'Khusus Pegawai PLN' },
  { id: 'tad', label: 'Khusus TAD' },
  { id: 'executive', label: 'Executive Summary' },
];

const WlaKajianTab: React.FC<WlaKajianTabProps> = ({
  study,
  workTimeParams,
  evaluation,
  recommendations,
  canManage,
  isLocked,
  onSaveRecommendation,
}) => {
  const [viewMode, setViewMode] = useState<'document' | 'recommendations'>('document');
  const [variant, setVariant] = useState<KajianVariantMode>('all');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | WlaFulfillmentPriority>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [exportingWord, setExportingWord] = useState(false);

  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    prioritas: WlaFulfillmentPriority;
    strategiPemenuhan: WlaFulfillmentStrategy;
    rekomendasiJumlahPln: number;
    rekomendasiJumlahTad: number;
    statusUsulan: WlaRecommendationStatus;
    alasanKajian: string;
    catatanReviewer: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const kajianDoc = useMemo(
    () =>
      buildWlaKajianDocument({
        evaluation,
        study,
        workTimeParams,
        persistedRecommendations: recommendations,
        variant,
      }),
    [evaluation, study, workTimeParams, recommendations, variant]
  );

  const filteredRecommendations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return kajianDoc.mergedRecommendations.filter((rec) => {
      if (priorityFilter !== 'ALL' && rec.prioritas !== priorityFilter) return false;
      if (variant === 'pln' && rec.strategiPemenuhan.includes('TAD') && rec.rekomendasiJumlahPln === 0) {
        return false;
      }
      if (variant === 'tad' && rec.rekomendasiJumlahTad === 0 && !rec.strategiPemenuhan.includes('TAD')) {
        return false;
      }
      if (!q) return true;
      return (
        rec.namaJabatan.toLowerCase().includes(q) ||
        rec.unitKerja.toLowerCase().includes(q) ||
        rec.bidang.toLowerCase().includes(q) ||
        (rec.lokasiPembangkit || '').toLowerCase().includes(q) ||
        rec.strategiPemenuhan.toLowerCase().includes(q)
      );
    });
  }, [kajianDoc.mergedRecommendations, priorityFilter, variant, searchTerm]);

  const summaryStats = useMemo(() => {
    const list = kajianDoc.mergedRecommendations;
    return {
      total: list.length,
      tinggi: list.filter((r) => r.prioritas === 'Tinggi').length,
      totalPln: list.reduce((s, r) => s + r.rekomendasiJumlahPln, 0),
      totalTad: list.reduce((s, r) => s + r.rekomendasiJumlahTad, 0),
      disetujui: list.filter((r) => r.statusUsulan === 'Disetujui').length,
    };
  }, [kajianDoc.mergedRecommendations]);

  const editingTarget = useMemo(
    () =>
      editingRecId
        ? kajianDoc.mergedRecommendations.find((r) => r.recommendationId === editingRecId) || null
        : null,
    [editingRecId, kajianDoc.mergedRecommendations]
  );

  const openEditRecommendation = (
    item: (typeof kajianDoc.mergedRecommendations)[number]
  ) => {
    setEditingRecId(item.recommendationId);
    setEditForm({
      prioritas: item.prioritas,
      strategiPemenuhan: item.strategiPemenuhan,
      rekomendasiJumlahPln: item.rekomendasiJumlahPln,
      rekomendasiJumlahTad: item.rekomendasiJumlahTad,
      statusUsulan: item.statusUsulan as WlaRecommendationStatus,
      alasanKajian: item.alasanKajian,
      catatanReviewer: item.catatanReviewer || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!study || !editingTarget || !editForm) return;
    setSavingEdit(true);
    try {
      const existingDoc =
        recommendations.find(
          (r) =>
            r.recommendationId === editingTarget.recommendationId &&
            r.studyId === study.studyId
        ) || null;
      await onSaveRecommendation(
        study.studyId,
        {
          recommendationId: editingTarget.recommendationId,
          studyId: study.studyId,
          unitKerja: editingTarget.unitKerja,
          bidang: editingTarget.bidang,
          lokasiPembangkit: editingTarget.lokasiPembangkit || null,
          namaJabatan: editingTarget.namaJabatan,
          kebutuhanWla: editingTarget.kebutuhanWla,
          existingPln: editingTarget.existingPln,
          existingTad: editingTarget.existingTad,
          gapPersonel: editingTarget.gapPersonel,
          utilisasiPct: editingTarget.utilisasiPct,
          prioritas: editForm.prioritas,
          strategiPemenuhan: editForm.strategiPemenuhan,
          rekomendasiJumlahPln: editForm.rekomendasiJumlahPln,
          rekomendasiJumlahTad: editForm.rekomendasiJumlahTad,
          alasanKajian: editForm.alasanKajian,
          statusUsulan: editForm.statusUsulan,
          catatanReviewer: editForm.catatanReviewer || null,
        },
        existingDoc
      );
      setEditingRecId(null);
      setEditForm(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleExportWord = async () => {
    setExportingWord(true);
    try {
      await exportKajianToWord(kajianDoc);
    } finally {
      setExportingWord(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="corporate-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#173B65] dark:text-white">
              Kajian Kebutuhan Pegawai & Tenaga Alih Daya (TAD)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dokumen kajian dinamis BAB I–VII dan matriks prioritas usulan berdasarkan data beban kerja WLA, pegawai PLN, dan TAD.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportKajianToPdf(kajianDoc)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <Download size={14} />
              Unduh PDF Kajian
            </button>
            <button
              type="button"
              onClick={handleExportWord}
              disabled={exportingWord}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
            >
              <FileText size={14} />
              {exportingWord ? 'Menyusun Word...' : 'Unduh Word (.docx)'}
            </button>
            <button
              type="button"
              onClick={() => printWlaKajianDocument(kajianDoc)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <Printer size={14} />
              Cetak
            </button>
          </div>
        </div>

        {/* Sub-view & Variant Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#091426] self-start">
            <button
              type="button"
              onClick={() => setViewMode('document')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors',
                viewMode === 'document'
                  ? 'bg-white dark:bg-[#0E1A2E] text-[#173B65] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              )}
            >
              <BookOpen size={14} />
              Dokumen Kajian (BAB I–VII)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('recommendations')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors',
                viewMode === 'recommendations'
                  ? 'bg-white dark:bg-[#0E1A2E] text-[#173B65] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              )}
            >
              <ListChecks size={14} />
              Prioritas Usulan SDM ({summaryStats.total})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {VARIANT_OPTIONS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariant(v.id)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border',
                  variant === v.id
                    ? 'bg-[#173B65] text-white border-[#173B65]'
                    : 'bg-white dark:bg-[#091426] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/40'
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="corporate-card p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Posisi Perlu Tindak Lanjut
          </div>
          <div className="text-xl font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
            {summaryStats.total} Jabatan
          </div>
        </div>
        <div className="corporate-card p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Prioritas Tinggi
          </div>
          <div className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {summaryStats.tinggi} Jabatan
          </div>
        </div>
        <div className="corporate-card p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Proyeksi Usulan PLN
          </div>
          <div className="text-xl font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-1 tabular-nums">
            +{summaryStats.totalPln} Orang
          </div>
        </div>
        <div className="corporate-card p-4">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Proyeksi Usulan TAD
          </div>
          <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            +{summaryStats.totalTad} Orang
          </div>
        </div>
        <div className="corporate-card p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Usulan Disetujui
          </div>
          <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {summaryStats.disetujui} / {summaryStats.total}
          </div>
        </div>
      </div>

      {/* Mode 1: BAB I - VII Document View */}
      {viewMode === 'document' && (
        <div className="corporate-card p-6 lg:p-8 space-y-6">
          {/* Document Title & Metadata */}
          <div className="pb-5 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] tracking-wide">
              {kajianDoc.organizationName}
            </div>
            <h3 className="text-xl font-extrabold text-[#173B65] dark:text-white">
              {kajianDoc.documentTitle}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {kajianDoc.documentSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
              <span>{kajianDoc.studyTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{kajianDoc.studyVersion}</span>
              <span aria-hidden="true">·</span>
              <span>Status: {kajianDoc.studyStatus}</span>
              <span aria-hidden="true">·</span>
              <span>Pembanding: {kajianDoc.headcountModeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{kajianDoc.generatedAtLabel}</span>
            </div>
          </div>

          {/* Chapters */}
          <div className="space-y-8">
            {kajianDoc.chapters.map((chap) => (
              <section key={chap.chapterNo} className="space-y-3">
                <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white pb-1.5 border-b border-slate-200 dark:border-slate-800">
                  {chap.chapterNo} — {chap.title}
                </h4>

                <div className="space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {chap.paragraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>

                {chap.bullets && chap.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {chap.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}

                {chap.tables &&
                  chap.tables.map((tbl, tIdx) => (
                    <div key={tIdx} className="space-y-2 pt-2">
                      <div className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1]">
                        {tbl.caption}
                      </div>
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[#173B65] text-white">
                              {tbl.columns.map((col, cIdx) => (
                                <th
                                  key={cIdx}
                                  className="px-3 py-2 font-bold whitespace-nowrap text-[11px]"
                                >
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {tbl.rows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className="hover:bg-slate-50 dark:hover:bg-slate-900/50"
                              >
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="px-3 py-2 text-slate-700 dark:text-slate-300 tabular-nums"
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
              </section>
            ))}
          </div>

          {/* Disclaimer & Approval Signatures */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-5">
            <p className="text-[11px] italic text-slate-500 dark:text-slate-400">
              {kajianDoc.disclaimerNote}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 text-center text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400 mb-10">Disusun oleh,</div>
                <div className="font-bold text-[#173B65] dark:text-white border-t border-slate-300 dark:border-slate-700 pt-2 mx-6">
                  {kajianDoc.picPenyusun}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400 mb-10">Diperiksa oleh,</div>
                <div className="font-bold text-[#173B65] dark:text-white border-t border-slate-300 dark:border-slate-700 pt-2 mx-6">
                  {kajianDoc.reviewerName}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400 mb-10">Disetujui oleh,</div>
                <div className="font-bold text-[#173B65] dark:text-white border-t border-slate-300 dark:border-slate-700 pt-2 mx-6">
                  {kajianDoc.approvedByName}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Interactive Prioritas Usulan Matrix */}
      {viewMode === 'recommendations' && (
        <div className="corporate-card p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', ...WLA_FULFILLMENT_PRIORITIES] as const).map((pr) => (
                <button
                  key={pr}
                  type="button"
                  onClick={() => setPriorityFilter(pr)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors',
                    priorityFilter === pr
                      ? 'bg-[#0072BC] text-white'
                      : 'bg-slate-100 dark:bg-[#091426] text-slate-600 dark:text-slate-300'
                  )}
                >
                  {pr === 'ALL' ? 'Semua Prioritas' : `Prioritas ${pr}`}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari jabatan, unit, strategi..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {filteredRecommendations.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Tidak ada usulan pemenuhan personel yang cocok dengan filter aktif.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3">Unit / Bidang</th>
                    <th className="py-2.5 px-3">Jabatan</th>
                    <th className="py-2.5 px-2 text-right">WLA</th>
                    <th className="py-2.5 px-2 text-right">PLN</th>
                    <th className="py-2.5 px-2 text-right">TAD</th>
                    <th className="py-2.5 px-2 text-right">GAP</th>
                    <th className="py-2.5 px-2 text-right">Utilisasi</th>
                    <th className="py-2.5 px-3">Prioritas</th>
                    <th className="py-2.5 px-3">Strategi Pemenuhan</th>
                    <th className="py-2.5 px-2 text-right">Usul +PLN</th>
                    <th className="py-2.5 px-2 text-right">Usul +TAD</th>
                    <th className="py-2.5 px-3">Status</th>
                    {canManage && !isLocked && <th className="py-2.5 px-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredRecommendations.map((rec) => (
                    <tr
                      key={rec.recommendationId}
                      className="hover:bg-slate-50 dark:hover:bg-slate-900/40"
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-[#173B65] dark:text-slate-100">
                          {rec.unitKerja}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.bidang}
                          {rec.lokasiPembangkit ? ` · ${rec.lokasiPembangkit}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {rec.namaJabatan}
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-2 max-w-xs">
                          {rec.alasanKajian}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold tabular-nums">
                        {rec.kebutuhanWla}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">
                        {rec.existingPln}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">
                        {rec.existingTad}
                      </td>
                      <td
                        className={cn(
                          'py-2.5 px-2 text-right font-extrabold tabular-nums',
                          rec.gapPersonel > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : rec.gapPersonel < 0
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        {rec.gapPersonel > 0 ? `+${rec.gapPersonel}` : rec.gapPersonel}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">
                        {rec.utilisasiPct}%
                      </td>
                      <td
                        className={cn(
                          'py-2.5 px-3 font-bold whitespace-nowrap',
                          rec.prioritas === 'Tinggi'
                            ? 'text-rose-600 dark:text-rose-400'
                            : rec.prioritas === 'Menengah'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {rec.prioritas}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {rec.strategiPemenuhan}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                        +{rec.rekomendasiJumlahPln}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        +{rec.rekomendasiJumlahTad}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'font-semibold',
                            rec.statusUsulan === 'Disetujui'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : rec.statusUsulan === 'Ditolak'
                              ? 'text-rose-600 dark:text-rose-400'
                              : rec.statusUsulan === 'Dalam Review'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                          )}
                        >
                          {rec.statusUsulan}
                        </span>
                      </td>
                      {canManage && !isLocked && (
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditRecommendation(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#0072BC] hover:text-white text-slate-700 dark:text-slate-200 text-[11px] font-bold transition-colors"
                          >
                            <Edit3 size={12} />
                            Sesuaikan
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Edit Recommendation Modal */}
      {editingTarget && editForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                  Penyesuaian Usulan Pemenuhan SDM
                </h3>
                <p className="text-xs text-slate-500">
                  {editingTarget.namaJabatan} · {editingTarget.unitKerja} ({editingTarget.bidang})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRecId(null);
                  setEditForm(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Prioritas Usulan
                  </label>
                  <select
                    value={editForm.prioritas}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        prioritas: e.target.value as WlaFulfillmentPriority,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700 font-semibold"
                  >
                    {WLA_FULFILLMENT_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Status Verifikasi Usulan
                  </label>
                  <select
                    value={editForm.statusUsulan}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        statusUsulan: e.target.value as WlaRecommendationStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700 font-semibold"
                  >
                    {RECOMMENDATION_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Strategi Pemenuhan Personel
                </label>
                <select
                  value={editForm.strategiPemenuhan}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      strategiPemenuhan: e.target.value as WlaFulfillmentStrategy,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  {WLA_FULFILLMENT_STRATEGIES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Usulan Tambahan Pegawai PLN
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.rekomendasiJumlahPln}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        rekomendasiJumlahPln: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Usulan Tambahan TAD
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.rekomendasiJumlahTad}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        rekomendasiJumlahTad: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700 font-bold tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Justifikasi Analitik Kajian
                </label>
                <textarea
                  rows={2}
                  value={editForm.alasanKajian}
                  onChange={(e) =>
                    setEditForm({ ...editForm, alasanKajian: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Catatan Reviewer / Manajemen
                </label>
                <textarea
                  rows={2}
                  value={editForm.catatanReviewer}
                  onChange={(e) =>
                    setEditForm({ ...editForm, catatanReviewer: e.target.value })
                  }
                  placeholder="Catatan persetujuan atau revisi usulan..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#091426]">
              <button
                type="button"
                onClick={() => {
                  setEditingRecId(null);
                  setEditForm(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-60"
              >
                {savingEdit ? <CheckCircle2 size={14} /> : <Save size={14} />}
                {savingEdit ? 'Menyimpan...' : 'Simpan Usulan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default WlaKajianTab;
