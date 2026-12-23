export type UserRole = 'super_admin' | 'admin' | 'viewer' | 'employee';
export type AtkRole = 'super_admin' | 'admin_up' | 'admin_unit' | 'manager' | 'pegawai';
export type EmployeeStatus = 'Pegawai Organik' | 'Pegawai Tugas Khusus' | 'Tenaga Alih Daya';
export type CompanyName = 'PT PLN Nusantara Power' | 'PT PLN (Persero)' | 'PT PLN Paguntaka Cahaya Nusantara' | 'PT Mitra Karya Prima';
export type ThemeMode = 'light' | 'dark';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  atkRole?: AtkRole;
  displayName: string;
  unitId?: string;
  employeeId?: string;
  themePreference?: ThemeMode;
  createdAt: any;
}

export type FamilyRelationship = 'Istri/Suami' | 'Anak Kandung';
export type HealthCoverageStatus = 'Dijamin' | 'Tidak Dijamin';

export interface FamilyMember {
  id?: string;
  nama: string;
  hubunganKeluarga: FamilyRelationship;
  tanggalLahir: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  jaminanKesehatan: HealthCoverageStatus;
  noKPS?: string;
}

export interface Employee {
  id?: string;
  fullName: string;
  nip: string;
  unitPelaksana: string;
  subUnit: string;
  jabatanLengkap: string;
  atasanId?: string | null;
  atasanNama?: string;
  atasanJabatan?: string;
  personGrade: string;
  positionGrade: string;
  tanggalMasuk: string;
  tanggalCalonPegawai: string;
  emailKorporat: string;
  alamatLengkap: string;
  tanggalLahir: string;
  tanggalMulaiJabatan: string;
  masaJabatan?: string;
  tanggalPengangkatan: string;
  tanggalBerakhirBekerja?: string;
  tanggalPensiunNormal: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  agama: string;
  noTelepon: string;
  noNPWP: string;
  noKTP: string;
  noBPJSKesehatan: string;
  noBPJSKetenagakerjaan: string;
  noKPS?: string;
  pendidikanTerakhir: string;
  status: EmployeeStatus;
  perusahaan: CompanyName;
  placementStatus?: 'Aktif' | 'Mutasi Keluar' | 'Pensiun';
  bidang?: string;
  externalEntity?: string | null;
  lastMutationId?: string | null;
  lastMutationDate?: string | null;
  lastMutationSkNumber?: string | null;
  photoUrl?: string;
  dossierUrl?: string;
  familyMembers?: FamilyMember[];
  // History collections can be separate but for the form we'll handle them
  trainings?: Training[];
  certifications?: Certification[];
  scannedDocuments?: ScannedDocument[];
  createdAt: any;
  updatedAt: any;
}

export interface ScannedDocument {
  id?: string;
  title: string;
  category: string;
  fileUrl: string;
  scannedAt: string;
  notes?: string;
}

export interface Training {
  id?: string;
  employeeId?: string;
  namaPelatihan: string;
  tanggalPelaksanaan: string;
  certificateUrl?: string;
}

export interface Certification {
  id?: string;
  employeeId?: string;
  namaSertifikasi: string;
  unit?: string;
  tanggalPelaksanaan: string;
  masaBerlaku: string;
  certificateUrl?: string | null;
}

export interface Machine {
  namaMesin: string;
  typeMesin: string;
  nomorSeri: string;
  dayaMampuNominal: number;
  bebanPuncak: number;
  jenisMesin: 'PLTD' | 'PLTG' | 'PLTU' | string;
  sistem: 'Sistem Khatulistiwa' | 'Sistem Ketapang' | 'Sistem Putusibau' | string;
}

export interface Unit {
  id?: string;
  namaUnitLayananPusatListrik: string;
  alamat: string;
  latitude?: number;
  longitude?: number;
  mesin: Machine[];
  photoUrl?: string;
  createdAt: any;
}

export interface Company {
  id?: string;
  name: string;
  description?: string;
}

export interface OrgNode {
  id: string;
  name: string;
  title: string;
  level: number; // 0: Manager, 1: Assistant Manager, 2: Team Leader, 3: Staff
  children?: OrgNode[];
  employeeId?: string;
}

export type ActivityAction = 'CREATE' | 'UPDATE' | 'DELETE';
export type ActivityEntityType =
  | 'employee'
  | 'mutation'
  | 'unit'
  | 'system'
  | 'sppd'
  | 'knowledge'
  | 'publikasi'
  | 'vehicle'
  | 'letter_number'
  | 'atk'
  | 'org_structure'
  | 'ftk_ideal'
  | 'workforce_planning'
  | 'wla'
  | 'tad'
  | 'land_record'
  | 'employee_history'
  | 'power_plant'
  | 'social_media'
  | 'ai_assistant'
  | 'csr_gallery';

export type PowerPlantSystem =
  | 'Sistem Khatulistiwa'
  | 'Sistem Ketapang'
  | 'Sistem Putussibau'
  | string;

export type PowerPlantType = 'PLTD' | 'PLTG' | string;

export interface PowerPlantNode {
  id?: string;
  plantId: string;
  namaPembangkit: string;
  unitLayanan: string;
  sistemKelistrikan: PowerPlantSystem;
  jenisPembangkit: PowerPlantType;
  dmnKw: number;
  bebanPuncakKw: number;
  alamat: string;
  latitude: number;
  longitude: number;
  showOnLanding: boolean;
  sortOrder?: number;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ActivityLog {
  id?: string;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId: string;
  entityName: string;
  description: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole?: string;
  createdAt: any;
}

export interface PublicEmployeeVerification {
  employeeId: string;
  fullName: string;
  nip: string;
  jabatanLengkap?: string;
  unitPelaksana: string;
  subUnit?: string;
  status: EmployeeStatus;
  perusahaan: CompanyName | string;
  photoUrl?: string | null;
  verifiedStatus: 'ACTIVE' | 'INACTIVE';
  updatedAt: any;
}

export interface PublicUnitSummary {
  id: string;
  name: string;
  address: string;
  machinesCount: number;
  capacityKW: number;
  peakLoadKW: number;
  systems: string[];
  machineTypes: string[];
}

export interface PublicStats {
  statId: string;
  totalEmployees: number;
  organicCount: number;
  taskForceCount: number;
  subcontractCount: number;
  totalUnits: number;
  totalMachines: number;
  totalCapacityKW: number;
  totalPeakLoadKW: number;
  systemBreakdown?: Record<string, { machines: number; capacityKW: number; peakLoadKW: number }>;
  machineTypeBreakdown?: Record<string, { machines: number; capacityKW: number }>;
  unitSummaries?: PublicUnitSummary[];
  updatedAt: any;
}

export interface BiometricCredentialRecord {
  id: string;
  userId: string;
  email: string;
  credentialId: string;
  deviceName: string;
  rpId: string;
  authenticatorType: 'platform';
  createdAt: any;
  lastUsedAt: any;
}

export type SppdStatus =
  | 'Draft'
  | 'Submitted'
  | 'Menunggu Approval'
  | 'Approved'
  | 'Rejected'
  | 'Completed';

export type SppdType = 'SPPD Diklat' | 'SPPD Non Diklat';

export type SppdTransportType =
  | 'Pesawat (Angkutan Udara)'
  | 'Bus / Taksi (Angkutan Darat)'
  | 'Kendaraan Dinas';

export type SppdUnitWork =
  | 'UP Kapuas'
  | 'ULPLTD Sei Raya'
  | 'ULPLTG/D Siantan'
  | 'ULPLTD Sanggau dan Sintang'
  | 'ULPLTD Ketapang';

export interface SppdAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  uploadedAt: string;
}

