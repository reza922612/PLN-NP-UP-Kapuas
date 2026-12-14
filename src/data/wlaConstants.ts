import {
  SppdUnitWork,
  WlaFulfillmentPriority,
  WlaFulfillmentStrategy,
  WlaMitigationCategory,
  WlaMitigationStatus,
  WlaRoundingMode,
  WlaStudyStatus,
  WlaWorkTimeParams,
} from '../types';

export const WLA_UNITS: SppdUnitWork[] = [
  'UP Kapuas',
  'ULPLTD Sei Raya',
  'ULPLTG/D Siantan',
  'ULPLTD Ketapang',
  'ULPLTD Sanggau dan Sintang',
];

export const WLA_UNIT_LAYANAN_LIST: SppdUnitWork[] = [
  'ULPLTD Sei Raya',
  'ULPLTG/D Siantan',
  'ULPLTD Ketapang',
  'ULPLTD Sanggau dan Sintang',
];

export const WLA_UNIT_SHORT_LABELS: Record<SppdUnitWork, string> = {
  'UP Kapuas': 'Kantor UP Kapuas',
  'ULPLTD Sei Raya': 'ULPLTD Sei Raya',
  'ULPLTG/D Siantan': 'ULPLTG/D Siantan',
  'ULPLTD Ketapang': 'ULPLTD Ketapang',
  'ULPLTD Sanggau dan Sintang': 'ULPLTD Sanggau & Sintang',
};

export const WLA_PLANT_LOCATIONS: Record<SppdUnitWork, string[]> = {
  'UP Kapuas': ['Kantor UP Kapuas'],
  'ULPLTD Sei Raya': ['PLTD Sei Raya', 'PLTD Sei Wie'],
  'ULPLTG/D Siantan': ['PLTD Siantan', 'PLTG Siantan', 'PLTG/D Siantan'],
  'ULPLTD Ketapang': ['PLTD Sukaharja'],
  'ULPLTD Sanggau dan Sintang': ['PLTD Menyurai', 'PLTD Sawai Lama', 'PLTD Sawai Baru'],
};

export const getPlantsForWlaUnit = (unit?: SppdUnitWork | 'ALL' | 'KANTOR_UP'): string[] => {
  if (!unit || unit === 'ALL') {
    return Array.from(new Set(Object.values(WLA_PLANT_LOCATIONS).flat()));
  }
  if (unit === 'KANTOR_UP') {
    return WLA_PLANT_LOCATIONS['UP Kapuas'];
  }
  return WLA_PLANT_LOCATIONS[unit] || [];
};

export interface WlaBidangNode {
  bidang: string;
  subBidangs: string[];
  unitScope: 'UP Kapuas' | 'UL';
}

export const WLA_UP_KAPUAS_BIDANG_STRUCTURE: WlaBidangNode[] = [
  {
    bidang: 'Manager Unit Pembangkitan Kapuas',
    subBidangs: ['Manajemen Unit Pembangkitan'],
    unitScope: 'UP Kapuas',
  },
  {
    bidang: 'Bidang Operasi',
    subBidangs: [
      'Rendal Operasi dan Niaga',
      'Bahan Bakar',
      'Koordinasi Bidang Operasi',
    ],
    unitScope: 'UP Kapuas',
  },
  {
    bidang: 'Bidang Pemeliharaan',
    subBidangs: [
      'Rendal Pemeliharaan',
      'Management Outage',
      'Inventory Control dan Gudang',
      'Administrasi Gudang',
      'Koordinasi Bidang Pemeliharaan',
    ],
    unitScope: 'UP Kapuas',
  },
  {
    bidang: 'Bidang Engineering',
    subBidangs: [
      'System Owner',
      'Manajemen Mutu, Risiko dan Kepatuhan',
      'Condition Based Maintenance',
      'Koordinasi Bidang Engineering',
    ],
    unitScope: 'UP Kapuas',
  },
  {
    bidang: 'Bidang Business Support',
    subBidangs: [
      'Keuangan dan Akuntansi',
      'SDM, Umum dan CSR',
      'Pengadaan',
      'Koordinasi Bidang Business Support',
    ],
    unitScope: 'UP Kapuas',
  },
  {
    bidang: 'Bidang K3 dan Keamanan',
    subBidangs: ['K3 dan Keamanan'],
    unitScope: 'UP Kapuas',
  },
  {
    bidang: 'Bidang Lingkungan',
    subBidangs: ['Pengelolaan Lingkungan'],
    unitScope: 'UP Kapuas',
  },
];

export const WLA_UL_COMMON_BIDANG_NODES: Record<string, WlaBidangNode> = {
  manager: {
    bidang: 'Manager UL',
    subBidangs: ['Manajemen Unit Layanan', 'Administrasi Umum'],
    unitScope: 'UL',
  },
  pemeliharaan: {
    bidang: 'Bidang Pemeliharaan',
    subBidangs: ['Pemeliharaan Mesin & Alat Bantu', 'Pemeliharaan Listrik, Kontrol & Instrumen', 'Logistik'],
    unitScope: 'UL',
  },
  operasi: {
    bidang: 'Bidang Operasi',
    subBidangs: ['Operasi Pembangkit', 'Rendal Operasi UL', 'Kinerja Operasi'],
    unitScope: 'UL',
  },
  k3l: {
    bidang: 'Bidang K3L dan Keamanan',
    subBidangs: ['Keselamatan, Kesehatan Kerja, Lingkungan dan Keamanan'],
    unitScope: 'UL',
  },
  opHar: {
    bidang: 'Bidang Operasi dan Pemeliharaan',
    subBidangs: ['Operasi dan Pemeliharaan Terpadu'],
    unitScope: 'UL',
  },
};

