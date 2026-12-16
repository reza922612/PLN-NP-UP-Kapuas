import { AiModelId, AiQuickCategory, AiSettingsConfig, UserRole } from '../types';

export const SIMAP_AI_MODELS: Array<{
  id: AiModelId;
  label: string;
  description: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Default)',
    description: 'Model penalaran utama SIMAP untuk analisis mendalam, WLA/FTK, dan penyusunan dokumen.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    description: 'Model respons cepat dan hemat kuota untuk pencarian cepat dan tanya-jawab ringan.',
  },
];

export const DEFAULT_AI_SETTINGS_CONFIG: AiSettingsConfig = {
  settingId: 'config',
  enabled: true,
  model: 'gemini-4-hydrogen',
  systemPrompt: '',
  allowedRoles: {
    super_admin: true,
    admin: true,
    viewer: true,
    employee: true,
  },
  knowledgeScopes: {
    sop: true,
    regulasi: true,
    perdir: true,
    publications: true,
    ksf: true,
    cop: true,
    inovasi: true,
  },
  dailyQuotaPerUser: 60,
  maxInputChars: 4000,
  retentionDays: 30,
};

export interface AiQuickCategoryDef {
  id: AiQuickCategory;
  label: string;
  shortLabel: string;
  description: string;
  allowedRoles: UserRole[];
  prompts: string[];
}

export const AI_QUICK_CATEGORIES: AiQuickCategoryDef[] = [
  {
    id: 'DATA_PEGAWAI',
    label: 'Data Pegawai',
    shortLabel: 'Pegawai',
    description: 'Profil, komposisi pegawai, grade, masa jabatan >3 tahun, sertifikasi, dan TAD.',
    allowedRoles: ['super_admin', 'admin', 'viewer', 'employee'],
    prompts: [
      'Rekap komposisi pegawai UP Kapuas per unit kerja & status kepegawaian beserta grafik.',
      'Siapa saja pegawai yang masa jabatannya melewati 3 tahun dan perlu evaluasi jabatan?',
      'Daftar sertifikasi pegawai yang akan kedaluwarsa dalam 30 hari ke depan atau sudah habis.',
    ],
  },
  {
    id: 'WORKFORCE_PLANNING',
    label: 'Workforce Planning (WLA & FTK)',
    shortLabel: 'WLA & FTK',
    description: 'Analisis beban kerja (WLA), FTE, waktu kerja efektif, FTK Ideal, dan gap TAD.',
    allowedRoles: ['super_admin', 'admin', 'viewer'],
    prompts: [
      'Analisis hasil WLA aktif: unit/bidang mana yang mengalami kekurangan dan kelebihan personel?',
      'Bandingkan Kebutuhan WLA vs Pegawai Existing (PLN & TAD) serta FTK Ideal per unit dalam grafik.',
      'Buatkan draf Laporan Kajian FTK dan WLA UP Kapuas berdasarkan data kajian aktif.',
    ],
  },
  {
    id: 'ADMINISTRASI',
    label: 'Administrasi & Regulasi',
    shortLabel: 'Administrasi',
    description: 'SPPD, Nomor Surat/BA, Mutasi, SOP, Regulasi, Peraturan Direksi, dan draf surat.',
    allowedRoles: ['super_admin', 'admin', 'viewer', 'employee'],
    prompts: [
      'Buatkan draf Nota Dinas pengajuan kegiatan operasional UP Kapuas.',
      'Cari SOP, Regulasi, atau Peraturan Direksi terkait operasional / SDM yang tersedia di SIMAP.',
      'Ringkas status pengajuan SPPD dan penerbitan Nomor Surat & Berita Acara terkini.',
    ],
  },
  {
    id: 'GENERAL_AFFAIRS',
    label: 'General Affairs (GA & ATK)',
    shortLabel: 'GA & ATK',
    description: 'Kendaraan dinas, peminjaman, stok & anggaran ATK, serta Data Pertanahan.',
    allowedRoles: ['super_admin', 'admin', 'viewer', 'employee'],
    prompts: [
      'Item ATK mana yang saat ini stoknya kritis atau di bawah batas minimum per unit?',
      'Ringkas status armada kendaraan dinas dan peminjaman kendaraan yang aktif saat ini.',
      'Bagaimana status sertifikat tanah / aset pertanahan UP Kapuas pada modul Data Pertanahan?',
    ],
  },
  {
    id: 'CSR_TJSL',
    label: 'CSR / TJSL & Publikasi',
    shortLabel: 'TJSL & CoP',
    description: 'Agenda Kegiatan TJSL, Berita, Pengumuman, KSF, CoP, dan Inovasi Pegawai.',
    allowedRoles: ['super_admin', 'admin', 'viewer', 'employee'],
    prompts: [
      'Ringkas Agenda Kegiatan TJSL dan publikasi berita UP Kapuas yang tercatat di SIMAP.',
      'Buatkan draf TOR / KAK Kegiatan dan pengumuman WhatsApp Group untuk agenda TJSL / KSF.',
      'Apa saja topik Knowledge Sharing Forum, CoP, dan Inovasi Pegawai terbaru di SIMAP?',
    ],
  },
  {
    id: 'ANALISIS_MANAJEMEN',
    label: 'Analisis Manajemen',
    shortLabel: 'Eksekutif',
    description: 'Ringkasan eksekutif SDM, pembangkit, kesiapan unit, dan rekomendasi strategis.',
    allowedRoles: ['super_admin', 'admin', 'viewer'],
    prompts: [
      'Susun Ringkasan Eksekutif kondisi SDM, TAD, WLA, sertifikasi, dan daya pembangkit UP Kapuas.',
      'Identifikasi risiko beban kerja (WLA Risk) tertinggi beserta rekomendasi mitigasinya.',
      'Buat materi presentasi ringkas kondisi ketenagakerjaan UP Kapuas untuk rapat manajemen.',
    ],
  },
];

