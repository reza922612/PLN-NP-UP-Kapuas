import * as XLSX from 'xlsx';
import {
  FtkFormationRecord,
  FtkPlanProposalStatus,
  FtkWorkforceFulfillmentType,
  SppdUnitWork,
} from '../types';
import {
  FTK_FULFILLMENT_TYPES,
  FTK_NEW_STO_CATALOG,
  FTK_PLAN_STATUS_OPTIONS,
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

export interface NewStoParsedEntry {
  sourceRowNumber: number;
  stoNo: string;
  nomorUrut?: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  ftkIdeal: number;
  eksistingRaw: string;
  eksistingValue: number;
  eksistingValid: boolean;
  pegawaiNames: string[];
  keterangan: string;
}

export interface ParsedWorkbookSheet {
  sheetName: string;
  headerRowIndex: number;
  headers: string[];
  rawRows: unknown[][];
  allRows: unknown[][];
  suggestedRole: FtkSheetRole;
  isNewStoLayout: boolean;
  newStoEntries: NewStoParsedEntry[];
  newStoUnitsDetected: SppdUnitWork[];
  masterMapping: Partial<Record<FtkMasterColumnField, number>>;
  planningMapping: Partial<Record<FtkPlanColumnField, number>>;
}

export interface ValidatedMasterImportRow {
  rowNumber: number;
  stoNo?: string;
  nomorUrut?: number;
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
  namaPegawaiSummary?: string;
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
  eksistingManual: [
    'ftk pegawai eksisting',
    'ftk eksisting',
    'eksisting',
    'existing',
    'aktual',
    'jumlah eksisting',
    'terisi',
  ],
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

const cleanCellText = (val: unknown): string =>
  String(val ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();

const fixNewStoTextTypos = (text: string): string =>
  text
    .replace(/\bEnjiniirng\b/gi, 'Enjiniring')
    .replace(/\bEnjinirng\b/gi, 'Enjiniring')
    .replace(/\bCondistion\s+Based\s+Maintenance\b/gi, 'Condition Based Maintenance')
    .replace(/\bAkuntasi\b/gi, 'Akuntansi')
    .replace(/\s{2,}/g, ' ')
    .trim();

const cleanStoNo = (raw: unknown): string => {
  const s = cleanCellText(raw).replace(/^\.+|\.+$/g, '');
  if (!s) return '';
  return /^\d+(\.\d+)*$/.test(s) ? s : '';
};

const parseStoSortNumber = (stoNo: string): number | undefined => {
  if (!stoNo) return undefined;
  const parts = stoNo.split('.').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return Number((parts[0] + parts[1] / 10).toFixed(4));
  return Number((parts[0] + parts[1] / 10 + parts[2] / 100).toFixed(4));
};

const parseStrictNonNegativeInt = (raw: unknown): { value: number; valid: boolean; isEmpty: boolean } => {
  const s = cleanCellText(raw);
  if (s === '' || s === '-') return { value: 0, valid: true, isEmpty: true };
  const cleaned = s.replace(/,/g, '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return { value: 0, valid: false, isEmpty: false };
  return { value: Math.round(num), valid: true, isEmpty: false };
};

const detectUnitBanner = (row: unknown[]): SppdUnitWork | null => {
  const nonEmpty = row
    .map((c) => cleanCellText(c))
    .filter((c) => c !== '');
  if (nonEmpty.length === 0 || nonEmpty.length > 3) return null;

  const joined = nonEmpty.join(' ');
  const norm = normalizeFtkText(joined);

  if (
    norm.includes('ftk updk') ||
    norm.includes('kantor updk') ||
    (norm.includes('updk kapuas') && !norm.includes('manager'))
  ) {
    return 'UP Kapuas';
  }
  if (
    norm.includes('ftk ulpltd sanggau') ||
    norm.includes('ftk ulpltg sanggau') ||
    (norm.includes('sanggau') && norm.includes('sintang') && !norm.includes('manager'))
  ) {
    return 'ULPLTD Sanggau dan Sintang';
  }
  if (
    norm.includes('ftk ulpltd ketapang') ||
    (norm === 'ulpltd ketapang')
  ) {
    return 'ULPLTD Ketapang';
  }
  if (
    norm.includes('ftk ulpltdg siantan') ||
    norm.includes('ftk ulpltg d siantan') ||
    norm.includes('ftk ulpltg siantan') ||
    norm === 'ulpltdg siantan' ||
    norm === 'ulpltg d siantan'
  ) {
    return 'ULPLTG/D Siantan';
  }
  if (
    norm.includes('ftk ulpltd sei raya') ||
    norm === 'ulpltd sei raya'
  ) {
    return 'ULPLTD Sei Raya';
  }
  return null;
};

const isNewStoHeaderRow = (row: unknown[]): boolean => {
  const normCells = row.map((c) => normalizeFtkText(String(c ?? '')));
  const hasFormasi = normCells.some((c) => c === 'formasi jabatan' || c === 'nama jabatan');
  const hasJenjang = normCells.some((c) => c === 'jenjang jabatan' || c === 'jenjang');
  const hasGradeOrIdeal = normCells.some(
    (c) => c === 'position grade' || c === 'ftk ideal'
  );
  return hasFormasi && (hasJenjang || hasGradeOrIdeal);
};

interface NewStoColumnIndices {
  noCol: number;
  formasiStartCol: number;
  formasiEndCol: number;
  jenjangCol: number;
  gradeCol: number;
  idealCol: number;
  eksistingCol: number;
  pegawaiCol: number;
  ketCol: number;
}

const extractNewStoColumns = (row: unknown[]): NewStoColumnIndices => {
  const normCells = row.map((c) => normalizeFtkText(String(c ?? '')));
  const findCol = (preds: string[], fallback: number): number => {
    const idx = normCells.findIndex((c) => preds.some((p) => c === p || (p.length >= 5 && c.includes(p))));
    return idx >= 0 ? idx : fallback;
  };

  const noCol = findCol(['no', 'nomor'], 0);
  const formasiStartCol = findCol(['formasi jabatan', 'nama jabatan', 'jabatan'], 1);
  const jenjangCol = findCol(['jenjang jabatan', 'jenjang'], formasiStartCol + 3);
  const gradeCol = findCol(['position grade', 'grade'], jenjangCol + 1);
  const idealCol = findCol(['ftk ideal', 'ideal'], gradeCol + 1);
  const eksistingCol = findCol(['ftk pegawai eksisting', 'ftk eksisting', 'eksisting'], idealCol + 1);
  const pegawaiCol = findCol(['nama pegawai', 'pegawai'], eksistingCol + 1);
  const ketCol = findCol(['keterangan', 'catatan'], pegawaiCol + 1);

  const formasiEndCol = Math.max(formasiStartCol, jenjangCol - 1);

  return {
    noCol,
    formasiStartCol,
    formasiEndCol,
    jenjangCol,
    gradeCol,
    idealCol,
    eksistingCol,
    pegawaiCol,
    ketCol,
  };
};

const inferBidangFromNewSto = (
  unitKerja: SppdUnitWork,
  stoNo: string,
  subBidang: string,
  namaJabatan: string
): string => {
  const normJab = normalizeFtkText(namaJabatan);
  const normSub = normalizeFtkText(subBidang);

  const catalogMatch =
    FTK_NEW_STO_CATALOG.find(
      (item) =>
        item.unitKerja === unitKerja &&
        normalizeFtkText(item.namaJabatan) === normJab
    ) ||
    FTK_NEW_STO_CATALOG.find(
      (item) => item.unitKerja === unitKerja && stoNo && item.stoNo === stoNo
    );
  if (catalogMatch) return catalogMatch.bidang;

  if (unitKerja === 'UP Kapuas') {
    if (normJab.startsWith('manager unit')) return 'Manager UP';
    if (normSub.includes('k3') || normJab.includes('k3')) return 'K3 & Keamanan';
    if (normSub.includes('lingkungan') || normJab.includes('lingkungan')) return 'Lingkungan';
    if (
      stoNo.startsWith('2') ||
      normSub.includes('operasi') ||
      normSub.includes('bahan bakar') ||
      normJab.includes('operasi')
    ) {
      return 'Operasi';
    }
    if (
      stoNo.startsWith('3') ||
      normSub.includes('pemeliharaan') ||
      normSub.includes('outage') ||
      normSub.includes('gudang') ||
      normSub.includes('inventori') ||
      normJab.includes('pemeliharaan')
    ) {
      return 'Pemeliharaan';
    }
    if (
      stoNo.startsWith('4') ||
      normSub.includes('enjiniring') ||
      normSub.includes('condition based') ||
      normSub.includes('system owner') ||
      normSub.includes('mutu') ||
      normJab.includes('enjiniring')
    ) {
      return 'Enjiniring';
    }
    if (
      stoNo.startsWith('5') ||
      normSub.includes('keuangan') ||
      normSub.includes('sdm') ||
      normSub.includes('akuntansi') ||
      normSub.includes('pengadaan') ||
      normJab.includes('keuangan')
    ) {
      return 'Keuangan dan Umum';
    }
    return 'Operasi';
  }

  // ULPLTD / ULPLTG Units
  if (normJab.startsWith('manager unit layanan')) return 'Manager UL';
  if (normSub.includes('administrasi') || normSub.includes('logistik')) {
    return 'Administrasi Umum & Logistik';
  }
  if (normSub.includes('keselamatan') || normSub.includes('k3')) {
    return 'K3, Lingkungan dan Keamanan';
  }
  if (normSub.includes('operasi dan pemeliharaan')) {
    return 'Operasi & Pemeliharaan UL';
  }
  if (normSub.includes('pemeliharaan')) {
    return 'Pemeliharaan UL';
  }
  if (normSub.includes('operasi')) {
    return 'Operasi UL';
  }
  return 'Operasi UL';
};

const parseNewStoWorkbookSheet = (
  aoa: unknown[][],
  defaultUnit: SppdUnitWork = 'UP Kapuas'
): { entries: NewStoParsedEntry[]; unitsDetected: SppdUnitWork[] } => {
  const entries: NewStoParsedEntry[] = [];
  const unitsSet = new Set<SppdUnitWork>();

  let currentUnit: SppdUnitWork = defaultUnit;
  let cols: NewStoColumnIndices = {
    noCol: 0,
    formasiStartCol: 1,
    formasiEndCol: 3,
    jenjangCol: 4,
    gradeCol: 5,
    idealCol: 6,
    eksistingCol: 7,
    pegawaiCol: 8,
    ketCol: 9,
  };
  let seenAnyHeader = false;
  let lastEntry: NewStoParsedEntry | null = null;
  let lastRolePrefix = '';
  let lastSubBidang = '';

  const splitPegawaiLines = (raw: string): string[] =>
    raw
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line !== '' && line !== '-');

  for (let rowIdx = 0; rowIdx < aoa.length; rowIdx++) {
    const row = aoa[rowIdx] || [];
    const nonEmptyCount = row.filter((c) => cleanCellText(c) !== '').length;
    if (nonEmptyCount === 0) continue;

    // 1. Check Unit Banner (before or between tables)
    const bannerUnit = detectUnitBanner(row);
    if (bannerUnit) {
      currentUnit = bannerUnit;
      unitsSet.add(bannerUnit);
      lastEntry = null;
      lastRolePrefix = '';
      lastSubBidang = '';
      continue;
    }

    // 2. Check Header Row
    if (isNewStoHeaderRow(row)) {
      cols = extractNewStoColumns(row);
      seenAnyHeader = true;
      unitsSet.add(currentUnit);
      continue;
    }

    if (!seenAnyHeader) continue;

    const firstCellNorm = normalizeFtkText(String(row[cols.noCol] ?? ''));
    const allRowNorm = row.map((c) => normalizeFtkText(String(c ?? ''))).join(' ');

    // 3. Skip TOTAL / GAP / Legend rows
    if (
      firstCellNorm === 'total' ||
      row.some((c) => normalizeFtkText(String(c ?? '')) === 'total' || normalizeFtkText(String(c ?? '')) === 'gap') ||
      allRowNorm.includes('terdapat gap kekosongan pegawai') ||
      allRowNorm.includes('pegawai kembali ke holding skema 2b')
    ) {
      continue;
    }

    const stoNo = cleanStoNo(row[cols.noCol]);
    const formasiParts: string[] = [];
    for (let c = cols.formasiStartCol; c <= cols.formasiEndCol; c++) {
      const part = fixNewStoTextTypos(cleanCellText(row[c]));
      if (part) formasiParts.push(part);
    }

    let rolePart = cleanCellText(row[cols.formasiStartCol]);
    let funcPart = '';
    if (cols.formasiEndCol > cols.formasiStartCol) {
      const trailingParts: string[] = [];
      for (let c = cols.formasiStartCol + 1; c <= cols.formasiEndCol; c++) {
        const p = fixNewStoTextTypos(cleanCellText(row[c]));
        if (p) trailingParts.push(p);
      }
      funcPart = trailingParts.join(' ');
    }

    // Fix known unit mismatch in row 1 of ULPLTD Sanggau dan Sintang ("...Ketapang")
    if (
      currentUnit === 'ULPLTD Sanggau dan Sintang' &&
      rolePart.toLowerCase() === 'manager' &&
      funcPart.toLowerCase().includes('ketapang')
    ) {
      funcPart = 'Unit Layanan Pusat Listrik Tenaga Diesel Sanggau dan Sintang';
    }

    const jenjangRaw = cleanCellText(row[cols.jenjangCol]);
    const gradeRaw = cleanCellText(row[cols.gradeCol]);
    const idealRaw = cleanCellText(row[cols.idealCol]);
    const eksistingRaw = cleanCellText(row[cols.eksistingCol]);
    const pegawaiRaw = cols.pegawaiCol < row.length ? String(row[cols.pegawaiCol] ?? '') : '';
    const ketRaw = cols.ketCol < row.length ? cleanCellText(row[cols.ketCol]) : '';

    const pegawaiLines = splitPegawaiLines(pegawaiRaw);

    const hasStructuralFields =
      formasiParts.length > 0 ||
      jenjangRaw !== '' ||
      gradeRaw !== '' ||
      idealRaw !== '' ||
      eksistingRaw !== '';

    // 4. Continuation row: only Nama Pegawai (and/or misplaced child No like 3.1.1 / 4.2.2)
    if (!hasStructuralFields) {
      if (lastEntry && pegawaiLines.length > 0) {
        lastEntry.pegawaiNames.push(...pegawaiLines);
        if (stoNo && !lastEntry.stoNo) {
          lastEntry.stoNo = stoNo;
          lastEntry.nomorUrut = parseStoSortNumber(stoNo);
        }
      }
      continue;
    }

    // 5. Handle implicit Junior Officer/Technician sub-row (e.g., 1.4.2 or 1.5.2 where Formasi Jabatan cells are blank)
    let resolvedNo = stoNo;
    if (formasiParts.length === 0 && (jenjangRaw || gradeRaw)) {
      if (jenjangRaw.toLowerCase().includes('generalist 1')) {
        rolePart = lastRolePrefix.toLowerCase().includes('technician')
          ? 'Junior Technician'
          : 'Junior Officer';
      } else {
        rolePart = lastRolePrefix || 'Junior Officer';
      }
      funcPart = lastSubBidang;
      if (!resolvedNo && lastEntry?.stoNo) {
        const segs = lastEntry.stoNo.split('.');
        if (segs.length >= 2) {
          const lastNum = Number(segs[segs.length - 1]);
          if (Number.isFinite(lastNum)) {
            segs[segs.length - 1] = String(lastNum + 1);
            resolvedNo = segs.join('.');
          }
        }
      }
    } else if (rolePart) {
      lastRolePrefix = rolePart;
    }

    const subBidang = funcPart || lastSubBidang || '-';
    if (funcPart) {
      lastSubBidang = funcPart;
    }

    const combinedParts = [rolePart, funcPart].filter(Boolean);
    const namaJabatan = combinedParts.join(' ').replace(/\s{2,}/g, ' ').trim();
    if (!namaJabatan) continue;

    const idealParsed = parseStrictNonNegativeInt(idealRaw);
    const eksParsed = parseStrictNonNegativeInt(eksistingRaw);

    const bidang = inferBidangFromNewSto(currentUnit, resolvedNo, subBidang, namaJabatan);
    const catalogMatch = FTK_NEW_STO_CATALOG.find(
      (item) =>
        item.unitKerja === currentUnit &&
        normalizeFtkText(item.namaJabatan) === normalizeFtkText(namaJabatan)
    );

    const jenjangJabatan = jenjangRaw || catalogMatch?.jenjangJabatan || 'Generalist 2';
    const positionGrade = gradeRaw || catalogMatch?.positionGrade || '-';

    // Preserve descriptive notes while filtering pure integer GAP cells
    const noteParts: string[] = [];
    if (ketRaw && ketRaw !== '-' && !/^-?\d+$/.test(ketRaw)) {
      noteParts.push(ketRaw);
    }
    const employeeAnnotations = pegawaiLines.filter((line) => /\([^)]+\)/.test(line));
    if (employeeAnnotations.length > 0) {
      noteParts.push(...employeeAnnotations);
    }

    const entry: NewStoParsedEntry = {
      sourceRowNumber: rowIdx + 1,
      stoNo: resolvedNo,
      nomorUrut: parseStoSortNumber(resolvedNo),
      unitKerja: currentUnit,
      bidang,
      subBidang,
      namaJabatan,
      jenjangJabatan,
      positionGrade,
      ftkIdeal: idealParsed.valid ? idealParsed.value : 0,
      eksistingRaw,
      eksistingValue: eksParsed.valid ? eksParsed.value : 0,
      eksistingValid: eksParsed.valid,
      pegawaiNames: [...pegawaiLines],
      keterangan: noteParts.join(' | '),
    };

    entries.push(entry);
    lastEntry = entry;
  }

  return {
    entries,
    unitsDetected: Array.from(unitsSet),
  };
};

const findBestHeaderRow = (rows: unknown[][]): number => {
  const maxInspect = Math.min(rows.length, 20);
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
        (h, idx) =>
          !usedCols.has(idx) &&
          aliasList.some((a) => h.includes(a) || (h.length >= 4 && a.includes(h)))
      );
    }
    if (matchedIdx !== -1) {
      mapping[field] = matchedIdx;
      usedCols.add(matchedIdx);
    }
  });

  return mapping;
};

