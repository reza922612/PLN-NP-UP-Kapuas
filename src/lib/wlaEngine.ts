import {
  Employee,
  FtkFormationRecord,
  SppdUnitWork,
  WlaActivity,
  WlaRiskItem,
  WlaRiskLevel,
  WlaRoundingMode,
  WlaStudy,
  WlaWorkTimeParams,
} from '../types';
import {
  isEmployeeActiveInOrg,
  resolveEmployeeBidang,
  resolveEmployeeUnit,
} from '../data/orgUnits';
import {
  DEFAULT_WLA_WORKTIME_PARAMS,
  WLA_UNITS,
} from '../data/wlaConstants';

export type WlaUnitScope = 'ALL' | SppdUnitWork;
export type WlaHeadcountStatus =
  | 'Kekurangan Personel'
  | 'Kebutuhan Terpenuhi'
  | 'Kelebihan Personel';

export interface EffectiveWorkTimeResult {
  hariKerjaPertahun: number;
  totalHariPengurang: number;
  hariKerjaEfektif: number;
  jamKerjaPerHari: number;
  menitKerjaPerHari: number;
  waktuKerjaNormalMenit: number;
  waktuKerjaNormalJam: number;
  waktuSebelumAllowanceMenit: number;
  potonganAllowanceMenit: number;
  waktuKerjaEfektifMenit: number;
  waktuKerjaEfektifJam: number;
  persentaseWaktuEfektif: number;
}

export interface EvaluatedWlaActivity {
  activity: WlaActivity;
  totalWorkhourMenit: number;
  totalWorkhourJam: number;
  manhourPerTahun: number;
  duplicateGroupCount: number;
  isDuplicateActivity: boolean;
}

export interface WlaJabatanEvaluation {
  key: string;
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  activityCount: number;
  totalWorkhourMenit: number;
  totalWorkhourJam: number;
  manhourPerTahun: number;
  fteMentah: number;
  kebutuhanPersonelWla: number;
  pegawaiEksisting: number;
  matchedEmployees: Employee[];
  ftkIdeal: number;
  matchedFormationId: string | null;
  gapPersonel: number; // Eksisting - Kebutuhan WLA (Negatif = Kekurangan, 0 = Terpenuhi, Positif = Kelebihan)
  selisihWlaVsFtk: number; // Kebutuhan WLA - FTK Ideal
  statusKebutuhan: WlaHeadcountStatus;
  persentasePemenuhan: number;
  tingkatUtilisasiPct: number;
  topActivityName: string;
  topActivityMinutes: number;
}

export interface WlaAggregateSummary {
  key: string;
  label: string;
  activityCount: number;
  jabatanCount: number;
  totalWorkhourMenit: number;
  totalWorkhourJam: number;
  manhourPerTahun: number;
  fteMentahTotal: number;
  totalKebutuhanWla: number;
  totalEksisting: number;
  totalFtkIdeal: number;
  totalGapPersonel: number;
  selisihWlaVsFtk: number;
  persentasePemenuhan: number;
  tingkatUtilisasiPct: number;
  jabatanKekuranganCount: number;
  jabatanTerpenuhiCount: number;
  jabatanKelebihanCount: number;
}

export interface WlaHeatmapCell {
  unitKerja: SppdUnitWork;
  bidang: string;
  namaJabatan: string;
  totalWorkhourJam: number;
  utilisasiPct: number;
  kebutuhanWla: number;
  eksisting: number;
  gapPersonel: number;
}

export interface WlaDashboardKpis {
  totalAktivitas: number;
  totalWorkhourMenit: number;
  totalWorkhourJam: number;
  totalManhourPerTahun: number;
  totalKebutuhanPersonelWla: number;
  totalPegawaiEksisting: number;
  totalFtkIdeal: number;
  totalGapPersonel: number;
  persentasePemenuhanKebutuhan: number;
  tingkatUtilisasiRataRata: number;
  bidangBebanTertinggi: { label: string; jam: number; kebutuhanWla: number } | null;
  unitGapTertinggi: { label: string; gapPersonel: number; kekurangan: number } | null;
  aktivitasTerbesar: { namaAktivitas: string; namaJabatan: string; unitKerja: string; jam: number } | null;
  jabatanUtilisasiTertinggi: { namaJabatan: string; unitKerja: string; utilisasiPct: number; kebutuhanWla: number } | null;
  riskTotalCount: number;
  riskHighOrExtremeCount: number;
  riskOpenCount: number;
}

