import {
  FtkPlanProposalStatus,
  FtkWorkforceFulfillmentType,
  SppdUnitWork,
} from '../types';

export const FTK_UNITS: SppdUnitWork[] = [
  'UP Kapuas',
  'ULPLTD Sei Raya',
  'ULPLTG/D Siantan',
  'ULPLTD Ketapang',
  'ULPLTD Sanggau dan Sintang',
];

export const FTK_UNIT_SHORT_LABELS: Record<SppdUnitWork, string> = {
  'UP Kapuas': 'UP Kapuas',
  'ULPLTD Sei Raya': 'ULPLTD Sei Raya',
  'ULPLTG/D Siantan': 'ULPLTG/D Siantan',
  'ULPLTD Ketapang': 'ULPLTD Ketapang',
  'ULPLTD Sanggau dan Sintang': 'ULPLTD Sanggau & Sintang',
};

export const FTK_DEFAULT_BIDANG_OPTIONS: string[] = [
  'Manager UP',
  'Manager UL',
  'Bidang Operasi',
  'Bidang Pemeliharaan',
  'Bidang Engineering',
  'Bidang Business Support',
  'Bidang K3 dan Keamanan',
  'Bidang Lingkungan',
  'Bidang Operasi UL',
  'Bidang Pemeliharaan UL',
  'Bidang K3, Lingkungan dan Keamanan UL',
  'Bidang Operasi dan Pemeliharaan UL',
];

export const FTK_DEFAULT_JENJANG_OPTIONS: string[] = [
  'Manajemen Dasar',
  'Generalis 3',
  'Generalis 2',
  'Generalis 1',
  'Manajemen Atas',
  'Manajemen Menengah',
  'Supervisori Atas',
  'Supervisori Dasar',
  'Fungsional Ahli',
  'Fungsional Terampil',
  'Pelaksana / Operator',
  'Tenaga Alih Daya (TAD)',
];

export const FTK_DEFAULT_GRADE_OPTIONS: string[] = [
  'BOD-2',
  'BOD-3',
  'BOD-4',
  'SPV Atas',
  'SPV Dasar',
  'Grade 1',
  'Grade 2',
  'Grade 3',
  'Grade 4',
  'Grade 5',
  'Grade 6',
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
  'Grade 13',
  'Grade 14',
  'Grade 15',
  'Grade 16',
  'Non-Grade / TAD',
];

export const FTK_DEFAULT_JABATAN_TEMPLATES: string[] = [
  'Manager Unit Pembangkitan',
  'Assistant Manager Operasi',
  'Assistant Manager Pemeliharaan',
  'Assistant Manager Engineering',
  'Assistant Manager Business Support',
  'Team Leader K3 dan Keamanan',
  'Team Leader Lingkungan',
  'Team Leader Rendal Operasi dan Niaga',
  'Team Leader Bahan Bakar',
  'Team Leader Rendal Pemeliharaan',
  'Team Leader Management Outage',
  'Team Leader Inventory Control dan Gudang',
  'Team Leader System Owner',
  'Team Leader CBM & Manajemen Mutu',
  'Team Leader Keuangan dan Akuntansi',
  'Team Leader SDM, Umum dan CSR',
  'Team Leader Pengadaan',
  'Manager Unit Layanan',
  'Team Leader Operasi UL',
  'Team Leader Pemeliharaan UL',
  'Team Leader K3, Lingkungan dan Keamanan UL',
  'Officer SDM dan Umum',
  'Officer Keuangan',
  'Officer Pengadaan',
  'Engineer Operasi / System Owner',
  'Engineer Pemeliharaan',
  'Technician Operasi',
  'Junior Technician Operasi',
  'Technician Pemeliharaan Mesin',
  'Junior Technician Pemeliharaan Mesin',
  'Technician Pemeliharaan Listrik',
  'Technician Pemeliharaan Kontrol & Instrumen',
  'Operator Pembangkit',
];

export const FTK_DEFAULT_TARGET_YEARS: number[] = [2026, 2027, 2028];

export const FTK_FULFILLMENT_TYPES: FtkWorkforceFulfillmentType[] = [
  'Mutasi Internal',
  'Mutasi Eksternal',
  'Rekrutmen Pegawai',
  'Penggantian Pegawai',
  'Tenaga Alih Daya (TAD)',
  'Workforce Collaboration',
  'Pengembangan atau Redistribusi Pegawai',
  'Rencana Pemenuhan Lainnya',
];

export const FTK_PLAN_STATUS_OPTIONS: FtkPlanProposalStatus[] = [
  'Draft',
  'Diajukan',
  'Disetujui',
  'Direalisasikan',
  'Ditunda',
];

export const FTK_PERIODE_OPTIONS: string[] = [
  'TW I',
  'TW II',
  'TW III',
  'TW IV',
  'Semester I',
  'Semester II',
  'Gelombang 1',
  'Gelombang 2',
  'Gelombang 3',
  'Gelombang 4',
];

