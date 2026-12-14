import {
  Employee,
  FtkFormationRecord,
  FtkFulfillmentStatus,
  FtkWorkforceFulfillmentType,
  FtkWorkforcePlanItem,
  FtkWorkforceScenario,
  SppdUnitWork,
} from '../types';
import {
  isEmployeeActiveInOrg,
  resolveEmployeeBidang,
  resolveEmployeeUnit,
} from '../data/orgUnits';
import { FTK_FULFILLMENT_TYPES, FTK_UNITS } from '../data/ftkConstants';

export type FtkUnitScope = 'ALL' | SppdUnitWork;

export interface EvaluatedFtkFormation {
  formation: FtkFormationRecord;
  eksistingAktual: number;
  effectiveEksisting: number;
  eksistingSource: 'simap' | 'manual';
  matchedEmployees: Employee[];
  gap: number;
  fulfillmentPct: number;
  statusKebutuhan: FtkFulfillmentStatus;
  plannedQty: number;
  plannedItems: FtkWorkforcePlanItem[];
  projectedEksisting: number;
  projectedGap: number;
  projectedFulfillmentPct: number;
}

export interface FtkAggregateMetrics {
  totalIdeal: number;
  totalEksisting: number;
  totalAktualSimap: number;
  totalGap: number;
  totalShortageHeadcount: number;
  totalSurplusHeadcount: number;
  totalFormasi: number;
  formasiTerpenuhi: number;
  formasiKekurangan: number;
  formasiKelebihan: number;
  fulfillmentPct: number;
  totalPlanned: number;
  projectedEksisting: number;
  projectedGap: number;
  projectedFulfillmentPct: number;
}

export interface FtkGroupBreakdown extends FtkAggregateMetrics {
  key: string;
  label: string;
}

export interface FtkYearlyPlanPoint {
  tahun: number;
  totalRencana: number;
  byStatus: Record<string, number>;
  byType: Record<FtkWorkforceFulfillmentType, number>;
  byPeriode: Record<string, number>;
}

export interface FtkAutoInsight {
  id: string;
  severity: 'red' | 'green' | 'yellow' | 'blue';
  title: string;
  detail: string;
  metric?: string;
}

export interface FtkScenarioComparisonRow {
  scenario: FtkWorkforceScenario;
  totalPlans: number;
  totalRencanaQty: number;
  qty2026: number;
  qty2027: number;
  projectedEksisting: number;
  projectedGap: number;
  projectedFulfillmentPct: number;
  gapReductionPct: number;
}

export interface FtkWorkspaceEvaluation {
  unitScope: FtkUnitScope;
  evaluatedFormations: EvaluatedFtkFormation[];
  metrics: FtkAggregateMetrics;
  byUnit: FtkGroupBreakdown[];
  byBidang: FtkGroupBreakdown[];
  byJenjang: FtkGroupBreakdown[];
  byGrade: FtkGroupBreakdown[];
  topShortages: EvaluatedFtkFormation[];
  fulfilledFormations: EvaluatedFtkFormation[];
  surplusFormations: EvaluatedFtkFormation[];
  unmatchedActiveEmployees: Employee[];
  activeEmployeesInScopeCount: number;
  yearlyPlanSummary: FtkYearlyPlanPoint[];
  scenarioPlans: FtkWorkforcePlanItem[];
  scenarioComparisons: FtkScenarioComparisonRow[];
  insights: FtkAutoInsight[];
}

export const normalizeFtkText = (val?: string | null): string =>
  (val || '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bdan\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeFtkUnit = (val?: string | null): SppdUnitWork => {
  const s = (val || '').toLowerCase();
  if (s.includes('sei raya') || s.includes('sungai raya') || s.includes('ulsr')) {
    return 'ULPLTD Sei Raya';
  }
  if (s.includes('siantan') || s.includes('ulst')) {
    return 'ULPLTG/D Siantan';
  }
  if (s.includes('ketapang') || s.includes('ulkp')) {
    return 'ULPLTD Ketapang';
  }
  if (s.includes('sanggau') || s.includes('sintang') || s.includes('ulss')) {
    return 'ULPLTD Sanggau dan Sintang';
  }
  return 'UP Kapuas';
};

