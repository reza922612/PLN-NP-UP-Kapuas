import React, { useMemo, useState } from 'react';
import { Employee, ExternalMutationDirection, MutationType } from '../../types';
import {
  Search,
  Filter,
  Download,
  Eye,
  Edit,
  Trash2,
  FileSpreadsheet,
  FileText,
  Printer,
  ChevronLeft,
  ChevronRight,
  Users,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Building2,
  Upload,
  ArrowLeftRight,
  UserCheck,
  UserPlus,
  UserMinus,
  Clock,
  CheckCircle2,
  X,
  BarChart3,
  FileBadge2,
  BellRing,
  AlertTriangle,
  Scale,
  Loader2,
} from 'lucide-react';
import { formatDate, calculateAge, calculateTenure, cn } from '../../lib/utils';
import { StoredImage } from '../common/StoredFileUI';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import Papa from 'papaparse';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  PageHeader,
  EmptyState,
  TableSkeleton,
  ConfirmDialog,
} from '../common/DashboardUI';
import EmployeeCsvImportModal from './EmployeeCsvImportModal';
import MutationFormModal from './MutationFormModal';
import EmployeeHistoryDashboard from './history/EmployeeHistoryDashboard';
import TrainingImportModal from './history/TrainingImportModal';
import { EmployeeDetailTab } from './EmployeeDetail';
import { useEmployeeHistory } from '../../hooks/useEmployeeHistory';
import {
  CsvEmployeeImportRow,
  CsvImportProgress,
  CsvImportResult,
} from '../../hooks/useEmployees';
import { SubmitMutationInput } from '../../hooks/useMutations';
import {
  ORG_UNITS,
  computeEmployeeHeadcountSummary,
  resolveEmployeeBidang,
  resolveEmployeeLifecycleStatus,
} from '../../data/orgUnits';
import { mapUnitPelaksanaToSppdUnit } from '../../data/sppdConstants';
import {
  GradeAlignmentCategory,
  analyzeEmployeeGradeAlignment,
  analyzePositionTenureAlarm,
  computeEmployeeAnalyticsSummary,
} from '../../lib/employeeAnalytics';
import { downloadCompleteEmployeeWorkbook } from '../../lib/employeeSpreadsheet';

interface EmployeeListProps {
  employees: Employee[];
  loading?: boolean;
  onView: (emp: Employee, initialTab?: EmployeeDetailTab) => void;
  onEdit?: (emp: Employee) => void;
  onDelete?: (id: string) => Promise<void>;
  canDelete?: boolean;
  onCsvImport?: (
    rows: CsvEmployeeImportRow[],
    onProgress?: (progress: CsvImportProgress) => void
  ) => Promise<CsvImportResult>;
  onOpenMutations?: () => void;
  mutationStats?: {
    totalInternal: number;
    totalEksternal: number;
    eksternalMasuk: number;
    eksternalKeluar: number;
    totalPensiun: number;
  };
  onSubmitMutation?: (input: SubmitMutationInput) => Promise<string>;
  canManageMutations?: boolean;
}

type SortField =
  | 'fullName'
  | 'nip'
  | 'jabatanLengkap'
  | 'status'
  | 'tanggalPengangkatan'
  | 'tanggalMulaiJabatan';

type GradeMatchFilter = 'ALL' | GradeAlignmentCategory;
type TenureAlarmFilter = 'ALL' | 'OVER_3_YEARS' | 'NORMAL' | 'BELUM_DIISI';

