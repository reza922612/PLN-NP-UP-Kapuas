import {
  Employee,
  FtkFormationRecord,
  SppdUnitWork,
  TadEmployee,
  WlaActivity,
  WlaFulfillmentPriority,
  WlaFulfillmentRecommendation,
  WlaFulfillmentStrategy,
  WlaHeadcountMode,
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
  WLA_PLANT_LOCATIONS,
  WLA_UNITS,
  WLA_UNIT_LAYANAN_LIST,
  getAllBidangOptionsForUnit,
} from '../data/wlaConstants';

export type WlaUnitScope = 'ALL' | 'KANTOR_UP' | SppdUnitWork;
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
  lokasiPembangkit: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  activityCount: number;
  totalWorkhourMenit: number;
  totalWorkhourJam: number;
  manhourPerTahun: number;
  effectiveWorkMinutesUsed: number;
  fteMentah: number;
  kebutuhanPersonelWla: number;
  existingPln: number;
  existingTad: number;
  existingGabungan: number;
  pegawaiEksisting: number; // active headcount for selected headcountMode
  matchedEmployees: Employee[];
  matchedTadEmployees: TadEmployee[];
  ftkIdeal: number;
  matchedFormationId: string | null;
  gapPersonel: number; // Master Prompt §5.B: Kebutuhan WLA - Existing (> 0 Kekurangan, 0 Terpenuhi, < 0 Surplus)
  gapPln: number;
  gapGabungan: number;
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
  totalExistingPln: number;
  totalExistingTad: number;
  totalExistingGabungan: number;
  totalEksisting: number;
  totalFtkIdeal: number;
  totalGapPersonel: number; // Kebutuhan WLA - Existing (> 0 Kekurangan)
  selisihWlaVsFtk: number;
  persentasePemenuhan: number;
  tingkatUtilisasiPct: number;
  jabatanKekuranganCount: number;
  jabatanTerpenuhiCount: number;
  jabatanKelebihanCount: number;
}

export interface WlaCategoryBreakdown {
  kategori: string;
  activityCount: number;
  totalWorkhourMenit: number;
  totalWorkhourJam: number;
  pctOfTotal: number;
}

export interface WlaHeatmapCell {
  unitKerja: SppdUnitWork;
  bidang: string;
  lokasiPembangkit: string;
  namaJabatan: string;
  totalWorkhourJam: number;
  utilisasiPct: number;
  kebutuhanWla: number;
  eksisting: number;
  existingPln: number;
  existingTad: number;
  gapPersonel: number;
}

export interface WlaOrgValidationWarning {
  unitKerja: SppdUnitWork;
  bidang: string;
  activityCount: number;
  message: string;
}

export interface WlaAutoRecommendationDraft {
  recommendationId: string;
  unitKerja: SppdUnitWork;
  bidang: string;
  lokasiPembangkit: string;
  namaJabatan: string;
  kebutuhanWla: number;
  existingPln: number;
  existingTad: number;
  gapPersonel: number;
  utilisasiPct: number;
  prioritas: WlaFulfillmentPriority;
  strategiPemenuhan: WlaFulfillmentStrategy;
  rekomendasiJumlahPln: number;
  rekomendasiJumlahTad: number;
  alasanKajian: string;
  linkedRiskCount: number;
  highestRiskScore: number;
}

