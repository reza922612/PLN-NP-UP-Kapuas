import {
  AtkRole,
  AtkStockHealthStatus,
  AtkUnitWork,
  UserProfile,
} from '../types';

export const ATK_UNIT_OPTIONS: AtkUnitWork[] = [
  'UP Kapuas',
  'ULPLTD Sei Raya',
  'ULPLTG/D Siantan',
  'ULPLTD Ketapang',
  'ULPLTD Sanggau dan Sintang',
];

export const ATK_UNIT_CODES: Record<AtkUnitWork, string> = {
  'UP Kapuas': 'UPKS',
  'ULPLTD Sei Raya': 'ULSR',
  'ULPLTG/D Siantan': 'ULST',
  'ULPLTD Ketapang': 'ULKP',
  'ULPLTD Sanggau dan Sintang': 'ULSS',
};

export const ATK_DEFAULT_CATEGORIES: string[] = [
  'Kertas dan Amplop',
  'Alat Tulis',
  'Perlengkapan Arsip',
  'Perlengkapan Kantor',
  'Perlengkapan Cetak',
  'Perlengkapan Komputer',
  'Perlengkapan Kebersihan',
  'Kebutuhan Administrasi Lainnya',
];

export const ATK_SATUAN_OPTIONS: string[] = [
  'Pcs',
  'Buah',
  'Rim',
  'Box',
  'Pack',
  'Lusin',
  'Unit',
  'Set',
  'Roll',
  'Botol',
  'Buku',
  'Lembar',
  'Karton',
];

export const ATK_SUMBER_ANGGARAN_OPTIONS: string[] = [
  'Anggaran Operasi (AO)',
  'Anggaran Investasi (AI)',
  'PRK Administrasi Umum',
  'Kas Kecil Unit',
  'Biaya Pemeliharaan Kantor',
];

export const ATK_BUDGET_ALERT_THRESHOLDS = {
  WARNING_PCT: 80,
  EXCEEDED_PCT: 100,
};

export interface AtkStockHealthInfo {
  status: AtkStockHealthStatus;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  textClass: string;
  priority: number; // 0 = Habis, 1 = Kritis, 2 = Menipis, 3 = Aman
}

export function evaluateAtkStockHealth(
  currentStock: number,
  minStock: number
): AtkStockHealthInfo {
  const stock = Number(currentStock) || 0;
  const min = Math.max(0, Number(minStock) || 0);
  const approachingLimit = min === 0 ? 2 : min + Math.max(2, Math.ceil(min * 0.25));

  if (stock <= 0) {
    return {
      status: 'Habis',
      label: 'Stok Habis',
      shortLabel: 'Habis',
      description: 'Stok 0 — Segera lakukan pembelian ulang atau transfer antarunit.',
      badgeClass:
        'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/70',
      textClass: 'text-red-600 dark:text-red-400',
      priority: 0,
    };
  }

  if (stock < min) {
    return {
      status: 'Kritis',
      label: 'Stok Kritis',
      shortLabel: 'Kritis',
      description: `Stok (${stock}) di bawah batas minimum (${min}) — Harus segera dibeli.`,
      badgeClass:
        'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800/70',
      textClass: 'text-orange-600 dark:text-orange-400',
      priority: 1,
    };
  }

  if (stock <= approachingLimit) {
    return {
      status: 'Menipis',
      label: 'Stok Menipis',
      shortLabel: 'Menipis',
      description: `Stok (${stock}) mendekati batas minimum (${min}).`,
      badgeClass:
        'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70',
      textClass: 'text-amber-600 dark:text-amber-400',
      priority: 2,
    };
  }

  return {
    status: 'Aman',
    label: 'Stok Aman',
    shortLabel: 'Aman',
    description: `Stok (${stock}) berada di atas batas minimum (${min}).`,
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    priority: 3,
  };
}

export interface AtkAccessProfile {
  atkRole: AtkRole;
  roleLabel: string;
  assignedUnit: AtkUnitWork | null;
  canManageAllUnits: boolean;
  canManageOwnUnit: boolean;
  canEditMaster: boolean;
  canApproveTransactions: boolean;
  canEditBudget: boolean;
  canReadDashboard: boolean;
  canSubmitUsageRequest: boolean;
}

