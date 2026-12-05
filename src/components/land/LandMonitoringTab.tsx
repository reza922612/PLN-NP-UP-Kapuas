import React, { useMemo, useState } from 'react';
import {
  Clock3,
  AlertOctagon,
  Eye,
  Edit3,
  FileSpreadsheet,
  FileText,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import {
  displayLandOrDash,
  EvaluatedLandRecord,
  formatLandDate,
} from '../../lib/landUtils';
import {
  buildFilteredRecordsDataset,
  exportLandDatasetToCsv,
  exportLandDatasetToExcel,
  exportLandDatasetToPdf,
  printLandDataset,
} from '../../lib/landExport';
import { LandDistrict, LandRecord } from '../../types';
import { EmptyState, SectionCard } from '../common/DashboardUI';
import LandStatusBadge from './LandStatusBadge';
import { cn } from '../../lib/utils';

export type MonitoringBucket = 'all' | '30' | '90' | '180' | 'expired';

interface LandMonitoringTabProps {
  evaluatedRecords: EvaluatedLandRecord[];
  districts: LandDistrict[];
  canManage: boolean;
  initialBucket?: MonitoringBucket;
  onView: (record: LandRecord) => void;
  onEdit: (record: LandRecord) => void;
}

const BUCKETS: { id: MonitoringBucket; label: string; desc: string }[] = [
  { id: 'all', label: 'Semua Perlu Perhatian', desc: 'Expired + Akan Berakhir ≤ 180 hari' },
  { id: 'expired', label: 'Sudah Expired', desc: 'Melewati tanggal berakhir' },
  { id: '30', label: '≤ 30 Hari', desc: 'Segera berakhir (0–30 hari)' },
  { id: '90', label: '≤ 90 Hari', desc: 'Perlu perhatian (0–90 hari)' },
  { id: '180', label: '≤ 180 Hari', desc: 'Mendekati jatuh tempo (0–180 hari)' },
];

const LandMonitoringTab: React.FC<LandMonitoringTabProps> = ({
  evaluatedRecords,
  districts,
  canManage,
  initialBucket = 'all',
  onView,
  onEdit,
}) => {
  const [bucket, setBucket] = useState<MonitoringBucket>(initialBucket);
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [jenisFilter, setJenisFilter] = useState('ALL');
  const [lembagaFilter, setLembagaFilter] = useState('ALL');

  const counts = useMemo(() => {
    let expired = 0;
    let d30 = 0;
    let d90 = 0;
    let d180 = 0;
    evaluatedRecords.forEach(({ validity }) => {
      if (validity.isExpired) expired += 1;
      if (validity.isExpiringWithin30) d30 += 1;
      if (validity.isExpiringWithin90) d90 += 1;
      if (validity.isExpiringWithin180) d180 += 1;
    });
    return {
      all: expired + d180,
      expired,
      '30': d30,
      '90': d90,
      '180': d180,
    };
  }, [evaluatedRecords]);

  const districtOptions = useMemo(() => {
    const set = new Set<string>(districts.map((d) => d.name));
    evaluatedRecords.forEach((e) => {
      if (e.record.distrik) set.add(e.record.distrik);
    });
    return Array.from(set);
  }, [districts, evaluatedRecords]);

  const jenisOptions = useMemo(() => {
    const set = new Set<string>();
    evaluatedRecords.forEach((e) => {
      if (e.record.jenisSertifikat) set.add(e.record.jenisSertifikat);
    });
    return Array.from(set).sort();
  }, [evaluatedRecords]);

  const lembagaOptions = useMemo(() => {
    const set = new Set<string>();
    evaluatedRecords.forEach((e) => {
      if (e.record.lembaga) set.add(e.record.lembaga);
    });
    return Array.from(set).sort();
  }, [evaluatedRecords]);

  const filtered = useMemo(() => {
    return evaluatedRecords
      .filter(({ record, validity }) => {
        if (bucket === 'expired' && !validity.isExpired) return false;
        if (bucket === '30' && !validity.isExpiringWithin30) return false;
        if (bucket === '90' && !validity.isExpiringWithin90) return false;
        if (bucket === '180' && !validity.isExpiringWithin180) return false;
        if (bucket === 'all' && !validity.isExpired && !validity.isExpiringWithin180) {
          return false;
        }
        if (districtFilter !== 'ALL' && (record.distrik || '') !== districtFilter) return false;
        if (jenisFilter !== 'ALL' && (record.jenisSertifikat || '') !== jenisFilter) return false;
        if (lembagaFilter !== 'ALL' && (record.lembaga || '') !== lembagaFilter) return false;
        return true;
      })
      .sort((a, b) => (a.validity.daysRemaining ?? 999999) - (b.validity.daysRemaining ?? 999999));
  }, [evaluatedRecords, bucket, districtFilter, jenisFilter, lembagaFilter]);

  const activeBucketLabel = BUCKETS.find((b) => b.id === bucket)?.label || 'Monitoring';
  const filteredRecordsOnly = useMemo(() => filtered.map((f) => f.record), [filtered]);

  return (
    <div className="space-y-5">
      {/* Bucket Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {BUCKETS.map((b) => {
          const isActive = bucket === b.id;
          const cnt = counts[b.id];
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setBucket(b.id)}
              className={cn(
                'p-4 rounded-2xl border text-left transition-all',
                isActive
                  ? 'bg-[#0072BC] border-[#0072BC] text-white shadow-md'
                  : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-800 hover:border-[#72C8F1]'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'text-xs font-extrabold',
                    isActive ? 'text-white' : 'text-[#173B65] dark:text-slate-100'
                  )}
                >
                  {b.label}
                </span>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums',
                    isActive
                      ? 'bg-white/20 text-white'
                      : b.id === 'expired' && cnt > 0
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                      : 'bg-[#EAF6FC] text-[#0072BC] dark:bg-[#0072BC]/20 dark:text-[#72C8F1]'
                  )}
                >
                  {cnt}
                </span>
              </div>
              <p
                className={cn(
                  'text-[11px] mt-1',
                  isActive ? 'text-white/80' : 'text-slate-400'
                )}
              >
                {b.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters & Export Bar */}
      <div className="corporate-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Distrik</option>
            {districtOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={jenisFilter}
            onChange={(e) => setJenisFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Jenis Sertifikat</option>
            {jenisOptions.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>

          <select
            value={lembagaFilter}
            onChange={(e) => setLembagaFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100"
          >
            <option value="ALL">Semua Lembaga</option>
            {lembagaOptions.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportLandDatasetToExcel(
                buildFilteredRecordsDataset(filteredRecordsOnly, `Monitoring: ${activeBucketLabel}`),
                'Monitoring_Sertifikat_Pertanahan'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-xs font-bold"
          >
            <FileSpreadsheet size={14} />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportLandDatasetToPdf(
                buildFilteredRecordsDataset(filteredRecordsOnly, `Monitoring: ${activeBucketLabel}`),
                'Monitoring_Sertifikat_Pertanahan'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/70 text-xs font-bold"
          >
            <FileText size={14} />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportLandDatasetToCsv(
                buildFilteredRecordsDataset(filteredRecordsOnly, `Monitoring: ${activeBucketLabel}`),
                'Monitoring_Sertifikat_Pertanahan'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold"
          >
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              printLandDataset(
                buildFilteredRecordsDataset(filteredRecordsOnly, `Monitoring: ${activeBucketLabel}`)
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] text-[#173B65] dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold"
          >
            <Printer size={14} />
            <span>Cetak</span>
          </button>
        </div>
      </div>

      {/* Monitoring List */}
      <SectionCard
        title={`Daftar Monitoring: ${activeBucketLabel} (${filtered.length})`}
        subtitle="Diurutkan otomatis berdasarkan prioritas kedaluwarsa terdekat"
        icon={bucket === 'expired' ? AlertOctagon : Clock3}
        bodyClassName="p-0"
      >
        {filtered.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="Tidak Ada Sertifikat pada Kategori Ini"
            description="Belum ada dokumen sertifikat yang jatuh tempo atau kedaluwarsa pada rentang pengawasan yang dipilih."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-left text-[10.5px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">No</th>
                  <th className="py-3 px-4">Distrik</th>
                  <th className="py-3 px-4">Nomor &amp; Jenis Sertifikat</th>
                  <th className="py-3 px-4">Lokasi</th>
                  <th className="py-3 px-4">Tanggal Terbit</th>
                  <th className="py-3 px-4">Tanggal Berakhir</th>
                  <th className="py-3 px-4">Sisa Masa Berlaku</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map(({ record, validity }, idx) => (
                  <tr
                    key={record.landId || record.id}
                    className="hover:bg-[#EAF6FC]/35 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 px-4 font-bold text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4 font-bold text-[#173B65] dark:text-slate-100">
                      {displayLandOrDash(record.distrik)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#173B65] dark:text-slate-100">
                        {displayLandOrDash(record.nomorSertifikat)}
                      </p>
                      <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1]">
                        {displayLandOrDash(record.jenisSertifikat)}
                      </p>
                    </td>
                    <td className="py-3 px-4 max-w-[230px]">
                      <p className="text-slate-600 dark:text-slate-300 line-clamp-2">
                        {displayLandOrDash(record.lokasiSertifikat)}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-500 dark:text-slate-400">
                      {formatLandDate(record.tanggalTerbit)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-bold text-[#173B65] dark:text-slate-100">
                      {formatLandDate(record.tanggalBerakhir)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-600 dark:text-slate-300">
                      {validity.remainingLabel}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <LandStatusBadge
                        status={validity.status}
                        daysRemaining={validity.daysRemaining}
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onView(record)}
                        className="p-2 rounded-lg text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20"
                        title="Lihat Detail"
                      >
                        <Eye size={15} />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onEdit(record)}
                          className="p-2 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                          title="Edit / Perpanjang"
                        >
                          <Edit3 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default LandMonitoringTab;
