import { FileCategory } from '../lib/fileStorage';
import { LandDocumentCategory, LandExpiredStatus } from '../types';

export interface DefaultLandDistrictPreset {
  districtId: string;
  name: string;
  code: string;
  description: string;
  sortOrder: number;
}

export const DEFAULT_LAND_DISTRICTS: DefaultLandDistrictPreset[] = [
  {
    districtId: 'dist_up_kapuas',
    name: 'UP Kapuas',
    code: 'UPKS',
    description: 'Unit Pembangkitan Kapuas (Kantor Induk & Area Sekitar)',
    sortOrder: 1,
  },
  {
    districtId: 'dist_sei_raya',
    name: 'ULPLTD Sei Raya',
    code: 'ULSR',
    description: 'Unit Layanan Pusat Listrik Tenaga Diesel Sei Raya',
    sortOrder: 2,
  },
  {
    districtId: 'dist_siantan',
    name: 'ULPLTG/D Siantan',
    code: 'ULST',
    description: 'Unit Layanan Pusat Listrik Tenaga Gas/Diesel Siantan',
    sortOrder: 3,
  },
  {
    districtId: 'dist_ketapang',
    name: 'ULPLTD Ketapang',
    code: 'ULKP',
    description: 'Unit Layanan Pusat Listrik Tenaga Diesel Ketapang',
    sortOrder: 4,
  },
  {
    districtId: 'dist_sanggau',
    name: 'ULPLTD Sanggau',
    code: 'ULSG',
    description: 'Area Pembangkitan Wilayah Sanggau',
    sortOrder: 5,
  },
  {
    districtId: 'dist_sintang',
    name: 'ULPLTD Sintang',
    code: 'ULSN',
    description: 'Area Pembangkitan Wilayah Sintang',
    sortOrder: 6,
  },
];

export function makeDistrictIdFromName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return `dist_${slug || Date.now()}`;
}

export const LAND_CERTIFICATE_TYPES: string[] = [
  'SHGB (Sertifikat Hak Guna Bangunan)',
  'SHM (Sertifikat Hak Milik)',
  'SHP (Sertifikat Hak Pakai)',
  'HPL (Hak Pengelolaan)',
  'SKT / Surat Keterangan Tanah',
  'AJB (Akta Jual Beli)',
  'IPPKH / Pinjam Pakai',
  'Surat Pelepasan Hak (SPH)',
  'Girik / Letter C',
];

export interface LandStatusMeta {
  status: LandExpiredStatus;
  label: string;
  shortLabel: string;
  description: string;
  colorHex: string;
  badgeClass: string;
  dotClass: string;
  borderClass: string;
}

export const LAND_STATUS_ORDER: LandExpiredStatus[] = [
  'EXPIRED',
  'SEGERA BERAKHIR',
  'PERLU PERHATIAN',
  'AKAN BERAKHIR',
  'AKTIF',
  'BELUM DITENTUKAN',
];

export const LAND_STATUS_META: Record<LandExpiredStatus, LandStatusMeta> = {
  AKTIF: {
    status: 'AKTIF',
    label: 'AKTIF (> 180 Hari)',
    shortLabel: 'AKTIF',
    description: 'Masa berlaku sertifikat lebih dari 180 hari kalender.',
    colorHex: '#10B981',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
    borderClass: 'border-l-emerald-500',
  },
  'AKAN BERAKHIR': {
    status: 'AKAN BERAKHIR',
    label: 'AKAN BERAKHIR (91–180 Hari)',
    shortLabel: 'AKAN BERAKHIR',
    description: 'Masa berlaku tersisa antara 91 sampai 180 hari kalender.',
    colorHex: '#EAB308',
    badgeClass:
      'bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950/50 dark:text-yellow-300 dark:border-yellow-800/70',
    dotClass: 'bg-yellow-500',
    borderClass: 'border-l-yellow-500',
  },
  'PERLU PERHATIAN': {
    status: 'PERLU PERHATIAN',
    label: 'PERLU PERHATIAN (31–90 Hari)',
    shortLabel: 'PERLU PERHATIAN',
    description: 'Masa berlaku tersisa antara 31 sampai 90 hari kalender.',
    colorHex: '#F59E0B',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
    borderClass: 'border-l-amber-500',
  },
  'SEGERA BERAKHIR': {
    status: 'SEGERA BERAKHIR',
    label: 'SEGERA BERAKHIR (≤ 30 Hari)',
    shortLabel: 'SEGERA BERAKHIR',
    description: 'Masa berlaku tersisa 0 sampai 30 hari kalender.',
    colorHex: '#F97316',
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-300 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/70',
    dotClass: 'bg-orange-500',
    borderClass: 'border-l-orange-500',
  },
  EXPIRED: {
    status: 'EXPIRED',
    label: 'EXPIRED (Lewat Masa Berlaku)',
    shortLabel: 'EXPIRED',
    description: 'Tanggal berakhir sudah terlewati.',
    colorHex: '#EF4444',
    badgeClass:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/70',
    dotClass: 'bg-red-500',
    borderClass: 'border-l-red-500',
  },
  'BELUM DITENTUKAN': {
    status: 'BELUM DITENTUKAN',
    label: 'BELUM DITENTUKAN (Tanpa Tgl Berakhir)',
    shortLabel: 'BELUM DITENTUKAN',
    description: 'Sertifikat tidak memiliki tanggal berakhir (berlaku tetap / belum ditetapkan).',
    colorHex: '#0072BC',
    badgeClass:
      'bg-sky-50 text-[#0072BC] border-sky-200 dark:bg-[#0072BC]/20 dark:text-[#72C8F1] dark:border-[#0072BC]/40',
    dotClass: 'bg-[#0072BC]',
    borderClass: 'border-l-[#0072BC]',
  },
};

