import * as XLSX from 'xlsx';
import {
  FtkFormationRecord,
  FtkPlanProposalStatus,
  FtkWorkforceFulfillmentType,
  SppdUnitWork,
} from '../types';
import {
  FTK_FULFILLMENT_TYPES,
  FTK_PLAN_STATUS_OPTIONS,
  FTK_SEED_TEMPLATES,
} from '../data/ftkConstants';
import {
  buildFormationDedupeKey,
  normalizeFtkText,
  normalizeFtkUnit,
} from './ftkEngine';

export type FtkSheetRole = 'master' | 'eksisting' | 'planning' | 'ignore';

export type FtkMasterColumnField =
  | 'unitKerja'
  | 'bidang'
  | 'subBidang'
  | 'namaJabatan'
  | 'jenjangJabatan'
  | 'positionGrade'
  | 'ftkIdeal'
  | 'eksistingManual'
  | 'keterangan';

export type FtkPlanColumnField =
  | 'unitKerja'
  | 'bidang'
  | 'namaJabatan'
  | 'rencanaPemenuhan'
  | 'jenisPemenuhan'
  | 'targetTahun'
  | 'targetPeriode'
  | 'statusUsulan'
  | 'kandidatNama'
  | 'catatan';

export interface ParsedWorkbookSheet {
  sheetName: string;
  headerRowIndex: number;
  headers: string[];
  rawRows: unknown[][];
  suggestedRole: FtkSheetRole;
  masterMapping: Partial<Record<FtkMasterColumnField, number>>;
  planningMapping: Partial<Record<FtkPlanColumnField, number>>;
}

export interface ValidatedMasterImportRow {
  rowNumber: number;
  dedupeKey: string;
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  ftkIdeal: number;
  useManualEksisting: boolean;
  manualEksisting: number;
  keterangan: string;
  action: 'create' | 'update' | 'error';
  existingFormationId?: string;
  errors: string[];
  warnings: string[];
}

export interface ValidatedPlanImportRow {
  rowNumber: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  namaJabatan: string;
  rencanaPemenuhan: number;
  jenisPemenuhan: FtkWorkforceFulfillmentType;
  targetTahun: number;
  targetPeriode: string;
  statusUsulan: FtkPlanProposalStatus;
  kandidatNama: string;
  catatan: string;
  matchedFormationId?: string | null;
  action: 'create' | 'error';
  errors: string[];
}

const HEADER_KEYWORDS = [
  'unit',
  'bidang',
  'subbidang',
  'sub bidang',
  'jabatan',
  'formasi',
  'jenjang',
  'grade',
  'ideal',
  'ftk',
  'eksisting',
  'existing',
  'rencana',
  'pemenuhan',
  'tahun',
];

const MASTER_ALIASES: Record<FtkMasterColumnField, string[]> = {
  unitKerja: ['unit kerja', 'unit pelaksana', 'unit layanan', 'unit', 'lokasi unit'],
  bidang: ['bidang', 'bagian', 'fungsi', 'divisi'],
  subBidang: ['subbidang', 'sub bidang', 'sub unit', 'subunit', 'seksi'],
  namaJabatan: ['formasi jabatan', 'nama jabatan', 'jabatan', 'posisi jabatan', 'posisi'],
  jenjangJabatan: ['jenjang jabatan', 'jenjang', 'level jabatan', 'level', 'strata'],
  positionGrade: ['position grade', 'pos grade', 'grade jabatan', 'grade', 'pg'],
  ftkIdeal: ['ftk ideal', 'kebutuhan ideal', 'ideal', 'kebutuhan ftk', 'kuota ideal', 'ftk'],
  eksistingManual: ['ftk eksisting', 'eksisting', 'existing', 'aktual', 'jumlah eksisting', 'terisi'],
  keterangan: ['keterangan', 'catatan', 'notes', 'deskripsi', 'remark'],
};

const PLANNING_ALIASES: Record<FtkPlanColumnField, string[]> = {
  unitKerja: ['unit kerja', 'unit pelaksana', 'unit layanan', 'unit'],
  bidang: ['bidang', 'bagian', 'fungsi'],
  namaJabatan: ['formasi jabatan', 'nama jabatan', 'jabatan', 'posisi'],
  rencanaPemenuhan: ['rencana pemenuhan', 'jumlah rencana', 'rencana', 'kebutuhan', 'qty', 'jumlah'],
  jenisPemenuhan: ['jenis pemenuhan', 'strategi pemenuhan', 'metode pemenuhan', 'skema', 'jenis'],
  targetTahun: ['target tahun', 'tahun', 'year'],
  targetPeriode: ['target periode', 'periode', 'gelombang', 'triwulan', 'kuartal', 'semester'],
  statusUsulan: ['status usulan', 'status', 'progress'],
  kandidatNama: ['kandidat', 'nama pegawai pengganti', 'pegawai pengganti', 'nama kandidat'],
  catatan: ['catatan', 'keterangan', 'notes'],
};

