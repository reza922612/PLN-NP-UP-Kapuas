import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { LAND_IMPORT_FIELDS, LandImportFieldKey } from '../data/landConstants';
import { LandRecord } from '../types';
import {
  cleanOptionalLandText,
  evaluateLandValidity,
  LandRecordInput,
  LandValidityEvaluation,
  normalizeDateInput,
  normalizeDateTimeInput,
} from './landUtils';

export interface ParsedLandImportSheet {
  fileName: string;
  sheetName: string;
  headers: string[];
  rawRows: Record<string, unknown>[];
  suggestedMapping: Partial<Record<LandImportFieldKey, string>>;
}

export type LandDuplicateStrategy = 'skip' | 'update';

export interface ValidatedLandImportRow {
  rowIndex: number; // 1-based Excel/CSV data row number (header = row 1, first data = row 2)
  rawRow: Record<string, unknown>;
  payload: LandRecordInput;
  validity: LandValidityEvaluation;
  isValid: boolean;
  errors: string[];
  warnings: string[];
  duplicateOfId?: string | null;
  duplicateOfLabel?: string | null;
  isIntraFileDuplicate?: boolean;
}

export interface LandImportCommitResult {
  totalSelected: number;
  createdCount: number;
  updatedCount: number;
  skippedDuplicateCount: number;
  failedCount: number;
  failedRows: {
    rowIndex: number;
    nomorSertifikat: string;
    distrik: string;
    reason: string;
  }[];
}

function normalizeHeaderName(header: string): string {
  return header
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function autoDetectLandColumnMapping(
  headers: string[]
): Partial<Record<LandImportFieldKey, string>> {
  const mapping: Partial<Record<LandImportFieldKey, string>> = {};
  const usedHeaders = new Set<string>();

  // Exact synonym pass first
  LAND_IMPORT_FIELDS.forEach((field) => {
    const exact = headers.find((h) => {
      if (usedHeaders.has(h)) return false;
      const norm = normalizeHeaderName(h);
      return field.synonyms.some((syn) => norm === syn) || norm === normalizeHeaderName(field.label);
    });
    if (exact) {
      mapping[field.key] = exact;
      usedHeaders.add(exact);
    }
  });

  // Partial includes pass second
  LAND_IMPORT_FIELDS.forEach((field) => {
    if (mapping[field.key]) return;
    const partial = headers.find((h) => {
      if (usedHeaders.has(h)) return false;
      const norm = normalizeHeaderName(h);
      return field.synonyms.some((syn) => norm.includes(syn) || syn.includes(norm));
    });
    if (partial) {
      mapping[field.key] = partial;
      usedHeaders.add(partial);
    }
  });

  return mapping;
}

export async function parseLandImportFile(file: File): Promise<ParsedLandImportSheet> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });
    if (parsed.errors && parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(`CSV gagal dibaca: ${parsed.errors[0].message}`);
    }
    const headers = (parsed.meta.fields || []).filter((h) => Boolean(h && h.trim()));
    return {
      fileName: file.name,
      sheetName: 'CSV',
      headers,
      rawRows: parsed.data || [],
      suggestedMapping: autoDetectLandColumnMapping(headers),
    };
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: true,
    defval: '',
  });

  if (matrix.length === 0) {
    throw new Error('Sheet Excel kosong.');
  }

  // Locate header row (first non-empty row with >=2 filled cells or row 0)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const nonEmpty = (matrix[i] || []).filter((c) => String(c ?? '').trim().length > 0).length;
    if (nonEmpty >= 2) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaders = (matrix[headerRowIdx] || []).map((cell, idx) => {
    const label = String(cell ?? '').trim();
    return label || `Kolom_${idx + 1}`;
  });

  // Ensure unique header names
  const seenHeader = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seenHeader.get(h) || 0;
    seenHeader.set(h, count + 1);
    return count > 0 ? `${h} (${count + 1})` : h;
  });

  const rawRows: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rowArr = matrix[r] || [];
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    headers.forEach((h, cIdx) => {
      const val = rowArr[cIdx] ?? '';
      if (String(val).trim() !== '') hasValue = true;
      obj[h] = val;
    });
    if (hasValue) {
      rawRows.push(obj);
    }
  }

  return {
    fileName: file.name,
    sheetName,
    headers,
    rawRows,
    suggestedMapping: autoDetectLandColumnMapping(headers),
  };
}

