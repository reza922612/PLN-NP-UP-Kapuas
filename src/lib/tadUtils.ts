import { MAX_UPLOAD_SIZE_BYTES, MAX_UPLOAD_SIZE_MB } from './fileStorage';
import {
  DEFAULT_TAD_VENDORS,
  TAD_EDUCATION_LEVELS,
  TAD_UNIT_LOCATIONS,
} from '../data/tadConstants';
import { TadCertificationItem, TadEmployee, TadVendorMaster } from '../types';

export interface TadEmployeeInput {
  nama?: string | null;
  nid?: string | null;
  jabatan?: string | null;
  unitKerja?: string | null;
  lokasiPembangkit?: string | null;
  atasanId?: string | null;
  atasanNama?: string | null;
  atasanJabatan?: string | null;
  perusahaan?: string | null;
  logoPerusahaanUrl?: string | null;
  agama?: string | null;
  alamatLengkap?: string | null;
  tempatLahir?: string | null;
  tanggalLahir?: string | null;
  tanggalMasukKerja?: string | null;
  nomorKtp?: string | null;
  nomorNpwp?: string | null;
  email?: string | null;
  pendidikanTerakhir?: string | null;
  fotoUrl?: string | null;
  riwayatSertifikasi?: TadCertificationItem[] | null;
}

export interface TadValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/svg+xml',
]);

const CERT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const CERT_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.svg']);

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx < 0) return '';
  return name.slice(idx).toLowerCase();
}

export function validateTadImageFile(file: File, label = 'Gambar'): string | null {
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return `Ukuran ${label} maksimal ${MAX_UPLOAD_SIZE_MB} MB.`;
  }
  const ext = getFileExtension(file.name);
  const mimeOk = file.type ? IMAGE_MIME_TYPES.has(file.type.toLowerCase()) : false;
  const extOk = IMAGE_EXTENSIONS.has(ext);
  if (!mimeOk && !extOk) {
    return `Format ${label} harus JPG, PNG, WEBP, atau SVG.`;
  }
  return null;
}

export function validateTadCertFile(file: File): string | null {
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return `Ukuran file sertifikat maksimal ${MAX_UPLOAD_SIZE_MB} MB.`;
  }
  const ext = getFileExtension(file.name);
  const mimeOk = file.type ? CERT_MIME_TYPES.has(file.type.toLowerCase()) : false;
  const extOk = CERT_EXTENSIONS.has(ext);
  if (!mimeOk && !extOk) {
    return 'Format file sertifikat harus PDF, JPG, PNG, WEBP, DOC, atau DOCX.';
  }
  return null;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 100% Optional form validation:
 * - Blank or partial payloads ALWAYS pass.
 * - Format validation ONLY runs when a field is explicitly non-empty.
 */
export function validateTadFormInput(input: TadEmployeeInput): TadValidationResult {
  const errors: Record<string, string> = {};

  const email = (input.email || '').trim();
  if (email.length > 0 && !SIMPLE_EMAIL_REGEX.test(email)) {
    errors.email = 'Format email tidak valid (kosongkan jika belum ada).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

function cleanOptionalText(val?: string | null, maxLen = 256): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export function sanitizeTadCertifications(
  items?: TadCertificationItem[] | null
): TadCertificationItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, 100)
    .map((item, idx) => ({
      certId: cleanOptionalText(item.certId, 128) || `cert_${Date.now()}_${idx}`,
      namaSertifikasi: cleanOptionalText(item.namaSertifikasi, 256),
      nomorSertifikat: cleanOptionalText(item.nomorSertifikat, 128),
      lembagaPenerbit: cleanOptionalText(item.lembagaPenerbit, 256),
      tanggalTerbit: cleanOptionalText(item.tanggalTerbit, 32),
      tanggalKedaluwarsa: cleanOptionalText(item.tanggalKedaluwarsa, 32),
      fileUrl: cleanOptionalText(item.fileUrl, 1024),
      fileName: cleanOptionalText(item.fileName, 256),
      keterangan: cleanOptionalText(item.keterangan, 512),
    }))
    .filter(
      (c) =>
        Boolean(c.namaSertifikasi) ||
        Boolean(c.nomorSertifikat) ||
        Boolean(c.lembagaPenerbit) ||
        Boolean(c.tanggalTerbit) ||
        Boolean(c.tanggalKedaluwarsa) ||
        Boolean(c.fileUrl) ||
        Boolean(c.keterangan)
    );
}

