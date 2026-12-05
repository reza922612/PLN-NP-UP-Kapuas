import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SPPD_UNIT_KERJA_OPTIONS } from '../../../data/sppdConstants';
import {
  HistoryDashboardFilters,
  computeHistoryDashboardAnalytics,
  extractYearFromDate,
} from '../../../lib/employeeHistoryUtils';
import {
  Employee,
  EmployeeEducationHistory,
  EmployeeEvaluationHistory,
  EmployeeGradeHistory,
  EmployeePositionHistory,
  EmployeeTrainingHistory,
} from '../../../types';
import { MetricCard, SectionCard } from '../../common/DashboardUI';

interface EmployeeHistoryDashboardProps {
  employees: Employee[];
  educations: EmployeeEducationHistory[];
  trainings: EmployeeTrainingHistory[];
  evaluations: EmployeeEvaluationHistory[];
  positions: EmployeePositionHistory[];
  grades: EmployeeGradeHistory[];
  canViewEvaluations: boolean;
  canManage: boolean;
  loading?: boolean;
  onOpenEmployeeHistory: (employee: Employee, tab?: 'education' | 'training' | 'cv') => void;
  onOpenBulkImport?: () => void;
}

const CHART_COLORS = ['#0072BC', '#173B65', '#72C8F1', '#F9D423', '#10B981', '#6366F1', '#F59E0B', '#EC4899'];

const INITIAL_FILTERS: HistoryDashboardFilters = {
  unitKerja: 'ALL',
  bidang: 'ALL',
  jabatan: 'ALL',
  grade: 'ALL',
  tahun: 'ALL',
  employeeId: 'ALL',
};

