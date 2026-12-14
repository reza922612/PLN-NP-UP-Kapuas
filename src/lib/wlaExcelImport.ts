import * as XLSX from 'xlsx';
import {
  SppdUnitWork,
  WlaActivity,
  WlaMitigationCategory,
  WlaMitigationStatus,
  WlaRoundingMode,
  WlaWorkTimeParams,
} from '../types';
import {
  DEFAULT_WLA_WORKTIME_PARAMS,
  WLA_ACTIVITY_CATEGORIES,
  WLA_MITIGATION_CATEGORIES,
  WLA_MITIGATION_STATUS_OPTIONS,
  WLA_PLANT_LOCATIONS,
  WLA_SATUAN_OPTIONS,
  WLA_SEED_ACTIVITIES,
  WLA_SEED_RISKS,
  WLA_UNITS,
  WLA_UP_KAPUAS_BIDANG_STRUCTURE,
  WLA_UL_BIDANG_STRUCTURE,
  getAllBidangOptionsForUnit,
} from '../data/wlaConstants';
import {
  buildWlaActivityDedupeKey,
  computeActivityWorkhourMinutes,
  computeRiskScoreAndLevel,
  normalizeWlaBidangAlias,
  normalizeWlaText,
  normalizeWlaUnit,
} from './wlaEngine';

export type WlaSheetRole = 'rekap_aktivitas' | 'simulasi' | 'analisa_resiko' | 'ignore';

export type WlaActivityColumnField =
  | 'nomorUrut'
  | 'unitKerja'
  | 'bidang'
  | 'subBidang'
  | 'lokasiPembangkit'
  | 'kategoriAktivitas'
  | 'namaJabatan'
  | 'jenjangJabatan'
  | 'positionGrade'
  | 'roleMul'
  | 'roleTeamLeader'
  | 'roleStaff'
  | 'uraianJabatan'
  | 'targetKinerja'
  | 'namaAktivitas'
  | 'frekuensiPerTahun'
  | 'satuanPekerjaan'
  | 'waktuMenit'
  | 'jumlahPersonelDibutuhkan'
  | 'hasilKerjaOutput'
  | 'keterangan';

export type WlaRiskColumnField =
  | 'unitKerja'
  | 'bidang'
  | 'lokasiPembangkit'
  | 'namaJabatan'
  | 'risikoBebanKerja'
  | 'penyebabRisiko'
  | 'dampak'
  | 'mitigasi'
  | 'rekomendasiTindakLanjut'
  | 'kategoriMitigasi'
  | 'pic'
  | 'statusMitigasi'
  | 'likelihood'
  | 'impact'
  | 'keterangan';

export interface ParsedWlaWorkbookSheet {
  sheetName: string;
  headerRowIndex: number;
  headers: string[];
  rawRows: unknown[][];
  suggestedRole: WlaSheetRole;
  detectedSheetUnit?: SppdUnitWork;
  hasGroupedBlankCells: boolean;
  detectedDurationInHours: boolean;
  activityMapping: Partial<Record<WlaActivityColumnField, number>>;
  riskMapping: Partial<Record<WlaRiskColumnField, number>>;
  extractedMeta?: {
    workLoadTitle?: string;
    uraianJabatan?: string;
    targetKinerja?: string;
    detectedBidang?: string;
    detectedLokasi?: string;
    mulCode?: string;
    tlCode?: string;
    staffCode?: string;
    staffRoleLabel?: string;
    detectedJabatan?: string;
  };
  extractedSimulasi?: Partial<
    Pick<
      WlaWorkTimeParams,
      | 'hariKerjaPertahun'
      | 'cutiTahunan'
      | 'cutiBesar'
      | 'hariLiburNasional'
      | 'estimasiSppdDinasLuar'
      | 'upacaraNasional'
      | 'kegiatanRutinPerusahaan'
      | 'kelonggaranPribadiPct'
      | 'jamKerjaPerHari'
      | 'menitKerjaPerHari'
      | 'metodePembulatan'
    >
  >;
}

export interface ValidatedWlaActivityImportRow {
  rowNumber: number;
  dedupeKey: string;
  nomorUrut: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  lokasiPembangkit: string;
  kategoriAktivitas: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  roleMul: string;
  roleTeamLeader: string;
  roleStaff: string;
  uraianJabatan: string;
  targetKinerja: string;
  namaAktivitas: string;
  frekuensiPerTahun: number;
  satuanPekerjaan: string;
  waktuMenit: number;
  jumlahPersonelDibutuhkan: number;
  hasilKerjaOutput: string;
  totalWorkhourMenit: number;
  keterangan: string;
  action: 'create' | 'update' | 'skip' | 'error';
  existingActivityId?: string;
  errors: string[];
  warnings: string[];
}

export interface ValidatedWlaRiskImportRow {
  rowNumber: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  lokasiPembangkit: string;
  namaJabatan: string;
  risikoBebanKerja: string;
  penyebabRisiko: string;
  dampak: string;
  mitigasi: string;
  rekomendasiTindakLanjut: string;
  kategoriMitigasi: WlaMitigationCategory;
  pic: string;
  statusMitigasi: WlaMitigationStatus;
  likelihood: number;
  impact: number;
  riskScore: number;
  keterangan: string;
  action: 'create' | 'error';
  errors: string[];
}

const ACTIVITY_HEADER_KEYWORDS = [
  'unit',
  'bidang',
  'subbidang',
  'sub bidang',
  'pembangkit',
  'jabatan',
  'posisi',
  'mul',
  'team leader',
  'staff',
  'aktivitas',
  'pekerjaan',
  'uraian',
  'kegiatan',
  'tugas',
  'frekuensi',
  'frek',
  'volume',
  'satuan',
  'waktu',
  'durasi',
  'menit',
  'jam',
  'personel',
  'personil',
  'pelaksana',
  'workhour',
  'beban kerja',
  'hasil kerja',
  'output',
];

const ACTIVITY_ALIASES: Record<WlaActivityColumnField, string[]> = {
  nomorUrut: ['nomor', 'no', 'no urut', 'urut'],
  unitKerja: ['unit kerja', 'unit pelaksana', 'unit layanan', 'unit', 'lokasi unit'],
  bidang: ['bidang', 'bagian', 'divisi', 'fungsi'],
  subBidang: ['subbidang', 'sub bidang', 'sub unit', 'seksi'],
  lokasiPembangkit: ['lokasi pembangkit', 'pembangkit', 'site', 'lokasi site', 'nama pembangkit'],
  kategoriAktivitas: ['kategori aktivitas', 'kelompok aktivitas', 'pengelompokan', 'kategori', 'jenis aktivitas'],
  namaJabatan: ['nama jabatan', 'formasi jabatan', 'jabatan', 'posisi jabatan', 'posisi'],
  jenjangJabatan: ['jenjang jabatan', 'jenjang', 'level jabatan', 'level', 'strata'],
  positionGrade: ['position grade', 'pos grade', 'grade jabatan', 'grade', 'pg'],
  roleMul: ['mul', 'master unit leader', 'role mul'],
  roleTeamLeader: ['team leader', 'role team leader', 'tl'],
  roleStaff: ['staff', 'role staff', 'staf'],
  uraianJabatan: ['uraian jabatan', 'deskripsi jabatan', 'tugas pokok', 'job desc', 'fungsi jabatan'],
  targetKinerja: ['target kinerja', 'kpi', 'target', 'sasaran kinerja'],
  namaAktivitas: [
    'nama aktivitas pekerjaan',
    'nama aktivitas',
    'aktivitas pekerjaan',
    'uraian aktivitas',
    'uraian pekerjaan',
    'rincian pekerjaan',
    'aktivitas kerja',
    'deskripsi pekerjaan',
    'item pekerjaan',
    'aktivitas',
    'pekerjaan',
    'kegiatan',
    'tugas',
  ],
  frekuensiPerTahun: [
    'frekuensi per tahun',
    'frekuensi tahun',
    'frek thn',
    'frekuensi',
    'frek',
    'freq',
    'volume',
    'jumlah per tahun',
    'kali per tahun',
  ],
  satuanPekerjaan: ['satuan pekerjaan', 'satuan tugas', 'satuan hasil', 'satuan', 'unit hasil'],
  waktuMenit: [
    'waktu menit per satuan tugas',
    'waktu per satuan tugas menit',
    'waktu per satuan tugas',
    'waktu penyelesaian menit',
    'waktu menit',
    'durasi menit',
    'waktu jam',
    'durasi jam',
    'standar waktu',
    'waktu penyelesaian',
    'waktu kerja',
    'durasi',
    'waktu',
    'menit',
  ],
  jumlahPersonelDibutuhkan: [
    'jumlah personil yang dibutuhkan',
    'jumlah personel yang dibutuhkan',
    'jumlah personil yg dibutuhkan',
    'jumlah personel yg dibutuhkan',
    'jumlah personel dibutuhkan',
    'jumlah personil dibutuhkan',
    'personel dibutuhkan',
    'personil dibutuhkan',
    'jumlah personel',
    'jumlah personil',
    'jumlah pelaksana',
    'jml personel',
    'pelaksana',
    'personel',
    'personil',
    'jumlah orang',
  ],
  hasilKerjaOutput: ['hasil kerja output', 'hasil kerja', 'output kerja', 'produk kerja', 'output', 'deliverable'],
  keterangan: ['keterangan', 'catatan', 'notes', 'remark'],
};

