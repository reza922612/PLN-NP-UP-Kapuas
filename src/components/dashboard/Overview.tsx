import React, { useMemo, useState } from 'react';
import {
  Users,
  Clock,
  Award,
  Building2,
  TrendingUp,
  AlertTriangle,
  Briefcase,
  ShieldCheck,
  Cpu,
  Zap,
  Network,
  ArrowRight,
  History,
  Bell,
  CheckCircle2,
  Plane,
  Car,
  Navigation,
  FileCheck2,
  Plus,
  X,
  ArrowLeftRight,
  Package,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { formatDistanceToNow, parseISO, differenceInDays } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { evaluateCertificationStatus } from '../../lib/certificationStatus';
import { Employee } from '../../types';
import { useUnits } from '../../hooks/useUnits';
import { useActivityLogs } from '../../hooks/useActivityLogs';
import { useSppd } from '../../hooks/useSppd';
import { useVehicleManagement } from '../../hooks/useVehicleManagement';
import { useLetterNumbers } from '../../hooks/useLetterNumbers';
import { useMutations } from '../../hooks/useMutations';
import { useAtk } from '../../hooks/useAtk';
import { formatRupiah } from '../../data/atkConstants';
import SppdFormModal from '../sppd/SppdFormModal';
import VehicleLoanFormModal from '../vehicle/VehicleLoanFormModal';
import LetterNumberFormModal from '../letter/LetterNumberFormModal';
import {
  PageHeader,
  MetricCard,
  SectionCard,
  EmptyState,
  CardGridSkeleton,
} from '../common/DashboardUI';
import { cn } from '../../lib/utils';
import { isEmployeeActiveInOrg } from '../../data/orgUnits';

interface OverviewProps {
  stats: {
    total: number;
    organic: number;
    taskForce: number;
    subcontract: number;
    retirement: number;
    mutasiKeluar?: number;
    totalRegistered?: number;
  };
  employees: Employee[];
  loading?: boolean;
  setActiveTab: (tab: string) => void;
  onSelectEmployee?: (emp: Employee) => void;
}

const DONUT_COLORS = ['#0072BC', '#72C8F1', '#F9D423'];

const Overview: React.FC<OverviewProps> = ({
  stats,
  employees,
  loading = false,
  setActiveTab,
  onSelectEmployee,
}) => {
  const { unitStats, loading: unitsLoading } = useUnits();
  const { logs } = useActivityLogs(true, 6);
  const { sppdStats, saveSppdRequest } = useSppd(true);
  const { loans: vehicleLoans, vehicleStats, saveVehicleLoan } = useVehicleManagement(true);
  const {
    stats: letterStats,
    getNextSequencePreview,
    submitLetterNumberRequest,
  } = useLetterNumbers(true);
  const { mutationStats } = useMutations({ enabled: true, autoApplyScheduled: false });
  const { summaryKpis: atkSummaryKpis } = useAtk(true);
  const [sppdModalOpen, setSppdModalOpen] = useState(false);
  const [vehicleLoanModalOpen, setVehicleLoanModalOpen] = useState(false);
  const [letterModalOpen, setLetterModalOpen] = useState(false);
  const [sppdToast, setSppdToast] = useState<{
    message: string;
    targetTab: 'sppd' | 'vehicles' | 'letter-numbers';
    targetLabel: string;
  } | null>(null);

  const sdmComputed = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();

    let totalCerts = 0;
    let activeCerts = 0;
    let expiringSoonCerts = 0;
    let expiredCerts = 0;
    let retiringThisYear = 0;
    let retiringNext12Months = 0;
    const retiringEmployees: { emp: Employee; dateStr: string; days: number }[] = [];

    const activeEmployees = employees.filter(isEmployeeActiveInOrg);
    activeEmployees.forEach((emp) => {
      if (emp.tanggalPensiunNormal) {
        try {
          const retDate = parseISO(emp.tanggalPensiunNormal);
          const daysLeft = differenceInDays(retDate, now);
          if (retDate.getFullYear() === currentYear && daysLeft >= 0) {
            retiringThisYear += 1;
          }
          if (daysLeft >= 0 && daysLeft <= 365) {
            retiringNext12Months += 1;
            retiringEmployees.push({
              emp,
              dateStr: emp.tanggalPensiunNormal,
              days: daysLeft,
            });
          }
        } catch {
          // ignore malformed date
        }
      }

      (emp.certifications || []).forEach((c) => {
        totalCerts += 1;
        const { statusType } = evaluateCertificationStatus(c.masaBerlaku, now);
        if (statusType === 'expired') {
          expiredCerts += 1;
        } else if (statusType === 'warning') {
          expiringSoonCerts += 1;
        } else {
          activeCerts += 1;
        }
      });
    });

    retiringEmployees.sort((a, b) => a.days - b.days);

    return {
      currentYear,
      totalCerts,
      activeCerts,
      expiringSoonCerts,
      expiredCerts,
      retiringThisYear,
      retiringNext12Months,
      retiringEmployees: retiringEmployees.slice(0, 3),
    };
  }, [employees]);

  const dataStatus = useMemo(
    () => [
      { name: 'Pegawai Organik', value: stats.organic },
      { name: 'Tugas Khusus', value: stats.taskForce },
      { name: 'Tenaga Alih Daya', value: stats.subcontract },
    ],
    [stats]
  );

  const systemData = useMemo(() => {
    return Object.entries(unitStats.systemBreakdown).map(([name, value]) => ({
      name: name.replace(/^Sistem\s+/i, ''),
      fullName: name,
      value: Number(value) || 0,
    }));
  }, [unitStats.systemBreakdown]);

  const typeData = useMemo(() => {
    return Object.entries(unitStats.typeBreakdown).map(([name, value]) => ({
      name,
      value: Number(value) || 0,
    }));
  }, [unitStats.typeBreakdown]);

  if (loading && employees.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Dashboard Eksekutif SIMAP UP Kapuas"
          subtitle="Memuat ringkasan data SDM, sertifikasi, dan aset pembangkit..."
          icon={TrendingUp}
        />
        <CardGridSkeleton count={6} />
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-16">
      <PageHeader
        title="Dashboard Eksekutif UP Kapuas"
        subtitle="Ringkasan terpadu Sumber Daya Manusia, Kompetensi Sertifikasi, dan Aset Pembangkit"
        icon={TrendingUp}
        badge="PT PLN Nusantara Power"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSppdModalOpen(true)}
              className="relative overflow-hidden inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white rounded-xl text-xs font-bold hover:brightness-110 transition-all shadow-xs"
            >
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#F9D423]" />
              <Plane size={14} className="text-[#F9D423]" />
              Pengajuan SPPD
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 rounded-xl text-xs font-bold hover:bg-[#72C8F1]/25 transition-colors"
            >
              Laporan Analitik
              <ArrowRight size={14} />
            </button>
          </div>
        }
      />

      {sppdToast && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3 text-xs font-bold"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{sppdToast.message}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab(sppdToast.targetTab)}
              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
            >
              {sppdToast.targetLabel}
            </button>
            <button
              type="button"
              onClick={() => setSppdToast(null)}
              className="p-1 rounded-lg hover:bg-black/5"
              aria-label="Tutup Notifikasi"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Modern Compact Service Dashboard (2x2 Grid) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Layanan Digital Terpadu UP Kapuas
          </p>
          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 hidden sm:inline">
            Akses cepat operasional &amp; administrasi real-time
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5 items-stretch">
          {/* 1. Pengajuan Surat Perjalanan Dinas (SPPD) */}
          <div className="group relative flex flex-col justify-between rounded-[18px] bg-white dark:bg-[#0F2038] border border-slate-200/85 dark:border-[#1E3A5F]/80 p-5 sm:p-6 min-h-[244px] shadow-xs hover:shadow-lg hover:-translate-y-0.5 hover:border-[#0072BC]/60 dark:hover:border-[#0072BC]/75 transition-all duration-200">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0072BC]/10 dark:bg-[#0072BC]/25 border border-[#0072BC]/25 dark:border-[#72C8F1]/25 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center shrink-0">
                  <Plane size={22} />
                </div>
                <span className="text-[11px] font-bold tracking-wide uppercase text-[#0072BC] dark:text-[#72C8F1] pt-1">
                  Layanan Digital
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[15px] sm:text-base font-extrabold text-[#173B65] dark:text-white tracking-tight leading-snug">
                  Pengajuan Surat Perjalanan Dinas
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300/90 leading-relaxed line-clamp-2">
                  Pengajuan SPPD Diklat maupun Non Diklat secara digital dengan pemilihan unit kerja, kode PRK &amp; COA, moda transportasi, serta dokumen pendukung.
                </p>
              </div>
            </div>

            <div className="pt-4 mt-3 space-y-3.5">
              <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-slate-700/60 border-y border-slate-100 dark:border-slate-700/50 py-2.5">
                <div className="pr-2">
                  <p className="text-sm sm:text-base font-extrabold text-[#0072BC] dark:text-[#72C8F1] font-mono tabular-nums leading-tight">
                    {sppdStats.total}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Total Pengajuan
                  </p>
                </div>
                <div className="px-3">
                  <p className="text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums leading-tight">
                    {sppdStats.pending}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Menunggu Approval
                  </p>
                </div>
                <div className="pl-3">
                  <p className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums leading-tight">
                    {sppdStats.approved + sppdStats.completed}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Disetujui / Selesai
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setSppdModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#005B99] text-white text-xs font-bold transition-colors shadow-xs whitespace-nowrap shrink-0"
                >
                  <Plus size={14} />
                  Buat Pengajuan SPPD
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('sppd')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
                >
                  Monitoring SPPD
                  <ArrowRight size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                </button>
              </div>
            </div>
          </div>

          {/* 2. Peminjaman & Tracking Kendaraan Dinas */}
          <div className="group relative flex flex-col justify-between rounded-[18px] bg-white dark:bg-[#0F2038] border border-slate-200/85 dark:border-[#1E3A5F]/80 p-5 sm:p-6 min-h-[244px] shadow-xs hover:shadow-lg hover:-translate-y-0.5 hover:border-emerald-500/60 dark:hover:border-emerald-500/70 transition-all duration-200">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/25 dark:border-emerald-400/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Car size={22} />
                </div>
                <span className="text-[11px] font-bold tracking-wide uppercase text-emerald-600 dark:text-emerald-400 pt-1">
                  Live GPS &amp; Perintah Jalan
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[15px] sm:text-base font-extrabold text-[#173B65] dark:text-white tracking-tight leading-snug">
                  Peminjaman &amp; Tracking Kendaraan Dinas
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300/90 leading-relaxed line-clamp-2">
                  Pengajuan peminjaman kendaraan dinas, penerbitan Perintah Jalan, dan pemantauan perjalanan melalui peta SIMAP.
                </p>
              </div>
            </div>

            <div className="pt-4 mt-3 space-y-3.5">
              <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-slate-700/60 border-y border-slate-100 dark:border-slate-700/50 py-2.5">
                <div className="pr-2">
                  <p className="text-sm sm:text-base font-extrabold text-[#0072BC] dark:text-[#72C8F1] font-mono tabular-nums leading-tight">
                    {vehicleLoans.length}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Total Pengajuan
                  </p>
                </div>
                <div className="px-3">
                  <p className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums leading-tight">
                    {vehicleStats.activeTrips}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Sedang Berjalan
                  </p>
                </div>
                <div className="pl-3">
                  <p className="text-sm sm:text-base font-extrabold text-[#173B65] dark:text-slate-100 font-mono tabular-nums leading-tight">
                    {vehicleStats.availableVehicles}/{vehicleStats.totalVehicles}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Armada Tersedia
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setVehicleLoanModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs whitespace-nowrap shrink-0"
                >
                  <Plus size={14} />
                  Ajukan Kendaraan Dinas
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('vehicles')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
                >
                  <Navigation size={13} className="text-emerald-600 dark:text-emerald-400" />
                  Pantau Tracking GPS
                </button>
              </div>
            </div>
          </div>

          {/* 3. Nomor Surat & Berita Acara */}
          <div className="group relative flex flex-col justify-between rounded-[18px] bg-white dark:bg-[#0F2038] border border-slate-200/85 dark:border-[#1E3A5F]/80 p-5 sm:p-6 min-h-[244px] shadow-xs hover:shadow-lg hover:-translate-y-0.5 hover:border-amber-500/60 dark:hover:border-[#F9D423]/70 transition-all duration-200">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-500/12 dark:bg-[#F9D423]/15 border border-amber-500/30 dark:border-[#F9D423]/30 text-amber-600 dark:text-[#F9D423] flex items-center justify-center shrink-0">
                  <FileCheck2 size={22} />
                </div>
                <span className="text-[11px] font-bold tracking-wide uppercase text-amber-600 dark:text-[#F9D423] pt-1">
                  Penomoran Otomatis &amp; WA
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[15px] sm:text-base font-extrabold text-[#173B65] dark:text-white tracking-tight leading-snug">
                  Nomor Surat &amp; Berita Acara
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300/90 leading-relaxed line-clamp-2">
                  Penerbitan nomor surat secara otomatis untuk SKT, BA, BAPP, dan dokumen administrasi lainnya dengan sistem penomoran terstruktur.
                </p>
              </div>
            </div>

            <div className="pt-4 mt-3 space-y-3.5">
              <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-slate-700/60 border-y border-slate-100 dark:border-slate-700/50 py-2.5">
                <div className="pr-2">
                  <p className="text-sm sm:text-base font-extrabold text-[#0072BC] dark:text-[#72C8F1] font-mono tabular-nums leading-tight">
                    {letterStats.totalIssued}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Nomor Diterbitkan
                  </p>
                </div>
                <div className="px-3">
                  <p className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums leading-tight">
                    {letterStats.waSent}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Notifikasi Terkirim
                  </p>
                </div>
                <div className="pl-3">
                  <p className="text-sm sm:text-base font-extrabold text-amber-600 dark:text-[#F9D423] font-mono tabular-nums leading-tight">
                    {letterStats.monthCount}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Aktivitas Bulan Ini
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setLetterModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-[#F9D423] dark:hover:bg-[#E6C21B] text-white dark:text-[#0B172A] text-xs font-extrabold transition-colors shadow-xs whitespace-nowrap shrink-0"
                >
                  <Plus size={14} />
                  Ajukan Nomor Surat
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('letter-numbers')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
                >
                  Riwayat &amp; Statistik
                  <ArrowRight size={14} className="text-amber-600 dark:text-[#F9D423]" />
                </button>
              </div>
            </div>
          </div>

          {/* 4. Pengelolaan Alat Tulis Kantor (ATK) UP Kapuas */}
          <div className="group relative flex flex-col justify-between rounded-[18px] bg-white dark:bg-[#0F2038] border border-slate-200/85 dark:border-[#1E3A5F]/80 p-5 sm:p-6 min-h-[244px] shadow-xs hover:shadow-lg hover:-translate-y-0.5 hover:border-cyan-500/60 dark:hover:border-[#72C8F1]/75 transition-all duration-200">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-cyan-500/12 dark:bg-[#72C8F1]/15 border border-cyan-500/25 dark:border-[#72C8F1]/30 text-cyan-600 dark:text-[#72C8F1] flex items-center justify-center shrink-0">
                  <Package size={22} />
                </div>
                <span className="text-[11px] font-bold tracking-wide uppercase text-cyan-600 dark:text-[#72C8F1] pt-1">
                  Inventory &amp; Anggaran
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[15px] sm:text-base font-extrabold text-[#173B65] dark:text-white tracking-tight leading-snug">
                  Pengelolaan ATK UP Kapuas
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300/90 leading-relaxed line-clamp-2">
                  Pengelolaan persediaan ATK, transaksi barang masuk dan keluar, stok minimum, mutasi antarunit, serta monitoring anggaran.
                </p>
              </div>
            </div>

            <div className="pt-4 mt-3 space-y-3.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 border-y border-slate-100 dark:border-slate-700/50 py-2.5 sm:divide-x sm:divide-slate-200/80 dark:sm:divide-slate-700/60">
                <div className="pr-2">
                  <p className="text-sm sm:text-base font-extrabold text-[#0072BC] dark:text-[#72C8F1] font-mono tabular-nums leading-tight">
                    {atkSummaryKpis.totalJenis}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Jenis Barang
                  </p>
                </div>
                <div className="sm:px-2.5">
                  <p className="text-sm sm:text-base font-extrabold text-[#173B65] dark:text-slate-100 font-mono tabular-nums leading-tight">
                    {atkSummaryKpis.totalStok.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Total Stok
                  </p>
                </div>
                <div className="pr-2 sm:px-2.5">
                  <p
                    className={cn(
                      'text-sm sm:text-base font-extrabold font-mono tabular-nums leading-tight',
                      atkSummaryKpis.habisCount + atkSummaryKpis.menipisCount > 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    {atkSummaryKpis.habisCount + atkSummaryKpis.menipisCount}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {atkSummaryKpis.habisCount} Habis · {atkSummaryKpis.menipisCount} Menipis
                  </p>
                </div>
                <div className="sm:pl-2.5 min-w-0">
                  <p
                    className="text-sm sm:text-base font-extrabold text-cyan-700 dark:text-[#72C8F1] font-mono tabular-nums leading-tight truncate"
                    title={formatRupiah(atkSummaryKpis.sisaAnggaranTahunIni)}
                  >
                    {formatRupiah(atkSummaryKpis.sisaAnggaranTahunIni)}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Sisa Anggaran
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('atk')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold transition-colors shadow-xs whitespace-nowrap shrink-0"
                >
                  Kelola &amp; Monitor ATK
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: SDM & Sertifikasi KPI Cards */}
      <div className="space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
          Statistik Sumber Daya Manusia &amp; Sertifikasi
        </p>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          <MetricCard
            title="Total Pegawai Aktif"
            value={stats.total}
            subtitle={
              (stats.mutasiKeluar || 0) + stats.retirement > 0
                ? `${stats.mutasiKeluar || 0} keluar · ${stats.retirement} pensiun`
                : 'Terdaftar aktif di SIMAP'
            }
            icon={Users}
            accent="blue"
            onClick={() => setActiveTab('employees')}
          />
          <MetricCard
            title="Pegawai Organik"
            value={stats.organic}
            subtitle={stats.total > 0 ? `${Math.round((stats.organic / stats.total) * 100)}% dari total aktif` : '0%'}
            icon={ShieldCheck}
            accent="cyan"
          />
          <MetricCard
            title="Tenaga Alih Daya"
            value={stats.subcontract}
            subtitle={`+ ${stats.taskForce} Tugas Khusus`}
            icon={Briefcase}
            accent="navy"
          />
          <MetricCard
            title="Sertifikat Kompetensi"
            value={sdmComputed.totalCerts}
            trend={`${sdmComputed.activeCerts} Aktif`}
            subtitle={
              sdmComputed.expiringSoonCerts > 0
                ? `· ${sdmComputed.expiringSoonCerts} segera habis`
                : 'terdata'
            }
            icon={Award}
            accent="yellow"
            onClick={() => setActiveTab('certifications')}
          />
          <MetricCard
            title="Pensiun <= 12 Bulan"
            value={sdmComputed.retiringNext12Months}
            subtitle={`${sdmComputed.retiringThisYear} thn ${sdmComputed.currentYear} · ${stats.retirement} sudah pensiun`}
            icon={Clock}
            accent={sdmComputed.retiringNext12Months > 0 ? 'amber' : 'emerald'}
          />
        </div>
      </div>

      {/* Row 2: Pembangkit KPI Cards */}
      <div className="space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
          Ringkasan Operasional Pembangkit
        </p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Unit Layanan (ULPL)"
            value={unitsLoading ? '...' : unitStats.totalUnits}
            subtitle="Lokasi unit pembangkit"
            icon={Building2}
            accent="blue"
          />
          <MetricCard
            title="Unit Mesin Terpasang"
            value={unitsLoading ? '...' : unitStats.totalMachines}
            subtitle="Aset pembangkit aktif"
            icon={Cpu}
            accent="cyan"
          />
          <MetricCard
            title="Total Daya Mampu (DMN)"
            value={unitsLoading ? '...' : Number(unitStats.totalCapacity || 0).toLocaleString('id-ID')}
            unit="kW"
            subtitle="Kapasitas nominal gabungan"
            icon={Zap}
            accent="yellow"
          />
          <MetricCard
            title="Sistem Kelistrikan"
            value={unitsLoading ? '...' : Object.keys(unitStats.systemBreakdown).length}
            subtitle="Sistem jaringan terintegrasi"
            icon={Network}
            accent="navy"
          />
        </div>
      </div>

      {/* Row 3: Dashboard Monitoring Mutasi Unit & Jabatan */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Monitoring Mutasi Unit &amp; Jabatan Pegawai
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Statistik pergerakan internal/eksternal, persetujuan SK, dan distribusi mutasi per tahun, unit, serta bidang
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('mutations')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 text-xs font-bold hover:bg-[#72C8F1]/25 transition-colors"
          >
            <ArrowLeftRight size={14} />
            Kelola Mutasi Pegawai
            <ArrowRight size={13} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          <div
            onClick={() => setActiveTab('mutations')}
            className="cursor-pointer rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs hover:border-[#0072BC] transition-colors"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Mutasi Internal
            </p>
            <p className="text-2xl font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-1 tabular-nums">
              {mutationStats.totalInternal}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Lingkup UP Kapuas</p>
          </div>
          <div
            onClick={() => setActiveTab('mutations')}
            className="cursor-pointer rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs hover:border-[#0072BC] transition-colors"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Mutasi Eksternal
            </p>
            <p className="text-2xl font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
              {mutationStats.totalEksternal}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Masuk &amp; Keluar</p>
          </div>
          <div
            onClick={() => setActiveTab('mutations')}
            className="cursor-pointer rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs hover:border-[#0072BC] transition-colors"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Mutasi Antarunit
            </p>
            <p className="text-2xl font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-1 tabular-nums">
              {mutationStats.mutasiAntarUnit}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Perpindahan Unit</p>
          </div>
          <div
            onClick={() => setActiveTab('mutations')}
            className="cursor-pointer rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs hover:border-[#0072BC] transition-colors"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Mutasi Antarbidang
            </p>
            <p className="text-2xl font-extrabold text-cyan-600 dark:text-cyan-400 mt-1 tabular-nums">
              {mutationStats.mutasiAntarBidang}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Lintas Bidang</p>
          </div>
          <div
            onClick={() => setActiveTab('mutations')}
            className="cursor-pointer rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs hover:border-[#0072BC] transition-colors"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Mutasi Jabatan
            </p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {mutationStats.mutasiJabatan}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Promosi / Rotasi</p>
          </div>
          <div
            onClick={() => setActiveTab('mutations')}
            className="cursor-pointer rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs hover:border-amber-500 transition-colors"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Menunggu Approval
            </p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
              {mutationStats.menungguPersetujuan}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Perlu Tinjauan</p>
          </div>
          <div
            onClick={() => setActiveTab('mutations')}
            className="cursor-pointer rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs hover:border-[#0072BC] transition-colors"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Tahun {sdmComputed.currentYear}
            </p>
            <p className="text-2xl font-extrabold text-[#173B65] dark:text-[#F9D423] mt-1 tabular-nums">
              {mutationStats.tahunBerjalan}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Riwayat Berjalan</p>
          </div>
        </div>

        {mutationStats.total > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <SectionCard
              title="Tren Mutasi per Tahun"
              subtitle="Jumlah pengajuan & realisasi mutasi tahunan"
              icon={ArrowLeftRight}
            >
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mutationStats.byYear} margin={{ top: 8, right: 8, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: 'none',
                        backgroundColor: '#173B65',
                        color: '#ffffff',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Total Mutasi" fill="#0072BC" radius={[6, 6, 0, 0]} barSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              title="Mutasi per Unit Kerja Tujuan"
              subtitle="Sebaran mutasi masuk & internal antarunit"
              icon={Building2}
            >
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mutationStats.byUnit} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis type="category" dataKey="name" width={115} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: 'none',
                        backgroundColor: '#173B65',
                        color: '#ffffff',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Mutasi" fill="#72C8F1" radius={[0, 6, 6, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              title="Mutasi per Bidang Tujuan"
              subtitle="Distribusi mutasi berdasarkan master bidang"
              icon={Briefcase}
            >
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mutationStats.byBidang.slice(0, 6)} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis type="category" dataKey="name" width={125} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: 'none',
                        backgroundColor: '#173B65',
                        color: '#ffffff',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Mutasi" fill="#F9D423" radius={[0, 6, 6, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>
        )}
      </div>

      {/* Main Content Split: Charts (2/3) + Sidebar Widgets (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <SectionCard
            title="Kapasitas Pembangkit per Sistem Kelistrikan"
            subtitle="Distribusi Daya Mampu Nominal (kW) berdasarkan data unit aktual"
            icon={Zap}
          >
            {systemData.length > 0 ? (
              <div className="h-[310px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={systemData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(114, 200, 241, 0.12)' }}
                      contentStyle={{
                        borderRadius: '14px',
                        border: '1px solid rgba(114,200,241,0.3)',
                        backgroundColor: '#173B65',
                        color: '#ffffff',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="value" name="Total DMN (kW)" radius={[8, 8, 0, 0]} barSize={44}>
                      {systemData.map((_, index) => (
                        <Cell key={index} fill={index % 2 === 0 ? '#0072BC' : '#72C8F1'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={Zap}
                title="Belum ada data sistem kelistrikan"
                description="Tambahkan data unit pembangkit dan mesin untuk menampilkan grafik distribusi daya."
              />
            )}
          </SectionCard>

          <SectionCard
            title="Komposisi Status Kepegawaian"
            subtitle="Proporsi tenaga kerja PT PLN Nusantara Power UP Kapuas"
            icon={Users}
          >
            {stats.total > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-6">
                <div className="h-[230px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dataStatus}
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                      >
                        {dataStatus.map((_, index) => (
                          <Cell key={index} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: 'none',
                          backgroundColor: '#173B65',
                          color: '#ffffff',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-3">
                  {dataStatus.map((item, idx) => {
                    const pct = stats.total > 0 ? Math.round((item.value / stats.total) * 100) : 0;
                    return (
                      <div
                        key={item.name}
                        className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: DONUT_COLORS[idx] }}
                          />
                          <span className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                            {item.name}
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {item.value} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title="Belum ada data pegawai"
                description="Mulai tambahkan profil pegawai melalui menu Input Pegawai."
              />
            )}
          </SectionCard>
        </div>

        {/* Right Column: Notifications, Machine Breakdown, Recent Activities */}
        <div className="space-y-6">
          {/* Important Information & Alerts */}
          <div className="rounded-2xl pln-gradient p-6 text-white shadow-lg space-y-4 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={17} className="text-[#F9D423]" />
                <h3 className="text-sm font-extrabold tracking-tight">
                  Informasi &amp; Peringatan Penting
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-white/15 text-[#F9D423] text-[10px] font-bold uppercase">
                Monitoring
              </span>
            </div>

            <div className="space-y-2.5">
              {/* Certification alert */}
              <button
                type="button"
                onClick={() => setActiveTab('certifications')}
                className="w-full text-left p-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors flex items-start gap-3"
              >
                {sdmComputed.expiredCerts + sdmComputed.expiringSoonCerts > 0 ? (
                  <AlertTriangle size={16} className="text-[#F9D423] shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 size={16} className="text-[#72C8F1] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">
                    {sdmComputed.expiredCerts + sdmComputed.expiringSoonCerts > 0
                      ? `${sdmComputed.expiredCerts} Expired · ${sdmComputed.expiringSoonCerts} Segera Berakhir`
                      : 'Seluruh Sertifikat Kompetensi Aktif'}
                  </p>
                  <p className="text-[11px] text-white/75 mt-0.5">
                    {sdmComputed.totalCerts} sertifikasi terpantau · Klik untuk tinjau
                  </p>
                </div>
              </button>

              {/* Retirement alert */}
              <div className="p-3.5 rounded-xl bg-white/10 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Clock size={14} className="text-[#72C8F1]" />
                    Proyeksi Pensiun ({sdmComputed.currentYear})
                  </span>
                  <span className="text-xs font-extrabold text-[#F9D423] tabular-nums">
                    {sdmComputed.retiringThisYear} Pegawai
                  </span>
                </div>
                {sdmComputed.retiringEmployees.length > 0 ? (
                  <div className="space-y-1.5 pt-1 border-t border-white/10">
                    {sdmComputed.retiringEmployees.map(({ emp, days }) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => onSelectEmployee && onSelectEmployee(emp)}
                        className="w-full flex items-center justify-between text-[11px] text-white/85 hover:text-[#F9D423] transition-colors"
                      >
                        <span className="truncate font-semibold">{emp.fullName}</span>
                        <span className="shrink-0 ml-2 font-mono text-[10px] text-[#72C8F1]">
                          {days} hr lagi
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-white/70">
                    Tidak ada pegawai memasuki batas pensiun dalam 12 bulan ke depan.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Machine Type Composition */}
          <SectionCard title="Komposisi Jenis Pembangkit" icon={Cpu}>
            {typeData.length > 0 ? (
              <div className="space-y-4">
                {typeData.map((item) => {
                  const pct = unitStats.totalMachines
                    ? Math.round((item.value / unitStats.totalMachines) * 100)
                    : 0;
                  return (
                    <div key={item.name} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs font-bold">
                        <span className="text-[#173B65] dark:text-slate-200">{item.name}</span>
                        <span className="text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {item.value} Unit ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#EAF6FC] dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#0072BC] to-[#72C8F1] rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center py-4">
                Belum ada data mesin terpasang.
              </p>
            )}
          </SectionCard>

          {/* Recent Activity Log Widget */}
          <SectionCard
            title="Aktivitas Terbaru"
            icon={History}
            action={
              <button
                type="button"
                onClick={() => setActiveTab('activity-log')}
                className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
              >
                Semua Log
              </button>
            }
          >
            {logs.length > 0 ? (
              <div className="space-y-4">
                {logs.slice(0, 4).map((log) => {
                  const dt = log.createdAt?.toDate
                    ? log.createdAt.toDate()
                    : log.createdAt?.seconds
                    ? new Date(log.createdAt.seconds * 1000)
                    : null;
                  const dotColor =
                    log.action === 'DELETE'
                      ? 'bg-red-500'
                      : log.action === 'CREATE'
                      ? 'bg-emerald-500'
                      : 'bg-[#0072BC]';
                  return (
                    <div key={log.id} className="flex items-start gap-3">
                      <span className={cn('w-2 h-2 rounded-full mt-1.5 shrink-0', dotColor)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate">
                            {log.entityName}
                          </p>
                          {dt && (
                            <span className="text-[10px] text-slate-400 font-semibold shrink-0">
                              {formatDistanceToNow(dt, { addSuffix: true, locale: idLocale })}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {log.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center py-6">
                Belum ada aktivitas administratif tercatat.
              </p>
            )}
          </SectionCard>
        </div>
      </div>
      <SppdFormModal
        open={sppdModalOpen}
        onClose={() => setSppdModalOpen(false)}
        onSave={saveSppdRequest}
        employees={employees}
        onSavedSuccess={(status, title) => {
          setSppdToast({
            message:
              status === 'Draft'
                ? `Draft SPPD "${title}" berhasil disimpan.`
                : `Pengajuan SPPD "${title}" berhasil dikirim (Status: Menunggu Approval).`,
            targetTab: 'sppd',
            targetLabel: 'Monitoring SPPD',
          });
        }}
      />
      <VehicleLoanFormModal
        open={vehicleLoanModalOpen}
        onClose={() => setVehicleLoanModalOpen(false)}
        onSave={async (input) => {
          const id = await saveVehicleLoan(input);
          setSppdToast({
            message: `Pengajuan peminjaman kendaraan dinas tujuan "${input.tujuan}" berhasil dikirim.`,
            targetTab: 'vehicles',
            targetLabel: 'Lihat Peminjaman & Tracking',
          });
          return id;
        }}
        employees={employees}
      />
      <LetterNumberFormModal
        open={letterModalOpen}
        onClose={() => setLetterModalOpen(false)}
        employees={employees}
        getNextSequencePreview={getNextSequencePreview}
        onSubmit={submitLetterNumberRequest}
        onIssuedSuccess={(req, waResult) => {
          setSppdToast({
            message: waResult.sent
              ? `Nomor surat ${req.nomorSurat} diterbitkan & WhatsApp terkirim ke ${req.nomorWhatsapp}.`
              : `Nomor surat ${req.nomorSurat} diterbitkan (status WA: ${waResult.status}).`,
            targetTab: 'letter-numbers',
            targetLabel: 'Lihat Riwayat Nomor Surat',
          });
        }}
      />
    </div>
  );
};

export default Overview;
