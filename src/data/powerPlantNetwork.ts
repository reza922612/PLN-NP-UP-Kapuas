import { PowerPlantNode, PowerPlantSystem, PowerPlantType } from '../types';

export const POWER_SYSTEM_OPTIONS: PowerPlantSystem[] = [
  'Sistem Khatulistiwa',
  'Sistem Ketapang',
  'Sistem Putussibau',
];

export const UNIT_LAYANAN_OPTIONS = [
  'ULPLTD Sei Raya',
  'ULPLTG/D Siantan',
  'ULPLTD Ketapang',
  'ULPLTD Sanggau dan Sintang',
] as const;

export const PLANT_TYPE_OPTIONS: PowerPlantType[] = ['PLTD', 'PLTG'];

export const SYSTEM_VISUAL_META: Record<
  string,
  {
    label: string;
    shortLabel: string;
    strokeColor: string;
    glowColor: string;
    badgeBg: string;
    badgeText: string;
    labelAnchor: [number, number];
  }
> = {
  'Sistem Khatulistiwa': {
    label: 'SISTEM KHATULISTIWA',
    shortLabel: 'Khatulistiwa',
    strokeColor: '#0072BC',
    glowColor: 'rgba(0, 114, 188, 0.35)',
    badgeBg: 'bg-[#0072BC] text-white',
    badgeText: 'text-[#0072BC] dark:text-[#72C8F1]',
    labelAnchor: [0.58, 110.22],
  },
  'Sistem Ketapang': {
    label: 'SISTEM KETAPANG',
    shortLabel: 'Ketapang',
    strokeColor: '#EAB308',
    glowColor: 'rgba(249, 212, 35, 0.42)',
    badgeBg: 'bg-[#F9D423] text-[#173B65]',
    badgeText: 'text-amber-600 dark:text-[#F9D423]',
    labelAnchor: [-1.45, 110.25],
  },
  'Sistem Putussibau': {
    label: 'SISTEM PUTUSSIBAU',
    shortLabel: 'Putussibau',
    strokeColor: '#0EA5E9',
    glowColor: 'rgba(114, 200, 241, 0.45)',
    badgeBg: 'bg-[#0EA5E9] text-white',
    badgeText: 'text-sky-600 dark:text-[#72C8F1]',
    labelAnchor: [1.28, 112.92],
  },
};

export const getSystemVisualMeta = (systemName: string) => {
  return (
    SYSTEM_VISUAL_META[systemName] || {
      label: systemName.toUpperCase(),
      shortLabel: systemName,
      strokeColor: '#0072BC',
      glowColor: 'rgba(0, 114, 188, 0.3)',
      badgeBg: 'bg-[#0072BC] text-white',
      badgeText: 'text-[#0072BC] dark:text-[#72C8F1]',
      labelAnchor: [0.1, 110.5] as [number, number],
    }
  );
};

