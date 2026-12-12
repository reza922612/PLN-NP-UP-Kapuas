import {
  CvPresetType,
  CvSectionConfig,
  EducationLevel,
  EducationStatus,
  EvaluationSemester,
  EvaluationStatus,
  GradeChangeType,
  PositionChangeType,
} from '../types';

export const EDUCATION_LEVELS: EducationLevel[] = [
  'TK',
  'SD',
  'SMP',
  'SMA',
  'SMK',
  'Sederajat',
  'Diploma',
  'D1',
  'D2',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
  'Pendidikan lainnya',
];

export const EDUCATION_LEVEL_RANK: Record<string, number> = {
  TK: 1,
  SD: 2,
  SMP: 3,
  SMA: 4,
  SMK: 4,
  Sederajat: 4,
  D1: 5,
  D2: 6,
  Diploma: 7,
  D3: 7,
  D4: 8,
  S1: 8,
  S2: 9,
  S3: 10,
  'Pendidikan lainnya': 0,
};

export const EDUCATION_STATUS_OPTIONS: EducationStatus[] = [
  'Lulus',
  'Sedang Menempuh',
  'Tidak Selesai',
];

export interface TrainingFieldSpec {
  key:
    | 'nip'
    | 'nama'
    | 'updl'
    | 'jnspermintaandiklat'
    | 'kodeJudul'
    | 'namaJudul'
    | 'jnspenyelenggaraandiklat'
    | 'rTglMulai'
    | 'rTglSelesai'
    | 'unitLevel1'
    | 'kehadiran'
    | 'statusRealisasi'
    | 'nilai'
    | 'gradeNilai'
    | 'kelulusan'
    | 'kodeSertifikat'
    | 'tglPenyelesaian'
    | 'email'
    | 'personelArea';
  header: string;
  required: boolean;
  isDate?: boolean;
  aliases: string[];
}

export const TRAINING_19_FIELD_SPECS: TrainingFieldSpec[] = [
  {
    key: 'nip',
    header: 'NIP',
    required: true,
    aliases: ['nip', 'nomor induk pegawai', 'nipeg', 'no pegawai', 'employee id'],
  },
  {
    key: 'nama',
    header: 'NAMA',
    required: false,
    aliases: ['nama', 'nama pegawai', 'full name', 'nama peserta'],
  },
  {
    key: 'updl',
    header: 'UPDL',
    required: false,
    aliases: ['updl', 'unit pelaksana diklat', 'pusdiklat', 'penyelenggara updl'],
  },
  {
    key: 'jnspermintaandiklat',
    header: 'Jnspermintaandiklat',
    required: false,
    aliases: ['jnspermintaandiklat', 'jenis permintaan diklat', 'jenis permintaan', 'permintaan diklat'],
  },
  {
    key: 'kodeJudul',
    header: 'Kode Judul',
    required: false,
    aliases: ['kode judul', 'kode_judul', 'kodejudul', 'kode diklat', 'kode pelatihan'],
  },
  {
    key: 'namaJudul',
    header: 'Nama Judul',
    required: true,
    aliases: ['nama judul', 'nama_judul', 'namajudul', 'judul pelatihan', 'nama pelatihan', 'judul diklat', 'judul'],
  },
  {
    key: 'jnspenyelenggaraandiklat',
    header: 'Jnspenyelenggaraandiklat',
    required: false,
    aliases: ['jnspenyelenggaraandiklat', 'jenis penyelenggaraan diklat', 'jenis penyelenggaraan', 'metode diklat'],
  },
  {
    key: 'rTglMulai',
    header: 'R.Tgl_Mulai',
    required: false,
    isDate: true,
    aliases: ['r.tgl_mulai', 'rtglmulai', 'r tgl mulai', 'tgl mulai', 'tanggal mulai', 'start date'],
  },
  {
    key: 'rTglSelesai',
    header: 'R.Tgl_Selesai',
    required: false,
    isDate: true,
    aliases: ['r.tgl_selesai', 'rtglselesai', 'r tgl selesai', 'tgl selesai', 'tanggal selesai', 'end date'],
  },
  {
    key: 'unitLevel1',
    header: 'Unit_Level1',
    required: false,
    aliases: ['unit_level1', 'unit level1', 'unit level 1', 'unit pelaksana', 'unit'],
  },
  {
    key: 'kehadiran',
    header: 'Kehadiran',
    required: false,
    aliases: ['kehadiran', 'absensi', 'persentase kehadiran', 'hadir'],
  },
  {
    key: 'statusRealisasi',
    header: 'Status Realisasi',
    required: false,
    aliases: ['status realisasi', 'status_realisasi', 'realisasi', 'status'],
  },
  {
    key: 'nilai',
    header: 'Nilai',
    required: false,
    aliases: ['nilai', 'skor', 'score', 'nilai akhir'],
  },
  {
    key: 'gradeNilai',
    header: 'Grade Nilai',
    required: false,
    aliases: ['grade nilai', 'grade_nilai', 'grade', 'huruf mutu'],
  },
  {
    key: 'kelulusan',
    header: 'Kelulusan',
    required: false,
    aliases: ['kelulusan', 'status kelulusan', 'lulus'],
  },
  {
    key: 'kodeSertifikat',
    header: 'Kode Sertifikat',
    required: false,
    aliases: ['kode sertifikat', 'kode_sertifikat', 'nomor sertifikat', 'no sertifikat'],
  },
  {
    key: 'tglPenyelesaian',
    header: 'Tgl_Penyelesaian',
    required: false,
    isDate: true,
    aliases: ['tgl_penyelesaian', 'tgl penyelesaian', 'tanggal penyelesaian', 'completion date'],
  },
  {
    key: 'email',
    header: 'Email',
    required: false,
    aliases: ['email', 'email korporat', 'alamat email'],
  },
  {
    key: 'personelArea',
    header: 'Personel Area',
    required: false,
    aliases: ['personel area', 'personel_area', 'personnel area', 'area kerja', 'sub unit'],
  },
];