export const WLA_UNIT_BIDANG_STRUCTURES: Record<SppdUnitWork, WlaBidangNode[]> = {
  'UP Kapuas': WLA_UP_KAPUAS_BIDANG_STRUCTURE,
  'ULPLTD Sei Raya': [
    WLA_UL_COMMON_BIDANG_NODES.manager,
    WLA_UL_COMMON_BIDANG_NODES.pemeliharaan,
    WLA_UL_COMMON_BIDANG_NODES.operasi,
    WLA_UL_COMMON_BIDANG_NODES.k3l,
    WLA_UL_COMMON_BIDANG_NODES.opHar,
  ],
  'ULPLTG/D Siantan': [
    WLA_UL_COMMON_BIDANG_NODES.manager,
    WLA_UL_COMMON_BIDANG_NODES.pemeliharaan,
    WLA_UL_COMMON_BIDANG_NODES.operasi,
    WLA_UL_COMMON_BIDANG_NODES.k3l,
  ],
  'ULPLTD Ketapang': [
    WLA_UL_COMMON_BIDANG_NODES.manager,
    WLA_UL_COMMON_BIDANG_NODES.pemeliharaan,
    WLA_UL_COMMON_BIDANG_NODES.operasi,
    WLA_UL_COMMON_BIDANG_NODES.k3l,
  ],
  'ULPLTD Sanggau dan Sintang': [
    WLA_UL_COMMON_BIDANG_NODES.manager,
    WLA_UL_COMMON_BIDANG_NODES.pemeliharaan,
    WLA_UL_COMMON_BIDANG_NODES.operasi,
    WLA_UL_COMMON_BIDANG_NODES.k3l,
    WLA_UL_COMMON_BIDANG_NODES.opHar,
  ],
};

export const WLA_UL_BIDANG_STRUCTURE: WlaBidangNode[] = [
  WLA_UL_COMMON_BIDANG_NODES.manager,
  WLA_UL_COMMON_BIDANG_NODES.pemeliharaan,
  WLA_UL_COMMON_BIDANG_NODES.operasi,
  WLA_UL_COMMON_BIDANG_NODES.k3l,
  WLA_UL_COMMON_BIDANG_NODES.opHar,
];

export const getBidangStructureForUnit = (unit: SppdUnitWork): WlaBidangNode[] =>
  WLA_UNIT_BIDANG_STRUCTURES[unit] || WLA_UL_BIDANG_STRUCTURE;

export const getAllBidangOptionsForUnit = (
  unit?: SppdUnitWork | 'ALL' | 'KANTOR_UP'
): string[] => {
  if (!unit || unit === 'ALL') {
    return Array.from(
      new Set([
        ...WLA_UP_KAPUAS_BIDANG_STRUCTURE.map((b) => b.bidang),
        ...WLA_UL_BIDANG_STRUCTURE.map((b) => b.bidang),
      ])
    );
  }
  if (unit === 'KANTOR_UP') {
    return WLA_UP_KAPUAS_BIDANG_STRUCTURE.map((b) => b.bidang);
  }
  return getBidangStructureForUnit(unit).map((b) => b.bidang);
};

export const WLA_ACTIVITY_CATEGORIES: string[] = [
  'Aktivitas Rutin',
  'Aktivitas Periodik',
  'Aktivitas Insidentil',
  'Aktivitas Administratif',
  'Aktivitas Operasional',
  'Aktivitas Pemeliharaan',
  'Aktivitas K3L dan Keamanan',
  'Aktivitas Engineering',
  'Aktivitas Pengawasan',
  'Aktivitas Pelaporan',
  'Aktivitas Lainnya',
];

export const WLA_UP_KAPUAS_FLAT_LABELS: string[] = [
  'Manager Unit Pembangkitan Kapuas',
  'Bidang Operasi',
  'Bidang Operasi – Rendal Operasi dan Niaga',
  'Bidang Operasi – Bahan Bakar',
  'Bidang Pemeliharaan',
  'Bidang Pemeliharaan – Rendal Pemeliharaan',
  'Bidang Pemeliharaan – Management Outage',
  'Bidang Pemeliharaan – Inventory Control dan Gudang',
  'Bidang Engineering',
  'Bidang Engineering – System Owner',
  'Bidang Engineering – Manajemen Mutu, Risiko dan Kepatuhan',
  'Bidang Engineering – Condition Based Maintenance',
  'Bidang Business Support',
  'Bidang Business Support – Keuangan dan Akuntansi',
  'Bidang Business Support – SDM, Umum dan CSR',
  'Bidang Business Support – Pengadaan',
  'Bidang K3 dan Keamanan',
  'Bidang Lingkungan',
];

export const WLA_SATUAN_OPTIONS: string[] = [
  'Dokumen',
  'Laporan',
  'Kegiatan',
  'Kali',
  'Unit Mesin',
  'Inspeksi',
  'Transaksi',
  'Paket',
  'Shift',
  'Berkas',
  'Rapat / Koordinasi',
  'Jam Operasi',
];

