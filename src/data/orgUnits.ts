import {
  Employee,
  OrgPositionCategoryItem,
  OrgStructureNodeItem,
  SppdUnitWork,
} from '../types';
import { mapUnitPelaksanaToSppdUnit } from './sppdConstants';

export type OrgUnitCode = 'UPKS' | 'ULSR' | 'ULST' | 'ULKP' | 'ULSS';

export interface OrgUnitMeta {
  id: SppdUnitWork;
  code: OrgUnitCode;
  shortName: string;
  subtitle: string;
  isParentUnit: boolean;
}

export const ORG_UNIT_CODE_MAP: Record<SppdUnitWork, OrgUnitCode> = {
  'UP Kapuas': 'UPKS',
  'ULPLTD Sei Raya': 'ULSR',
  'ULPLTG/D Siantan': 'ULST',
  'ULPLTD Ketapang': 'ULKP',
  'ULPLTD Sanggau dan Sintang': 'ULSS',
};

export const getUnitCodeById = (unitId: SppdUnitWork): OrgUnitCode =>
  ORG_UNIT_CODE_MAP[unitId] || 'UPKS';

export const DEFAULT_ORG_POSITION_CATEGORIES: OrgPositionCategoryItem[] = [
  {
    id: 'cat-manager-unit',
    label: 'Manager Unit',
    tierRank: 0,
    isDefault: true,
  },
  {
    id: 'cat-assistant-manager',
    label: 'Assistant Manager / Pejabat Bidang',
    tierRank: 1,
    isDefault: true,
  },
  {
    id: 'cat-team-leader',
    label: 'Team Leader',
    tierRank: 2,
    isDefault: true,
  },
  {
    id: 'cat-pejabat-fungsional',
    label: 'Pejabat Fungsional',
    tierRank: 3,
    isDefault: true,
  },
  {
    id: 'cat-staff-pelaksana',
    label: 'Staff / Pegawai Pelaksana',
    tierRank: 3,
    isDefault: true,
  },
];

export const ORG_UNITS: OrgUnitMeta[] = [
  {
    id: 'UP Kapuas',
    code: 'UPKS',
    shortName: 'UP Kapuas',
    subtitle: 'Kantor Induk & Manajemen Unit Pembangkitan Kapuas',
    isParentUnit: true,
  },
  {
    id: 'ULPLTD Sei Raya',
    code: 'ULSR',
    shortName: 'ULPLTD Sei Raya',
    subtitle: 'Unit Layanan Pusat Listrik Tenaga Diesel Sei Raya',
    isParentUnit: false,
  },
  {
    id: 'ULPLTG/D Siantan',
    code: 'ULST',
    shortName: 'ULPLTG/D Siantan',
    subtitle: 'Unit Layanan Pusat Listrik Tenaga Gas & Diesel Siantan',
    isParentUnit: false,
  },
  {
    id: 'ULPLTD Ketapang',
    code: 'ULKP',
    shortName: 'ULPLTD Ketapang',
    subtitle: 'Unit Layanan Pusat Listrik Tenaga Diesel Ketapang',
    isParentUnit: false,
  },
  {
    id: 'ULPLTD Sanggau dan Sintang',
    code: 'ULSS',
    shortName: 'ULPLTD Sanggau & Sintang',
    subtitle: 'Unit Layanan Pusat Listrik Tenaga Diesel Sanggau dan Sintang',
    isParentUnit: false,
  },
];

export type OrgCardTier = 'top' | 'mid' | 'lead' | 'staff';

export interface ExpectedStructuralSlot {
  id: string;
  title: string;
  bidang: string;
  tier: OrgCardTier;
  matchKeywords: string[];
  excludeKeywords?: string[];
}

