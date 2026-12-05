import { LAND_STATUS_META, LAND_STATUS_ORDER } from '../data/landConstants';
import {
  LandDistrict,
  LandDocumentCategory,
  LandDocumentItem,
  LandExpiredStatus,
  LandRecord,
} from '../types';

export interface LandRecordInput {
  distrik?: string | null;
  jenisSertifikat?: string | null;
  lokasiSertifikat?: string | null;
  nomorSertifikat?: string | null;
  kodeDasarHukum?: string | null;
  keteranganDasarHukum?: string | null;
  spesifikasi?: string | null;
  lembaga?: string | null;
  tanggalTerbit?: string | null;
  tanggalBerakhir?: string | null;
  keteranganRemark?: string | null;
  waktuRemark?: string | null;
  keterangan?: string | null;
  dokumenSertifikatUrl?: string | null;
  dokumenSertifikatName?: string | null;
  dokumenDasarHukumUrl?: string | null;
  dokumenDasarHukumName?: string | null;
  dokumenPendukungUrl?: string | null;
  dokumenPendukungName?: string | null;
  fotoScanUrl?: string | null;
  fotoScanName?: string | null;
  tanggalInputData?: string | null;
}

export interface NormalizedDateResult {
  iso: string | null;
  valid: boolean;
  raw: string;
  error?: string;
}

export interface LandValidityEvaluation {
  status: LandExpiredStatus;
  daysRemaining: number | null;
  remainingLabel: string;
  durationLabel: string;
  isExpired: boolean;
  isExpiringWithin30: boolean;
  isExpiringWithin90: boolean;
  isExpiringWithin180: boolean;
  hasNoExpiry: boolean;
}

const MS_PER_DAY = 86_400_000;

function toLocalMidnight(year: number, month: number, day: number): Date | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2200 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const dt = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

function formatDateToIso(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoLocal(referenceDate: Date = new Date()): string {
  return formatDateToIso(
    new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  );
}

/**
 * Parses string or Excel serial number into canonical local midnight Date.
 * Supports:
 * - YYYY-MM-DD, YYYY/MM/DD
 * - DD/MM/YYYY, DD-MM-YYYY
 * - ISO datetime strings (YYYY-MM-DDTHH:mm...)
 * - Excel numeric serials (e.g. 46000)
 */
export function parseLandDate(val: unknown): Date | null {
  if (val === null || val === undefined || val === '') return null;

  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    return toLocalMidnight(val.getFullYear(), val.getMonth() + 1, val.getDate());
  }

  if (typeof val === 'number' && Number.isFinite(val)) {
    // Excel epoch (1899-12-30 UTC handles Lotus 1900 leap-year bug)
    if (val < 1 || val > 2958465) return null;
    const utcMs = Math.round((val - 25569) * MS_PER_DAY);
    const utcDate = new Date(utcMs);
    return toLocalMidnight(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth() + 1,
      utcDate.getUTCDate()
    );
  }

  const raw = String(val).trim();
  if (!raw || raw === '-' || raw === '—') return null;

  // Numeric string representing Excel serial
  if (/^\d{4,6}(\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial >= 1000 && serial <= 2958465) {
      return parseLandDate(serial);
    }
  }

  // ISO date or YYYY/MM/DD or YYYY-MM-DDTHH:mm...
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(raw);
  if (isoMatch) {
    return toLocalMidnight(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Indonesian / European DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s.*)?$/.exec(raw);
  if (dmyMatch) {
    return toLocalMidnight(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  // Named Indonesian/English months e.g. "12 Jan 2026" or "12 Januari 2026"
  const MONTH_MAP: Record<string, number> = {
    jan: 1,
    januari: 1,
    january: 1,
    feb: 2,
    februari: 2,
    february: 2,
    mar: 3,
    maret: 3,
    march: 3,
    apr: 4,
    april: 4,
    mei: 5,
    may: 5,
    jun: 6,
    juni: 6,
    june: 6,
    jul: 7,
    juli: 7,
    july: 7,
    agu: 8,
    agustus: 8,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    september: 9,
    okt: 10,
    oktober: 10,
    oct: 10,
    october: 10,
    nov: 11,
    november: 11,
    des: 12,
    desember: 12,
    dec: 12,
    december: 12,
  };
  const namedMatch = /^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/.exec(raw);
  if (namedMatch) {
    const m = MONTH_MAP[namedMatch[2].toLowerCase()];
    if (m) {
      return toLocalMidnight(Number(namedMatch[3]), m, Number(namedMatch[1]));
    }
  }

  return null;
}

export function normalizeDateInput(raw: unknown): NormalizedDateResult {
  const str = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!str || str === '-' || str === '—') {
    return { iso: null, valid: true, raw: str };
  }
  const parsed = parseLandDate(raw);
  if (!parsed) {
    return {
      iso: null,
      valid: false,
      raw: str,
      error: `Format tanggal tidak valid: "${str}" (gunakan YYYY-MM-DD atau DD/MM/YYYY)`,
    };
  }
  return {
    iso: formatDateToIso(parsed),
    valid: true,
    raw: str,
  };
}

export function normalizeDateTimeInput(raw: unknown): NormalizedDateResult {
  const str = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!str || str === '-' || str === '—') {
    return { iso: null, valid: true, raw: str };
  }
  const dtTimeMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T\s](\d{1,2}):(\d{2})/.exec(str);
  if (dtTimeMatch) {
    const dt = toLocalMidnight(
      Number(dtTimeMatch[1]),
      Number(dtTimeMatch[2]),
      Number(dtTimeMatch[3])
    );
    const hh = Number(dtTimeMatch[4]);
    const mm = Number(dtTimeMatch[5]);
    if (dt && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return {
        iso: `${formatDateToIso(dt)}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        valid: true,
        raw: str,
      };
    }
  }
  const dmyTimeMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})\s+(\d{1,2}):(\d{2})/.exec(str);
  if (dmyTimeMatch) {
    const dt = toLocalMidnight(
      Number(dmyTimeMatch[3]),
      Number(dmyTimeMatch[2]),
      Number(dmyTimeMatch[1])
    );
    const hh = Number(dmyTimeMatch[4]);
    const mm = Number(dmyTimeMatch[5]);
    if (dt && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return {
        iso: `${formatDateToIso(dt)}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        valid: true,
        raw: str,
      };
    }
  }
  return normalizeDateInput(raw);
}