export interface SppdRequest {
  id?: string;
  requestNumber: string;
  applicantUid: string;
  applicantEmail: string;
  employeeId?: string | null;
  namaPegawai: string;
  nip: string;
  jabatan: string;
  bidang: string;
  unitKerja: SppdUnitWork;
  jenisSppd: SppdType;
  judulPerjalanan: string;
  tanggalKeberangkatan: string;
  tanggalKembali: string;
  nomorPrk: string;
  nomorCoa: string;
  jenisTransportasi: SppdTransportType;
  kotaKeberangkatan: string;
  kotaTujuan: string;
  dokumenPendukung: SppdAttachment[];
  status: SppdStatus;
  nomorWhatsapp?: string | null;
  whatsappStatus?: WhatsAppNotificationStatus | null;
  whatsappProvider?: string | null;
  whatsappMessageId?: string | null;
  whatsappError?: string | null;
  whatsappSentAt?: string | null;
  approvalNotes?: string | null;
  approvedByName?: string | null;
  approvedByUid?: string | null;
  submittedAt?: any;
  createdAt: any;
  updatedAt: any;
}

export type BroadcastPriority = 'info' | 'important' | 'urgent';

export interface BroadcastAnnouncement {
  id?: string;
  title: string;
  message: string;
  priority: BroadcastPriority;
  isActive: boolean;
  senderUid: string;
  senderName: string;
  createdAt: any;
  updatedAt: any;
}

export type KsfExecutionMethod = 'Online' | 'Offline';

export interface KnowledgeSharingForum {
  id?: string;
  pemateriEmployeeId?: string | null;
  namaPemateri: string;
  pemateriNip?: string | null;
  pemateriUnit?: string | null;
  pemateriPhotoUrl?: string | null;
  judulMateri: string;
  tanggalPelaksanaan: string;
  lokasiPelaksanaan: string;
  metodePelaksanaan: KsfExecutionMethod;
  flyerUrl?: string | null;
  flyerFileName?: string | null;
  evidenceUrl?: string | null;
  evidenceFileName?: string | null;
  createdByUid: string;
  createdAt: any;
  updatedAt: any;
}

export interface CommunityOfPractice {
  id?: string;
  judulTopik: string;
  leaderEmployeeId?: string | null;
  namaLeader: string;
  leaderPhotoUrl?: string | null;
  bidang: string;
  tanggalPelaksanaan: string;
  lokasi?: string | null;
  ringkasan?: string | null;
  evidenceUrl?: string | null;
  evidenceFileName?: string | null;
  createdByUid: string;
  createdAt: any;
  updatedAt: any;
}

export type InnovationCategory =
  | 'Aplikasi'
  | 'Teknikal Supporting'
  | 'Pembangkitan'
  | 'Energi Baru Terbarukan (EBT)'
  | 'Breakthrough Idea'
  | 'Business Development';

export const INNOVATION_CATEGORIES: InnovationCategory[] = [
  'Aplikasi',
  'Teknikal Supporting',
  'Pembangkitan',
  'Energi Baru Terbarukan (EBT)',
  'Breakthrough Idea',
  'Business Development',
];

export interface InnovationRecord {
  id?: string;
  inovator1: string;
  inovator2: string;
  inovator3: string;
  inovatorEmployeeIds?: string[];
  inovator1PhotoUrl?: string | null;
  inovator2PhotoUrl?: string | null;
  inovator3PhotoUrl?: string | null;
  judulInovasi: string;
  kategoriInovasi: InnovationCategory;
  tanggalPelaksanaan?: string | null;
  ringkasan?: string | null;
  evidenceUrl?: string | null;
  evidenceFileName?: string | null;
  createdByUid: string;
  createdAt: any;
  updatedAt: any;
}

export interface SopDocument {
  id?: string;
  nomorDokumen: string;
  judul: string;
  bidang: string;
  tanggalBerlaku: string;
  ringkasan?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  createdByUid: string;
  createdAt: any;
  updatedAt: any;
}

export interface RegulationDocument {
  id?: string;
  nomorDokumen: string;
  judul: string;
  penerbit: string;
  tanggalBerlaku: string;
  ringkasan?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  createdByUid: string;
  createdAt: any;
  updatedAt: any;
}

export interface BoardRegulationDocument {
  id?: string;
  nomorDokumen: string;
  judul: string;
  tanggalBerlaku: string;
  ringkasan?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  createdByUid: string;
  createdAt: any;
  updatedAt: any;
}

export type KnowledgeSectionType =
  | 'knowledge-sharing'
  | 'cop'
  | 'inovasi'
  | 'sop'
  | 'regulasi'
  | 'peraturan-direksi';

export type PublicPublicationCategory = 'Berita' | 'Pengumuman' | 'Agenda Kegiatan TJSL';

export const PUBLIC_PUBLICATION_CATEGORIES: PublicPublicationCategory[] = [
  'Berita',
  'Pengumuman',
  'Agenda Kegiatan TJSL',
];

export interface PublicPublication {
  id?: string;
  kategori: PublicPublicationCategory;
  judul: string;
  tanggalKegiatan: string;
  lokasi: string;
  ringkasan: string;
  konten: string;
  penanggungJawab?: string | null;
  imageUrl?: string | null;
  imageFileName?: string | null;
  attachmentUrl?: string | null;
  attachmentFileName?: string | null;
  isPublished: boolean;
  createdByUid: string;
  createdByName?: string | null;
  createdAt: any;
  updatedAt: any;
}

export type VehicleStatus = 'Tersedia' | 'Sedang Dipinjam' | 'Perawatan';

export type VehicleType =
  | 'MPV'
  | 'SUV'
  | 'Double Cabin'
  | 'Sedan'
  | 'Bus / Minibus'
  | 'Pick Up / Operasional';

export interface VehicleUnit {
  id?: string;
  noPol: string;
  namaKendaraan: string;
  jenisKendaraan: VehicleType | string;
  kapasitasPenumpang: number;
  unitKerja: string;
  status: VehicleStatus;
  tahun?: string | null;
  kmTerakhir: number;
  createdAt: any;
  updatedAt: any;
}

export type DriverStatus = 'Aktif' | 'Cuti / Off';

