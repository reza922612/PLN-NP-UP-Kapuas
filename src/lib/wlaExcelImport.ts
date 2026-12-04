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
  WLA_MITIGATION_CATEGORIES,
  WLA_MITIGATION_STATUS_OPTIONS,
  WLA_SEED_ACTIVITIES,
  WLA_SEED_RISKS,
} from '../data/wlaConstants';
import {
  buildWlaActivityDedupeKey,
  computeActivityWorkhourMinutes,
  computeRiskScoreAndLevel,
  normalizeWlaText,
  normalizeWlaUnit,
} from './wlaEngine';

export type WlaSheetRole = 'rekap_aktivitas' | 'simulasi' | 'analisa_resiko' | 'ignore';

export type WlaActivityColumnField =
  | 'nomorUrut'
  | 'unitKerja'
  | 'bidang'
  | 'subBidang'
  | 'namaJabatan'
  | 'jenjangJabatan'
  | 'positionGrade'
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
  | 'namaJabatan'
  | 'risikoBebanKerja'
  | 'penyebabRisiko'
  | 'dampak'
  | 'mitigasi'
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
  activityMapping: Partial<Record<WlaActivityColumnField, number>>;
  riskMapping: Partial<Record<WlaRiskColumnField, number>>;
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
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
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
  action: 'create' | 'update' | 'error';
  existingActivityId?: string;
  errors: string[];
  warnings: string[];
}

export interface ValidatedWlaRiskImportRow {
  rowNumber: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  namaJabatan: string;
  risikoBebanKerja: string;
  penyebabRisiko: string;
  dampak: string;
  mitigasi: string;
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
  'jabatan',
  'aktivitas',
  'pekerjaan',
  'frekuensi',
  'satuan',
  'waktu',
  'menit',
  'personel',
  'workhour',
  'output',
];

const ACTIVITY_ALIASES: Record<WlaActivityColumnField, string[]> = {
  nomorUrut: ['nomor', 'no', 'no urut', 'urut'],
  unitKerja: ['unit kerja', 'unit pelaksana', 'unit layanan', 'unit', 'lokasi unit'],
  bidang: ['bidang', 'bagian', 'divisi', 'fungsi'],
  subBidang: ['subbidang', 'sub bidang', 'sub unit', 'seksi'],
  namaJabatan: ['nama jabatan', 'jabatan', 'formasi jabatan', 'posisi jabatan', 'posisi'],
  jenjangJabatan: ['jenjang jabatan', 'jenjang', 'level jabatan', 'level'],
  positionGrade: ['position grade', 'pos grade', 'grade jabatan', 'grade', 'pg'],
  uraianJabatan: ['uraian jabatan', 'deskripsi jabatan', 'tugas pokok', 'job desc'],
  targetKinerja: ['target kinerja', 'kpi', 'target', 'sasaran kinerja'],
  namaAktivitas: [
    'nama aktivitas pekerjaan',
    'nama aktivitas',
    'aktivitas pekerjaan',
    'uraian aktivitas',
    'aktivitas',
    'pekerjaan',
    'tugas',
  ],
  frekuensiPerTahun: [
    'frekuensi per tahun',
    'frekuensi tahun',
    'frekuensi',
    'freq',
    'jumlah per tahun',
  ],
  satuanPekerjaan: ['satuan pekerjaan', 'satuan tugas', 'satuan', 'unit hasil'],
  waktuMenit: [
    'waktu per satuan tugas menit',
    'waktu per satuan tugas',
    'waktu menit',
    'durasi menit',
    'waktu standar',
    'waktu',
    'menit',
  ],
  jumlahPersonelDibutuhkan: [
    'jumlah personel dibutuhkan',
    'personel dibutuhkan',
    'jumlah personel',
    'jumlah pelaksana',
    'personel',
  ],
  hasilKerjaOutput: ['hasil kerja output', 'hasil kerja', 'output kerja', 'output', 'deliverable'],
  keterangan: ['keterangan', 'catatan', 'notes', 'remark'],
};