export const EMPLOYEE_SELF_SERVICE_PROMPTS: Record<string, string[]> = {
  DATA_PEGAWAI: [
    'Tampilkan ringkasan profil kepegawaian, grade, dan masa berlaku sertifikasi saya.',
    'Kapan tanggal mulai jabatan saya saat ini dan apakah ada sertifikat yang perlu diperbarui?',
  ],
  ADMINISTRASI: [
    'Bagaimana status pengajuan SPPD dan nomor surat saya yang tercatat di SIMAP?',
    'Buatkan draf Surat Penugasan atau Nota Dinas sederhana untuk keperluan tugas unit saya.',
    'Cari SOP atau Peraturan Direksi yang tersedia di SIMAP untuk bidang saya.',
  ],
  GENERAL_AFFAIRS: [
    'Bagaimana status pengajuan peminjaman kendaraan dinas atau pengambilan ATK saya?',
    'Apa saja langkah mengajukan peminjaman kendaraan dinas melalui SIMAP?',
  ],
  CSR_TJSL: [
    'Apa jadwal Knowledge Sharing Forum, CoP, atau Agenda TJSL terbaru di UP Kapuas?',
    'Buatkan draf pengumuman WhatsApp Group untuk sosialisasi internal bidang kami.',
  ],
};

export interface SimapModuleAuditItem {
  moduleName: string;
  collectionOrRoute: string;
  status: 'active' | 'restricted' | 'unavailable';
  aiScopeNote: string;
}

export const SIMAP_MODULE_AUDIT_LIST: SimapModuleAuditItem[] = [
  {
    moduleName: 'Dashboard Executive & Data Pembangkit',
    collectionOrRoute: 'units, power_plants',
    status: 'active',
    aiScopeNote: 'Terintegrasi untuk ringkasan unit, DMN, beban puncak, dan demografi SDM.',
  },
  {
    moduleName: 'Data Pegawai, Sertifikasi, Pendidikan, Pelatihan, Jabatan & Grade',
    collectionOrRoute: 'employees + employee_*',
    status: 'active',
    aiScopeNote: 'Terintegrasi dengan RBAC ketat (role Pegawai hanya dapat mengakses data miliknya).',
  },
  {
    moduleName: 'Penilaian Semester Pegawai',
    collectionOrRoute: 'employee_evaluations',
    status: 'restricted',
    aiScopeNote: 'Sesuai aturan Firestore, hanya Admin/Super Admin (rekap) atau Pegawai pemilik akun.',
  },
  {
    moduleName: 'Tenaga Alih Daya (TAD)',
    collectionOrRoute: 'tad_employees, tad_vendors',
    status: 'active',
    aiScopeNote: 'Terintegrasi untuk Viewer/Admin/Super Admin (jumlah TAD, vendor, atasan, sertifikat).',
  },
  {
    moduleName: 'Struktur Organisasi & Mutasi Unit/Jabatan',
    collectionOrRoute: 'org_structures, employee_mutations',
    status: 'active',
    aiScopeNote: 'Terintegrasi untuk membaca struktur jabatan dan status mutasi.',
  },
  {
    moduleName: 'FTK Ideal & Work Load Analysis (WLA)',
    collectionOrRoute: 'ftk_*, wla_* + wlaEngine.ts',
    status: 'active',
    aiScopeNote: 'Menggunakan kalkulasi resmi wlaEngine.ts (FTE, waktu efektif, gap, risiko, kajian).',
  },
  {
    moduleName: 'Pengajuan SPPD, Nomor Surat & Berita Acara',
    collectionOrRoute: 'sppd_requests, letter_number_requests',
    status: 'active',
    aiScopeNote: 'Terintegrasi sesuai kepemilikan/RBAC pengguna (mode baca & draf dokumen).',
  },
  {
    moduleName: 'Kendaraan Dinas, Tracking & Pengelolaan ATK',
    collectionOrRoute: 'vehicles, vehicle_loans, atk_*',
    status: 'active',
    aiScopeNote: 'Terintegrasi untuk memantau armada, peminjaman aktif, stok kritis, dan pagu ATK.',
  },
  {
    moduleName: 'Data Pertanahan UP Kapuas',
    collectionOrRoute: 'land_records, land_districts',
    status: 'active',
    aiScopeNote: 'Terintegrasi untuk Viewer/Admin/Super Admin (sertifikat tanah, remark masa berlaku).',
  },
  {
    moduleName: 'Knowledge Base, SOP, Regulasi, Perdir & Publikasi TJSL',
    collectionOrRoute: 'sop_documents, regulations, board_regulations, knowledge_sharing_forums, community_of_practices, innovations, public_publications',
    status: 'active',
    aiScopeNote: 'Dapat dicari AI dan difilter melalui pengaturan Knowledge Scope oleh Admin.',
  },
  {
    moduleName: 'Contract Monitoring, Vendor SLA & RKA Operasional',
    collectionOrRoute: 'Belum tersedia di SIMAP',
    status: 'unavailable',
    aiScopeNote: 'AI diinstruksikan menyatakan belum tersedia di SIMAP jika ditanyakan.',
  },
  {
    moduleName: 'Realisasi Dana CSR / UMK / Penerima Manfaat TJSL',
    collectionOrRoute: 'Sebatas Agenda Kegiatan TJSL pada public_publications',
    status: 'unavailable',
    aiScopeNote: 'Data transaksi/dana TJSL belum tersedia di SIMAP; hanya agenda kegiatan yang terbaca.',
  },
];
