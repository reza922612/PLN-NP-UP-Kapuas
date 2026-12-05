import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import {
  TRAINING_19_FIELD_SPECS,
  TrainingFieldSpec,
} from '../data/employeeHistoryConstants';
import {
  buildTrainingDedupeKey,
  normalizeDateValue,
} from './employeeHistoryUtils';
import { Employee, EmployeeTrainingHistory } from '../types';

export type TrainingFieldKey = TrainingFieldSpec['key'];
export type TrainingColumnMapping = Record<TrainingFieldKey, string | null>;
export type DuplicateImportPolicy = 'skip' | 'update';

export interface ParsedTrainingSheet {
  fileName: string;
  headers: string[];
  rawRows: Record<string, unknown>[];
}

export interface AnalyzedTrainingImportRow {
  rowNumber: number;
  status: 'valid' | 'duplicate' | 'error';
  errors: string[];
  matchedEmployee: Employee | null;
  existingRecordId: string | null;
  dedupeKey: string;
  payload: {
    nip: string;
    nama: string;
    updl: string;
    jnspermintaandiklat: string;
    kodeJudul: string;
    namaJudul: string;
    jnspenyelenggaraandiklat: string;
    rTglMulai: string;
    rTglSelesai: string;
    unitLevel1: string;
    kehadiran: string;
    statusRealisasi: string;
    nilai: string;
    gradeNilai: string;
    kelulusan: string;
    kodeSertifikat: string;
    tglPenyelesaian: string;
    email: string;
    personelArea: string;
  };
}

export interface TrainingImportAnalysisSummary {
  totalRows: number;
  validNewRows: AnalyzedTrainingImportRow[];
  duplicateRows: AnalyzedTrainingImportRow[];
  errorRows: AnalyzedTrainingImportRow[];
  allRows: AnalyzedTrainingImportRow[];
}

const cleanHeaderKey = (h: string): string =>
  h.trim().toLowerCase().replace(/[._\-\s]+/g, ' ').trim();

export const parseTrainingUploadFile = async (file: File): Promise<ParsedTrainingSheet> => {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    const text = await file.text();
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
    });
    const headers = (parsed.meta.fields || []).filter((h) => h && h.trim() !== '');
    return {
      fileName: file.name,
      headers,
      rawRows: parsed.data || [],
    };
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }
  const ws = wb.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    raw: true,
  });

  const headerSet = new Set<string>();
  const refRange = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null;
  if (refRange) {
    for (let c = refRange.s.c; c <= refRange.e.c; c += 1) {
      const addr = XLSX.utils.encode_cell({ r: refRange.s.r, c });
      const cell = ws[addr];
      const val = cell?.v !== undefined && cell?.v !== null ? String(cell.v).trim() : '';
      if (val) headerSet.add(val);
    }
  }
  rawRows.forEach((row) => {
    Object.keys(row).forEach((k) => {
      if (k && !k.startsWith('__EMPTY')) headerSet.add(k);
    });
  });

  return {
    fileName: file.name,
    headers: Array.from(headerSet),
    rawRows,
  };
};

export const autoMapTrainingColumns = (headers: string[]): TrainingColumnMapping => {
  const mapping = {} as TrainingColumnMapping;
  const headerEntries = headers.map((h) => ({ raw: h, norm: cleanHeaderKey(h) }));

  TRAINING_19_FIELD_SPECS.forEach((spec) => {
    const exactTarget = cleanHeaderKey(spec.header);
    const aliasNorms = [exactTarget, ...spec.aliases.map(cleanHeaderKey)];

    const exact = headerEntries.find((h) => aliasNorms.includes(h.norm));
    if (exact) {
      mapping[spec.key] = exact.raw;
      return;
    }

    const partial = headerEntries.find((h) =>
      aliasNorms.some((a) => h.norm.includes(a) || a.includes(h.norm))
    );
    mapping[spec.key] = partial ? partial.raw : null;
  });

  return mapping;
};

const readCellText = (row: Record<string, unknown>, colName: string | null): string => {
  if (!colName) return '';
  const val = row[colName];
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return normalizeDateValue(val) || '';
  }
  return String(val).trim();
};

const validateOptionalDate = (
  rawVal: unknown,
  label: string,
  errors: string[]
): string => {
  if (rawVal === null || rawVal === undefined) return '';
  const text = rawVal instanceof Date ? normalizeDateValue(rawVal) || '' : String(rawVal).trim();
  if (!text || text === '-') return '';
  const norm = normalizeDateValue(rawVal);
  if (!norm) {
    errors.push(`Format tanggal ${label} ("${text}") tidak valid`);
    return '';
  }
  return norm;
};

