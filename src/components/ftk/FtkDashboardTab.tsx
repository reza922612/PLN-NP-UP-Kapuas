import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  Users,
  UserCheck,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  Percent,
  Upload,
  Sparkles,
  CalendarClock,
  BarChart3,
} from 'lucide-react';
import { MetricCard, SectionCard, EmptyState } from '../common/DashboardUI';
import { FtkWorkspaceEvaluation } from '../../lib/ftkEngine';
import { FTK_UNIT_SHORT_LABELS } from '../../data/ftkConstants';
import { SppdUnitWork } from '../../types';
import { cn } from '../../lib/utils';

interface FtkDashboardTabProps {
  evaluation: FtkWorkspaceEvaluation;
  scenarioName: string;
  canManage: boolean;
  onOpenImport: () => void;
  onSeedTemplates: () => Promise<void>;
  onNavigateSubTab: (tab: 'master' | 'planning' | 'analysis' | 'unit') => void;
}

const DONUT_COLORS = ['#059669', '#DC2626', '#D97706'];

const FtkDashboardTab: React.FC<FtkDashboardTabProps> = ({
  evaluation,
  scenarioName,
  canManage,
  onOpenImport,
  onSeedTemplates,
  onNavigateSubTab,
}) => {
  const [compareMode, setCompareMode] = useState<'unit' | 'bidang'>('unit');
  const [seeding, setSeeding] = useState(false);

  const m = evaluation.metrics;

  if (evaluation.evaluatedFormations.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          icon={Briefcase}
          title="Belum Ada Data Master FTK Ideal"
          description="Mulai dengan mengimpor file Excel FTK Ideal SIMAP.xlsx atau muat template standar formasi 5 unit UP Kapuas untuk melihat dashboard GAP Analysis & Workforce Planning."
          action={
            canManage ? (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
                >
                  <Upload size={15} />
                  Impor Excel FTK Ideal
                </button>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={async () => {
                    setSeeding(true);
                    try {
                      await onSeedTemplates();
                    } finally {
                      setSeeding(false);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 text-xs font-bold hover:bg-[#72C8F1]/20 disabled:opacity-50"
                >
                  <Sparkles size={15} />
                  {seeding ? 'Memuat Template...' : 'Muat Template Standar UP Kapuas'}
                </button>
              </div>
            ) : undefined
          }
        />
      </SectionCard>
    );
  }

  const idealVsEksistingData = (compareMode === 'unit' ? evaluation.byUnit : evaluation.byBidang)
    .slice(0, 10)
    .map((item) => ({
      name:
        compareMode === 'unit'
          ? FTK_UNIT_SHORT_LABELS[item.label as SppdUnitWork] || item.label
          : item.label.replace(/^Bidang\s+/i, ''),
      fullLabel: item.label,
      ideal: item.totalIdeal,
      eksisting: item.totalEksisting,
      gap: item.totalGap,
    }));

  const donutData = [
    { name: 'Formasi Terpenuhi', value: m.formasiTerpenuhi },
    { name: 'Kekurangan Pegawai', value: m.formasiKekurangan },
    { name: 'Kelebihan Pegawai', value: m.formasiKelebihan },
  ].filter((d) => d.value > 0);

  const gapPerBidangData = evaluation.byBidang.slice(0, 10).map((b) => ({
    name: b.label.replace(/^Bidang\s+/i, ''),
    fullLabel: b.label,
    gap: b.totalGap,
    ideal: b.totalIdeal,
    eksisting: b.totalEksisting,
  }));

  const gapPerUnitData = evaluation.byUnit.map((u) => ({
    name: FTK_UNIT_SHORT_LABELS[u.label as SppdUnitWork] || u.label,
    fullLabel: u.label,
    gap: u.totalGap,
    pemenuhan: u.fulfillmentPct,
  }));

  const topShortageData = evaluation.topShortages.slice(0, 8).map((ev) => ({
    name:
      ev.formation.namaJabatan.length > 26
        ? `${ev.formation.namaJabatan.slice(0, 24)}…`
        : ev.formation.namaJabatan,
    fullLabel: `${ev.formation.namaJabatan} (${ev.formation.unitKerja})`,
    gap: ev.gap,
    ideal: ev.formation.ftkIdeal,
    eksisting: ev.effectiveEksisting,
  }));

  const planningChartData = evaluation.yearlyPlanSummary.map((y) => ({
    tahun: String(y.tahun),
    'Mutasi Internal & Eksternal':
      (y.byType['Mutasi Internal'] || 0) + (y.byType['Mutasi Eksternal'] || 0),
    'Rekrutmen & Penggantian':
      (y.byType['Rekrutmen Pegawai'] || 0) + (y.byType['Penggantian Pegawai'] || 0),
    'TAD & Collaboration':
      (y.byType['Tenaga Alih Daya (TAD)'] || 0) +
      (y.byType['Workforce Collaboration'] || 0),
    'Redistribusi & Lainnya':
      (y.byType['Pengembangan atau Redistribusi Pegawai'] || 0) +
      (y.byType['Rencana Pemenuhan Lainnya'] || 0),
    totalRencana: y.totalRencana,
  }));

  return (
    <div className="space-y-6">
      {/* 8 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total FTK Ideal"
          value={m.totalIdeal}
          unit="Orang"
          subtitle="Kebutuhan formasi standar"
          icon={Users}
          accent="navy"
          onClick={() => onNavigateSubTab('master')}
        />
        <MetricCard
          title="Total FTK Eksisting"
          value={m.totalEksisting}
          unit="Orang"
          subtitle={`Aktual SIMAP: ${m.totalAktualSimap} pegawai aktif`}
          icon={UserCheck}
          accent="blue"
          onClick={() => onNavigateSubTab('master')}
        />
        <MetricCard
          title="Total GAP Pegawai"
          value={m.totalGap > 0 ? `+${m.totalGap}` : m.totalGap}
          unit="Selisih"
          subtitle={
            m.totalGap > 0
              ? `Kekurangan bersih ${m.totalGap} orang`
              : m.totalGap < 0
              ? `Surplus bersih ${Math.abs(m.totalGap)} orang`
              : 'Kebutuhan terpenuhi seimbang'
          }
          icon={AlertTriangle}
          accent={m.totalGap > 0 ? 'red' : m.totalGap === 0 ? 'emerald' : 'amber'}
          onClick={() => onNavigateSubTab('analysis')}
        />
        <MetricCard
          title="Persentase Pemenuhan"
          value={`${m.fulfillmentPct}%`}
          subtitle={`Proyeksi rencana: ${m.projectedFulfillmentPct}%`}
          icon={Percent}
          accent={m.fulfillmentPct >= 95 ? 'emerald' : m.fulfillmentPct >= 75 ? 'yellow' : 'red'}
          onClick={() => onNavigateSubTab('planning')}
        />
        <MetricCard
          title="Jumlah Formasi Jabatan"
          value={m.totalFormasi}
          unit="Formasi"
          subtitle="Jabatan aktif terpantau"
          icon={Briefcase}
          accent="cyan"
          onClick={() => onNavigateSubTab('master')}
        />
        <MetricCard
          title="Formasi Terpenuhi"
          value={m.formasiTerpenuhi}
          unit="Formasi"
          subtitle="GAP = 0 (Sesuai standar)"
          icon={CheckCircle2}
          accent="emerald"
        />
        <MetricCard
          title="Formasi Kekurangan"
          value={m.formasiKekurangan}
          unit="Formasi"
          subtitle={`Total defisit ${m.totalShortageHeadcount} orang`}
          icon={TrendingDown}
          accent="red"
          onClick={() => onNavigateSubTab('planning')}
        />
        <MetricCard
          title="Formasi Kelebihan"
          value={m.formasiKelebihan}
          unit="Formasi"
          subtitle={`Total surplus ${m.totalSurplusHeadcount} orang`}
          icon={TrendingUp}
          accent="amber"
        />
      </div>

      {/* Row 1: Ideal vs Eksisting & Donut Pemenuhan */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard
          className="lg:col-span-2"
          title="FTK Ideal vs FTK Eksisting"
          subtitle={`Perbandingan kebutuhan dan ketersediaan pegawai per ${compareMode === 'unit' ? 'Unit Layanan' : 'Bidang'}`}
          icon={BarChart3}
          action={
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setCompareMode('unit')}
                className={cn(
                  'px-2.5 py-1 rounded-lg transition-colors',
                  compareMode === 'unit'
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                Per Unit
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('bidang')}
                className={cn(
                  'px-2.5 py-1 rounded-lg transition-colors',
                  compareMode === 'bidang'
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                Per Bidang
              </button>
            </div>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={idealVsEksistingData} margin={{ top: 10, right: 16, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="ideal" name="FTK Ideal" fill="#173B65" radius={[6, 6, 0, 0]} />
                <Bar dataKey="eksisting" name="FTK Eksisting" fill="#0072BC" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Komposisi Pemenuhan Formasi"
          subtitle={`Rasio pemenuhan keseluruhan ${m.fulfillmentPct}%`}
          icon={Percent}
        >
          <div className="h-72 w-full flex flex-col items-center justify-center relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData.length > 0 ? donutData : [{ name: 'Kosong', value: 1 }]}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {(donutData.length > 0 ? donutData : [{ name: 'Kosong', value: 1 }]).map(
                    (_, idx) => (
                      <Cell
                        key={idx}
                        fill={donutData.length > 0 ? DONUT_COLORS[idx % DONUT_COLORS.length] : '#CBD5E1'}
                      />
                    )
                  )}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute top-[39%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
              <p className="text-xl font-extrabold text-[#173B65] dark:text-white tabular-nums">
                {m.fulfillmentPct}%
              </p>
              <p className="text-[10px] font-bold uppercase text-slate-400">Terpenuhi</p>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Row 2: Gap Analysis per Bidang & Gap Analysis per Unit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Gap Analysis per Bidang"
          subtitle="Nilai positif (+) menandakan kekurangan pegawai, negatif (-) menandakan surplus"
          icon={AlertTriangle}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gapPerBidangData} margin={{ top: 10, right: 16, left: -12, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={52}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <ReferenceLine y={0} stroke="#94A3B8" />
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                <Bar dataKey="gap" name="GAP Pegawai" radius={[6, 6, 0, 0]}>
                  {gapPerBidangData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.gap > 0 ? '#DC2626' : entry.gap === 0 ? '#059669' : '#D97706'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Gap Analysis per Unit Layanan"
          subtitle="Sebaran GAP kebutuhan pegawai pada 5 unit UP Kapuas"
          icon={TrendingDown}
          action={
            <button
              type="button"
              onClick={() => onNavigateSubTab('unit')}
              className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
            >
              Detail per Unit →
            </button>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gapPerUnitData} margin={{ top: 10, right: 16, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <ReferenceLine y={0} stroke="#94A3B8" />
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                <Bar dataKey="gap" name="GAP Unit" radius={[6, 6, 0, 0]}>
                  {gapPerUnitData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.gap > 0 ? '#DC2626' : entry.gap === 0 ? '#059669' : '#0072BC'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Row 3: Top Ranking Kekurangan & Grafik Perencanaan 2026-2027 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Ranking Jabatan Kekurangan Pegawai Terbesar"
          subtitle="Prioritas formasi dengan defisit tertinggi"
          icon={TrendingDown}
        >
          {topShortageData.length === 0 ? (
            <div className="py-12 text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Seluruh formasi jabatan pada cakupan ini telah terpenuhi (tidak ada kekurangan).
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topShortageData}
                  layout="vertical"
                  margin={{ top: 6, right: 20, left: 10, bottom: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={160}
                    tick={{ fontSize: 10.5, fill: '#334155' }}
                  />
                  <Tooltip
                    formatter={(val: any) => [`Kurang ${val} Pegawai`, 'GAP']}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                    contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                  />
                  <Bar dataKey="gap" name="Kekurangan (Org)" fill="#DC2626" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Perencanaan Kebutuhan Pegawai (2026–2027)"
          subtitle={`Skenario aktif: ${scenarioName} · Total rencana: ${m.totalPlanned} orang`}
          icon={CalendarClock}
          action={
            <button
              type="button"
              onClick={() => onNavigateSubTab('planning')}
              className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
            >
              Kelola Rencana →
            </button>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planningChartData} margin={{ top: 10, right: 16, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="tahun" tick={{ fontSize: 12, fontWeight: 700, fill: '#173B65' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '10.5px' }} />
                <Bar
                  dataKey="Rekrutmen & Penggantian"
                  stackId="a"
                  fill="#0072BC"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="Mutasi Internal & Eksternal"
                  stackId="a"
                  fill="#173B65"
                />
                <Bar dataKey="TAD & Collaboration" stackId="a" fill="#F9D423" />
                <Bar
                  dataKey="Redistribusi & Lainnya"
                  stackId="a"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};

export default FtkDashboardTab;