export const EVALUATION_SEMESTERS: EvaluationSemester[] = ['Semester 1', 'Semester 2'];

export const EVALUATION_PREDIKAT_OPTIONS: string[] = [
  'Istimewa',
  'Sangat Baik',
  'Baik',
  'Cukup',
  'Perlu Perbaikan',
  'Kurang',
];

export const EVALUATION_STATUS_OPTIONS: EvaluationStatus[] = [
  'Final',
  'Tervalidasi',
  'Review',
  'Draft',
];

export const POSITION_CHANGE_TYPES: PositionChangeType[] = [
  'Promosi',
  'Mutasi',
  'Rotasi',
  'Penugasan',
  'Perubahan Struktur Organisasi',
  'Penyesuaian Jabatan',
  'Lainnya',
];

export const GRADE_CHANGE_TYPES: GradeChangeType[] = [
  'Kenaikan Grade',
  'Penyesuaian Grade',
  'Promosi Grade',
  'Penetapan Awal',
  'Lainnya',
];

export interface CvPresetMeta {
  id: CvPresetType;
  label: string;
  description: string;
  config: CvSectionConfig;
}

export const CV_PRESETS: CvPresetMeta[] = [
  {
    id: 'lengkap',
    label: 'CV Lengkap',
    description: 'Seluruh data pribadi, keluarga, kepegawaian, pendidikan, pelatihan, penilaian semester, jabatan, grade & sertifikasi.',
    config: {
      preset: 'lengkap',
      includePhoto: true,
      includeProfilProfesional: true,
      includeDataPribadi: true,
      includeDataKeluarga: true,
      includeDataKepegawaian: true,
      includePendidikan: true,
      includePelatihan: true,
      includeJabatan: true,
      includeGrade: true,
      includePenilaian: true,
      includeSertifikasi: true,
      includeIdentitasLegal: true,
      includeKontakPribadi: true,
      includeAlamatTtl: true,
    },
  },
  {
    id: 'ringkas',
    label: 'CV Ringkas',
    description: 'Ringkasan profil 1–2 halaman untuk tinjauan cepat pimpinan atau penugasan.',
    config: {
      preset: 'ringkas',
      includePhoto: true,
      includeProfilProfesional: true,
      includeDataPribadi: true,
      includeDataKeluarga: false,
      includeDataKepegawaian: true,
      includePendidikan: true,
      includePelatihan: true,
      includeJabatan: true,
      includeGrade: false,
      includePenilaian: false,
      includeSertifikasi: false,
      includeIdentitasLegal: false,
      includeKontakPribadi: false,
      includeAlamatTtl: false,
      maxTrainings: 5,
    },
  },
  {
    id: 'profesional',
    label: 'CV Profesional',
    description: 'Format korporat PT PLN Nusantara Power berfokus pada jabatan, kompetensi & pendidikan.',
    config: {
      preset: 'profesional',
      includePhoto: true,
      includeProfilProfesional: true,
      includeDataPribadi: true,
      includeDataKeluarga: false,
      includeDataKepegawaian: true,
      includePendidikan: true,
      includePelatihan: true,
      includeJabatan: true,
      includeGrade: true,
      includePenilaian: false,
      includeSertifikasi: true,
      includeIdentitasLegal: false,
      includeKontakPribadi: true,
      includeAlamatTtl: false,
      maxTrainings: 12,
    },
  },
  {
    id: 'pelatihan',
    label: 'CV dengan Riwayat Pelatihan',
    description: 'Menyoroti seluruh riwayat pembelajaran, kelulusan diklat, nilai, dan kode sertifikat.',
    config: {
      preset: 'pelatihan',
      includePhoto: true,
      includeProfilProfesional: true,
      includeDataPribadi: true,
      includeDataKeluarga: false,
      includeDataKepegawaian: true,
      includePendidikan: true,
      includePelatihan: true,
      includeJabatan: false,
      includeGrade: false,
      includePenilaian: false,
      includeSertifikasi: true,
      includeIdentitasLegal: false,
      includeKontakPribadi: true,
      includeAlamatTtl: false,
    },
  },
  {
    id: 'jabatan_grade',
    label: 'CV dengan Riwayat Jabatan dan Grade',
    description: 'Menyoroti perjalanan karier, mutasi/promosi jabatan, dan historis perubahan grade.',
    config: {
      preset: 'jabatan_grade',
      includePhoto: true,
      includeProfilProfesional: true,
      includeDataPribadi: true,
      includeDataKeluarga: false,
      includeDataKepegawaian: true,
      includePendidikan: true,
      includePelatihan: false,
      includeJabatan: true,
      includeGrade: true,
      includePenilaian: false,
      includeSertifikasi: false,
      includeIdentitasLegal: false,
      includeKontakPribadi: true,
      includeAlamatTtl: false,
    },
  },
];