export function normalizeAtkUnit(unit?: string | null): AtkUnitWork {
  const lower = String(unit || '').toLowerCase();
  if (lower.includes('sei raya') || lower.includes('sungai raya')) return 'ULPLTD Sei Raya';
  if (lower.includes('siantan')) return 'ULPLTG/D Siantan';
  if (lower.includes('ketapang')) return 'ULPLTD Ketapang';
  if (lower.includes('sanggau') || lower.includes('sintang')) return 'ULPLTD Sanggau dan Sintang';
  return 'UP Kapuas';
}

export function resolveAtkAccessProfile(profile?: UserProfile | null): AtkAccessProfile {
  if (!profile) {
    return {
      atkRole: 'pegawai',
      roleLabel: 'Pegawai',
      assignedUnit: null,
      canManageAllUnits: false,
      canManageOwnUnit: false,
      canEditMaster: false,
      canApproveTransactions: false,
      canEditBudget: false,
      canReadDashboard: false,
      canSubmitUsageRequest: false,
    };
  }

  if (profile.role === 'super_admin') {
    return {
      atkRole: 'super_admin',
      roleLabel: 'Super Admin',
      assignedUnit: null,
      canManageAllUnits: true,
      canManageOwnUnit: true,
      canEditMaster: true,
      canApproveTransactions: true,
      canEditBudget: true,
      canReadDashboard: true,
      canSubmitUsageRequest: true,
    };
  }

  if (profile.role === 'admin') {
    const isUnitAdmin = profile.atkRole === 'admin_unit' && Boolean(profile.unitId);
    if (isUnitAdmin) {
      const assigned = normalizeAtkUnit(profile.unitId);
      return {
        atkRole: 'admin_unit',
        roleLabel: `Admin Unit (${assigned})`,
        assignedUnit: assigned,
        canManageAllUnits: false,
        canManageOwnUnit: true,
        canEditMaster: true,
        canApproveTransactions: true,
        canEditBudget: true,
        canReadDashboard: true,
        canSubmitUsageRequest: true,
      };
    }
    return {
      atkRole: 'admin_up',
      roleLabel: 'Admin UP Kapuas',
      assignedUnit: null,
      canManageAllUnits: true,
      canManageOwnUnit: true,
      canEditMaster: true,
      canApproveTransactions: true,
      canEditBudget: true,
      canReadDashboard: true,
      canSubmitUsageRequest: true,
    };
  }

  if (profile.role === 'viewer') {
    return {
      atkRole: 'manager',
      roleLabel: 'Pimpinan / Manager',
      assignedUnit: null,
      canManageAllUnits: false,
      canManageOwnUnit: false,
      canEditMaster: false,
      canApproveTransactions: false,
      canEditBudget: false,
      canReadDashboard: true,
      canSubmitUsageRequest: false,
    };
  }

  return {
    atkRole: 'pegawai',
    roleLabel: 'Pegawai',
    assignedUnit: profile.unitId ? normalizeAtkUnit(profile.unitId) : null,
    canManageAllUnits: false,
    canManageOwnUnit: false,
    canEditMaster: false,
    canApproveTransactions: false,
    canEditBudget: false,
    canReadDashboard: false,
    canSubmitUsageRequest: true,
  };
}

export function canUserManageAtkUnit(
  access: AtkAccessProfile,
  targetUnit: AtkUnitWork | string
): boolean {
  if (access.canManageAllUnits) return true;
  if (access.canManageOwnUnit && access.assignedUnit) {
    return access.assignedUnit === targetUnit;
  }
  return false;
}

export function formatRupiah(amount: number): string {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function generateNextAtkCode(
  unitKerja: AtkUnitWork,
  existingCodes: string[]
): string {
  const unitCode = ATK_UNIT_CODES[unitKerja] || 'UPKS';
  const prefix = `ATK-${unitCode}-`;
  let maxSeq = 0;
  existingCodes.forEach((code) => {
    if (typeof code === 'string' && code.startsWith(prefix)) {
      const tail = Number(code.slice(prefix.length));
      if (Number.isFinite(tail) && tail > maxSeq) {
        maxSeq = tail;
      }
    }
  });
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateAtkTransactionNumber(
  prefix: 'BELI' | 'PAKAI' | 'TRF' | 'OPN',
  unitKerja: AtkUnitWork,
  dateStr?: string
): string {
  const unitCode = ATK_UNIT_CODES[unitKerja] || 'UPKS';
  const ym = (dateStr || new Date().toISOString().slice(0, 10)).replace(/-/g, '').slice(0, 6);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${unitCode}-${ym}-${rand}`;
}