export const WLA_ROUNDING_OPTIONS: { value: WlaRoundingMode; label: string; desc: string }[] = [
  {
    value: 'ceil',
    label: 'Pembulatan ke Atas (ROUNDUP / CEIL)',
    desc: 'Standar WLA PLN NP: setiap pecahan kebutuhan personel dibulatkan ke atas penuh.',
  },
  {
    value: 'threshold_05',
    label: 'Ambang Batas 0,50 (≥ 0,5 Naik)',
    desc: 'Kebutuhan ≥ x.50 dibulatkan ke atas, di bawah x.50 dibulatkan ke bawah (minimal 1 jika > 0).',
  },
  {
    value: 'round',
    label: 'Pembulatan Terdekat (ROUND)',
    desc: 'Pembulatan matematis standar ke bilangan bulat terdekat.',
  },
  {
    value: 'floor',
    label: 'Pembulatan ke Bawah (ROUNDDOWN)',
    desc: 'Hanya digunakan untuk simulasi konservatif efisiensi maksimum.',
  },
];

export const WLA_WORKTIME_PRESETS: {
  id: string;
  label: string;
  desc: string;
  jamKerjaPerHari: number;
  kelonggaranPribadiPct: number;
}[] = [
  {
    id: 'standar-8h',
    label: 'Standar 8 Jam Kerja / Hari',
    desc: '480 menit/hari dengan kelonggaran pribadi 5% (~1.750 jam kerja efektif/tahun).',
    jamKerjaPerHari: 8,
    kelonggaranPribadiPct: 5,
  },
  {
    id: 'efektif-6h',
    label: 'Simulasi 6 Jam Kerja Efektif / Hari',
    desc: '360 menit kerja efektif murni/hari (mengakomodasi waktu non-produktif/transisi di lapangan).',
    jamKerjaPerHari: 6,
    kelonggaranPribadiPct: 5,
  },
  {
    id: 'efektif-7h',
    label: 'Simulasi 7 Jam Kerja Efektif / Hari',
    desc: '420 menit/hari untuk skenario beban kerja menengah.',
    jamKerjaPerHari: 7,
    kelonggaranPribadiPct: 5,
  },
];

export const WLA_STUDY_STATUS_OPTIONS: WlaStudyStatus[] = [
  'Draft',
  'Dalam Validasi',
  'Disetujui',
  'Final',
  'Revisi',
];

export const WLA_STUDY_STATUS_META: Record<
  WlaStudyStatus,
  { label: string; colorClass: string; desc: string }
> = {
  Draft: {
    label: 'Draft',
    colorClass: 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
    desc: 'Penyusunan awal aktivitas dan parameter simulasi WLA.',
  },
  'Dalam Validasi': {
    label: 'Dalam Validasi',
    colorClass: 'bg-amber-500 text-white',
    desc: 'Menunggu verifikasi atasan bidang / PIC WLA UP Kapuas.',
  },
  Review: {
    label: 'Dalam Validasi',
    colorClass: 'bg-amber-500 text-white',
    desc: 'Sedang ditinjau oleh reviewer teknis.',
  },
  Disetujui: {
    label: 'Disetujui',
    colorClass: 'bg-sky-600 text-white',
    desc: 'Sudah disetujui pejabat berwenang dan siap dikunci Final.',
  },
  Final: {
    label: 'Final',
    colorClass: 'bg-emerald-600 text-white',
    desc: 'Baseline resmi terkunci untuk Kajian Kebutuhan Pegawai & FTK.',
  },
  Revisi: {
    label: 'Revisi',
    colorClass: 'bg-rose-600 text-white',
    desc: 'Memerlukan perbaikan data beban kerja atau verifikasi ulang.',
  },
};

export const WLA_FULFILLMENT_PRIORITIES: WlaFulfillmentPriority[] = [
  'Tinggi',
  'Menengah',
  'Rendah',
];

export const WLA_FULFILLMENT_STRATEGIES: WlaFulfillmentStrategy[] = [
  'Penambahan Pegawai PLN',
  'Penambahan Tenaga Alih Daya (TAD)',
  'Redistribusi Pegawai Existing',
  'Redistribusi TAD Existing',
  'Pengembangan Kompetensi',
  'Digitalisasi / Penyederhanaan Proses',
  'Kombinasi Alternatif',
];

export const WLA_MITIGATION_CATEGORIES: WlaMitigationCategory[] = [
  'Redistribusi Beban Kerja',
  'Otomatisasi & Digitalisasi',
  'Perbaikan Proses Kerja',
  'Pengaturan Shift / Kerja',
  'Pelatihan & Pengembangan Kompetensi',
  'Penambahan / Pemenuhan SDM',
];

export const WLA_MITIGATION_STATUS_OPTIONS: WlaMitigationStatus[] = [
  'Belum Dimulai',
  'Dalam Proses',
  'Selesai',
  'Pemantauan Berkala',
];

export const DEFAULT_WLA_WORKTIME_PARAMS: Omit<
  WlaWorkTimeParams,
  'paramId' | 'studyId' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
> = {
  tahunKajian: 2026,
  hariKerjaPertahun: 260,
  cutiTahunan: 12,
  cutiBesar: 0,
  hariLiburNasional: 16,
  estimasiSppdDinasLuar: 6,
  upacaraNasional: 4,
  kegiatanRutinPerusahaan: 6,
  kelonggaranPribadiPct: 5,
  jamKerjaPerHari: 8,
  menitKerjaPerHari: 480,
  metodePembulatan: 'ceil',
  skenarioLabel: 'Standar 8 Jam Kerja/Hari',
  bidangOverrides: [],
  catatanSimulasi:
    'Parameter dasar simulasi waktu kerja efektif tahunan mengacu pada kalender kerja 5 hari/minggu dan kebijakan jam kerja PT PLN Nusantara Power UP Kapuas.',
};

