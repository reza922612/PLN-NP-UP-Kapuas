import { TadEducationLevel, TadReligion, TadUnitName, TadVendorName } from '../types';

export interface TadUnitLocationConfig {
  unit: TadUnitName;
  shortLabel: string;
  locations: string[];
}

export const TAD_UNIT_LOCATIONS: TadUnitLocationConfig[] = [
  {
    unit: 'UP Kapuas',
    shortLabel: 'UP Kapuas',
    locations: ['UP Kapuas'],
  },
  {
    unit: 'ULPLTD Sei Raya',
    shortLabel: 'Sei Raya',
    locations: ['PLTD Sei Raya', 'PLTD Sei Wie'],
  },
  {
    unit: 'ULPLTG/D Siantan',
    shortLabel: 'Siantan',
    locations: ['PLTG/D Siantan'],
  },
  {
    unit: 'ULPLTD Ketapang',
    shortLabel: 'Ketapang',
    locations: ['PLTD Sukaharja'],
  },
  {
    unit: 'ULPLTD Sanggau dan Sintang',
    shortLabel: 'Sanggau & Sintang',
    locations: ['PLTD Menyurai', 'PLTD Sawai Lama', 'PLTD Sawai Baru'],
  },
];

export const TAD_UNIT_OPTIONS: TadUnitName[] = TAD_UNIT_LOCATIONS.map((u) => u.unit);

export function getLocationsForTadUnit(unit?: string | null): string[] {
  if (!unit) return [];
  const found = TAD_UNIT_LOCATIONS.find((u) => u.unit === unit);
  return found ? found.locations : [];
}

export function getAllTadLocations(): string[] {
  const seen = new Set<string>();
  const all: string[] = [];
  TAD_UNIT_LOCATIONS.forEach((cfg) => {
    cfg.locations.forEach((loc) => {
      if (!seen.has(loc)) {
        seen.add(loc);
        all.push(loc);
      }
    });
  });
  return all;
}

export function isLocationValidForTadUnit(
  unit?: string | null,
  location?: string | null
): boolean {
  if (!location || !location.trim()) return true;
  if (!unit || !unit.trim()) return true;
  const allowed = getLocationsForTadUnit(unit);
  if (allowed.length === 0) return true;
  return allowed.includes(location.trim());
}

export interface DefaultTadVendorConfig {
  vendorId: string;
  namaPerusahaan: TadVendorName;
  kodeVendor: string;
  accentColor: string;
}

export const DEFAULT_TAD_VENDORS: DefaultTadVendorConfig[] = [
  {
    vendorId: 'pt-pln-paguntaka-cahaya-nusantara',
    namaPerusahaan: 'PT PLN Paguntaka Cahaya Nusantara',
    kodeVendor: 'PCN',
    accentColor: '#0072BC',
  },
  {
    vendorId: 'pt-mitra-karya-prima',
    namaPerusahaan: 'PT Mitra Karya Prima',
    kodeVendor: 'MKP',
    accentColor: '#0EA5E9',
  },
  {
    vendorId: 'pt-sinar-timur-utama-raya',
    namaPerusahaan: 'PT Sinar Timur Utama Raya',
    kodeVendor: 'STUR',
    accentColor: '#F59E0B',
  },
  {
    vendorId: 'pt-cipta-jasa-selaras',
    namaPerusahaan: 'PT Cipta Jasa Selaras',
    kodeVendor: 'CJS',
    accentColor: '#10B981',
  },
];

export const TAD_VENDOR_NAMES: TadVendorName[] = DEFAULT_TAD_VENDORS.map(
  (v) => v.namaPerusahaan
);

export function makeVendorIdFromName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `vendor_${Date.now()}`;
}

export const TAD_RELIGIONS: TadReligion[] = [
  'Islam',
  'Kristen',
  'Katolik',
  'Hindu',
  'Buddha',
  'Konghucu',
  'Lainnya',
];

export const TAD_EDUCATION_LEVELS: TadEducationLevel[] = [
  'SD',
  'SMP',
  'SMA / SMK',
  'D1',
  'D2',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
  'Lainnya',
];