export const analyzeTrainingImportRows = (params: {
  rawRows: Record<string, unknown>[];
  columnMapping: TrainingColumnMapping;
  employees: Employee[];
  existingTrainings: EmployeeTrainingHistory[];
}): TrainingImportAnalysisSummary => {
  const { rawRows, columnMapping, employees, existingTrainings } = params;

  const empByNip = new Map<string, Employee>();
  employees.forEach((emp) => {
    const cleanNip = (emp.nip || '').trim().toUpperCase();
    if (cleanNip) empByNip.set(cleanNip, emp);
  });

  const existingByDedupe = new Map<string, EmployeeTrainingHistory>();
  existingTrainings.forEach((rec) => {
    const key =
      rec.dedupeKey ||
      buildTrainingDedupeKey(
        rec.nip,
        rec.kodeJudul,
        rec.namaJudul,
        rec.rTglMulai,
        rec.tglPenyelesaian
      );
    if (key) existingByDedupe.set(key, rec);
  });

  const seenInBatch = new Set<string>();
  const allRows: AnalyzedTrainingImportRow[] = [];

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2; // Excel row index (header = 1)
    const errors: string[] = [];

    const rawNip = readCellText(row, columnMapping.nip);
    const cleanNip = rawNip.trim().toUpperCase();
    const matchedEmployee = cleanNip ? empByNip.get(cleanNip) || null : null;

    if (!cleanNip) {
      errors.push('Kolom NIP wajib diisi');
    } else if (!matchedEmployee) {
      errors.push(`NIP "${rawNip}" tidak ditemukan pada Data Pegawai SIMAP`);
    }

    const namaJudul = readCellText(row, columnMapping.namaJudul);
    if (!namaJudul) {
      errors.push('Kolom Nama Judul pelatihan wajib diisi');
    }

    const rawStart = columnMapping.rTglMulai ? row[columnMapping.rTglMulai] : '';
    const rawEnd = columnMapping.rTglSelesai ? row[columnMapping.rTglSelesai] : '';
    const rawCompletion = columnMapping.tglPenyelesaian ? row[columnMapping.tglPenyelesaian] : '';

    const rTglMulai = validateOptionalDate(rawStart, 'R.Tgl_Mulai', errors);
    const rTglSelesai = validateOptionalDate(rawEnd, 'R.Tgl_Selesai', errors);
    const tglPenyelesaian = validateOptionalDate(rawCompletion, 'Tgl_Penyelesaian', errors);

    if (rTglMulai && rTglSelesai && rTglMulai > rTglSelesai) {
      errors.push('R.Tgl_Mulai melebihi R.Tgl_Selesai');
    }

    const kodeJudul = readCellText(row, columnMapping.kodeJudul);
    const rawNama = readCellText(row, columnMapping.nama);
    const rawEmail = readCellText(row, columnMapping.email);
    const rawUnitLevel1 = readCellText(row, columnMapping.unitLevel1);
    const rawPersonelArea = readCellText(row, columnMapping.personelArea);

    const payload = {
      nip: matchedEmployee?.nip || rawNip.trim(),
      nama: rawNama || matchedEmployee?.fullName || '',
      updl: readCellText(row, columnMapping.updl),
      jnspermintaandiklat: readCellText(row, columnMapping.jnspermintaandiklat),
      kodeJudul,
      namaJudul,
      jnspenyelenggaraandiklat: readCellText(row, columnMapping.jnspenyelenggaraandiklat),
      rTglMulai,
      rTglSelesai,
      unitLevel1: rawUnitLevel1 || matchedEmployee?.unitPelaksana || '',
      kehadiran: readCellText(row, columnMapping.kehadiran),
      statusRealisasi: readCellText(row, columnMapping.statusRealisasi),
      nilai: readCellText(row, columnMapping.nilai),
      gradeNilai: readCellText(row, columnMapping.gradeNilai),
      kelulusan: readCellText(row, columnMapping.kelulusan),
      kodeSertifikat: readCellText(row, columnMapping.kodeSertifikat),
      tglPenyelesaian,
      email: rawEmail || matchedEmployee?.emailKorporat || '',
      personelArea: rawPersonelArea || matchedEmployee?.subUnit || matchedEmployee?.unitPelaksana || '',
    };

    const dedupeKey = buildTrainingDedupeKey(
      payload.nip,
      payload.kodeJudul,
      payload.namaJudul,
      payload.rTglMulai,
      payload.tglPenyelesaian
    );

    if (errors.length > 0) {
      allRows.push({
        rowNumber,
        status: 'error',
        errors,
        matchedEmployee,
        existingRecordId: null,
        dedupeKey,
        payload,
      });
      return;
    }

    const existingMatch = existingByDedupe.get(dedupeKey) || null;
    if (existingMatch) {
      allRows.push({
        rowNumber,
        status: 'duplicate',
        errors: ['Data pelatihan yang sama sudah terdaftar di SIMAP'],
        matchedEmployee,
        existingRecordId: existingMatch.recordId || existingMatch.id || null,
        dedupeKey,
        payload,
      });
      return;
    }

    if (seenInBatch.has(dedupeKey)) {
      allRows.push({
        rowNumber,
        status: 'duplicate',
        errors: ['Baris duplikat di dalam file import yang sama'],
        matchedEmployee,
        existingRecordId: null,
        dedupeKey,
        payload,
      });
      return;
    }

    seenInBatch.add(dedupeKey);
    allRows.push({
      rowNumber,
      status: 'valid',
      errors: [],
      matchedEmployee,
      existingRecordId: null,
      dedupeKey,
      payload,
    });
  });

  return {
    totalRows: allRows.length,
    validNewRows: allRows.filter((r) => r.status === 'valid'),
    duplicateRows: allRows.filter((r) => r.status === 'duplicate'),
    errorRows: allRows.filter((r) => r.status === 'error'),
    allRows,
  };
};