export interface WlaWorkspaceEvaluation {
  unitScope: WlaUnitScope;
  effectiveWorkTime: EffectiveWorkTimeResult;
  evaluatedActivities: EvaluatedWlaActivity[];
  duplicateActivityCount: number;
  jabatanEvaluations: WlaJabatanEvaluation[];
  byUnit: WlaAggregateSummary[];
  byBidang: WlaAggregateSummary[];
  bySubBidang: WlaAggregateSummary[];
  heatmapCells: WlaHeatmapCell[];
  kpis: WlaDashboardKpis;
  topWorkloadActivities: EvaluatedWlaActivity[];
  topUtilizationPositions: WlaJabatanEvaluation[];
  deficitPositions: WlaJabatanEvaluation[];
  surplusPositions: WlaJabatanEvaluation[];
  filteredRisks: WlaRiskItem[];
  unmatchedEmployeesInScope: Employee[];
}

export const normalizeWlaText = (val?: string | null): string =>
  (val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const normalizeWlaUnit = (val?: string | null): SppdUnitWork => {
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

export const buildWlaActivityDedupeKey = (
  studyId: string,
  unitKerja: SppdUnitWork,
  bidang: string,
  namaJabatan: string,
  namaAktivitas: string
): string => {
  const raw = [
    studyId,
    normalizeWlaText(unitKerja),
    normalizeWlaText(bidang),
    normalizeWlaText(namaJabatan),
    normalizeWlaText(namaAktivitas),
  ].join('|');
  return raw.slice(0, 315) || 'wla-act-key';
};

export const computeActivityWorkhourMinutes = (
  frekuensiPerTahun: number,
  waktuMenit: number,
  jumlahPersonelDibutuhkan: number
): number => {
  const freq = Math.max(0, Number(frekuensiPerTahun) || 0);
  const dur = Math.max(0, Number(waktuMenit) || 0);
  const pers = Math.max(0, Number(jumlahPersonelDibutuhkan) || 0);
  return Math.round(freq * dur * pers * 100) / 100;
};

export const computeEffectiveWorkTime = (
  params?: Partial<WlaWorkTimeParams> | null
): EffectiveWorkTimeResult => {
  const p = {
    ...DEFAULT_WLA_WORKTIME_PARAMS,
    ...(params || {}),
  };

  const hariKerjaPertahun = Math.max(1, Number(p.hariKerjaPertahun) || 260);
  const cutiTahunan = Math.max(0, Number(p.cutiTahunan) || 0);
  const cutiBesar = Math.max(0, Number(p.cutiBesar) || 0);
  const hariLiburNasional = Math.max(0, Number(p.hariLiburNasional) || 0);
  const estimasiSppdDinasLuar = Math.max(0, Number(p.estimasiSppdDinasLuar) || 0);
  const upacaraNasional = Math.max(0, Number(p.upacaraNasional) || 0);
  const kegiatanRutinPerusahaan = Math.max(0, Number(p.kegiatanRutinPerusahaan) || 0);
  const kelonggaranPribadiPct = Math.max(0, Math.min(50, Number(p.kelonggaranPribadiPct) || 0));
  const jamKerjaPerHari = Math.max(1, Number(p.jamKerjaPerHari) || 8);
  const menitKerjaPerHari =
    Number(p.menitKerjaPerHari) > 0 ? Number(p.menitKerjaPerHari) : jamKerjaPerHari * 60;

  const totalHariPengurang =
    cutiTahunan +
    cutiBesar +
    hariLiburNasional +
    estimasiSppdDinasLuar +
    upacaraNasional +
    kegiatanRutinPerusahaan;

  const hariKerjaEfektif = Math.max(1, hariKerjaPertahun - totalHariPengurang);
  const waktuKerjaNormalMenit = Math.round(hariKerjaPertahun * menitKerjaPerHari);
  const waktuKerjaNormalJam = Math.round((waktuKerjaNormalMenit / 60) * 100) / 100;

  const waktuSebelumAllowanceMenit = Math.round(hariKerjaEfektif * menitKerjaPerHari);
  const potonganAllowanceMenit = Math.round(
    waktuSebelumAllowanceMenit * (kelonggaranPribadiPct / 100)
  );
  const waktuKerjaEfektifMenit = Math.max(
    60,
    waktuSebelumAllowanceMenit - potonganAllowanceMenit
  );
  const waktuKerjaEfektifJam = Math.round((waktuKerjaEfektifMenit / 60) * 100) / 100;
  const persentaseWaktuEfektif =
    waktuKerjaNormalMenit > 0
      ? Math.round((waktuKerjaEfektifMenit / waktuKerjaNormalMenit) * 1000) / 10
      : 0;

  return {
    hariKerjaPertahun,
    totalHariPengurang,
    hariKerjaEfektif,
    jamKerjaPerHari,
    menitKerjaPerHari,
    waktuKerjaNormalMenit,
    waktuKerjaNormalJam,
    waktuSebelumAllowanceMenit,
    potonganAllowanceMenit,
    waktuKerjaEfektifMenit,
    waktuKerjaEfektifJam,
    persentaseWaktuEfektif,
  };
};

export const applyHeadcountRounding = (
  rawFte: number,
  mode: WlaRoundingMode = 'ceil'
): number => {
  if (!Number.isFinite(rawFte) || rawFte <= 0) return 0;
  switch (mode) {
    case 'ceil':
      return Math.ceil(rawFte - 1e-9);
    case 'threshold_05': {
      const whole = Math.floor(rawFte);
      const frac = rawFte - whole;
      const rounded = frac >= 0.5 - 1e-9 ? whole + 1 : whole;
      return Math.max(1, rounded);
    }
    case 'round':
      return Math.max(1, Math.round(rawFte));
    case 'floor':
      return Math.max(1, Math.floor(rawFte));
    default:
      return Math.ceil(rawFte - 1e-9);
  }
};

export const classifyHeadcountGap = (gapPersonel: number): WlaHeadcountStatus => {
  if (gapPersonel < 0) return 'Kekurangan Personel';
  if (gapPersonel === 0) return 'Kebutuhan Terpenuhi';
  return 'Kelebihan Personel';
};

export const computeRiskScoreAndLevel = (
  likelihood: number,
  impact: number
): { score: number; level: WlaRiskLevel } => {
  const l = Math.max(1, Math.min(5, Math.round(Number(likelihood) || 1)));
  const i = Math.max(1, Math.min(5, Math.round(Number(impact) || 1)));
  const score = l * i;
  let level: WlaRiskLevel = 'Rendah';
  if (score >= 16) level = 'Ekstrem';
  else if (score >= 10) level = 'Tinggi';
  else if (score >= 5) level = 'Sedang';
  return { score, level };
};

const tokenOverlapScore = (a: string, b: string): number => {
  const tokensA = new Set(normalizeWlaText(a).split(' ').filter(Boolean));
  const tokensB = new Set(normalizeWlaText(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) shared += 1;
  });
  return (2 * shared) / (tokensA.size + tokensB.size);
};

interface PositionSlot {
  key: string;
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
}

const matchEmployeesToPositions = (
  slots: PositionSlot[],
  activeEmployees: Employee[]
): {
  matchedByPosKey: Map<string, Employee[]>;
  unmatchedEmployees: Employee[];
} => {
  const matchedByPosKey = new Map<string, Employee[]>();
  slots.forEach((s) => matchedByPosKey.set(s.key, []));
  const unmatchedEmployees: Employee[] = [];

  for (const emp of activeEmployees) {
    const empUnit = resolveEmployeeUnit(emp);
    const empJabNorm = normalizeWlaText(emp.jabatanLengkap);
    const empBidNorm = normalizeWlaText(resolveEmployeeBidang(emp));
    const empGradeNorm = normalizeWlaText(emp.positionGrade);

    if (!empJabNorm) {
      unmatchedEmployees.push(emp);
      continue;
    }

    const candidates = slots.filter((s) => s.unitKerja === empUnit);
    if (candidates.length === 0) {
      unmatchedEmployees.push(emp);
      continue;
    }

    let bestSlot: PositionSlot | null = null;
    let bestScore = 0;

    for (const slot of candidates) {
      const sJabNorm = normalizeWlaText(slot.namaJabatan);
      const sBidNorm = normalizeWlaText(slot.bidang);
      const sGradeNorm = normalizeWlaText(slot.positionGrade);

      let score = 0;
      if (sJabNorm === empJabNorm) {
        score = 100;
      } else if (
        sJabNorm.length >= 5 &&
        empJabNorm.length >= 5 &&
        (sJabNorm.includes(empJabNorm) || empJabNorm.includes(sJabNorm))
      ) {
        score = 80;
      } else {
        const overlap = tokenOverlapScore(sJabNorm, empJabNorm);
        if (overlap >= 0.7) {
          score = Math.round(overlap * 75);
        }
      }

      if (score === 0) continue;

      if (
        sBidNorm &&
        empBidNorm &&
        (sBidNorm === empBidNorm ||
          sBidNorm.includes(empBidNorm) ||
          empBidNorm.includes(sBidNorm))
      ) {
        score += 12;
      }
      if (sGradeNorm && empGradeNorm && sGradeNorm === empGradeNorm) {
        score += 8;
      }

      if (score > bestScore) {
        bestScore = score;
        bestSlot = slot;
      }
    }

    if (bestSlot && bestScore >= 55) {
      const list = matchedByPosKey.get(bestSlot.key) || [];
      list.push(emp);
      matchedByPosKey.set(bestSlot.key, list);
    } else {
      unmatchedEmployees.push(emp);
    }
  }

  return { matchedByPosKey, unmatchedEmployees };
};

const matchFormationToSlot = (
  slot: PositionSlot,
  formations: FtkFormationRecord[]
): FtkFormationRecord | null => {
  const unitFormations = formations.filter(
    (f) => f.isActive !== false && f.unitKerja === slot.unitKerja
  );
  if (unitFormations.length === 0) return null;

  const sJabNorm = normalizeWlaText(slot.namaJabatan);
  const sBidNorm = normalizeWlaText(slot.bidang);
  let best: FtkFormationRecord | null = null;
  let bestScore = 0;

  for (const f of unitFormations) {
    const fJabNorm = normalizeWlaText(f.namaJabatan);
    const fBidNorm = normalizeWlaText(f.bidang);
    let score = 0;
    if (fJabNorm === sJabNorm) score = 100;
    else if (
      fJabNorm.length >= 5 &&
      sJabNorm.length >= 5 &&
      (fJabNorm.includes(sJabNorm) || sJabNorm.includes(fJabNorm))
    ) {
      score = 78;
    } else {
      const overlap = tokenOverlapScore(fJabNorm, sJabNorm);
      if (overlap >= 0.72) score = Math.round(overlap * 72);
    }
    if (score === 0) continue;
    if (
      fBidNorm &&
      sBidNorm &&
      (fBidNorm === sBidNorm || fBidNorm.includes(sBidNorm) || sBidNorm.includes(fBidNorm))
    ) {
      score += 12;
    }
    if (score > bestScore) {
      bestScore = score;
      best = f;
    }
  }

  return bestScore >= 55 ? best : null;
};

const emptyGroupSummary = (key: string, label: string): WlaAggregateSummary => ({
  key,
  label,
  activityCount: 0,
  jabatanCount: 0,
  totalWorkhourMenit: 0,
  totalWorkhourJam: 0,
  manhourPerTahun: 0,
  fteMentahTotal: 0,
  totalKebutuhanWla: 0,
  totalEksisting: 0,
  totalFtkIdeal: 0,
  totalGapPersonel: 0,
  selisihWlaVsFtk: 0,
  persentasePemenuhan: 0,
  tingkatUtilisasiPct: 0,
  jabatanKekuranganCount: 0,
  jabatanTerpenuhiCount: 0,
  jabatanKelebihanCount: 0,
});

const aggregatePositions = (
  key: string,
  label: string,
  positions: WlaJabatanEvaluation[],
  effectiveMinutesPerPerson: number
): WlaAggregateSummary => {
  const s = emptyGroupSummary(key, label);
  s.jabatanCount = positions.length;

  positions.forEach((pos) => {
    s.activityCount += pos.activityCount;
    s.totalWorkhourMenit += pos.totalWorkhourMenit;
    s.fteMentahTotal += pos.fteMentah;
    s.totalKebutuhanWla += pos.kebutuhanPersonelWla;
    s.totalEksisting += pos.pegawaiEksisting;
    s.totalFtkIdeal += pos.ftkIdeal;

    if (pos.gapPersonel < 0) s.jabatanKekuranganCount += 1;
    else if (pos.gapPersonel === 0) s.jabatanTerpenuhiCount += 1;
    else s.jabatanKelebihanCount += 1;
  });

  s.totalWorkhourMenit = Math.round(s.totalWorkhourMenit * 100) / 100;
  s.totalWorkhourJam = Math.round((s.totalWorkhourMenit / 60) * 100) / 100;
  s.manhourPerTahun = s.totalWorkhourJam;
  s.fteMentahTotal = Math.round(s.fteMentahTotal * 100) / 100;
  s.totalGapPersonel = s.totalEksisting - s.totalKebutuhanWla;
  s.selisihWlaVsFtk = s.totalKebutuhanWla - s.totalFtkIdeal;
  s.persentasePemenuhan =
    s.totalKebutuhanWla > 0
      ? Math.round((s.totalEksisting / s.totalKebutuhanWla) * 1000) / 10
      : s.totalEksisting > 0
      ? 100
      : 0;
  s.tingkatUtilisasiPct =
    s.totalEksisting > 0 && effectiveMinutesPerPerson > 0
      ? Math.round((s.totalWorkhourMenit / (s.totalEksisting * effectiveMinutesPerPerson)) * 1000) / 10
      : s.totalWorkhourMenit > 0
      ? 100
      : 0;

  return s;
};

export const buildPositionSlotKey = (
  unitKerja: SppdUnitWork,
  bidang: string,
  namaJabatan: string
): string =>
  `${unitKerja}||${normalizeWlaText(bidang)}||${normalizeWlaText(namaJabatan)}`;

export const evaluateWlaWorkspace = (params: {
  activities: WlaActivity[];
  workTimeParams?: WlaWorkTimeParams | null;
  risks: WlaRiskItem[];
  employees: Employee[];
  ftkFormations: FtkFormationRecord[];
  unitScope?: WlaUnitScope;
  bidangFilter?: string;
  jabatanFilter?: string;
  gradeFilter?: string;
}): WlaWorkspaceEvaluation => {
  const {
    activities,
    workTimeParams,
    risks,
    employees,
    ftkFormations,
    unitScope = 'ALL',
    bidangFilter = 'ALL',
    jabatanFilter = 'ALL',
    gradeFilter = 'ALL',
  } = params;

  const effectiveWorkTime = computeEffectiveWorkTime(workTimeParams);
  const roundingMode: WlaRoundingMode = workTimeParams?.metodePembulatan || 'ceil';

  const activeActivitiesAll = activities.filter((a) => a.isActive !== false);
  const activeEmployees = employees.filter(isEmployeeActiveInOrg);

  // Build position slots across ALL active activities in the study so employees are never double-counted
  const slotMap = new Map<string, PositionSlot>();
  const actsBySlot = new Map<string, WlaActivity[]>();
  const duplicateFreq = new Map<string, number>();

  activeActivitiesAll.forEach((act) => {
    const dk =
      act.dedupeKey ||
      buildWlaActivityDedupeKey(
        act.studyId,
        act.unitKerja,
        act.bidang,
        act.namaJabatan,
        act.namaAktivitas
      );
    duplicateFreq.set(dk, (duplicateFreq.get(dk) || 0) + 1);

    const pKey = buildPositionSlotKey(act.unitKerja, act.bidang, act.namaJabatan);
    if (!slotMap.has(pKey)) {
      slotMap.set(pKey, {
        key: pKey,
        unitKerja: act.unitKerja,
        bidang: act.bidang,
        subBidang: act.subBidang || '-',
        namaJabatan: act.namaJabatan,
        jenjangJabatan: act.jenjangJabatan || 'Pelaksana / Operator',
        positionGrade: act.positionGrade || '-',
      });
    }
    const arr = actsBySlot.get(pKey) || [];
    arr.push(act);
    actsBySlot.set(pKey, arr);
  });

  const allSlots = Array.from(slotMap.values());
  const { matchedByPosKey, unmatchedEmployees } = matchEmployeesToPositions(
    allSlots,
    activeEmployees
  );

  // Evaluate scoped activities after filtering
  const scopedActivitiesRaw = activeActivitiesAll.filter((a) => {
    if (unitScope !== 'ALL' && a.unitKerja !== unitScope) return false;
    if (bidangFilter !== 'ALL' && normalizeWlaText(a.bidang) !== normalizeWlaText(bidangFilter)) {
      return false;
    }
    if (jabatanFilter !== 'ALL' && normalizeWlaText(a.namaJabatan) !== normalizeWlaText(jabatanFilter)) {
      return false;
    }
    if (gradeFilter !== 'ALL' && normalizeWlaText(a.positionGrade) !== normalizeWlaText(gradeFilter)) {
      return false;
    }
    return true;
  });

  const evaluatedActivities: EvaluatedWlaActivity[] = scopedActivitiesRaw
    .map((act) => {
      const dk =
        act.dedupeKey ||
        buildWlaActivityDedupeKey(
          act.studyId,
          act.unitKerja,
          act.bidang,
          act.namaJabatan,
          act.namaAktivitas
        );
      const totalWorkhourMenit = computeActivityWorkhourMinutes(
        act.frekuensiPerTahun,
        act.waktuMenit,
        act.jumlahPersonelDibutuhkan
      );
      const totalWorkhourJam = Math.round((totalWorkhourMenit / 60) * 100) / 100;
      const groupCount = duplicateFreq.get(dk) || 1;
      return {
        activity: act,
        totalWorkhourMenit,
        totalWorkhourJam,
        manhourPerTahun: totalWorkhourJam,
        duplicateGroupCount: groupCount,
        isDuplicateActivity: groupCount > 1,
      };
    })
    .sort((a, b) => a.activity.nomorUrut - b.activity.nomorUrut);

  const duplicateActivityCount = evaluatedActivities.filter((e) => e.isDuplicateActivity).length;

  // Group filtered activities by Position Slot to build Jabatan Evaluations
  const scopedActMap = new Map<string, EvaluatedWlaActivity[]>();
  evaluatedActivities.forEach((ev) => {
    const pKey = buildPositionSlotKey(
      ev.activity.unitKerja,
      ev.activity.bidang,
      ev.activity.namaJabatan
    );
    const list = scopedActMap.get(pKey) || [];
    list.push(ev);
    scopedActMap.set(pKey, list);
  });

  const jabatanEvaluations: WlaJabatanEvaluation[] = Array.from(scopedActMap.entries())
    .map(([pKey, evActs]) => {
      const slot = slotMap.get(pKey)!;
      // Avoid double counting identical activity names within the exact same position slot
      const seenActivitySignature = new Set<string>();
      let totalWorkhourMenit = 0;
      let topActivityName = '-';
      let topActivityMinutes = 0;

      evActs.forEach((ev) => {
        const sig = normalizeWlaText(ev.activity.namaAktivitas);
        if (!seenActivitySignature.has(sig)) {
          seenActivitySignature.add(sig);
          totalWorkhourMenit += ev.totalWorkhourMenit;
        }
        if (ev.totalWorkhourMenit >= topActivityMinutes) {
          topActivityMinutes = ev.totalWorkhourMenit;
          topActivityName = ev.activity.namaAktivitas;
        }
      });

      totalWorkhourMenit = Math.round(totalWorkhourMenit * 100) / 100;
      const totalWorkhourJam = Math.round((totalWorkhourMenit / 60) * 100) / 100;
      const fteMentah =
        effectiveWorkTime.waktuKerjaEfektifMenit > 0
          ? Math.round((totalWorkhourMenit / effectiveWorkTime.waktuKerjaEfektifMenit) * 1000) / 1000
          : 0;
      const kebutuhanPersonelWla = applyHeadcountRounding(fteMentah, roundingMode);

      const matchedEmps = matchedByPosKey.get(pKey) || [];
      const pegawaiEksisting = matchedEmps.length;

      const matchedFormation = matchFormationToSlot(slot, ftkFormations);
      const ftkIdeal = matchedFormation ? Math.max(0, Number(matchedFormation.ftkIdeal) || 0) : 0;

      const gapPersonel = pegawaiEksisting - kebutuhanPersonelWla;
      const selisihWlaVsFtk = kebutuhanPersonelWla - ftkIdeal;
      const statusKebutuhan = classifyHeadcountGap(gapPersonel);
      const persentasePemenuhan =
        kebutuhanPersonelWla > 0
          ? Math.round((pegawaiEksisting / kebutuhanPersonelWla) * 1000) / 10
          : pegawaiEksisting > 0
          ? 100
          : 0;
      const tingkatUtilisasiPct =
        pegawaiEksisting > 0 && effectiveWorkTime.waktuKerjaEfektifMenit > 0
          ? Math.round(
              (totalWorkhourMenit /
                (pegawaiEksisting * effectiveWorkTime.waktuKerjaEfektifMenit)) *
                1000
            ) / 10
          : totalWorkhourMenit > 0
          ? 100
          : 0;

      return {
        key: pKey,
        unitKerja: slot.unitKerja,
        bidang: slot.bidang,
        subBidang: slot.subBidang,
        namaJabatan: slot.namaJabatan,
        jenjangJabatan: slot.jenjangJabatan,
        positionGrade: slot.positionGrade,
        activityCount: evActs.length,
        totalWorkhourMenit,
        totalWorkhourJam,
        manhourPerTahun: totalWorkhourJam,
        fteMentah,
        kebutuhanPersonelWla,
        pegawaiEksisting,
        matchedEmployees: matchedEmps,
        ftkIdeal,
        matchedFormationId: matchedFormation?.formationId || null,
        gapPersonel,
        selisihWlaVsFtk,
        statusKebutuhan,
        persentasePemenuhan,
        tingkatUtilisasiPct,
        topActivityName,
        topActivityMinutes,
      };
    })
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit);

  // Groupings
  const unitsToShow = unitScope === 'ALL' ? WLA_UNITS : [unitScope];
  const byUnit: WlaAggregateSummary[] = unitsToShow.map((unit) => {
    const unitPositions = jabatanEvaluations.filter((j) => j.unitKerja === unit);
    return aggregatePositions(unit, unit, unitPositions, effectiveWorkTime.waktuKerjaEfektifMenit);
  });

  const bidangBuckets = new Map<string, WlaJabatanEvaluation[]>();
  jabatanEvaluations.forEach((j) => {
    const label = j.bidang.trim() || 'Lainnya';
    const arr = bidangBuckets.get(label) || [];
    arr.push(j);
    bidangBuckets.set(label, arr);
  });
  const byBidang: WlaAggregateSummary[] = Array.from(bidangBuckets.entries())
    .map(([label, pos]) =>
      aggregatePositions(label, label, pos, effectiveWorkTime.waktuKerjaEfektifMenit)
    )
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit);

  const subBidangBuckets = new Map<string, WlaJabatanEvaluation[]>();
  jabatanEvaluations.forEach((j) => {
    const label =
      j.subBidang && j.subBidang !== '-' ? `${j.bidang} – ${j.subBidang}` : j.bidang;
    const arr = subBidangBuckets.get(label) || [];
    arr.push(j);
    subBidangBuckets.set(label, arr);
  });
  const bySubBidang: WlaAggregateSummary[] = Array.from(subBidangBuckets.entries())
    .map(([label, pos]) =>
      aggregatePositions(label, label, pos, effectiveWorkTime.waktuKerjaEfektifMenit)
    )
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit);

  const heatmapCells: WlaHeatmapCell[] = jabatanEvaluations.map((j) => ({
    unitKerja: j.unitKerja,
    bidang: j.bidang,
    namaJabatan: j.namaJabatan,
    totalWorkhourJam: j.totalWorkhourJam,
    utilisasiPct: j.tingkatUtilisasiPct,
    kebutuhanWla: j.kebutuhanPersonelWla,
    eksisting: j.pegawaiEksisting,
    gapPersonel: j.gapPersonel,
  }));

  const filteredRisks = risks
    .filter((r) => {
      if (unitScope !== 'ALL' && r.unitKerja !== unitScope) return false;
      if (bidangFilter !== 'ALL' && normalizeWlaText(r.bidang) !== normalizeWlaText(bidangFilter)) {
        return false;
      }
      if (jabatanFilter !== 'ALL' && normalizeWlaText(r.namaJabatan) !== normalizeWlaText(jabatanFilter)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.riskScore - a.riskScore || a.nomorUrut - b.nomorUrut);

  const totalSummary = aggregatePositions(
    'ALL',
    'UP Kapuas Keseluruhan',
    jabatanEvaluations,
    effectiveWorkTime.waktuKerjaEfektifMenit
  );

  const topWorkloadActivities = [...evaluatedActivities]
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit)
    .slice(0, 10);

  const topUtilizationPositions = [...jabatanEvaluations]
    .sort((a, b) => b.tingkatUtilisasiPct - a.tingkatUtilisasiPct || b.totalWorkhourMenit - a.totalWorkhourMenit)
    .slice(0, 10);

  const deficitPositions = jabatanEvaluations
    .filter((j) => j.gapPersonel < 0)
    .sort((a, b) => a.gapPersonel - b.gapPersonel);

  const surplusPositions = jabatanEvaluations
    .filter((j) => j.gapPersonel > 0)
    .sort((a, b) => b.gapPersonel - a.gapPersonel);

  const bidangTop = byBidang[0] || null;
  const unitMostDeficit =
    [...byUnit]
      .filter((u) => u.totalKebutuhanWla > 0)
      .sort((a, b) => a.totalGapPersonel - b.totalGapPersonel)[0] || null;
  const topAct = topWorkloadActivities[0] || null;
  const topUtilPos = topUtilizationPositions[0] || null;

  const kpis: WlaDashboardKpis = {
    totalAktivitas: evaluatedActivities.length,
    totalWorkhourMenit: totalSummary.totalWorkhourMenit,
    totalWorkhourJam: totalSummary.totalWorkhourJam,
    totalManhourPerTahun: totalSummary.manhourPerTahun,
    totalKebutuhanPersonelWla: totalSummary.totalKebutuhanWla,
    totalPegawaiEksisting: totalSummary.totalEksisting,
    totalFtkIdeal: totalSummary.totalFtkIdeal,
    totalGapPersonel: totalSummary.totalGapPersonel,
    persentasePemenuhanKebutuhan: totalSummary.persentasePemenuhan,
    tingkatUtilisasiRataRata: totalSummary.tingkatUtilisasiPct,
    bidangBebanTertinggi: bidangTop
      ? {
          label: bidangTop.label,
          jam: bidangTop.totalWorkhourJam,
          kebutuhanWla: bidangTop.totalKebutuhanWla,
        }
      : null,
    unitGapTertinggi: unitMostDeficit
      ? {
          label: unitMostDeficit.label,
          gapPersonel: unitMostDeficit.totalGapPersonel,
          kekurangan: Math.max(0, -unitMostDeficit.totalGapPersonel),
        }
      : null,
    aktivitasTerbesar: topAct
      ? {
          namaAktivitas: topAct.activity.namaAktivitas,
          namaJabatan: topAct.activity.namaJabatan,
          unitKerja: topAct.activity.unitKerja,
          jam: topAct.totalWorkhourJam,
        }
      : null,
    jabatanUtilisasiTertinggi: topUtilPos
      ? {
          namaJabatan: topUtilPos.namaJabatan,
          unitKerja: topUtilPos.unitKerja,
          utilisasiPct: topUtilPos.tingkatUtilisasiPct,
          kebutuhanWla: topUtilPos.kebutuhanPersonelWla,
        }
      : null,
    riskTotalCount: filteredRisks.length,
    riskHighOrExtremeCount: filteredRisks.filter(
      (r) => r.riskLevel === 'Tinggi' || r.riskLevel === 'Ekstrem'
    ).length,
    riskOpenCount: filteredRisks.filter((r) => r.statusMitigasi !== 'Selesai').length,
  };

  const unmatchedEmployeesInScope =
    unitScope === 'ALL'
      ? unmatchedEmployees
      : unmatchedEmployees.filter((e) => resolveEmployeeUnit(e) === unitScope);

  return {
    unitScope,
    effectiveWorkTime,
    evaluatedActivities,
    duplicateActivityCount,
    jabatanEvaluations,
    byUnit,
    byBidang,
    bySubBidang,
    heatmapCells,
    kpis,
    topWorkloadActivities,
    topUtilizationPositions,
    deficitPositions,
    surplusPositions,
    filteredRisks,
    unmatchedEmployeesInScope,
  };
};