function getCellString(row: Record<string, unknown>, colHeader?: string): string {
  if (!colHeader) return '';
  const val = row[colHeader];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function getCellRaw(row: Record<string, unknown>, colHeader?: string): unknown {
  if (!colHeader) return undefined;
  return row[colHeader];
}

export function validateLandImportRows(
  rawRows: Record<string, unknown>[],
  mapping: Partial<Record<LandImportFieldKey, string>>,
  existingRecords: LandRecord[],
  referenceDate: Date = new Date()
): ValidatedLandImportRow[] {
  const existingByCert = new Map<string, LandRecord>();
  existingRecords.forEach((rec) => {
    const cert = (rec.nomorSertifikat || '').trim().toLowerCase();
    if (cert && !existingByCert.has(cert)) {
      existingByCert.set(cert, rec);
    }
  });

  const seenCertInFile = new Map<string, number>();
  const results: ValidatedLandImportRow[] = [];

  rawRows.forEach((rawRow, idx) => {
    const rowIndex = idx + 2;
    const errors: string[] = [];
    const warnings: string[] = [];

    const distrik = cleanOptionalLandText(getCellString(rawRow, mapping.distrik), 128);
    const jenisSertifikat = cleanOptionalLandText(
      getCellString(rawRow, mapping.jenisSertifikat),
      128
    );
    const lokasiSertifikat = cleanOptionalLandText(
      getCellString(rawRow, mapping.lokasiSertifikat),
      512
    );
    const nomorSertifikat = cleanOptionalLandText(
      getCellString(rawRow, mapping.nomorSertifikat),
      128
    );
    const kodeDasarHukum = cleanOptionalLandText(
      getCellString(rawRow, mapping.kodeDasarHukum),
      128
    );
    const keteranganDasarHukum = cleanOptionalLandText(
      getCellString(rawRow, mapping.keteranganDasarHukum),
      2000
    );
    const spesifikasi = cleanOptionalLandText(getCellString(rawRow, mapping.spesifikasi), 2000);
    const lembaga = cleanOptionalLandText(getCellString(rawRow, mapping.lembaga), 256);
    const keteranganRemark = cleanOptionalLandText(
      getCellString(rawRow, mapping.keteranganRemark),
      2000
    );
    const keterangan = cleanOptionalLandText(getCellString(rawRow, mapping.keterangan), 2000);

    const terbitRes = normalizeDateInput(getCellRaw(rawRow, mapping.tanggalTerbit));
    if (!terbitRes.valid && terbitRes.error) {
      errors.push(`Tanggal Terbit: ${terbitRes.error}`);
    }

    const berakhirRes = normalizeDateInput(getCellRaw(rawRow, mapping.tanggalBerakhir));
    if (!berakhirRes.valid && berakhirRes.error) {
      errors.push(`Tanggal Berakhir: ${berakhirRes.error}`);
    }

    const waktuRemarkRes = normalizeDateTimeInput(getCellRaw(rawRow, mapping.waktuRemark));
    if (!waktuRemarkRes.valid && waktuRemarkRes.error) {
      errors.push(`Waktu Remark: ${waktuRemarkRes.error}`);
    }

    const hasAnyContent = Boolean(
      distrik ||
        jenisSertifikat ||
        lokasiSertifikat ||
        nomorSertifikat ||
        kodeDasarHukum ||
        keteranganDasarHukum ||
        spesifikasi ||
        lembaga ||
        terbitRes.iso ||
        berakhirRes.iso ||
        keteranganRemark ||
        keterangan
    );

    if (!hasAnyContent) {
      errors.push('Baris tidak memiliki isi data pertanahan yang dapat diimpor.');
    }

    const certKey = (nomorSertifikat || '').trim().toLowerCase();
    let duplicateOfId: string | null = null;
    let duplicateOfLabel: string | null = null;
    let isIntraFileDuplicate = false;

    if (certKey) {
      const existingMatch = existingByCert.get(certKey);
      if (existingMatch) {
        duplicateOfId = existingMatch.landId || existingMatch.id || null;
        duplicateOfLabel = `${existingMatch.nomorSertifikat || '—'} (${existingMatch.distrik || 'Tanpa Distrik'})`;
        warnings.push(`Nomor Sertifikat sudah ada di database (${duplicateOfLabel}).`);
      }
      const prevRow = seenCertInFile.get(certKey);
      if (prevRow !== undefined) {
        isIntraFileDuplicate = true;
        warnings.push(`Duplikat Nomor Sertifikat dalam file (baris ${prevRow}).`);
      } else {
        seenCertInFile.set(certKey, rowIndex);
      }
    } else {
      warnings.push('Nomor Sertifikat kosong (data tetap dapat disimpan).');
    }

    if (!berakhirRes.iso) {
      warnings.push('Tanggal Berakhir kosong → Status otomatis: BELUM DITENTUKAN.');
    }

    const payload: LandRecordInput = {
      distrik,
      jenisSertifikat,
      lokasiSertifikat,
      nomorSertifikat,
      kodeDasarHukum,
      keteranganDasarHukum,
      spesifikasi,
      lembaga,
      tanggalTerbit: terbitRes.iso,
      tanggalBerakhir: berakhirRes.iso,
      keteranganRemark,
      waktuRemark: waktuRemarkRes.iso,
      keterangan,
    };

    const validity = evaluateLandValidity(
      payload.tanggalTerbit,
      payload.tanggalBerakhir,
      referenceDate
    );

    results.push({
      rowIndex,
      rawRow,
      payload,
      validity,
      isValid: errors.length === 0,
      errors,
      warnings,
      duplicateOfId,
      duplicateOfLabel,
      isIntraFileDuplicate,
    });
  });

  return results;
}

const TEMPLATE_HEADERS = [
  'Distrik',
  'Jenis Sertifikat',
  'Lokasi Sertifikat',
  'Nomor Sertifikat',
  'Kode Dasar Hukum',
  'Keterangan Dasar Hukum',
  'Spesifikasi',
  'Lembaga',
  'Tanggal Terbit',
  'Tanggal Berakhir',
  'Keterangan Remark',
  'Waktu Remark',
  'Keterangan',
];

const TEMPLATE_SAMPLE_ROWS = [
  [
    'UP Kapuas',
    'SHGB (Sertifikat Hak Guna Bangunan)',
    'Jl. Khatulistiwa KM 3, Kel. Siantan Hulu, Kec. Pontianak Utara',
    '14.01.05.02.3.00125',
    'SK-BPN-2010/045',
    'Keputusan Kepala Kanwil BPN Kalimantan Barat tentang Pemberian Hak Guna Bangunan',
    'Luas 15.420 m² - Area Pembangkit & Gardu Induk',
    'ATR/BPN Kota Pontianak',
    '2010-08-17',
    '2030-08-17',
    'Perlu verifikasi patok batas sisi utara',
    '2026-03-01 09:30',
    'Arsip fisik tersimpan di Lemari Legal A-02',
  ],
  [
    'ULPLTD Sei Raya',
    'SHP (Sertifikat Hak Pakai)',
    'Desa Sungai Raya, Kec. Sungai Raya, Kab. Kubu Raya',
    '14.12.01.03.4.00088',
    'SK-HP-1998/112',
    'Penetapan Aset Lahan Operasional Pembangkit Sungai Raya',
    'Luas 8.200 m² - Area PLTD Sei Raya',
    'ATR/BPN Kab. Kubu Raya',
    '1998-05-12',
    '',
    '',
    '',
    'Berlaku selama dipergunakan untuk kepentingan kelistrikan',
  ],
];

export function downloadLandExcelTemplate(): void {
  const aoa = [TEMPLATE_HEADERS, ...TEMPLATE_SAMPLE_ROWS];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 30 },
    { wch: 38 },
    { wch: 24 },
    { wch: 18 },
    { wch: 38 },
    { wch: 32 },
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 18 },
    { wch: 34 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Pertanahan');
  XLSX.writeFile(wb, 'Template_Import_Data_Pertanahan_UP_Kapuas.xlsx');
}

export function downloadLandCsvTemplate(): void {
  const csv = Papa.unparse({
    fields: TEMPLATE_HEADERS,
    data: TEMPLATE_SAMPLE_ROWS,
  });
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Template_Import_Data_Pertanahan_UP_Kapuas.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadLandImportErrorReport(
  failedRows: LandImportCommitResult['failedRows'],
  format: 'xlsx' | 'csv' = 'xlsx'
): void {
  const rows = failedRows.map((f) => ({
    'Baris Sumber': f.rowIndex,
    'Nomor Sertifikat': f.nomorSertifikat || '—',
    Distrik: f.distrik || '—',
    'Penyebab Gagal / Error': f.reason,
  }));
  const today = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const csv = Papa.unparse(rows);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Error_Import_Pertanahan_${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Error Log Import');
  XLSX.writeFile(wb, `Error_Import_Pertanahan_${today}.xlsx`);
}