export type FtkReportPresetId =
  | 'ftk-up-kapuas'
  | 'ftk-per-unit'
  | 'gap-per-bidang'
  | 'gap-per-jabatan'
  | 'analisis-kebutuhan'
  | 'rencana-pemenuhan'
  | 'perbandingan-ideal-eksisting'
  | 'workforce-planning-2026-2027';

export interface FtkReportPresetMeta {
  id: FtkReportPresetId;
  title: string;
  subtitle: string;
  badge: string;
}

export const FTK_REPORT_PRESETS: FtkReportPresetMeta[] = [
  {
    id: 'ftk-up-kapuas',
    title: 'Laporan FTK Ideal UP Kapuas (Gabungan)',
    subtitle: 'Rekapitulasi menyeluruh seluruh formasi ideal, eksisting, dan GAP gabungan UP Kapuas.',
    badge: 'Gabungan',
  },
  {
    id: 'ftk-per-unit',
    title: 'Laporan FTK Ideal per Unit',
    subtitle: 'Ringkasan kebutuhan ideal, aktual pegawai, GAP, dan pemenuhan untuk masing-masing 5 unit.',
    badge: 'Per Unit',
  },
  {
    id: 'gap-per-bidang',
    title: 'Laporan GAP per Bidang',
    subtitle: 'Evaluasi selisih kebutuhan dan ketersediaan tenaga kerja menurut pengelompokan bidang kerja.',
    badge: 'Per Bidang',
  },
  {
    id: 'gap-per-jabatan',
    title: 'Laporan GAP per Jabatan',
    subtitle: 'Daftar rincian jabatan yang mengalami kekurangan, terpenuhi, atau kelebihan pegawai.',
    badge: 'Per Jabatan',
  },
  {
    id: 'analisis-kebutuhan',
    title: 'Laporan Analisis Kebutuhan Pegawai',
    subtitle: 'Insight prioritas pemenuhan SDM, peringkat kekurangan terbesar, dan proyeksi kecukupan.',
    badge: 'Analisis SDM',
  },
  {
    id: 'rencana-pemenuhan',
    title: 'Laporan Rencana Pemenuhan FTK',
    subtitle: 'Daftar usulan mutasi, rekrutmen, penggantian, TAD, dan workforce collaboration.',
    badge: 'Rencana Pemenuhan',
  },
  {
    id: 'perbandingan-ideal-eksisting',
    title: 'Laporan Perbandingan FTK Ideal dan Eksisting',
    subtitle: 'Matriks komparasi sumber data aktual SIMAP vs kajian manual serta rasio pemenuhan.',
    badge: 'Komparasi',
  },
  {
    id: 'workforce-planning-2026-2027',
    title: 'Laporan Workforce Planning 2026–2027',
    subtitle: 'Roadmap pemenuhan tenaga kerja lintas tahun 2026–2027 dan simulasi penurunan GAP.',
    badge: 'Roadmap 2026–2027',
  },
];

export interface FtkSeedFormationTemplate {
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  ftkIdeal: number;
  keterangan: string;
}