export const buildFormationDedupeKey = (
  unitKerja: SppdUnitWork,
  bidang: string,
  namaJabatan: string,
  positionGrade: string
): string => {
  const raw = [
    normalizeFtkText(unitKerja),
    normalizeFtkText(bidang),
    normalizeFtkText(namaJabatan),
    normalizeFtkText(positionGrade),
  ].join('|');
  return raw.slice(0, 250) || 'default-key';
};

export const computeGapAndStatus = (
  ftkIdeal: number,
  effectiveEksisting: number
): {
  gap: number;
  fulfillmentPct: number;
  statusKebutuhan: FtkFulfillmentStatus;
} => {
  const safeIdeal = Math.max(0, Number(ftkIdeal) || 0);
  const safeEksisting = Math.max(0, Number(effectiveEksisting) || 0);
  const gap = safeIdeal - safeEksisting;

  const fulfillmentPct =
    safeIdeal > 0
      ? Math.round((safeEksisting / safeIdeal) * 1000) / 10
      : safeEksisting > 0
      ? 100
      : 0;

  const statusKebutuhan: FtkFulfillmentStatus =
    gap > 0
      ? 'Kekurangan Pegawai'
      : gap === 0
      ? 'Formasi Terpenuhi'
      : 'Kelebihan Pegawai';

  return { gap, fulfillmentPct, statusKebutuhan };
};

const tokenOverlapScore = (a: string, b: string): number => {
  const tokensA = new Set(normalizeFtkText(a).split(' ').filter(Boolean));
  const tokensB = new Set(normalizeFtkText(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) shared += 1;
  });
  return (2 * shared) / (tokensA.size + tokensB.size);
};

const matchEmployeeToFormations = (
  formations: FtkFormationRecord[],
  activeEmployees: Employee[]
): {
  matchedByFormationId: Map<string, Employee[]>;
  unmatchedEmployees: Employee[];
} => {
  const matchedByFormationId = new Map<string, Employee[]>();
  formations.forEach((f) => matchedByFormationId.set(f.formationId, []));

  const unmatchedEmployees: Employee[] = [];

  for (const emp of activeEmployees) {
    const empUnit = resolveEmployeeUnit(emp);
    const empJabatanNorm = normalizeFtkText(emp.jabatanLengkap);
    const empBidangNorm = normalizeFtkText(resolveEmployeeBidang(emp));
    const empGradeNorm = normalizeFtkText(emp.positionGrade);

    if (!empJabatanNorm) {
      unmatchedEmployees.push(emp);
      continue;
    }

    const unitCandidates = formations.filter((f) => f.unitKerja === empUnit && f.isActive);
    if (unitCandidates.length === 0) {
      unmatchedEmployees.push(emp);
      continue;
    }

    // Score each candidate formation deterministically
    let bestFormation: FtkFormationRecord | null = null;
    let bestScore = 0;

    for (const candidate of unitCandidates) {
      const fJabNorm = normalizeFtkText(candidate.namaJabatan);
      const fBidNorm = normalizeFtkText(candidate.bidang);
      const fGradeNorm = normalizeFtkText(candidate.positionGrade);

      let score = 0;
      if (fJabNorm === empJabatanNorm) {
        score = 100;
      } else if (
        fJabNorm.length >= 5 &&
        empJabatanNorm.length >= 5 &&
        (fJabNorm.includes(empJabatanNorm) || empJabatanNorm.includes(fJabNorm))
      ) {
        score = 80;
      } else {
        const overlap = tokenOverlapScore(fJabNorm, empJabatanNorm);
        if (overlap >= 0.72) {
          score = Math.round(overlap * 75);
        }
      }

      if (score === 0) continue;

      if (fBidNorm && empBidangNorm && (fBidNorm === empBidangNorm || fBidNorm.includes(empBidangNorm) || empBidangNorm.includes(fBidNorm))) {
        score += 12;
      }
      if (fGradeNorm && empGradeNorm && fGradeNorm === empGradeNorm) {
        score += 8;
      }

      if (score > bestScore) {
        bestScore = score;
        bestFormation = candidate;
      }
    }

    if (bestFormation && bestScore >= 55) {
      const list = matchedByFormationId.get(bestFormation.formationId) || [];
      list.push(emp);
      matchedByFormationId.set(bestFormation.formationId, list);
    } else {
      unmatchedEmployees.push(emp);
    }
  }

  return { matchedByFormationId, unmatchedEmployees };
};