const RISK_ALIASES: Record<WlaRiskColumnField, string[]> = {
  unitKerja: ['unit kerja', 'unit layanan', 'unit'],
  bidang: ['bidang', 'bagian'],
  namaJabatan: ['jabatan', 'nama jabatan', 'posisi'],
  risikoBebanKerja: ['risiko beban kerja', 'risiko', 'uraian risiko', 'potensi risiko'],
  penyebabRisiko: ['penyebab risiko', 'penyebab', 'akar masalah'],
  dampak: ['dampak', 'konsekuensi', 'impact description'],
  mitigasi: ['mitigasi', 'rencana mitigasi', 'tindakan pengendalian'],
  kategoriMitigasi: ['kategori mitigasi', 'jenis mitigasi', 'strategi mitigasi'],
  pic: ['pic', 'penanggung jawab', 'owner'],
  statusMitigasi: ['status mitigasi', 'status', 'progress'],
  likelihood: ['likelihood', 'kemungkinan', 'probabilitas', 'peluang'],
  impact: ['impact', 'dampak skor', 'keparahan', 'severity'],
  keterangan: ['keterangan', 'catatan', 'notes'],
};

const findBestHeaderRow = (rows: unknown[][]): number => {
  const maxInspect = Math.min(rows.length, 18);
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
  return bestScore > 0 ? bestIdx : 0;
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

const extractNumericFromRow = (row: unknown[]): number | null => {
  for (let i = 1; i < row.length; i++) {
    const raw = String(row[i] ?? '').trim();
    if (!raw) continue;
    const cleaned = raw.replace(/%/g, '').replace(/,/g, '.').trim();
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 0) return num;
  }
  return null;
};

const parseSimulasiFromAoA = (
  aoa: unknown[][]
): ParsedWlaWorkbookSheet['extractedSimulasi'] => {
  const result: NonNullable<ParsedWlaWorkbookSheet['extractedSimulasi']> = {};

  for (const row of aoa) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const labelNorm = row
      .slice(0, 2)
      .map((c) => normalizeWlaText(String(c ?? '')))
      .join(' ');
    if (!labelNorm) continue;

    if (labelNorm.includes('pembulatan') || labelNorm.includes('rounding')) {
      const valNorm = row.map((c) => normalizeWlaText(String(c ?? ''))).join(' ');
      let mode: WlaRoundingMode = 'ceil';
      if (valNorm.includes('0 5') || valNorm.includes('05') || valNorm.includes('ambang')) {
        mode = 'threshold_05';
      } else if (valNorm.includes('floor') || valNorm.includes('bawah')) {
        mode = 'floor';
      } else if (valNorm.includes('terdekat') || valNorm === 'round') {
        mode = 'round';
      }
      result.metodePembulatan = mode;
      continue;
    }

    const val = extractNumericFromRow(row);
    if (val === null) continue;

    if (labelNorm.includes('hari kerja per tahun') || labelNorm.includes('hari kerja pertahun') || labelNorm.includes('hari kerja normal')) {
      result.hariKerjaPertahun = Math.round(val);
    } else if (labelNorm.includes('cuti tahunan')) {
      result.cutiTahunan = Math.round(val);
    } else if (labelNorm.includes('cuti besar')) {
      result.cutiBesar = Math.round(val);
    } else if (labelNorm.includes('libur nasional') || labelNorm.includes('hari libur')) {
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

const inferSheetRole = (sheetName: string, headers: string[]): WlaSheetRole => {
  const nameNorm = normalizeWlaText(sheetName);
  const joined = headers.map((h) => normalizeWlaText(h)).join(' ');

  if (nameNorm.includes('simulasi') || nameNorm.includes('waktu kerja efektif')) {
    return 'simulasi';
  }
  if (
    nameNorm.includes('resiko') ||
    nameNorm.includes('risiko') ||
    nameNorm.includes('risk') ||
    (joined.includes('risiko') && joined.includes('mitigasi'))
  ) {
    return 'analisa_resiko';
  }
  if (
    nameNorm.includes('rekap') ||
    nameNorm.includes('aktivitas') ||
    nameNorm.includes('wla') ||
    joined.includes('aktivitas') ||
    joined.includes('frekuensi') ||
    joined.includes('workhour')
  ) {
    return 'rekap_aktivitas';
  }
  return 'ignore';
};

export const parseWlaWorkbookFile = async (file: File): Promise<ParsedWlaWorkbookSheet[]> => {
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
    const rawRows = aoa
      .slice(headerRowIndex + 1)
      .filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));

    const suggestedRole = inferSheetRole(sheetName, headers);
    const activityMapping = autoMapHeaders(headers, ACTIVITY_ALIASES);
    const riskMapping = autoMapHeaders(headers, RISK_ALIASES);
    const extractedSimulasi =
      suggestedRole === 'simulasi' ? parseSimulasiFromAoA(aoa) : undefined;

    return {
      sheetName,
      headerRowIndex,
      headers,
      rawRows,
      suggestedRole,
      activityMapping,
      riskMapping,
      extractedSimulasi,
    };
  });
};

