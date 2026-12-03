import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Layers,
  CalendarClock,
  TrendingUp,
  UserCheck,
  CheckCircle2,
} from 'lucide-react';
import {
  FtkPlanProposalStatus,
  FtkWorkforceFulfillmentType,
  FtkWorkforcePlanItem,
  FtkWorkforceScenario,
} from '../../types';
import { FTK_FULFILLMENT_TYPES, FTK_PLAN_STATUS_OPTIONS } from '../../data/ftkConstants';
import { FtkWorkspaceEvaluation } from '../../lib/ftkEngine';
import { SectionCard, ConfirmDialog, EmptyState } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface FtkPlanningTabProps {
  evaluation: FtkWorkspaceEvaluation;
  scenarios: FtkWorkforceScenario[];
  selectedScenarioId: string;
  onSelectScenario: (scenarioId: string) => void;
  canManage: boolean;
  onAddScenario: () => void;
  onEditScenario: (scenario: FtkWorkforceScenario) => void;
  onDeleteScenario: (scenario: FtkWorkforceScenario) => Promise<void>;
  onAddPlan: () => void;
  onEditPlan: (plan: FtkWorkforcePlanItem) => void;
  onDeletePlan: (plan: FtkWorkforcePlanItem) => Promise<void>;
}

const FtkPlanningTab: React.FC<FtkPlanningTabProps> = ({
  evaluation,
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  canManage,
  onAddScenario,
  onEditScenario,
  onDeleteScenario,
  onAddPlan,
  onEditPlan,
  onDeletePlan,
}) => {
  const [search, setSearch] = useState('');
  const [filterYear, setFilterYear] = useState<'ALL' | number>('ALL');
  const [filterType, setFilterType] = useState<'ALL' | FtkWorkforceFulfillmentType>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | FtkPlanProposalStatus>('ALL');
  const [deletingPlan, setDeletingPlan] = useState<FtkWorkforcePlanItem | null>(null);
  const [deletingScenario, setDeletingScenario] = useState<FtkWorkforceScenario | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.scenarioId === selectedScenarioId) || scenarios[0],
    [scenarios, selectedScenarioId]
  );

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluation.scenarioPlans.filter((p) => {
      if (filterYear !== 'ALL' && p.targetTahun !== filterYear) return false;
      if (filterType !== 'ALL' && p.jenisPemenuhan !== filterType) return false;
      if (filterStatus !== 'ALL' && p.statusUsulan !== filterStatus) return false;
      if (!q) return true;
      return (
        p.namaJabatan.toLowerCase().includes(q) ||
        p.unitKerja.toLowerCase().includes(q) ||
        p.bidang.toLowerCase().includes(q) ||
        p.jenisPemenuhan.toLowerCase().includes(q) ||
        (p.kandidatNama || '').toLowerCase().includes(q) ||
        (p.catatan || '').toLowerCase().includes(q)
      );
    });
  }, [evaluation.scenarioPlans, search, filterYear, filterType, filterStatus]);

  const plan2026 = evaluation.yearlyPlanSummary.find((y) => y.tahun === 2026)?.totalRencana || 0;
  const plan2027 = evaluation.yearlyPlanSummary.find((y) => y.tahun === 2027)?.totalRencana || 0;

  const yearlyChartData = useMemo(
    () =>
      evaluation.yearlyPlanSummary.map((y) => ({
        tahun: String(y.tahun),
        Rekrutmen: y.byType['Rekrutmen Pegawai'] || 0,
        Mutasi: (y.byType['Mutasi Internal'] || 0) + (y.byType['Mutasi Eksternal'] || 0),
        Penggantian: y.byType['Penggantian Pegawai'] || 0,
        TAD: y.byType['Tenaga Alih Daya (TAD)'] || 0,
        Kolaborasi:
          (y.byType['Workforce Collaboration'] || 0) +
          (y.byType['Pengembangan atau Redistribusi Pegawai'] || 0) +
          (y.byType['Rencana Pemenuhan Lainnya'] || 0),
      })),
    [evaluation.yearlyPlanSummary]
  );

  const fulfillmentBreakdown = useMemo(() => {
    const map = new Map<FtkWorkforceFulfillmentType, number>();
    FTK_FULFILLMENT_TYPES.forEach((t) => map.set(t, 0));
    evaluation.scenarioPlans.forEach((p) => {
      if (p.statusUsulan === 'Ditunda') return;
      map.set(p.jenisPemenuhan, (map.get(p.jenisPemenuhan) || 0) + (p.rencanaPemenuhan || 0));
    });
    return FTK_FULFILLMENT_TYPES.map((t) => ({
      type: t,
      qty: map.get(t) || 0,
    }));
  }, [evaluation.scenarioPlans]);

  const handleConfirmDeletePlan = async () => {
    if (!deletingPlan) return;
    setBusyDelete(true);
    try {
      await onDeletePlan(deletingPlan);
      setDeletingPlan(null);
    } finally {
      setBusyDelete(false);
    }
  };

  const handleConfirmDeleteScenario = async () => {
    if (!deletingScenario) return;
    setBusyDelete(true);
    try {
      await onDeleteScenario(deletingScenario);
      setDeletingScenario(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Multi-Scenario Selector & Comparison */}
      <SectionCard
        title="Pemodelan & Perbandingan Skenario Workforce Planning (2026–2027)"
        subtitle="Bandingkan beberapa alternatif strategi pemenuhan GAP formasi tenaga kerja secara side-by-side"
        icon={Layers}
        action={
          canManage && (
            <button
              type="button"
              onClick={onAddScenario}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
            >
              <Plus size={14} />
              Skenario Baru
            </button>
          )
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {evaluation.scenarioComparisons.map((row) => {
              const sc = row.scenario;
              const isSelected = sc.scenarioId === activeScenario?.scenarioId;
              const isDefaultVirtual = sc.createdByUid === 'system';
              return (
                <div
                  key={sc.scenarioId}
                  onClick={() => onSelectScenario(sc.scenarioId)}
                  className={cn(
                    'p-4 rounded-xl border cursor-pointer transition-all space-y-3',
                    isSelected
                      ? 'bg-[#EAF6FC]/70 dark:bg-[#0072BC]/20 border-[#0072BC] dark:border-[#72C8F1] shadow-sm'
                      : 'bg-[#F8FBFD] dark:bg-[#091426] border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/40'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#173B65] dark:text-white truncate">
                          {sc.name}
                        </span>
                        {sc.isBaseline && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0072BC] text-white text-[9px] font-bold uppercase">
                            Baseline
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {sc.description || `Periode target ${sc.targetYearStart}–${sc.targetYearEnd}`}
                      </p>
                    </div>
                    {canManage && !isDefaultVirtual && (
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onEditScenario(sc)}
                          title="Edit Skenario"
                          className="p-1 rounded-lg text-[#0072BC] hover:bg-white dark:hover:bg-slate-800"
                        >
                          <Pencil size={13} />
                        </button>
                        {scenarios.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDeletingScenario(sc)}
                            title="Hapus Skenario"
                            className="p-1 rounded-lg text-red-600 hover:bg-white dark:hover:bg-slate-800"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Rencana</p>
                      <p className="font-extrabold text-[#173B65] dark:text-white tabular-nums">
                        {row.totalRencanaQty} Org
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Proyeksi GAP</p>
                      <p
                        className={cn(
                          'font-extrabold tabular-nums',
                          row.projectedGap > 0 ? 'text-red-600' : 'text-emerald-600'
                        )}
                      >
                        {row.projectedGap > 0 ? `+${row.projectedGap}` : row.projectedGap}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Pemenuhan</p>
                      <p className="font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                        {row.projectedFulfillmentPct}%
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Side-by-Side Scenario Matrix */}
          {evaluation.scenarioComparisons.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#11223B] text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5">Skenario</th>
                    <th className="px-4 py-2.5 text-right">Usulan</th>
                    <th className="px-4 py-2.5 text-right">Target 2026</th>
                    <th className="px-4 py-2.5 text-right">Target 2027</th>
                    <th className="px-4 py-2.5 text-right">Total Rencana</th>
                    <th className="px-4 py-2.5 text-right">Proyeksi Eksisting</th>
                    <th className="px-4 py-2.5 text-right">Proyeksi GAP</th>
                    <th className="px-4 py-2.5 text-right">Pemenuhan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {evaluation.scenarioComparisons.map((row) => {
                    const active = row.scenario.scenarioId === activeScenario?.scenarioId;
                    return (
                      <tr
                        key={row.scenario.scenarioId}
                        className={cn(
                          active
                            ? 'bg-[#EAF6FC]/40 dark:bg-[#0072BC]/10 font-semibold'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                        )}
                      >
                        <td className="px-4 py-2.5 font-bold text-[#173B65] dark:text-slate-100">
                          {row.scenario.name}
                          {active && (
                            <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] text-[#0072BC] dark:text-[#72C8F1]">
                              <CheckCircle2 size={11} /> Aktif
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{row.totalPlans} item</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{row.qty2026} Org</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{row.qty2027} Org</td>
                        <td className="px-4 py-2.5 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {row.totalRencanaQty} Org
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{row.projectedEksisting}</td>
                        <td
                          className={cn(
                            'px-4 py-2.5 text-right font-extrabold tabular-nums',
                            row.projectedGap > 0 ? 'text-red-600' : 'text-emerald-600'
                          )}
                        >
                          {row.projectedGap > 0 ? `+${row.projectedGap}` : row.projectedGap}
                        </td>
                        <td className="px-4 py-2.5 text-right font-extrabold tabular-nums">
                          {row.projectedFulfillmentPct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Yearly Summary & Chart 2026-2027 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-4">
          <div className="corporate-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Proyeksi Skenario Aktif
              </span>
              <TrendingUp size={16} className="text-[#0072BC]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/20">
                <p className="text-[10px] font-bold uppercase text-slate-500">Target 2026</p>
                <p className="text-xl font-extrabold text-[#173B65] dark:text-white tabular-nums">
                  {plan2026} Org
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40">
                <p className="text-[10px] font-bold uppercase text-slate-500">Target 2027</p>
                <p className="text-xl font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  {plan2027} Org
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500">Pemenuhan Aktual → Proyeksi:</span>
              <span className="font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                {evaluation.metrics.fulfillmentPct}% → {evaluation.metrics.projectedFulfillmentPct}%
              </span>
            </div>
          </div>

          <SectionCard
            title="Komposisi Jenis Pemenuhan"
            subtitle="Distribusi rencana berdasarkan skema"
            icon={CalendarClock}
            bodyClassName="p-4"
          >
            <div className="space-y-2">
              {fulfillmentBreakdown.map((item) => (
                <div
                  key={item.type}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <span className="text-slate-600 dark:text-slate-300 font-medium truncate pr-2">
                    {item.type}
                  </span>
                  <span className="font-extrabold text-[#173B65] dark:text-white tabular-nums shrink-0">
                    {item.qty} Org
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>

        <SectionCard
          title="Grafik Rencana Pemenuhan Pegawai 2026–2027"
          subtitle="Komposisi usulan per tahun dan kategori pemenuhan (tidak termasuk status Ditunda)"
          className="lg:col-span-2"
        >
          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="tahun" tick={{ fontSize: 12, fontWeight: 700, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Rekrutmen" stackId="a" fill="#0072BC" />
                <Bar dataKey="Mutasi" stackId="a" fill="#10B981" />
                <Bar dataKey="Penggantian" stackId="a" fill="#F59E0B" />
                <Bar dataKey="TAD" stackId="a" fill="#6366F1" />
                <Bar dataKey="Kolaborasi" stackId="a" fill="#72C8F1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Workforce Plan Items Table */}
      <SectionCard
        title={`Daftar Rencana Pemenuhan Pegawai — ${activeScenario?.name || 'Skenario Aktif'}`}
        subtitle={`Menampilkan ${filteredPlans.length} usulan pemenuhan pada cakupan unit terpilih`}
        icon={UserCheck}
        action={
          canManage && (
            <button
              type="button"
              onClick={onAddPlan}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
            >
              <Plus size={14} />
              Tambah Rencana Pemenuhan
            </button>
          )
        }
        bodyClassName="p-0"
      >
        {/* Filter Strip */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#F8FBFD]/60 dark:bg-[#091426]/40">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari jabatan, kandidat, atau catatan..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
            />
          </div>

          <select
            value={filterYear}
            onChange={(e) =>
              setFilterYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
            }
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Tahun Target</option>
            <option value={2026}>Tahun 2026</option>
            <option value={2027}>Tahun 2027</option>
            <option value={2028}>Tahun 2028</option>
          </select>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jenis Pemenuhan</option>
            {FTK_FULFILLMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Status Usulan</option>
            {FTK_PLAN_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {filteredPlans.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="Belum Ada Rencana Pemenuhan Pegawai"
            description="Tambahkan rencana rekrutmen, mutasi internal/eksternal, penggantian pegawai, atau TAD untuk menutup GAP formasi tahun 2026–2027."
            action={
              canManage && (
                <button
                  type="button"
                  onClick={onAddPlan}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold"
                >
                  <Plus size={14} />
                  Buat Rencana Pertama
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#11223B] text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Unit Kerja</th>
                  <th className="px-4 py-3">Bidang &amp; Formasi Jabatan</th>
                  <th className="px-4 py-3">Jenis Pemenuhan</th>
                  <th className="px-4 py-3 text-right">Rencana</th>
                  <th className="px-4 py-3">Target &amp; Gelombang</th>
                  <th className="px-4 py-3">Status Usulan</th>
                  <th className="px-4 py-3">Kandidat / Pengganti</th>
                  <th className="px-4 py-3">Catatan</th>
                  {canManage && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPlans.map((plan) => (
                  <tr
                    key={plan.planId}
                    className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {plan.unitKerja}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#173B65] dark:text-white">{plan.namaJabatan}</p>
                      <p className="text-[11px] text-slate-400">{plan.bidang}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold whitespace-nowrap">
                        {plan.jenisPemenuhan}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold tabular-nums text-[#173B65] dark:text-white">
                      {plan.rencanaPemenuhan} Org
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold tabular-nums text-[#173B65] dark:text-slate-200">
                        {plan.targetTahun}
                      </span>{' '}
                      <span className="text-slate-500">· {plan.targetPeriode}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[10px] font-bold',
                          plan.statusUsulan === 'Direalisasikan'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : plan.statusUsulan === 'Disetujui'
                            ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                            : plan.statusUsulan === 'Diajukan'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : plan.statusUsulan === 'Ditunda'
                            ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        )}
                      >
                        {plan.statusUsulan}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {plan.kandidatNama || '-'}
                    </td>
                    <td className="px-4 py-3 max-w-[180px] truncate text-slate-500" title={plan.catatan || ''}>
                      {plan.catatan || '-'}
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditPlan(plan)}
                            title="Edit Rencana"
                            className="p-1.5 rounded-lg text-[#0072BC] hover:bg-[#EAF6FC] dark:hover:bg-slate-800"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPlan(plan)}
                            title="Hapus Rencana"
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <ConfirmDialog
        open={Boolean(deletingPlan)}
        title="Hapus Rencana Pemenuhan?"
        description={
          deletingPlan ? (
            <>
              Usulan pemenuhan <strong>{deletingPlan.namaJabatan}</strong> ({deletingPlan.rencanaPemenuhan} org,{' '}
              {deletingPlan.jenisPemenuhan}) akan dihapus dari skenario ini.
            </>
          ) : (
            ''
          )
        }
        loading={busyDelete}
        onConfirm={handleConfirmDeletePlan}
        onCancel={() => setDeletingPlan(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingScenario)}
        title="Hapus Skenario Workforce Planning?"
        description={
          deletingScenario ? (
            <>
              Skenario <strong>{deletingScenario.name}</strong> akan dihapus. Pastikan tidak ada usulan aktif yang masih diperlukan pada skenario ini.
            </>
          ) : (
            ''
          )
        }
        loading={busyDelete}
        onConfirm={handleConfirmDeleteScenario}
        onCancel={() => setDeletingScenario(null)}
      />
    </div>
  );
};

export default FtkPlanningTab;