const emptyMetrics = (): FtkAggregateMetrics => ({
  totalIdeal: 0,
  totalEksisting: 0,
  totalAktualSimap: 0,
  totalGap: 0,
  totalShortageHeadcount: 0,
  totalSurplusHeadcount: 0,
  totalFormasi: 0,
  formasiTerpenuhi: 0,
  formasiKekurangan: 0,
  formasiKelebihan: 0,
  fulfillmentPct: 0,
  totalPlanned: 0,
  projectedEksisting: 0,
  projectedGap: 0,
  projectedFulfillmentPct: 0,
});

export const aggregateEvaluatedFormations = (
  items: EvaluatedFtkFormation[]
): FtkAggregateMetrics => {
  const m = emptyMetrics();
  items.forEach((item) => {
    m.totalIdeal += item.formation.ftkIdeal;
    m.totalEksisting += item.effectiveEksisting;
    m.totalAktualSimap += item.eksistingAktual;
    m.totalFormasi += 1;
    m.totalPlanned += item.plannedQty;
    if (item.gap > 0) {
      m.formasiKekurangan += 1;
      m.totalShortageHeadcount += item.gap;
    } else if (item.gap === 0) {
      m.formasiTerpenuhi += 1;
    } else {
      m.formasiKelebihan += 1;
      m.totalSurplusHeadcount += Math.abs(item.gap);
    }
  });

  m.totalGap = m.totalIdeal - m.totalEksisting;
  m.fulfillmentPct =
    m.totalIdeal > 0
      ? Math.round((m.totalEksisting / m.totalIdeal) * 1000) / 10
      : m.totalEksisting > 0
      ? 100
      : 0;
  m.projectedEksisting = m.totalEksisting + m.totalPlanned;
  m.projectedGap = m.totalIdeal - m.projectedEksisting;
  m.projectedFulfillmentPct =
    m.totalIdeal > 0
      ? Math.round((m.projectedEksisting / m.totalIdeal) * 1000) / 10
      : m.projectedEksisting > 0
      ? 100
      : 0;

  return m;
};

const groupEvaluatedBy = (
  items: EvaluatedFtkFormation[],
  getKey: (item: EvaluatedFtkFormation) => string
): FtkGroupBreakdown[] => {
  const buckets = new Map<string, EvaluatedFtkFormation[]>();
  items.forEach((item) => {
    const key = getKey(item).trim() || 'Lainnya';
    const arr = buckets.get(key) || [];
    arr.push(item);
    buckets.set(key, arr);
  });

  return Array.from(buckets.entries())
    .map(([key, bucket]) => ({
      key,
      label: key,
      ...aggregateEvaluatedFormations(bucket),
    }))
    .sort((a, b) => b.totalGap - a.totalGap || b.totalIdeal - a.totalIdeal || a.label.localeCompare(b.label));
};

const buildYearlySummary = (
  plans: FtkWorkforcePlanItem[],
  years: number[] = [2026, 2027]
): FtkYearlyPlanPoint[] => {
  const allYears = Array.from(
    new Set([...years, ...plans.map((p) => p.targetTahun).filter((y) => y >= 2024 && y <= 2050)])
  ).sort((a, b) => a - b);

  return allYears.map((tahun) => {
    const yearPlans = plans.filter((p) => p.targetTahun === tahun && p.statusUsulan !== 'Ditunda');
    const byStatus: Record<string, number> = {};
    const byPeriode: Record<string, number> = {};
    const byType = FTK_FULFILLMENT_TYPES.reduce((acc, t) => {
      acc[t] = 0;
      return acc;
    }, {} as Record<FtkWorkforceFulfillmentType, number>);

    let totalRencana = 0;
    yearPlans.forEach((p) => {
      const qty = Math.max(0, Number(p.rencanaPemenuhan) || 0);
      totalRencana += qty;
      byStatus[p.statusUsulan] = (byStatus[p.statusUsulan] || 0) + qty;
      byPeriode[p.targetPeriode] = (byPeriode[p.targetPeriode] || 0) + qty;
      byType[p.jenisPemenuhan] = (byType[p.jenisPemenuhan] || 0) + qty;
    });

    return { tahun, totalRencana, byStatus, byType, byPeriode };
  });
};