export const downloadTrainingImportTemplate = (
  format: 'xlsx' | 'csv',
  sampleEmployee?: Employee | null
) => {
  const sampleRow: Record<string, string> = {
    NIP: sampleEmployee?.nip || '92151234ZY',
    NAMA: sampleEmployee?.fullName || 'CONTOH NAMA PEGAWAI',
    UPDL: 'UPDL Banjarbaru',
    Jnspermintaandiklat: 'Diklat Penjenjangan / Teknis',
    'Kode Judul': 'DKL-OPR-2025-01',
    'Nama Judul': 'Operasi & Pemeliharaan Pembangkit Diesel Terintegrasi',
    Jnspenyelenggaraandiklat: 'Klasikal / Tatap Muka',
    'R.Tgl_Mulai': '2025-03-10',
    'R.Tgl_Selesai': '2025-03-14',
    Unit_Level1: sampleEmployee?.unitPelaksana || 'UP Kapuas',
    Kehadiran: '100%',
    'Status Realisasi': 'Terlaksana',
    Nilai: '92',
    'Grade Nilai': 'A',
    Kelulusan: 'Lulus',
    'Kode Sertifikat': 'SERT/UPDL/2025/001',
    Tgl_Penyelesaian: '2025-03-14',
    Email: sampleEmployee?.emailKorporat || 'pegawai@plnnusantarapower.co.id',
    'Personel Area': sampleEmployee?.subUnit || 'UP Kapuas',
  };

  if (format === 'csv') {
    const csv = Papa.unparse([sampleRow], {
      columns: TRAINING_19_FIELD_SPECS.map((f) => f.header),
    });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Template_Import_Pelatihan_SIMAP.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const ws = XLSX.utils.json_to_sheet([sampleRow], {
    header: TRAINING_19_FIELD_SPECS.map((f) => f.header),
  });
  ws['!cols'] = TRAINING_19_FIELD_SPECS.map((f) => ({
    wch: Math.max(16, f.header.length + 6),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Pelatihan');
  XLSX.writeFile(wb, 'Template_Import_Pelatihan_SIMAP.xlsx');
};

export const downloadTrainingImportErrorReport = (
  errorRows: AnalyzedTrainingImportRow[],
  format: 'xlsx' | 'csv' = 'xlsx'
) => {
  const rows = errorRows.map((r) => ({
    Baris_File: r.rowNumber,
    Status: r.status.toUpperCase(),
    NIP: r.payload.nip || '-',
    NAMA: r.payload.nama || '-',
    'Kode Judul': r.payload.kodeJudul || '-',
    'Nama Judul': r.payload.namaJudul || '-',
    'R.Tgl_Mulai': r.payload.rTglMulai || '-',
    Tgl_Penyelesaian: r.payload.tglPenyelesaian || '-',
    Alasan_Error: r.errors.join('; '),
  }));

  if (format === 'csv') {
    const csv = Papa.unparse(rows);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Laporan_Error_Import_Pelatihan_SIMAP.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 36 },
    { wch: 14 },
    { wch: 16 },
    { wch: 52 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Error Import');
  XLSX.writeFile(wb, 'Laporan_Error_Import_Pelatihan_SIMAP.xlsx');
};
