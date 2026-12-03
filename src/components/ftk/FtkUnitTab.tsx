import React, { useState } from 'react';
import { Building2, Layers, Award, Briefcase, Users } from 'lucide-react';
import { SectionCard } from '../common/DashboardUI';
import { FTK_UNITS, FTK_UNIT_SHORT_LABELS } from '../../data/ftkConstants';
import { FtkUnitScope, FtkWorkspaceEvaluation } from '../../lib/ftkEngine';
import { cn } from '../../lib/utils';

interface FtkUnitTabProps {
  evaluation: FtkWorkspaceEvaluation;
  unitScope: FtkUnitScope;
  onChangeUnitScope: (scope: FtkUnitScope) => void;
  allUnitsSummary: FtkWorkspaceEvaluation;
}

const FtkUnitTab: React.FC<FtkUnitTabProps> = ({
  evaluation,
  unitScope,
  onChangeUnitScope,
  allUnitsSummary,
}) => {
  const [breakdownView, setBreakdownView] = useState<'bidang' | 'jenjang' | 'grade' | 'jabatan'>('bidang');

  const unitCards = [
    {
      scope: 'ALL' as FtkUnitScope,
      title: 'UP Kapuas (Gabungan)',
      subtitle: 'Seluruh 5 Unit Pembangkitan',
      metrics: allUnitsSummary.metrics,
    },
    ...FTK_UNITS.map((unit) => {
      const found = allUnitsSummary.byUnit.find((u) => u.key === unit);
      return {
        scope: unit as FtkUnitScope,
        title: FTK_UNIT_SHORT_LABELS[unit],
        subtitle: unit,
        metrics: found || {
          totalIdeal: 0,
          totalEksisting: 0,
          totalGap: 0,
          fulfillmentPct: 0,
          totalFormasi: 0,
        },
      };
    }),
  ];

  const activeGroups =
    breakdownView === 'bidang'
      ? evaluation.byBidang
      : breakdownView === 'jenjang'
      ? evaluation.byJenjang
      : evaluation.byGrade;

  return (
    <div className="space-y-6">
      {/* Unit Cards Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {unitCards.map((card) => {
          const isSelected = unitScope === card.scope;
          const m = card.metrics;
          return (
            <button
              key={card.scope}
              type="button"
              onClick={() => onChangeUnitScope(card.scope)}
              className={cn(
                'text-left p-4 rounded-2xl border transition-all',
                isSelected
                  ? 'bg-[#173B65] text-white border-[#173B65] shadow-lg'
                  : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/60'
              )}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <Building2
                  size={15}
                  className={isSelected ? 'text-[#F9D423]' : 'text-[#0072BC] dark:text-[#72C8F1]'}
                />
                <span
                  className={cn(
                    'text-[10px] font-extrabold px-2 py-0.5 rounded-md tabular-nums',
                    isSelected
                      ? 'bg-white/15 text-white'
                      : m.fulfillmentPct >= 95
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  )}
                >
                  {m.fulfillmentPct}%
                </span>
              </div>
              <p
                className={cn(
                  'text-xs font-extrabold truncate',
                  isSelected ? 'text-white' : 'text-[#173B65] dark:text-slate-100'
                )}
              >
                {card.title}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-1 text-[10px]">
                <div>
                  <span className={isSelected ? 'text-white/70' : 'text-slate-400'}>Ideal</span>
                  <p className="font-extrabold tabular-nums text-xs">{m.totalIdeal}</p>
                </div>
                <div>
                  <span className={isSelected ? 'text-white/70' : 'text-slate-400'}>Ekst</span>
                  <p className="font-extrabold tabular-nums text-xs">{m.totalEksisting}</p>
                </div>
                <div>
                  <span className={isSelected ? 'text-white/70' : 'text-slate-400'}>GAP</span>
                  <p
                    className={cn(
                      'font-extrabold tabular-nums text-xs',
                      !isSelected &&
                        (m.totalGap > 0
                          ? 'text-red-600 dark:text-red-400'
                          : m.totalGap === 0
                          ? 'text-emerald-600'
                          : 'text-amber-600')
                    )}
                  >
                    {m.totalGap > 0 ? `+${m.totalGap}` : m.totalGap}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Unit Summary Banner */}
      <div className="corporate-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
            Ringkasan Unit Terpilih
          </p>
          <h3 className="text-base font-extrabold text-[#173B65] dark:text-white mt-0.5">
            {unitScope === 'ALL' ? 'Gabungan Seluruh Unit UP Kapuas' : unitScope}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Kebutuhan Ideal</p>
            <p className="text-lg font-extrabold text-[#173B65] dark:text-white tabular-nums">
              {evaluation.metrics.totalIdeal} Org
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Eksisting</p>
            <p className="text-lg font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
              {evaluation.metrics.totalEksisting} Org
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">GAP Bersih</p>
            <p
              className={cn(
                'text-lg font-extrabold tabular-nums',
                evaluation.metrics.totalGap > 0
                  ? 'text-red-600 dark:text-red-400'
                  : evaluation.metrics.totalGap === 0
                  ? 'text-emerald-600'
                  : 'text-amber-600'
              )}
            >
              {evaluation.metrics.totalGap > 0
                ? `Kurang ${evaluation.metrics.totalGap}`
                : evaluation.metrics.totalGap === 0
                ? '0 (Terpenuhi)'
                : `Lebih ${Math.abs(evaluation.metrics.totalGap)}`}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Pemenuhan</p>
            <p className="text-lg font-extrabold text-[#173B65] dark:text-white tabular-nums">
              {evaluation.metrics.fulfillmentPct}%
            </p>
          </div>
        </div>
      </div>

      {/* Breakdown Dimension Selector */}
      <SectionCard
        title="Rincian Kebutuhan & GAP Unit"
        subtitle="Analisis komposisi formasi berdasarkan Bidang, Jenjang Jabatan, Position Grade, dan Jabatan"
        icon={Layers}
        action={
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-[11px] font-bold gap-1">
            {[
              { id: 'bidang', label: 'Per Bidang', icon: Layers },
              { id: 'jenjang', label: 'Per Jenjang', icon: Users },
              { id: 'grade', label: 'Position Grade', icon: Award },
              { id: 'jabatan', label: 'Per Jabatan', icon: Briefcase },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBreakdownView(t.id as any)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors',
                  breakdownView === t.id
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60'
                )}
              >
                <t.icon size={13} />
                {t.label}
              </button>
            ))}
          </div>
        }
        bodyClassName="p-0"
      >
        {breakdownView !== 'jabatan' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#11223B] text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3">
                    {breakdownView === 'bidang'
                      ? 'Bidang Kerja'
                      : breakdownView === 'jenjang'
                      ? 'Jenjang Jabatan'
                      : 'Position Grade'}
                  </th>
                  <th className="px-4 py-3 text-right">Formasi</th>
                  <th className="px-4 py-3 text-right">FTK Ideal</th>
                  <th className="px-4 py-3 text-right">FTK Eksisting</th>
                  <th className="px-4 py-3 text-right">GAP</th>
                  <th className="px-4 py-3 text-right">Rencana</th>
                  <th className="px-5 py-3 w-52">% Pemenuhan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeGroups.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Belum ada data formasi pada cakupan unit ini.
                    </td>
                  </tr>
                ) : (
                  activeGroups.map((g) => (
                    <tr
                      key={g.key}
                      className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-5 py-3 font-bold text-[#173B65] dark:text-slate-100">
                        {g.label}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                        {g.totalFormasi}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold">
                        {g.totalIdeal}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold text-[#0072BC] dark:text-[#72C8F1]">
                        {g.totalEksisting}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right tabular-nums font-extrabold',
                          g.totalGap > 0
                            ? 'text-red-600 dark:text-red-400'
                            : g.totalGap === 0
                            ? 'text-emerald-600'
                            : 'text-amber-600'
                        )}
                      >
                        {g.totalGap > 0 ? `+${g.totalGap}` : g.totalGap}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-indigo-600 dark:text-indigo-300 font-bold">
                        {g.totalPlanned}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                g.fulfillmentPct >= 100
                                  ? 'bg-emerald-500'
                                  : g.fulfillmentPct >= 75
                                  ? 'bg-[#0072BC]'
                                  : 'bg-red-500'
                              )}
                              style={{ width: `${Math.min(100, g.fulfillmentPct)}%` }}
                            />
                          </div>
                          <span className="w-12 text-right font-bold tabular-nums">
                            {g.fulfillmentPct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#11223B] text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3">Unit Kerja</th>
                  <th className="px-4 py-3">Bidang</th>
                  <th className="px-4 py-3">Formasi Jabatan</th>
                  <th className="px-4 py-3">Jenjang &amp; Grade</th>
                  <th className="px-4 py-3 text-right">Ideal</th>
                  <th className="px-4 py-3 text-right">Eksisting</th>
                  <th className="px-4 py-3 text-right">GAP</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {evaluation.evaluatedFormations.map((ev) => (
                  <tr
                    key={ev.formation.formationId}
                    className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      {ev.formation.unitKerja}
                    </td>
                    <td className="px-4 py-3">{ev.formation.bidang}</td>
                    <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">
                      {ev.formation.namaJabatan}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {ev.formation.jenjangJabatan} · {ev.formation.positionGrade}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      {ev.formation.ftkIdeal}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0072BC] dark:text-[#72C8F1]">
                      {ev.effectiveEksisting}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right font-extrabold tabular-nums',
                        ev.gap > 0
                          ? 'text-red-600 dark:text-red-400'
                          : ev.gap === 0
                          ? 'text-emerald-600'
                          : 'text-amber-600'
                      )}
                    >
                      {ev.gap > 0 ? `+${ev.gap}` : ev.gap}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[10px] font-bold',
                          ev.statusKebutuhan === 'Kekurangan Pegawai'
                            ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : ev.statusKebutuhan === 'Formasi Terpenuhi'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        )}
                      >
                        {ev.statusKebutuhan}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default FtkUnitTab;