/**
 * Normalizes any TAD input (empty, partial, or full) into a safe Firestore document payload.
 * Never rejects missing or null fields.
 */
export function normalizeTadPayload(input: TadEmployeeInput) {
  return {
    nama: cleanOptionalText(input.nama, 256),
    nid: cleanOptionalText(input.nid, 64),
    jabatan: cleanOptionalText(input.jabatan, 256),
    unitKerja: cleanOptionalText(input.unitKerja, 128),
    lokasiPembangkit: cleanOptionalText(input.lokasiPembangkit, 128),
    atasanId: cleanOptionalText(input.atasanId, 128),
    atasanNama: cleanOptionalText(input.atasanNama, 256),
    atasanJabatan: cleanOptionalText(input.atasanJabatan, 256),
    perusahaan: cleanOptionalText(input.perusahaan, 256),
    logoPerusahaanUrl: cleanOptionalText(input.logoPerusahaanUrl, 1024),
    agama: cleanOptionalText(input.agama, 64),
    alamatLengkap: cleanOptionalText(input.alamatLengkap, 1000),
    tempatLahir: cleanOptionalText(input.tempatLahir, 128),
    tanggalLahir: cleanOptionalText(input.tanggalLahir, 32),
    tanggalMasukKerja: cleanOptionalText(input.tanggalMasukKerja, 32),
    nomorKtp: cleanOptionalText(input.nomorKtp, 64),
    nomorNpwp: cleanOptionalText(input.nomorNpwp, 64),
    email: cleanOptionalText(input.email, 256),
    pendidikanTerakhir: cleanOptionalText(input.pendidikanTerakhir, 64),
    fotoUrl: cleanOptionalText(input.fotoUrl, 1024),
    riwayatSertifikasi: sanitizeTadCertifications(input.riwayatSertifikasi),
  };
}

/**
 * Checks for duplicate NID only when NID is non-empty.
 * Records with blank/null NID are always allowed and identified via tadId.
 */
export function findDuplicateTadByNid(
  nid: string | null | undefined,
  records: TadEmployee[],
  excludeTadId?: string | null
): TadEmployee | null {
  const normalized = (nid || '').trim().toLowerCase();
  if (!normalized) return null;
  return (
    records.find((r) => {
      const recId = r.tadId || r.id;
      if (excludeTadId && recId === excludeTadId) return false;
      const recNid = (r.nid || '').trim().toLowerCase();
      return recNid.length > 0 && recNid === normalized;
    }) || null
  );
}

export function displayOrDash(value?: string | null): string {
  const trimmed = (value || '').trim();
  return trimmed.length > 0 ? trimmed : '—';
}

export function getTadDisplayLabel(record: Partial<TadEmployee>): string {
  const nama = (record.nama || '').trim();
  const nid = (record.nid || '').trim();
  const jabatan = (record.jabatan || '').trim();
  if (nama && nid) return `${nama} (${nid})`;
  if (nama) return nama;
  if (nid) return `NID ${nid}`;
  if (jabatan) return `TAD · ${jabatan}`;
  return `TAD #${(record.tadId || record.id || 'Baru').slice(-6).toUpperCase()}`;
}