function formatDayDurationHuman(totalDays: number): string {
  const abs = Math.abs(totalDays);
  if (abs === 0) return '0 hari';
  const years = Math.floor(abs / 365);
  const remAfterYears = abs % 365;
  const months = Math.floor(remAfterYears / 30);
  const days = remAfterYears % 30;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} thn`);
  if (months > 0) parts.push(`${months} bln`);
  if (days > 0 && years === 0) parts.push(`${days} hr`);
  return parts.join(' ') || `${abs} hari`;
}

/**
 * Automatic expiration status engine (never persisted/hardcoded, never mutates dates).
 */
export function evaluateLandValidity(
  tanggalTerbit?: string | null,
  tanggalBerakhir?: string | null,
  referenceDate: Date = new Date()
): LandValidityEvaluation {
  const startDt = parseLandDate(tanggalTerbit);
  const endDt = parseLandDate(tanggalBerakhir);

  let durationLabel = '—';
  if (startDt && endDt && endDt.getTime() >= startDt.getTime()) {
    const totalDays = Math.round((endDt.getTime() - startDt.getTime()) / MS_PER_DAY);
    durationLabel = `${formatDayDurationHuman(totalDays)} (${totalDays.toLocaleString('id-ID')} hr)`;
  } else if (startDt && !endDt) {
    durationLabel = 'Berlaku Tetap / Tanpa Batas';
  }

  if (!endDt) {
    return {
      status: 'BELUM DITENTUKAN',
      daysRemaining: null,
      remainingLabel: 'Tanpa Tanggal Berakhir',
      durationLabel,
      isExpired: false,
      isExpiringWithin30: false,
      isExpiringWithin90: false,
      isExpiringWithin180: false,
      hasNoExpiry: true,
    };
  }

  const todayDt = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );
  const daysRemaining = Math.round((endDt.getTime() - todayDt.getTime()) / MS_PER_DAY);

  let status: LandExpiredStatus = 'AKTIF';
  if (daysRemaining < 0) {
    status = 'EXPIRED';
  } else if (daysRemaining <= 30) {
    status = 'SEGERA BERAKHIR';
  } else if (daysRemaining <= 90) {
    status = 'PERLU PERHATIAN';
  } else if (daysRemaining <= 180) {
    status = 'AKAN BERAKHIR';
  }

  let remainingLabel = '';
  if (daysRemaining < 0) {
    remainingLabel = `Lewat ${Math.abs(daysRemaining).toLocaleString('id-ID')} hari (${formatDayDurationHuman(daysRemaining)})`;
  } else if (daysRemaining === 0) {
    remainingLabel = 'Berakhir hari ini (0 hari)';
  } else {
    remainingLabel = `${daysRemaining.toLocaleString('id-ID')} hari lagi (${formatDayDurationHuman(daysRemaining)})`;
  }

  return {
    status,
    daysRemaining,
    remainingLabel,
    durationLabel,
    isExpired: daysRemaining < 0,
    isExpiringWithin30: daysRemaining >= 0 && daysRemaining <= 30,
    isExpiringWithin90: daysRemaining >= 0 && daysRemaining <= 90,
    isExpiringWithin180: daysRemaining >= 0 && daysRemaining <= 180,
    hasNoExpiry: false,
  };
}

export function cleanOptionalLandText(val?: string | null, maxLen = 2000): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export function normalizeLandPayload(input: LandRecordInput) {
  const terbit = normalizeDateInput(input.tanggalTerbit);
  const berakhir = normalizeDateInput(input.tanggalBerakhir);
  const remarkTime = normalizeDateTimeInput(input.waktuRemark);

  return {
    distrik: cleanOptionalLandText(input.distrik, 128),
    jenisSertifikat: cleanOptionalLandText(input.jenisSertifikat, 128),
    lokasiSertifikat: cleanOptionalLandText(input.lokasiSertifikat, 512),
    nomorSertifikat: cleanOptionalLandText(input.nomorSertifikat, 128),
    kodeDasarHukum: cleanOptionalLandText(input.kodeDasarHukum, 128),
    keteranganDasarHukum: cleanOptionalLandText(input.keteranganDasarHukum, 2000),
    spesifikasi: cleanOptionalLandText(input.spesifikasi, 2000),
    lembaga: cleanOptionalLandText(input.lembaga, 256),
    tanggalTerbit: terbit.valid ? terbit.iso : cleanOptionalLandText(input.tanggalTerbit, 32),
    tanggalBerakhir: berakhir.valid ? berakhir.iso : cleanOptionalLandText(input.tanggalBerakhir, 32),
    keteranganRemark: cleanOptionalLandText(input.keteranganRemark, 2000),
    waktuRemark: remarkTime.valid ? remarkTime.iso : cleanOptionalLandText(input.waktuRemark, 64),
    keterangan: cleanOptionalLandText(input.keterangan, 2000),
    dokumenSertifikatUrl: cleanOptionalLandText(input.dokumenSertifikatUrl, 1024),
    dokumenSertifikatName: cleanOptionalLandText(input.dokumenSertifikatName, 256),
    dokumenDasarHukumUrl: cleanOptionalLandText(input.dokumenDasarHukumUrl, 1024),
    dokumenDasarHukumName: cleanOptionalLandText(input.dokumenDasarHukumName, 256),
    dokumenPendukungUrl: cleanOptionalLandText(input.dokumenPendukungUrl, 1024),
    dokumenPendukungName: cleanOptionalLandText(input.dokumenPendukungName, 256),
    fotoScanUrl: cleanOptionalLandText(input.fotoScanUrl, 1024),
    fotoScanName: cleanOptionalLandText(input.fotoScanName, 256),
    tanggalInputData: cleanOptionalLandText(input.tanggalInputData, 64),
  };
}

export function buildUpdatedDocumentHistory(params: {
  existingHistory?: LandDocumentItem[] | null;
  previousRecord?: Partial<LandRecord> | null;
  nextPayload: ReturnType<typeof normalizeLandPayload>;
  actorUid: string;
  actorName: string;
  uploadedAt?: string;
}): LandDocumentItem[] {
  const history: LandDocumentItem[] = Array.isArray(params.existingHistory)
    ? [...params.existingHistory]
    : [];
  const nowIso = params.uploadedAt || new Date().toISOString();

  const candidates: {
    category: LandDocumentCategory;
    prevUrl?: string | null;
    nextUrl?: string | null;
    nextName?: string | null;
    fallbackLabel: string;
  }[] = [
    {
      category: 'sertifikat',
      prevUrl: params.previousRecord?.dokumenSertifikatUrl,
      nextUrl: params.nextPayload.dokumenSertifikatUrl,
      nextName: params.nextPayload.dokumenSertifikatName,
      fallbackLabel: 'Dokumen Sertifikat',
    },
    {
      category: 'dasar_hukum',
      prevUrl: params.previousRecord?.dokumenDasarHukumUrl,
      nextUrl: params.nextPayload.dokumenDasarHukumUrl,
      nextName: params.nextPayload.dokumenDasarHukumName,
      fallbackLabel: 'Dokumen Dasar Hukum',
    },
    {
      category: 'pendukung',
      prevUrl: params.previousRecord?.dokumenPendukungUrl,
      nextUrl: params.nextPayload.dokumenPendukungUrl,
      nextName: params.nextPayload.dokumenPendukungName,
      fallbackLabel: 'Dokumen Pendukung',
    },
    {
      category: 'foto_scan',
      prevUrl: params.previousRecord?.fotoScanUrl,
      nextUrl: params.nextPayload.fotoScanUrl,
      nextName: params.nextPayload.fotoScanName,
      fallbackLabel: 'Foto / Scan Dokumen',
    },
  ];

  candidates.forEach((c, idx) => {
    const nextUrl = (c.nextUrl || '').trim();
    const prevUrl = (c.prevUrl || '').trim();
    if (!nextUrl || nextUrl === prevUrl) return;
    const alreadyRecorded = history.some(
      (h) => h.category === c.category && h.fileUrl === nextUrl
    );
    if (alreadyRecorded) return;
    history.push({
      docId: `doc_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      category: c.category,
      fileName: (c.nextName || c.fallbackLabel).slice(0, 256),
      fileUrl: nextUrl.slice(0, 1024),
      fileSize: null,
      mimeType: null,
      uploadedAt: nowIso,
      uploadedByUid: params.actorUid,
      uploadedByName: params.actorName.slice(0, 256),
    });
  });

  // Firestore security rule cap is 100 entries; keep earliest + most recent safely within 100
  return history.slice(-100);
}