const UP_KAPUAS_SLOTS: ExpectedStructuralSlot[] = [
  {
    id: 'slot-up-manager',
    title: 'Manager UP Kapuas',
    bidang: 'Manager UP',
    tier: 'top',
    matchKeywords: ['manager unit', 'manajer unit', 'manager up', 'manajer up'],
  },
  {
    id: 'slot-up-operasi',
    title: 'Assistant Manager Operasi',
    bidang: 'Bidang Operasi',
    tier: 'mid',
    matchKeywords: ['operasi'],
  },
  {
    id: 'slot-up-pemeliharaan',
    title: 'Assistant Manager Pemeliharaan',
    bidang: 'Bidang Pemeliharaan',
    tier: 'mid',
    matchKeywords: ['pemeliharaan'],
  },
  {
    id: 'slot-up-engineering',
    title: 'Assistant Manager Engineering',
    bidang: 'Bidang Engineering',
    tier: 'mid',
    matchKeywords: ['engineering', 'enjiniring'],
  },
  {
    id: 'slot-up-business',
    title: 'Assistant Manager Business Support',
    bidang: 'Bidang Business Support',
    tier: 'mid',
    matchKeywords: ['business support', 'keuangan', 'sdm', 'pengadaan'],
  },
  {
    id: 'slot-up-k3',
    title: 'Team Leader K3 dan Keamanan',
    bidang: 'Bidang K3 dan Keamanan',
    tier: 'lead',
    matchKeywords: ['k3', 'keamanan'],
  },
  {
    id: 'slot-up-lingkungan',
    title: 'Team Leader Lingkungan',
    bidang: 'Bidang Lingkungan',
    tier: 'lead',
    matchKeywords: ['lingkungan'],
  },
];

const buildUlSlots = (unitName: string): ExpectedStructuralSlot[] => [
  {
    id: `slot-ul-manager-${unitName}`,
    title: `Manager ${unitName}`,
    bidang: 'Manager UL',
    tier: 'top',
    matchKeywords: ['manager ul', 'manajer ul', 'manager unit layanan', 'manajer unit layanan', 'manager pltd', 'kepala unit'],
  },
  {
    id: `slot-ul-operasi-${unitName}`,
    title: 'Team Leader Operasi UL',
    bidang: 'Bidang Operasi UL',
    tier: 'lead',
    matchKeywords: ['operasi'],
  },
  {
    id: `slot-ul-pemeliharaan-${unitName}`,
    title: 'Team Leader Pemeliharaan UL',
    bidang: 'Bidang Pemeliharaan UL',
    tier: 'lead',
    matchKeywords: ['pemeliharaan'],
  },
  {
    id: `slot-ul-k3l-${unitName}`,
    title: 'Team Leader K3, Lingkungan & Keamanan UL',
    bidang: 'Bidang K3, Lingkungan dan Keamanan UL',
    tier: 'lead',
    matchKeywords: ['k3', 'lingkungan', 'keamanan'],
  },
];

export const getExpectedSlotsForUnit = (unit: SppdUnitWork): ExpectedStructuralSlot[] => {
  if (unit === 'UP Kapuas') return UP_KAPUAS_SLOTS;
  return buildUlSlots(unit);
};

export type EmployeeLifecycleStatus = 'Aktif' | 'Mutasi Keluar' | 'Pensiun';

const getTodayIsoLocal = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const isValidIsoDateStr = (val?: string | null): val is string =>
  typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());

export const resolveEmployeeLifecycleStatus = (
  emp: Pick<
    Employee,
    'placementStatus' | 'tanggalBerakhirBekerja' | 'tanggalPensiunNormal'
  >,
  referenceDateIso: string = getTodayIsoLocal()
): EmployeeLifecycleStatus => {
  if (emp.placementStatus === 'Pensiun') return 'Pensiun';
  if (emp.placementStatus === 'Mutasi Keluar') return 'Mutasi Keluar';

  const endDate = (emp.tanggalBerakhirBekerja || '').trim();
  if (isValidIsoDateStr(endDate) && endDate <= referenceDateIso) {
    return 'Pensiun';
  }

  const retireDate = (emp.tanggalPensiunNormal || '').trim();
  if (isValidIsoDateStr(retireDate) && retireDate <= referenceDateIso) {
    return 'Pensiun';
  }

  return 'Aktif';
};

export const isEmployeeActiveInOrg = (emp: Employee): boolean =>
  resolveEmployeeLifecycleStatus(emp) === 'Aktif';

export interface EmployeeHeadcountSummary {
  activeTotal: number;
  organic: number;
  taskForce: number;
  subcontract: number;
  mutasiKeluarCount: number;
  pensiunCount: number;
  totalRegistered: number;
  byUnit: Record<SppdUnitWork, number>;
}