const RISK_ALIASES: Record<WlaRiskColumnField, string[]> = {
  unitKerja: ['unit kerja', 'unit layanan', 'unit'],
  bidang: ['bidang', 'bagian'],
  lokasiPembangkit: ['lokasi pembangkit', 'pembangkit', 'site'],
  namaJabatan: ['jabatan', 'nama jabatan', 'posisi'],
  risikoBebanKerja: ['risiko beban kerja', 'resiko beban kerja', 'risiko', 'resiko', 'uraian risiko', 'potensi risiko'],
  penyebabRisiko: ['penyebab risiko', 'penyebab resiko', 'penyebab', 'akar masalah'],
  dampak: ['dampak', 'konsekuensi', 'impact description'],
  mitigasi: ['mitigasi', 'rencana mitigasi', 'tindakan pengendalian'],
  rekomendasiTindakLanjut: ['rekomendasi tindak lanjut', 'tindak lanjut', 'rekomendasi'],
  kategoriMitigasi: ['kategori mitigasi', 'jenis mitigasi', 'strategi mitigasi'],
  pic: ['pic', 'penanggung jawab', 'owner'],
  statusMitigasi: ['status mitigasi', 'status', 'progress'],
  likelihood: ['likelihood', 'kemungkinan', 'probabilitas', 'peluang'],
  impact: ['impact', 'dampak skor', 'keparahan', 'severity'],
  keterangan: ['keterangan', 'catatan', 'notes'],
};

const detectUnitFromSheetName = (sheetName: string): SppdUnitWork | undefined => {
  const s = normalizeWlaText(sheetName);
  if (s.includes('sei raya') || s.includes('sungai raya') || s.includes('ulsr') || s.includes('sei wie')) {
    return 'ULPLTD Sei Raya';
  }
  if (s.includes('siantan') || s.includes('ulst')) {
    return 'ULPLTG/D Siantan';
  }
  if (s.includes('ketapang') || s.includes('ulkp') || s.includes('sukaharja')) {
    return 'ULPLTD Ketapang';
  }
  if (s.includes('sanggau') || s.includes('sintang') || s.includes('ulss') || s.includes('menyurai') || s.includes('sawai')) {
    return 'ULPLTD Sanggau dan Sintang';
  }
  if (s.includes('up kapuas') || s.includes('updk') || s.includes('kantor up')) {
    return 'UP Kapuas';
  }
  return undefined;
};

const detectPlantFromText = (text: string): string | undefined => {
  const s = normalizeWlaText(text);
  for (const unit of WLA_UNITS) {
    const plants = WLA_PLANT_LOCATIONS[unit] || [];
    for (const pl of plants) {
      if (s.includes(normalizeWlaText(pl))) {
        return pl;
      }
    }
  }
  return undefined;
};

const detectBidangFromText = (text: string): string | undefined => {
  const s = normalizeWlaText(text);
  if (s.includes('pemeliharaan') && s.includes('operasi')) return 'Bidang Operasi dan Pemeliharaan';
  if (s.includes('pemeliharaan')) return 'Bidang Pemeliharaan';
  if (s.includes('operasi')) return 'Bidang Operasi';
  if (s.includes('k3') || s.includes('keamanan') || s.includes('lingkungan')) return 'Bidang K3 dan Keamanan';
  if (s.includes('engineering') || s.includes('enjiniring')) return 'Bidang Engineering';
  if (s.includes('business support') || s.includes('keuangan') || s.includes('sdm') || s.includes('umum')) {
    return 'Bidang Business Support';
  }
  return undefined;
};

const toTitleCaseLabel = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

const findBestHeaderBlock = (
  rows: unknown[][]
): { headerRowIndex: number; dataStartRowIndex: number; headers: string[] } => {
  const maxInspect = Math.min(rows.length, 20);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxInspect; i++) {
    const row = rows[i] || [];
    const cells = row.map((c) => normalizeWlaText(String(c ?? '')));
    let score = 0;
    cells.forEach((cell) => {
      if (!cell) return;
      if (ACTIVITY_HEADER_KEYWORDS.some((kw) => cell.includes(kw))) score += 2;
      if (cell.includes('risiko') || cell.includes('mitigasi') || cell.includes('dampak')) score += 2;
    });
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  const topRow = rows[bestIdx] || [];
  const nextRow = rows[bestIdx + 1];

  let useTwoRowHeader = false;
  if (Array.isArray(nextRow)) {
    const nextCells = nextRow.map((c) => normalizeWlaText(String(c ?? '')));
    const nextKeywordHits = nextCells.filter(
      (cell) =>
        cell !== '' &&
        (ACTIVITY_HEADER_KEYWORDS.some((kw) => cell.includes(kw)) ||
          cell === 'menit' ||
          cell === 'jam' ||
          cell === 'frekuensi' ||
          cell === 'satuan')
    ).length;
    const nextLooksLikeData = nextCells.some((c) => /^\d+$/.test(c) && Number(c) >= 1 && Number(c) <= 10);
    if (nextKeywordHits >= 2 && !nextLooksLikeData) {
      useTwoRowHeader = true;
    }
  }

  const colCount = Math.max(
    topRow.length,
    useTwoRowHeader && Array.isArray(nextRow) ? nextRow.length : 0
  );
  const headers: string[] = [];
  for (let c = 0; c < colCount; c++) {
    const topStr = String(topRow[c] ?? '').trim();
    const subStr = useTwoRowHeader && Array.isArray(nextRow) ? String(nextRow[c] ?? '').trim() : '';
    let combined = '';
    if (subStr && topStr && normalizeWlaText(subStr) !== normalizeWlaText(topStr)) {
      combined = `${topStr} ${subStr}`;
    } else {
      combined = subStr || topStr;
    }
    headers.push(combined || `Kolom ${c + 1}`);
  }

  return {
    headerRowIndex: bestScore > 0 ? bestIdx : 0,
    dataStartRowIndex: (bestScore > 0 ? bestIdx : 0) + (useTwoRowHeader ? 2 : 1),
    headers,
  };
};