export const evaluateFtkWorkspace = (params: {
  formations: FtkFormationRecord[];
  employees: Employee[];
  plans: FtkWorkforcePlanItem[];
  scenarios: FtkWorkforceScenario[];
  unitScope: FtkUnitScope;
  selectedScenarioId: string;
}): FtkWorkspaceEvaluation => {
  const { formations, employees, plans, scenarios, unitScope, selectedScenarioId } = params;

  const activeFormations = formations.filter((f) => f.isActive !== false);
  const activeEmployees = employees.filter(isEmployeeActiveInOrg);

  // Match all active employees across ALL active formations first so no employee is double-counted
  const { matchedByFormationId, unmatchedEmployees } = matchEmployeeToFormations(
    activeFormations,
    activeEmployees
  );

  const scopedFormations =
    unitScope === 'ALL'
      ? activeFormations
      : activeFormations.filter((f) => f.unitKerja === unitScope);

  const scopedEmployees =
    unitScope === 'ALL'
      ? activeEmployees
      : activeEmployees.filter((e) => resolveEmployeeUnit(e) === unitScope);

  const scopedUnmatched =
    unitScope === 'ALL'
      ? unmatchedEmployees
      : unmatchedEmployees.filter((e) => resolveEmployeeUnit(e) === unitScope);

  const activeScenarioPlans = plans.filter(
    (p) =>
      (!selectedScenarioId || p.scenarioId === selectedScenarioId) &&
      (unitScope === 'ALL' || p.unitKerja === unitScope)
  );

  // Link plans to formations deterministically
  const plansByFormationId = new Map<string, FtkWorkforcePlanItem[]>();
  activeScenarioPlans.forEach((plan) => {
    if (plan.statusUsulan === 'Ditunda') return;
    let targetFormationId = plan.formationId || null;
    if (!targetFormationId) {
      const matched = scopedFormations.find(
        (f) =>
          f.unitKerja === plan.unitKerja &&
          normalizeFtkText(f.namaJabatan) === normalizeFtkText(plan.namaJabatan)
      );
      targetFormationId = matched?.formationId || null;
    }
    if (targetFormationId) {
      const list = plansByFormationId.get(targetFormationId) || [];
      list.push(plan);
      plansByFormationId.set(targetFormationId, list);
    }
  });

  const evaluatedFormations: EvaluatedFtkFormation[] = scopedFormations
    .map((formation) => {
      const matchedEmps = matchedByFormationId.get(formation.formationId) || [];
      const eksistingAktual = matchedEmps.length;
      const effectiveEksisting = formation.useManualEksisting
        ? Math.max(0, Number(formation.manualEksisting) || 0)
        : eksistingAktual;

      const { gap, fulfillmentPct, statusKebutuhan } = computeGapAndStatus(
        formation.ftkIdeal,
        effectiveEksisting
      );

      const linkedPlans = plansByFormationId.get(formation.formationId) || [];
      const plannedQty = linkedPlans.reduce(
        (sum, p) => sum + Math.max(0, Number(p.rencanaPemenuhan) || 0),
        0
      );

      const projectedEksisting = effectiveEksisting + plannedQty;
      const projected = computeGapAndStatus(formation.ftkIdeal, projectedEksisting);

      return {
        formation,
        eksistingAktual,
        effectiveEksisting,
        eksistingSource: (formation.useManualEksisting ? 'manual' : 'simap') as 'simap' | 'manual',
        matchedEmployees: matchedEmps,
        gap,
        fulfillmentPct,
        statusKebutuhan,
        plannedQty,
        plannedItems: linkedPlans,
        projectedEksisting,
        projectedGap: projected.gap,
        projectedFulfillmentPct: projected.fulfillmentPct,
      };
    })
    .sort((a, b) => a.formation.nomorUrut - b.formation.nomorUrut || a.formation.unitKerja.localeCompare(b.formation.unitKerja));

  // Unlinked plans also contribute to totalPlanned if no specific formation was matched
  const unlinkedPlanQty = activeScenarioPlans
    .filter((p) => {
      if (p.statusUsulan === 'Ditunda') return false;
      if (p.formationId && scopedFormations.some((f) => f.formationId === p.formationId)) return false;
      return !scopedFormations.some(
        (f) =>
          f.unitKerja === p.unitKerja &&
          normalizeFtkText(f.namaJabatan) === normalizeFtkText(p.namaJabatan)
      );
    })
    .reduce((sum, p) => sum + Math.max(0, Number(p.rencanaPemenuhan) || 0), 0);

  const metrics = aggregateEvaluatedFormations(evaluatedFormations);
  if (unlinkedPlanQty > 0) {
    metrics.totalPlanned += unlinkedPlanQty;
    metrics.projectedEksisting = metrics.totalEksisting + metrics.totalPlanned;
    metrics.projectedGap = metrics.totalIdeal - metrics.projectedEksisting;
    metrics.projectedFulfillmentPct =
      metrics.totalIdeal > 0
        ? Math.round((metrics.projectedEksisting / metrics.totalIdeal) * 1000) / 10
        : metrics.projectedEksisting > 0
        ? 100
        : 0;
  }

  // Unit breakdown always ensures all 5 units appear cleanly when unitScope === 'ALL'
  const rawByUnit = groupEvaluatedBy(evaluatedFormations, (e) => e.formation.unitKerja);
  const byUnit =
    unitScope === 'ALL'
      ? FTK_UNITS.map(
          (unit) =>
            rawByUnit.find((u) => u.key === unit) || {
              key: unit,
              label: unit,
              ...emptyMetrics(),
            }
        )
      : rawByUnit;

  const byBidang = groupEvaluatedBy(evaluatedFormations, (e) => e.formation.bidang);
  const byJenjang = groupEvaluatedBy(evaluatedFormations, (e) => e.formation.jenjangJabatan);
  const byGrade = groupEvaluatedBy(
    evaluatedFormations,
    (e) => e.formation.positionGrade || 'Belum Diisi'
  );

  const topShortages = evaluatedFormations
    .filter((e) => e.gap > 0)
    .sort((a, b) => b.gap - a.gap || a.fulfillmentPct - b.fulfillmentPct);

  const fulfilledFormations = evaluatedFormations.filter((e) => e.gap === 0);
  const surplusFormations = evaluatedFormations
    .filter((e) => e.gap < 0)
    .sort((a, b) => a.gap - b.gap);

  const yearlyPlanSummary = buildYearlySummary(activeScenarioPlans, [2026, 2027]);

  // Multi-scenario comparison across ALL scenarios
  const scenarioComparisons: FtkScenarioComparisonRow[] = scenarios.map((sc) => {
    const scPlans = plans.filter(
      (p) =>
        p.scenarioId === sc.scenarioId &&
        p.statusUsulan !== 'Ditunda' &&
        (unitScope === 'ALL' || p.unitKerja === unitScope)
    );
    const totalRencanaQty = scPlans.reduce(
      (sum, p) => sum + Math.max(0, Number(p.rencanaPemenuhan) || 0),
      0
    );
    const qty2026 = scPlans
      .filter((p) => p.targetTahun === 2026)
      .reduce((sum, p) => sum + Math.max(0, Number(p.rencanaPemenuhan) || 0), 0);
    const qty2027 = scPlans
      .filter((p) => p.targetTahun === 2027)
      .reduce((sum, p) => sum + Math.max(0, Number(p.rencanaPemenuhan) || 0), 0);

    const projectedEksisting = metrics.totalEksisting + totalRencanaQty;
    const projectedGap = metrics.totalIdeal - projectedEksisting;
    const projectedFulfillmentPct =
      metrics.totalIdeal > 0
        ? Math.round((projectedEksisting / metrics.totalIdeal) * 1000) / 10
        : projectedEksisting > 0
        ? 100
        : 0;
    const gapReductionPct =
      metrics.totalShortageHeadcount > 0
        ? Math.min(
            100,
            Math.round((totalRencanaQty / metrics.totalShortageHeadcount) * 1000) / 10
          )
        : 100;

    return {
      scenario: sc,
      totalPlans: scPlans.length,
      totalRencanaQty,
      qty2026,
      qty2027,
      projectedEksisting,
      projectedGap,
      projectedFulfillmentPct,
      gapReductionPct,
    };
  });

  // Auto Insights for Analisis Kebutuhan SDM
  const insights: FtkAutoInsight[] = [];

  if (topShortages.length > 0) {
    const top = topShortages[0];
    insights.push({
      id: 'insight-top-shortage',
      severity: 'red',
      title: 'Jabatan Prioritas Kekurangan Terbesar',
      detail: `${top.formation.namaJabatan} (${top.formation.unitKerja}) membutuhkan ${top.gap} pegawai tambahan (Ideal ${top.formation.ftkIdeal}, Eksisting ${top.effectiveEksisting}).`,
      metric: `GAP +${top.gap}`,
    });
  }

  const lowestBidang = [...byBidang]
    .filter((b) => b.totalIdeal > 0)
    .sort((a, b) => a.fulfillmentPct - b.fulfillmentPct)[0];
  if (lowestBidang) {
    insights.push({
      id: 'insight-lowest-bidang',
      severity: lowestBidang.fulfillmentPct < 80 ? 'red' : 'yellow',
      title: 'Bidang dengan Pemenuhan Terendah',
      detail: `${lowestBidang.label} memiliki tingkat pemenuhan ${lowestBidang.fulfillmentPct}% dengan kekurangan bersih ${lowestBidang.totalGap} posisi.`,
      metric: `${lowestBidang.fulfillmentPct}%`,
    });
  }

  const highestGapUnit = [...byUnit]
    .filter((u) => u.totalIdeal > 0)
    .sort((a, b) => b.totalGap - a.totalGap)[0];
  if (highestGapUnit && highestGapUnit.totalGap > 0) {
    insights.push({
      id: 'insight-highest-unit',
      severity: 'red',
      title: 'Unit dengan GAP Kekurangan Tertinggi',
      detail: `${highestGapUnit.label} mencatat GAP ${highestGapUnit.totalGap} pegawai (Pemenuhan ${highestGapUnit.fulfillmentPct}%).`,
      metric: `GAP ${highestGapUnit.totalGap}`,
    });
  }

  insights.push({
    id: 'insight-fulfilled',
    severity: 'green',
    title: 'Formasi Jabatan Sudah Terpenuhi',
    detail: `${metrics.formasiTerpenuhi} dari ${metrics.totalFormasi} formasi jabatan telah mencapai rasio pemenuhan ideal 100%.`,
    metric: `${metrics.formasiTerpenuhi} Formasi`,
  });

  if (surplusFormations.length > 0) {
    insights.push({
      id: 'insight-surplus',
      severity: 'yellow',
      title: 'Potensi Redistribusi Kelebihan Pegawai',
      detail: `Terdapat ${metrics.formasiKelebihan} formasi surplus (+${metrics.totalSurplusHeadcount} pegawai) yang dapat dipertimbangkan untuk mutasi internal/redistribusi.`,
      metric: `+${metrics.totalSurplusHeadcount} Surplus`,
    });
  }

  const p2026 = yearlyPlanSummary.find((y) => y.tahun === 2026)?.totalRencana || 0;
  const p2027 = yearlyPlanSummary.find((y) => y.tahun === 2027)?.totalRencana || 0;
  insights.push({
    id: 'insight-projection-2026-2027',
    severity: 'blue',
    title: 'Proyeksi Pemenuhan & Penurunan GAP (2026–2027)',
    detail: `Rencana pemenuhan tercatat ${p2026} pegawai di tahun 2026 dan ${p2027} pegawai di tahun 2027. Pemenuhan diproyeksikan naik dari ${metrics.fulfillmentPct}% menjadi ${metrics.projectedFulfillmentPct}%.`,
    metric: `${metrics.fulfillmentPct}% → ${metrics.projectedFulfillmentPct}%`,
  });

  if (scopedUnmatched.length > 0) {
    insights.push({
      id: 'insight-unmatched-emp',
      severity: 'blue',
      title: 'Pegawai Aktif Belum Terpetakan ke Formasi FTK',
      detail: `${scopedUnmatched.length} pegawai aktif di database SIMAP belum cocok dengan nama jabatan pada Master FTK Ideal.`,
      metric: `${scopedUnmatched.length} Pegawai`,
    });
  }

  return {
    unitScope,
    evaluatedFormations,
    metrics,
    byUnit,
    byBidang,
    byJenjang,
    byGrade,
    topShortages,
    fulfilledFormations,
    surplusFormations,
    unmatchedActiveEmployees: scopedUnmatched,
    activeEmployeesInScopeCount: scopedEmployees.length,
    yearlyPlanSummary,
    scenarioPlans: activeScenarioPlans,
    scenarioComparisons,
    insights,
  };
};