export interface VehicleDriver {
  id?: string;
  namaDriver: string;
  noHp: string;
  noSim: string;
  employeeId?: string | null;
  unitKerja: string;
  status: DriverStatus;
  createdAt: any;
  updatedAt: any;
}

export interface VehicleTrackingPoint {
  lat: number;
  lng: number;
  speedKmh?: number | null;
  heading?: number | null;
  accuracy?: number | null;
  recordedAt: string;
  note?: string | null;
}

export interface PerintahJalanData {
  tanggal: string;
  driverId?: string | null;
  driverNama: string;
  berangkatJam: string;
  kembaliJam: string;
  lamaDipergunakan: string;
  vehicleId?: string | null;
  kendaraanNoPol: string;
  kendaraanNama: string;
  keperluan: string;
  standKmAwal: number;
  standKmAkhir: number;
  jarakTempuh: number;
  picUid: string;
  picNama: string;
  issuedAt: string;
}

export type VehicleLoanStatus =
  | 'Menunggu Persetujuan'
  | 'Disetujui'
  | 'Perintah Jalan Terbit'
  | 'Sedang Berpergian'
  | 'Selesai'
  | 'Ditolak';

export interface VehicleLoanRequest {
  id?: string;
  loanNumber: string;
  nama: string;
  jumlahPenumpang: number;
  tujuan: string;
  tanggalDipergunakan: string;
  tanggalMulai?: string | null;
  tanggalAkhir?: string | null;
  bidang: string;
  keperluan: string;
  jamMulai?: string | null;
  jamSelesai?: string | null;
  durasiJam: string;
  pemohonEmployeeId?: string | null;
  pemohonNama: string;
  pemohonNip?: string | null;
  pemohonJabatan?: string | null;
  atasanLangsungEmployeeId?: string | null;
  atasanLangsungNama: string;
  atasanLangsungJabatan?: string | null;
  asmanBisnisSupportEmployeeId?: string | null;
  asmanBisnisSupportNama: string;
  asmanBisnisSupportJabatan?: string | null;
  perintahJalan?: PerintahJalanData | null;
  status: VehicleLoanStatus;
  nomorWhatsapp?: string | null;
  whatsappStatus?: WhatsAppNotificationStatus | null;
  whatsappProvider?: string | null;
  whatsappMessageId?: string | null;
  whatsappError?: string | null;
  whatsappSentAt?: string | null;
  rejectionReason?: string | null;
  isTrackingActive?: boolean;
  currentLat?: number | null;
  currentLng?: number | null;
  currentSpeedKmh?: number | null;
  lastLocationLabel?: string | null;
  trackingUpdatedAt?: string | null;
  trackingHistory?: VehicleTrackingPoint[];
  createdByUid: string;
  createdByEmail: string;
  createdAt: any;
  updatedAt: any;
}

export type LetterCode = 'SKT' | 'BA' | 'BAPP' | 'BATK';

export type LetterClassificationCode = 'KEU.01.02' | 'ORG.00.02' | 'SDM.15.01';

export type LetterUnitCode = 'UPKS' | 'ULSR' | 'ULST' | 'ULKP' | 'ULSS';

export type LetterRequestStatus = 'Diterbitkan' | 'Dibatalkan';

export type WhatsAppNotificationStatus = 'Menunggu Pengiriman' | 'Terkirim' | 'Gagal';

export interface LetterNumberCounter {
  id?: string;
  counterId: string;
  unitKode: LetterUnitCode;
  tahun: number;
  lastSequence: number;
  lastRequestId: string;
  updatedAt: any;
}

export interface LetterNumberRequest {
  id?: string;
  requestId: string;
  counterId: string;
  sequenceNumber: number;
  sequenceLabel: string;
  nomorSurat: string;
  applicantEmployeeId?: string | null;
  namaPengaju: string;
  nip: string;
  bidang: string;
  tanggalPengajuan: string;
  nomorWhatsapp: string;
  kodeSurat: LetterCode;
  kodeKlasifikasi: LetterClassificationCode;
  unitKode: LetterUnitCode;
  unitLabel: string;
  tahun: number;
  perihal?: string | null;
  status: LetterRequestStatus;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  whatsappStatus: WhatsAppNotificationStatus;
  whatsappProvider?: string | null;
  whatsappMessageId?: string | null;
  whatsappError?: string | null;
  whatsappSentAt?: string | null;
  createdByUid: string;
  createdByEmail: string;
  createdAt: any;
  updatedAt: any;
}

export type MutationType = 'Internal' | 'Eksternal' | 'Pensiun';
export type ExternalMutationDirection = 'Masuk' | 'Keluar';
export type MutationCategory =
  | 'Mutasi Unit'
  | 'Mutasi Jabatan'
  | 'Mutasi Unit dan Jabatan'
  | 'Pensiun / Purna Tugas';
export type MutationApprovalStatus =
  | 'Menunggu Persetujuan'
  | 'Disetujui'
  | 'Diterapkan'
  | 'Ditolak';

export interface MutationAttachment {
  name: string;
  url: string;
  size?: number;
  type?: string;
  uploadedAt: string;
}

export interface MutationCorrectionEntry {
  correctedAt: string;
  correctedByUid: string;
  correctedByName: string;
  reason: string;
  previousSummary: string;
  newSummary: string;
}

export interface EmployeeMutation {
  id?: string;
  mutationId: string;
  dedupeKey: string;
  employeeId: string;
  employeeNip: string;
  employeeName: string;
  jenisMutasi: MutationType;
  arahMutasi?: ExternalMutationDirection | null;
  subJenisMutasi: string;
  kategoriMutasi: MutationCategory;
  // Snapshot Before
  jabatanSebelumnya: string;
  bidangSebelumnya: string;
  unitKerjaSebelumnya: string;
  statusKepegawaianSebelumnya: EmployeeStatus;
  perusahaanSebelumnya: string;
  // Target After
  jabatanBaru: string;
  bidangBaru: string;
  unitKerjaBaru: string;
  statusKepegawaianBaru: EmployeeStatus;
  entitasEksternal?: string | null;
  // SK & Metadata
  effectiveDate: string;
  nomorSk: string;
  tanggalSk: string;
  alasanMutasi: string;
  dokumenPendukung?: MutationAttachment | null;
  // Workflow & Automation
  status: MutationApprovalStatus;
  appliedToEmployee: boolean;
  appliedAt?: string | null;
  rejectionReason?: string | null;
  approvalNotes?: string | null;
  approvedByUid?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  // Audit & Correction Trail
  correctionHistory?: MutationCorrectionEntry[];
  createdByUid: string;
  createdByEmail: string;
  createdByName: string;
  createdAt: any;
  updatedAt: any;
}

export type AtkUnitWork =
  | 'UP Kapuas'
  | 'ULPLTD Sei Raya'
  | 'ULPLTG/D Siantan'
  | 'ULPLTD Ketapang'
  | 'ULPLTD Sanggau dan Sintang';