const autoMapHeaders = <T extends string>(
  headers: string[],
  aliases: Record<T, string[]>
): Partial<Record<T, number>> => {
  const mapping: Partial<Record<T, number>> = {};
  const normalizedHeaders = headers.map((h) => normalizeWlaText(h));
  const usedCols = new Set<number>();

  (Object.keys(aliases) as T[]).forEach((field) => {
    const aliasList = aliases[field];
    let matchedIdx = normalizedHeaders.findIndex(
      (h, idx) => !usedCols.has(idx) && aliasList.some((a) => h === a)
    );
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

const parseNumericFromIndex = (row: unknown[], colIdx: number): number | null => {
  if (colIdx < 0 || colIdx >= row.length) return null;
  const raw = String(row[colIdx] ?? '').trim();
  if (!raw || raw.startsWith('=')) return null;
  const cleaned = raw.replace(/%/g, '').replace(/,/g, '.').trim();
  const num = Number(cleaned);
  if (Number.isFinite(num) && num >= 0) return num;
  return null;
};

const extractNumericFromRow = (row: unknown[], preferredCol?: number): number | null => {
  if (preferredCol !== undefined && preferredCol >= 0) {
    const direct = parseNumericFromIndex(row, preferredCol);
    if (direct !== null) return direct;
  }
  for (let i = 0; i < row.length; i++) {
    const cellNorm = normalizeWlaText(String(row[i] ?? ''));
    if (!cellNorm || cellNorm.startsWith('=')) continue;
    // Skip small sequential NO column values before KET column
    if (i <= 1 && /^\d{1,2}$/.test(cellNorm)) continue;
    const cleaned = String(row[i] ?? '').replace(/%/g, '').replace(/,/g, '.').trim();
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 0) return num;
  }
  return null;
};

const parseSimulasiFromAoA = (
  aoa: unknown[][]
): ParsedWlaWorkbookSheet['extractedSimulasi'] => {
  const result: NonNullable<ParsedWlaWorkbookSheet['extractedSimulasi']> = {};

  let valueColIdx = -1;
  let labelColIdx = -1;
  for (let r = 0; r < Math.min(aoa.length, 15); r++) {
    const row = aoa[r] || [];
    const normCells = row.map((c) => normalizeWlaText(String(c ?? '')));
    const hariCol = normCells.findIndex(
      (c) => c.includes('1 th') || c.includes('hari orang') || c === 'nilai' || c === 'jumlah'
    );
    const ketCol = normCells.findIndex((c) => c === 'ket' || c.includes('parameter'));
    if (hariCol !== -1) valueColIdx = hariCol;
    if (ketCol !== -1) labelColIdx = ketCol;
    if (valueColIdx !== -1) break;
  }

  for (const row of aoa) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const labelSource =
      labelColIdx >= 0
        ? [row[labelColIdx]]
        : row.slice(0, 3);
    const labelNorm = labelSource
      .map((c) => normalizeWlaText(String(c ?? '')))
      .join(' ')
      .trim();
    const fullRowText = row.map((c) => String(c ?? '')).join(' ');
    const fullRowNorm = normalizeWlaText(fullRowText);

    // Detect jam efektif from formula like "=D15*60*7" or note "7 jam efektif" / "6 Jam"
    const formulaMatch = fullRowText.match(/\*60\*([4-9]|1[0-2])\b/);
    if (labelNorm.includes('total hari kerja efektif') && formulaMatch) {
      result.jamKerjaPerHari = Number(formulaMatch[1]);
      result.menitKerjaPerHari = result.jamKerjaPerHari * 60;
    }
    const jamEfektifNote = fullRowNorm.match(/(\d+(?:[.,]\d+)?)\s*jam\s*efektif/);
    if (jamEfektifNote && !result.jamKerjaPerHari) {
      const parsedJam = Number(jamEfektifNote[1].replace(',', '.'));
      if (Number.isFinite(parsedJam) && parsedJam > 0 && parsedJam <= 24) {
        result.jamKerjaPerHari = parsedJam;
        result.menitKerjaPerHari = Math.round(parsedJam * 60);
      }
    }

    if (!labelNorm) continue;

    if (labelNorm.includes('pembulatan') || labelNorm.includes('rounding') || fullRowNorm.includes('roundup')) {
      let mode: WlaRoundingMode = 'ceil';
      if (fullRowNorm.includes('0 5') || fullRowNorm.includes('05') || fullRowNorm.includes('ambang')) {
        mode = 'threshold_05';
      } else if (fullRowNorm.includes('floor') || fullRowNorm.includes('bawah')) {
        mode = 'floor';
      } else if (fullRowNorm.includes('terdekat') || fullRowNorm === 'round') {
        mode = 'round';
      }
      result.metodePembulatan = mode;
      continue;
    }

    const val = extractNumericFromRow(row, valueColIdx >= 0 ? valueColIdx : undefined);
    if (val === null) continue;

    if (
      labelNorm.includes('hari kerja per tahun') ||
      labelNorm.includes('hari kerja pertahun') ||
      labelNorm.includes('hari kerja normal') ||
      labelNorm.includes('jumlah hari kerja')
    ) {
      result.hariKerjaPertahun = Math.round(val);
    } else if (labelNorm.includes('cuti besar')) {
      result.cutiBesar = Math.round(val);
    } else if (labelNorm.includes('cuti tahunan') || labelNorm.includes('jumlah hak cuti')) {
      result.cutiTahunan = Math.round(val);
    } else if (labelNorm.includes('libur nasional') || labelNorm.includes('hari libur') || labelNorm.includes('hbn')) {
      result.hariLiburNasional = Math.round(val);
    } else if (labelNorm.includes('sppd') || labelNorm.includes('dinas luar')) {
      result.estimasiSppdDinasLuar = Math.round(val);
    } else if (labelNorm.includes('upacara')) {
      result.upacaraNasional = Math.round(val);
    } else if (labelNorm.includes('senam') || labelNorm.includes('kegiatan rutin')) {
      result.kegiatanRutinPerusahaan = Math.round(val);
    } else if (labelNorm.includes('kelonggaran') || labelNorm.includes('allowance')) {
      result.kelonggaranPribadiPct = val > 0 && val < 1 ? Math.round(val * 1000) / 10 : val;
    } else if (labelNorm.includes('jam kerja per hari') || labelNorm.includes('jam kerja harian')) {
      result.jamKerjaPerHari = val;
      result.menitKerjaPerHari = Math.round(val * 60);
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
};

const inferSheetRole = (
  sheetName: string,
  headers: string[],
  activityMapping: Partial<Record<WlaActivityColumnField, number>>,
  riskMapping: Partial<Record<WlaRiskColumnField, number>>
): WlaSheetRole => {
  const nameNorm = normalizeWlaText(sheetName);
  const joined = headers.map((h) => normalizeWlaText(h)).join(' ');

  if (nameNorm.includes('master referensi') || nameNorm.includes('referensi')) {
    return 'ignore';
  }
  if (nameNorm.includes('simulasi') || nameNorm.includes('waktu kerja efektif')) {
    return 'simulasi';
  }
  if (
    nameNorm.includes('resiko') ||
    nameNorm.includes('risiko') ||
    nameNorm.includes('risk') ||
    (riskMapping.risikoBebanKerja !== undefined && joined.includes('mitigasi'))
  ) {
    return 'analisa_resiko';
  }
  if (
    nameNorm.includes('rekap') ||
    nameNorm.includes('aktivitas') ||
    nameNorm.includes('wla') ||
    nameNorm.includes('beban') ||
    detectUnitFromSheetName(sheetName) !== undefined ||
    activityMapping.namaAktivitas !== undefined ||
    (activityMapping.namaJabatan !== undefined &&
      (activityMapping.frekuensiPerTahun !== undefined || activityMapping.waktuMenit !== undefined)) ||
    joined.includes('aktivitas') ||
    joined.includes('frekuensi') ||
    joined.includes('workhour') ||
    joined.includes('uraian pekerjaan')
  ) {
    return 'rekap_aktivitas';
  }
  return 'ignore';
};

const extractSheetMetaFromAoA = (
  aoa: unknown[][],
  headerRowIndex: number,
  headers: string[],
  activityMapping: Partial<Record<WlaActivityColumnField, number>>
): ParsedWlaWorkbookSheet['extractedMeta'] => {
  const topLines = aoa
    .slice(0, Math.max(1, headerRowIndex))
    .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()).filter(Boolean).join(' ') : ''))
    .filter(Boolean);

  let workLoadTitle: string | undefined;
  let uraianJabatan: string | undefined;
  let targetKinerja: string | undefined;
  let detectedBidang: string | undefined;
  let detectedLokasi: string | undefined;

  for (const line of topLines) {
    const cleanDots = line.replace(/\.{3,}/g, '').trim();
    const norm = normalizeWlaText(cleanDots);
    if (norm.startsWith('work load analysis') && cleanDots.length > 20) {
      workLoadTitle = cleanDots;
    } else if (norm.startsWith('uraian jabatan')) {
      uraianJabatan = cleanDots;
    } else if (norm.startsWith('target kinerja') && cleanDots.length > 15) {
      targetKinerja = cleanDots.replace(/^target kinerja\s*:?\s*/i, '').trim() || cleanDots;
    }
    if (!detectedLokasi) detectedLokasi = detectPlantFromText(line);
    if (!detectedBidang) detectedBidang = detectBidangFromText(line);
  }

  // Row directly above headers often contains role grade codes like SPVA | SPV D | F6
  const codeRow = headerRowIndex > 0 ? aoa[headerRowIndex - 1] || [] : [];
  const readCodeAt = (colIdx?: number): string | undefined => {
    if (colIdx === undefined || colIdx < 0) return undefined;
    const raw = String(codeRow[colIdx] ?? '').trim();
    if (!raw || raw.length > 24) return undefined;
    return raw;
  };

  const mulCode = readCodeAt(activityMapping.roleMul);
  const tlCode = readCodeAt(activityMapping.roleTeamLeader);
  const staffCode = readCodeAt(activityMapping.roleStaff);

  const staffHeaderRaw =
    activityMapping.roleStaff !== undefined ? headers[activityMapping.roleStaff] || '' : '';
  const staffRoleLabel = staffHeaderRaw ? toTitleCaseLabel(staffHeaderRaw) : undefined;

  if (!detectedBidang && staffHeaderRaw) {
    detectedBidang = detectBidangFromText(staffHeaderRaw);
  }

  const detectedJabatan =
    staffRoleLabel && staffRoleLabel.toLowerCase() !== 'staff'
      ? staffRoleLabel
      : workLoadTitle
      ? workLoadTitle.replace(/^work\s*load\s*analysis\s*/i, '').trim()
      : undefined;

  return {
    workLoadTitle,
    uraianJabatan,
    targetKinerja,
    detectedBidang,
    detectedLokasi,
    mulCode,
    tlCode,
    staffCode,
    staffRoleLabel,
    detectedJabatan,
  };
};