const EmployeeList: React.FC<EmployeeListProps> = ({
  employees,
  loading = false,
  onView,
  onEdit,
  onDelete,
  canDelete,
  onCsvImport,
  onOpenMutations,
  mutationStats,
  onSubmitMutation,
  canManageMutations = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterUnit, setFilterUnit] = useState('All');
  const [filterPlacement, setFilterPlacement] = useState<'Aktif' | 'Mutasi Keluar' | 'Pensiun' | 'All'>('Aktif');
  const [filterGradeMatch, setFilterGradeMatch] = useState<GradeMatchFilter>('ALL');
  const [filterTenureAlarm, setFilterTenureAlarm] = useState<TenureAlarmFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('fullName');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmDeleteEmp, setConfirmDeleteEmp] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [mutationModal, setMutationModal] = useState<{
    open: boolean;
    employee: Employee | null;
    jenis: MutationType;
    arah: ExternalMutationDirection;
  }>({ open: false, employee: null, jenis: 'Internal', arah: 'Masuk' });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'directory' | 'history-dashboard'>('directory');
  const [trainingImportOpen, setTrainingImportOpen] = useState(false);
  const itemsPerPage = 10;

  const {
    educations: allEducations,
    trainings: allTrainings,
    evaluations: allEvaluations,
    positions: allPositions,
    grades: allGrades,
    loading: historyLoading,
    isAdminOrSuper: canManageHistory,
    canViewEvaluations,
    bulkImportTrainings,
  } = useEmployeeHistory({
    enabled: activeView === 'history-dashboard' || trainingImportOpen,
  });

  const headcount = useMemo(
    () => computeEmployeeHeadcountSummary(employees),
    [employees]
  );

  const canonicalUnitSet = useMemo(() => new Set<string>(ORG_UNITS.map((u) => u.id)), []);

  const unitOptions = useMemo(() => {
    const set = new Set<string>(ORG_UNITS.map((u) => u.id));
    employees.forEach((e) => {
      if (e.unitPelaksana) set.add(mapUnitPelaksanaToSppdUnit(e.unitPelaksana));
    });
    return Array.from(set);
  }, [employees]);

  const placementScopedEmployees = useMemo(() => {
    if (filterPlacement === 'All') return employees;
    return employees.filter((emp) => resolveEmployeeLifecycleStatus(emp) === filterPlacement);
  }, [employees, filterPlacement]);

  const analyticsSummary = useMemo(
    () => computeEmployeeAnalyticsSummary(placementScopedEmployees),
    [placementScopedEmployees]
  );

  const filteredAndSorted = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = employees.filter((emp) => {
      const matchesSearch =
        !q ||
        emp.fullName.toLowerCase().includes(q) ||
        emp.nip.toLowerCase().includes(q) ||
        emp.jabatanLengkap?.toLowerCase().includes(q) ||
        emp.unitPelaksana?.toLowerCase().includes(q) ||
        (emp.personGrade || '').toLowerCase().includes(q) ||
        (emp.positionGrade || '').toLowerCase().includes(q);
      const matchesStatus = filterStatus === 'All' || emp.status === filterStatus;
      const matchesUnit =
        filterUnit === 'All' ||
        (canonicalUnitSet.has(filterUnit)
          ? mapUnitPelaksanaToSppdUnit(emp.unitPelaksana) === filterUnit
          : emp.unitPelaksana === filterUnit);
      const lifecycleVal = resolveEmployeeLifecycleStatus(emp);
      const matchesPlacement = filterPlacement === 'All' || lifecycleVal === filterPlacement;

      const gradeInfo = analyzeEmployeeGradeAlignment(emp.personGrade, emp.positionGrade);
      const matchesGrade = filterGradeMatch === 'ALL' || gradeInfo.category === filterGradeMatch;

      const tenureInfo = analyzePositionTenureAlarm(emp.tanggalMulaiJabatan);
      const matchesTenureAlarm =
        filterTenureAlarm === 'ALL' ||
        (filterTenureAlarm === 'OVER_3_YEARS' && tenureInfo.alarmStatus === 'ALARM_EVALUASI') ||
        (filterTenureAlarm === 'NORMAL' && tenureInfo.alarmStatus === 'NORMAL') ||
        (filterTenureAlarm === 'BELUM_DIISI' && tenureInfo.alarmStatus === 'BELUM_DIISI');

      return (
        matchesSearch &&
        matchesStatus &&
        matchesUnit &&
        matchesPlacement &&
        matchesGrade &&
        matchesTenureAlarm
      );
    });

    return [...filtered].sort((a, b) => {
      const valA = (a[sortField] || '').toString().toLowerCase();
      const valB = (b[sortField] || '').toString().toLowerCase();
      const cmp = valA.localeCompare(valB);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    employees,
    searchTerm,
    filterStatus,
    filterUnit,
    filterPlacement,
    filterGradeMatch,
    filterTenureAlarm,
    sortField,
    sortDir,
    canonicalUnitSet,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * itemsPerPage;
  const currentItems = filteredAndSorted.slice(startIdx, startIdx + itemsPerPage);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setCurrentPage(1);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown size={12} className="text-slate-300" />;
    return sortDir === 'asc' ? (
      <ArrowUp size={12} className="text-[#0072BC] dark:text-[#72C8F1]" />
    ) : (
      <ArrowDown size={12} className="text-[#0072BC] dark:text-[#72C8F1]" />
    );
  };

  const exportExcel = async () => {
    if (employees.length === 0 || exportingExcel) return;
    setExportingExcel(true);
    try {
      let educationsForExport = allEducations;
      let trainingsForExport = allTrainings;

      if (educationsForExport.length === 0 || trainingsForExport.length === 0) {
        try {
          const [eduSnap, trnSnap] = await Promise.all([
            educationsForExport.length === 0
              ? getDocs(query(collection(db, 'employee_educations'), limit(4000)))
              : Promise.resolve(null),
            trainingsForExport.length === 0
              ? getDocs(query(collection(db, 'employee_trainings'), limit(4000)))
              : Promise.resolve(null),
          ]);
          if (eduSnap) {
            educationsForExport = eduSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as any),
            }));
          }
          if (trnSnap) {
            trainingsForExport = trnSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as any),
            }));
          }
        } catch {
          // Optional history collections; continue exporting all core Employee records cleanly
        }
      }

      downloadCompleteEmployeeWorkbook(
        employees,
        {
          resolveLifecycleStatus: resolveEmployeeLifecycleStatus,
          resolveBidang: resolveEmployeeBidang,
          calculateAge,
          calculateTenure,
          formatDate,
          analyzeGradeAlignment: analyzeEmployeeGradeAlignment,
          analyzeTenureAlarm: analyzePositionTenureAlarm,
        },
        {
          educations: educationsForExport,
          trainings: trainingsForExport,
        }
      );

      setToastMsg(
        `Berhasil mengunduh file Excel lengkap untuk seluruh ${employees.length} data pegawai (beserta grade, masa jabatan, keluarga, pelatihan, dan sertifikasi).`
      );
      setTimeout(() => setToastMsg(null), 5000);
    } finally {
      setExportingExcel(false);
    }
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    (doc as any).autoTable({
      head: [['NIP', 'Nama', 'Jabatan', 'Grade (PG/Pos)', 'Masa Jabatan', 'Status']],
      body: filteredAndSorted.map((e) => {
        const gradeInfo = analyzeEmployeeGradeAlignment(e.personGrade, e.positionGrade);
        const tenureInfo = analyzePositionTenureAlarm(e.tanggalMulaiJabatan);
        return [
          e.nip,
          e.fullName,
          e.jabatanLengkap,
          `${e.personGrade || '-'} / ${e.positionGrade || '-'} (${gradeInfo.shortLabel})`,
          tenureInfo.isOverThreeYears
            ? `${tenureInfo.formattedTenure} [ALARM >3 Thn]`
            : tenureInfo.formattedTenure,
          e.status,
        ];
      }),
    });
    doc.save('Data_Pegawai_PLN_NP_Kapuas.pdf');
  };

  const exportCSV = () => {
    const rows = employees.map((e) => {
      const gradeInfo = analyzeEmployeeGradeAlignment(e.personGrade, e.positionGrade);
      const tenureAlarm = analyzePositionTenureAlarm(e.tanggalMulaiJabatan);
      return {
        NIP: e.nip || '-',
        'Nama Lengkap': e.fullName || '-',
        'Nomor KPS': e.noKPS || '-',
        Jabatan: e.jabatanLengkap || '-',
        'Unit Pelaksana': e.unitPelaksana || '-',
        'Sub Unit': e.subUnit || '-',
        Bidang: resolveEmployeeBidang(e),
        'Status Pegawai': e.status || '-',
        'Status Penempatan': resolveEmployeeLifecycleStatus(e),
        Perusahaan: e.perusahaan || '-',
        'Person Grade': e.personGrade || '-',
        'Position Grade': e.positionGrade || '-',
        'Kesesuaian Grade': gradeInfo.shortLabel,
        'Selisih Level Grade': gradeInfo.diff === null ? '-' : String(gradeInfo.diff),
        'Masa Kerja': calculateTenure(e.tanggalPengangkatan),
        'Tgl Mulai Jabatan': e.tanggalMulaiJabatan || '-',
        'Masa Jabatan': tenureAlarm.formattedTenure,
        'Alarm Masa Jabatan (> 3 Thn)': tenureAlarm.shortLabel,
        'Rekomendasi Evaluasi Jabatan': tenureAlarm.recommendation,
        'Umur (Tahun)': calculateAge(e.tanggalLahir),
        'Jenis Kelamin': e.jenisKelamin || '-',
        Agama: e.agama || '-',
        'Pendidikan Terakhir': e.pendidikanTerakhir || '-',
        'Email Korporat': e.emailKorporat || '-',
        'Nomor Telepon': e.noTelepon || '-',
        'Alamat Lengkap': e.alamatLengkap || '-',
        'Tanggal Lahir': formatDate(e.tanggalLahir),
        'Tanggal Masuk': formatDate(e.tanggalMasuk),
        'Tanggal CP': formatDate(e.tanggalCalonPegawai),
        'Tanggal Pengangkatan': formatDate(e.tanggalPengangkatan),
        'Tanggal Pensiun Normal': formatDate(e.tanggalPensiunNormal),
        'Nomor KTP': e.noKTP || '-',
        'Nomor NPWP': e.noNPWP || '-',
        'BPJS Kesehatan': e.noBPJSKesehatan || '-',
        'BPJS Ketenagakerjaan': e.noBPJSKetenagakerjaan || '-',
        'Atasan Langsung': e.atasanNama || '-',
        'Jumlah Keluarga': e.familyMembers?.length || 0,
        'Jumlah Pelatihan': e.trainings?.length || 0,
        'Jumlah Sertifikasi': e.certifications?.length || 0,
      };
    });

    const csv = Papa.unparse(rows);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `Data_Pegawai_Lengkap_PLN_NP_Kapuas_${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Direktori Data Pegawai"
        subtitle="Jumlah pegawai aktif terkini tersinkron otomatis terhadap mutasi internal, eksternal, masuk, keluar, dan pensiun"
        icon={Users}
        badge={
          filterPlacement === 'Aktif'
            ? `${headcount.activeTotal} Pegawai Aktif Terkini`
            : `${filteredAndSorted.length} dari ${headcount.totalRegistered} Arsip Pegawai`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canManageMutations && onSubmitMutation && (
              <button
                type="button"
                onClick={() =>
                  setMutationModal({
                    open: true,
                    employee: null,
                    jenis: 'Internal',
                    arah: 'Masuk',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white rounded-xl text-xs font-bold hover:brightness-110 transition-all shadow-xs"
              >
                <ArrowLeftRight size={14} className="text-[#F9D423]" />
                Catat Mutasi / Pensiun
              </button>
            )}
            {onOpenMutations && (
              <button
                type="button"
                onClick={onOpenMutations}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#173B65] text-white rounded-xl text-xs font-bold hover:bg-[#0072BC] transition-colors shadow-xs"
              >
                <ArrowLeftRight size={14} className="text-[#F9D423]" />
                Riwayat Mutasi
              </button>
            )}
            {onCsvImport && (
              <button
                type="button"
                onClick={() => setCsvImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#EAF6FC] dark:bg-[#0072BC]/20 border border-[#72C8F1]/50 text-[#0072BC] dark:text-[#72C8F1] rounded-xl text-xs font-bold hover:bg-[#0072BC] hover:text-white transition-colors"
              >
                <Upload size={14} />
                Impor Excel / CSV
              </button>
            )}
            <button
              type="button"
              onClick={exportCSV}
              disabled={employees.length === 0}
              title={`Unduh seluruh ${employees.length} data pegawai dalam format CSV`}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1] rounded-xl text-xs font-bold hover:border-[#0072BC] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download size={14} />
              CSV Lengkap
            </button>
            <button
              type="button"
              onClick={exportExcel}
              disabled={employees.length === 0 || exportingExcel}
              title={`Unduh seluruh ${employees.length} data pegawai lengkap ke Excel`}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-bold hover:border-emerald-500 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {exportingExcel ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              {exportingExcel ? 'Menyiapkan Excel...' : `Excel Lengkap (${employees.length})`}
            </button>
            <button
              type="button"
              onClick={exportPDF}
              disabled={filteredAndSorted.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold hover:border-red-500 transition-colors disabled:opacity-40"
            >
              <FileText size={14} />
              PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65] transition-colors shadow-xs"
            >
              <Printer size={14} />
              Cetak
            </button>
          </div>
        }
      />

      {toastMsg && (
        <div
          role="status"
          className="p-4 rounded-2xl border bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3 text-xs font-bold"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button type="button" onClick={() => setToastMsg(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Sub-view Switcher: Direktori Pegawai vs Dashboard History & Kompetensi */}
      <div className="corporate-card p-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveView('directory')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all',
              activeView === 'directory'
                ? 'bg-[#0072BC] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC] dark:hover:bg-slate-800'
            )}
          >
            <Users size={14} />
            Direktori Pegawai
          </button>
          <button
            type="button"
            onClick={() => setActiveView('history-dashboard')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all',
              activeView === 'history-dashboard'
                ? 'bg-[#0072BC] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC] dark:hover:bg-slate-800'
            )}
          >
            <BarChart3 size={14} />
            Dashboard History &amp; Kompetensi Pegawai
          </button>
        </div>

        {canManageMutations && (
          <button
            type="button"
            onClick={() => setTrainingImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
          >
            <FileSpreadsheet size={14} />
            Import Pelatihan (CSV / Excel)
          </button>
        )}
      </div>

      {activeView === 'history-dashboard' ? (
        <EmployeeHistoryDashboard
          employees={employees}
          educations={allEducations}
          trainings={allTrainings}
          evaluations={allEvaluations}
          positions={allPositions}
          grades={allGrades}
          canViewEvaluations={canViewEvaluations}
          canManage={canManageHistory}
          loading={historyLoading}
          onOpenEmployeeHistory={(emp, tab) => onView(emp, tab || 'cv')}
          onOpenBulkImport={canManageHistory ? () => setTrainingImportOpen(true) : undefined}
        />
      ) : (
        <>

      {/* Real-time Headcount & Movement Summary */}
      <div className="corporate-card p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => {
              setFilterPlacement('Aktif');
              setFilterUnit('All');
              setCurrentPage(1);
            }}
            className={cn(
              'text-left p-3.5 rounded-xl border transition-all',
              filterPlacement === 'Aktif'
                ? 'bg-[#EAF6FC]/85 dark:bg-[#0072BC]/20 border-[#0072BC] dark:border-[#72C8F1] ring-1 ring-[#0072BC]/30'
                : 'bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-[#0072BC]'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pegawai Aktif Terkini
              </span>
              <UserCheck size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
              {headcount.activeTotal}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Org {headcount.organic} · TK {headcount.taskForce} · TAD {headcount.subcontract}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenMutations?.()}
            className="text-left p-3.5 rounded-xl border bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-[#0072BC] transition-all"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mutasi Internal
              </span>
              <ArrowLeftRight size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
              {mutationStats?.totalInternal ?? 0}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Antarunit, bidang &amp; jabatan
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterPlacement('Aktif');
              setCurrentPage(1);
            }}
            className="text-left p-3.5 rounded-xl border bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-emerald-500 transition-all"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mutasi Masuk
              </span>
              <UserPlus size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
              {mutationStats?.eksternalMasuk ?? 0}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Penambahan pegawai masuk
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenMutations?.()}
            className="text-left p-3.5 rounded-xl border bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-cyan-500 transition-all"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mutasi Eksternal
              </span>
              <Building2 size={14} className="text-cyan-600 dark:text-cyan-400 shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
              {mutationStats?.totalEksternal ?? 0}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              {mutationStats?.eksternalMasuk ?? 0} Masuk · {mutationStats?.eksternalKeluar ?? 0} Keluar
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterPlacement('Mutasi Keluar');
              setCurrentPage(1);
            }}
            className={cn(
              'text-left p-3.5 rounded-xl border transition-all',
              filterPlacement === 'Mutasi Keluar'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 ring-1 ring-amber-400/40'
                : 'bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-amber-500'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mutasi Keluar
              </span>
              <UserMinus size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
              {headcount.mutasiKeluarCount}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Keluar · tidak dihitung aktif
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterPlacement('Pensiun');
              setCurrentPage(1);
            }}
            className={cn(
              'text-left p-3.5 rounded-xl border transition-all',
              filterPlacement === 'Pensiun'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 ring-1 ring-rose-400/40'
                : 'bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-rose-500'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pensiun
              </span>
              <Clock size={14} className="text-rose-600 dark:text-rose-400 shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
              {headcount.pensiunCount}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Purna tugas · arsip tersimpan
            </p>
          </button>
        </div>

        {/* Unit Active Breakdown Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
            Aktif per Unit:
          </span>
          <button
            type="button"
            onClick={() => {
              setFilterUnit('All');
              setFilterPlacement('Aktif');
              setCurrentPage(1);
            }}
            className={cn(
              'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors',
              filterUnit === 'All' && filterPlacement === 'Aktif'
                ? 'bg-[#0072BC] text-white border-[#0072BC]'
                : 'bg-[#F4F8FB] dark:bg-slate-800/80 text-[#173B65] dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0072BC]'
            )}
          >
            Semua Unit ({headcount.activeTotal})
          </button>
          {ORG_UNITS.map((unit) => {
            const count = headcount.byUnit[unit.id] || 0;
            const active = filterUnit === unit.id && filterPlacement === 'Aktif';
            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => {
                  setFilterUnit(unit.id);
                  setFilterPlacement('Aktif');
                  setCurrentPage(1);
                }}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors tabular-nums',
                  active
                    ? 'bg-[#0072BC] text-white border-[#0072BC]'
                    : 'bg-[#F4F8FB] dark:bg-slate-800/80 text-[#173B65] dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0072BC]'
                )}
              >
                {unit.shortName}: {count}
              </button>
            );
          })}
        </div>

        {/* Kesesuaian Person Grade vs Position Grade & Alarm Masa Jabatan */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setFilterGradeMatch((prev) => (prev === 'SELEVEL' ? 'ALL' : 'SELEVEL'));
              setCurrentPage(1);
            }}
            className={cn(
              'text-left p-3.5 rounded-xl border transition-all',
              filterGradeMatch === 'SELEVEL'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 ring-1 ring-emerald-400/40'
                : 'bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-emerald-500'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Person &amp; Position Grade Selevel
              </span>
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
              {analyticsSummary.gradeSelevelCount}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Person Grade sama / selevel Position Grade
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterGradeMatch((prev) => (prev === 'BEDA_1_LEVEL' ? 'ALL' : 'BEDA_1_LEVEL'));
              setCurrentPage(1);
            }}
            className={cn(
              'text-left p-3.5 rounded-xl border transition-all',
              filterGradeMatch === 'BEDA_1_LEVEL'
                ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 border-[#0072BC] ring-1 ring-[#0072BC]/30'
                : 'bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-[#0072BC]'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Grade Berbeda 1 Level
              </span>
              <Scale size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-1 tabular-nums">
              {analyticsSummary.gradeDiff1Count}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              +1 Level: {analyticsSummary.gradeDiff1HigherCount} · -1 Level: {analyticsSummary.gradeDiff1LowerCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterGradeMatch((prev) => (prev === 'BEDA_LEBIH' ? 'ALL' : 'BEDA_LEBIH'));
              setCurrentPage(1);
            }}
            className={cn(
              'text-left p-3.5 rounded-xl border transition-all',
              filterGradeMatch === 'BEDA_LEBIH'
                ? 'bg-slate-100 dark:bg-slate-800 border-slate-500 ring-1 ring-slate-400/40'
                : 'bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-slate-400'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Selisih &gt; 1 Level / Lainnya
              </span>
              <AlertTriangle size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
            </div>
            <p className="text-xl font-extrabold text-[#173B65] dark:text-slate-200 mt-1 tabular-nums">
              {analyticsSummary.gradeDiffMoreCount}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
              Belum lengkap: {analyticsSummary.gradeIncompleteCount} pegawai
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterTenureAlarm((prev) => (prev === 'OVER_3_YEARS' ? 'ALL' : 'OVER_3_YEARS'));
              setCurrentPage(1);
            }}
            className={cn(
              'text-left p-3.5 rounded-xl border transition-all',
              filterTenureAlarm === 'OVER_3_YEARS'
                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 ring-1 ring-rose-400/40'
                : analyticsSummary.alarmOver3YearsCount > 0
                ? 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70 hover:border-rose-500'
                : 'bg-[#F8FBFD] dark:bg-[#0B172A]/70 border-slate-200/80 dark:border-slate-800 hover:border-amber-500'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                Alarm Masa Jabatan &gt; 3 Thn
              </span>
              <BellRing
                size={14}
                className={cn(
                  'shrink-0',
                  analyticsSummary.alarmOver3YearsCount > 0
                    ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                    : 'text-slate-400'
                )}
              />
            </div>
            <p className="text-xl font-extrabold text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
              {analyticsSummary.alarmOver3YearsCount}
            </p>
            <p className="text-[10px] text-amber-800 dark:text-amber-300 font-bold mt-0.5 truncate">
              Disarankan usul evaluasi jabatan
            </p>
          </button>
        </div>
      </div>

      {/* Alarm Banner Masa Jabatan > 3 Tahun */}
      {analyticsSummary.alarmOver3YearsCount > 0 && (
        <div className="corporate-card p-4 sm:p-5 border-l-4 border-l-rose-500 bg-gradient-to-r from-rose-50/90 via-amber-50/70 to-white dark:from-rose-950/35 dark:via-amber-950/20 dark:to-[#0E1A2E] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-200 dark:border-rose-800">
                <BellRing size={18} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    Alarm Evaluasi Jabatan
                  </span>
                  <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                    {analyticsSummary.alarmOver3YearsCount} Pegawai Memiliki Masa Jabatan Melewati Batas 3 Tahun
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Pegawai dengan masa jabatan lebih dari 3 tahun pada posisi saat ini{' '}
                  <strong className="text-rose-700 dark:text-rose-300">
                    disarankan untuk diusulkan evaluasi jabatan
                  </strong>{' '}
                  (rotasi, promosi, atau penyesuaian formasi).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFilterTenureAlarm((prev) => (prev === 'OVER_3_YEARS' ? 'ALL' : 'OVER_3_YEARS'));
                  setCurrentPage(1);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap shrink-0',
                  filterTenureAlarm === 'OVER_3_YEARS'
                    ? 'bg-[#173B65] text-white hover:bg-[#0072BC]'
                    : 'bg-rose-600 text-white hover:bg-rose-700'
                )}
              >
                <BellRing size={13} />
                {filterTenureAlarm === 'OVER_3_YEARS'
                  ? 'Tampilkan Semua Pegawai'
                  : `Lihat ${analyticsSummary.alarmOver3YearsCount} Pegawai Terkena Alarm`}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-rose-200/70 dark:border-rose-900/50">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              Prioritas Evaluasi:
            </span>
            {analyticsSummary.alarmedEmployees.slice(0, 6).map(({ employee: emp, tenure }) => (
              <button
                key={emp.id || emp.nip}
                type="button"
                onClick={() => onView(emp, 'employment')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0E1A2E] border border-rose-200 dark:border-rose-800/70 text-[11px] font-bold text-[#173B65] dark:text-slate-200 hover:border-rose-500 transition-colors"
                title={`${emp.jabatanLengkap} — Disarankan untuk diusulkan evaluasi jabatan`}
              >
                <span className="truncate max-w-[140px]">{emp.fullName}</span>
                <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-mono text-[10px] tabular-nums">
                  {tenure.formattedTenure}
                </span>
              </button>
            ))}
            {analyticsSummary.alarmedEmployees.length > 6 && (
              <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400">
                +{analyticsSummary.alarmedEmployees.length - 6} pegawai lainnya
              </span>
            )}
          </div>
        </div>
      )}

      <div className="corporate-card overflow-hidden">
        {/* Toolbar */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800/80 bg-[#F8FBFD] dark:bg-[#11223B]/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Cari nama, NIP, jabatan, atau unit..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] focus:border-transparent outline-none transition-all placeholder:text-slate-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <Filter size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
              >
                <option value="All" className="dark:bg-slate-900">Semua Status</option>
                <option value="Pegawai Organik" className="dark:bg-slate-900">Organik</option>
                <option value="Pegawai Tugas Khusus" className="dark:bg-slate-900">Tugas Khusus</option>
                <option value="Tenaga Alih Daya" className="dark:bg-slate-900">Alih Daya</option>
              </select>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <Building2 size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={filterUnit}
                onChange={(e) => {
                  setFilterUnit(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none max-w-[190px]"
              >
                <option value="All" className="dark:bg-slate-900">Semua Unit</option>
                {unitOptions.map((u) => (
                  <option key={u} value={u} className="dark:bg-slate-900">
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <ArrowLeftRight size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={filterPlacement}
                onChange={(e) => {
                  setFilterPlacement(e.target.value as 'Aktif' | 'Mutasi Keluar' | 'Pensiun' | 'All');
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
              >
                <option value="Aktif" className="dark:bg-slate-900">Aktif Bertugas</option>
                <option value="Mutasi Keluar" className="dark:bg-slate-900">Mutasi Keluar</option>
                <option value="Pensiun" className="dark:bg-slate-900">Pensiun / Purna Tugas</option>
                <option value="All" className="dark:bg-slate-900">Semua Penempatan (Termasuk Arsip)</option>
              </select>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <Scale size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={filterGradeMatch}
                onChange={(e) => {
                  setFilterGradeMatch(e.target.value as GradeMatchFilter);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
              >
                <option value="ALL" className="dark:bg-slate-900">Semua Kesesuaian Grade</option>
                <option value="SELEVEL" className="dark:bg-slate-900">Person &amp; Position Grade Selevel</option>
                <option value="BEDA_1_LEVEL" className="dark:bg-slate-900">Grade Berbeda 1 Level (±1)</option>
                <option value="BEDA_LEBIH" className="dark:bg-slate-900">Selisih &gt; 1 Level / Lainnya</option>
                <option value="BELUM_LENGKAP" className="dark:bg-slate-900">Grade Belum Lengkap</option>
              </select>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <BellRing size={14} className="text-rose-500" />
              <select
                value={filterTenureAlarm}
                onChange={(e) => {
                  setFilterTenureAlarm(e.target.value as TenureAlarmFilter);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
              >
                <option value="ALL" className="dark:bg-slate-900">Semua Masa Jabatan</option>
                <option value="OVER_3_YEARS" className="dark:bg-slate-900">Alarm &gt; 3 Tahun (Usul Evaluasi)</option>
                <option value="NORMAL" className="dark:bg-slate-900">Normal (≤ 3 Tahun)</option>
                <option value="BELUM_DIISI" className="dark:bg-slate-900">Tgl Mulai Jabatan Kosong</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table Content */}
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : currentItems.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Tidak ada data pegawai ditemukan"
            description="Sesuaikan kata kunci pencarian, filter status kepegawaian, atau unit pelaksana."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] border-b border-slate-100 dark:border-slate-800">
                <tr className="text-[11px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('fullName')}
                      className="inline-flex items-center gap-1.5 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                    >
                      Pegawai {renderSortIcon('fullName')}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('nip')}
                      className="inline-flex items-center gap-1.5 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                    >
                      NIP {renderSortIcon('nip')}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('jabatanLengkap')}
                      className="inline-flex items-center gap-1.5 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                    >
                      Jabatan &amp; Unit {renderSortIcon('jabatanLengkap')}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    Person vs Position Grade
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1.5 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                    >
                      Status Kepegawaian {renderSortIcon('status')}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('tanggalMulaiJabatan')}
                      className="inline-flex items-center gap-1.5 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                    >
                      Masa Jabatan &amp; Alarm {renderSortIcon('tanggalMulaiJabatan')}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {currentItems.map((emp) => {
                  const initials = emp.fullName
                    .split(' ')
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase();
                  const lifecycleStatus = resolveEmployeeLifecycleStatus(emp);
                  const gradeInfo = analyzeEmployeeGradeAlignment(emp.personGrade, emp.positionGrade);
                  const tenureAlarm = analyzePositionTenureAlarm(emp.tanggalMulaiJabatan);
                  return (
                    <tr
                      key={emp.id}
                      className={cn(
                        'hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10 transition-colors group',
                        tenureAlarm.isOverThreeYears && 'bg-rose-50/30 dark:bg-rose-950/10'
                      )}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0 border border-[#72C8F1]/30">
                            {emp.photoUrl ? (
                              <StoredImage
                                src={emp.photoUrl}
                                alt={emp.fullName}
                                className="w-full h-full object-cover"
                                fallback={initials || 'P'}
                              />
                            ) : (
                              initials || 'P'
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-[#173B65] dark:text-slate-100 truncate max-w-[200px]">
                              {emp.fullName}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate max-w-[200px]">
                              {emp.emailKorporat || '-'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                        {emp.nip}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#173B65] dark:text-slate-200 line-clamp-1 max-w-[220px]">
                          {emp.jabatanLengkap}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate max-w-[220px]">
                          {emp.unitPelaksana}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="space-y-1">
                          <p className="font-mono font-bold text-[#173B65] dark:text-slate-200 tabular-nums whitespace-nowrap">
                            PG: {gradeInfo.personGradeRaw} · Pos: {gradeInfo.positionGradeRaw}
                          </p>
                          <span
                            title={gradeInfo.detailLabel}
                            className={cn(
                              'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap',
                              gradeInfo.category === 'SELEVEL'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                                : gradeInfo.category === 'BEDA_1_LEVEL'
                                ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/50 dark:border-[#0072BC]/50'
                                : gradeInfo.category === 'BEDA_LEBIH'
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            )}
                          >
                            {gradeInfo.shortLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide',
                                emp.status === 'Pegawai Organik'
                                  ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1]'
                                  : emp.status === 'Pegawai Tugas Khusus'
                                  ? 'bg-amber-50 dark:bg-[#F9D423]/15 text-amber-700 dark:text-[#F9D423]'
                                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              )}
                            >
                              {emp.status}
                            </span>
                            {lifecycleStatus === 'Mutasi Keluar' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                                Mutasi Keluar
                              </span>
                            )}
                            {lifecycleStatus === 'Pensiun' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                                Pensiun
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-medium text-slate-400 truncate max-w-[170px]">
                            {emp.perusahaan}
                          </p>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="space-y-1">
                          <p className="font-bold text-[#173B65] dark:text-slate-200 tabular-nums whitespace-nowrap">
                            {tenureAlarm.hasStartDate
                              ? `Jabatan: ${tenureAlarm.formattedTenure}`
                              : emp.masaJabatan || 'Jabatan: -'}
                          </p>
                          {tenureAlarm.isOverThreeYears ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 whitespace-nowrap">
                                <BellRing size={10} />
                                Alarm &gt; 3 Tahun
                              </span>
                              <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300 leading-tight max-w-[190px]">
                                Disarankan untuk diusulkan evaluasi jabatan
                              </p>
                            </div>
                          ) : (
                            <p className="text-[10px] font-medium text-slate-400 tabular-nums">
                              Masa Kerja: {calculateTenure(emp.tanggalPengangkatan)}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onView(emp, 'personal')}
                            title="Lihat Profil Detail"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-bold text-[11px] hover:bg-[#0072BC] hover:text-white transition-colors"
                          >
                            <Eye size={13} />
                            Detail
                          </button>
                          <button
                            type="button"
                            onClick={() => onView(emp, 'cv')}
                            title="Buka Generator CV Digital"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200 font-bold text-[11px] hover:bg-[#173B65] hover:text-white transition-colors"
                          >
                            <FileBadge2 size={13} />
                            CV
                          </button>
                          {canManageMutations && onSubmitMutation && (
                            <button
                              type="button"
                              onClick={() =>
                                setMutationModal({
                                  open: true,
                                  employee: emp,
                                  jenis: 'Internal',
                                  arah: 'Masuk',
                                })
                              }
                              title="Catat Mutasi / Pensiun"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0072BC] dark:hover:text-[#72C8F1] hover:bg-[#EAF6FC] dark:hover:bg-slate-800 transition-colors"
                            >
                              <ArrowLeftRight size={14} />
                            </button>
                          )}
                          {onEdit && (
                            <button
                              type="button"
                              onClick={() => onEdit(emp)}
                              title="Edit Data Pegawai"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0072BC] dark:hover:text-[#72C8F1] hover:bg-[#EAF6FC] dark:hover:bg-slate-800 transition-colors"
                            >
                              <Edit size={14} />
                            </button>
                          )}
                          {canDelete && onDelete && emp.id && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEmp(emp)}
                              title="Hapus Pegawai"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filteredAndSorted.length > 0 && (
          <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#F8FBFD] dark:bg-[#0B172A]/60">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              Menampilkan{' '}
              <span className="font-bold text-[#173B65] dark:text-slate-200">
                {startIdx + 1}–{Math.min(startIdx + itemsPerPage, filteredAndSorted.length)}
              </span>{' '}
              dari{' '}
              <span className="font-bold text-[#173B65] dark:text-slate-200">
                {filteredAndSorted.length}
              </span>{' '}
              pegawai
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-[#0072BC] disabled:opacity-35 transition-colors"
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="px-3 text-xs font-bold text-[#173B65] dark:text-slate-200 tabular-nums">
                  Hal {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-[#0072BC] disabled:opacity-35 transition-colors"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

        </>
      )}

      {canManageHistory && (
        <TrainingImportModal
          open={trainingImportOpen}
          onClose={() => setTrainingImportOpen(false)}
          employees={employees}
          existingTrainings={allTrainings}
          onCommitImport={bulkImportTrainings}
        />
      )}

      <ConfirmDialog
        open={!!confirmDeleteEmp}
        title="Hapus Data Pegawai?"
        description={
          confirmDeleteEmp ? (
            <>
              Anda akan menghapus{' '}
              <span className="font-bold text-[#173B65] dark:text-slate-200">
                {confirmDeleteEmp.fullName}
              </span>{' '}
              (NIP: {confirmDeleteEmp.nip}). Tindakan ini akan dicatat di Activity Log.
            </>
          ) : null
        }
        loading={deleting}
        onCancel={() => setConfirmDeleteEmp(null)}
        onConfirm={async () => {
          if (!confirmDeleteEmp?.id || !onDelete) return;
          setDeleting(true);
          try {
            await onDelete(confirmDeleteEmp.id);
            setConfirmDeleteEmp(null);
          } finally {
            setDeleting(false);
          }
        }}
      />

      {onCsvImport && (
        <EmployeeCsvImportModal
          open={csvImportOpen}
          onClose={() => setCsvImportOpen(false)}
          employees={employees}
          onImport={onCsvImport}
        />
      )}

      {canManageMutations && onSubmitMutation && (
        <MutationFormModal
          open={mutationModal.open}
          onClose={() => setMutationModal((prev) => ({ ...prev, open: false }))}
          employees={employees}
          defaultEmployee={mutationModal.employee}
          defaultJenisMutasi={mutationModal.jenis}
          defaultArahMutasi={mutationModal.arah}
          onSubmit={onSubmitMutation}
          onSuccess={(msg) => {
            setToastMsg(msg);
            setTimeout(() => setToastMsg(null), 5000);
          }}
        />
      )}
    </div>
  );
};

export default EmployeeList;