export const computeEmployeeHeadcountSummary = (
  employees: Employee[]
): EmployeeHeadcountSummary => {
  const byUnit: Record<SppdUnitWork, number> = {
    'UP Kapuas': 0,
    'ULPLTD Sei Raya': 0,
    'ULPLTG/D Siantan': 0,
    'ULPLTD Ketapang': 0,
    'ULPLTD Sanggau dan Sintang': 0,
  };

  let activeTotal = 0;
  let organic = 0;
  let taskForce = 0;
  let subcontract = 0;
  let mutasiKeluarCount = 0;
  let pensiunCount = 0;

  employees.forEach((emp) => {
    const lifecycle = resolveEmployeeLifecycleStatus(emp);
    if (lifecycle === 'Mutasi Keluar') {
      mutasiKeluarCount += 1;
      return;
    }
    if (lifecycle === 'Pensiun') {
      pensiunCount += 1;
      return;
    }
    activeTotal += 1;
    if (emp.status === 'Pegawai Organik') organic += 1;
    else if (emp.status === 'Pegawai Tugas Khusus') taskForce += 1;
    else if (emp.status === 'Tenaga Alih Daya') subcontract += 1;

    const mappedUnit = mapUnitPelaksanaToSppdUnit(emp.unitPelaksana);
    byUnit[mappedUnit] = (byUnit[mappedUnit] || 0) + 1;
  });

  return {
    activeTotal,
    organic,
    taskForce,
    subcontract,
    mutasiKeluarCount,
    pensiunCount,
    totalRegistered: employees.length,
    byUnit,
  };
};

export const resolveEmployeeUnit = (emp: Employee): SppdUnitWork =>
  mapUnitPelaksanaToSppdUnit(emp.unitPelaksana);

export const resolveEmployeeBidang = (emp: Employee): string => {
  const raw = (emp.bidang || emp.subUnit || '').trim();
  if (raw) return raw;
  const j = (emp.jabatanLengkap || '').toLowerCase();
  if (j.includes('manager up') || j.includes('manager unit')) return 'Manager UP';
  if (j.includes('manager ul') || j.includes('unit layanan')) return 'Manager UL';
  if (j.includes('operasi') && j.includes('pemeliharaan')) return 'Bidang Operasi dan Pemeliharaan';
  if (j.includes('operasi')) return 'Bidang Operasi';
  if (j.includes('pemeliharaan')) return 'Bidang Pemeliharaan';
  if (j.includes('engineering') || j.includes('enjiniring')) return 'Bidang Engineering';
  if (j.includes('business support') || j.includes('sdm') || j.includes('keuangan') || j.includes('pengadaan')) {
    return 'Bidang Business Support';
  }
  if (j.includes('k3') || j.includes('keamanan')) return 'Bidang K3 dan Keamanan';
  if (j.includes('lingkungan')) return 'Bidang Lingkungan';
  return 'Penempatan Umum';
};

export const getRoleTierRank = (jabatan: string): number => {
  const j = (jabatan || '').toLowerCase();
  if (
    j.includes('manager unit') ||
    j.includes('manajer unit') ||
    j.includes('manager up') ||
    j.includes('manajer up') ||
    j.includes('manager ul') ||
    j.includes('manajer ul')
  ) {
    return 0;
  }
  if (j.includes('assistant manager') || j.includes('asman')) return 1;
  if (j.includes('team leader') || j.startsWith('tl ') || j.includes(' tl ')) return 2;
  return 3;
};

export const getRoleTierLabel = (rank: number): string => {
  if (rank === 0) return 'Manajer Unit';
  if (rank === 1) return 'Assistant Manager';
  if (rank === 2) return 'Team Leader';
  return 'Staf & Pelaksana';
};

export const isExecutiveTitle = (jabatan: string): boolean => {
  const j = (jabatan || '').toLowerCase();
  return (
    j.includes('manager') ||
    j.includes('manajer') ||
    j.includes('kepala') ||
    j.includes('direktur') ||
    j.includes('pimpinan')
  );
};

export interface BidangAccentStyle {
  label: string;
  barHex: string;
  barClass: string;
  textClass: string;
  softBgClass: string;
}