export const parseWlaWorkbookFile = async (file: File): Promise<ParsedWlaWorkbookSheet[]> => {
  const isCsv = file.name.toLowerCase().endsWith('.csv');
  let workbook: XLSX.WorkBook;

  if (isCsv) {
    const text = await file.text();
    const sheetMarkerRegex = /^\s*SHEET:\s*(.+?)\s*,*\s*$/gim;
    const markers = Array.from(text.matchAll(sheetMarkerRegex));

    if (markers.length > 0) {
      workbook = XLSX.utils.book_new();
      markers.forEach((m, idx) => {
        const sheetTitle = String(m[1] || `Sheet${idx + 1}`).trim();
        const startPos = (m.index || 0) + m[0].length;
        const endPos = idx + 1 < markers.length ? markers[idx + 1].index || text.length : text.length;
        const chunk = text.slice(startPos, endPos).trim();
        const sampleLines = chunk.split(/\r?\n/).slice(0, 8).join('\n');
        const semiCount = (sampleLines.match(/;/g) || []).length;
        const commaCount = (sampleLines.match(/,/g) || []).length;
        const subWb = XLSX.read(chunk, {
          type: 'string',
          FS: semiCount > commaCount ? ';' : ',',
        });
        const firstSubSheet = subWb.SheetNames[0];
        if (firstSubSheet && subWb.Sheets[firstSubSheet]) {
          XLSX.utils.book_append_sheet(workbook, subWb.Sheets[firstSubSheet], sheetTitle.slice(0, 31));
        }
      });
    } else {
      const sampleLines = text.split(/\r?\n/).slice(0, 8).join('\n');
      const semiCount = (sampleLines.match(/;/g) || []).length;
      const commaCount = (sampleLines.match(/,/g) || []).length;
      workbook = XLSX.read(text, {
        type: 'string',
        FS: semiCount > commaCount ? ';' : ',',
      });
    }
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
  }

  const parsedSheets = workbook.SheetNames.map((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    const { headerRowIndex, dataStartRowIndex, headers } = findBestHeaderBlock(aoa);
    const rawRows = aoa
      .slice(dataStartRowIndex)
      .filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));

    const activityMapping = autoMapHeaders(headers, ACTIVITY_ALIASES);
    const riskMapping = autoMapHeaders(headers, RISK_ALIASES);
    const suggestedRole = inferSheetRole(sheetName, headers, activityMapping, riskMapping);
    const extractedSimulasi =
      suggestedRole === 'simulasi' ? parseSimulasiFromAoA(aoa) : undefined;
    const extractedMeta = extractSheetMetaFromAoA(aoa, headerRowIndex, headers, activityMapping);

    const topJoined = aoa
      .slice(0, Math.min(aoa.length, 6))
      .map((r) => (Array.isArray(r) ? r.join(' ') : ''))
      .join(' ');
    const detectedSheetUnit =
      detectUnitFromSheetName(sheetName) ||
      detectUnitFromSheetName(topJoined);

    let hasGroupedBlankCells = false;
    if (activityMapping.namaJabatan !== undefined && activityMapping.namaAktivitas !== undefined) {
      const jCol = activityMapping.namaJabatan;
      const aCol = activityMapping.namaAktivitas;
      let blankJabWithAct = 0;
      for (const r of rawRows.slice(0, 40)) {
        const jVal = String(r[jCol] ?? '').trim();
        const aVal = String(r[aCol] ?? '').trim();
        if (!jVal && aVal) blankJabWithAct += 1;
      }
      if (blankJabWithAct > 0) hasGroupedBlankCells = true;
    }

    let detectedDurationInHours = false;
    if (activityMapping.waktuMenit !== undefined) {
      const hNorm = normalizeWlaText(headers[activityMapping.waktuMenit] || '');
      if ((hNorm.includes('jam') || hNorm.includes('hour')) && !hNorm.includes('menit') && !hNorm.includes('minute')) {
        detectedDurationInHours = true;
      }
    }

    return {
      sheetName,
      headerRowIndex,
      headers,
      rawRows,
      suggestedRole,
      detectedSheetUnit,
      hasGroupedBlankCells,
      detectedDurationInHours,
      activityMapping,
      riskMapping,
      extractedMeta,
      extractedSimulasi,
    };
  });

  // Cross-pollinate detected lokasi/bidang/unit from SIMULASI or Analisa Resiko when REKAP AKTIVITAS lacks them
  const siblingWithSite = parsedSheets.find((s) => s.extractedMeta?.detectedLokasi);
  const siblingWithBidang = parsedSheets.find((s) => s.extractedMeta?.detectedBidang);
  const siblingSpecificUnit = parsedSheets.find(
    (s) => s.detectedSheetUnit && s.detectedSheetUnit !== 'UP Kapuas'
  );

  return parsedSheets.map((s) => ({
    ...s,
    detectedSheetUnit: s.detectedSheetUnit || siblingSpecificUnit?.detectedSheetUnit,
    extractedMeta: {
      ...s.extractedMeta,
      detectedLokasi: s.extractedMeta?.detectedLokasi || siblingWithSite?.extractedMeta?.detectedLokasi,
      detectedBidang: s.extractedMeta?.detectedBidang || siblingWithBidang?.extractedMeta?.detectedBidang,
    },
  }));
};

const parseStrictNonNegativeNum = (raw: unknown): { value: number; valid: boolean } => {
  const s = String(raw ?? '').trim();
  if (s === '' || s === '-') return { value: 0, valid: true };
  const cleaned = s.replace(/,/g, '.').replace(/[^\d.-]/g, '');
  if (!cleaned) return { value: 0, valid: false };
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return { value: 0, valid: false };
  return { value: Math.round(num * 100) / 100, valid: true };
};

const parseSmartFrequency = (raw: unknown): { value: number; valid: boolean } => {
  const s = String(raw ?? '').trim();
  if (s === '' || s === '-') return { value: 0, valid: true };
  const norm = normalizeWlaText(s);
  if (norm === 'harian' || norm === 'daily' || norm === 'setiap hari') {
    return { value: 240, valid: true };
  }
  if (norm === 'mingguan' || norm === 'weekly' || norm === 'per minggu') {
    return { value: 52, valid: true };
  }
  if (norm === 'bulanan' || norm === 'monthly' || norm === 'per bulan') {
    return { value: 12, valid: true };
  }
  if (norm === 'triwulan' || norm === 'kuartal' || norm === 'quarterly') {
    return { value: 4, valid: true };
  }
  if (norm === 'semester' || norm === 'semesteran') {
    return { value: 2, valid: true };
  }
  if (norm === 'tahunan' || norm === 'yearly' || norm === 'per tahun') {
    return { value: 1, valid: true };
  }
  return parseStrictNonNegativeNum(s);
};

const isRoleFlagMarker = (raw: string): boolean => {
  const s = normalizeWlaText(raw);
  if (!s) return false;
  if (['1', 'v', 'x', 'ya', 'yes', 'true', 'ok', 'ada'].includes(s)) return true;
  if (raw.trim() === '✓' || raw.trim() === '✔') return true;
  const num = Number(s.replace(',', '.'));
  return Number.isFinite(num) && num > 0 && num <= 20;
};