const parseStrictNonNegativeNum = (raw: unknown): { value: number; valid: boolean } => {
  const s = String(raw ?? '').trim();
  if (s === '' || s === '-') return { value: 0, valid: true };
  const cleaned = s.replace(/,/g, '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return { value: 0, valid: false };
  return { value: Math.round(num * 100) / 100, valid: true };
};

export const validateWlaActivityImportRows = (params: {
  sheet: ParsedWlaWorkbookSheet;
  mapping: Partial<Record<WlaActivityColumnField, number>>;
  studyId: string;
  existingActivities: WlaActivity[];
  defaultUnit?: SppdUnitWork;
}): ValidatedWlaActivityImportRow[] => {
  const { sheet, mapping, studyId, existingActivities, defaultUnit = 'UP Kapuas' } = params;

  const existingByKey = new Map<string, WlaActivity>();
  existingActivities.forEach((a) => {
    const dk =
      a.dedupeKey ||
      buildWlaActivityDedupeKey(
        studyId,
        a.unitKerja,
        a.bidang,
        a.namaJabatan,
        a.namaAktivitas
      );
    existingByKey.set(dk, a);
  });

  const seenInSheet = new Map<string, number>();

  return sheet.rawRows
    .filter((row) => {
      // Skip total/summary rows commonly found at bottom of Excel sheets
      const joined = row.map((c) => normalizeWlaText(String(c ?? ''))).join(' ');
      return !joined.startsWith('total ') && joined !== 'total' && !joined.startsWith('jumlah ');
    })
    .map((row, idx) => {
      const rowNumber = sheet.headerRowIndex + idx + 2;
      const getCell = (field: WlaActivityColumnField): string => {
        const colIdx = mapping[field];
        if (colIdx === undefined || colIdx < 0) return '';
        return String(row[colIdx] ?? '').trim();
      };

      const rawNo = parseStrictNonNegativeNum(getCell('nomorUrut'));
      const rawUnit = getCell('unitKerja');
      const unitKerja = rawUnit ? normalizeWlaUnit(rawUnit) : defaultUnit;
      const bidang = getCell('bidang') || (unitKerja === 'UP Kapuas' ? 'Bidang Operasi' : 'Bidang Operasi UL');
      const subBidang = getCell('subBidang') || '-';
      const namaJabatan = getCell('namaJabatan');
      const jenjangJabatan = getCell('jenjangJabatan') || 'Pelaksana / Operator';
      const positionGrade = getCell('positionGrade') || '-';
      const uraianJabatan = getCell('uraianJabatan');
      const targetKinerja = getCell('targetKinerja');
      const namaAktivitas = getCell('namaAktivitas');
      const freqParsed = parseStrictNonNegativeNum(getCell('frekuensiPerTahun'));
      const satuanPekerjaan = getCell('satuanPekerjaan') || 'Kegiatan';
      const waktuParsed = parseStrictNonNegativeNum(getCell('waktuMenit'));
      const rawPers = getCell('jumlahPersonelDibutuhkan');
      const persParsed =
        rawPers === '' ? { value: 1, valid: true } : parseStrictNonNegativeNum(rawPers);
      const hasilKerjaOutput = getCell('hasilKerjaOutput');
      const keterangan = getCell('keterangan');

      const errors: string[] = [];
      const warnings: string[] = [];

      if (!namaJabatan) errors.push('Nama Jabatan kosong.');
      if (!namaAktivitas) errors.push('Nama Aktivitas / Pekerjaan kosong.');
      if (!freqParsed.valid) errors.push('Frekuensi per Tahun tidak valid (>= 0).');
      if (!waktuParsed.valid) errors.push('Waktu per Satuan Tugas (Menit) tidak valid (>= 0).');
      if (!persParsed.valid || persParsed.value <= 0) {
        errors.push('Jumlah Personel Dibutuhkan harus angka > 0.');
      }
      if (!rawUnit) {
        warnings.push(`Kolom Unit kosong; otomatis dipetakan ke ${defaultUnit}.`);
      }
      if (freqParsed.value === 0 || waktuParsed.value === 0) {
        warnings.push('Frekuensi atau Waktu bernilai 0 sehingga Total Workhour = 0 menit.');
      }

      const dedupeKey = buildWlaActivityDedupeKey(
        studyId,
        unitKerja,
        bidang,
        namaJabatan || `jab_${rowNumber}`,
        namaAktivitas || `act_${rowNumber}`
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

      const existing = existingByKey.get(dedupeKey);
      const totalWorkhourMenit = computeActivityWorkhourMinutes(
        freqParsed.value,
        waktuParsed.value,
        persParsed.value
      );

      return {
        rowNumber,
        dedupeKey,
        nomorUrut: rawNo.valid && rawNo.value > 0 ? Math.round(rawNo.value) : idx + 1,
        unitKerja,
        bidang,
        subBidang,
        namaJabatan,
        jenjangJabatan,
        positionGrade,
        uraianJabatan,
        targetKinerja,
        namaAktivitas,
        frekuensiPerTahun: freqParsed.value,
        satuanPekerjaan,
        waktuMenit: waktuParsed.value,
        jumlahPersonelDibutuhkan: persParsed.value,
        hasilKerjaOutput,
        totalWorkhourMenit,
        keterangan,
        action: errors.length > 0 ? 'error' : existing ? 'update' : 'create',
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
}): ValidatedWlaRiskImportRow[] => {
  const { sheet, mapping, defaultUnit = 'UP Kapuas' } = params;

  return sheet.rawRows.map((row, idx) => {
    const rowNumber = sheet.headerRowIndex + idx + 2;
    const getCell = (field: WlaRiskColumnField): string => {
      const colIdx = mapping[field];
      if (colIdx === undefined || colIdx < 0) return '';
      return String(row[colIdx] ?? '').trim();
    };

    const rawUnit = getCell('unitKerja');
    const unitKerja = rawUnit ? normalizeWlaUnit(rawUnit) : defaultUnit;
    const bidang = getCell('bidang') || 'Bidang Operasi';
    const namaJabatan = getCell('namaJabatan') || 'Jabatan Terkait';
    const risikoBebanKerja = getCell('risikoBebanKerja');
    const penyebabRisiko = getCell('penyebabRisiko') || '-';
    const dampak = getCell('dampak') || '-';
    const mitigasi = getCell('mitigasi') || '-';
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
      namaJabatan,
      risikoBebanKerja,
      penyebabRisiko,
      dampak,
      mitigasi,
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

export const downloadWlaExcelTemplate = (): void => {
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
    ['Jam Kerja per Hari', d.jamKerjaPerHari, 'Jam/Hari', 'Jam kerja standar harian'],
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
  wsSim['!cols'] = [{ wch: 44 }, { wch: 18 }, { wch: 14 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, wsSim, 'SIMULASI');

  // 2. Sheet REKAP AKTIVITAS (17 columns with live formulas)
  const headersRekap = [
    'Nomor',
    'Unit Kerja',
    'Bidang',
    'Subbidang',
    'Nama Jabatan',
    'Jenjang Jabatan',
    'Position Grade',
    'Uraian Jabatan',
    'Target Kinerja',
    'Nama Aktivitas / Pekerjaan',
    'Frekuensi per Tahun',
    'Satuan Pekerjaan',
    'Waktu per Satuan Tugas (Menit)',
    'Jumlah Personel Dibutuhkan',
    'Hasil Kerja / Output',
    'Total Workhour (Menit)',
    'Keterangan',
  ];
  const rekapAoA: (string | number | { t: string; f: string })[][] = [
    headersRekap,
    ...WLA_SEED_ACTIVITIES.map((tpl, idx) => {
      const r = idx + 2;
      return [
        idx + 1,
        tpl.unitKerja,
        tpl.bidang,
        tpl.subBidang,
        tpl.namaJabatan,
        tpl.jenjangJabatan,
        tpl.positionGrade,
        tpl.uraianJabatan,
        tpl.targetKinerja,
        tpl.namaAktivitas,
        tpl.frekuensiPerTahun,
        tpl.satuanPekerjaan,
        tpl.waktuMenit,
        tpl.jumlahPersonelDibutuhkan,
        tpl.hasilKerjaOutput,
        { t: 'n', f: `K${r}*M${r}*N${r}` },
        tpl.keterangan,
      ];
    }),
  ];
  const wsRekap = XLSX.utils.aoa_to_sheet(rekapAoA);
  wsRekap['!cols'] = [
    { wch: 8 },
    { wch: 26 },
    { wch: 24 },
    { wch: 28 },
    { wch: 30 },
    { wch: 20 },
    { wch: 14 },
    { wch: 36 },
    { wch: 32 },
    { wch: 42 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 20 },
    { wch: 34 },
    { wch: 20 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'REKAP AKTIVITAS');

  // 3. Sheet Analisa Resiko
  const headersRisk = [
    'Nomor',
    'Unit Kerja',
    'Bidang',
    'Jabatan',
    'Risiko Beban Kerja',
    'Penyebab Risiko',
    'Dampak',
    'Mitigasi',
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
        rk.namaJabatan,
        rk.risikoBebanKerja,
        rk.penyebabRisiko,
        rk.dampak,
        rk.mitigasi,
        rk.kategoriMitigasi,
        rk.pic,
        rk.statusMitigasi,
        rk.likelihood,
        rk.impact,
        { t: 'n', f: `L${r}*M${r}` },
        { t: 's', f: `IF(N${r}>=16,"Ekstrem",IF(N${r}>=10,"Tinggi",IF(N${r}>=5,"Sedang","Rendah")))` },
        rk.keterangan,
      ];
    }),
  ];
  const wsRisk = XLSX.utils.aoa_to_sheet(riskAoA);
  wsRisk['!cols'] = [
    { wch: 8 },
    { wch: 24 },
    { wch: 24 },
    { wch: 26 },
    { wch: 36 },
    { wch: 34 },
    { wch: 32 },
    { wch: 38 },
    { wch: 24 },
    { wch: 24 },
    { wch: 18 },
    { wch: 11 },
    { wch: 11 },
    { wch: 12 },
    { wch: 12 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRisk, 'Analisa Resiko');

  XLSX.writeFile(wb, 'Template-Work-Load-Analysis-SIMAP.xlsx');
};