export type WlaReportPresetId =
  | 'wla-up-kapuas'
  | 'wla-kantor-up'
  | 'wla-per-bidang'
  | 'wla-per-unit'
  | 'wla-per-jabatan'
  | 'wla-per-aktivitas'
  | 'simulasi-waktu-kerja'
  | 'kebutuhan-personel'
  | 'gap-personel'
  | 'perbandingan-wla-ftk'
  | 'analisis-risiko'
  | 'kajian-kebutuhan-sdm'
  | 'kajian-tad'
  | 'kajian-pln'
  | 'ringkasan-eksekutif';

export interface WlaReportPresetMeta {
  id: WlaReportPresetId;
  title: string;
  subtitle: string;
  category: string;
  supportsWordKajian?: boolean;
}

export const WLA_REPORT_PRESETS: WlaReportPresetMeta[] = [
  {
    id: 'kajian-kebutuhan-sdm',
    title: 'Kajian Kebutuhan Pegawai & TAD UP Kapuas (BAB I–VII)',
    subtitle: 'Dokumen kajian lengkap 7 bab siap pengusulan penambahan/redistribusi personel (PDF & Word).',
    category: 'Kajian Resmi',
    supportsWordKajian: true,
  },
  {
    id: 'kajian-pln',
    title: 'Kajian Kebutuhan Pegawai PLN',
    subtitle: 'Analisis khusus formasi pegawai organik PT PLN Nusantara Power vs kebutuhan beban kerja WLA.',
    category: 'Kajian Resmi',
    supportsWordKajian: true,
  },
  {
    id: 'kajian-tad',
    title: 'Kajian Kebutuhan Tenaga Alih Daya (TAD)',
    subtitle: 'Evaluasi komposisi TAD existing, beban kerja penunjang/operasi, dan usulan kebutuhan TAD per site.',
    category: 'Kajian Resmi',
    supportsWordKajian: true,
  },
  {
    id: 'ringkasan-eksekutif',
    title: 'Executive Summary Kajian WLA',
    subtitle: 'Ringkasan eksekutif indikator kunci, GAP personel, risiko kritis, dan prioritas usulan manajemen.',
    category: 'Eksekutif',
    supportsWordKajian: true,
  },
  {
    id: 'wla-up-kapuas',
    title: 'Laporan Konsolidasi WLA UP Kapuas',
    subtitle: 'Rekapitulasi menyeluruh beban kerja, kebutuhan personel WLA, eksisting, dan GAP seluruh UP Kapuas.',
    category: 'Eksekutif',
  },
  {
    id: 'wla-kantor-up',
    title: 'Laporan WLA Kantor UP Kapuas',
    subtitle: 'Rekapitulasi khusus Bidang Kantor UP Kapuas (terpisah dari Unit Layanan).',
    category: 'Per Unit',
  },
  {
    id: 'wla-per-bidang',
    title: 'Laporan WLA per Bidang & Subbidang',
    subtitle: 'Analisis total workhour, utilisasi waktu, kebutuhan SDM, dan GAP pada tiap Bidang.',
    category: 'Per Bidang',
  },
  {
    id: 'wla-per-unit',
    title: 'Laporan WLA per Unit Layanan & Pembangkit',
    subtitle: 'Perbandingan beban kerja dan kebutuhan tenaga kerja Kantor UP Kapuas serta 4 Unit Layanan.',
    category: 'Per Unit',
  },
  {
    id: 'wla-per-jabatan',
    title: 'Laporan WLA per Jabatan (PLN / TAD / Gabungan)',
    subtitle: 'Evaluasi workhour, tingkat utilisasi (%), kebutuhan WLA, dan status GAP per jabatan.',
    category: 'Per Jabatan',
  },
  {
    id: 'wla-per-aktivitas',
    title: 'Laporan Rekap Aktivitas WLA (Format Excel)',
    subtitle: 'Daftar rincian aktivitas, MUL, Team Leader, Staff, frekuensi, waktu standar, output, dan workhour.',
    category: 'Aktivitas',
  },
  {
    id: 'simulasi-waktu-kerja',
    title: 'Laporan Simulasi Waktu Kerja Efektif',
    subtitle: 'Rincian hari kerja normal, faktor pengurang (cuti, libur, SPPD, senam, allowance), dan jam efektif.',
    category: 'Simulasi',
  },
  {
    id: 'kebutuhan-personel',
    title: 'Laporan Kebutuhan & Prioritas Usulan Personel',
    subtitle: 'Perhitungan FTE mentah vs pembulatan kebutuhan personel dan prioritas pemenuhan Tinggi/Menengah/Rendah.',
    category: 'Personel',
  },
  {
    id: 'gap-personel',
    title: 'Laporan GAP Personel WLA (Kebutuhan − Existing)',
    subtitle: 'Identifikasi jabatan kekurangan (GAP > 0), terpenuhi (GAP = 0), dan surplus berdasarkan Kebutuhan − Existing.',
    category: 'GAP',
  },
  {
    id: 'perbandingan-wla-ftk',
    title: 'Laporan Perbandingan WLA vs FTK Ideal vs Existing',
    subtitle: 'Komparasi hasil kajian beban kerja (WLA) terhadap Formasi FTK Ideal, Pegawai PLN, dan TAD.',
    category: 'Komparasi FTK',
  },
  {
    id: 'analisis-risiko',
    title: 'Risk Register & Analisis Risiko Beban Kerja',
    subtitle: 'Matriks risiko 5×5, GAP terkait, dampak operasional, mitigasi, PIC, dan status tindak lanjut.',
    category: 'Risiko',
  },
];