export const validateWlaActivityImportRows = (params: {
  sheet: ParsedWlaWorkbookSheet;
  mapping: Partial<Record<WlaActivityColumnField, number>>;
  studyId: string;
  existingActivities: WlaActivity[];
  defaultUnit?: SppdUnitWork;
  defaultBidang?: string;
  defaultJabatan?: string;
  duplicatePolicy?: 'update' | 'skip';
  fillDownMergedCells?: boolean;
  convertHoursToMinutes?: boolean;
}): ValidatedWlaActivityImportRow[] => {
  const {
    sheet,
    mapping,
    studyId,
    existingActivities,
    defaultUnit = 'UP Kapuas',
    defaultBidang = '',
    defaultJabatan = '',
    duplicatePolicy = 'update',
    fillDownMergedCells = true,
    convertHoursToMinutes = sheet.detectedDurationInHours,
  } = params;

  const effectiveDefaultUnit = sheet.detectedSheetUnit || defaultUnit;
  const meta = sheet.extractedMeta;

  const existingByKey = new Map<string, WlaActivity>();
  existingActivities.forEach((a) => {
    const dk =
      a.dedupeKey ||
      buildWlaActivityDedupeKey(
        studyId,
        a.unitKerja,
        normalizeWlaBidangAlias(a.unitKerja, a.bidang),
        a.namaJabatan,
        a.namaAktivitas,
        a.lokasiPembangkit
      );
    existingByKey.set(dk, a);
  });

  const seenInSheet = new Map<string, number>();

  let lastUnit: SppdUnitWork | '' = '';
  let lastBidang = '';
  let lastSubBidang = '';
  let lastLokasi = '';
  let lastJabatan = '';
  let lastJenjang = '';
  let lastGrade = '';
  let lastUraian = '';
  let lastTarget = '';

  const filteredRaw: unknown[][] = [];
  for (const row of sheet.rawRows) {
    const joined = row.map((c) => normalizeWlaText(String(c ?? ''))).join(' ').trim();
    if (!joined) continue;
    // Stop at footer summary / Keterangan notes block of REKAP AKTIVITAS template
    if (
      joined.startsWith('total ') ||
      joined === 'total' ||
      joined.startsWith('subtotal') ||
      joined.startsWith('jumlah ') ||
      joined.startsWith('rekapitulasi ') ||
      joined === 'keterangan' ||
      joined.startsWith('keterangan ')
    ) {
      break;
    }
    const actCell =
      mapping.namaAktivitas !== undefined ? String(row[mapping.namaAktivitas] ?? '').trim() : '';
    const jabCell =
      mapping.namaJabatan !== undefined ? String(row[mapping.namaJabatan] ?? '').trim() : '';
    const frekCell =
      mapping.frekuensiPerTahun !== undefined ? String(row[mapping.frekuensiPerTahun] ?? '').trim() : '';
    const waktuCell =
      mapping.waktuMenit !== undefined ? String(row[mapping.waktuMenit] ?? '').trim() : '';
    // Skip empty template placeholder rows that only have a formula like =H13*I13*J13
    if (!actCell && !jabCell && !frekCell && !waktuCell) {
      continue;
    }
    filteredRaw.push(row);
  }

  return filteredRaw.map((row, idx) => {
    const rowNumber = sheet.headerRowIndex + idx + 2;
    const getCell = (field: WlaActivityColumnField): string => {
      const colIdx = mapping[field];
      if (colIdx === undefined || colIdx < 0) return '';
      return String(row[colIdx] ?? '').trim();
    };

    const rawNo = parseStrictNonNegativeNum(getCell('nomorUrut'));
    const rawUnit = getCell('unitKerja');
    const rawBidang = getCell('bidang');
    const rawSubBidang = getCell('subBidang');
    const rawLokasi = getCell('lokasiPembangkit');
    const rawKategori = getCell('kategoriAktivitas');
    const rawJabatan = getCell('namaJabatan');
    const rawJenjang = getCell('jenjangJabatan');
    const rawGrade = getCell('positionGrade');
    const rawRoleMul = getCell('roleMul');
    const rawRoleTeamLeader = getCell('roleTeamLeader');
    const rawRoleStaff = getCell('roleStaff');
    const rawUraian = getCell('uraianJabatan');
    const rawTarget = getCell('targetKinerja');
    const namaAktivitas = getCell('namaAktivitas');

    const staffRoleLabel = meta?.staffRoleLabel || 'Staff Pelaksana';
    const roleMul = isRoleFlagMarker(rawRoleMul)
      ? `MUL${meta?.mulCode ? ` (${meta.mulCode})` : ''}`
      : rawRoleMul;
    const roleTeamLeader = isRoleFlagMarker(rawRoleTeamLeader)
      ? `Team Leader${meta?.tlCode ? ` (${meta.tlCode})` : ''}`
      : rawRoleTeamLeader;
    const roleStaff = isRoleFlagMarker(rawRoleStaff)
      ? `${staffRoleLabel}${meta?.staffCode ? ` (${meta.staffCode})` : ''}`
      : rawRoleStaff;

    let unitKerja: SppdUnitWork;
    if (rawUnit) {
      unitKerja = normalizeWlaUnit(rawUnit);
      lastUnit = unitKerja;
    } else if (fillDownMergedCells && lastUnit) {
      unitKerja = lastUnit;
    } else {
      unitKerja = effectiveDefaultUnit;
    }

    const jabatanChanged = Boolean(
      rawJabatan && normalizeWlaText(rawJabatan) !== normalizeWlaText(lastJabatan)
    );

    const rawBidangResolved =
      rawBidang ||
      (fillDownMergedCells && lastBidang ? lastBidang : '') ||
      defaultBidang ||
      meta?.detectedBidang ||
      'Bidang Operasi';
    if (rawBidang) lastBidang = rawBidang;
    const bidang = normalizeWlaBidangAlias(unitKerja, rawBidangResolved);

    const subBidang =
      rawSubBidang ||
      (fillDownMergedCells && !jabatanChanged && lastSubBidang ? lastSubBidang : '-');
    if (rawSubBidang) {
      lastSubBidang = rawSubBidang;
    } else if (jabatanChanged) {
      lastSubBidang = '';
    }

    const lokasiPembangkit =
      rawLokasi ||
      (fillDownMergedCells && lastLokasi ? lastLokasi : '') ||
      meta?.detectedLokasi ||
      (WLA_PLANT_LOCATIONS[unitKerja]?.[0] || '');
    if (rawLokasi) lastLokasi = rawLokasi;

    const kategoriAktivitas = rawKategori || 'Aktivitas Rutin';

    const resolvedFromRoles =
      (rawRoleStaff && !isRoleFlagMarker(rawRoleStaff) ? rawRoleStaff : '') ||
      (isRoleFlagMarker(rawRoleStaff) ? staffRoleLabel : '') ||
      (rawRoleTeamLeader && !isRoleFlagMarker(rawRoleTeamLeader) ? rawRoleTeamLeader : '') ||
      (isRoleFlagMarker(rawRoleTeamLeader) ? `Team Leader ${bidang.replace(/^Bidang\s+/i, '')}` : '') ||
      (rawRoleMul && !isRoleFlagMarker(rawRoleMul) ? rawRoleMul : '') ||
      (isRoleFlagMarker(rawRoleMul) ? 'Manager / Assistant Manager' : '');

    const namaJabatan =
      rawJabatan ||
      (fillDownMergedCells ? lastJabatan : '') ||
      resolvedFromRoles ||
      defaultJabatan.trim() ||
      meta?.detectedJabatan ||
      '';
    if (rawJabatan) lastJabatan = rawJabatan;

    const jenjangJabatan =
      rawJenjang ||
      (fillDownMergedCells && lastJenjang ? lastJenjang : 'Generalist 2');
    if (rawJenjang) lastJenjang = rawJenjang;

    const inferredCodeGrade =
      (isRoleFlagMarker(rawRoleStaff) && meta?.staffCode) ||
      (isRoleFlagMarker(rawRoleTeamLeader) && meta?.tlCode) ||
      (isRoleFlagMarker(rawRoleMul) && meta?.mulCode) ||
      '';

    const positionGrade =
      rawGrade ||
      (fillDownMergedCells && !jabatanChanged && lastGrade ? lastGrade : '') ||
      inferredCodeGrade ||
      '-';
    if (rawGrade) {
      lastGrade = rawGrade;
    } else if (jabatanChanged) {
      lastGrade = '';
    }

    const uraianJabatan =
      rawUraian ||
      (fillDownMergedCells && !jabatanChanged && lastUraian ? lastUraian : '') ||
      meta?.uraianJabatan ||
      '';
    if (rawUraian) {
      lastUraian = rawUraian;
    } else if (jabatanChanged) {
      lastUraian = '';
    }

    const targetKinerja =
      rawTarget ||
      (fillDownMergedCells && !jabatanChanged && lastTarget ? lastTarget : '') ||
      meta?.targetKinerja ||
      '';
    if (rawTarget) {
      lastTarget = rawTarget;
    } else if (jabatanChanged) {
      lastTarget = '';
    }

    const freqParsed = parseSmartFrequency(getCell('frekuensiPerTahun'));
    const satuanPekerjaan = getCell('satuanPekerjaan') || 'Kegiatan';
    const waktuParsed = parseStrictNonNegativeNum(getCell('waktuMenit'));
    const effectiveMinutes =
      waktuParsed.valid && convertHoursToMinutes
        ? Math.round(waktuParsed.value * 60 * 100) / 100
        : waktuParsed.value;

    const rawPers = getCell('jumlahPersonelDibutuhkan');
    const persParsed =
      rawPers === '' ? { value: 1, valid: true } : parseStrictNonNegativeNum(rawPers);
    const hasilKerjaOutput = getCell('hasilKerjaOutput');
    const keterangan = getCell('keterangan');

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!namaJabatan) errors.push('Nama Jabatan / Role kosong.');
    if (!namaAktivitas) errors.push('Nama Aktivitas / Pekerjaan kosong.');
    if (!freqParsed.valid) errors.push('Frekuensi per Tahun tidak valid (>= 0).');
    if (!waktuParsed.valid) errors.push('Waktu per Satuan Tugas tidak valid (>= 0).');
    if (!persParsed.valid || persParsed.value <= 0) {
      errors.push('Jumlah Personil Dibutuhkan harus angka > 0.');
    }
    if (!rawUnit && !lastUnit) {
      warnings.push(`Kolom Unit kosong; otomatis dipetakan ke ${effectiveDefaultUnit}.`);
    }
    const allowedBidangs = getAllBidangOptionsForUnit(unitKerja).map(normalizeWlaText);
    if (!allowedBidangs.some((b) => b === normalizeWlaText(bidang))) {
      warnings.push(`Bidang "${bidang}" tidak ditemukan pada master ${unitKerja} (pastikan sesuai Data Pegawai SIMAP).`);
    }
    if (freqParsed.value === 0 || effectiveMinutes === 0) {
      warnings.push('Frekuensi atau Waktu bernilai 0 sehingga Total Workhour = 0 menit.');
    }

    const dedupeKey = buildWlaActivityDedupeKey(
      studyId || 'pending_study',
      unitKerja,
      bidang,
      namaJabatan || `jab_${rowNumber}`,
      namaAktivitas || `act_${rowNumber}`,
      lokasiPembangkit
    );

    if (namaJabatan && namaAktivitas) {
      if (seenInSheet.has(dedupeKey)) {
        errors.push(
          `Aktivitas duplikat terdeteksi dengan baris ${seenInSheet.get(dedupeKey)} dalam file.`
        );
      } else {
        seenInSheet.set(dedupeKey, rowNumber);
      }
    }

    const existing = studyId ? existingByKey.get(dedupeKey) : undefined;
    const totalWorkhourMenit = computeActivityWorkhourMinutes(
      freqParsed.value,
      effectiveMinutes,
      persParsed.value
    );

    let action: ValidatedWlaActivityImportRow['action'] = 'create';
    if (errors.length > 0) {
      action = 'error';
    } else if (existing) {
      action = duplicatePolicy === 'skip' ? 'skip' : 'update';
    }

    return {
      rowNumber,
      dedupeKey,
      nomorUrut: rawNo.valid && rawNo.value > 0 ? Math.round(rawNo.value) : idx + 1,
      unitKerja,
      bidang,
      subBidang,
      lokasiPembangkit,
      kategoriAktivitas,
      namaJabatan,
      jenjangJabatan,
      positionGrade,
      roleMul,
      roleTeamLeader,
      roleStaff,
      uraianJabatan,
      targetKinerja,
      namaAktivitas,
      frekuensiPerTahun: freqParsed.value,
      satuanPekerjaan,
      waktuMenit: effectiveMinutes,
      jumlahPersonelDibutuhkan: persParsed.value,
      hasilKerjaOutput,
      totalWorkhourMenit,
      keterangan,
      action,
      existingActivityId: existing?.activityId,
      errors,
      warnings,
    };
  });
};