const EmployeeHistoryDashboard: React.FC<EmployeeHistoryDashboardProps> = ({
  employees,
  educations,
  trainings,
  evaluations,
  positions,
  grades,
  canViewEvaluations,
  canManage,
  loading = false,
  onOpenEmployeeHistory,
  onOpenBulkImport,
}) => {
  const [filters, setFilters] = useState<HistoryDashboardFilters>(INITIAL_FILTERS);

  const filterOptions = useMemo(() => {
    const bidangSet = new Set<string>();
    const jabatanSet = new Set<string>();
    const gradeSet = new Set<string>();
    const yearSet = new Set<string>();

    employees.forEach((e) => {
      if ((e.bidang || e.subUnit || '').trim()) bidangSet.add((e.bidang || e.subUnit || '').trim());
      if (e.jabatanLengkap?.trim()) jabatanSet.add(e.jabatanLengkap.trim());
      if ((e.personGrade || e.positionGrade || '').trim()) {
        gradeSet.add((e.personGrade || e.positionGrade || '').trim());
      }
    });

    educations.forEach((r) => {
      const y = extractYearFromDate(r.tahunLulus || r.tahunMasuk);
      if (y) yearSet.add(y);
    });
    trainings.forEach((r) => {
      const y = extractYearFromDate(r.tglPenyelesaian || r.rTglMulai || r.rTglSelesai);
      if (y) yearSet.add(y);
    });
    positions.forEach((r) => {
      const y = extractYearFromDate(r.tanggalMulai);
      if (y) yearSet.add(y);
    });
    grades.forEach((r) => {
      const y = extractYearFromDate(r.tanggalEfektif || r.tanggalPerubahan);
      if (y) yearSet.add(y);
    });
    if (canViewEvaluations) {
      evaluations.forEach((r) => {
        if (r.tahunPenilaian) yearSet.add(String(r.tahunPenilaian));
      });
    }

    return {
      bidangs: Array.from(bidangSet).sort(),
      jabatans: Array.from(jabatanSet).sort(),
      grades: Array.from(gradeSet).sort(),
      years: Array.from(yearSet).sort((a, b) => Number(b) - Number(a)),
    };
  }, [employees, educations, trainings, positions, grades, evaluations, canViewEvaluations]);

  const analytics = useMemo(
    () =>
      computeHistoryDashboardAnalytics({
        employees,
        educations,
        trainings,
        evaluations,
        positions,
        grades,
        canViewEvaluations,
        filters,
      }),
    [employees, educations, trainings, evaluations, positions, grades, canViewEvaluations, filters]
  );

  const empById = useMemo(() => {
    const map = new Map<string, Employee>();
    employees.forEach((e) => {
      if (e.id) map.set(e.id, e);
    });
    return map;
  }, [employees]);

  const topTrainedSummary = analytics.topTrainedEmployees[0] || null;
  const highestEduSummary = analytics.highestEduEmployees[0] || null;

  return (
    <div className="space-y-6">
      {/* 6 Filters Toolbar */}
      <div className="corporate-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
              Filter Analitik History &amp; Kompetensi Pegawai
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Menampilkan {analytics.totalEmployees} pegawai dengan seluruh riwayat terintegrasi berdasarkan NIP
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && onOpenBulkImport && (
              <button
                type="button"
                onClick={onOpenBulkImport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
              >
                <FileSpreadsheet size={14} />
                Import Massal Pelatihan (CSV / Excel)
              </button>
            )}
            <button
              type="button"
              onClick={() => setFilters(INITIAL_FILTERS)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 text-xs font-bold"
            >
              <RotateCcw size={13} />
              Reset Filter
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 text-xs">
          <select
            value={filters.unitKerja}
            onChange={(e) => setFilters((p) => ({ ...p, unitKerja: e.target.value }))}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Unit Kerja</option>
            {SPPD_UNIT_KERJA_OPTIONS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={filters.bidang}
            onChange={(e) => setFilters((p) => ({ ...p, bidang: e.target.value }))}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Bidang</option>
            {filterOptions.bidangs.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={filters.jabatan}
            onChange={(e) => setFilters((p) => ({ ...p, jabatan: e.target.value }))}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jabatan</option>
            {filterOptions.jabatans.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>

          <select
            value={filters.grade}
            onChange={(e) => setFilters((p) => ({ ...p, grade: e.target.value }))}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Grade</option>
            {filterOptions.grades.map((g) => (
              <option key={g} value={g}>
                Grade {g}
              </option>
            ))}
          </select>

          <select
            value={filters.tahun}
            onChange={(e) => setFilters((p) => ({ ...p, tahun: e.target.value }))}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Tahun</option>
            {filterOptions.years.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          <select
            value={filters.employeeId}
            onChange={(e) => setFilters((p) => ({ ...p, employeeId: e.target.value }))}
            className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Pegawai</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName} ({e.nip})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary KPI Grid (Covers KPIs 1,2,3,4,5,6,10) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Pegawai"
          value={analytics.totalEmployees}
          unit="Pegawai"
          subtitle="Sesuai filter unit & bidang"
          icon={Users}
          accent="blue"
        />
        <MetricCard
          title="Total Riwayat Pendidikan"
          value={analytics.totalEducations}
          unit="Rekaman"
          subtitle={
            highestEduSummary
              ? `Tertinggi: ${highestEduSummary.jenjang} (${highestEduSummary.nama})`
              : 'Belum ada data pendidikan'
          }
          icon={GraduationCap}
          accent="navy"
        />
        <MetricCard
          title="Total Pelatihan / Diklat"
          value={analytics.totalTrainings}
          unit="Program"
          subtitle={
            topTrainedSummary
              ? `Terbanyak: ${topTrainedSummary.nama} (${topTrainedSummary.count}x)`
              : 'Belum ada data pelatihan'
          }
          icon={BookOpen}
          accent="cyan"
        />
        <MetricCard
          title="Total Sertifikat"
          value={analytics.totalCertificates}
          unit="Dokumen"
          subtitle={`${analytics.uniqueTrainingCertCodes} kode sertifikat diklat`}
          icon={Award}
          accent="yellow"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          title="Riwayat Kompetensi Lengkap"
          value={analytics.completeCompetencyCount}
          unit={`dari ${analytics.totalEmployees} Pegawai`}
          subtitle="Pendidikan + Pelatihan + Jabatan + Grade terisi"
          icon={CheckCircle2}
          accent="emerald"
        />
        <MetricCard
          title="Pegawai Pelatihan Terbanyak"
          value={topTrainedSummary ? topTrainedSummary.count : 0}
          unit="Diklat"
          subtitle={topTrainedSummary ? `${topTrainedSummary.nama} (${topTrainedSummary.nip})` : 'Belum ada data'}
          icon={TrendingUp}
          accent="blue"
          onClick={
            topTrainedSummary && empById.get(topTrainedSummary.employeeId)
              ? () => onOpenEmployeeHistory(empById.get(topTrainedSummary.employeeId)!, 'training')
              : undefined
          }
        />
        <MetricCard
          title="Pendidikan Tertinggi"
          value={highestEduSummary ? highestEduSummary.jenjang : '-'}
          subtitle={
            highestEduSummary
              ? `${highestEduSummary.nama} · ${highestEduSummary.institusi}`
              : 'Belum ada data pendidikan'
          }
          icon={GraduationCap}
          accent="amber"
          onClick={
            highestEduSummary && empById.get(highestEduSummary.employeeId)
              ? () => onOpenEmployeeHistory(empById.get(highestEduSummary.employeeId)!, 'education')
              : undefined
          }
        />
      </div>

      {loading && (
        <div className="text-xs font-bold text-[#0072BC] px-2">
          Menyinkronkan dataset history pegawai...
        </div>
      )}

      {/* Charts Grid: Distribusi Pendidikan, Distribusi Grade, Distribusi Jabatan */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard title="Distribusi Jenjang Pendidikan" icon={GraduationCap}>
          {analytics.educationDistribution.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">Belum ada data pendidikan.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.educationDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={2}
                    label={({ name, value }) => `${name} (${value})`}
                  >
                    {analytics.educationDistribution.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Distribusi Grade Pegawai" icon={Award}>
          {analytics.gradeDistribution.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">Belum ada data grade.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.gradeDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={45} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="value" name="Pegawai" fill="#0072BC" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Distribusi Jabatan (Top 10)" icon={Briefcase}>
          {analytics.jabatanDistribution.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">Belum ada data jabatan.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.jabatanDistribution}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 10 }} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v)}
                  />
                  <Tooltip />
                  <Bar dataKey="value" name="Pegawai" fill="#173B65" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Leaderboards: Top Trained + Highest Education */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard title="Pegawai dengan Pelatihan Terbanyak" icon={BookOpen}>
          {analytics.topTrainedEmployees.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Belum ada data pelatihan terstruktur untuk periode/filter ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.topTrainedEmployees.map((item, idx) => {
                const emp = empById.get(item.employeeId);
                return (
                  <button
                    key={item.employeeId}
                    type="button"
                    onClick={() => emp && onOpenEmployeeHistory(emp, 'training')}
                    className="w-full text-left p-3 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 hover:bg-[#EAF6FC] dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#173B65] text-[#F9D423] text-xs font-black flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#173B65] dark:text-white truncate">
                          {item.nama}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono truncate">
                          NIP {item.nip} · {item.unit}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="px-2.5 py-1 rounded-lg bg-[#0072BC] text-white text-[11px] font-black">
                        {item.count} Program
                      </span>
                      <p className="text-[10px] text-emerald-600 font-bold mt-0.5">{item.lulusCount} Lulus</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Pegawai dengan Pendidikan Tertinggi" icon={GraduationCap}>
          {analytics.highestEduEmployees.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Belum ada data pendidikan tercatat.</p>
          ) : (
            <div className="space-y-2.5">
              {analytics.highestEduEmployees.map((item, idx) => {
                const emp = empById.get(item.employeeId);
                return (
                  <button
                    key={item.employeeId}
                    type="button"
                    onClick={() => emp && onOpenEmployeeHistory(emp, 'education')}
                    className="w-full text-left p-3 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 hover:bg-[#EAF6FC] dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-xs font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#173B65] dark:text-white truncate">
                          {item.nama}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {item.institusi !== '-' ? item.institusi : item.unit} · NIP {item.nip}
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-black shrink-0">
                      {item.jenjang}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Role-Gated Statistik Penilaian Semester (Strictly hidden from viewer) */}
      {canViewEvaluations && analytics.evaluationStats && (
        <SectionCard
          title="Statistik Penilaian Semester (Akses Admin Terbatas)"
          subtitle={`Total ${analytics.evaluationStats.totalRecords} evaluasi · Rata-rata skor: ${
            analytics.evaluationStats.averageScore ?? '-'
          }`}
          icon={ClipboardCheck}
          action={
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase">
              <ShieldCheck size={12} /> RBAC Admin
            </span>
          }
        >
          {analytics.evaluationStats.byPeriod.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Belum ada rekaman penilaian semester untuk filter saat ini.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.evaluationStats.byPeriod} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="periode" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="rataRata" name="Rata-Rata Nilai" fill="#0072BC" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      )}

      {/* Pegawai dengan Riwayat Kompetensi Lengkap */}
      <SectionCard
        title={`Pegawai dengan Riwayat Kompetensi Lengkap (${analytics.completeCompetencyCount})`}
        subtitle="Memiliki minimal 1 rekaman pada Pendidikan, Pelatihan, Jabatan, dan Grade"
        icon={CheckCircle2}
      >
        {analytics.completeCompetencyEmployees.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Belum ada pegawai dengan kelengkapan keempat riwayat (Pendidikan, Pelatihan, Jabatan, Grade).
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {analytics.completeCompetencyEmployees.slice(0, 12).map((emp) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => onOpenEmployeeHistory(emp, 'cv')}
                className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 hover:bg-[#EAF6FC] border border-slate-100 dark:border-slate-800 text-left transition-colors"
              >
                <p className="text-xs font-extrabold text-[#173B65] dark:text-white truncate">
                  {emp.fullName}
                </p>
                <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                  NIP {emp.nip} · {emp.unitPelaksana}
                </p>
                <p className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] mt-1 truncate">
                  {emp.jabatanLengkap}
                </p>
              </button>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default EmployeeHistoryDashboard;