const inferSheetRole = (
  sheetName: string,
  headers: string[],
  isNewStoLayout: boolean
): FtkSheetRole => {
  if (isNewStoLayout) return 'master';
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
  const isCsv = file.name.toLowerCase().endsWith('.csv');
  let workbook: XLSX.WorkBook;

  if (isCsv) {
    const text = await file.text();
    const sampleLines = text.split(/\r?\n/).slice(0, 8).join('\n');
    const semiCount = (sampleLines.match(/;/g) || []).length;
    const commaCount = (sampleLines.match(/,/g) || []).length;
    workbook = XLSX.read(text, {
      type: 'string',
      FS: semiCount > commaCount ? ';' : ',',
    });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
  }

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
    const rawRows = aoa
      .slice(headerRowIndex + 1)
      .filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));

    // Detect NEW STO layout: multi-column merged Formasi Jabatan OR multiple unit banners in sheet
    const hasUnitBanners = aoa.some((r) => detectUnitBanner(r) !== null);
    const formasiColIdx = headers.findIndex((h) => normalizeFtkText(h) === 'formasi jabatan');
    const jenjangColIdx = headers.findIndex((h) => normalizeFtkText(h) === 'jenjang jabatan');
    const hasMergedFormasiSpan =
      formasiColIdx >= 0 && jenjangColIdx >= 0 && jenjangColIdx - formasiColIdx >= 2;
    const isNewStoLayout =
      (hasUnitBanners && aoa.some((r) => isNewStoHeaderRow(r))) || hasMergedFormasiSpan;

    const newStoParsed = isNewStoLayout
      ? parseNewStoWorkbookSheet(aoa, 'UP Kapuas')
      : { entries: [], unitsDetected: [] };

    const suggestedRole = inferSheetRole(
      sheetName,
      headers,
      isNewStoLayout && newStoParsed.entries.length > 0
    );
    const masterMapping = autoMapHeaders(headers, MASTER_ALIASES);
    const planningMapping = autoMapHeaders(headers, PLANNING_ALIASES);

    return {
      sheetName,
      headerRowIndex,
      headers,
      rawRows,
      allRows: aoa,
      suggestedRole,
      isNewStoLayout: isNewStoLayout && newStoParsed.entries.length > 0,
      newStoEntries: newStoParsed.entries,
      newStoUnitsDetected: newStoParsed.unitsDetected,
      masterMapping,
      planningMapping,
    };
  });
};

