import React, { useEffect, useRef, useState } from 'react';
import { Employee } from '../../types';
import {
  Phone,
  ArrowLeft,
  Printer,
  Edit,
  User as UserIcon,
  FileSpreadsheet,
  QrCode,
  Download,
  Copy,
  Check,
  ExternalLink,
  ScanLine,
  FileText,
  CheckCircle2,
  Award,
  BookOpen,
  ShieldCheck,
  Briefcase,
  Users,
  ArrowLeftRight,
  Clock,
  Plus,
  ArrowRight,
  GraduationCap,
  ClipboardCheck,
  FileBadge2,
  BellRing,
} from 'lucide-react';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { logActivity } from '../../lib/activityLogger';
import { useAuth } from '../../context/AuthContext';
import { syncPublicVerification } from '../../lib/publicVerification';
import { formatDate, calculateAge, calculateTenure, calculatePositionTenure, cn } from '../../lib/utils';
import { SectionCard } from '../common/DashboardUI';
import { StoredImage, StoredFileLink } from '../common/StoredFileUI';
import DocumentScannerModal from './DocumentScannerModal';
import MutationFormModal from './MutationFormModal';
import { useMutations } from '../../hooks/useMutations';
import { useEmployeeHistory } from '../../hooks/useEmployeeHistory';
import { MUTATION_STATUS_META, inferMutationTypeBadge } from '../../data/mutationConstants';
import { resolveEmployeeLifecycleStatus } from '../../data/orgUnits';
import { analyzeEmployeeGradeAlignment, analyzePositionTenureAlarm } from '../../lib/employeeAnalytics';
import EducationHistorySection from './history/EducationHistorySection';
import TrainingHistorySection from './history/TrainingHistorySection';
import EvaluationHistorySection from './history/EvaluationHistorySection';
import PositionHistorySection from './history/PositionHistorySection';
import GradeHistorySection from './history/GradeHistorySection';
import DigitalCvSection from './history/DigitalCvSection';

export type EmployeeDetailTab =
  | 'personal'
  | 'employment'
  | 'education'
  | 'training'
  | 'evaluation'
  | 'position'
  | 'grade'
  | 'cv';

interface EmployeeDetailProps {
  employee: Employee;
  allEmployees?: Employee[];
  initialTab?: EmployeeDetailTab;
  onBack: () => void;
  onEdit?: () => void;
  onPreviewVerify?: (employeeId: string) => void;
  onUpdateEmployee?: (id: string, data: Partial<Employee>) => Promise<void>;
}