export function findDuplicateLandByCertNo(
  nomorSertifikat: string | null | undefined,
  records: LandRecord[],
  excludeLandId?: string | null
): LandRecord | null {
  const normalized = (nomorSertifikat || '').trim().toLowerCase();
  if (!normalized) return null;
  return (
    records.find((r) => {
      const recId = r.landId || r.id;
      if (excludeLandId && recId === excludeLandId) return false;
      const recNo = (r.nomorSertifikat || '').trim().toLowerCase();
      return recNo.length > 0 && recNo === normalized;
    }) || null
  );
}

export function getLandDisplayLabel(record: Partial<LandRecord>): string {
  const no = (record.nomorSertifikat || '').trim();
  const lokasi = (record.lokasiSertifikat || '').trim();
  const distrik = (record.distrik || '').trim();
  if (no && distrik) return `${no} · ${distrik}`;
  if (no) return no;
  if (lokasi) return lokasi.slice(0, 80);
  if (distrik) return `Data Lahan · ${distrik}`;
  return `Pertanahan #${(record.landId || record.id || 'Baru').slice(-6).toUpperCase()}`;
}

export function formatLandDate(dateStr?: string | null): string {
  const raw = (dateStr || '').trim();
  if (!raw) return '—';
  const dt = parseLandDate(raw);
  if (!dt) return raw;
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatLandDateTime(dateStr?: string | null): string {
  const raw = (dateStr || '').trim();
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return formatLandDate(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatLandDate(raw);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function displayLandOrDash(val?: string | null): string {
  const trimmed = (val || '').trim();
  return trimmed || '—';
}

export interface EvaluatedLandRecord {
  record: LandRecord;
  validity: LandValidityEvaluation;
  hasRemark: boolean;
  hasCertificateNo: boolean;
}

export interface LandDashboardStats {
  totalData: number;
  totalSertifikat: number;
  aktifCount: number;
  akanBerakhir180Count: number;
  akanBerakhir91to180Count: number;
  perluPerhatian31to90Count: number;
  segeraBerakhir30Count: number;
  expiredCount: number;
  tanpaTanggalBerakhirCount: number;
  remarkCount: number;
  byDistrict: { name: string; count: number; expired: number; warning: number }[];
  byJenis: { name: string; count: number }[];
  byStatus: {
    status: LandExpiredStatus;
    label: string;
    count: number;
    colorHex: string;
  }[];
  expiringSoonList: EvaluatedLandRecord[];
  expiredList: EvaluatedLandRecord[];
}

export function evaluateLandRecords(
  records: LandRecord[],
  referenceDate: Date = new Date()
): EvaluatedLandRecord[] {
  return records.map((record) => ({
    record,
    validity: evaluateLandValidity(record.tanggalTerbit, record.tanggalBerakhir, referenceDate),
    hasRemark: Boolean((record.keteranganRemark || '').trim()),
    hasCertificateNo: Boolean((record.nomorSertifikat || '').trim()),
  }));
}

export function computeLandDashboardStats(
  records: LandRecord[],
  districts: LandDistrict[],
  referenceDate: Date = new Date()
): LandDashboardStats {
  const evaluated = evaluateLandRecords(records, referenceDate);

  const statusCountMap = new Map<LandExpiredStatus, number>();
  LAND_STATUS_ORDER.forEach((s) => statusCountMap.set(s, 0));

  const districtMap = new Map<string, { name: string; count: number; expired: number; warning: number }>();
  districts.forEach((d) => {
    districtMap.set(d.name, { name: d.name, count: 0, expired: 0, warning: 0 });
  });

  const jenisMap = new Map<string, number>();

  let totalSertifikat = 0;
  let remarkCount = 0;
  let akanBerakhir180Count = 0;

  evaluated.forEach((item) => {
    const { record, validity, hasRemark, hasCertificateNo } = item;
    if (hasCertificateNo || (record.jenisSertifikat || '').trim()) {
      totalSertifikat += 1;
    }
    if (hasRemark) remarkCount += 1;
    if (validity.isExpiringWithin180) akanBerakhir180Count += 1;

    statusCountMap.set(validity.status, (statusCountMap.get(validity.status) || 0) + 1);

    const distKey = (record.distrik || '').trim() || 'Belum Diisi';
    const dEntry = districtMap.get(distKey) || { name: distKey, count: 0, expired: 0, warning: 0 };
    dEntry.count += 1;
    if (validity.isExpired) dEntry.expired += 1;
    if (validity.isExpiringWithin180) dEntry.warning += 1;
    districtMap.set(distKey, dEntry);

    const jenisKey = (record.jenisSertifikat || '').trim() || 'Belum Diisi';
    jenisMap.set(jenisKey, (jenisMap.get(jenisKey) || 0) + 1);
  });

  const expiringSoonList = evaluated
    .filter((item) => item.validity.isExpiringWithin180)
    .sort((a, b) => (a.validity.daysRemaining ?? 999999) - (b.validity.daysRemaining ?? 999999));

  const expiredList = evaluated
    .filter((item) => item.validity.isExpired)
    .sort((a, b) => (a.validity.daysRemaining ?? 0) - (b.validity.daysRemaining ?? 0));

  return {
    totalData: records.length,
    totalSertifikat,
    aktifCount: statusCountMap.get('AKTIF') || 0,
    akanBerakhir180Count,
    akanBerakhir91to180Count: statusCountMap.get('AKAN BERAKHIR') || 0,
    perluPerhatian31to90Count: statusCountMap.get('PERLU PERHATIAN') || 0,
    segeraBerakhir30Count: statusCountMap.get('SEGERA BERAKHIR') || 0,
    expiredCount: statusCountMap.get('EXPIRED') || 0,
    tanpaTanggalBerakhirCount: statusCountMap.get('BELUM DITENTUKAN') || 0,
    remarkCount,
    byDistrict: Array.from(districtMap.values()).filter((d) => d.count > 0 || d.name !== 'Belum Diisi'),
    byJenis: Array.from(jenisMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    byStatus: LAND_STATUS_ORDER.map((status) => ({
      status,
      label: LAND_STATUS_META[status].shortLabel,
      count: statusCountMap.get(status) || 0,
      colorHex: LAND_STATUS_META[status].colorHex,
    })),
    expiringSoonList,
    expiredList,
  };
}
