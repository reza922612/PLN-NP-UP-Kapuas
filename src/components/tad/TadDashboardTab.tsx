import React, { useMemo, useState } from 'react';
import {
  Users,
  Building2,
  MapPin,
  Award,
  Search,
  Briefcase,
  GraduationCap,
  ArrowRight,
  Clock,
  Filter,
  Plus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import { MetricCard, SectionCard, EmptyState } from '../common/DashboardUI';
import { TadEmployee, TadVendorMaster } from '../../types';
import {
  computeTadDashboardStats,
  displayOrDash,
  formatTadDate,
  getTadDisplayLabel,
  resolveTadLogoUrl,
} from '../../lib/tadUtils';
import {
  getLocationsForTadUnit,
  TAD_UNIT_OPTIONS,
} from '../../data/tadConstants';
import { TadAvatar, TadLogoBadge } from './TadLogoBadge';

interface TadDashboardTabProps {
  records: TadEmployee[];
  vendors: TadVendorMaster[];
  canEdit: boolean;
  onCreateNew: () => void;
  onViewDetail: (record: TadEmployee) => void;
  onOpenList: () => void;
}

const CHART_COLORS = ['#0072BC', '#0EA5E9', '#10B981', '#F59E0B', '#6366F1', '#EC4899'];

export const TadDashboardTab: React.FC<TadDashboardTabProps> = ({
  records,
  vendors,
  canEdit,
  onCreateNew,
  onViewDetail,
  onOpenList,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [vendorFilter, setVendorFilter] = useState('ALL');

  const availableLocations = useMemo(() => {
    if (unitFilter === 'ALL') return [];
    return getLocationsForTadUnit(unitFilter);
  }, [unitFilter]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((r) => {
      const matchSearch =
        !q ||
        (r.nama || '').toLowerCase().includes(q) ||
        (r.nid || '').toLowerCase().includes(q) ||
        (r.jabatan || '').toLowerCase().includes(q) ||
        (r.perusahaan || '').toLowerCase().includes(q) ||
        (r.lokasiPembangkit || '').toLowerCase().includes(q);
      const matchUnit = unitFilter === 'ALL' || (r.unitKerja || '') === unitFilter;
      const matchLoc =
        locationFilter === 'ALL' || (r.lokasiPembangkit || '') === locationFilter;
      const matchVendor =
        vendorFilter === 'ALL' || (r.perusahaan || '') === vendorFilter;
      return matchSearch && matchUnit && matchLoc && matchVendor;
    });
  }, [records, searchTerm, unitFilter, locationFilter, vendorFilter]);

  const stats = useMemo(
    () => computeTadDashboardStats(filteredRecords, vendors),
    [filteredRecords, vendors]
  );

  const recentEntries = useMemo(() => filteredRecords.slice(0, 6), [filteredRecords]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Tenaga Alih Daya"
          value={stats.totalTad}
          unit="Personel"
          subtitle={`Dari ${records.length} total data tersimpan`}
          icon={Users}
          accent="blue"
          onClick={onOpenList}
        />
        <MetricCard
          title="Unit Layanan Terisi"
          value={stats.activeUnitCount}
          unit={`/ ${TAD_UNIT_OPTIONS.length} Unit`}
          subtitle={`${stats.locationCounts.filter((l) => l.count > 0).length} lokasi pembangkit aktif`}
          icon={MapPin}
          accent="cyan"
        />
        <MetricCard
          title="Perusahaan Penyedia"
          value={stats.activeVendorCount}
          unit={`/ ${vendors.length} Vendor`}
          subtitle="Vendor penyedia jasa TAD aktif"
          icon={Building2}
          accent="emerald"
        />
        <MetricCard
          title="Riwayat Sertifikasi"
          value={stats.totalCertifications}
          unit="Sertifikat"
          subtitle="Kompetensi & keahlian TAD tercatat"
          icon={Award}
          accent="yellow"
        />
      </div>

      {/* Quick Interactive Filter Bar */}
      <div className="corporate-card p-4 bg-[#F8FBFD] dark:bg-[#0E1A2E]">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama TAD, NID, jabatan, atau perusahaan..."
              className="w-full pl-9 pr-4 py-2 bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 rounded-xl">
              <Filter size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={unitFilter}
                onChange={(e) => {
                  setUnitFilter(e.target.value);
                  setLocationFilter('ALL');
                }}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
              >
                <option value="ALL" className="dark:bg-slate-900">
                  Semua Unit Kerja
                </option>
                {TAD_UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u} className="dark:bg-slate-900">
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {unitFilter !== 'ALL' && availableLocations.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 rounded-xl">
                <MapPin size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none"
                >
                  <option value="ALL" className="dark:bg-slate-900">
                    Semua Lokasi Pembangkit
                  </option>
                  {availableLocations.map((loc) => (
                    <option key={loc} value={loc} className="dark:bg-slate-900">
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 rounded-xl">
              <Building2 size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none max-w-[220px]"
              >
                <option value="ALL" className="dark:bg-slate-900">
                  Semua Perusahaan Penyedia
                </option>
                {vendors.map((v) => (
                  <option key={v.vendorId} value={v.namaPerusahaan} className="dark:bg-slate-900">
                    {v.namaPerusahaan}
                  </option>
                ))}
              </select>
            </div>

            {(searchTerm || unitFilter !== 'ALL' || vendorFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setUnitFilter('ALL');
                  setLocationFilter('ALL');
                  setVendorFilter('ALL');
                }}
                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-[#0072BC] dark:text-slate-400 bg-slate-100 dark:bg-slate-800 transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Charts Grid Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Distribusi TAD per Unit Kerja"
          subtitle="Sebaran personel alih daya di UP Kapuas dan Unit Layanan"
          icon={MapPin}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.unitCounts}
                margin={{ top: 10, right: 16, left: -12, bottom: 24 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                  interval={0}
                  angle={-12}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                />
                <Bar dataKey="count" name="Jumlah TAD" radius={[8, 8, 0, 0]} maxBarSize={44}>
                  {stats.unitCounts.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Jumlah TAD per Perusahaan Penyedia"
          subtitle="Proporsi tenaga alih daya berdasarkan vendor outsourcing"
          icon={Building2}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={stats.vendorCounts}
                margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={185}
                  tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                />
                <Bar dataKey="count" name="Jumlah TAD" radius={[0, 8, 8, 0]} maxBarSize={28}>
                  {stats.vendorCounts.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Charts Grid Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Komposisi TAD berdasarkan Jabatan"
          subtitle="Top jabatan tenaga alih daya terbanyak"
          icon={Briefcase}
        >
          {stats.jabatanCounts.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="Belum Ada Data Jabatan"
              description="Data jabatan TAD akan tampil otomatis setelah personel ditambahkan."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={stats.jabatanCounts.slice(0, 8)}
                  margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={165}
                    tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                  />
                  <Bar dataKey="count" name="Personel" fill="#0072BC" radius={[0, 8, 8, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="TAD berdasarkan Pendidikan Terakhir"
          subtitle="Distribusi jenjang pendidikan formal tenaga alih daya"
          icon={GraduationCap}
        >
          {stats.educationCounts.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="Belum Ada Data Pendidikan"
              description="Data pendidikan terakhir akan tampil setelah data TAD tersedia."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.educationCounts}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {stats.educationCounts.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                        fontWeight: 600,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {stats.educationCounts.map((item, idx) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="text-xs font-bold text-[#173B65] dark:text-slate-200 truncate">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Location Breakdown Pills/Cards */}
      <SectionCard
        title="Sebaran Lokasi Pembangkit (TAD)"
        subtitle="Rincian jumlah TAD per Unit Layanan dan Lokasi Pembangkit"
        icon={MapPin}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.locationCounts.map((loc) => (
            <div
              key={`${loc.unit}_${loc.location}`}
              className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#091426] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                  {loc.unit}
                </p>
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate mt-0.5">
                  {loc.location}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-extrabold tabular-nums shrink-0">
                {loc.count}
              </span>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Recent TAD Table */}
      <SectionCard
        title="Daftar Tenaga Alih Daya Terbaru"
        subtitle="Personel TAD yang terakhir ditambahkan atau diperbarui"
        icon={Clock}
        action={
          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
              >
                <Plus size={14} />
                Input TAD
              </button>
            )}
            <button
              type="button"
              onClick={onOpenList}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-slate-800 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:brightness-95 transition-all"
            >
              Lihat Semua
              <ArrowRight size={13} />
            </button>
          </div>
        }
      >
        {recentEntries.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum Ada Data Tenaga Alih Daya"
            description="Klik tombol Input TAD untuk menambahkan data Tenaga Alih Daya baru. Semua field bersifat opsional dan dapat dilengkapi bertahap."
            action={
              canEdit ? (
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0072BC] hover:bg-[#173B65] text-white rounded-xl text-xs font-bold transition-colors"
                >
                  <Plus size={15} />
                  Tambah Data TAD Pertama
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentEntries.map((rec) => {
              const logo = resolveTadLogoUrl(rec, vendors);
              return (
                <div
                  key={rec.tadId || rec.id}
                  onClick={() => onViewDetail(rec)}
                  className="py-3.5 px-2 -mx-2 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#EAF6FC]/45 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TadAvatar fotoUrl={rec.fotoUrl} nama={rec.nama} size="md" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                        {getTadDisplayLabel(rec)}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {displayOrDash(rec.jabatan)} · {displayOrDash(rec.unitKerja)} (
                        {displayOrDash(rec.lokasiPembangkit)})
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    <TadLogoBadge
                      logoUrl={logo}
                      companyName={rec.perusahaan}
                      size="sm"
                    />
                    <div className="text-right hidden md:block">
                      <p className="text-[11px] font-bold text-[#173B65] dark:text-slate-200 max-w-[180px] truncate">
                        {displayOrDash(rec.perusahaan)}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Masuk: {formatTadDate(rec.tanggalMasukKerja)}
                      </p>
                    </div>
                    <ArrowRight size={14} className="text-slate-300" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