export const getBidangAccent = (bidang: string): BidangAccentStyle => {
  const b = (bidang || '').toLowerCase();
  if (b.includes('manager')) {
    return {
      label: 'Manajerial',
      barHex: '#F9D423',
      barClass: 'bg-[#F9D423]',
      textClass: 'text-amber-700 dark:text-[#F9D423]',
      softBgClass: 'bg-amber-50 dark:bg-[#F9D423]/15',
    };
  }
  if (b.includes('operasi')) {
    return {
      label: 'Operasi',
      barHex: '#0072BC',
      barClass: 'bg-[#0072BC]',
      textClass: 'text-[#0072BC] dark:text-[#72C8F1]',
      softBgClass: 'bg-[#EAF6FC] dark:bg-[#0072BC]/20',
    };
  }
  if (b.includes('pemeliharaan')) {
    return {
      label: 'Pemeliharaan',
      barHex: '#0284C7',
      barClass: 'bg-sky-600',
      textClass: 'text-sky-700 dark:text-sky-300',
      softBgClass: 'bg-sky-50 dark:bg-sky-950/50',
    };
  }
  if (b.includes('engineering') || b.includes('enjiniring')) {
    return {
      label: 'Engineering',
      barHex: '#1D4ED8',
      barClass: 'bg-blue-700',
      textClass: 'text-blue-700 dark:text-blue-300',
      softBgClass: 'bg-blue-50 dark:bg-blue-950/50',
    };
  }
  if (b.includes('business') || b.includes('sdm') || b.includes('keuangan') || b.includes('pengadaan')) {
    return {
      label: 'Business Support',
      barHex: '#D97706',
      barClass: 'bg-amber-600',
      textClass: 'text-amber-700 dark:text-amber-300',
      softBgClass: 'bg-amber-50 dark:bg-amber-950/40',
    };
  }
  if (b.includes('k3') || b.includes('lingkungan') || b.includes('keamanan')) {
    return {
      label: 'K3 & Lingkungan',
      barHex: '#059669',
      barClass: 'bg-emerald-600',
      textClass: 'text-emerald-700 dark:text-emerald-300',
      softBgClass: 'bg-emerald-50 dark:bg-emerald-950/40',
    };
  }
  return {
    label: 'Umum',
    barHex: '#64748B',
    barClass: 'bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-300',
    softBgClass: 'bg-slate-100 dark:bg-slate-800',
  };
};

export const findVacantSlotsForUnit = (
  unit: SppdUnitWork,
  unitEmployees: Employee[]
): ExpectedStructuralSlot[] => {
  const slots = getExpectedSlotsForUnit(unit);
  return slots.filter((slot) => {
    const isFilled = unitEmployees.some((emp) => {
      const rank = getRoleTierRank(emp.jabatanLengkap);
      const jabatanLower = (emp.jabatanLengkap || '').toLowerCase();
      const bidangLower = resolveEmployeeBidang(emp).toLowerCase();

      if (slot.tier === 'top') {
        return rank === 0 || slot.matchKeywords.some((kw) => jabatanLower.includes(kw));
      }

      if (slot.tier === 'mid') {
        const isMidOrLead = rank === 1 || jabatanLower.includes('assistant manager') || jabatanLower.includes('asman');
        const matchesDomain = slot.matchKeywords.some(
          (kw) => jabatanLower.includes(kw) || bidangLower.includes(kw)
        );
        return isMidOrLead && matchesDomain;
      }

      // TL slot
      const isStructuralLead =
        rank === 2 ||
        rank === 1 ||
        jabatanLower.includes('team leader') ||
        jabatanLower.startsWith('tl ') ||
        jabatanLower.includes(' tl ');
      const matchesDomain = slot.matchKeywords.some(
        (kw) => jabatanLower.includes(kw) || bidangLower.includes(kw)
      );
      return isStructuralLead && matchesDomain;
    });

    return !isFilled;
  });
};

export const findUnitLeader = (unit: SppdUnitWork, unitEmployees: Employee[]): Employee | undefined => {
  const ranked = [...unitEmployees].sort((a, b) => {
    const rA = getRoleTierRank(a.jabatanLengkap);
    const rB = getRoleTierRank(b.jabatanLengkap);
    if (rA !== rB) return rA - rB;
    return a.fullName.localeCompare(b.fullName);
  });
  const top = ranked[0];
  if (!top) return undefined;
  if (getRoleTierRank(top.jabatanLengkap) === 0 || isExecutiveTitle(top.jabatanLengkap)) {
    return top;
  }
  if (unit !== 'UP Kapuas' && getRoleTierRank(top.jabatanLengkap) <= 2) {
    return top;
  }
  return undefined;
};