export const FTK_SEED_TEMPLATES: FtkSeedFormationTemplate[] = [
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Manager UP',
    subBidang: 'Manajemen Unit',
    namaJabatan: 'Manager Unit Pembangkitan',
    jenjangJabatan: 'Manajemen Atas',
    positionGrade: 'BOD-2',
    ftkIdeal: 1,
    keterangan: 'Pimpinan tertinggi UP Kapuas',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Operasi',
    subBidang: 'Rendal Operasi dan Niaga',
    namaJabatan: 'Assistant Manager Operasi',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    ftkIdeal: 1,
    keterangan: 'Pejabat struktural Bidang Operasi',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Operasi',
    subBidang: 'Rendal Operasi dan Niaga',
    namaJabatan: 'Team Leader Rendal Operasi dan Niaga',
    jenjangJabatan: 'Supervisori Atas',
    positionGrade: 'SPV Atas',
    ftkIdeal: 1,
    keterangan: 'Pengendalian operasi & niaga pembangkit',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Pemeliharaan',
    subBidang: 'Rendal Pemeliharaan',
    namaJabatan: 'Assistant Manager Pemeliharaan',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    ftkIdeal: 1,
    keterangan: 'Pejabat struktural Bidang Pemeliharaan',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Pemeliharaan',
    subBidang: 'Inventory Control dan Gudang',
    namaJabatan: 'Team Leader Inventory Control dan Gudang',
    jenjangJabatan: 'Supervisori Atas',
    positionGrade: 'SPV Atas',
    ftkIdeal: 1,
    keterangan: 'Pengelolaan material pemeliharaan & gudang',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Engineering',
    subBidang: 'System Owner',
    namaJabatan: 'Assistant Manager Engineering',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    ftkIdeal: 1,
    keterangan: 'Pejabat struktural Bidang Engineering',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Engineering',
    subBidang: 'System Owner',
    namaJabatan: 'Engineer Operasi / System Owner',
    jenjangJabatan: 'Fungsional Ahli',
    positionGrade: 'Grade 8',
    ftkIdeal: 3,
    keterangan: 'Keandalan sistem pembangkit',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Business Support',
    subBidang: 'SDM, Umum dan CSR',
    namaJabatan: 'Assistant Manager Business Support',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    ftkIdeal: 1,
    keterangan: 'Pejabat struktural Business Support',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Business Support',
    subBidang: 'SDM, Umum dan CSR',
    namaJabatan: 'Officer SDM dan Umum',
    jenjangJabatan: 'Fungsional Terampil',
    positionGrade: 'Grade 10',
    ftkIdeal: 3,
    keterangan: 'Pengelolaan administrasi kepegawaian dan umum',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang K3 dan Keamanan',
    subBidang: 'K3 dan Keamanan',
    namaJabatan: 'Team Leader K3 dan Keamanan',
    jenjangJabatan: 'Supervisori Atas',
    positionGrade: 'SPV Atas',
    ftkIdeal: 1,
    keterangan: 'Pengawasan keselamatan kerja & keamanan',
  },
  {
    unitKerja: 'ULPLTD Sei Raya',
    bidang: 'Manager UL',
    subBidang: 'Manajemen UL',
    namaJabatan: 'Manager Unit Layanan',
    jenjangJabatan: 'Manajemen Dasar',
    positionGrade: 'BOD-4',
    ftkIdeal: 1,
    keterangan: 'Pimpinan ULPLTD Sei Raya',
  },
  {
    unitKerja: 'ULPLTD Sei Raya',
    bidang: 'Bidang Operasi UL',
    subBidang: 'Operasi Pembangkit',
    namaJabatan: 'Junior Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 13',
    ftkIdeal: 12,
    keterangan: 'Regu shift operasi PLTD Sei Raya',
  },
  {
    unitKerja: 'ULPLTD Sei Raya',
    bidang: 'Bidang Pemeliharaan UL',
    subBidang: 'Pemeliharaan Mesin & Listrik',
    namaJabatan: 'Technician Pemeliharaan Mesin',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 12',
    ftkIdeal: 6,
    keterangan: 'Teknisi pemeliharaan mesin Sei Raya',
  },
  {
    unitKerja: 'ULPLTG/D Siantan',
    bidang: 'Manager UL',
    subBidang: 'Manajemen UL',
    namaJabatan: 'Manager Unit Layanan',
    jenjangJabatan: 'Manajemen Dasar',
    positionGrade: 'BOD-4',
    ftkIdeal: 1,
    keterangan: 'Pimpinan ULPLTG/D Siantan',
  },
  {
    unitKerja: 'ULPLTG/D Siantan',
    bidang: 'Bidang Operasi UL',
    subBidang: 'Operasi PLTG/D',
    namaJabatan: 'Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 12',
    ftkIdeal: 10,
    keterangan: 'Operator shift PLTG/D Siantan',
  },
  {
    unitKerja: 'ULPLTG/D Siantan',
    bidang: 'Bidang Pemeliharaan UL',
    subBidang: 'Pemeliharaan Listrik & Kontrol',
    namaJabatan: 'Technician Pemeliharaan Listrik',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 12',
    ftkIdeal: 5,
    keterangan: 'Pemeliharaan sistem kelistrikan Siantan',
  },
  {
    unitKerja: 'ULPLTD Ketapang',
    bidang: 'Manager UL',
    subBidang: 'Manajemen UL',
    namaJabatan: 'Manager Unit Layanan',
    jenjangJabatan: 'Manajemen Dasar',
    positionGrade: 'BOD-4',
    ftkIdeal: 1,
    keterangan: 'Pimpinan ULPLTD Ketapang',
  },
  {
    unitKerja: 'ULPLTD Ketapang',
    bidang: 'Bidang Operasi UL',
    subBidang: 'Operasi Pembangkit',
    namaJabatan: 'Junior Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 13',
    ftkIdeal: 8,
    keterangan: 'Regu shift operasi PLTD Ketapang',
  },
  {
    unitKerja: 'ULPLTD Sanggau dan Sintang',
    bidang: 'Manager UL',
    subBidang: 'Manajemen UL',
    namaJabatan: 'Manager Unit Layanan',
    jenjangJabatan: 'Manajemen Dasar',
    positionGrade: 'BOD-4',
    ftkIdeal: 1,
    keterangan: 'Pimpinan ULPLTD Sanggau dan Sintang',
  },
  {
    unitKerja: 'ULPLTD Sanggau dan Sintang',
    bidang: 'Bidang Operasi UL',
    subBidang: 'Operasi Pembangkit',
    namaJabatan: 'Junior Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 13',
    ftkIdeal: 10,
    keterangan: 'Regu shift operasi Sanggau & Sintang',
  },
];