const findBestHeaderRow = (rows: unknown[][]): number => {
  const maxInspect = Math.min(rows.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxInspect; i++) {
    const row = rows[i] || [];
    const cells = row.map((c) => normalizeFtkText(String(c ?? '')));
    let score = 0;
    cells.forEach((cell) => {
      if (!cell) return;
      if (HEADER_KEYWORDS.some((kw) => cell.includes(kw))) score += 2;
    });
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestScore > 0 ? bestIdx : 0;
};

const autoMapHeaders = <T extends string>(
  headers: string[],
  aliases: Record<T, string[]>
): Partial<Record<T, number>> => {
  const mapping: Partial<Record<T, number>> = {};
  const normalizedHeaders = headers.map((h) => normalizeFtkText(h));
  const usedCols = new Set<number>();

  (Object.keys(aliases) as T[]).forEach((field) => {
    const aliasList = aliases[field];
    // Pass 1: exact match
    let matchedIdx = normalizedHeaders.findIndex(
      (h, idx) => !usedCols.has(idx) && aliasList.some((a) => h === a)
    );
    // Pass 2: includes match
    if (matchedIdx === -1) {
      matchedIdx = normalizedHeaders.findIndex(
        (h, idx) => !usedCols.has(idx) && aliasList.some((a) => h.includes(a) || (h.length >= 4 && a.includes(h)))
      );
    }
    if (matchedIdx !== -1) {
      mapping[field] = matchedIdx;
      usedCols.add(matchedIdx);
    }
  });

  return mapping;
};

const inferSheetRole = (sheetName: string, headers: string[]): FtkSheetRole => {
  const nameNorm = normalizeFtkText(sheetName);
  const joined = headers.map((h) => normalizeFtkText(h)).join(' ');

  if (
    nameNorm.includes('rencana') ||
    nameNorm.includes('planning') ||
    nameNorm.includes('workforce') ||
    joined.includes('jenis pemenuhan') ||
    joined.includes('rencana pemenuhan')
  ) {
    return 'planning';
  }
  if (nameNorm.includes('eksisting') || nameNorm.includes('existing') || nameNorm.includes('aktual')) {
    return 'eksisting';
  }
  if (
    joined.includes('jabatan') ||
    joined.includes('ftk') ||
    joined.includes('ideal') ||
    nameNorm.includes('master') ||
    nameNorm.includes('ftk')
  ) {
    return 'master';
  }
  return 'ignore';
};

export const parseFtkWorkbookFile = async (file: File): Promise<ParsedWorkbookSheet[]> => {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  return workbook.SheetNames.map((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    const headerRowIndex = findBestHeaderRow(aoa);
    const rawHeaderRow = aoa[headerRowIndex] || [];
    const headers = rawHeaderRow.map((cell, idx) => {
      const s = String(cell ?? '').trim();
      return s || `Kolom ${idx + 1}`;
    });
    const rawRows = aoa.slice(headerRowIndex + 1).filter((r) =>
      Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
    );

    const suggestedRole = inferSheetRole(sheetName, headers);
    const masterMapping = autoMapHeaders(headers, MASTER_ALIASES);
    const planningMapping = autoMapHeaders(headers, PLANNING_ALIASES);

    return {
      sheetName,
      headerRowIndex,
      headers,
      rawRows,
      suggestedRole,
      masterMapping,
      planningMapping,
    };
  });
};

const parseStrictNonNegativeInt = (raw: unknown): { value: number; valid: boolean } => {
  const s = String(raw ?? '').trim();
  if (s === '' || s === '-') return { value: 0, valid: true };
  const cleaned = s.replace(/,/g, '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return { value: 0, valid: false };
  return { value: Math.round(num), valid: true };
};

export const validateMasterImportRows = (params: {
  sheet: ParsedWorkbookSheet;
  mapping: Partial<Record<FtkMasterColumnField, number>>;
  mode: 'master' | 'eksisting';
  existingFormations: FtkFormationRecord[];
  defaultUnit?: SppdUnitWork;
  applyManualEksisting: boolean;
}): ValidatedMasterImportRow[] => {
  const { sheet, mapping, mode, existingFormations, defaultUnit, applyManualEksisting } = params;

  const existingByKey = new Map<string, FtkFormationRecord>();
  existingFormations.forEach((f) => {
    existingByKey.set(f.dedupeKey, f);
  });

  const seenInSheet = new Map<string, number>();

  return sheet.rawRows.map((row, idx) => {
    const rowNumber = sheet.headerRowIndex + idx + 2;
    const getCell = (field: FtkMasterColumnField): string => {
      const colIdx = mapping[field];
      if (colIdx === undefined || colIdx < 0) return '';
      return String(row[colIdx] ?? '').trim();
    };

    const rawUnit = getCell('unitKerja');
    const unitKerja = rawUnit ? normalizeFtkUnit(rawUnit) : defaultUnit || 'UP Kapuas';
    const bidang = getCell('bidang') || 'Penempatan Umum';
    const subBidang = getCell('subBidang') || '-';
    const namaJabatan = getCell('namaJabatan');
    const jenjangJabatan = getCell('jenjangJabatan') || 'Pelaksana / Operator';
    const positionGrade = getCell('positionGrade') || '-';
    const keterangan = getCell('keterangan');

    const idealParsed = parseStrictNonNegativeInt(getCell('ftkIdeal'));
    const eksistingParsed = parseStrictNonNegativeInt(getCell('eksistingManual'));

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!namaJabatan) {
      errors.push('Nama Jabatan / Formasi kosong.');
    }
    if (!rawUnit && !defaultUnit) {
      warnings.push('Kolom Unit kosong; otomatis dipetakan ke UP Kapuas.');
    }
    if (mode === 'master' && mapping.ftkIdeal !== undefined && !idealParsed.valid) {
      errors.push('Nilai FTK Ideal bukan angka valid (>= 0).');
    }
    if (
      (mode === 'eksisting' || applyManualEksisting) &&
      mapping.eksistingManual !== undefined &&
      !eksistingParsed.valid
    ) {
      errors.push('Nilai Eksisting bukan angka valid (>= 0).');
    }

    const dedupeKey = buildFormationDedupeKey(unitKerja, bidang, namaJabatan || `row_${rowNumber}`, positionGrade);

    if (namaJabatan) {
      if (seenInSheet.has(dedupeKey)) {
        errors.push(`Duplikat formasi di baris ${seenInSheet.get(dedupeKey)} pada file yang sama.`);
      } else {
        seenInSheet.set(dedupeKey, rowNumber);
      }
    }

    const existing = existingByKey.get(dedupeKey);
    const shouldUseManual =
      mode === 'eksisting' ||
      (applyManualEksisting && mapping.eksistingManual !== undefined && getCell('eksistingManual') !== '');

    return {
      rowNumber,
      dedupeKey,
      unitKerja,
      bidang,
      subBidang,
      namaJabatan,
      jenjangJabatan,
      positionGrade,
      ftkIdeal: mode === 'eksisting' && existing ? existing.ftkIdeal : idealParsed.value,
      useManualEksisting: shouldUseManual,
      manualEksisting: shouldUseManual ? eksistingParsed.value : existing?.manualEksisting ?? 0,
      keterangan,
      action: errors.length > 0 ? 'error' : existing ? 'update' : 'create',
      existingFormationId: existing?.formationId,
      errors,
      warnings,
    };
  });
};

const normalizeFulfillmentType = (raw: string): FtkWorkforceFulfillmentType => {
  const s = normalizeFtkText(raw);
  if (!s) return 'Mutasi Internal';
  const exact = FTK_FULFILLMENT_TYPES.find((t) => normalizeFtkText(t) === s);
  if (exact) return exact;
  if (s.includes('internal')) return 'Mutasi Internal';
  if (s.includes('eksternal')) return 'Mutasi Eksternal';
  if (s.includes('rekrut')) return 'Rekrutmen Pegawai';
  if (s.includes('ganti') || s.includes('pensiun')) return 'Penggantian Pegawai';
  if (s.includes('tad') || s.includes('alih daya')) return 'Tenaga Alih Daya (TAD)';
  if (s.includes('collab') || s.includes('kolaborasi')) return 'Workforce Collaboration';
  if (s.includes('kembang') || s.includes('redistrib')) return 'Pengembangan atau Redistribusi Pegawai';
  return 'Rencana Pemenuhan Lainnya';
};

const normalizePlanStatus = (raw: string): FtkPlanProposalStatus => {
  const s = normalizeFtkText(raw);
  const matched = FTK_PLAN_STATUS_OPTIONS.find((st) => normalizeFtkText(st) === s);
  if (matched) return matched;
  if (s.includes('setuju') || s.includes('approv')) return 'Disetujui';
  if (s.includes('realisasi') || s.includes('selesai')) return 'Direalisasikan';
  if (s.includes('aju') || s.includes('submit')) return 'Diajukan';
  if (s.includes('tunda')) return 'Ditunda';
  return 'Draft';
};

export const validatePlanningImportRows = (params: {
  sheet: ParsedWorkbookSheet;
  mapping: Partial<Record<FtkPlanColumnField, number>>;
  existingFormations: FtkFormationRecord[];
  defaultYear?: number;
}): ValidatedPlanImportRow[] => {
  const { sheet, mapping, existingFormations, defaultYear = 2026 } = params;

  return sheet.rawRows.map((row, idx) => {
    const rowNumber = sheet.headerRowIndex + idx + 2;
    const getCell = (field: FtkPlanColumnField): string => {
      const colIdx = mapping[field];
      if (colIdx === undefined || colIdx < 0) return '';
      return String(row[colIdx] ?? '').trim();
    };

    const rawUnit = getCell('unitKerja');
    const unitKerja = rawUnit ? normalizeFtkUnit(rawUnit) : 'UP Kapuas';
    const bidang = getCell('bidang') || 'Bidang Operasi';
    const namaJabatan = getCell('namaJabatan');
    const qtyParsed = parseStrictNonNegativeInt(getCell('rencanaPemenuhan'));
    const jenisPemenuhan = normalizeFulfillmentType(getCell('jenisPemenuhan'));
    const rawYear = Number(getCell('targetTahun'));
    const targetTahun =
      Number.isInteger(rawYear) && rawYear >= 2024 && rawYear <= 2050 ? rawYear : defaultYear;
    const targetPeriode = getCell('targetPeriode') || 'TW I';
    const statusUsulan = normalizePlanStatus(getCell('statusUsulan'));
    const kandidatNama = getCell('kandidatNama');
    const catatan = getCell('catatan');

    const errors: string[] = [];
    if (!namaJabatan) errors.push('Nama Jabatan kosong.');
    if (!qtyParsed.valid || qtyParsed.value <= 0) {
      errors.push('Jumlah Rencana Pemenuhan harus > 0.');
    }

    const matchedFormation = existingFormations.find(
      (f) =>
        f.unitKerja === unitKerja &&
        normalizeFtkText(f.namaJabatan) === normalizeFtkText(namaJabatan)
    );

    return {
      rowNumber,
      unitKerja,
      bidang,
      namaJabatan,
      rencanaPemenuhan: qtyParsed.value,
      jenisPemenuhan,
      targetTahun,
      targetPeriode,
      statusUsulan,
      kandidatNama,
      catatan,
      matchedFormationId: matchedFormation?.formationId || null,
      action: errors.length > 0 ? 'error' : 'create',
      errors,
    };
  });
};

export const downloadFtkExcelTemplate = (): void => {
  const wb = XLSX.utils.book_new();

  const masterSheetRows = FTK_SEED_TEMPLATES.map((tpl, idx) => ({
    Nomor: idx + 1,
    'Unit Kerja': tpl.unitKerja,
    Bidang: tpl.bidang,
    Subbidang: tpl.subBidang,
    'Formasi Jabatan': tpl.namaJabatan,
    'Jenjang Jabatan': tpl.jenjangJabatan,
    'Position Grade': tpl.positionGrade,
    'FTK Ideal': tpl.ftkIdeal,
    'FTK Eksisting': '',
    Keterangan: tpl.keterangan,
  }));

  const planningSheetRows = [
    {
      'Unit Kerja': 'ULPLTD Sei Raya',
      Bidang: 'Bidang Operasi UL',
      'Formasi Jabatan': 'Junior Technician Operasi',
      'Rencana Pemenuhan': 2,
      'Jenis Pemenuhan': 'Rekrutmen Pegawai',
      'Target Tahun': 2026,
      'Target Periode / Gelombang': 'TW II',
      'Status Usulan': 'Diajukan',
      'Nama Pegawai Pengganti / Kandidat': '',
      Catatan: 'Pemenuhan regu shift operasi PLTD Sei Raya',
    },
    {
      'Unit Kerja': 'ULPLTD Ketapang',
      Bidang: 'Bidang Operasi UL',
      'Formasi Jabatan': 'Junior Technician Operasi',
      'Rencana Pemenuhan': 1,
      'Jenis Pemenuhan': 'Mutasi Internal',
      'Target Tahun': 2027,
      'Target Periode / Gelombang': 'TW I',
      'Status Usulan': 'Draft',
      'Nama Pegawai Pengganti / Kandidat': '',
      Catatan: 'Proyeksi rotasi internal unit layanan',
    },
  ];

  const wsMaster = XLSX.utils.json_to_sheet(masterSheetRows);
  wsMaster['!cols'] = [
    { wch: 8 },
    { wch: 28 },
    { wch: 26 },
    { wch: 26 },
    { wch: 34 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMaster, 'Master FTK Ideal');

  const wsPlan = XLSX.utils.json_to_sheet(planningSheetRows);
  wsPlan['!cols'] = [
    { wch: 26 },
    { wch: 24 },
    { wch: 32 },
    { wch: 18 },
    { wch: 28 },
    { wch: 14 },
    { wch: 24 },
    { wch: 16 },
    { wch: 28 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPlan, 'Perencanaan 2026-2027');

  XLSX.writeFile(wb, 'Template-FTK-Ideal-SIMAP.xlsx');
};