const normalizeMitigationCategory = (raw: string): WlaMitigationCategory => {
  const s = normalizeWlaText(raw);
  const exact = WLA_MITIGATION_CATEGORIES.find((c) => normalizeWlaText(c) === s);
  if (exact) return exact;
  if (s.includes('redistrib')) return 'Redistribusi Beban Kerja';
  if (s.includes('otomat') || s.includes('digital')) return 'Otomatisasi & Digitalisasi';
  if (s.includes('proses') || s.includes('sop')) return 'Perbaikan Proses Kerja';
  if (s.includes('shift') || s.includes('jadwal')) return 'Pengaturan Shift / Kerja';
  if (s.includes('latih') || s.includes('kompeten')) return 'Pelatihan & Pengembangan Kompetensi';
  return 'Penambahan / Pemenuhan SDM';
};

const normalizeMitigationStatus = (raw: string): WlaMitigationStatus => {
  const s = normalizeWlaText(raw);
  const exact = WLA_MITIGATION_STATUS_OPTIONS.find((st) => normalizeWlaText(st) === s);
  if (exact) return exact;
  if (s.includes('selesai') || s.includes('done')) return 'Selesai';
  if (s.includes('proses') || s.includes('progress')) return 'Dalam Proses';
  if (s.includes('pantau') || s.includes('monitor')) return 'Pemantauan Berkala';
  return 'Belum Dimulai';
};

export const validateWlaRiskImportRows = (params: {
  sheet: ParsedWlaWorkbookSheet;
  mapping: Partial<Record<WlaRiskColumnField, number>>;
  defaultUnit?: SppdUnitWork;
  defaultBidang?: string;
  defaultJabatan?: string;
}): ValidatedWlaRiskImportRow[] => {
  const {
    sheet,
    mapping,
    defaultUnit = 'UP Kapuas',
    defaultBidang = 'Bidang Operasi',
    defaultJabatan = '',
  } = params;
  const effectiveDefaultUnit = sheet.detectedSheetUnit || defaultUnit;
  const meta = sheet.extractedMeta;

  const filteredRows = sheet.rawRows.filter((row) => {
    const getCol = (f: WlaRiskColumnField) => {
      const idx = mapping[f];
      return idx !== undefined && idx >= 0 ? String(row[idx] ?? '').trim() : '';
    };
    return Boolean(getCol('risikoBebanKerja') || getCol('dampak') || getCol('mitigasi'));
  });

  return filteredRows.map((row, idx) => {
    const rowNumber = sheet.headerRowIndex + idx + 2;
    const getCell = (field: WlaRiskColumnField): string => {
      const colIdx = mapping[field];
      if (colIdx === undefined || colIdx < 0) return '';
      return String(row[colIdx] ?? '').trim();
    };

    const rawUnit = getCell('unitKerja');
    const unitKerja = rawUnit ? normalizeWlaUnit(rawUnit) : effectiveDefaultUnit;
    const bidang = normalizeWlaBidangAlias(
      unitKerja,
      getCell('bidang') || meta?.detectedBidang || defaultBidang
    );
    const lokasiPembangkit =
      getCell('lokasiPembangkit') ||
      meta?.detectedLokasi ||
      (WLA_PLANT_LOCATIONS[unitKerja]?.[0] || '');
    const namaJabatan =
      getCell('namaJabatan') ||
      defaultJabatan.trim() ||
      meta?.detectedJabatan ||
      'Jabatan Terkait';
    const risikoBebanKerja = getCell('risikoBebanKerja');
    const penyebabRisiko = getCell('penyebabRisiko') || '-';
    const dampak = getCell('dampak') || '-';
    const mitigasi = getCell('mitigasi') || '-';
    const rekomendasiTindakLanjut = getCell('rekomendasiTindakLanjut') || '';
    const kategoriMitigasi = normalizeMitigationCategory(getCell('kategoriMitigasi'));
    const pic = getCell('pic') || 'Asman / Team Leader Terkait';
    const statusMitigasi = normalizeMitigationStatus(getCell('statusMitigasi'));
    const lRaw = Number(getCell('likelihood') || 3);
    const iRaw = Number(getCell('impact') || 3);
    const likelihood = Math.max(1, Math.min(5, Number.isFinite(lRaw) ? Math.round(lRaw) : 3));
    const impact = Math.max(1, Math.min(5, Number.isFinite(iRaw) ? Math.round(iRaw) : 3));
    const { score } = computeRiskScoreAndLevel(likelihood, impact);
    const keterangan = getCell('keterangan');

    const errors: string[] = [];
    if (!risikoBebanKerja) errors.push('Uraian Risiko Beban Kerja kosong.');

    return {
      rowNumber,
      unitKerja,
      bidang,
      lokasiPembangkit,
      namaJabatan,
      risikoBebanKerja,
      penyebabRisiko,
      dampak,
      mitigasi,
      rekomendasiTindakLanjut,
      kategoriMitigasi,
      pic,
      statusMitigasi,
      likelihood,
      impact,
      riskScore: score,
      keterangan,
      action: errors.length > 0 ? 'error' : 'create',
      errors,
    };
  });
};