export const inferCategoryFromJabatan = (
  jabatan: string,
  categories: OrgPositionCategoryItem[] = DEFAULT_ORG_POSITION_CATEGORIES
): OrgPositionCategoryItem => {
  const list = categories.length > 0 ? categories : DEFAULT_ORG_POSITION_CATEGORIES;
  const j = (jabatan || '').toLowerCase();
  const rank = getRoleTierRank(jabatan);

  if (rank === 0) {
    return list.find((c) => c.tierRank === 0) || list[0];
  }
  if (rank === 1) {
    return list.find((c) => c.tierRank === 1) || list[0];
  }
  if (rank === 2) {
    return list.find((c) => c.tierRank === 2) || list[0];
  }
  if (j.includes('fungsional') || j.includes('engineer') || j.includes('analyst') || j.includes('officer')) {
    return (
      list.find((c) => c.id === 'cat-pejabat-fungsional' || c.label.toLowerCase().includes('fungsional')) ||
      list.find((c) => c.tierRank === 3) ||
      list[list.length - 1]
    );
  }
  return (
    list.find((c) => c.id === 'cat-staff-pelaksana' || c.label.toLowerCase().includes('staff')) ||
    list.find((c) => c.tierRank === 3) ||
    list[list.length - 1]
  );
};

export const getSafeStoredPhotoUrl = (photoUrl?: string | null): string | null => {
  if (!photoUrl || typeof photoUrl !== 'string') return null;
  const trimmed = photoUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.length > 512) return null;
  return trimmed;
};

export const wouldNodeCreateCycle = (
  nodes: OrgStructureNodeItem[],
  childNodeId: string,
  targetParentId: string | null | undefined
): boolean => {
  if (!targetParentId) return false;
  if (childNodeId === targetParentId) return true;
  const parentMap = new Map<string, string | null>();
  nodes.forEach((n) => parentMap.set(n.nodeId, n.parentNodeId || null));

  let cur: string | null | undefined = targetParentId;
  const visited = new Set<string>([childNodeId]);
  while (cur) {
    if (visited.has(cur)) return true;
    visited.add(cur);
    cur = parentMap.get(cur);
  }
  return false;
};

export const getDescendantNodeIds = (
  nodes: OrgStructureNodeItem[],
  rootNodeId: string
): Set<string> => {
  const childrenMap = new Map<string, string[]>();
  nodes.forEach((n) => {
    if (n.parentNodeId) {
      const list = childrenMap.get(n.parentNodeId) || [];
      list.push(n.nodeId);
      childrenMap.set(n.parentNodeId, list);
    }
  });

  const descendants = new Set<string>();
  const stack = [rootNodeId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    const kids = childrenMap.get(cur) || [];
    kids.forEach((k) => {
      if (!descendants.has(k)) {
        descendants.add(k);
        stack.push(k);
      }
    });
  }
  return descendants;
};