export interface WlaStudyComparisonResult {
  studyA: WlaStudy;
  studyB: WlaStudy;
  effectiveJamA: number;
  effectiveJamB: number;
  totalWorkhourJamA: number;
  totalWorkhourJamB: number;
  kebutuhanWlaA: number;
  kebutuhanWlaB: number;
  deltaWorkhourJam: number;
  deltaKebutuhanWla: number;
  unitDeltas: {
    unitKerja: string;
    workhourJamA: number;
    workhourJamB: number;
    kebutuhanA: number;
    kebutuhanB: number;
    deltaKebutuhan: number;
  }[];
  activityChanges: {
    key: string;
    unitKerja: string;
    namaJabatan: string;
    namaAktivitas: string;
    changeType: 'Ditambahkan' | 'Dihapus' | 'Diubah' | 'Tetap';
    jamA: number;
    jamB: number;
  }[];
}

export const compareWlaStudies = (params: {
  studyA: WlaStudy;
  activitiesA: WlaActivity[];
  paramsA?: WlaWorkTimeParams | null;
  studyB: WlaStudy;
  activitiesB: WlaActivity[];
  paramsB?: WlaWorkTimeParams | null;
  employees: Employee[];
  ftkFormations: FtkFormationRecord[];
}): WlaStudyComparisonResult => {
  const { studyA, activitiesA, paramsA, studyB, activitiesB, paramsB, employees, ftkFormations } =
    params;

  const evalA = evaluateWlaWorkspace({
    activities: activitiesA,
    workTimeParams: paramsA,
    risks: [],
    employees,
    ftkFormations,
  });
  const evalB = evaluateWlaWorkspace({
    activities: activitiesB,
    workTimeParams: paramsB,
    risks: [],
    employees,
    ftkFormations,
  });

  const unitDeltas = WLA_UNITS.map((unit) => {
    const uA = evalA.byUnit.find((u) => u.label === unit);
    const uB = evalB.byUnit.find((u) => u.label === unit);
    const kA = uA?.totalKebutuhanWla || 0;
    const kB = uB?.totalKebutuhanWla || 0;
    return {
      unitKerja: unit,
      workhourJamA: uA?.totalWorkhourJam || 0,
      workhourJamB: uB?.totalWorkhourJam || 0,
      kebutuhanA: kA,
      kebutuhanB: kB,
      deltaKebutuhan: kB - kA,
    };
  });

  const mapA = new Map<string, EvaluatedWlaActivity>();
  evalA.evaluatedActivities.forEach((ev) => {
    const sig = `${ev.activity.unitKerja}|${normalizeWlaText(ev.activity.namaJabatan)}|${normalizeWlaText(ev.activity.namaAktivitas)}`;
    mapA.set(sig, ev);
  });

  const mapB = new Map<string, EvaluatedWlaActivity>();
  evalB.evaluatedActivities.forEach((ev) => {
    const sig = `${ev.activity.unitKerja}|${normalizeWlaText(ev.activity.namaJabatan)}|${normalizeWlaText(ev.activity.namaAktivitas)}`;
    mapB.set(sig, ev);
  });

  const allKeys = Array.from(new Set([...mapA.keys(), ...mapB.keys()]));
  const activityChanges = allKeys
    .map((sig) => {
      const a = mapA.get(sig);
      const b = mapB.get(sig);
      const jamA = a?.totalWorkhourJam || 0;
      const jamB = b?.totalWorkhourJam || 0;
      const ref = b || a!;
      let changeType: 'Ditambahkan' | 'Dihapus' | 'Diubah' | 'Tetap' = 'Tetap';
      if (!a && b) changeType = 'Ditambahkan';
      else if (a && !b) changeType = 'Dihapus';
      else if (Math.abs(jamA - jamB) > 0.01) changeType = 'Diubah';
      return {
        key: sig,
        unitKerja: ref.activity.unitKerja,
        namaJabatan: ref.activity.namaJabatan,
        namaAktivitas: ref.activity.namaAktivitas,
        changeType,
        jamA,
        jamB,
      };
    })
    .filter((c) => c.changeType !== 'Tetap');

  return {
    studyA,
    studyB,
    effectiveJamA: evalA.effectiveWorkTime.waktuKerjaEfektifJam,
    effectiveJamB: evalB.effectiveWorkTime.waktuKerjaEfektifJam,
    totalWorkhourJamA: evalA.kpis.totalWorkhourJam,
    totalWorkhourJamB: evalB.kpis.totalWorkhourJam,
    kebutuhanWlaA: evalA.kpis.totalKebutuhanPersonelWla,
    kebutuhanWlaB: evalB.kpis.totalKebutuhanPersonelWla,
    deltaWorkhourJam:
      Math.round((evalB.kpis.totalWorkhourJam - evalA.kpis.totalWorkhourJam) * 100) / 100,
    deltaKebutuhanWla:
      evalB.kpis.totalKebutuhanPersonelWla - evalA.kpis.totalKebutuhanPersonelWla,
    unitDeltas,
    activityChanges,
  };
};
