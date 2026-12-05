import React from 'react';
import {
  MapPin,
  FileBadge2,
  ShieldCheck,
  Clock3,
  AlertOctagon,
  Infinity as InfinityIcon,
  MessageSquareText,
  BellRing,
  ArrowRight,
  Building2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { MetricCard, SectionCard } from '../common/DashboardUI';
import LandStatusBadge from './LandStatusBadge';
import {
  displayLandOrDash,
  EvaluatedLandRecord,
  formatLandDate,
  LandDashboardStats,
} from '../../lib/landUtils';
import { LandRecord } from '../../types';

interface LandDashboardTabProps {
  stats: LandDashboardStats;
  evaluatedRecords: EvaluatedLandRecord[];
  onOpenMonitoring: (bucket?: 'all' | 'expired' | '30' | '90' | '180') => void;
  onSelectRecord: (record: LandRecord) => void;
  onOpenRecordsWithStatus: (statusFilter: string) => void;
}

const LandDashboardTab: React.FC<LandDashboardTabProps> = ({
  stats,
  evaluatedRecords,
  onOpenMonitoring,
  onSelectRecord,
  onOpenRecordsWithStatus,
}) => {
  const priorityItems = [...stats.expiredList, ...stats.expiringSoonList].slice(0, 6);
  const recentItems = evaluatedRecords.slice(0, 6);
  const statusPieData = stats.byStatus.filter((s) => s.count > 0);

  return (
    <div className="space-y-6">
      {/* Alert / Reminder Banner for Critical Certificates */}
      {(stats.expiredCount > 0 || stats.akanBerakhir180Count > 0) && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-gradient-to-r from-red-50 via-amber-50 to-orange-50 dark:from-red-950/35 dark:via-amber-950/25 dark:to-orange-950/25 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-300 flex items-center justify-center shrink-0">
              <BellRing size={20} />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                Pengingat Monitoring Masa Berlaku Sertifikat Tanah
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Terdapat{' '}
                <strong className="text-red-600 dark:text-red-400">
                  {stats.expiredCount} sertifikat EXPIRED
                </strong>
                ,{' '}
                <strong className="text-orange-600 dark:text-orange-300">
                  {stats.segeraBerakhir30Count} segera berakhir (≤ 30 hari)
                </strong>
                ,{' '}
                <strong className="text-amber-700 dark:text-amber-300">
                  {stats.perluPerhatian31to90Count} perlu perhatian (31–90 hari)
                </strong>
                , dan{' '}
                <strong className="text-yellow-700 dark:text-yellow-300">
                  {stats.akanBerakhir91to180Count} akan berakhir (91–180 hari)
                </strong>
                .
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {stats.expiredCount > 0 && (
              <button
                type="button"
                onClick={() => onOpenMonitoring('expired')}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors"
              >
                Lihat Expired ({stats.expiredCount})
              </button>
            )}
            {stats.akanBerakhir180Count > 0 && (
              <button
                type="button"
                onClick={() => onOpenMonitoring('180')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
              >
                <span>Monitoring ≤ 180 Hari ({stats.akanBerakhir180Count})</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Data Pertanahan"
          value={stats.totalData}
          unit="Lahan"
          subtitle={`${stats.byDistrict.length} distrik tercatat`}
          icon={MapPin}
          accent="blue"
          onClick={() => onOpenRecordsWithStatus('ALL')}
        />
        <MetricCard
          title="Total Sertifikat"
          value={stats.totalSertifikat}
          unit="Dokumen"
          subtitle="Memiliki nomor/jenis sertifikat"
          icon={FileBadge2}
          accent="navy"
          onClick={() => onOpenRecordsWithStatus('ALL')}
        />
        <MetricCard
          title="Sertifikat Aktif"
          value={stats.aktifCount}
          unit="> 180 Hr"
          subtitle="Masa berlaku aman & aktif"
          icon={ShieldCheck}
          accent="emerald"
          onClick={() => onOpenRecordsWithStatus('AKTIF')}
        />
        <MetricCard
          title="Akan Berakhir (≤ 180 Hr)"
          value={stats.akanBerakhir180Count}
          unit="Dokumen"
          subtitle={`≤30h: ${stats.segeraBerakhir30Count} · 31-90h: ${stats.perluPerhatian31to90Count} · 91-180h: ${stats.akanBerakhir91to180Count}`}
          icon={Clock3}
          accent="amber"
          onClick={() => onOpenMonitoring('180')}
        />
      </div>

      {/* Secondary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          title="Sertifikat Expired"
          value={stats.expiredCount}
          unit="Dokumen"
          subtitle="Lewat tanggal berakhir — perlu tindak lanjut"
          icon={AlertOctagon}
          accent="red"
          onClick={() => onOpenMonitoring('expired')}
        />
        <MetricCard
          title="Tanpa Tanggal Berakhir"
          value={stats.tanpaTanggalBerakhirCount}
          unit="Dokumen"
          subtitle="Status otomatis: BELUM DITENTUKAN"
          icon={InfinityIcon}
          accent="cyan"
          onClick={() => onOpenRecordsWithStatus('BELUM DITENTUKAN')}
        />
        <MetricCard
          title="Memiliki Remark"
          value={stats.remarkCount}
          unit="Catatan"
          subtitle="Data dengan keterangan remark tindak lanjut"
          icon={MessageSquareText}
          accent="yellow"
          onClick={() => onOpenRecordsWithStatus('REMARK_ONLY')}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Per Distrik */}
        <SectionCard
          title="Distribusi Data Pertanahan per Distrik"
          subtitle="Total lahan, sertifikat akan berakhir, dan expired per distrik"
          icon={Building2}
          className="lg:col-span-2"
        >
          {stats.byDistrict.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              Belum ada data distrik yang terisi.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.byDistrict}
                  margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #e2e8f0',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Total Data" fill="#0072BC" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="warning"
                    name="Akan Berakhir (≤180h)"
                    fill="#F59E0B"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar dataKey="expired" name="Expired" fill="#EF4444" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        {/* Status Masa Berlaku Donut */}
        <SectionCard
          title="Komposisi Status Masa Berlaku"
          subtitle="Evaluasi otomatis berbasis tanggal kalender hari ini"
          icon={ShieldCheck}
        >
          {statusPieData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs text-slate-400">
              Belum ada data pertanahan.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusPieData}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {statusPieData.map((entry) => (
                        <Cell key={entry.status} fill={entry.colorHex} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5">
                {stats.byStatus.map((s) => (
                  <button
                    key={s.status}
                    type="button"
                    onClick={() => onOpenRecordsWithStatus(s.status)}
                    className="w-full flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-semibold">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.colorHex }}
                      />
                      {s.label}
                    </span>
                    <span className="font-extrabold text-[#173B65] dark:text-slate-100 tabular-nums">
                      {s.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Jenis Sertifikat + Monitoring Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title="Jumlah Berdasarkan Jenis Sertifikat"
          subtitle="Klasifikasi legalitas hak atas tanah UP Kapuas"
          icon={FileBadge2}
        >
          {stats.byJenis.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Belum ada jenis sertifikat tercatat.
            </div>
          ) : (
            <div className="space-y-3">
              {stats.byJenis.map((item) => {
                const pct =
                  stats.totalData > 0
                    ? Math.round((item.count / stats.totalData) * 100)
                    : 0;
                return (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#173B65] dark:text-slate-200 truncate pr-3">
                        {item.name}
                      </span>
                      <span className="font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums shrink-0">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0072BC] to-[#72C8F1]"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Prioritas Monitoring Masa Berlaku"
          subtitle="Sertifikat expired dan akan berakhir dalam ≤ 180 hari"
          icon={Clock3}
          action={
            <button
              type="button"
              onClick={() => onOpenMonitoring('all')}
              className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
            >
              Buka Monitoring →
            </button>
          }
        >
          {priorityItems.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Tidak ada sertifikat expired maupun mendekati jatuh tempo (≤ 180 hari).
              </p>
              <p className="text-[11px] text-slate-400">
                Seluruh dokumen yang memiliki tanggal berakhir berstatus aktif atau belum ada data jatuh tempo.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {priorityItems.map(({ record, validity }) => (
                <button
                  key={record.landId || record.id}
                  type="button"
                  onClick={() => onSelectRecord(record)}
                  className="w-full py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[#EAF6FC]/50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {displayLandOrDash(record.nomorSertifikat)} · {displayLandOrDash(record.distrik)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Berakhir: {formatLandDate(record.tanggalBerakhir)} ·{' '}
                      {displayLandOrDash(record.jenisSertifikat)}
                    </p>
                  </div>
                  <LandStatusBadge
                    status={validity.status}
                    daysRemaining={validity.daysRemaining}
                  />
                </button>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Latest Input Preview */}
      {recentItems.length > 0 && (
        <SectionCard
          title="Data Pertanahan Terbaru"
          subtitle="Pembaruan dan entri arsip pertanahan paling akhir"
          icon={MapPin}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentItems.map(({ record, validity }) => (
              <button
                key={record.landId || record.id}
                type="button"
                onClick={() => onSelectRecord(record)}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A] hover:border-[#0072BC] dark:hover:border-[#72C8F1] text-left transition-all space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]">
                    {displayLandOrDash(record.distrik)}
                  </span>
                  <LandStatusBadge
                    status={validity.status}
                    daysRemaining={validity.daysRemaining}
                    compact
                  />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                    {displayLandOrDash(record.nomorSertifikat)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {displayLandOrDash(record.lokasiSertifikat)}
                  </p>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>{displayLandOrDash(record.jenisSertifikat)}</span>
                  <span>Berakhir: {formatLandDate(record.tanggalBerakhir)}</span>
                </div>
              </button>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
};

export default LandDashboardTab;
