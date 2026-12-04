import React, { useMemo, useState } from 'react';
import {
  Building2,
  GitBranch,
  ArrowRight,
  Users,
  Clock,
  Layers,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { SppdUnitWork } from '../../types';
import {
  WLA_UNITS,
  WLA_UNIT_SHORT_LABELS,
  WLA_UP_KAPUAS_BIDANG_STRUCTURE,
  WLA_UL_BIDANG_STRUCTURE,
} from '../../data/wlaConstants';
import { WlaWorkspaceEvaluation, normalizeWlaText } from '../../lib/wlaEngine';
import { SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface WlaUnitStructureTabProps {
  evaluation: WlaWorkspaceEvaluation;
  unitScope: 'ALL' | SppdUnitWork;
  onSelectUnitScope: (scope: 'ALL' | SppdUnitWork) => void;
  onDrillDown: (unit: SppdUnitWork, bidang?: string) => void;
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const WlaUnitStructureTab: React.FC<WlaUnitStructureTabProps> = ({
  evaluation,
  unitScope,
  onSelectUnitScope,
  onDrillDown,
}) => {
  const [selectedUl, setSelectedUl] = useState<SppdUnitWork>('ULPLTD Sei Raya');

  const upKapuasBreakdown = useMemo(() => {
    const upPositions = evaluation.jabatanEvaluations.filter((j) => j.unitKerja === 'UP Kapuas');
    return WLA_UP_KAPUAS_BIDANG_STRUCTURE.map((node) => {
      const nodeBidNorm = normalizeWlaText(node.bidang);
      const matched = upPositions.filter((p) => normalizeWlaText(p.bidang) === nodeBidNorm);

      const subRows = node.subBidangs.map((sub) => {
        const subNorm = normalizeWlaText(sub);
        const subMatched = matched.filter(
          (p) =>
            normalizeWlaText(p.subBidang) === subNorm ||
            (node.subBidangs.length === 1 && normalizeWlaText(p.bidang) === nodeBidNorm)
        );
        const workhourJam =
          Math.round(subMatched.reduce((s, x) => s + x.totalWorkhourJam, 0) * 100) / 100;
        const kebutuhanWla = subMatched.reduce((s, x) => s + x.kebutuhanPersonelWla, 0);
        const eksisting = subMatched.reduce((s, x) => s + x.pegawaiEksisting, 0);
        const ftkIdeal = subMatched.reduce((s, x) => s + x.ftkIdeal, 0);
        const activityCount = subMatched.reduce((s, x) => s + x.activityCount, 0);
        return {
          subBidang: sub,
          jabatanCount: subMatched.length,
          activityCount,
          workhourJam,
          kebutuhanWla,
          eksisting,
          ftkIdeal,
          gap: eksisting - kebutuhanWla,
        };
      });

      const totalWorkhourJam =
        Math.round(matched.reduce((s, x) => s + x.totalWorkhourJam, 0) * 100) / 100;
      const totalKebutuhanWla = matched.reduce((s, x) => s + x.kebutuhanPersonelWla, 0);
      const totalEksisting = matched.reduce((s, x) => s + x.pegawaiEksisting, 0);
      const totalFtk = matched.reduce((s, x) => s + x.ftkIdeal, 0);
      const totalActivities = matched.reduce((s, x) => s + x.activityCount, 0);

      return {
        bidang: node.bidang,
        subRows,
        jabatanCount: matched.length,
        totalActivities,
        totalWorkhourJam,
        totalKebutuhanWla,
        totalEksisting,
        totalFtk,
        gap: totalEksisting - totalKebutuhanWla,
      };
    });
  }, [evaluation.jabatanEvaluations]);

  const ulUnits = WLA_UNITS.filter((u) => u !== 'UP Kapuas');

  const ulBreakdown = useMemo(() => {
    const posList = evaluation.jabatanEvaluations.filter((j) => j.unitKerja === selectedUl);
    return WLA_UL_BIDANG_STRUCTURE.map((node) => {
      const nodeNorm = normalizeWlaText(node.bidang);
      const matched = posList.filter((p) => normalizeWlaText(p.bidang) === nodeNorm);
      const workhourJam =
        Math.round(matched.reduce((s, x) => s + x.totalWorkhourJam, 0) * 100) / 100;
      const kebutuhanWla = matched.reduce((s, x) => s + x.kebutuhanPersonelWla, 0);
      const eksisting = matched.reduce((s, x) => s + x.pegawaiEksisting, 0);
      const ftkIdeal = matched.reduce((s, x) => s + x.ftkIdeal, 0);
      const activityCount = matched.reduce((s, x) => s + x.activityCount, 0);
      return {
        bidang: node.bidang,
        subBidangs: node.subBidangs,
        jabatanCount: matched.length,
        activityCount,
        workhourJam,
        kebutuhanWla,
        eksisting,
        ftkIdeal,
        gap: eksisting - kebutuhanWla,
      };
    });
  }, [evaluation.jabatanEvaluations, selectedUl]);

  return (
    <div className="space-y-6">
      {/* 5-Unit Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {WLA_UNITS.map((unit) => {
          const summary = evaluation.byUnit.find((u) => u.label === unit);
          const selected = unitScope === unit;
          const gap = summary?.totalGapPersonel ?? 0;
          return (
            <div
              key={unit}
              onClick={() => onSelectUnitScope(selected ? 'ALL' : unit)}
              className={cn(
                'corporate-card p-4 cursor-pointer transition-all hover:border-[#0072BC]/50',
                selected && 'ring-2 ring-[#0072BC] border-[#0072BC]'
              )}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center shrink-0">
                    <Building2 size={15} />
                  </div>
                  <h4 className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                    {WLA_UNIT_SHORT_LABELS[unit]}
                  </h4>
                </div>
                {gap < 0 ? (
                  <AlertTriangle size={14} className="text-red-500 shrink-0" />
                ) : (
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                <div>
                  <p className="text-slate-400 font-semibold">Workhour</p>
                  <p className="font-extrabold text-[#173B65] dark:text-slate-100">
                    {fmt(summary?.totalWorkhourJam || 0, 0)} Jam
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-semibold">Aktivitas / Jabatan</p>
                  <p className="font-extrabold text-[#173B65] dark:text-slate-100">
                    {summary?.activityCount || 0} / {summary?.jabatanCount || 0}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-semibold">Kebutuhan WLA</p>
                  <p className="font-extrabold text-[#0072BC] dark:text-[#72C8F1]">
                    {summary?.totalKebutuhanWla || 0} Org
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-semibold">Eks / GAP</p>
                  <p
                    className={cn(
                      'font-extrabold',
                      gap < 0
                        ? 'text-red-600 dark:text-red-400'
                        : gap > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    {summary?.totalEksisting || 0} ({gap > 0 ? `+${gap}` : gap})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDrillDown(unit);
                }}
                className="mt-3 w-full py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] inline-flex items-center justify-center gap-1 transition-colors"
              >
                Lihat Aktivitas Unit <ArrowRight size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Section A: Struktur Organisasi WLA UP Kapuas (7 Bidang / 18 Node) */}
      <SectionCard
        title="A. Struktur Organisasi Beban Kerja UP Kapuas (Bidang & Subbidang)"
        subtitle="Pemetaan Manager UP, Bidang Operasi, Pemeliharaan, Engineering, Business Support, K3 & Keamanan, dan Lingkungan"
        icon={GitBranch}
        action={
          <button
            type="button"
            onClick={() => onDrillDown('UP Kapuas')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65]"
          >
            Buka Master UP Kapuas <ArrowRight size={13} />
          </button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {upKapuasBreakdown.map((blk) => (
            <div
              key={blk.bidang}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#091426] overflow-hidden"
            >
              <div className="px-4 py-3 bg-white dark:bg-[#0E1A2E] border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                    {blk.bidang}
                  </h4>
                  <p className="text-[10px] font-semibold text-slate-400 tabular-nums">
                    {blk.jabatanCount} Jabatan · {blk.totalActivities} Aktivitas ·{' '}
                    {fmt(blk.totalWorkhourJam, 0)} Jam/Thn
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 font-semibold">WLA / Eks</p>
                    <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                      {blk.totalKebutuhanWla} / {blk.totalEksisting}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDrillDown('UP Kapuas', blk.bidang)}
                    className="p-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#0072BC] hover:text-white transition-colors"
                    title={`Filter aktivitas ${blk.bidang}`}
                  >
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {blk.subRows.map((sub) => (
                  <div
                    key={sub.subBidang}
                    className="px-4 py-2.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-700 dark:text-slate-200 truncate">
                        {sub.subBidang}
                      </p>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        {sub.activityCount} aktivitas · FTK Ideal: {sub.ftkIdeal} org
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums font-bold">
                      <span className="text-slate-600 dark:text-slate-300">
                        {fmt(sub.workhourJam, 0)} Jam
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1]">
                        WLA {sub.kebutuhanWla}
                      </span>
                      <span
                        className={cn(
                          'min-w-[52px] text-right',
                          sub.gap < 0
                            ? 'text-red-600 dark:text-red-400'
                            : sub.gap > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        GAP {sub.gap > 0 ? `+${sub.gap}` : sub.gap}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Section B: Struktur Bidang pada 4 Unit Layanan */}
      <SectionCard
        title="B. Struktur Bidang Unit Layanan (ULPLTD / ULPLTG-D)"
        subtitle="Pilih Unit Layanan untuk meninjau rincian beban kerja per bidang (Manager UL, Operasi, Pemeliharaan, K3L)"
        icon={Layers}
        action={
          <div className="flex flex-wrap gap-1.5">
            {ulUnits.map((ul) => (
              <button
                key={ul}
                type="button"
                onClick={() => setSelectedUl(ul)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors',
                  selectedUl === ul
                    ? 'bg-[#0072BC] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
                )}
              >
                {WLA_UNIT_SHORT_LABELS[ul]}
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Bidang Unit Layanan</th>
                <th className="py-2.5 px-3">Subbidang Cakupan</th>
                <th className="py-2.5 px-3 text-right">Jabatan</th>
                <th className="py-2.5 px-3 text-right">Aktivitas</th>
                <th className="py-2.5 px-3 text-right">Total Workhour</th>
                <th className="py-2.5 px-3 text-right">Kebutuhan WLA</th>
                <th className="py-2.5 px-3 text-right">Eksisting SIMAP</th>
                <th className="py-2.5 px-3 text-right">GAP (Eks–WLA)</th>
                <th className="py-2.5 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {ulBreakdown.map((row) => (
                <tr key={row.bidang} className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-bold text-[#173B65] dark:text-slate-100">
                    {row.bidang}
                  </td>
                  <td className="py-3 px-3 text-[11px] text-slate-500 dark:text-slate-400">
                    {row.subBidangs.join(' · ')}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums">
                    {row.jabatanCount}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums">
                    {row.activityCount}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-[#173B65] dark:text-slate-100 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="text-[#0072BC]" />
                      {fmt(row.workhourJam, 1)} Jam
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users size={12} />
                      {row.kebutuhanWla} Org
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums">
                    {row.eksisting} Org
                  </td>
                  <td
                    className={cn(
                      'py-3 px-3 text-right font-extrabold tabular-nums',
                      row.gap < 0
                        ? 'text-red-600 dark:text-red-400'
                        : row.gap > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    {row.gap > 0 ? `+${row.gap}` : row.gap}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDrillDown(selectedUl, row.bidang)}
                      className="px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#0072BC] hover:text-white transition-colors"
                    >
                      Buka
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default WlaUnitStructureTab;
