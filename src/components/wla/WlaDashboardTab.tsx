import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  Activity,
  Clock,
  Users,
  UserCheck,
  AlertTriangle,
  Percent,
  Gauge,
  Building2,
  Flame,
  TrendingDown,
  Upload,
  Sparkles,
  BarChart3,
  Layers,
  BookOpen,
  Tag,
} from 'lucide-react';
import { MetricCard, SectionCard, EmptyState } from '../common/DashboardUI';
import { WlaWorkspaceEvaluation } from '../../lib/wlaEngine';
import { WLA_UNIT_SHORT_LABELS } from '../../data/wlaConstants';
import { SppdUnitWork } from '../../types';
import { cn } from '../../lib/utils';

interface WlaDashboardTabProps {
  evaluation: WlaWorkspaceEvaluation;
  allBidangs: string[];
  allJabatans: string[];
  allGrades: string[];
  allLokasis: string[];
  allKategoris: string[];
  bidangFilter: string;
  jabatanFilter: string;
  gradeFilter: string;
  lokasiFilter: string;
  kategoriFilter: string;
  onChangeBidangFilter: (val: string) => void;
  onChangeJabatanFilter: (val: string) => void;
  onChangeGradeFilter: (val: string) => void;
  onChangeLokasiFilter: (val: string) => void;
  onChangeKategoriFilter: (val: string) => void;
  canManage: boolean;
  hasAnyStudy: boolean;
  totalStudyActivities?: number;
  onSeedDefaultStudy: () => Promise<void>;
  onOpenImport: () => void;
  onAddActivity?: () => void;
  onNavigateTab: (
    tab:
      | 'structure'
      | 'master'
      | 'simulasi'
      | 'comparison'
      | 'risk'
      | 'kajian'
      | 'versioning'
      | 'reports'
  ) => void;
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const WlaDashboardTab: React.FC<WlaDashboardTabProps> = ({
  evaluation,
  allBidangs,
  allJabatans,
  allGrades,
  allLokasis,
  allKategoris,
  bidangFilter,
  jabatanFilter,
  gradeFilter,
  lokasiFilter,
  kategoriFilter,
  onChangeBidangFilter,
  onChangeJabatanFilter,
  onChangeGradeFilter,
  onChangeLokasiFilter,
  onChangeKategoriFilter,
  canManage,
  hasAnyStudy,
  totalStudyActivities = 0,
  onSeedDefaultStudy,
  onOpenImport,
  onAddActivity,
  onNavigateTab,
}) => {
  const [seeding, setSeeding] = useState(false);
  const [chartScope, setChartScope] = useState<'bidang' | 'unit'>('bidang');
  const k = evaluation.kpis;

  const hasFilters =
    bidangFilter !== 'ALL' ||
    jabatanFilter !== 'ALL' ||
    gradeFilter !== 'ALL' ||
    lokasiFilter !== 'ALL' ||
    kategoriFilter !== 'ALL';

  const resetAllFilters = () => {
    onChangeBidangFilter('ALL');
    onChangeJabatanFilter('ALL');
    onChangeGradeFilter('ALL');
    onChangeLokasiFilter('ALL');
    onChangeKategoriFilter('ALL');
  };

  if (!hasAnyStudy || evaluation.evaluatedActivities.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <MetricCard
            title="Total Aktivitas Kerja"
            value={0}
            unit="Aktivitas"
            subtitle="0 jabatan teranalisis"
            icon={Activity}
            accent="navy"
          />
          <MetricCard
            title="Total Workhour (Jam)"
            value={0}
            unit="Jam/Thn"
            subtitle="0 menit/tahun"
            icon={Clock}
            accent="blue"
          />
          <MetricCard
            title="Kebutuhan Personel WLA"
            value={0}
            unit="Orang"
            subtitle={`Pembanding FTK Ideal: ${k.totalFtkIdeal} org`}
            icon={Users}
            accent="cyan"
          />
          <MetricCard
            title="Existing Aktif (PLN + TAD)"
            value={k.totalPegawaiEksisting}
            unit="Orang"
            subtitle={`${k.totalExistingPln} PLN · ${k.totalExistingTad} TAD`}
            icon={UserCheck}
            accent="blue"
          />
          <MetricCard
            title="Utilisasi Rata-rata"
            value="0%"
            subtitle="Beban kerja vs kapasitas efektif"
            icon={Gauge}
            accent="emerald"
          />
        </div>

        <SectionCard>
          <EmptyState
            icon={Activity}
            title={
              !hasAnyStudy
                ? 'Belum Ada Kajian Work Load Analysis (WLA)'
                : hasFilters && totalStudyActivities > 0
                ? 'Tidak Ada Aktivitas Pekerjaan pada Filter Ini'
                : 'Data Aktivitas WLA Saat Ini Kosong (0)'
            }
            description={
              hasFilters && totalStudyActivities > 0
                ? 'Filter yang dipilih tidak memiliki aktivitas. Reset filter untuk menampilkan seluruh aktivitas kajian.'
                : 'Total aktivitas, total workhour, dan kebutuhan personel WLA saat ini bernilai 0. Impor file Excel WLA, tambah aktivitas manual, atau muat kajian standar UP Kapuas.'
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                {hasFilters && totalStudyActivities > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-[#173B65] dark:text-slate-200"
                  >
                    Reset Filter
                  </button>
                )}
                {canManage && (
                  <>
                    {onAddActivity && hasAnyStudy && (
                      <button
                        type="button"
                        onClick={onAddActivity}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                      >
                        <Activity size={15} />
                        Tambah Aktivitas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenImport}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      <Upload size={15} />
                      Impor Excel WLA
                    </button>
                    {(!hasAnyStudy || totalStudyActivities === 0) && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={async () => {
                          setSeeding(true);
                          try {
                            await onSeedDefaultStudy();
                          } finally {
                            setSeeding(false);
                          }
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#173B65] hover:bg-[#0072BC] text-white text-xs font-bold disabled:opacity-50"
                      >
                        <Sparkles size={15} />
                        {seeding ? 'Memuat Kajian Standar...' : 'Muat Kajian Standar UP Kapuas'}
                      </button>
                    )}
                  </>
                )}
              </div>
            }
          />
        </SectionCard>
      </div>
    );
  }

  const workhourPerBidangData = evaluation.byBidang.slice(0, 10).map((b) => ({
    name: b.label.replace(/^Bidang\s+/i, ''),
    fullLabel: b.label,
    jam: b.totalWorkhourJam,
    kebutuhanWla: b.totalKebutuhanWla,
    eksisting: b.totalEksisting,
  }));

  const headcountCompareData = (
    chartScope === 'bidang' ? evaluation.byBidang : evaluation.byUnit
  )
    .slice(0, 10)
    .map((item) => ({
      name:
        chartScope === 'unit'
          ? WLA_UNIT_SHORT_LABELS[item.label as SppdUnitWork] || item.label
          : item.label.replace(/^Bidang\s+/i, ''),
      fullLabel: item.label,
      kebutuhanWla: item.totalKebutuhanWla,
      eksisting: item.totalEksisting,
      ftkIdeal: item.totalFtkIdeal,
      gap: item.totalGapPersonel,
    }));

  const gapUnitData = evaluation.byUnit.map((u) => ({
    name: WLA_UNIT_SHORT_LABELS[u.label as SppdUnitWork] || u.label,
    fullLabel: u.label,
    gap: u.totalGapPersonel,
    kebutuhanWla: u.totalKebutuhanWla,
    eksisting: u.totalEksisting,
  }));

  const topActivityData = evaluation.topWorkloadActivities.slice(0, 8).map((ev) => ({
    name:
      ev.activity.namaAktivitas.length > 28
        ? `${ev.activity.namaAktivitas.slice(0, 26)}…`
        : ev.activity.namaAktivitas,
    fullLabel: `${ev.activity.namaAktivitas} (${ev.activity.namaJabatan} · ${ev.activity.unitKerja})`,
    jam: ev.totalWorkhourJam,
  }));

  const wlaVsFtkData = evaluation.byUnit.map((u) => ({
    name: WLA_UNIT_SHORT_LABELS[u.label as SppdUnitWork] || u.label,
    'Kebutuhan WLA': u.totalKebutuhanWla,
    'FTK Ideal': u.totalFtkIdeal,
    'Existing Aktif': u.totalEksisting,
  }));

  return (
    <div className="space-y-6">
      {/* Granular Filter Strip */}
      <div className="corporate-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
            Filter Bidang
          </label>
          <select
            value={bidangFilter}
            onChange={(e) => onChangeBidangFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Bidang</option>
            {allBidangs.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
            Lokasi Pembangkit
          </label>
          <select
            value={lokasiFilter}
            onChange={(e) => onChangeLokasiFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Lokasi</option>
            {allLokasis.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
            Filter Jabatan
          </label>
          <select
            value={jabatanFilter}
            onChange={(e) => onChangeJabatanFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jabatan</option>
            {allJabatans.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
            Kategori Aktivitas
          </label>
          <select
            value={kategoriFilter}
            onChange={(e) => onChangeKategoriFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Kategori</option>
            {allKategoris.map((kat) => (
              <option key={kat} value={kat}>
                {kat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
            Position Grade
          </label>
          <select
            value={gradeFilter}
            onChange={(e) => onChangeGradeFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Grade</option>
            {allGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col items-start lg:items-end justify-end gap-1.5">
          {hasFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            >
              Reset Filter
            </button>
          )}
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            Efektif: {fmt(evaluation.effectiveWorkTime.waktuKerjaEfektifJam, 1)} Jam/Org/Thn
          </span>
        </div>
      </div>

      {/* 10 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          title="Total Aktivitas Kerja"
          value={k.totalAktivitas}
          unit="Aktivitas"
          subtitle={`${evaluation.jabatanEvaluations.length} jabatan teranalisis`}
          icon={Activity}
          accent="navy"
          onClick={() => onNavigateTab('master')}
        />
        <MetricCard
          title="Total Workhour (Jam)"
          value={fmt(k.totalWorkhourJam, 0)}
          unit="Jam/Thn"
          subtitle={`${fmt(k.totalWorkhourMenit, 0)} menit/tahun`}
          icon={Clock}
          accent="blue"
          onClick={() => onNavigateTab('master')}
        />
        <MetricCard
          title="Kebutuhan Personel WLA"
          value={k.totalKebutuhanPersonelWla}
          unit="Orang"
          subtitle={`Pembanding FTK Ideal: ${k.totalFtkIdeal} org`}
          icon={Users}
          accent="cyan"
          onClick={() => onNavigateTab('comparison')}
        />
        <MetricCard
          title="Existing Aktif (PLN + TAD)"
          value={k.totalPegawaiEksisting}
          unit="Orang"
          subtitle={`${k.totalExistingPln} PLN · ${k.totalExistingTad} TAD`}
          icon={UserCheck}
          accent="blue"
          onClick={() => onNavigateTab('comparison')}
        />
        <MetricCard
          title="Total GAP (Keb − Eks)"
          value={k.totalGapPersonel > 0 ? `+${k.totalGapPersonel}` : k.totalGapPersonel}
          unit="Orang"
          subtitle={
            k.totalGapPersonel > 0
              ? `Kekurangan ${k.totalGapPersonel} personel`
              : k.totalGapPersonel < 0
              ? `Surplus ${Math.abs(k.totalGapPersonel)} personel`
              : 'Kebutuhan terpenuhi pas'
          }
          icon={AlertTriangle}
          accent={k.totalGapPersonel > 0 ? 'red' : k.totalGapPersonel === 0 ? 'emerald' : 'cyan'}
          onClick={() => onNavigateTab('kajian')}
        />
        <MetricCard
          title="Pemenuhan Kebutuhan"
          value={`${k.persentasePemenuhanKebutuhan}%`}
          subtitle="Rasio Existing vs WLA"
          icon={Percent}
          accent={
            k.persentasePemenuhanKebutuhan >= 95
              ? 'emerald'
              : k.persentasePemenuhanKebutuhan >= 75
              ? 'yellow'
              : 'red'
          }
        />
        <MetricCard
          title="Utilisasi Rata-rata"
          value={`${k.tingkatUtilisasiRataRata}%`}
          subtitle="Beban kerja vs kapasitas efektif"
          icon={Gauge}
          accent={
            k.tingkatUtilisasiRataRata > 110
              ? 'red'
              : k.tingkatUtilisasiRataRata >= 80
              ? 'emerald'
              : 'amber'
          }
        />
        <MetricCard
          title="Bidang Beban Tertinggi"
          value={
            k.bidangBebanTertinggi
              ? `${fmt(k.bidangBebanTertinggi.jam, 0)} Jam`
              : '-'
          }
          subtitle={k.bidangBebanTertinggi?.label || 'Belum ada data'}
          icon={Building2}
          accent="navy"
          onClick={() => onNavigateTab('structure')}
        />
        <MetricCard
          title="Unit Kekurangan Tertinggi"
          value={
            k.unitGapTertinggi
              ? k.unitGapTertinggi.gapPersonel > 0
                ? `+${k.unitGapTertinggi.gapPersonel} Org`
                : '0 Defisit'
              : '-'
          }
          subtitle={k.unitGapTertinggi?.label || 'Seimbang'}
          icon={TrendingDown}
          accent={k.unitGapTertinggi && k.unitGapTertinggi.gapPersonel > 0 ? 'red' : 'emerald'}
          onClick={() => onNavigateTab('kajian')}
        />
        <MetricCard
          title="Utilisasi Jabatan Tertinggi"
          value={
            k.jabatanUtilisasiTertinggi
              ? `${k.jabatanUtilisasiTertinggi.utilisasiPct}%`
              : '-'
          }
          subtitle={
            k.jabatanUtilisasiTertinggi
              ? `${k.jabatanUtilisasiTertinggi.namaJabatan} · ${k.jabatanUtilisasiTertinggi.unitKerja}`
              : 'Belum ada data'
          }
          icon={Flame}
          accent={
            k.jabatanUtilisasiTertinggi && k.jabatanUtilisasiTertinggi.utilisasiPct > 110
              ? 'red'
              : 'amber'
          }
          onClick={() => onNavigateTab('risk')}
        />
      </div>

      {/* Quick Action Strip to Kajian BAB I-VII */}
      {evaluation.autoRecommendations.length > 0 && (
        <div className="corporate-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <BookOpen size={17} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold text-[#173B65] dark:text-white">
                {evaluation.autoRecommendations.length} Rekomendasi Pemenuhan SDM &amp; Kajian Resmi (BAB I–VII) Tersedia
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Total kekurangan posisi kritis: {k.totalKekuranganPersonel} org · Risiko Tinggi/Ekstrem: {k.riskHighOrExtremeCount} item · Siap ekspor Word (.docx) &amp; PDF.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('kajian')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap shrink-0"
          >
            <BookOpen size={14} />
            Buka Kajian &amp; Prioritas SDM
          </button>
        </div>
      )}

      {/* Row 1 Charts: Total Workhour per Bidang & Kebutuhan WLA vs Existing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Total Workhour per Bidang (Jam/Tahun)"
          subtitle="Akumulasi manhour aktivitas kerja per bidang organisasi"
          icon={BarChart3}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={workhourPerBidangData}
                margin={{ top: 10, right: 16, left: -4, bottom: 26 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={56}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  formatter={(val: any) => [`${fmt(Number(val), 1)} Jam`, 'Total Workhour']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                />
                <Bar dataKey="jam" name="Workhour (Jam/Thn)" fill="#0072BC" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Kebutuhan Personel WLA vs Existing Aktif"
          subtitle="Perbandingan jumlah tenaga kerja dibutuhkan vs ketersediaan PLN + TAD"
          icon={Users}
          action={
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setChartScope('bidang')}
                className={cn(
                  'px-2.5 py-1 rounded-lg transition-colors',
                  chartScope === 'bidang'
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                Per Bidang
              </button>
              <button
                type="button"
                onClick={() => setChartScope('unit')}
                className={cn(
                  'px-2.5 py-1 rounded-lg transition-colors',
                  chartScope === 'unit'
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                Per Unit
              </button>
            </div>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={headcountCompareData}
                margin={{ top: 10, right: 16, left: -12, bottom: 26 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={56}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="kebutuhanWla" name="Kebutuhan WLA" fill="#173B65" radius={[6, 6, 0, 0]} />
                <Bar dataKey="eksisting" name="Existing Aktif" fill="#0072BC" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Row 2 Charts: GAP per Unit & Top Aktivitas Beban Tertinggi */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="GAP Personel per Unit Kerja (Kebutuhan − Existing)"
          subtitle="Positif (> 0) = Kekurangan Personel · Nol (0) = Terpenuhi · Negatif (< 0) = Surplus"
          icon={TrendingDown}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gapUnitData} margin={{ top: 10, right: 16, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <ReferenceLine y={0} stroke="#94A3B8" />
                <Tooltip
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                />
                <Bar dataKey="gap" name="GAP (Kebutuhan - Existing)" radius={[6, 6, 0, 0]}>
                  {gapUnitData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.gap > 0 ? '#DC2626' : entry.gap === 0 ? '#059669' : '#0284C7'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Distribusi Aktivitas Beban Kerja Terbesar"
          subtitle="Top aktivitas berdasarkan total jam kerja (manhour/tahun)"
          icon={Flame}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topActivityData}
                layout="vertical"
                margin={{ top: 6, right: 20, left: 10, bottom: 6 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={175}
                  tick={{ fontSize: 10, fill: '#334155' }}
                />
                <Tooltip
                  formatter={(val: any) => [`${fmt(Number(val), 1)} Jam/Thn`, 'Workhour']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                />
                <Bar dataKey="jam" name="Jam/Tahun" fill="#0284C7" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Row 3: Perbandingan WLA vs FTK Ideal, Kategori Aktivitas & Heatmap Utilisasi */}
      <div className="grid grid-cols-1 lg:grid-cols-6 gap-6">
        <SectionCard
          className="lg:col-span-2"
          title="Komparasi WLA vs FTK Ideal vs Existing"
          subtitle="Validasi hasil kajian beban kerja terhadap formasi FTK Ideal"
          icon={Layers}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wlaVsFtkData} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '10.5px' }} />
                <Bar dataKey="Kebutuhan WLA" fill="#173B65" radius={[4, 4, 0, 0]} />
                <Bar dataKey="FTK Ideal" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Existing Aktif" fill="#0072BC" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          className="lg:col-span-2"
          title="Komposisi Kategori Aktivitas"
          subtitle="Distribusi beban kerja berdasarkan klasifikasi jenis aktivitas"
          icon={Tag}
        >
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {evaluation.byKategoriAktivitas.map((cat) => (
              <div key={cat.kategori} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-[#173B65] dark:text-slate-200 truncate">
                    {cat.kategori}
                  </span>
                  <span className="font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums shrink-0">
                    {fmt(cat.totalWorkhourJam, 0)} jam ({cat.pctOfTotal}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#0072BC] rounded-full transition-all"
                    style={{ width: `${Math.min(100, cat.pctOfTotal)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          className="lg:col-span-2"
          title="Heatmap Utilisasi Jabatan"
          subtitle="Intensitas beban kerja terhadap kapasitas efektif pegawai"
          icon={Gauge}
        >
          <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto pr-1">
            {evaluation.heatmapCells.slice(0, 14).map((cell, idx) => {
              const u = cell.utilisasiPct;
              const tone =
                u >= 115
                  ? 'bg-red-50 dark:bg-red-950/45 border-red-200 dark:border-red-800/70 text-red-900 dark:text-red-200'
                  : u >= 95
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
                  : u >= 70
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
                  : 'bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border-[#72C8F1]/40 text-[#173B65] dark:text-[#72C8F1]';

              return (
                <div key={idx} className={cn('p-2.5 rounded-xl border transition-all', tone)}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-extrabold leading-snug line-clamp-1">
                      {cell.namaJabatan}
                    </p>
                    <span className="text-xs font-extrabold tabular-nums shrink-0">
                      {u}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] opacity-85 mt-1 tabular-nums">
                    <span className="truncate">
                      {cell.unitKerja} · {cell.lokasiPembangkit || cell.bidang}
                    </span>
                    <span className="font-bold shrink-0">
                      WLA {cell.kebutuhanWla} / Eks {cell.eksisting}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};

export default WlaDashboardTab;