export interface WlaSeedActivityTemplate {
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
  keterangan: string;
}

export const WLA_SEED_ACTIVITIES: WlaSeedActivityTemplate[] = [
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Manager UP',
    subBidang: 'Manajemen Unit Pembangkitan',
    namaJabatan: 'Manager Unit Pembangkitan',
    jenjangJabatan: 'Manajemen Atas',
    positionGrade: 'BOD-2',
    uraianJabatan: 'Memimpin pengelolaan operasi, pemeliharaan, engineering, K3L, dan business support UP Kapuas.',
    targetKinerja: 'Pencapaian KPI NKO Unit >= 100% & Zero Accident',
    namaAktivitas: 'Rapat Tinjauan Kinerja Manajemen Unit & Koordinasi Direksi/Regional',
    frekuensiPerTahun: 52,
    satuanPekerjaan: 'Rapat / Koordinasi',
    waktuMenit: 180,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Notulen evaluasi kinerja & arahan strategis unit',
    keterangan: 'Agenda mingguan pimpinan unit pembangkitan',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Operasi',
    subBidang: 'Rendal Operasi dan Niaga',
    namaJabatan: 'Team Leader Rendal Operasi dan Niaga',
    jenjangJabatan: 'Supervisori Atas',
    positionGrade: 'SPV Atas',
    uraianJabatan: 'Merencanakan dan mengendalikan operasi pembangkit, EAF, BPP, serta niaga tenaga listrik.',
    targetKinerja: 'Realisasi EAF >= target kontrak kinerja & ketepatan laporan niaga',
    namaAktivitas: 'Evaluasi Kesiapan Pembangkit, Penyusunan Rencana Operasi Mingguan & Laporan Niaga',
    frekuensiPerTahun: 240,
    satuanPekerjaan: 'Laporan',
    waktuMenit: 120,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Laporan kesiapan pembangkit & rencana operasi harian/mingguan',
    keterangan: 'Aktivitas rutin harian pengendalian operasi',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Operasi',
    subBidang: 'Bahan Bakar',
    namaJabatan: 'Assistant Manager Operasi',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    uraianJabatan: 'Mengkoordinasikan pengendalian operasi pembangkitan dan ketahanan pasokan BBM/gas.',
    targetKinerja: 'HOP BBM terjaga aman >= 15 hari operasi & SFC sesuai target',
    namaAktivitas: 'Monitoring Stock BBM, Verifikasi Penerimaan Bahan Bakar & Evaluasi SFC',
    frekuensiPerTahun: 240,
    satuanPekerjaan: 'Dokumen',
    waktuMenit: 90,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Rekap posisi stok BBM & evaluasi efisiensi bahan bakar',
    keterangan: 'Pengawasan pasokan BBM seluruh unit layanan',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Pemeliharaan',
    subBidang: 'Rendal Pemeliharaan',
    namaJabatan: 'Assistant Manager Pemeliharaan',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    uraianJabatan: 'Mengendalikan perencanaan, eksekusi outage, dan ketersediaan material pemeliharaan.',
    targetKinerja: 'Kepatuhan jadwal PM >= 98% & realisasi outage tepat waktu',
    namaAktivitas: 'Review Work Order (WO) Maximo, Penjadwalan Preventive Maintenance & Evaluasi Backlog',
    frekuensiPerTahun: 260,
    satuanPekerjaan: 'Kegiatan',
    waktuMenit: 110,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Jadwal eksekusi pemeliharaan & monitoring backlog WO',
    keterangan: 'Koordinasi rendal pemeliharaan UP & UL',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Pemeliharaan',
    subBidang: 'Inventory Control dan Gudang',
    namaJabatan: 'Team Leader Inventory Control dan Gudang',
    jenjangJabatan: 'Supervisori Atas',
    positionGrade: 'SPV Atas',
    uraianJabatan: 'Mengelola persediaan material suku cadang, penerimaan barang, dan stock opname gudang.',
    targetKinerja: 'Akurasi stok gudang >= 99% & Zero Stock Out material kritis',
    namaAktivitas: 'Verifikasi Penerimaan Material, Pengendalian Min-Max Stock & Stock Opname Gudang',
    frekuensiPerTahun: 240,
    satuanPekerjaan: 'Transaksi',
    waktuMenit: 150,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'BAPP penerimaan material & kartu kendali persediaan gudang',
    keterangan: 'Mencakup penerimaan, penyimpanan, dan distribusi antar UL',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Engineering',
    subBidang: 'System Owner',
    namaJabatan: 'Engineer Operasi / System Owner',
    jenjangJabatan: 'Fungsional Ahli',
    positionGrade: 'Grade 8',
    uraianJabatan: 'Melakukan analisis keandalan sistem pembangkit, RCFA gangguan, dan kajian teknis.',
    targetKinerja: 'Penurunan EFOR & penyelesaian kajian RCFA <= 14 hari',
    namaAktivitas: 'Analisis Parameter Operasi Mesin, Investigasi Gangguan (RCFA) & Kajian Enjiniring',
    frekuensiPerTahun: 220,
    satuanPekerjaan: 'Dokumen',
    waktuMenit: 180,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'Laporan RCFA, rekomendasi perbaikan sistem & life cycle review',
    keterangan: 'Cakupan mesin PLTD & PLTG seluruh UP Kapuas',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Engineering',
    subBidang: 'Condition Based Maintenance',
    namaJabatan: 'Assistant Manager Engineering',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    uraianJabatan: 'Mengelola System Owner, CBM, Manajemen Mutu, Risiko, dan Kepatuhan.',
    targetKinerja: 'Maturity Level Asset Management & Manajemen Risiko tercapai',
    namaAktivitas: 'Evaluasi Hasil Inspeksi CBM (Vibrasi, Lube Oil, Thermography) & Asesmen Risiko Unit',
    frekuensiPerTahun: 104,
    satuanPekerjaan: 'Laporan',
    waktuMenit: 150,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Laporan health index peralatan & mitigasi risiko unit',
    keterangan: 'Review CBM dan manajemen risiko berkala',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Business Support',
    subBidang: 'SDM, Umum dan CSR',
    namaJabatan: 'Officer SDM dan Umum',
    jenjangJabatan: 'Fungsional Terampil',
    positionGrade: 'Grade 10',
    uraianJabatan: 'Melaksanakan administrasi kepegawaian, pelatihan, SPPD, layanan umum, dan CSR/TJSL.',
    targetKinerja: 'SLA layanan SDM 100% & ketepatan administrasi kepegawaian',
    namaAktivitas: 'Pengelolaan Administrasi Pegawai, SPPD, Pelatihan, ATK, Kendaraan Dinas & Program TJSL',
    frekuensiPerTahun: 250,
    satuanPekerjaan: 'Transaksi',
    waktuMenit: 240,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'Dokumen administrasi SDM, rekap SPPD, laporan TJSL & layanan umum',
    keterangan: 'Beban layanan administrasi seluruh unit UP Kapuas',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Business Support',
    subBidang: 'Keuangan dan Akuntansi',
    namaJabatan: 'Assistant Manager Business Support',
    jenjangJabatan: 'Manajemen Menengah',
    positionGrade: 'BOD-3',
    uraianJabatan: 'Mengkoordinasikan fungsi keuangan, akuntansi, SDM, umum, CSR, dan pengadaan barang/jasa.',
    targetKinerja: 'Penyerapan anggaran >= 95% & kepatuhan tata kelola pengadaan',
    namaAktivitas: 'Review Realisasi Anggaran Operasi/Investasi, Otorisasi Pembayaran & Monitoring Pengadaan',
    frekuensiPerTahun: 240,
    satuanPekerjaan: 'Dokumen',
    waktuMenit: 120,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Laporan penyerapan RKAP & persetujuan dokumen pengadaan/keuangan',
    keterangan: 'Pengawasan keuangan, SDM, dan pengadaan unit',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang K3 dan Keamanan',
    subBidang: 'K3 dan Keamanan',
    namaJabatan: 'Team Leader K3 dan Keamanan',
    jenjangJabatan: 'Supervisori Atas',
    positionGrade: 'SPV Atas',
    uraianJabatan: 'Memastikan implementasi SMK3, working permit, inspeksi APAR/hydrant, dan keamanan objek vital.',
    targetKinerja: 'Zero Accident & Skor Audit SMK3 >= 90%',
    namaAktivitas: 'Inspeksi Keselamatan Kerja, Verifikasi Work Permit / JSA & Patroli Keamanan Obvitnas',
    frekuensiPerTahun: 260,
    satuanPekerjaan: 'Inspeksi',
    waktuMenit: 135,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Logbook inspeksi K3, izin kerja aman & laporan keamanan',
    keterangan: 'Inspeksi K3 harian dan koordinasi pengamanan',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Lingkungan',
    subBidang: 'Pengelolaan Lingkungan',
    namaJabatan: 'Team Leader Lingkungan',
    jenjangJabatan: 'Supervisori Atas',
    positionGrade: 'SPV Atas',
    uraianJabatan: 'Mengelola kepatuhan izin lingkungan, limbah B3, emisi pembangkit, dan pelaporan PROPER.',
    targetKinerja: 'Kepatuhan baku mutu lingkungan 100% & peringkat PROPER Hijau/Biru',
    namaAktivitas: 'Pemantauan Emisi & Kualitas Air Limbah, Pengelolaan TPS Limbah B3 & Pelaporan RKL-RPL',
    frekuensiPerTahun: 180,
    satuanPekerjaan: 'Laporan',
    waktuMenit: 140,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Manifest limbah B3, laporan RKL-RPL & dokumen PROPER',
    keterangan: 'Pemantauan kepatuhan lingkungan seluruh PLTD/PLTG',
  },
  {
    unitKerja: 'ULPLTD Sei Raya',
    bidang: 'Manager UL',
    subBidang: 'Manajemen Unit Layanan',
    namaJabatan: 'Manager Unit Layanan',
    jenjangJabatan: 'Manajemen Dasar',
    positionGrade: 'BOD-4',
    uraianJabatan: 'Memimpin operasional, keandalan pembangkit, dan keselamatan kerja di ULPLTD Sei Raya.',
    targetKinerja: 'Kesiapan unit mesin Sei Raya >= target kontrak & Zero Accident',
    namaAktivitas: 'Koordinasi Harian Operasi & Pemeliharaan Pembangkit ULPLTD Sei Raya',
    frekuensiPerTahun: 240,
    satuanPekerjaan: 'Kegiatan',
    waktuMenit: 120,
    jumlahPersonelDibutuhkan: 1,
    hasilKerjaOutput: 'Arahan operasional harian & evaluasi performa mesin',
    keterangan: 'Kepemimpinan unit layanan PLTD Sei Raya',
  },
  {
    unitKerja: 'ULPLTD Sei Raya',
    bidang: 'Bidang Operasi UL',
    subBidang: 'Operasi Pembangkit',
    namaJabatan: 'Junior Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 13',
    uraianJabatan: 'Melaksanakan pengoperasian mesin PLTD secara shift 24 jam, pencatatan logsheet, dan start/stop unit.',
    targetKinerja: 'Kesiapan operasi 24/7 tanpa human error operasi',
    namaAktivitas: 'Pengoperasian Mesin PLTD 3 Shift, Pencatatan Parameter Logsheet & Sinkronisasi Beban',
    frekuensiPerTahun: 365,
    satuanPekerjaan: 'Shift',
    waktuMenit: 1440,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'Logsheet parameter operasi harian & laporan serah terima shift',
    keterangan: 'Operasional kontinyu 24 jam (3 shift × 8 jam per hari × 2 operator per shift)',
  },
  {
    unitKerja: 'ULPLTD Sei Raya',
    bidang: 'Bidang Pemeliharaan UL',
    subBidang: 'Pemeliharaan Mesin',
    namaJabatan: 'Technician Pemeliharaan Mesin',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 12',
    uraianJabatan: 'Melakukan preventive, predictive, dan corrective maintenance mesin diesel pembangkit.',
    targetKinerja: 'Penyelesaian WO pemeliharaan tepat waktu & penurunan gangguan berulang',
    namaAktivitas: 'Eksekusi Preventive Maintenance (P1–P5), Overhaul Ringan & Perbaikan Gangguan Mesin',
    frekuensiPerTahun: 250,
    satuanPekerjaan: 'Unit Mesin',
    waktuMenit: 360,
    jumlahPersonelDibutuhkan: 3,
    hasilKerjaOutput: 'Laporan penyelesaian Work Order & checklist pemeliharaan mesin',
    keterangan: 'Pemeliharaan armada mesin diesel Sei Raya',
  },
  {
    unitKerja: 'ULPLTG/D Siantan',
    bidang: 'Bidang Operasi UL',
    subBidang: 'Operasi Pembangkit',
    namaJabatan: 'Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 12',
    uraianJabatan: 'Mengoperasikan unit turbin gas dan diesel Siantan sesuai SOP dan dispatcher PLN.',
    targetKinerja: 'Respon sinkronisasi <= standar & zero trip akibat kesalahan operasi',
    namaAktivitas: 'Pengoperasian PLTG/D Siantan 24 Jam, Monitoring Control Room & Manuver Beban Sistem Khatulistiwa',
    frekuensiPerTahun: 365,
    satuanPekerjaan: 'Shift',
    waktuMenit: 1440,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'Logsheet turbin gas/diesel & laporan keandalan operasi shift',
    keterangan: 'Operasional pembangkit PLTG/D Sistem Khatulistiwa',
  },
  {
    unitKerja: 'ULPLTG/D Siantan',
    bidang: 'Bidang Pemeliharaan UL',
    subBidang: 'Pemeliharaan Listrik & Kontrol',
    namaJabatan: 'Technician Pemeliharaan Listrik',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 12',
    uraianJabatan: 'Melakukan pemeliharaan sistem kelistrikan, proteksi, generator, dan kontrol instrumen.',
    targetKinerja: 'Ketersediaan sistem proteksi & kontrol 100%',
    namaAktivitas: 'Pemeliharaan Generator, Panel Switchgear, Relay Proteksi & Kalibrasi Instrumen Kontrol',
    frekuensiPerTahun: 240,
    satuanPekerjaan: 'Kegiatan',
    waktuMenit: 280,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'Berita acara pengujian proteksi & kalibrasi kontrol instrumen',
    keterangan: 'Pemeliharaan sistem listrik & kontrol PLTG/D Siantan',
  },
  {
    unitKerja: 'ULPLTD Ketapang',
    bidang: 'Bidang Operasi UL',
    subBidang: 'Operasi Pembangkit',
    namaJabatan: 'Junior Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 13',
    uraianJabatan: 'Menjalankan mesin pembangkit PLTD Sistem Ketapang serta menjaga kualitas pasokan daya.',
    targetKinerja: 'Kontinuitas pasokan listrik Sistem Ketapang & kepatuhan SOP operasi',
    namaAktivitas: 'Operasi Shift Pembangkit PLTD Ketapang, Pengecekan Auxiliaries & Pencatatan Logsheet',
    frekuensiPerTahun: 365,
    satuanPekerjaan: 'Shift',
    waktuMenit: 1440,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'Laporan operasi harian Sistem Ketapang',
    keterangan: 'Operasi 24 jam Sistem Kelistrikan Ketapang',
  },
  {
    unitKerja: 'ULPLTD Sanggau dan Sintang',
    bidang: 'Bidang Operasi dan Pemeliharaan UL',
    subBidang: 'Operasi dan Pemeliharaan Terpadu',
    namaJabatan: 'Junior Technician Operasi',
    jenjangJabatan: 'Pelaksana / Operator',
    positionGrade: 'Grade 13',
    uraianJabatan: 'Melaksanakan operasional pembangkit dan dukungan pemeliharaan lini pertama di Sanggau & Sintang.',
    targetKinerja: 'Kesiapan operasi pembangkit Sanggau dan Sintang >= target KPI',
    namaAktivitas: 'Operasi Shift Pembangkit PLTD Sanggau & Sintang serta Preventive Maintenance Lini 1',
    frekuensiPerTahun: 365,
    satuanPekerjaan: 'Shift',
    waktuMenit: 1440,
    jumlahPersonelDibutuhkan: 2,
    hasilKerjaOutput: 'Logsheet operasi dan laporan pemeliharaan harian dua lokasi',
    keterangan: 'Mencakup area kerja pembangkit Sanggau dan Sintang',
  },
];