export interface LandDocumentCategoryMeta {
  category: LandDocumentCategory;
  storageCategory: FileCategory;
  label: string;
  description: string;
  accept: string;
}

export const LAND_DOCUMENT_CATEGORIES: LandDocumentCategoryMeta[] = [
  {
    category: 'sertifikat',
    storageCategory: 'land_cert',
    label: 'Dokumen Sertifikat',
    description: 'Scan / salinan resmi sertifikat tanah (PDF/Gambar)',
    accept: '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx',
  },
  {
    category: 'dasar_hukum',
    storageCategory: 'land_legal',
    label: 'Dokumen Dasar Hukum',
    description: 'SK, Akta, Perjanjian, atau regulasi dasar hukum kepemilikan',
    accept: '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx',
  },
  {
    category: 'pendukung',
    storageCategory: 'land_support',
    label: 'Dokumen Pendukung',
    description: 'Peta bidang, berita acara ukur, PBB, atau dokumen pendukung lain',
    accept: '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xlsx,.xls',
  },
  {
    category: 'foto_scan',
    storageCategory: 'land_scan',
    label: 'Foto / Scan Lokasi & Dokumen',
    description: 'Foto lokasi lahan, patok batas, atau hasil pindai lampiran',
    accept: '.jpg,.jpeg,.png,.webp,.pdf',
  },
];

export type LandImportFieldKey =
  | 'distrik'
  | 'jenisSertifikat'
  | 'lokasiSertifikat'
  | 'nomorSertifikat'
  | 'kodeDasarHukum'
  | 'keteranganDasarHukum'
  | 'spesifikasi'
  | 'lembaga'
  | 'tanggalTerbit'
  | 'tanggalBerakhir'
  | 'keteranganRemark'
  | 'waktuRemark'
  | 'keterangan';

export interface LandImportFieldSpec {
  key: LandImportFieldKey;
  label: string;
  type: 'text' | 'date' | 'datetime';
  synonyms: string[];
}

export const LAND_IMPORT_FIELDS: LandImportFieldSpec[] = [
  {
    key: 'distrik',
    label: 'Distrik',
    type: 'text',
    synonyms: ['distrik', 'unit', 'wilayah', 'area', 'unit layanan', 'district'],
  },
  {
    key: 'jenisSertifikat',
    label: 'Jenis Sertifikat',
    type: 'text',
    synonyms: ['jenis sertifikat', 'jenis', 'tipe sertifikat', 'hak atas tanah', 'hak'],
  },
  {
    key: 'lokasiSertifikat',
    label: 'Lokasi Sertifikat',
    type: 'text',
    synonyms: ['lokasi sertifikat', 'lokasi', 'alamat', 'letak tanah', 'letak'],
  },
  {
    key: 'nomorSertifikat',
    label: 'Nomor Sertifikat',
    type: 'text',
    synonyms: ['nomor sertifikat', 'no sertifikat', 'no. sertifikat', 'nomor', 'nib', 'no hak'],
  },
  {
    key: 'kodeDasarHukum',
    label: 'Kode Dasar Hukum',
    type: 'text',
    synonyms: ['kode dasar hukum', 'kode hukum', 'kode sk', 'no dasar hukum', 'kode'],
  },
  {
    key: 'keteranganDasarHukum',
    label: 'Keterangan Dasar Hukum',
    type: 'text',
    synonyms: ['keterangan dasar hukum', 'dasar hukum', 'uraian dasar hukum', 'riwayat perolehan'],
  },
  {
    key: 'spesifikasi',
    label: 'Spesifikasi',
    type: 'text',
    synonyms: ['spesifikasi', 'luas', 'luas tanah', 'ukuran', 'peruntukan', 'detail'],
  },
  {
    key: 'lembaga',
    label: 'Lembaga',
    type: 'text',
    synonyms: ['lembaga', 'instansi', 'penerbit', 'bpn', 'atr/bpn', 'kantor pertanahan'],
  },
  {
    key: 'tanggalTerbit',
    label: 'Tanggal Terbit',
    type: 'date',
    synonyms: ['tanggal terbit', 'tgl terbit', 'terbit', 'tgl sertifikat', 'tanggal sertifikat'],
  },
  {
    key: 'tanggalBerakhir',
    label: 'Tanggal Berakhir',
    type: 'date',
    synonyms: ['tanggal berakhir', 'tgl berakhir', 'berakhir', 'jatuh tempo', 'expired', 'masa berlaku'],
  },
  {
    key: 'keteranganRemark',
    label: 'Keterangan Remark',
    type: 'text',
    synonyms: ['keterangan remark', 'remark', 'catatan tindak lanjut', 'tindak lanjut'],
  },
  {
    key: 'waktuRemark',
    label: 'Waktu Remark',
    type: 'datetime',
    synonyms: ['waktu remark', 'tanggal remark', 'tgl remark', 'update remark'],
  },
  {
    key: 'keterangan',
    label: 'Keterangan',
    type: 'text',
    synonyms: ['keterangan', 'catatan', 'notes', 'uraian'],
  },
];