// Sumber data resmi UP Kapuas (8 lokasi pembangkit pada 3 sistem kelistrikan Kalimantan Barat)
export const INITIAL_POWER_PLANTS: PowerPlantNode[] = [
  {
    id: 'pltd_sei_raya',
    plantId: 'pltd_sei_raya',
    namaPembangkit: 'PLTD Sei Raya',
    unitLayanan: 'ULPLTD Sei Raya',
    sistemKelistrikan: 'Sistem Khatulistiwa',
    jenisPembangkit: 'PLTD',
    dmnKw: 24600,
    bebanPuncakKw: 11622,
    alamat:
      'Jl. Adi Sucipto KM. 7,3, Sungai Raya, Kec. Sungai Raya, Kabupaten Kubu Raya, Kalimantan Barat 78234',
    latitude: -0.07255340617543421,
    longitude: 109.3798477556074,
    showOnLanding: true,
    sortOrder: 1,
  },
  {
    id: 'pltd_sei_wie',
    plantId: 'pltd_sei_wie',
    namaPembangkit: 'PLTD Sei Wie',
    unitLayanan: 'ULPLTD Sei Raya',
    sistemKelistrikan: 'Sistem Khatulistiwa',
    jenisPembangkit: 'PLTD',
    dmnKw: 6000,
    bebanPuncakKw: 6000,
    alamat:
      'Jl. Bambang Ismoyo Sungai Wie, Singkawang Tengah, Singkawang City, West Kalimantan 79113',
    latitude: 0.9255978695755582,
    longitude: 108.98730732674173,
    showOnLanding: true,
    sortOrder: 2,
  },
  {
    id: 'pltd_siantan',
    plantId: 'pltd_siantan',
    namaPembangkit: 'PLTD Siantan',
    unitLayanan: 'ULPLTG/D Siantan',
    sistemKelistrikan: 'Sistem Khatulistiwa',
    jenisPembangkit: 'PLTD',
    dmnKw: 26000,
    bebanPuncakKw: 14373,
    alamat:
      'Jl. Khatulistiwa No.99, Siantan Hilir, Kec. Pontianak Utara, Kota Pontianak, Kalimantan Barat 78244',
    latitude: -0.00238735157731692,
    longitude: 109.3275185938179,
    showOnLanding: true,
    sortOrder: 3,
  },
  {
    id: 'pltg_siantan',
    plantId: 'pltg_siantan',
    namaPembangkit: 'PLTG Siantan',
    unitLayanan: 'ULPLTG/D Siantan',
    sistemKelistrikan: 'Sistem Khatulistiwa',
    jenisPembangkit: 'PLTG',
    dmnKw: 30000,
    bebanPuncakKw: 21205,
    alamat:
      'Jl. Khatulistiwa No.99, Siantan Hilir, Kec. Pontianak Utara, Kota Pontianak, Kalimantan Barat 78244',
    latitude: -0.0006731878224554269,
    longitude: 109.32781550974016,
    showOnLanding: true,
    sortOrder: 4,
  },
  {
    id: 'pltd_menyurai',
    plantId: 'pltd_menyurai',
    namaPembangkit: 'PLTD Menyurai',
    unitLayanan: 'ULPLTD Sanggau dan Sintang',
    sistemKelistrikan: 'Sistem Khatulistiwa',
    jenisPembangkit: 'PLTD',
    dmnKw: 5100,
    bebanPuncakKw: 5100,
    alamat:
      'Jl. Teluk Menyurai 3GP6+68X, Tanjung Puri, Sintang, Sintang Regency, West Kalimantan 78615',
    latitude: 0.08559691161320127,
    longitude: 111.51095829391924,
    showOnLanding: true,
    sortOrder: 5,
  },
  {
    id: 'pltd_sukaharja',
    plantId: 'pltd_sukaharja',
    namaPembangkit: 'PLTD Sukaharja',
    unitLayanan: 'ULPLTD Ketapang',
    sistemKelistrikan: 'Sistem Ketapang',
    jenisPembangkit: 'PLTD',
    dmnKw: 14600,
    bebanPuncakKw: 14600,
    alamat:
      'Jl. Brigjend Katamso 5XXG+8MP, Sukaharja, Delta Pawan, Ketapang Regency, West Kalimantan 78813',
    latitude: -1.8017386628976488,
    longitude: 109.97739474233708,
    showOnLanding: true,
    sortOrder: 6,
  },
  {
    id: 'pltd_sawai_lama',
    plantId: 'pltd_sawai_lama',
    namaPembangkit: 'PLTD Sawai Lama',
    unitLayanan: 'ULPLTD Sanggau dan Sintang',
    sistemKelistrikan: 'Sistem Putussibau',
    jenisPembangkit: 'PLTD',
    dmnKw: 5250,
    bebanPuncakKw: 5250,
    alamat:
      'Jl. Kirin Durian No.2B, Putussibau Kota, Kec. Putussibau Utara, Kabupaten Kapuas Hulu, Kalimantan Barat 78752',
    latitude: 0.8846805707287217,
    longitude: 112.92643669724048,
    showOnLanding: true,
    sortOrder: 7,
  },
  {
    id: 'pltd_sawai_baru',
    plantId: 'pltd_sawai_baru',
    namaPembangkit: 'PLTD Sawai Baru',
    unitLayanan: 'ULPLTD Sanggau dan Sintang',
    sistemKelistrikan: 'Sistem Putussibau',
    jenisPembangkit: 'PLTD',
    dmnKw: 13000,
    bebanPuncakKw: 13000,
    alamat:
      'Pala Pulau, North Putussibau, Kapuas Hulu Regency, West Kalimantan 78752',
    latitude: 0.8839758829451608,
    longitude: 112.91198820167057,
    showOnLanding: true,
    sortOrder: 8,
  },
];