export const downloadWlaImportErrorReport = (
  activityRows: ValidatedWlaActivityImportRow[],
  riskRows: ValidatedWlaRiskImportRow[],
  sourceFileName: string
): void => {
  const wb = XLSX.utils.book_new();

  const actIssues = activityRows.filter((r) => r.errors.length > 0 || r.warnings.length > 0);
  const actAoA: (string | number)[][] = [
    ['Baris Excel', 'Status', 'Unit Kerja', 'Bidang', 'Lokasi Pembangkit', 'Jabatan', 'Aktivitas', 'Detail Error / Peringatan'],
    ...actIssues.map((r) => [
      r.rowNumber,
      r.action === 'error' ? 'ERROR (Gagal)' : 'PERINGATAN',
      r.unitKerja,
      r.bidang,
      r.lokasiPembangkit || '-',
      r.namaJabatan || '-',
      r.namaAktivitas || '-',
      [...r.errors, ...r.warnings].join(' | '),
    ]),
  ];
  const wsActErr = XLSX.utils.aoa_to_sheet(actAoA);
  wsActErr['!cols'] = [
    { wch: 12 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 20 },
    { wch: 28 },
    { wch: 38 },
    { wch: 64 },
  ];
  XLSX.utils.book_append_sheet(wb, wsActErr, 'Error Aktivitas');

  const riskIssues = riskRows.filter((r) => r.errors.length > 0);
  if (riskIssues.length > 0) {
    const riskAoA: (string | number)[][] = [
      ['Baris Excel', 'Unit Kerja', 'Bidang', 'Jabatan', 'Risiko', 'Detail Error'],
      ...riskIssues.map((r) => [
        r.rowNumber,
        r.unitKerja,
        r.bidang,
        r.namaJabatan,
        r.risikoBebanKerja || '-',
        r.errors.join(' | '),
      ]),
    ];
    const wsRiskErr = XLSX.utils.aoa_to_sheet(riskAoA);
    wsRiskErr['!cols'] = [{ wch: 12 }, { wch: 24 }, { wch: 24 }, { wch: 26 }, { wch: 36 }, { wch: 52 }];
    XLSX.utils.book_append_sheet(wb, wsRiskErr, 'Error Risiko');
  }

  const slug = sourceFileName.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]/gi, '_');
  XLSX.writeFile(wb, `Error-Report-WLA-${slug}.xlsx`);
};