export function formatTadDate(dateStr?: string | null): string {
  const raw = (dateStr || '').trim();
  if (!raw) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const dt = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function resolveTadLogoUrl(
  record: Partial<TadEmployee>,
  vendors: TadVendorMaster[]
): string | null {
  if (record.logoPerusahaanUrl && record.logoPerusahaanUrl.trim()) {
    return record.logoPerusahaanUrl.trim();
  }
  const company = (record.perusahaan || '').trim().toLowerCase();
  if (!company) return null;
  const vendor = vendors.find(
    (v) => v.namaPerusahaan.trim().toLowerCase() === company
  );
  return vendor?.logoUrl && vendor.logoUrl.trim() ? vendor.logoUrl.trim() : null;
}

export function getVendorAcronym(name?: string | null): string {
  const raw = (name || '').trim();
  if (!raw) return 'TAD';
  const preset = DEFAULT_TAD_VENDORS.find(
    (v) => v.namaPerusahaan.toLowerCase() === raw.toLowerCase()
  );
  if (preset) return preset.kodeVendor;
  const words = raw
    .replace(/^PT\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TAD';
  return words
    .slice(0, 4)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function computeTadDashboardStats(records: TadEmployee[], vendors: TadVendorMaster[]) {
  const totalTad = records.length;

  const byUnitMap = new Map<string, number>();
  TAD_UNIT_LOCATIONS.forEach((u) => byUnitMap.set(u.unit, 0));
  records.forEach((r) => {
    const key = (r.unitKerja || '').trim() || 'Belum Diisi';
    byUnitMap.set(key, (byUnitMap.get(key) || 0) + 1);
  });

  const byLocationMap = new Map<string, { location: string; unit: string; count: number }>();
  TAD_UNIT_LOCATIONS.forEach((cfg) => {
    cfg.locations.forEach((loc) => {
      byLocationMap.set(loc, { location: loc, unit: cfg.unit, count: 0 });
    });
  });
  records.forEach((r) => {
    const loc = (r.lokasiPembangkit || '').trim() || 'Belum Diisi';
    const unit = (r.unitKerja || '').trim() || 'Belum Diisi';
    const existing = byLocationMap.get(loc);
    if (existing) {
      existing.count += 1;
    } else {
      byLocationMap.set(loc, { location: loc, unit, count: 1 });
    }
  });

  const byVendorMap = new Map<string, number>();
  DEFAULT_TAD_VENDORS.forEach((v) => byVendorMap.set(v.namaPerusahaan, 0));
  vendors.forEach((v) => {
    if (!byVendorMap.has(v.namaPerusahaan)) byVendorMap.set(v.namaPerusahaan, 0);
  });
  records.forEach((r) => {
    const key = (r.perusahaan || '').trim() || 'Belum Diisi';
    byVendorMap.set(key, (byVendorMap.get(key) || 0) + 1);
  });

  const byJabatanMap = new Map<string, number>();
  records.forEach((r) => {
    const key = (r.jabatan || '').trim() || 'Belum Diisi';
    byJabatanMap.set(key, (byJabatanMap.get(key) || 0) + 1);
  });

  const byEducationMap = new Map<string, number>();
  TAD_EDUCATION_LEVELS.forEach((lvl) => byEducationMap.set(lvl, 0));
  records.forEach((r) => {
    const key = (r.pendidikanTerakhir || '').trim() || 'Belum Diisi';
    byEducationMap.set(key, (byEducationMap.get(key) || 0) + 1);
  });

  const totalCertifications = records.reduce(
    (sum, r) => sum + (r.riwayatSertifikasi?.length || 0),
    0
  );

  const unitCounts = Array.from(byUnitMap.entries()).map(([name, count]) => ({
    name,
    count,
  }));

  const locationCounts = Array.from(byLocationMap.values());

  const vendorCounts = Array.from(byVendorMap.entries()).map(([name, count]) => ({
    name,
    shortName: getVendorAcronym(name),
    count,
  }));

  const jabatanCounts = Array.from(byJabatanMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const educationCounts = Array.from(byEducationMap.entries())
    .map(([name, count]) => ({ name, count }))
    .filter((item) => item.count > 0);

  return {
    totalTad,
    totalCertifications,
    activeUnitCount: unitCounts.filter((u) => u.name !== 'Belum Diisi' && u.count > 0).length,
    activeVendorCount: vendorCounts.filter((v) => v.name !== 'Belum Diisi' && v.count > 0).length,
    unitCounts,
    locationCounts,
    vendorCounts,
    jabatanCounts,
    educationCounts,
  };
}