export interface WlaSeedRiskTemplate {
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
  keterangan: string;
}

export const WLA_SEED_RISKS: WlaSeedRiskTemplate[] = [
  {
    unitKerja: 'ULPLTD Sei Raya',
    bidang: 'Bidang Operasi UL',
    namaJabatan: 'Junior Technician Operasi',
    risikoBebanKerja: 'Kelelahan kerja shift dan tingginya jam lembur operator akibat kekurangan regu cadangan.',
    penyebabRisiko: 'Operasi 24/7 memerlukan rotasi 4 regu shift namun jumlah personel eksisting belum mencukupi saat ada pegawai cuti/diklat.',
    dampak: 'Penurunan kewaspadaan operator, peningkatan risiko human error saat manuver beban, dan kenaikan biaya lembur.',
    mitigasi: 'Implementasi penjadwalan shift digital berbasis rotasi seimbang, cross-training operator cadangan dari pemeliharaan, dan pemenuhan bertahap sesuai kajian WLA.',
    kategoriMitigasi: 'Pengaturan Shift / Kerja',
    pic: 'Manager ULPLTD Sei Raya & Team Leader Operasi UL',
    statusMitigasi: 'Dalam Proses',
    likelihood: 4,
    impact: 4,
    keterangan: 'Prioritas tinggi untuk keandalan operasi 24 jam',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Business Support',
    namaJabatan: 'Officer SDM dan Umum',
    risikoBebanKerja: 'Penumpukan beban administrasi manual SPPD, ATK, dan mutasi pada periode tutup bulan/tahun.',
    penyebabRisiko: 'Banyaknya permohonan administrasi serentak dari UP Kapuas dan 4 Unit Layanan.',
    dampak: 'Keterlambatan SLA penyelesaian dokumen administrasi dan pelaporan bulanan.',
    mitigasi: 'Digitalisasi penuh alur pengajuan SPPD, ATK, Kendaraan, dan Nomor Surat melalui modul terintegrasi SIMAP.',
    kategoriMitigasi: 'Otomatisasi & Digitalisasi',
    pic: 'Team Leader SDM, Umum dan CSR',
    statusMitigasi: 'Selesai',
    likelihood: 3,
    impact: 3,
    keterangan: 'Sudah dimitigasi melalui otomasi portal SIMAP',
  },
  {
    unitKerja: 'ULPLTD Sanggau dan Sintang',
    bidang: 'Bidang Operasi dan Pemeliharaan UL',
    namaJabatan: 'Junior Technician Operasi',
    risikoBebanKerja: 'Beban mobilitas ganda akibat cakupan lokasi pembangkit terpisah antara Sanggau dan Sintang.',
    penyebabRisiko: 'Jarak geografis antar lokasi pembangkit dan keterbatasan teknisi multidisiplin.',
    dampak: 'Waktu tempuh kerja tinggi mengurangi waktu kerja efektif pemeliharaan di site.',
    mitigasi: 'Pembagian penugasan permanen per site dan penyusunan SOP inspeksi jarak jauh berbasis telemetry/checklist digital.',
    kategoriMitigasi: 'Perbaikan Proses Kerja',
    pic: 'Manager ULPLTD Sanggau dan Sintang',
    statusMitigasi: 'Pemantauan Berkala',
    likelihood: 4,
    impact: 3,
    keterangan: 'Evaluasi triwulanan efektivitas penempatan per lokasi',
  },
  {
    unitKerja: 'UP Kapuas',
    bidang: 'Bidang Engineering',
    namaJabatan: 'Engineer Operasi / System Owner',
    risikoBebanKerja: 'Keterlambatan penyelesaian kajian RCFA saat terjadi gangguan mesin beruntun di beberapa UL.',
    penyebabRisiko: 'Rasio jumlah System Owner terhadap total unit mesin pembangkit di 4 UL belum seimbang.',
    dampak: 'Tindakan korektif permanen tertunda dan berpotensi memicu gangguan berulang.',
    mitigasi: 'Standardisasi template RCFA cepat, redistribusi beban analisis CBM antar-engineer, dan program sertifikasi engineer muda.',
    kategoriMitigasi: 'Redistribusi Beban Kerja',
    pic: 'Assistant Manager Engineering',
    statusMitigasi: 'Dalam Proses',
    likelihood: 3,
    impact: 4,
    keterangan: 'Monitoring penyelesaian RCFA <= 14 hari',
  },
];