export const downloadWlaExcelTemplate = (options?: {
  unitKerja?: SppdUnitWork;
  bidang?: string;
}): void => {
  const wb = XLSX.utils.book_new();

  // 1. Sheet SIMULASI (with live Excel formulas)
  const d = DEFAULT_WLA_WORKTIME_PARAMS;
  const simulasiAoA: (string | number | { t: string; f: string })[][] = [
    ['SIMULASI WAKTU KERJA EFEKTIF PEGAWAI - PT PLN NUSANTARA POWER UP KAPUAS'],
    ['Parameter Kajian', 'Nilai', 'Satuan', 'Keterangan'],
    ['Tahun Kajian', d.tahunKajian, 'Tahun', 'Periode baseline simulasi'],
    ['Hari Kerja per Tahun', d.hariKerjaPertahun, 'Hari', 'Kalender kerja 5 hari/minggu'],
    ['Cuti Tahunan', d.cutiTahunan, 'Hari', 'Hak cuti tahunan pegawai'],
    ['Cuti Besar', d.cutiBesar, 'Hari', 'Rata-rata estimasi cuti besar'],
    ['Hari Libur Nasional & Cuti Bersama', d.hariLiburNasional, 'Hari', 'SKB Pemerintah'],
    ['Estimasi SPPD / Dinas Luar', d.estimasiSppdDinasLuar, 'Hari', 'Perjalanan dinas & diklat'],
    ['Upacara Nasional', d.upacaraNasional, 'Hari', 'Peringatan hari besar'],
    ['Kegiatan Rutin Perusahaan (Senam, Apel, dll)', d.kegiatanRutinPerusahaan, 'Hari', 'Aktivitas non-operasional'],
    ['Total Hari Pengurang', { t: 'n', f: 'SUM(B5:B10)' }, 'Hari', 'Otomatis SUM pengurang'],
    ['Hari Kerja Efektif', { t: 'n', f: 'MAX(1,B4-B11)' }, 'Hari', 'Hari kerja tersedia bersih'],
    ['Jam Kerja per Hari', d.jamKerjaPerHari, 'Jam/Hari', 'Standar 8 jam/hari (dapat disimulasikan 6 jam/hari)'],
    ['Menit Kerja per Hari', { t: 'n', f: 'B13*60' }, 'Menit/Hari', 'Konversi ke menit'],
    ['Waktu Kerja Normal per Tahun', { t: 'n', f: 'B4*B14' }, 'Menit/Tahun', 'Sebelum faktor pengurang'],
    ['Waktu Kerja Sebelum Allowance', { t: 'n', f: 'B12*B14' }, 'Menit/Tahun', 'Setelah potong hari tidak efektif'],
    ['Kelonggaran Pribadi / Personal Allowance', d.kelonggaranPribadiPct, '%', 'Persentase kebutuhan pribadi & fatigue'],
    ['Potongan Kelonggaran Pribadi', { t: 'n', f: 'ROUND(B16*(B17/100),0)' }, 'Menit/Tahun', 'Allowance dalam menit'],
    ['Waktu Kerja Efektif per Pegawai (Menit/Thn)', { t: 'n', f: 'MAX(60,B16-B18)' }, 'Menit/Tahun', 'Pembagi utama kebutuhan personel WLA'],
    ['Waktu Kerja Efektif per Pegawai (Jam/Thn)', { t: 'n', f: 'B19/60' }, 'Jam/Tahun', 'Setara manhour efektif per tahun'],
    ['Persentase Waktu Kerja Efektif', { t: 'n', f: 'ROUND((B19/B15)*100,1)' }, '%', 'Rasio efektif vs normal'],
    ['Metode Pembulatan Kebutuhan', 'ROUNDUP (Ke Atas)', 'Mode', 'Standar pembulatan WLA PLN NP'],
  ];
  const wsSim = XLSX.utils.aoa_to_sheet(simulasiAoA);
  wsSim['!cols'] = [{ wch: 44 }, { wch: 18 }, { wch: 14 }, { wch: 46 }];
  XLSX.utils.book_append_sheet(wb, wsSim, 'SIMULASI');

  // 2. Sheet REKAP AKTIVITAS (Sesuai Template PT PLN Nusantara Power UP Kapuas + Master SIMAP)
  const targetUnitLabel = options?.unitKerja || 'UP Kapuas';
  const targetBidangLabel = options?.bidang || 'Bidang Pemeliharaan';
  const headersRekap = [
    'No',
    'Unit Kerja',
    'Bidang',
    'Subbidang',
    'Lokasi Pembangkit',
    'Kategori Aktivitas',
    'Jabatan',
    'MUL',
    'TEAM LEADER',
    'STAFF',
    'AKTIVITAS',
    'HASIL KERJA',
    'FREKUENSI /TAHUN',
    'SATUAN PEKERJAAN',
    'WAKTU (MENIT PER SATUAN TUGAS)',
    'JUMLAH PERSONIL YG DIBUTUHKAN',
    'WORKHOUR (MENIT)',
    'Jenjang Jabatan',
    'Position Grade',
    'Keterangan',
  ];

  const seedFiltered = options?.unitKerja
    ? WLA_SEED_ACTIVITIES.filter((a) => a.unitKerja === options.unitKerja)
    : WLA_SEED_ACTIVITIES;
  const rowsToUse = seedFiltered.length > 0 ? seedFiltered : WLA_SEED_ACTIVITIES;
  const firstDataRow = 11;
  const lastDataRow = firstDataRow + rowsToUse.length - 1;

  const rekapAoA: (string | number | { t: string; f: string })[][] = [
    ['PT PLN Nusantara Power'],
    [targetUnitLabel],
    [`WORK LOAD ANALYSIS ${targetBidangLabel.toUpperCase()}`],
    ['Sumber: Uraian Jabatan dari Job Desk UP Kapuas'],
    ['Target Kinerja: Pencapaian Kinerja & Kesiapan Pembangkit Sesuai Kontrak Kinerja'],
    [''],
    ['', '', '', '', '', '', '', 'SPVA', 'SPV D', 'F6'],
    headersRekap,
    ...rowsToUse.map((tpl, idx) => {
      const r = firstDataRow + idx;
      const defaultPlant = WLA_PLANT_LOCATIONS[tpl.unitKerja]?.[0] || '';
      const bid = options?.bidang || tpl.bidang;
      const isMul = tpl.namaJabatan.toLowerCase().includes('manager');
      const isTl = tpl.namaJabatan.toLowerCase().includes('team leader');
      return [
        idx + 1,
        tpl.unitKerja,
        bid,
        tpl.subBidang,
        defaultPlant,
        'Aktivitas Rutin',
        tpl.namaJabatan,
        isMul ? 1 : '',
        isTl ? 1 : '',
        !isMul && !isTl ? 1 : '',
        tpl.namaAktivitas,
        tpl.hasilKerjaOutput,
        tpl.frekuensiPerTahun,
        tpl.satuanPekerjaan,
        tpl.waktuMenit,
        tpl.jumlahPersonelDibutuhkan,
        { t: 'n', f: `M${r}*O${r}*P${r}` },
        tpl.jenjangJabatan,
        tpl.positionGrade,
        tpl.keterangan,
      ];
    }),
    [
      '',
      '',
      'TOTAL',
      '',
      '',
      '',
      '',
      { t: 'n', f: `SUM(H${firstDataRow}:H${lastDataRow})` },
      { t: 'n', f: `SUM(I${firstDataRow}:I${lastDataRow})` },
      { t: 'n', f: `SUM(J${firstDataRow}:J${lastDataRow})` },
      '',
      '',
      { t: 'n', f: `SUM(M${firstDataRow}:M${lastDataRow})` },
      '',
      { t: 'n', f: `SUM(O${firstDataRow}:O${lastDataRow})` },
      { t: 'n', f: `SUM(P${firstDataRow}:P${lastDataRow})` },
      { t: 'n', f: `SUM(Q${firstDataRow}:Q${lastDataRow})` },
      '',
      '',
      '',
    ],
    [''],
    ['Keterangan :'],
    ['1', 'Jumlah jam efektif per hari adalah 6 Jam / 7 Jam / 8 Jam sesuai simulasi unit'],
    ['2', 'Hari kerja dalam 1 tahun adalah : hari dalam 1 thn - jumlah HBN - hak cuti'],
    ['3', 'Hak cuti yang diperhitungkan adalah hak cuti tahunan dan cuti besar'],
    ['4', 'Hak cuti tahunan adalah 12 hari, cuti besar adalah 78/6=13 hari'],
    ['5', 'Hari Besar Nasional (HBN) mengacu SKB Pemerintah'],
    ['6', 'Isi angka 1 pada kolom MUL / TEAM LEADER / STAFF atau isi langsung kolom Jabatan'],
  ];
  const wsRekap = XLSX.utils.aoa_to_sheet(rekapAoA);
  wsRekap['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 26 },
    { wch: 26 },
    { wch: 20 },
    { wch: 22 },
    { wch: 30 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 42 },
    { wch: 32 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'REKAP AKTIVITAS');

  // 3. Sheet Analisa Resiko
  const headersRisk = [
    'Nomor',
    'Unit Kerja',
    'Bidang',
    'Lokasi Pembangkit',
    'Jabatan',
    'Risiko Beban Kerja',
    'Penyebab Risiko',
    'Dampak',
    'Mitigasi',
    'Rekomendasi Tindak Lanjut',
    'Kategori Mitigasi',
    'PIC',
    'Status Mitigasi',
    'Likelihood',
    'Impact',
    'Risk Score',
    'Risk Level',
    'Keterangan',
  ];
  const riskAoA: (string | number | { t: string; f: string })[][] = [
    headersRisk,
    ...WLA_SEED_RISKS.map((rk, idx) => {
      const r = idx + 2;
      return [
        idx + 1,
        rk.unitKerja,
        rk.bidang,
        WLA_PLANT_LOCATIONS[rk.unitKerja]?.[0] || '',
        rk.namaJabatan,
        rk.risikoBebanKerja,
        rk.penyebabRisiko,
        rk.dampak,
        rk.mitigasi,
        'Evaluasi pemenuhan personel dan pengendalian beban kerja berkala',
        rk.kategoriMitigasi,
        rk.pic,
        rk.statusMitigasi,
        rk.likelihood,
        rk.impact,
        { t: 'n', f: `N${r}*O${r}` },
        { t: 's', f: `IF(P${r}>=16,"Ekstrem",IF(P${r}>=10,"Tinggi",IF(P${r}>=5,"Sedang","Rendah")))` },
        rk.keterangan,
      ];
    }),
  ];
  const wsRisk = XLSX.utils.aoa_to_sheet(riskAoA);
  wsRisk['!cols'] = [
    { wch: 8 },
    { wch: 24 },
    { wch: 24 },
    { wch: 20 },
    { wch: 26 },
    { wch: 36 },
    { wch: 32 },
    { wch: 30 },
    { wch: 36 },
    { wch: 32 },
    { wch: 24 },
    { wch: 24 },
    { wch: 18 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRisk, 'Analisa Resiko');

  // 4. Sheet MASTER REFERENSI (dropdown reference values matching SIMAP)
  const allPlantRows = WLA_UNITS.flatMap((u) =>
    (WLA_PLANT_LOCATIONS[u] || []).map((site) => [u, site])
  );
  const maxRefLen = Math.max(
    WLA_UNITS.length,
    WLA_UP_KAPUAS_BIDANG_STRUCTURE.length,
    WLA_UL_BIDANG_STRUCTURE.length,
    allPlantRows.length,
    WLA_ACTIVITY_CATEGORIES.length,
    WLA_SATUAN_OPTIONS.length
  );
  const refAoA: string[][] = [
    [
      'Unit Kerja',
      'Bidang Kantor UP Kapuas',
      'Bidang Unit Layanan',
      'Unit — Lokasi Pembangkit',
      'Kategori Aktivitas',
      'Satuan Pekerjaan',
    ],
  ];
  for (let i = 0; i < maxRefLen; i++) {
    refAoA.push([
      WLA_UNITS[i] || '',
      WLA_UP_KAPUAS_BIDANG_STRUCTURE[i]?.bidang || '',
      WLA_UL_BIDANG_STRUCTURE[i]?.bidang || '',
      allPlantRows[i] ? `${allPlantRows[i][0]} — ${allPlantRows[i][1]}` : '',
      WLA_ACTIVITY_CATEGORIES[i] || '',
      WLA_SATUAN_OPTIONS[i] || '',
    ]);
  }
  const wsRef = XLSX.utils.aoa_to_sheet(refAoA);
  wsRef['!cols'] = [
    { wch: 28 },
    { wch: 32 },
    { wch: 30 },
    { wch: 40 },
    { wch: 26 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRef, 'MASTER REFERENSI');

  const suffix = options?.unitKerja ? `-${options.unitKerja.replace(/[^a-z0-9]/gi, '-')}` : '';
  XLSX.writeFile(wb, `Template-Work-Load-Analysis-SIMAP${suffix}.xlsx`);
};