export const buildDefaultNodesFromEmployees = (
  unitId: SppdUnitWork,
  allActiveEmployees: Employee[],
  unitEmployees: Employee[],
  categories: OrgPositionCategoryItem[] = DEFAULT_ORG_POSITION_CATEGORIES,
  options?: { includeVacantSlots?: boolean }
): OrgStructureNodeItem[] => {
  const byId = new Map<string, Employee>();
  const byNameLower = new Map<string, Employee>();
  allActiveEmployees.forEach((emp) => {
    if (emp.id) byId.set(emp.id, emp);
    if (emp.fullName) byNameLower.set(emp.fullName.trim().toLowerCase(), emp);
  });

  const unitEmpIdToNodeId = new Map<string, string>();
  unitEmployees.forEach((emp, idx) => {
    const key = emp.id || `emp-${unitId}-${idx}`;
    unitEmpIdToNodeId.set(key, `emp_${key}`);
  });

  const sortedEmps = [...unitEmployees].sort((a, b) => {
    const rDiff = getRoleTierRank(a.jabatanLengkap) - getRoleTierRank(b.jabatanLengkap);
    if (rDiff !== 0) return rDiff;
    return a.fullName.localeCompare(b.fullName);
  });

  const nodes: OrgStructureNodeItem[] = sortedEmps.map((emp, idx) => {
    const empKey = emp.id || `emp-${unitId}-${idx}`;
    const nodeId = `emp_${empKey}`;
    const cat = inferCategoryFromJabatan(emp.jabatanLengkap, categories);

    let supervisor: Employee | undefined;
    if (emp.atasanId && emp.atasanId !== emp.id && byId.has(emp.atasanId)) {
      supervisor = byId.get(emp.atasanId);
    } else if (emp.atasanNama) {
      const matched = byNameLower.get(emp.atasanNama.trim().toLowerCase());
      if (matched && matched.id !== emp.id) supervisor = matched;
    }

    let parentNodeId: string | null = null;
    let externalCoordinatorLabel: string | null = null;

    if (supervisor?.id && unitEmpIdToNodeId.has(supervisor.id)) {
      parentNodeId = unitEmpIdToNodeId.get(supervisor.id) || null;
    } else if (supervisor) {
      externalCoordinatorLabel = `${supervisor.fullName} (${resolveEmployeeUnit(supervisor)})`;
    } else if (emp.atasanNama && emp.atasanNama.trim()) {
      externalCoordinatorLabel = emp.atasanNama.trim();
    }

    return {
      nodeId,
      unitId,
      positionTitle: emp.jabatanLengkap || 'Staf Pelaksana',
      categoryId: cat.id,
      categoryLabel: cat.label,
      tierRank: cat.tierRank,
      bidang: resolveEmployeeBidang(emp),
      status: 'Terisi',
      employeeId: emp.id || null,
      displayName: emp.fullName,
      nip: emp.nip || null,
      photoUrl: getSafeStoredPhotoUrl(emp.photoUrl),
      refJabatanResmi: emp.jabatanLengkap || null,
      refBidangResmi: resolveEmployeeBidang(emp),
      refUnitResmi: emp.unitPelaksana || unitId,
      parentNodeId,
      externalCoordinatorLabel,
      sortOrder: (idx + 1) * 10,
      allowDuplicateEmployee: false,
      notes: null,
    };
  });

  // Prevent accidental cycles in auto-seeded nodes
  const safeNodes = nodes.map((n) => ({ ...n }));
  safeNodes.forEach((n) => {
    if (n.parentNodeId && wouldNodeCreateCycle(safeNodes, n.nodeId, n.parentNodeId)) {
      n.parentNodeId = null;
    }
  });

  // Optionally include vacant expected slots (used when switching to custom_structure mode)
  if (options?.includeVacantSlots) {
    const vacantSlots = findVacantSlotsForUnit(unitId, unitEmployees);
    const topLeaderNode =
      safeNodes.find((n) => n.tierRank === 0 && n.status === 'Terisi') ||
      safeNodes.find((n) => n.parentNodeId === null && n.tierRank <= 1);

    vacantSlots.forEach((slot, sIdx) => {
      const cat =
        categories.find((c) =>
          slot.tier === 'top'
            ? c.tierRank === 0
            : slot.tier === 'mid'
            ? c.tierRank === 1
            : c.tierRank === 2
        ) || categories[0];

      safeNodes.push({
        nodeId: `vacant_${slot.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        unitId,
        positionTitle: slot.title,
        categoryId: cat.id,
        categoryLabel: cat.label,
        tierRank: cat.tierRank,
        bidang: slot.bidang,
        status: 'Kosong',
        employeeId: null,
        displayName: 'Posisi Kosong',
        nip: null,
        photoUrl: null,
        refJabatanResmi: null,
        refBidangResmi: null,
        refUnitResmi: null,
        parentNodeId: slot.tier === 'top' ? null : topLeaderNode?.nodeId || null,
        externalCoordinatorLabel: null,
        sortOrder: (safeNodes.length + sIdx + 1) * 10,
        allowDuplicateEmployee: false,
        notes: 'Posisi struktural standar belum terisi',
      });
    });
  }

  return safeNodes;
};