export const validateMasterImportRows = (params: {
  sheet: ParsedWorkbookSheet;
  mapping: Partial<Record<FtkMasterColumnField, number>>;
  mode: 'master' | 'eksisting';
  existingFormations: FtkFormationRecord[];
  defaultUnit?: SppdUnitWork;
  applyManualEksisting: boolean;
  useNewStoSmartParser?: boolean;
}): ValidatedMasterImportRow[] => {
  const {
    sheet,
    mapping,
    mode,
    existingFormations,
    defaultUnit,
    applyManualEksisting,
    useNewStoSmartParser = true,
  } = params;

  const existingByKey = new Map<string, FtkFormationRecord>();
  existingFormations.forEach((f) => {
    existingByKey.set(f.dedupeKey, f);
  });

  const seenInSheet = new Map<string, number>();

  if (sheet.isNewStoLayout && useNewStoSmartParser && sheet.newStoEntries.length > 0) {
    return sheet.newStoEntries.map((entry) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      if (!entry.namaJabatan) {
        errors.push('Nama Jabatan / Formasi kosong.');
      }
      if ((mode === 'eksisting' || applyManualEksisting) && !entry.eksistingValid) {
        errors.push('Nilai Eksisting bukan angka valid (>= 0).');
      }

      const dedupeKey = buildFormationDedupeKey(
        entry.unitKerja,
        entry.bidang,
        entry.namaJabatan,
        entry.positionGrade
      );

      if (seenInSheet.has(dedupeKey)) {
        errors.push(
          `Duplikat formasi di baris ${seenInSheet.get(dedupeKey)} pada file yang sama.`
        );
      } else {
        seenInSheet.set(dedupeKey, entry.sourceRowNumber);
      }

      const existing = existingByKey.get(dedupeKey);
      const shouldUseManual =
        mode === 'eksisting' || (applyManualEksisting && entry.eksistingRaw !== '');

      return {
        rowNumber: entry.sourceRowNumber,
        stoNo: entry.stoNo,
        nomorUrut: entry.nomorUrut,
        dedupeKey,
        unitKerja: entry.unitKerja,
        bidang: entry.bidang,
        subBidang: entry.subBidang,
        namaJabatan: entry.namaJabatan,
        jenjangJabatan: entry.jenjangJabatan,
        positionGrade: entry.positionGrade,
        ftkIdeal: mode === 'eksisting' && existing ? existing.ftkIdeal : entry.ftkIdeal,
        useManualEksisting: shouldUseManual,
        manualEksisting: shouldUseManual ? entry.eksistingValue : existing?.manualEksisting ?? 0,
        namaPegawaiSummary: entry.pegawaiNames.join(', '),
        keterangan: entry.keterangan,
        action: errors.length > 0 ? 'error' : existing ? 'update' : 'create',
        existingFormationId: existing?.formationId,
        errors,
        warnings,
      };
    });
  }

  return sheet.rawRows.map((row, idx) => {
    const rowNumber = sheet.headerRowIndex + idx + 2;
    const getCell = (field: FtkMasterColumnField): string => {
      const colIdx = mapping[field];
      if (colIdx === undefined || colIdx < 0) return '';
      return cleanCellText(row[colIdx]);
    };

    const rawUnit = getCell('unitKerja');
    const unitKerja = rawUnit ? normalizeFtkUnit(rawUnit) : defaultUnit || 'UP Kapuas';
    const bidang = getCell('bidang') || 'Penempatan Umum';
    const subBidang = getCell('subBidang') || '-';
    const namaJabatan = fixNewStoTextTypos(getCell('namaJabatan'));
    const jenjangJabatan = getCell('jenjangJabatan') || 'Generalist 2';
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

    const dedupeKey = buildFormationDedupeKey(
      unitKerja,
      bidang,
      namaJabatan || `row_${rowNumber}`,
      positionGrade
    );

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
      return cleanCellText(row[colIdx]);
    };

    const rawUnit = getCell('unitKerja');
    const unitKerja = rawUnit ? normalizeFtkUnit(rawUnit) : 'UP Kapuas';
    const bidang = getCell('bidang') || 'Operasi';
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

  const masterSheetRows = FTK_NEW_STO_CATALOG.map((tpl) => ({
    No: tpl.stoNo,
    'Unit Kerja': tpl.unitKerja,
    Bidang: tpl.bidang,
    Subbidang: tpl.subBidang,
    'Formasi Jabatan': tpl.namaJabatan,
    'Jenjang Jabatan': tpl.jenjangJabatan,
    'Position Grade': tpl.positionGrade,
    'FTK Ideal': tpl.ftkIdeal,
    'FTK Pegawai Eksisting': '',
    Keterangan: '',
  }));

  const planningSheetRows = [
    {
      'Unit Kerja': 'ULPLTD Sei Raya',
      Bidang: 'Operasi UL',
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
      Bidang: 'Operasi UL',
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
    { wch: 36 },
    { wch: 42 },
    { wch: 18 },
    { wch: 15 },
    { wch: 11 },
    { wch: 22 },
    { wch: 34 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMaster, 'Master FTK NEW STO');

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

  XLSX.writeFile(wb, 'Template-FTK-Ideal-NEW-STO-SIMAP.xlsx');
};