export type AtkItemStatus = 'Aktif' | 'Nonaktif';
export type AtkStockHealthStatus = 'Habis' | 'Kritis' | 'Menipis' | 'Aman';

export interface AtkCategory {
  id?: string;
  categoryId: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  sortOrder?: number;
  createdByUid: string;
  createdAt: any;
  updatedAt: any;
}

export interface AtkItem {
  id?: string;
  itemId: string;
  kodeAtk: string;
  namaAtk: string;
  kategoriAtk: string;
  spesifikasi: string;
  satuan: string;
  stokAwal: number;
  currentStock: number;
  stokMinimum: number;
  hargaSatuanTerakhir: number;
  unitKerja: AtkUnitWork;
  lokasiPenyimpanan: string;
  status: AtkItemStatus;
  createdByUid: string;
  createdByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface AtkAttachment {
  name: string;
  url: string;
  size?: number;
  type?: string;
  uploadedAt: string;
}

export interface AtkPurchaseLineItem {
  itemId: string;
  kodeAtk: string;
  namaAtk: string;
  kategoriAtk: string;
  satuan: string;
  jumlah: number;
  hargaSatuan: number;
  subtotal: number;
}

export interface AtkPurchase {
  id?: string;
  purchaseId: string;
  nomorTransaksi: string;
  dedupeKey: string;
  unitKerja: AtkUnitWork;
  tanggalPembelian: string;
  items: AtkPurchaseLineItem[];
  totalItemQty: number;
  totalBiaya: number;
  namaToko: string;
  nomorNota: string;
  nomorPrkCoa?: string | null;
  sumberAnggaran: string;
  dokumenBukti?: AtkAttachment | null;
  keterangan?: string | null;
  createdByUid: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: any;
  updatedAt: any;
}

export type AtkUsageStatus = 'Menunggu Persetujuan' | 'Selesai' | 'Ditolak';

export interface AtkUsage {
  id?: string;
  usageId: string;
  nomorTransaksi: string;
  dedupeKey: string;
  unitKerja: AtkUnitWork;
  itemId: string;
  kodeAtk: string;
  namaAtk: string;
  kategoriAtk: string;
  satuan: string;
  jumlah: number;
  stokSebelum: number;
  stokSesudah: number;
  employeeId?: string | null;
  namaPegawai: string;
  nip: string;
  bidang: string;
  tanggalPengambilan: string;
  keperluan: string;
  status: AtkUsageStatus;
  approvedByUid?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  createdByUid: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: any;
  updatedAt: any;
}

export type AtkTransferStatus = 'Menunggu Konfirmasi' | 'Selesai' | 'Ditolak';

export interface AtkTransfer {
  id?: string;
  transferId: string;
  nomorTransaksi: string;
  dedupeKey: string;
  unitAsal: AtkUnitWork;
  unitTujuan: AtkUnitWork;
  itemIdAsal: string;
  itemIdTujuan?: string | null;
  kodeAtk: string;
  namaAtk: string;
  kategoriAtk: string;
  satuan: string;
  jumlah: number;
  tanggalTransfer: string;
  penanggungJawab: string;
  keterangan: string;
  buktiSerahTerima?: AtkAttachment | null;
  status: AtkTransferStatus;
  confirmedByUid?: string | null;
  confirmedByName?: string | null;
  confirmedAt?: string | null;
  rejectionReason?: string | null;
  createdByUid: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: any;
  updatedAt: any;
}

export type AtkOpnameStatus = 'Sesuai' | 'Menunggu Persetujuan' | 'Disetujui' | 'Ditolak';

export interface AtkStockOpname {
  id?: string;
  opnameId: string;
  nomorTransaksi: string;
  dedupeKey: string;
  unitKerja: AtkUnitWork;
  tanggalOpname: string;
  itemId: string;
  kodeAtk: string;
  namaAtk: string;
  kategoriAtk: string;
  satuan: string;
  stokSistem: number;
  stokFisik: number;
  selisih: number;
  keterangan: string;
  petugasPemeriksa: string;
  status: AtkOpnameStatus;
  alasanPenyesuaian?: string | null;
  approvedByUid?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  createdByUid: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: any;
  updatedAt: any;
}

export interface AtkBudgetAuditEntry {
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  previousPagu: number;
  newPagu: number;
  reason: string;
}

export interface AtkBudget {
  id?: string;
  budgetId: string;
  unitKerja: AtkUnitWork;
  tahun: number;
  paguAnggaran: number;
  catatan?: string | null;
  auditTrail?: AtkBudgetAuditEntry[];
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type AtkLedgerType =
  | 'Stok Awal'
  | 'Pembelian'
  | 'Pemakaian'
  | 'Transfer Masuk'
  | 'Transfer Keluar'
  | 'Penyesuaian';

export interface AtkLedgerEntry {
  id?: string;
  ledgerId: string;
  tanggalTransaksi: string;
  nomorTransaksi: string;
  unitKerja: AtkUnitWork;
  itemId: string;
  kodeAtk: string;
  namaAtk: string;
  kategoriAtk: string;
  satuan: string;
  jenisTransaksi: AtkLedgerType;
  stokMasuk: number;
  stokKeluar: number;
  saldoStok: number;
  keterangan: string;
  referenceId: string;
  petugasUid: string;
  petugasName: string;
  createdAt: any;
}

export interface CompanyProfileVideoConfig {
  settingId: string;
  videoUrl: string;
  thumbnailUrl?: string | null;
  landingTitle: string;
  landingSubtitle: string;
  loginTitle: string;
  loginDescription: string;
  durationLabel?: string | null;
  updatedByUid?: string;
  updatedByName?: string | null;
  updatedAt?: any;
}

export type OrgStructureMode = 'employee_data' | 'custom_structure';
export type OrgPositionStatus = 'Terisi' | 'Kosong' | 'Nonaktif';

export interface OrgPositionCategoryItem {
  id: string;
  label: string;
  tierRank: 0 | 1 | 2 | 3;
  isDefault?: boolean;
}

export interface OrgStructureNodeItem {
  nodeId: string;
  unitId: SppdUnitWork;
  positionTitle: string;
  categoryId: string;
  categoryLabel: string;
  tierRank: 0 | 1 | 2 | 3;
  bidang: string;
  status: OrgPositionStatus;
  employeeId?: string | null;
  displayName: string;
  nip?: string | null;
  photoUrl?: string | null;
  refJabatanResmi?: string | null;
  refBidangResmi?: string | null;
  refUnitResmi?: string | null;
  parentNodeId?: string | null;
  externalCoordinatorLabel?: string | null;
  sortOrder: number;
  allowDuplicateEmployee?: boolean;
  notes?: string | null;
}

export interface OrgStructureConfig {
  id?: string;
  unitCode: 'UPKS' | 'ULSR' | 'ULST' | 'ULKP' | 'ULSS';
  unitId: SppdUnitWork;
  mode: OrgStructureMode;
  categories: OrgPositionCategoryItem[];
  nodes: OrgStructureNodeItem[];
  excludedEmployeeIds: string[];
  version: number;
  lastChangeSummary?: string | null;
  updatedByUid: string;
  updatedByName: string;
  updatedByEmail: string;
  createdAt: any;
  updatedAt: any;
}

export interface OrgStructureRevision {
  id?: string;
  revisionId: string;
  unitCode: 'UPKS' | 'ULSR' | 'ULST' | 'ULKP' | 'ULSS';
  unitId: SppdUnitWork;
  version: number;
  actionType: 'CREATE' | 'UPDATE' | 'SYNC' | 'ROLLBACK';
  changeSummary: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  snapshot: {
    mode: OrgStructureMode;
    categories: OrgPositionCategoryItem[];
    nodes: OrgStructureNodeItem[];
    excludedEmployeeIds: string[];
  };
  createdAt: any;
}

export type FtkFulfillmentStatus =
  | 'Kekurangan Pegawai'
  | 'Formasi Terpenuhi'
  | 'Kelebihan Pegawai';

export type FtkWorkforceFulfillmentType =
  | 'Mutasi Internal'
  | 'Mutasi Eksternal'
  | 'Rekrutmen Pegawai'
  | 'Penggantian Pegawai'
  | 'Tenaga Alih Daya (TAD)'
  | 'Workforce Collaboration'
  | 'Pengembangan atau Redistribusi Pegawai'
  | 'Rencana Pemenuhan Lainnya';

export type FtkPlanProposalStatus =
  | 'Draft'
  | 'Diajukan'
  | 'Disetujui'
  | 'Direalisasikan'
  | 'Ditunda';

export interface FtkFormationRecord {
  id?: string;
  formationId: string;
  dedupeKey: string;
  nomorUrut: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  ftkIdeal: number;
  useManualEksisting: boolean;
  manualEksisting: number;
  manualAdjustmentNote?: string | null;
  keterangan?: string | null;
  isActive: boolean;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface FtkWorkforceScenario {
  id?: string;
  scenarioId: string;
  name: string;
  description?: string | null;
  targetYearStart: number;
  targetYearEnd: number;
  isBaseline: boolean;
  isActive: boolean;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface FtkWorkforcePlanItem {
  id?: string;
  planId: string;
  scenarioId: string;
  formationId?: string | null;
  unitKerja: SppdUnitWork;
  bidang: string;
  namaJabatan: string;
  rencanaPemenuhan: number;
  jenisPemenuhan: FtkWorkforceFulfillmentType;
  targetTahun: number;
  targetPeriode: string;
  statusUsulan: FtkPlanProposalStatus;
  kandidatNama?: string | null;
  kandidatEmployeeId?: string | null;
  catatan?: string | null;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface FtkMasterConfig {
  id?: string;
  settingId: string;
  bidangOptions: string[];
  jenjangOptions: string[];
  gradeOptions: string[];
  jabatanTemplates: string[];
  targetYearOptions: number[];
  updatedByUid: string;
  updatedByName: string;
  updatedAt: any;
}

export type FtkAuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'SETTINGS';
export type FtkAuditEntityType =
  | 'formation'
  | 'workforce_plan'
  | 'scenario'
  | 'settings'
  | 'bulk_import';

export interface FtkAuditLogEntry {
  id?: string;
  auditId: string;
  action: FtkAuditAction;
  entityType: FtkAuditEntityType;
  entityId: string;
  entityLabel: string;
  changeSummary: string;
  beforeDataJson?: string | null;
  afterDataJson?: string | null;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  createdAt: any;
}

export type WlaStudyStatus =
  | 'Draft'
  | 'Dalam Validasi'
  | 'Disetujui'
  | 'Final'
  | 'Revisi'
  | 'Review';
export type WlaRoundingMode = 'ceil' | 'round' | 'floor' | 'threshold_05';
export type WlaRiskLevel = 'Rendah' | 'Sedang' | 'Tinggi' | 'Ekstrem';
export type WlaHeadcountMode = 'pln' | 'tad' | 'gabungan';
export type WlaScopeLevel = 'kantor_up' | 'unit_layanan' | 'konsolidasi';
export type WlaFulfillmentPriority = 'Tinggi' | 'Menengah' | 'Rendah';
export type WlaFulfillmentStrategy =
  | 'Penambahan Pegawai PLN'
  | 'Penambahan Tenaga Alih Daya (TAD)'
  | 'Redistribusi Pegawai Existing'
  | 'Redistribusi TAD Existing'
  | 'Pengembangan Kompetensi'
  | 'Digitalisasi / Penyederhanaan Proses'
  | 'Kombinasi Alternatif';
export type WlaRecommendationStatus = 'Usulan Analitik' | 'Dalam Review' | 'Disetujui' | 'Ditolak';

export type WlaMitigationStatus =
  | 'Belum Dimulai'
  | 'Dalam Proses'
  | 'Selesai'
  | 'Pemantauan Berkala';
export type WlaMitigationCategory =
  | 'Redistribusi Beban Kerja'
  | 'Otomatisasi & Digitalisasi'
  | 'Perbaikan Proses Kerja'
  | 'Pengaturan Shift / Kerja'
  | 'Penambahan / Pemenuhan SDM'
  | 'Pelatihan & Pengembangan Kompetensi';

export interface WlaBidangWorkTimeOverride {
  unitKerja: SppdUnitWork;
  bidang: string;
  jamKerjaPerHari: number;
  kelonggaranPribadiPct: number;
  catatan?: string;
}

export interface WlaStudy {
  id?: string;
  studyId: string;
  title: string;
  tahunKajian: number;
  versiKajian: string;
  versionNumber: number;
  status: WlaStudyStatus;
  picPenyusun: string;
  reviewer?: string | null;
  tanggalKajian: string;
  catatanPerubahan?: string | null;
  catatanValidasi?: string | null;
  parentStudyId?: string | null;
  unitScopeLabel: string;
  approvedByUid?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  finalizedByUid?: string | null;
  finalizedByName?: string | null;
  finalizedAt?: string | null;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface WlaWorkTimeParams {
  id?: string;
  paramId: string;
  studyId: string;
  tahunKajian: number;
  hariKerjaPertahun: number;
  cutiTahunan: number;
  cutiBesar: number;
  hariLiburNasional: number;
  estimasiSppdDinasLuar: number;
  upacaraNasional: number;
  kegiatanRutinPerusahaan: number;
  kelonggaranPribadiPct: number;
  jamKerjaPerHari: number;
  menitKerjaPerHari: number;
  metodePembulatan: WlaRoundingMode;
  skenarioLabel?: string | null;
  bidangOverrides?: WlaBidangWorkTimeOverride[] | null;
  catatanSimulasi?: string | null;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface WlaActivity {
  id?: string;
  activityId: string;
  studyId: string;
  dedupeKey: string;
  nomorUrut: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  subBidang: string;
  lokasiPembangkit?: string | null;
  kategoriAktivitas?: string | null;
  namaJabatan: string;
  jenjangJabatan: string;
  positionGrade: string;
  roleMul?: string | null;
  roleTeamLeader?: string | null;
  roleStaff?: string | null;
  uraianJabatan: string;
  targetKinerja: string;
  namaAktivitas: string;
  frekuensiPerTahun: number;
  satuanPekerjaan: string;
  waktuMenit: number;
  jumlahPersonelDibutuhkan: number;
  hasilKerjaOutput: string;
  totalWorkhourMenit: number;
  keterangan?: string | null;
  isActive: boolean;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface WlaRiskItem {
  id?: string;
  riskId: string;
  studyId: string;
  nomorUrut: number;
  unitKerja: SppdUnitWork;
  bidang: string;
  lokasiPembangkit?: string | null;
  namaJabatan: string;
  risikoBebanKerja: string;
  penyebabRisiko: string;
  dampak: string;
  mitigasi: string;
  rekomendasiTindakLanjut?: string | null;
  gapPersonel?: number | null;
  kategoriMitigasi: WlaMitigationCategory;
  pic: string;
  statusMitigasi: WlaMitigationStatus;
  likelihood: number;
  impact: number;
  riskScore: number;
  riskLevel: WlaRiskLevel;
  keterangan?: string | null;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface WlaFulfillmentRecommendation {
  id?: string;
  recommendationId: string;
  studyId: string;
  unitKerja: SppdUnitWork;
  bidang: string;
  lokasiPembangkit?: string | null;
  namaJabatan: string;
  kebutuhanWla: number;
  existingPln: number;
  existingTad: number;
  gapPersonel: number;
  utilisasiPct: number;
  prioritas: WlaFulfillmentPriority;
  strategiPemenuhan: WlaFulfillmentStrategy;
  rekomendasiJumlahPln: number;
  rekomendasiJumlahTad: number;
  alasanKajian: string;
  statusUsulan: WlaRecommendationStatus;
  catatanReviewer?: string | null;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type WlaAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'IMPORT'
  | 'STATUS_CHANGE'
  | 'VERSION_CLONE'
  | 'FTK_SYNC'
  | 'PARAMS'
  | 'RECOMMENDATION';

export type WlaAuditEntityType =
  | 'study'
  | 'activity'
  | 'worktime_params'
  | 'risk'
  | 'bulk_import'
  | 'ftk_sync'
  | 'recommendation';

export interface WlaAuditLogEntry {
  id?: string;
  auditId: string;
  studyId?: string | null;
  action: WlaAuditAction;
  entityType: WlaAuditEntityType;
  entityId: string;
  entityLabel: string;
  changeSummary: string;
  beforeDataJson?: string | null;
  afterDataJson?: string | null;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  createdAt: any;
}

export type TadUnitName =
  | 'UP Kapuas'
  | 'ULPLTD Sei Raya'
  | 'ULPLTG/D Siantan'
  | 'ULPLTD Ketapang'
  | 'ULPLTD Sanggau dan Sintang';

export type TadVendorName =
  | 'PT PLN Paguntaka Cahaya Nusantara'
  | 'PT Mitra Karya Prima'
  | 'PT Sinar Timur Utama Raya'
  | 'PT Cipta Jasa Selaras';

export type TadReligion =
  | 'Islam'
  | 'Kristen'
  | 'Katolik'
  | 'Hindu'
  | 'Buddha'
  | 'Konghucu'
  | 'Lainnya';

export type TadEducationLevel =
  | 'SD'
  | 'SMP'
  | 'SMA / SMK'
  | 'D1'
  | 'D2'
  | 'D3'
  | 'D4'
  | 'S1'
  | 'S2'
  | 'S3'
  | 'Lainnya';

export interface TadCertificationItem {
  certId: string;
  namaSertifikasi?: string | null;
  nomorSertifikat?: string | null;
  lembagaPenerbit?: string | null;
  tanggalTerbit?: string | null;
  tanggalKedaluwarsa?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  keterangan?: string | null;
}

export interface TadEmployee {
  id?: string;
  tadId: string;
  nama?: string | null;
  nid?: string | null;
  jabatan?: string | null;
  unitKerja?: TadUnitName | string | null;
  lokasiPembangkit?: string | null;
  atasanId?: string | null;
  atasanNama?: string | null;
  atasanJabatan?: string | null;
  perusahaan?: TadVendorName | string | null;
  logoPerusahaanUrl?: string | null;
  agama?: TadReligion | string | null;
  alamatLengkap?: string | null;
  tempatLahir?: string | null;
  tanggalLahir?: string | null;
  tanggalMasukKerja?: string | null;
  nomorKtp?: string | null;
  nomorNpwp?: string | null;
  email?: string | null;
  pendidikanTerakhir?: TadEducationLevel | string | null;
  fotoUrl?: string | null;
  riwayatSertifikasi?: TadCertificationItem[];
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface TadVendorMaster {
  id?: string;
  vendorId: string;
  namaPerusahaan: string;
  kodeVendor?: string | null;
  logoUrl?: string | null;
  alamat?: string | null;
  kontakPic?: string | null;
  nomorTelepon?: string | null;
  email?: string | null;
  isActive: boolean;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type TadAuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'VENDOR_LOGO';
export type TadAuditEntityType = 'tad_employee' | 'tad_vendor';

export interface TadAuditLogEntry {
  id?: string;
  auditId: string;
  action: TadAuditAction;
  entityType: TadAuditEntityType;
  entityId: string;
  entityLabel: string;
  changeSummary: string;
  beforeDataJson?: string | null;
  afterDataJson?: string | null;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  createdAt: any;
}

export type LandExpiredStatus =
  | 'AKTIF'
  | 'AKAN BERAKHIR'
  | 'PERLU PERHATIAN'
  | 'SEGERA BERAKHIR'
  | 'EXPIRED'
  | 'BELUM DITENTUKAN';

export type LandDocumentCategory =
  | 'sertifikat'
  | 'dasar_hukum'
  | 'pendukung'
  | 'foto_scan';

export interface LandDocumentItem {
  docId: string;
  category: LandDocumentCategory;
  fileName: string;
  fileUrl: string;
  fileSize?: number | null;
  mimeType?: string | null;
  uploadedAt: string;
  uploadedByUid: string;
  uploadedByName: string;
}

export interface LandDistrict {
  id?: string;
  districtId: string;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive: boolean;
  sortOrder: number;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface LandRecord {
  id?: string;
  landId: string;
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
  documentHistory?: LandDocumentItem[];
  tanggalInputData?: string | null;
  inputByUid?: string | null;
  inputByName?: string | null;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type LandAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'IMPORT'
  | 'DISTRICT'
  | 'BACKUP_RESTORE';

export type LandAuditEntityType =
  | 'land_record'
  | 'land_district'
  | 'bulk_import'
  | 'backup_restore';

export interface LandAuditLogEntry {
  id?: string;
  auditId: string;
  action: LandAuditAction;
  entityType: LandAuditEntityType;
  entityId: string;
  entityLabel: string;
  changeSummary: string;
  beforeDataJson?: string | null;
  afterDataJson?: string | null;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  createdAt: any;
}

// --- Employee Competency History & Digital CV Types ---

export type EducationLevel =
  | 'TK'
  | 'SD'
  | 'SMP'
  | 'SMA'
  | 'SMK'
  | 'Sederajat'
  | 'Diploma'
  | 'D1'
  | 'D2'
  | 'D3'
  | 'D4'
  | 'S1'
  | 'S2'
  | 'S3'
  | 'Pendidikan lainnya';

export type EducationStatus = 'Lulus' | 'Sedang Menempuh' | 'Tidak Selesai';

export interface EmployeeEducationHistory {
  id?: string;
  recordId: string;
  employeeId: string;
  nip: string;
  namaPegawai: string;
  jenjangPendidikan: EducationLevel | string;
  namaInstitusi: string;
  jurusan?: string | null;
  kotaLokasi?: string | null;
  tahunMasuk: string;
  tahunLulus?: string | null;
  statusPendidikan: EducationStatus | string;
  gelarPendidikan?: string | null;
  nomorIjazah?: string | null;
  keterangan?: string | null;
  ijazahUrl?: string | null;
  ijazahName?: string | null;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export interface EmployeeTrainingHistory {
  id?: string;
  recordId: string;
  employeeId: string;
  dedupeKey: string;
  // Exact 19 structured training fields
  nip: string;
  nama: string;
  updl?: string | null;
  jnspermintaandiklat?: string | null;
  kodeJudul?: string | null;
  namaJudul: string;
  jnspenyelenggaraandiklat?: string | null;
  rTglMulai?: string | null;
  rTglSelesai?: string | null;
  unitLevel1?: string | null;
  kehadiran?: string | null;
  statusRealisasi?: string | null;
  nilai?: string | null;
  gradeNilai?: string | null;
  kelulusan?: string | null;
  kodeSertifikat?: string | null;
  tglPenyelesaian?: string | null;
  email?: string | null;
  personelArea?: string | null;
  // Optional attachment & audit fields
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  sourceType?: 'manual' | 'import';
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type EvaluationSemester = 'Semester 1' | 'Semester 2';
export type EvaluationStatus = 'Final' | 'Tervalidasi' | 'Review' | 'Draft';

export interface EmployeeEvaluationHistory {
  id?: string;
  recordId: string;
  employeeId: string;
  nip: string;
  namaPegawai: string;
  unitKerja?: string | null;
  bidang?: string | null;
  tahunPenilaian: number;
  semester: EvaluationSemester;
  periodePenilaian: string;
  nilaiPenilaian: number;
  predikat: string;
  gradePenilaian: string;
  statusPenilaian: EvaluationStatus | string;
  pejabatPenilai?: string | null;
  atasanPenilai?: string | null;
  catatan?: string | null;
  tanggalPenilaian?: string | null;
  dokumenUrl?: string | null;
  dokumenName?: string | null;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type PositionChangeType =
  | 'Promosi'
  | 'Mutasi'
  | 'Rotasi'
  | 'Penugasan'
  | 'Perubahan Struktur Organisasi'
  | 'Penyesuaian Jabatan'
  | 'Lainnya';

export interface EmployeePositionHistory {
  id?: string;
  recordId: string;
  employeeId: string;
  nip: string;
  namaPegawai: string;
  jabatan: string;
  unitKerja: string;
  bidang?: string | null;
  subbidang?: string | null;
  lokasiPembangkit?: string | null;
  levelJabatan?: string | null;
  tanggalMulai: string;
  tanggalSelesai?: string | null;
  isActivePosition?: boolean;
  atasanLangsung?: string | null;
  nomorSk?: string | null;
  tanggalSk?: string | null;
  jenisPerubahan: PositionChangeType | string;
  keterangan?: string | null;
  dokumenSkUrl?: string | null;
  dokumenSkName?: string | null;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type GradeChangeType =
  | 'Kenaikan Grade'
  | 'Penyesuaian Grade'
  | 'Promosi Grade'
  | 'Penetapan Awal'
  | 'Lainnya';

export interface EmployeeGradeHistory {
  id?: string;
  recordId: string;
  employeeId: string;
  nip: string;
  namaPegawai: string;
  grade: string;
  gradeSebelumnya?: string | null;
  gradeBaru: string;
  tanggalEfektif: string;
  tanggalPerubahan?: string | null;
  jenisPerubahan: GradeChangeType | string;
  nomorSk?: string | null;
  keterangan?: string | null;
  isCurrentGrade?: boolean;
  dokumenUrl?: string | null;
  dokumenName?: string | null;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: any;
  updatedAt: any;
}

export type EmployeeHistoryAuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'CV_EXPORT';
export type EmployeeHistoryAuditEntityType =
  | 'education'
  | 'training'
  | 'evaluation'
  | 'position'
  | 'grade'
  | 'cv_digital';

export interface EmployeeHistoryAuditEntry {
  id?: string;
  auditId: string;
  action: EmployeeHistoryAuditAction;
  entityType: EmployeeHistoryAuditEntityType;
  entityId: string;
  employeeId: string;
  nip: string;
  entityLabel: string;
  changeSummary: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  createdAt: any;
}

export type CvPresetType =
  | 'lengkap'
  | 'ringkas'
  | 'profesional'
  | 'pelatihan'
  | 'jabatan_grade';

export interface CvSectionConfig {
  preset: CvPresetType;
  includePhoto: boolean;
  includeProfilProfesional: boolean;
  includeDataPribadi: boolean;
  includeDataKeluarga: boolean;
  includeDataKepegawaian: boolean;
  includePendidikan: boolean;
  includePelatihan: boolean;
  includeJabatan: boolean;
  includeGrade: boolean;
  includePenilaian: boolean;
  includeSertifikasi: boolean;
  includeIdentitasLegal: boolean;
  includeKontakPribadi: boolean;
  includeAlamatTtl: boolean;
  maxTrainings?: number;
}

// --- Social Media Integration Hub Types ---

export type SocialMediaPlatform = 'Instagram' | 'Facebook' | 'X' | 'TikTok' | 'YouTube';
export type SocialMediaMediaType = 'image' | 'carousel' | 'reel' | 'video' | 'text';
export type SocialMediaDisplayMode = 'carousel' | 'grid' | 'compact';
export type SocialMediaDataMode = 'auto_api' | 'oembed_curated' | 'manual_curated';
export type SocialMediaSourceType = 'live' | 'cache' | 'manual';

export interface SocialMediaHistoricalPoint {
  date: string;
  followers?: number | null;
  views?: number | null;
  posts?: number | null;
}

export interface SocialMediaAccount {
  id?: string;
  accountId: string;
  platform: SocialMediaPlatform;
  displayName: string;
  accountName: string;
  accountUrl: string;
  platformId?: string | null;
  description?: string | null;
  isActive: boolean;
  showOnLanding: boolean;
  sortOrder: number;
  maxPosts: number;
  displayMode?: SocialMediaDisplayMode;
  contentMode?: SocialMediaDataMode;
  refreshFrequencyMinutes?: number;
  defaultCategory?: string | null;
  analyticsSource?: 'live' | 'cache' | 'unavailable';
  followersCount?: number | null;
  subscribersCount?: number | null;
  postsCount?: number | null;
  totalViewsCount?: number | null;
  totalEngagementCount?: number | null;
  historicalStats?: SocialMediaHistoricalPoint[];
  lastSyncedAt?: string | null;
  lastSyncStatus?: 'idle' | 'success' | 'cached_fallback' | 'error';
  lastSyncMessage?: string | null;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface SocialMediaPost {
  id?: string;
  postId: string;
  accountId: string;
  platform: SocialMediaPlatform;
  mediaType: SocialMediaMediaType;
  title: string;
  caption: string;
  category?: string | null;
  postUrl: string;
  embedUrl?: string | null;
  thumbnailUrl?: string | null;
  durationLabel?: string | null;
  publishedAt: string;
  sourceType: SocialMediaSourceType;
  externalPostId?: string | null;
  likesCount?: number | null;
  viewsCount?: number | null;
  commentsCount?: number | null;
  isPublished: boolean;
  isFeatured?: boolean;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt?: any;
  updatedAt?: any;
}

// --- SIMAP AI Assistant Types ---

export type AiModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export type AiQuickCategory =
  | 'DATA_PEGAWAI'
  | 'WORKFORCE_PLANNING'
  | 'ADMINISTRASI'
  | 'GENERAL_AFFAIRS'
  | 'CSR_TJSL'
  | 'ANALISIS_MANAJEMEN';

export type AiIntentType =
  | 'qa'
  | 'analytics'
  | 'document_draft'
  | 'knowledge_search'
  | 'attachment_qa';

export type AiDocumentDraftType =
  | 'Surat Penugasan'
  | 'Nota Dinas'
  | 'Undangan Rapat'
  | 'Pengumuman WhatsApp Group'
  | 'Berita Acara'
  | 'TOR / KAK Kegiatan'
  | 'RAB'
  | 'Laporan Kegiatan'
  | 'Laporan Evaluasi'
  | 'Laporan Kajian FTK dan WLA'
  | 'Laporan TJSL / CSR'
  | 'Materi Presentasi';

export interface AiChartSeries {
  dataKey: string;
  label: string;
  color?: string;
}

export interface AiChartSpec {
  title: string;
  subtitle?: string;
  type: 'bar' | 'line' | 'pie';
  xKey: string;
  series: AiChartSeries[];
  data: Array<Record<string, string | number>>;
}

export interface AiTableSpec {
  title?: string;
  columns: string[];
  rows: string[][];
}

export interface AiSourceReference {
  module: string;
  title: string;
  detail?: string;
  targetTab?: string;
  url?: string;
  documentNumber?: string;
  documentDate?: string;
}

export interface AiDocumentDraft {
  documentType: AiDocumentDraftType | string;
  title: string;
  subtitle?: string;
  recipient?: string;
  senderUnit?: string;
  bodyMarkdown: string;
  placeholdersNote?: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtIso: string;
  category?: AiQuickCategory;
  intent?: AiIntentType;
  model?: string;
  attachmentName?: string;
  chart?: AiChartSpec | null;
  table?: AiTableSpec | null;
  sources?: AiSourceReference[];
  documentDraft?: AiDocumentDraft | null;
  followUpPrompts?: string[];
  feedback?: 'helpful' | 'not_helpful' | null;
  isError?: boolean;
}

export interface AiSettingsConfig {
  settingId: 'config';
  enabled: boolean;
  model: AiModelId;
  systemPrompt: string;
  allowedRoles: Record<UserRole, boolean>;
  knowledgeScopes: {
    sop: boolean;
    regulasi: boolean;
    perdir: boolean;
    publications: boolean;
    ksf: boolean;
    cop: boolean;
    inovasi: boolean;
  };
  dailyQuotaPerUser: number;
  maxInputChars: number;
  retentionDays: number;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt?: any;
}

export interface AiConversationRecord {
  id?: string;
  conversationId: string;
  ownerUid: string;
  ownerEmail: string;
  ownerRole: UserRole;
  title: string;
  messageCount: number;
  lastMessagePreview?: string;
  messagesJson: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AiFeedbackRecord {
  id?: string;
  feedbackId: string;
  conversationId: string;
  messageId: string;
  rating: 'helpful' | 'not_helpful';
  comment?: string | null;
  userPromptSnippet: string;
  assistantResponseSnippet: string;
  model: string;
  category: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt?: any;
}

export interface AiUsageLogRecord {
  id?: string;
  logId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  model: string;
  category: string;
  intent: AiIntentType;
  status: 'success' | 'error' | 'blocked';
  latencyMs: number;
  estimatedTokens: number;
  errorMessage?: string | null;
  dateKey: string;
  createdAt?: any;
}

// --- Corporate Social Responsibility (CSR) Gallery Types ---

export type CsrCategory =
  | 'Sosial'
  | 'Pendidikan'
  | 'Lingkungan'
  | 'Pemberdayaan UMK'
  | 'Lainnya';

export const CSR_CATEGORIES: CsrCategory[] = [
  'Sosial',
  'Pendidikan',
  'Lingkungan',
  'Pemberdayaan UMK',
  'Lainnya',
];

export type CsrPublishStatus = 'draft' | 'published' | 'archived';

export type CsrMediaType = 'image' | 'video';

export interface CsrMediaItem {
  id: string;
  type: CsrMediaType;
  url: string;
  fileName?: string | null;
  thumbnailUrl?: string | null;
  altText: string;
  caption?: string | null;
  order: number;
  isCover?: boolean;
  durationLabel?: string | null;
}

export interface CsrProgram {
  id?: string;
  csrId: string;
  slug: string;
  judul: string;
  kategori: CsrCategory;
  tanggalKegiatan: string;
  tahun: number;
  lokasi: string;
  ringkasan: string;
  deskripsi: string;
  latarBelakang?: string | null;
  tujuanProgram?: string | null;
  penerimaManfaat?: string | null;
  jumlahPenerimaManfaat?: number | null;
  anggaranTerealisasi?: number | null;
  bentukBantuan?: string | null;
  hasilKegiatan?: string | null;
  mitraPelaksana?: string | null;
  coverImageUrl?: string | null;
  coverAltText?: string | null;
  videoUrl?: string | null;
  videoThumbnailUrl?: string | null;
  mediaItems: CsrMediaItem[];
  consentApproved: boolean;
  status: CsrPublishStatus;
  isFeatured: boolean;
  sortOrder: number;
  createdByUid: string;
  createdByName?: string | null;
  createdAt?: any;
  updatedAt?: any;
}

export interface CsrGallerySettings {
  settingId: 'config';
  landingLimit: number;
  featuredCsrId?: string | null;
  showStatistics: boolean;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt?: any;
}