export interface WlaDashboardKpis {
  headcountMode: WlaHeadcountMode;
  totalAktivitas: number;
  totalWorkhourMenit: number;
  totalWorkhourJam: number;
  totalManhourPerTahun: number;
  totalKebutuhanPersonelWla: number;
  totalExistingPln: number;
  totalExistingTad: number;
  totalExistingGabungan: number;
  totalPegawaiEksisting: number;
  totalFtkIdeal: number;
  totalGapPersonel: number; // Kebutuhan WLA - Existing (> 0 = kekurangan)
  totalKekuranganPersonel: number; // sum of positive deficits across positions
  totalSurplusPersonel: number; // sum of negative surpluses across positions (magnitude)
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
  headcountMode: WlaHeadcountMode;
  effectiveWorkTime: EffectiveWorkTimeResult;
  evaluatedActivities: EvaluatedWlaActivity[];
  duplicateActivityCount: number;
  jabatanEvaluations: WlaJabatanEvaluation[];
  byUnit: WlaAggregateSummary[];
  byKantorUp: WlaAggregateSummary[];
  byUnitLayanan: WlaAggregateSummary[];
  byBidang: WlaAggregateSummary[];
  bySubBidang: WlaAggregateSummary[];
  byLokasiPembangkit: WlaAggregateSummary[];
  byKategoriAktivitas: WlaCategoryBreakdown[];
  heatmapCells: WlaHeatmapCell[];
  kpis: WlaDashboardKpis;
  topWorkloadActivities: EvaluatedWlaActivity[];
  topUtilizationPositions: WlaJabatanEvaluation[];
  deficitPositions: WlaJabatanEvaluation[];
  surplusPositions: WlaJabatanEvaluation[];
  filteredRisks: WlaRiskItem[];
  unmatchedEmployeesInScope: Employee[];
  unmatchedTadInScope: TadEmployee[];
  orgWarnings: WlaOrgValidationWarning[];
  autoRecommendations: WlaAutoRecommendationDraft[];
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

export const normalizeWlaBidangAlias = (
  unitKerja: SppdUnitWork,
  bidang?: string | null
): string => {
  const raw = (bidang || '').trim();
  if (!raw) return 'Umum';
  const low = normalizeWlaText(raw);

  if (unitKerja === 'UP Kapuas') {
    if (low === 'manager up' || low === 'manajer up' || low.includes('manager unit pembangkitan')) {
      return 'Manager Unit Pembangkitan Kapuas';
    }
    if (low.includes('operasi')) return 'Bidang Operasi';
    if (low.includes('pemeliharaan')) return 'Bidang Pemeliharaan';
    if (low.includes('engineering') || low.includes('enjiniring')) return 'Bidang Engineering';
    if (low.includes('business support') || low.includes('keuangan dan umum')) {
      return 'Bidang Business Support';
    }
    if (low.includes('k3') || low.includes('keamanan')) return 'Bidang K3 dan Keamanan';
    if (low.includes('lingkungan')) return 'Bidang Lingkungan';
    return raw;
  }

  if (low.includes('manager ul') || low.includes('manajer ul') || low.includes('manager unit layanan')) {
    return 'Manager UL';
  }
  if (low.includes('operasi') && low.includes('pemeliharaan')) {
    return 'Bidang Operasi dan Pemeliharaan';
  }
  if (low.includes('k3') || low.includes('keamanan') || low.includes('keselamatan')) {
    return 'Bidang K3L dan Keamanan';
  }
  if (low.includes('pemeliharaan')) return 'Bidang Pemeliharaan';
  if (low.includes('operasi')) return 'Bidang Operasi';
  return raw;
};

export const matchesWlaUnitScope = (
  unitKerja: SppdUnitWork,
  unitScope: WlaUnitScope
): boolean => {
  if (unitScope === 'ALL') return true;
  if (unitScope === 'KANTOR_UP') return unitKerja === 'UP Kapuas';
  return unitKerja === unitScope;
};

export const buildWlaActivityDedupeKey = (
  studyId: string,
  unitKerja: SppdUnitWork,
  bidang: string,
  namaJabatan: string,
  namaAktivitas: string,
  lokasiPembangkit?: string | null
): string => {
  const raw = [
    studyId,
    normalizeWlaText(unitKerja),
    normalizeWlaText(bidang),
    normalizeWlaText(lokasiPembangkit || ''),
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
  const menitKerjaPerHari = Math.round(jamKerjaPerHari * 60);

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

/**
 * Master Prompt §5.B:
 * GAP = Kebutuhan Personel - Existing Personel
 * GAP > 0 -> Kekurangan Personel
 * GAP = 0 -> Kebutuhan Terpenuhi
 * GAP < 0 -> Kelebihan Personel (Existing melebihi kebutuhan beban kerja)
 */
export const classifyHeadcountGap = (gapPersonel: number): WlaHeadcountStatus => {
  if (gapPersonel > 0) return 'Kekurangan Personel';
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
  lokasiPembangkit: string;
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
    const empBidNorm = normalizeWlaText(
      normalizeWlaBidangAlias(empUnit, resolveEmployeeBidang(emp))
    );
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
      const sBidNorm = normalizeWlaText(normalizeWlaBidangAlias(slot.unitKerja, slot.bidang));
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

const inferTadBidangKeyword = (jabatanNorm: string): string => {
  if (
    jabatanNorm.includes('operator') ||
    jabatanNorm.includes('operasi') ||
    jabatanNorm.includes('shift')
  ) {
    return 'operasi';
  }
  if (
    jabatanNorm.includes('pemeliharaan') ||
    jabatanNorm.includes('mekanik') ||
    jabatanNorm.includes('listrik') ||
    jabatanNorm.includes('teknisi') ||
    jabatanNorm.includes('welder') ||
    jabatanNorm.includes('machining')
  ) {
    return 'pemeliharaan';
  }
  if (
    jabatanNorm.includes('security') ||
    jabatanNorm.includes('satpam') ||
    jabatanNorm.includes('k3') ||
    jabatanNorm.includes('safety') ||
    jabatanNorm.includes('lingkungan') ||
    jabatanNorm.includes('cs') ||
    jabatanNorm.includes('cleaning')
  ) {
    return 'k3';
  }
  if (
    jabatanNorm.includes('admin') ||
    jabatanNorm.includes('umum') ||
    jabatanNorm.includes('driver') ||
    jabatanNorm.includes('supir') ||
    jabatanNorm.includes('pengemudi') ||
    jabatanNorm.includes('gudang') ||
    jabatanNorm.includes('logistik') ||
    jabatanNorm.includes('resepsionis') ||
    jabatanNorm.includes('sekretaris')
  ) {
    return 'business support';
  }
  return '';
};

const matchTadToPositions = (
  slots: PositionSlot[],
  tadEmployees: TadEmployee[]
): {
  matchedTadByPosKey: Map<string, TadEmployee[]>;
  unmatchedTad: TadEmployee[];
} => {
  const matchedTadByPosKey = new Map<string, TadEmployee[]>();
  slots.forEach((s) => matchedTadByPosKey.set(s.key, []));
  const unmatchedTad: TadEmployee[] = [];

  for (const tad of tadEmployees) {
    const tadUnit = normalizeWlaUnit(tad.unitKerja || 'UP Kapuas');
    const tadJabNorm = normalizeWlaText(tad.jabatan);
    const tadSiteNorm = normalizeWlaText(tad.lokasiPembangkit);

    if (!tadJabNorm) {
      unmatchedTad.push(tad);
      continue;
    }

    const candidates = slots.filter((s) => s.unitKerja === tadUnit);
    if (candidates.length === 0) {
      unmatchedTad.push(tad);
      continue;
    }

    const inferredBidang = inferTadBidangKeyword(tadJabNorm);
    let bestSlot: PositionSlot | null = null;
    let bestScore = 0;

    for (const slot of candidates) {
      const sJabNorm = normalizeWlaText(slot.namaJabatan);
      const sBidNorm = normalizeWlaText(slot.bidang);
      const sSiteNorm = normalizeWlaText(slot.lokasiPembangkit);

      let score = 0;
      if (sJabNorm === tadJabNorm) {
        score = 100;
      } else if (
        sJabNorm.length >= 4 &&
        tadJabNorm.length >= 4 &&
        (sJabNorm.includes(tadJabNorm) || tadJabNorm.includes(sJabNorm))
      ) {
        score = 80;
      } else {
        const overlap = tokenOverlapScore(sJabNorm, tadJabNorm);
        if (overlap >= 0.6) {
          score = Math.round(overlap * 75);
        }
      }

      if (score === 0) continue;

      if (inferredBidang && sBidNorm.includes(inferredBidang)) {
        score += 10;
      }
      if (tadSiteNorm && sSiteNorm && sSiteNorm !== '-' && (sSiteNorm.includes(tadSiteNorm) || tadSiteNorm.includes(sSiteNorm))) {
        score += 12;
      }

      if (score > bestScore) {
        bestScore = score;
        bestSlot = slot;
      }
    }

    if (bestSlot && bestScore >= 52) {
      const list = matchedTadByPosKey.get(bestSlot.key) || [];
      list.push(tad);
      matchedTadByPosKey.set(bestSlot.key, list);
    } else {
      unmatchedTad.push(tad);
    }
  }

  return { matchedTadByPosKey, unmatchedTad };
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
  totalExistingPln: 0,
  totalExistingTad: 0,
  totalExistingGabungan: 0,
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
    s.totalExistingPln += pos.existingPln;
    s.totalExistingTad += pos.existingTad;
    s.totalExistingGabungan += pos.existingGabungan;
    s.totalEksisting += pos.pegawaiEksisting;
    s.totalFtkIdeal += pos.ftkIdeal;

    if (pos.gapPersonel > 0) s.jabatanKekuranganCount += 1;
    else if (pos.gapPersonel === 0) s.jabatanTerpenuhiCount += 1;
    else s.jabatanKelebihanCount += 1;
  });

  s.totalWorkhourMenit = Math.round(s.totalWorkhourMenit * 100) / 100;
  s.totalWorkhourJam = Math.round((s.totalWorkhourMenit / 60) * 100) / 100;
  s.manhourPerTahun = s.totalWorkhourJam;
  s.fteMentahTotal = Math.round(s.fteMentahTotal * 100) / 100;
  // GAP = Kebutuhan Personel - Existing Personel (Master Prompt §5.B)
  s.totalGapPersonel = s.totalKebutuhanWla - s.totalEksisting;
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
  namaJabatan: string,
  lokasiPembangkit?: string | null
): string => {
  const loc = normalizeWlaText(lokasiPembangkit);
  return loc && loc !== 'kantor up kapuas'
    ? `${unitKerja}||${normalizeWlaText(bidang)}||${loc}||${normalizeWlaText(namaJabatan)}`
    : `${unitKerja}||${normalizeWlaText(bidang)}||${normalizeWlaText(namaJabatan)}`;
};

const isTadSuitableRole = (namaJabatan: string, existingTad: number): boolean => {
  if (existingTad > 0) return true;
  const low = normalizeWlaText(namaJabatan);
  return (
    low.includes('security') ||
    low.includes('satpam') ||
    low.includes('cleaning') ||
    low.includes('driver') ||
    low.includes('pengemudi') ||
    low.includes('administrasi') ||
    low.includes('resepsionis') ||
    low.includes('helper') ||
    low.includes('junior technician') ||
    low.includes('operator') ||
    low.includes('teknisi')
  );
};

export const buildPriorityAndStrategyForPosition = (params: {
  pos: WlaJabatanEvaluation;
  linkedRisks: WlaRiskItem[];
  hasUnitSurplusPln: boolean;
  hasUnitSurplusTad: boolean;
}): WlaAutoRecommendationDraft => {
  const { pos, linkedRisks, hasUnitSurplusPln, hasUnitSurplusTad } = params;
  const highestRiskScore = linkedRisks.reduce((m, r) => Math.max(m, r.riskScore || 0), 0);
  const gap = pos.gapPersonel;
  const util = pos.tingkatUtilisasiPct;
  const tadFit = isTadSuitableRole(pos.namaJabatan, pos.existingTad);

  let prioritas: WlaFulfillmentPriority = 'Rendah';
  if (gap >= 2 || util >= 125 || highestRiskScore >= 16) {
    prioritas = 'Tinggi';
  } else if (gap === 1 || util >= 105 || highestRiskScore >= 10) {
    prioritas = 'Menengah';
  }

  let strategiPemenuhan: WlaFulfillmentStrategy = 'Digitalisasi / Penyederhanaan Proses';
  let rekPln = 0;
  let rekTad = 0;
  let alasanKajian = '';

  if (gap > 0) {
    if (tadFit && pos.existingTad >= pos.existingPln) {
      if (hasUnitSurplusTad && gap === 1) {
        strategiPemenuhan = 'Redistribusi TAD Existing';
        rekTad = gap;
        alasanKajian = `Kekurangan ${gap} personel pada jabatan operasional/penunjang dengan utilisasi ${util}%. Disarankan redistribusi TAD existing lintas fungsi/site terlebih dahulu.`;
      } else {
        strategiPemenuhan = 'Penambahan Tenaga Alih Daya (TAD)';
        rekTad = gap;
        alasanKajian = `Kebutuhan WLA (${pos.kebutuhanPersonelWla} org) melampaui existing (${pos.pegawaiEksisting} org) dengan beban ${pos.totalWorkhourJam} jam/thn. Direkomendasikan penambahan ${gap} TAD sesuai komposisi eksisting.`;
      }
    } else if (gap >= 2 && tadFit) {
      strategiPemenuhan = 'Kombinasi Alternatif';
      rekPln = Math.ceil(gap / 2);
      rekTad = gap - rekPln;
      alasanKajian = `Defisit ${gap} personel dan utilisasi ${util}%. Direkomendasikan kombinasi ${rekPln} pegawai PLN untuk peran inti/supervisi dan ${rekTad} TAD untuk dukungan operasional.`;
    } else if (hasUnitSurplusPln && gap === 1 && util < 120) {
      strategiPemenuhan = 'Redistribusi Pegawai Existing';
      rekPln = 1;
      alasanKajian = `Kekurangan 1 personel namun terdapat indikasi surplus di unit/bidang lain; prioritaskan redistribusi internal pegawai PLN sebelum rekrutmen baru.`;
    } else {
      strategiPemenuhan = 'Penambahan Pegawai PLN';
      rekPln = gap;
      alasanKajian = `Jabatan inti membutuhkan pemenuhan ${gap} pegawai PLN (utilisasi ${util}%, WLA ${pos.kebutuhanPersonelWla} vs existing ${pos.pegawaiEksisting}).`;
    }
  } else if (gap === 0 && util > 100) {
    strategiPemenuhan = 'Digitalisasi / Penyederhanaan Proses';
    alasanKajian = `Jumlah personel sudah seimbang (${pos.pegawaiEksisting} org), namun utilisasi mencapai ${util}%. Diperlukan otomasi/penyederhanaan proses agar tidak menimbulkan kelelahan kerja.`;
  } else if (gap < 0) {
    strategiPemenuhan =
      pos.existingTad > pos.existingPln
        ? 'Redistribusi TAD Existing'
        : 'Redistribusi Pegawai Existing';
    alasanKajian = `Terdapat surplus ${Math.abs(gap)} personel dibanding kebutuhan WLA (${pos.kebutuhanPersonelWla} org). Berpotensi untuk dioptimalkan melalui redistribusi atau pengembangan kompetensi.`;
  } else {
    strategiPemenuhan = 'Pengembangan Kompetensi';
    alasanKajian = `Formasi seimbang (${pos.pegawaiEksisting}/${pos.kebutuhanPersonelWla} org, utilisasi ${util}%). Fokus pada sertifikasi & pemeliharaan kompetensi.`;
  }

  return {
    recommendationId: `rec_${pos.key.replace(/[^a-z0-9]+/gi, '_').slice(0, 90)}`,
    unitKerja: pos.unitKerja,
    bidang: pos.bidang,
    lokasiPembangkit: pos.lokasiPembangkit,
    namaJabatan: pos.namaJabatan,
    kebutuhanWla: pos.kebutuhanPersonelWla,
    existingPln: pos.existingPln,
    existingTad: pos.existingTad,
    gapPersonel: pos.gapPersonel,
    utilisasiPct: pos.tingkatUtilisasiPct,
    prioritas,
    strategiPemenuhan,
    rekomendasiJumlahPln: rekPln,
    rekomendasiJumlahTad: rekTad,
    alasanKajian,
    linkedRiskCount: linkedRisks.length,
    highestRiskScore,
  };
};

export const evaluateWlaWorkspace = (params: {
  activities: WlaActivity[];
  workTimeParams?: WlaWorkTimeParams | null;
  risks: WlaRiskItem[];
  employees: Employee[];
  tadEmployees?: TadEmployee[];
  ftkFormations: FtkFormationRecord[];
  persistedRecommendations?: WlaFulfillmentRecommendation[];
  unitScope?: WlaUnitScope;
  headcountMode?: WlaHeadcountMode;
  bidangFilter?: string;
  jabatanFilter?: string;
  gradeFilter?: string;
  lokasiFilter?: string;
  kategoriFilter?: string;
}): WlaWorkspaceEvaluation => {
  const {
    activities,
    workTimeParams,
    risks,
    employees,
    tadEmployees = [],
    ftkFormations,
    unitScope = 'ALL',
    headcountMode = 'gabungan',
    bidangFilter = 'ALL',
    jabatanFilter = 'ALL',
    gradeFilter = 'ALL',
    lokasiFilter = 'ALL',
    kategoriFilter = 'ALL',
  } = params;

  const effectiveWorkTime = computeEffectiveWorkTime(workTimeParams);
  const roundingMode: WlaRoundingMode = workTimeParams?.metodePembulatan || 'ceil';
  const overrides = workTimeParams?.bidangOverrides || [];

  const getEffectiveMinutesForSlot = (unitKerja: SppdUnitWork, bidang: string): number => {
    const ov = overrides.find(
      (o) =>
        o.unitKerja === unitKerja &&
        normalizeWlaText(o.bidang) === normalizeWlaText(bidang)
    );
    if (!ov) return effectiveWorkTime.waktuKerjaEfektifMenit;
    return computeEffectiveWorkTime({
      ...(workTimeParams || {}),
      jamKerjaPerHari: ov.jamKerjaPerHari,
      kelonggaranPribadiPct: ov.kelonggaranPribadiPct,
    }).waktuKerjaEfektifMenit;
  };

  const activeActivitiesAll = activities.filter((a) => a.isActive !== false);
  const activeEmployees = employees.filter(isEmployeeActiveInOrg);

  // Build position slots across ALL active activities in the study so employees & TAD are never double-counted
  const slotMap = new Map<string, PositionSlot>();
  const duplicateFreq = new Map<string, number>();

  activeActivitiesAll.forEach((act) => {
    const canonicalBidang = normalizeWlaBidangAlias(act.unitKerja, act.bidang);
    const dk =
      act.dedupeKey ||
      buildWlaActivityDedupeKey(
        act.studyId,
        act.unitKerja,
        canonicalBidang,
        act.namaJabatan,
        act.namaAktivitas,
        act.lokasiPembangkit
      );
    duplicateFreq.set(dk, (duplicateFreq.get(dk) || 0) + 1);

    const pKey = buildPositionSlotKey(
      act.unitKerja,
      canonicalBidang,
      act.namaJabatan,
      act.lokasiPembangkit
    );
    if (!slotMap.has(pKey)) {
      slotMap.set(pKey, {
        key: pKey,
        unitKerja: act.unitKerja,
        bidang: canonicalBidang,
        subBidang: act.subBidang || '-',
        lokasiPembangkit:
          (act.lokasiPembangkit || '').trim() ||
          (WLA_PLANT_LOCATIONS[act.unitKerja]?.[0] || '-'),
        namaJabatan: act.namaJabatan,
        jenjangJabatan: act.jenjangJabatan || 'Pelaksana / Operator',
        positionGrade: act.positionGrade || '-',
      });
    }
  });

  const allSlots = Array.from(slotMap.values());
  const { matchedByPosKey, unmatchedEmployees } = matchEmployeesToPositions(
    allSlots,
    activeEmployees
  );
  const { matchedTadByPosKey, unmatchedTad } = matchTadToPositions(
    allSlots,
    tadEmployees
  );

  // Org master Bidang validation (Master Prompt §1: warn if Bidang not in master org structure)
  const orgWarnMap = new Map<string, WlaOrgValidationWarning>();
  activeActivitiesAll.forEach((act) => {
    if (!matchesWlaUnitScope(act.unitKerja, unitScope)) return;
    const allowedBidangs = getAllBidangOptionsForUnit(act.unitKerja).map(normalizeWlaText);
    const actBidCanonical = normalizeWlaBidangAlias(act.unitKerja, act.bidang);
    const actBidNorm = normalizeWlaText(actBidCanonical);
    const matchesMaster = allowedBidangs.some(
      (b) => b === actBidNorm || b.includes(actBidNorm) || actBidNorm.includes(b)
    );
    if (!matchesMaster && act.bidang.trim()) {
      const wKey = `${act.unitKerja}||${actBidNorm}`;
      const existing = orgWarnMap.get(wKey);
      if (existing) {
        existing.activityCount += 1;
      } else {
        orgWarnMap.set(wKey, {
          unitKerja: act.unitKerja,
          bidang: act.bidang,
          activityCount: 1,
          message: `Bidang "${act.bidang}" pada ${act.unitKerja} belum terdaftar di struktur master Data Pegawai SIMAP.`,
        });
      }
    }
  });
  const orgWarnings = Array.from(orgWarnMap.values());

  // Evaluate scoped activities after filtering
  const scopedActivitiesRaw = activeActivitiesAll.filter((a) => {
    if (!matchesWlaUnitScope(a.unitKerja, unitScope)) return false;
    const canonicalBidang = normalizeWlaBidangAlias(a.unitKerja, a.bidang);
    if (
      bidangFilter !== 'ALL' &&
      normalizeWlaText(canonicalBidang) !== normalizeWlaText(bidangFilter) &&
      normalizeWlaText(a.bidang) !== normalizeWlaText(bidangFilter)
    ) {
      return false;
    }
    if (
      jabatanFilter !== 'ALL' &&
      normalizeWlaText(a.namaJabatan) !== normalizeWlaText(jabatanFilter)
    ) {
      return false;
    }
    if (
      gradeFilter !== 'ALL' &&
      normalizeWlaText(a.positionGrade) !== normalizeWlaText(gradeFilter)
    ) {
      return false;
    }
    if (
      lokasiFilter !== 'ALL' &&
      normalizeWlaText(a.lokasiPembangkit || '') !== normalizeWlaText(lokasiFilter)
    ) {
      return false;
    }
    if (
      kategoriFilter !== 'ALL' &&
      normalizeWlaText(a.kategoriAktivitas || 'Aktivitas Rutin') !== normalizeWlaText(kategoriFilter)
    ) {
      return false;
    }
    return true;
  });

  const evaluatedActivities: EvaluatedWlaActivity[] = scopedActivitiesRaw
    .map((act) => {
      const canonicalBidang = normalizeWlaBidangAlias(act.unitKerja, act.bidang);
      const dk =
        act.dedupeKey ||
        buildWlaActivityDedupeKey(
          act.studyId,
          act.unitKerja,
          canonicalBidang,
          act.namaJabatan,
          act.namaAktivitas,
          act.lokasiPembangkit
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
    const canonicalBidang = normalizeWlaBidangAlias(ev.activity.unitKerja, ev.activity.bidang);
    const pKey = buildPositionSlotKey(
      ev.activity.unitKerja,
      canonicalBidang,
      ev.activity.namaJabatan,
      ev.activity.lokasiPembangkit
    );
    const list = scopedActMap.get(pKey) || [];
    list.push(ev);
    scopedActMap.set(pKey, list);
  });

  const jabatanEvaluations: WlaJabatanEvaluation[] = Array.from(scopedActMap.entries())
    .map(([pKey, evActs]) => {
      const slot = slotMap.get(pKey)!;
      const effMenit = getEffectiveMinutesForSlot(slot.unitKerja, slot.bidang);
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
        effMenit > 0
          ? Math.round((totalWorkhourMenit / effMenit) * 1000) / 1000
          : 0;
      const kebutuhanPersonelWla = applyHeadcountRounding(fteMentah, roundingMode);

      const matchedEmps = matchedByPosKey.get(pKey) || [];
      const matchedTadEmps = matchedTadByPosKey.get(pKey) || [];
      const existingPln = matchedEmps.length;
      const existingTad = matchedTadEmps.length;
      const existingGabungan = existingPln + existingTad;

      const pegawaiEksisting =
        headcountMode === 'pln'
          ? existingPln
          : headcountMode === 'tad'
          ? existingTad
          : existingGabungan;

      const matchedFormation = matchFormationToSlot(slot, ftkFormations);
      const ftkIdeal = matchedFormation ? Math.max(0, Number(matchedFormation.ftkIdeal) || 0) : 0;

      // Master Prompt §5.B: GAP = Kebutuhan Personel - Existing Personel
      const gapPersonel = kebutuhanPersonelWla - pegawaiEksisting;
      const gapPln = kebutuhanPersonelWla - existingPln;
      const gapGabungan = kebutuhanPersonelWla - existingGabungan;
      const selisihWlaVsFtk = kebutuhanPersonelWla - ftkIdeal;
      const statusKebutuhan = classifyHeadcountGap(gapPersonel);
      const persentasePemenuhan =
        kebutuhanPersonelWla > 0
          ? Math.round((pegawaiEksisting / kebutuhanPersonelWla) * 1000) / 10
          : pegawaiEksisting > 0
          ? 100
          : 0;
      const tingkatUtilisasiPct =
        pegawaiEksisting > 0 && effMenit > 0
          ? Math.round((totalWorkhourMenit / (pegawaiEksisting * effMenit)) * 1000) / 10
          : totalWorkhourMenit > 0
          ? 100
          : 0;

      return {
        key: pKey,
        unitKerja: slot.unitKerja,
        bidang: slot.bidang,
        subBidang: slot.subBidang,
        lokasiPembangkit: slot.lokasiPembangkit,
        namaJabatan: slot.namaJabatan,
        jenjangJabatan: slot.jenjangJabatan,
        positionGrade: slot.positionGrade,
        activityCount: evActs.length,
        totalWorkhourMenit,
        totalWorkhourJam,
        manhourPerTahun: totalWorkhourJam,
        effectiveWorkMinutesUsed: effMenit,
        fteMentah,
        kebutuhanPersonelWla,
        existingPln,
        existingTad,
        existingGabungan,
        pegawaiEksisting,
        matchedEmployees: matchedEmps,
        matchedTadEmployees: matchedTadEmps,
        ftkIdeal,
        matchedFormationId: matchedFormation?.formationId || null,
        gapPersonel,
        gapPln,
        gapGabungan,
        selisihWlaVsFtk,
        statusKebutuhan,
        persentasePemenuhan,
        tingkatUtilisasiPct,
        topActivityName,
        topActivityMinutes,
      };
    })
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit);

  // Unit groupings
  const unitsToShow: SppdUnitWork[] =
    unitScope === 'ALL'
      ? WLA_UNITS
      : unitScope === 'KANTOR_UP'
      ? ['UP Kapuas']
      : [unitScope];
  const byUnit: WlaAggregateSummary[] = unitsToShow.map((unit) => {
    const unitPositions = jabatanEvaluations.filter((j) => j.unitKerja === unit);
    return aggregatePositions(unit, unit, unitPositions, effectiveWorkTime.waktuKerjaEfektifMenit);
  });

  // Strictly separated Kantor UP Kapuas Bidang summary
  const kantorUpPositions = jabatanEvaluations.filter((j) => j.unitKerja === 'UP Kapuas');
  const kantorUpBuckets = new Map<string, WlaJabatanEvaluation[]>();
  kantorUpPositions.forEach((j) => {
    const arr = kantorUpBuckets.get(j.bidang) || [];
    arr.push(j);
    kantorUpBuckets.set(j.bidang, arr);
  });
  const byKantorUp: WlaAggregateSummary[] = Array.from(kantorUpBuckets.entries())
    .map(([label, pos]) =>
      aggregatePositions(label, label, pos, effectiveWorkTime.waktuKerjaEfektifMenit)
    )
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit);

  // Strictly separated 4 Unit Layanan summary
  const byUnitLayanan: WlaAggregateSummary[] = WLA_UNIT_LAYANAN_LIST.map((ul) => {
    const pos = jabatanEvaluations.filter((j) => j.unitKerja === ul);
    return aggregatePositions(ul, ul, pos, effectiveWorkTime.waktuKerjaEfektifMenit);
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

  const siteBuckets = new Map<string, WlaJabatanEvaluation[]>();
  jabatanEvaluations.forEach((j) => {
    const label = `${j.unitKerja} · ${j.lokasiPembangkit || '-'}`;
    const arr = siteBuckets.get(label) || [];
    arr.push(j);
    siteBuckets.set(label, arr);
  });
  const byLokasiPembangkit: WlaAggregateSummary[] = Array.from(siteBuckets.entries())
    .map(([label, pos]) =>
      aggregatePositions(label, label, pos, effectiveWorkTime.waktuKerjaEfektifMenit)
    )
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit);

  // Activity Category breakdown
  const catMap = new Map<string, { count: number; minutes: number }>();
  let totalActMinutesAll = 0;
  evaluatedActivities.forEach((ev) => {
    const kat = (ev.activity.kategoriAktivitas || '').trim() || 'Aktivitas Rutin';
    const cur = catMap.get(kat) || { count: 0, minutes: 0 };
    cur.count += 1;
    cur.minutes += ev.totalWorkhourMenit;
    totalActMinutesAll += ev.totalWorkhourMenit;
    catMap.set(kat, cur);
  });
  const byKategoriAktivitas: WlaCategoryBreakdown[] = Array.from(catMap.entries())
    .map(([kategori, v]) => ({
      kategori,
      activityCount: v.count,
      totalWorkhourMenit: Math.round(v.minutes * 100) / 100,
      totalWorkhourJam: Math.round((v.minutes / 60) * 100) / 100,
      pctOfTotal:
        totalActMinutesAll > 0 ? Math.round((v.minutes / totalActMinutesAll) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit);

  const heatmapCells: WlaHeatmapCell[] = jabatanEvaluations.map((j) => ({
    unitKerja: j.unitKerja,
    bidang: j.bidang,
    lokasiPembangkit: j.lokasiPembangkit,
    namaJabatan: j.namaJabatan,
    totalWorkhourJam: j.totalWorkhourJam,
    utilisasiPct: j.tingkatUtilisasiPct,
    kebutuhanWla: j.kebutuhanPersonelWla,
    eksisting: j.pegawaiEksisting,
    existingPln: j.existingPln,
    existingTad: j.existingTad,
    gapPersonel: j.gapPersonel,
  }));

  const filteredRisks = risks
    .filter((r) => {
      if (!matchesWlaUnitScope(r.unitKerja, unitScope)) return false;
      const rBidCanonical = normalizeWlaBidangAlias(r.unitKerja, r.bidang);
      if (
        bidangFilter !== 'ALL' &&
        normalizeWlaText(rBidCanonical) !== normalizeWlaText(bidangFilter) &&
        normalizeWlaText(r.bidang) !== normalizeWlaText(bidangFilter)
      ) {
        return false;
      }
      if (jabatanFilter !== 'ALL' && normalizeWlaText(r.namaJabatan) !== normalizeWlaText(jabatanFilter)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.riskScore - a.riskScore || a.nomorUrut - b.nomorUrut);

  const scopeLabel =
    unitScope === 'ALL'
      ? 'Konsolidasi UP Kapuas'
      : unitScope === 'KANTOR_UP'
      ? 'Kantor UP Kapuas'
      : unitScope;

  const totalSummary = aggregatePositions(
    unitScope,
    scopeLabel,
    jabatanEvaluations,
    effectiveWorkTime.waktuKerjaEfektifMenit
  );

  const topWorkloadActivities = [...evaluatedActivities]
    .sort((a, b) => b.totalWorkhourMenit - a.totalWorkhourMenit)
    .slice(0, 10);

  const topUtilizationPositions = [...jabatanEvaluations]
    .sort((a, b) => b.tingkatUtilisasiPct - a.tingkatUtilisasiPct || b.totalWorkhourMenit - a.totalWorkhourMenit)
    .slice(0, 10);

  // Master Prompt §5.B: gapPersonel > 0 means Kekurangan Personel
  const deficitPositions = jabatanEvaluations
    .filter((j) => j.gapPersonel > 0)
    .sort((a, b) => b.gapPersonel - a.gapPersonel || b.tingkatUtilisasiPct - a.tingkatUtilisasiPct);

  const surplusPositions = jabatanEvaluations
    .filter((j) => j.gapPersonel < 0)
    .sort((a, b) => a.gapPersonel - b.gapPersonel);

  const totalKekuranganPersonel = deficitPositions.reduce((sum, p) => sum + p.gapPersonel, 0);
  const totalSurplusPersonel = surplusPositions.reduce(
    (sum, p) => sum + Math.abs(p.gapPersonel),
    0
  );

  const bidangTop = byBidang[0] || null;
  const unitMostDeficit =
    [...byUnit]
      .filter((u) => u.totalKebutuhanWla > 0)
      .sort((a, b) => b.totalGapPersonel - a.totalGapPersonel)[0] || null;
  const topAct = topWorkloadActivities[0] || null;
  const topUtilPos = topUtilizationPositions[0] || null;

  const kpis: WlaDashboardKpis = {
    headcountMode,
    totalAktivitas: evaluatedActivities.length,
    totalWorkhourMenit: totalSummary.totalWorkhourMenit,
    totalWorkhourJam: totalSummary.totalWorkhourJam,
    totalManhourPerTahun: totalSummary.manhourPerTahun,
    totalKebutuhanPersonelWla: totalSummary.totalKebutuhanWla,
    totalExistingPln: totalSummary.totalExistingPln,
    totalExistingTad: totalSummary.totalExistingTad,
    totalExistingGabungan: totalSummary.totalExistingGabungan,
    totalPegawaiEksisting: totalSummary.totalEksisting,
    totalFtkIdeal: totalSummary.totalFtkIdeal,
    totalGapPersonel: totalSummary.totalGapPersonel,
    totalKekuranganPersonel,
    totalSurplusPersonel,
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
          kekurangan: Math.max(0, unitMostDeficit.totalGapPersonel),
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

  const unmatchedEmployeesInScope = unmatchedEmployees.filter((e) =>
    matchesWlaUnitScope(resolveEmployeeUnit(e), unitScope)
  );
  const unmatchedTadInScope = unmatchedTad.filter((t) =>
    matchesWlaUnitScope(normalizeWlaUnit(t.unitKerja || 'UP Kapuas'), unitScope)
  );

  // Auto-generate analytical fulfillment recommendations for all positions with gap or high utilization
  const hasUnitSurplusPln = surplusPositions.some((p) => p.existingPln > 0);
  const hasUnitSurplusTad = surplusPositions.some((p) => p.existingTad > 0);

  const priorityOrder: Record<WlaFulfillmentPriority, number> = {
    Tinggi: 0,
    Menengah: 1,
    Rendah: 2,
  };

  const autoRecommendations: WlaAutoRecommendationDraft[] = jabatanEvaluations
    .filter((pos) => pos.gapPersonel !== 0 || pos.tingkatUtilisasiPct >= 95)
    .map((pos) => {
      const linked = filteredRisks.filter(
        (r) =>
          r.unitKerja === pos.unitKerja &&
          normalizeWlaText(r.namaJabatan) === normalizeWlaText(pos.namaJabatan)
      );
      return buildPriorityAndStrategyForPosition({
        pos,
        linkedRisks: linked,
        hasUnitSurplusPln,
        hasUnitSurplusTad,
      });
    })
    .sort(
      (a, b) =>
        priorityOrder[a.prioritas] - priorityOrder[b.prioritas] ||
        b.gapPersonel - a.gapPersonel ||
        b.utilisasiPct - a.utilisasiPct
    );

  return {
    unitScope,
    headcountMode,
    effectiveWorkTime,
    evaluatedActivities,
    duplicateActivityCount,
    jabatanEvaluations,
    byUnit,
    byKantorUp,
    byUnitLayanan,
    byBidang,
    bySubBidang,
    byLokasiPembangkit,
    byKategoriAktivitas,
    heatmapCells,
    kpis,
    topWorkloadActivities,
    topUtilizationPositions,
    deficitPositions,
    surplusPositions,
    filteredRisks,
    unmatchedEmployeesInScope,
    unmatchedTadInScope,
    orgWarnings,
    autoRecommendations,
  };
};

export interface WlaWhatIfScenarioInput {
  jamKerjaPerHari: number;
  kelonggaranPribadiPct: number;
  workloadMultiplierPct: number; // e.g., 100 = baseline, 115 = +15% workload
  additionalPersonnel: number; // e.g., +2 simulated hires
  metodePembulatan?: WlaRoundingMode;
}

export interface WlaWhatIfComparison {
  baselineEffectiveHours: number;
  scenarioEffectiveHours: number;
  baselineTotalWorkhourJam: number;
  scenarioTotalWorkhourJam: number;
  baselineKebutuhanWla: number;
  scenarioKebutuhanWla: number;
  baselineExisting: number;
  scenarioExisting: number;
  baselineGap: number;
  scenarioGap: number;
  baselineUtilisasiPct: number;
  scenarioUtilisasiPct: number;
}

export const simulateWhatIfScenario = (
  evaluation: WlaWorkspaceEvaluation,
  baseParams: Partial<WlaWorkTimeParams> | null | undefined,
  scenario: WlaWhatIfScenarioInput
): WlaWhatIfComparison => {
  const scenarioTime = computeEffectiveWorkTime({
    ...(baseParams || {}),
    jamKerjaPerHari: scenario.jamKerjaPerHari,
    kelonggaranPribadiPct: scenario.kelonggaranPribadiPct,
  });
  const mult = Math.max(0.1, (Number(scenario.workloadMultiplierPct) || 100) / 100);
  const rounding = scenario.metodePembulatan || baseParams?.metodePembulatan || 'ceil';

  let scenarioWorkhourMenit = 0;
  let scenarioKebutuhanWla = 0;
  evaluation.jabatanEvaluations.forEach((j) => {
    const adjMenit = j.totalWorkhourMenit * mult;
    scenarioWorkhourMenit += adjMenit;
    const rawFte =
      scenarioTime.waktuKerjaEfektifMenit > 0
        ? adjMenit / scenarioTime.waktuKerjaEfektifMenit
        : 0;
    scenarioKebutuhanWla += applyHeadcountRounding(rawFte, rounding);
  });

  const baselineExisting = evaluation.kpis.totalPegawaiEksisting;
  const scenarioExisting = Math.max(0, baselineExisting + Math.round(scenario.additionalPersonnel || 0));
  const scenarioGap = scenarioKebutuhanWla - scenarioExisting;
  const scenarioUtilisasiPct =
    scenarioExisting > 0 && scenarioTime.waktuKerjaEfektifMenit > 0
      ? Math.round(
          (scenarioWorkhourMenit / (scenarioExisting * scenarioTime.waktuKerjaEfektifMenit)) * 1000
        ) / 10
      : scenarioWorkhourMenit > 0
      ? 100
      : 0;

  return {
    baselineEffectiveHours: evaluation.effectiveWorkTime.waktuKerjaEfektifJam,
    scenarioEffectiveHours: scenarioTime.waktuKerjaEfektifJam,
    baselineTotalWorkhourJam: evaluation.kpis.totalWorkhourJam,
    scenarioTotalWorkhourJam: Math.round((scenarioWorkhourMenit / 60) * 100) / 100,
    baselineKebutuhanWla: evaluation.kpis.totalKebutuhanPersonelWla,
    scenarioKebutuhanWla,
    baselineExisting,
    scenarioExisting,
    baselineGap: evaluation.kpis.totalGapPersonel,
    scenarioGap,
    baselineUtilisasiPct: evaluation.kpis.tingkatUtilisasiRataRata,
    scenarioUtilisasiPct,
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
  tadEmployees?: TadEmployee[];
  ftkFormations: FtkFormationRecord[];
}): WlaStudyComparisonResult => {
  const {
    studyA,
    activitiesA,
    paramsA,
    studyB,
    activitiesB,
    paramsB,
    employees,
    tadEmployees = [],
    ftkFormations,
  } = params;

  const evalA = evaluateWlaWorkspace({
    activities: activitiesA,
    workTimeParams: paramsA,
    risks: [],
    employees,
    tadEmployees,
    ftkFormations,
  });
  const evalB = evaluateWlaWorkspace({
    activities: activitiesB,
    workTimeParams: paramsB,
    risks: [],
    employees,
    tadEmployees,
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