const EmployeeDetail: React.FC<EmployeeDetailProps> = ({
  employee,
  allEmployees,
  initialTab = 'personal',
  onBack,
  onEdit,
  onPreviewVerify,
  onUpdateEmployee,
}) => {
  const { profile } = useAuth();
  const [activeSection, setActiveSection] = useState<EmployeeDetailTab>(initialTab);
  const [copied, setCopied] = useState(false);
  const [syncReady, setSyncReady] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isMutationModalOpen, setIsMutationModalOpen] = useState(false);
  const [scanToast, setScanToast] = useState<string | null>(null);
  const qrCanvasRef = useRef<HTMLDivElement>(null);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const lifecycleStatus = resolveEmployeeLifecycleStatus(employee);
  const gradeAlignment = analyzeEmployeeGradeAlignment(employee.personGrade, employee.positionGrade);
  const tenureAlarm = analyzePositionTenureAlarm(employee.tanggalMulaiJabatan);
  const { mutations: employeeMutations, submitMutation } = useMutations({
    enabled: Boolean(employee.id),
    employeeIdFilter: employee.id,
  });
  const {
    educations,
    trainings,
    evaluations,
    positions,
    grades,
    isAdminOrSuper,
    canViewEvaluations,
    saveEducation,
    deleteEducation,
    saveTraining,
    deleteTraining,
    bulkImportTrainings,
    saveEvaluation,
    deleteEvaluation,
    savePosition,
    deletePosition,
    saveGrade,
    deleteGrade,
    logCvExport,
  } = useEmployeeHistory({
    enabled: Boolean(employee.id),
    employeeId: employee.id,
  });

  useEffect(() => {
    if (initialTab === 'evaluation' && !canViewEvaluations) {
      setActiveSection('personal');
    } else {
      setActiveSection(initialTab);
    }
  }, [initialTab, employee.id, canViewEvaluations]);

  const verificationUrl = employee.id
    ? `${window.location.origin}/?verify=${encodeURIComponent(employee.id)}`
    : '';

  useEffect(() => {
    const isAdm = profile?.role === 'admin' || profile?.role === 'super_admin';
    if (employee.id && isAdm) {
      syncPublicVerification(employee.id, employee).then(() => {
        setSyncReady(true);
      });
    }
  }, [employee, profile?.role]);

  const handleCopyUrl = async () => {
    if (!verificationUrl) return;
    try {
      await navigator.clipboard.writeText(verificationUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
  };

  const handleDownloadQR = () => {
    const canvas = qrCanvasRef.current?.querySelector('canvas');
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `QR_Verifikasi_${employee.nip}_${employee.fullName.replace(/\s+/g, '_')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSaveScan = async (updates: Partial<Employee>, activityDetail: string) => {
    if (!employee.id) return;
    if (onUpdateEmployee) {
      await onUpdateEmployee(employee.id, updates);
    } else {
      try {
        await updateDoc(doc(db, 'employees', employee.id), {
          ...updates,
          updatedAt: serverTimestamp(),
        });
        await logActivity({
          action: 'UPDATE',
          entityType: 'employee',
          entityId: employee.id,
          entityName: `${employee.fullName} (${employee.nip})`,
          description: activityDetail,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `employees/${employee.id}`);
      }
    }
    setScanToast('Dokumen hasil pindaian berhasil disimpan ke profil pegawai.');
    setTimeout(() => setScanToast(null), 4000);
  };

  const InfoItem = ({ label, value }: { label: string; value?: string }) => (
    <div className="space-y-1">
      <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">{label}</p>
      <p className="text-sm font-semibold text-[#173B65] dark:text-slate-100 break-words">
        {value || '-'}
      </p>
    </div>
  );

  const tabs: { id: EmployeeDetailTab; label: string; icon: React.ElementType }[] = [
    { id: 'personal', label: 'Data Pribadi', icon: UserIcon },
    { id: 'employment', label: 'Data Kepegawaian', icon: Briefcase },
    { id: 'education', label: `History Pendidikan (${educations.length})`, icon: GraduationCap },
    { id: 'training', label: `History Pelatihan/Pembelajaran (${trainings.length})`, icon: BookOpen },
    ...(canViewEvaluations
      ? [{ id: 'evaluation' as const, label: `History Penilaian Semester (${evaluations.length})`, icon: ClipboardCheck }]
      : []),
    { id: 'position', label: `History Jabatan (${positions.length})`, icon: ArrowLeftRight },
    { id: 'grade', label: `History Grade (${grades.length})`, icon: Award },
    { id: 'cv', label: 'CV / Riwayat Hidup', icon: FileBadge2 },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* Top Action Header */}
      <div className="corporate-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {profile?.role !== 'employee' && (
            <button
              type="button"
              onClick={onBack}
              className="p-2.5 bg-[#F4F8FB] dark:bg-slate-800 hover:bg-[#EAF6FC] dark:hover:bg-slate-700 rounded-xl transition-colors text-[#173B65] dark:text-slate-200"
              title="Kembali ke Daftar"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-[#173B65] dark:text-slate-100 tracking-tight">
                {employee.fullName}
              </h2>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-md text-[10px] font-bold uppercase',
                  employee.status === 'Pegawai Organik'
                    ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1]'
                    : employee.status === 'Pegawai Tugas Khusus'
                    ? 'bg-amber-50 dark:bg-[#F9D423]/15 text-amber-700 dark:text-[#F9D423]'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                )}
              >
                {employee.status}
              </span>
              {lifecycleStatus === 'Mutasi Keluar' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  Mutasi Keluar
                </span>
              )}
              {lifecycleStatus === 'Pensiun' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                  Pensiun / Purna Tugas
                </span>
              )}
              {tenureAlarm.isOverThreeYears && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                  <BellRing size={11} />
                  Alarm Jabatan &gt; 3 Thn · Usul Evaluasi
                </span>
              )}
              {gradeAlignment.category !== 'BELUM_LENGKAP' && (
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase',
                    gradeAlignment.category === 'SELEVEL'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : gradeAlignment.category === 'BEDA_1_LEVEL'
                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  )}
                >
                  Grade {gradeAlignment.shortLabel}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
              NIP {employee.nip} · {employee.unitPelaksana}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('cv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/50 rounded-xl text-xs font-bold hover:bg-[#0072BC] hover:text-white transition-colors"
          >
            <FileBadge2 size={14} />
            CV / Riwayat Hidup
          </button>
          {isAdmin && employee.id && (
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-colors shadow-xs"
            >
              <ScanLine size={14} />
              Scan Dokumen
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] transition-colors"
          >
            <Printer size={14} />
            Cetak Profil
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65] transition-colors shadow-xs"
            >
              <Edit size={14} />
              Edit Data
            </button>
          )}
        </div>
      </div>

      {scanToast && (
        <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 px-5 py-3.5 rounded-2xl flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{scanToast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Sidebar Profile Summary + QR */}
        <div className="lg:col-span-1 space-y-6">
          <div className="corporate-card p-6 text-center relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#0072BC] via-[#72C8F1] to-[#F9D423]" />
            <div className="w-36 h-36 bg-[#EAF6FC] dark:bg-slate-800 rounded-2xl mx-auto mb-5 flex items-center justify-center text-[#0072BC]/40 dark:text-slate-600 ring-4 ring-[#F4F8FB] dark:ring-slate-800 overflow-hidden mt-2">
              {employee.photoUrl ? (
                <StoredImage
                  src={employee.photoUrl}
                  alt={employee.fullName}
                  className="w-full h-full object-cover"
                  fallback={<UserIcon size={68} />}
                />
              ) : (
                <UserIcon size={68} />
              )}
            </div>
            <h3 className="text-lg font-extrabold text-[#173B65] dark:text-slate-100 leading-snug">
              {employee.fullName}
            </h3>
            <p className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] mt-1">
              {employee.jabatanLengkap}
            </p>
            <p className="text-[11px] font-medium text-slate-400 mt-1">
              {employee.perusahaan}
            </p>

            <div className="grid grid-cols-2 gap-3 mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="p-3 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60">
                <p className="text-[10px] text-slate-400 font-bold uppercase">Masa Kerja</p>
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 mt-0.5 tabular-nums">
                  {calculateTenure(employee.tanggalPengangkatan)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60">
                <p className="text-[10px] text-slate-400 font-bold uppercase">Usia</p>
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 mt-0.5 tabular-nums">
                  {calculateAge(employee.tanggalLahir)} Tahun
                </p>
              </div>
            </div>
          </div>

          <SectionCard title="Informasi Kontak" icon={Phone}>
            <div className="space-y-4">
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Email Korporat</p>
                <p className="text-xs font-bold text-[#173B65] dark:text-slate-200 truncate mt-0.5">
                  {employee.emailKorporat || '-'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Nomor Telepon</p>
                <p className="text-xs font-bold text-[#173B65] dark:text-slate-200 font-mono mt-0.5">
                  {employee.noTelepon || '-'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Alamat Lengkap</p>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                  {employee.alamatLengkap || '-'}
                </p>
              </div>
            </div>
          </SectionCard>

          {employee.dossierUrl && (
            <StoredFileLink
              url={employee.dossierUrl}
              fileName={`Dossier_${employee.fullName}`}
              className="flex items-center justify-center gap-2.5 w-full p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl text-emerald-700 dark:text-emerald-400 font-bold text-xs hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors cursor-pointer"
            >
              <FileSpreadsheet size={17} />
              Buka Digital Dossier Pegawai
            </StoredFileLink>
          )}

          {employee.id && (
            <SectionCard
              title="QR Verifikasi ID"
              icon={QrCode}
              action={
                <span
                  className={cn(
                    'text-[10px] font-bold uppercase px-2 py-0.5 rounded-md',
                    syncReady
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                      : 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]'
                  )}
                >
                  {syncReady ? 'Tersinkron' : 'Publik ID'}
                </span>
              }
            >
              <div className="space-y-4">
                <div className="flex flex-col items-center justify-center p-4 bg-[#F4F8FB] dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="p-2.5 bg-white rounded-xl shadow-xs border border-slate-100">
                    <QRCodeSVG
                      value={verificationUrl}
                      size={140}
                      level="M"
                      fgColor="#173B65"
                      bgColor="#FFFFFF"
                    />
                  </div>
                  <div ref={qrCanvasRef} className="hidden" aria-hidden="true">
                    <QRCodeCanvas
                      value={verificationUrl}
                      size={512}
                      level="H"
                      includeMargin={true}
                      fgColor="#173B65"
                      bgColor="#FFFFFF"
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                      {employee.fullName}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400 font-semibold">
                      NIP {employee.nip}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed text-center">
                  Pindai QR untuk membuka halaman verifikasi kartu pegawai resmi tanpa data pribadi sensitif.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadQR}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65] transition-colors"
                  >
                    <Download size={13} />
                    Unduh PNG
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800 text-[#173B65] dark:text-slate-200 rounded-xl text-xs font-bold hover:bg-[#EAF6FC] dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700"
                  >
                    {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    {copied ? 'Tersalin' : 'Salin Link'}
                  </button>
                </div>

                {onPreviewVerify && (
                  <button
                    type="button"
                    onClick={() => onPreviewVerify(employee.id!)}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-300 rounded-xl text-xs font-bold hover:border-[#0072BC] hover:text-[#0072BC] dark:hover:text-[#72C8F1] transition-colors"
                  >
                    <ExternalLink size={13} />
                    Pratinjau Halaman Verifikasi
                  </button>
                )}
              </div>
            </SectionCard>
          )}
        </div>

        {/* Right Detail Tabs & Content */}
        <div className="lg:col-span-2">
          <div className="corporate-card overflow-hidden">
            <div className="flex overflow-x-auto border-b border-slate-100 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B]/60">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSection(tab.id)}
                    className={cn(
                      'flex items-center gap-2 px-5 py-3.5 text-xs font-bold whitespace-nowrap transition-all border-b-2',
                      active
                        ? 'border-[#0072BC] dark:border-[#72C8F1] text-[#0072BC] dark:text-[#72C8F1] bg-white dark:bg-[#0E1A2E]'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[#173B65] dark:hover:text-slate-200'
                    )}
                  >
                    <Icon size={14} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-6 sm:p-8 space-y-8">
              {activeSection === 'personal' && (
                <>
                  <div className="space-y-4">
                    <h4 className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2">
                      Profil Personal &amp; Kontak
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      <InfoItem label="Nama Lengkap" value={employee.fullName} />
                      <InfoItem label="NIP" value={employee.nip} />
                      <InfoItem label="Tanggal Lahir" value={formatDate(employee.tanggalLahir)} />
                      <InfoItem label="Jenis Kelamin" value={employee.jenisKelamin} />
                      <InfoItem label="Agama" value={employee.agama} />
                      <InfoItem label="Pendidikan Terakhir (Master)" value={employee.pendidikanTerakhir} />
                      <InfoItem label="Email Korporat" value={employee.emailKorporat} />
                      <InfoItem label="Nomor Telepon" value={employee.noTelepon} />
                      <InfoItem label="Alamat Lengkap" value={employee.alamatLengkap} />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-2">
                      <ShieldCheck size={14} /> Identitas Legal &amp; Jaminan Sosial
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <InfoItem label="Nomor KTP (NIK)" value={employee.noKTP} />
                      <InfoItem label="Nomor NPWP" value={employee.noNPWP} />
                      <InfoItem label="BPJS Kesehatan" value={employee.noBPJSKesehatan} />
                      <InfoItem label="BPJS Ketenagakerjaan" value={employee.noBPJSKetenagakerjaan} />
                      <InfoItem label="Nomor KPS Pegawai" value={employee.noKPS} />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-2">
                      <Users size={14} /> Data Keluarga &amp; Jaminan Kesehatan ({employee.familyMembers?.length || 0})
                    </h4>
                    {employee.familyMembers && employee.familyMembers.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {employee.familyMembers.map((member, idx) => (
                          <div
                            key={member.id || idx}
                            className="p-4 bg-[#F4F8FB] dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-800 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                                  {member.nama}
                                </p>
                                <p className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] mt-0.5">
                                  {member.hubunganKeluarga} · {member.jenisKelamin}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0',
                                  member.jaminanKesehatan === 'Dijamin'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                )}
                              >
                                {member.jaminanKesehatan}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-xs">
                              <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase">Tanggal Lahir</p>
                                <p className="font-semibold text-[#173B65] dark:text-slate-200 mt-0.5">
                                  {formatDate(member.tanggalLahir)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase">Nomor KPS</p>
                                <p className="font-mono font-semibold text-[#173B65] dark:text-slate-200 mt-0.5 truncate">
                                  {member.noKPS || '-'}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic py-4 text-center">
                        Belum ada data anggota keluarga yang tercatat untuk pegawai ini.
                      </p>
                    )}
                  </div>
                </>
              )}

              {activeSection === 'employment' && (
                <>
                  <div className="space-y-4">
                    <h4 className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2">
                      Informasi Kepegawaian &amp; Organisasi
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      <InfoItem label="Jabatan Lengkap" value={employee.jabatanLengkap} />
                      <InfoItem
                        label="Atasan Langsung"
                        value={
                          employee.atasanNama
                            ? employee.atasanJabatan
                              ? `${employee.atasanNama} (${employee.atasanJabatan})`
                              : employee.atasanNama
                            : 'Pimpinan Tertinggi / Belum Diatur'
                        }
                      />
                      <InfoItem label="Unit Pelaksana" value={employee.unitPelaksana} />
                      <InfoItem label="Bidang / Sub Unit" value={employee.bidang || employee.subUnit} />
                      <InfoItem label="Perusahaan" value={employee.perusahaan} />
                      <InfoItem label="Person Grade" value={employee.personGrade} />
                      <InfoItem label="Position Grade" value={employee.positionGrade} />
                      <InfoItem
                        label="Kesesuaian Grade (Person vs Position)"
                        value={`${gradeAlignment.shortLabel} — ${gradeAlignment.detailLabel}`}
                      />
                      <InfoItem label="Status Pegawai" value={employee.status} />
                      <InfoItem
                        label="Status Penempatan"
                        value={
                          lifecycleStatus === 'Pensiun'
                            ? 'Pensiun / Purna Tugas'
                            : lifecycleStatus === 'Mutasi Keluar'
                            ? `Mutasi Keluar${employee.externalEntity ? ` (${employee.externalEntity})` : ''}`
                            : 'Aktif Bertugas'
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-2">
                      Administrasi Tanggal Penting
                    </h4>
                    {tenureAlarm.isOverThreeYears && (
                      <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 shrink-0">
                          <BellRing size={16} />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-extrabold text-rose-800 dark:text-rose-200">
                            Alarm Masa Jabatan (&gt; 3 Tahun): {tenureAlarm.formattedTenure}
                          </p>
                          <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                            {tenureAlarm.recommendation}
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      <InfoItem label="Tanggal Masuk" value={formatDate(employee.tanggalMasuk)} />
                      <InfoItem label="Tanggal CP" value={formatDate(employee.tanggalCalonPegawai)} />
                      <InfoItem label="Tanggal Pengangkatan" value={formatDate(employee.tanggalPengangkatan)} />
                      <InfoItem label="Mulai Jabatan" value={formatDate(employee.tanggalMulaiJabatan)} />
                      <InfoItem
                        label="Masa Jabatan"
                        value={
                          tenureAlarm.alarmStatus === 'ALARM_EVALUASI'
                            ? `${tenureAlarm.formattedTenure} (Melewati 3 Tahun — Usulkan Evaluasi Jabatan)`
                            : calculatePositionTenure(employee.tanggalMulaiJabatan) || employee.masaJabatan || '-'
                        }
                      />
                      <InfoItem label="Tgl Pensiun Normal" value={formatDate(employee.tanggalPensiunNormal)} />
                      <InfoItem label="Tgl Berakhir" value={formatDate(employee.tanggalBerakhirBekerja)} />
                    </div>
                  </div>

                  {/* Jejak Pergerakan & Riwayat Mutasi Pegawai */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h4 className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase tracking-wider flex items-center gap-2">
                          <ArrowLeftRight size={14} /> Jejak Pergerakan &amp; Riwayat Mutasi Pegawai ({employeeMutations.length})
                        </h4>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5 font-mono">
                          Penelusuran permanen NIP {employee.nip} · Penempatan Saat Ini: {employee.unitPelaksana}
                        </p>
                      </div>
                      {isAdmin && employee.id && (
                        <button
                          type="button"
                          onClick={() => setIsMutationModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors shrink-0"
                        >
                          <Plus size={14} />
                          Ajukan Mutasi
                        </button>
                      )}
                    </div>

                    {employeeMutations.length > 0 ? (
                      <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
                        {employeeMutations.map((mut) => {
                          const statusMeta =
                            MUTATION_STATUS_META[mut.status] ||
                            MUTATION_STATUS_META['Menunggu Persetujuan'];
                          const effYear = (mut.effectiveDate || '').slice(0, 4) || '-';
                          return (
                            <div key={mut.id} className="relative">
                              <span
                                className={cn(
                                  'absolute -left-6 top-1.5 w-5 h-5 rounded-full border-2 border-white dark:border-[#0E1A2E] flex items-center justify-center shadow-xs',
                                  mut.status === 'Diterapkan'
                                    ? 'bg-emerald-500 text-white'
                                    : mut.status === 'Ditolak'
                                    ? 'bg-red-500 text-white'
                                    : 'bg-[#0072BC] text-white'
                                )}
                              >
                                <Clock size={10} />
                              </span>

                              <div className="p-4 rounded-2xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-extrabold text-[#173B65] dark:text-white">
                                      {effYear} – {mut.unitKerjaBaru} – {mut.jabatanBaru}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                      Efektif: <strong>{formatDate(mut.effectiveDate)}</strong> ·{' '}
                                      {inferMutationTypeBadge(mut.jenisMutasi, mut.arahMutasi)} ·{' '}
                                      {mut.kategoriMutasi}
                                    </p>
                                  </div>
                                  <span
                                    className={cn(
                                      'px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0',
                                      statusMeta.badgeClass
                                    )}
                                  >
                                    {statusMeta.label}
                                  </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] bg-white dark:bg-[#0E1A2E] p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                                  <div className="space-y-0.5">
                                    <p className="text-[10px] font-bold uppercase text-slate-400">
                                      Sebelumnya
                                    </p>
                                    <p className="font-semibold text-slate-600 dark:text-slate-300">
                                      {mut.jabatanSebelumnya}
                                    </p>
                                    <p className="text-slate-400">
                                      {mut.unitKerjaSebelumnya} · {mut.bidangSebelumnya}
                                    </p>
                                  </div>
                                  <div className="space-y-0.5">
                                    <p className="text-[10px] font-bold uppercase text-[#0072BC] dark:text-[#72C8F1] flex items-center gap-1">
                                      <ArrowRight size={11} /> Penempatan Baru
                                    </p>
                                    <p className="font-bold text-[#173B65] dark:text-slate-100">
                                      {mut.jabatanBaru}
                                    </p>
                                    <p className="text-[#0072BC] dark:text-[#72C8F1] font-medium">
                                      {mut.unitKerjaBaru} · {mut.bidangBaru}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                                  <div className="space-x-2">
                                    <span className="font-mono font-bold text-[#173B65] dark:text-slate-200">
                                      SK: {mut.nomorSk}
                                    </span>
                                    <span>· Tgl SK: {formatDate(mut.tanggalSk)}</span>
                                    <span>· Diproses: {mut.approvedByName || mut.createdByName}</span>
                                  </div>
                                  {mut.dokumenPendukung?.url && (
                                    <StoredFileLink
                                      url={mut.dokumenPendukung.url}
                                      fileName={mut.dokumenPendukung.name}
                                      className="inline-flex items-center gap-1 text-[#0072BC] dark:text-[#72C8F1] font-bold hover:underline"
                                    >
                                      <FileText size={12} />
                                      Dokumen SK
                                    </StoredFileLink>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-5 rounded-2xl bg-[#F4F8FB] dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-center">
                        <p className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                          Belum ada riwayat perpindahan / mutasi tercatat untuk NIP {employee.nip}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Arsip Scan & Digital Dossier */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                      <h4 className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase tracking-wider">
                        Dokumen Fisik Terpindai ({employee.scannedDocuments?.length || 0})
                      </h4>
                      {isAdmin && employee.id && (
                        <button
                          type="button"
                          onClick={() => setIsScannerOpen(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          <ScanLine size={13} />
                          + Pindai Baru
                        </button>
                      )}
                    </div>

                    {employee.scannedDocuments && employee.scannedDocuments.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {employee.scannedDocuments.map((docItem, idx) => (
                          <div
                            key={docItem.id || idx}
                            className="p-3.5 bg-[#F4F8FB] dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center gap-3.5"
                          >
                            <StoredFileLink
                              url={docItem.fileUrl}
                              fileName={docItem.title}
                              className="w-12 h-12 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center"
                            >
                              <StoredImage
                                src={docItem.fileUrl}
                                alt={docItem.title}
                                className="w-full h-full object-cover"
                                fallback={<FileText size={16} className="text-[#0072BC]" />}
                              />
                            </StoredFileLink>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <span className="inline-block px-2 py-0.5 rounded bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold">
                                {docItem.category}
                              </span>
                              <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate">
                                {docItem.title}
                              </p>
                              <p className="text-[10px] text-slate-400 font-medium">
                                Scan: {formatDate(docItem.scannedAt)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic py-4 text-center">
                        Belum ada dokumen fisik yang dipindai melalui kamera.
                      </p>
                    )}
                  </div>
                </>
              )}

              {activeSection === 'education' && (
                <EducationHistorySection
                  employee={employee}
                  records={educations}
                  canManage={isAdminOrSuper}
                  onSave={saveEducation}
                  onDelete={deleteEducation}
                />
              )}

              {activeSection === 'training' && (
                <TrainingHistorySection
                  employee={employee}
                  allEmployees={allEmployees}
                  records={trainings}
                  canManage={isAdminOrSuper}
                  onSave={saveTraining}
                  onDelete={deleteTraining}
                  onBulkImport={isAdminOrSuper ? bulkImportTrainings : undefined}
                />
              )}

              {activeSection === 'evaluation' && (
                <EvaluationHistorySection
                  employee={employee}
                  records={evaluations}
                  canManage={isAdminOrSuper}
                  canView={canViewEvaluations}
                  onSave={saveEvaluation}
                  onDelete={deleteEvaluation}
                />
              )}

              {activeSection === 'position' && (
                <PositionHistorySection
                  employee={employee}
                  records={positions}
                  canManage={isAdminOrSuper}
                  onSave={savePosition}
                  onDelete={deletePosition}
                />
              )}

              {activeSection === 'grade' && (
                <GradeHistorySection
                  employee={employee}
                  records={grades}
                  canManage={isAdminOrSuper}
                  onSave={saveGrade}
                  onDelete={deleteGrade}
                />
              )}

              {activeSection === 'cv' && (
                <DigitalCvSection
                  employee={employee}
                  educations={educations}
                  trainings={trainings}
                  evaluations={evaluations}
                  positions={positions}
                  grades={grades}
                  canViewEvaluations={canViewEvaluations}
                  onLogCvExport={logCvExport}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {isScannerOpen && (
        <DocumentScannerModal
          employee={employee}
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onSaveScan={handleSaveScan}
        />
      )}

      {isMutationModalOpen && (
        <MutationFormModal
          open={isMutationModalOpen}
          onClose={() => setIsMutationModalOpen(false)}
          employees={[employee]}
          defaultEmployee={employee}
          onSubmit={submitMutation}
          onSuccess={(msg) => {
            setScanToast(msg);
            setTimeout(() => setScanToast(null), 5000);
          }}
        />
      )}
    </div>
  );
};

export default EmployeeDetail;
