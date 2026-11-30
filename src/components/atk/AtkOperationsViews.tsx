import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Wallet,
  ArrowLeftRight,
  ClipboardList,
  BookOpen,
  Download,
  FileSpreadsheet,
  Plus,
  CheckCircle2,
  XCircle,
  Loader2,
  History,
  X,
  FileText,
  Printer,
  Search,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  ATK_BUDGET_ALERT_THRESHOLDS,
  ATK_UNIT_OPTIONS,
  AtkAccessProfile,
  canUserManageAtkUnit,
  formatRupiah,
} from '../../data/atkConstants';
import {
  AtkBudget,
  AtkItem,
  AtkLedgerEntry,
  AtkLedgerType,
  AtkPurchase,
  AtkStockOpname,
  AtkTransfer,
  AtkUnitWork,
  AtkUsage,
} from '../../types';
import {
  SaveAtkBudgetInput,
  SubmitAtkOpnameInput,
  SubmitAtkTransferInput,
} from '../../hooks/useAtk';
import { exportAtkReportToExcel, exportAtkReportToPdf } from './atkExport';
import { AtkBudgetModal } from './AtkModals';
import { StoredFileLink } from '../common/StoredFileUI';
import { SectionCard, EmptyState } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

/* -------------------------------------------------------------------------- */
/* Section 6: Rekapitulasi Penggunaan ATK (Laporan A - F)                     */
/* -------------------------------------------------------------------------- */
type ReportTabType = 'item' | 'employee' | 'bidang' | 'unit' | 'monthly' | 'top10';

export const AtkReportsView: React.FC<{
  usages: AtkUsage[];
  access: AtkAccessProfile;
}> = ({ usages, access }) => {
  const [reportType, setReportType] = useState<ReportTabType>('item');
  const [unitFilter, setUnitFilter] = useState<string>(access.assignedUnit || 'Semua');
  const [dateFrom, setDateFrom] = useState<string>(() => `${new Date().getFullYear()}-01-01`);
  const [dateTo, setDateTo] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [yearFilter, setYearFilter] = useState<number>(new Date().getFullYear());

  const completedUsages = useMemo(() => {
    return usages.filter((u) => {
      if (u.status !== 'Selesai') return false;
      if (unitFilter !== 'Semua' && u.unitKerja !== unitFilter) return false;
      if (reportType === 'monthly') {
        return Number(u.tanggalPengambilan.slice(0, 4)) === yearFilter;
      }
      if (dateFrom && u.tanggalPengambilan < dateFrom) return false;
      if (dateTo && u.tanggalPengambilan > dateTo) return false;
      return true;
    });
  }, [usages, unitFilter, reportType, yearFilter, dateFrom, dateTo]);

  const periodeLabel =
    reportType === 'monthly'
      ? `Tahun ${yearFilter}`
      : `${dateFrom || 'Awal'} s.d. ${dateTo || 'Sekarang'}`;

  // Report A: Per Jenis ATK (also used for F: Top 10)
  const itemReport = useMemo(() => {
    const map = new Map<
      string,
      {
        namaAtk: string;
        kategori: string;
        satuan: string;
        unitKerja: string;
        totalPemakaian: number;
        users: Set<string>;
      }
    >();
    completedUsages.forEach((u) => {
      const key = `${u.unitKerja}__${u.namaAtk}__${u.satuan}`;
      const prev = map.get(key) || {
        namaAtk: u.namaAtk,
        kategori: u.kategoriAtk,
        satuan: u.satuan,
        unitKerja: u.unitKerja,
        totalPemakaian: 0,
        users: new Set<string>(),
      };
      prev.totalPemakaian += Number(u.jumlah || 0);
      prev.users.add(u.nip || u.namaPegawai);
      map.set(key, prev);
    });
    const list = Array.from(map.values())
      .map((r) => ({
        namaAtk: r.namaAtk,
        kategori: r.kategori,
        satuan: r.satuan,
        totalPemakaian: r.totalPemakaian,
        unitKerja: r.unitKerja,
        jumlahPengguna: r.users.size,
        periode: periodeLabel,
      }))
      .sort((a, b) => b.totalPemakaian - a.totalPemakaian);
    return list;
  }, [completedUsages, periodeLabel]);

  // Report B: Per Pegawai
  const employeeReport = useMemo(() => {
    const map = new Map<
      string,
      {
        namaPegawai: string;
        nip: string;
        bidang: string;
        unitKerja: string;
        totalTransaksi: number;
        totalQty: number;
        items: Set<string>;
      }
    >();
    completedUsages.forEach((u) => {
      const key = `${u.nip}__${u.namaPegawai}`;
      const prev = map.get(key) || {
        namaPegawai: u.namaPegawai,
        nip: u.nip,
        bidang: u.bidang,
        unitKerja: u.unitKerja,
        totalTransaksi: 0,
        totalQty: 0,
        items: new Set<string>(),
      };
      prev.totalTransaksi += 1;
      prev.totalQty += Number(u.jumlah || 0);
      prev.items.add(u.namaAtk);
      map.set(key, prev);
    });
    return Array.from(map.values())
      .map((r) => ({ ...r, jenisCount: r.items.size }))
      .sort((a, b) => b.totalQty - a.totalQty);
  }, [completedUsages]);

  // Report C: Per Bidang
  const bidangReport = useMemo(() => {
    const map = new Map<
      string,
      { bidang: string; totalTransaksi: number; totalQty: number; users: Set<string>; units: Set<string> }
    >();
    completedUsages.forEach((u) => {
      const key = u.bidang || 'UP Kapuas';
      const prev = map.get(key) || {
        bidang: key,
        totalTransaksi: 0,
        totalQty: 0,
        users: new Set<string>(),
        units: new Set<string>(),
      };
      prev.totalTransaksi += 1;
      prev.totalQty += Number(u.jumlah || 0);
      prev.users.add(u.nip || u.namaPegawai);
      prev.units.add(u.unitKerja);
      map.set(key, prev);
    });
    return Array.from(map.values())
      .map((r) => ({
        bidang: r.bidang,
        totalTransaksi: r.totalTransaksi,
        totalQty: r.totalQty,
        jumlahPengguna: r.users.size,
        unitList: Array.from(r.units).join(', '),
      }))
      .sort((a, b) => b.totalQty - a.totalQty);
  }, [completedUsages]);

  // Report D: Per Unit Kerja
  const unitReport = useMemo(() => {
    const map = new Map<
      string,
      { unitKerja: string; totalTransaksi: number; totalQty: number; users: Set<string>; items: Set<string> }
    >();
    ATK_UNIT_OPTIONS.forEach((u) => {
      if (unitFilter === 'Semua' || unitFilter === u) {
        map.set(u, {
          unitKerja: u,
          totalTransaksi: 0,
          totalQty: 0,
          users: new Set(),
          items: new Set(),
        });
      }
    });
    completedUsages.forEach((u) => {
      const prev = map.get(u.unitKerja) || {
        unitKerja: u.unitKerja,
        totalTransaksi: 0,
        totalQty: 0,
        users: new Set<string>(),
        items: new Set<string>(),
      };
      prev.totalTransaksi += 1;
      prev.totalQty += Number(u.jumlah || 0);
      prev.users.add(u.nip || u.namaPegawai);
      prev.items.add(u.namaAtk);
      map.set(u.unitKerja, prev);
    });
    return Array.from(map.values()).map((r) => ({
      unitKerja: r.unitKerja,
      totalTransaksi: r.totalTransaksi,
      totalQty: r.totalQty,
      jumlahPengguna: r.users.size,
      jumlahJenisAtk: r.items.size,
    }));
  }, [completedUsages, unitFilter]);

  // Report E: Bulanan & Tahunan
  const monthlyReport = useMemo(() => {
    const monthNames = [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ];
    return monthNames.map((bulan, idx) => {
      const prefix = `${yearFilter}-${String(idx + 1).padStart(2, '0')}`;
      const rows = completedUsages.filter((u) => u.tanggalPengambilan.startsWith(prefix));
      return {
        bulan,
        tahun: yearFilter,
        transaksi: rows.length,
        totalPemakaian: rows.reduce((acc, r) => acc + Number(r.jumlah || 0), 0),
        jumlahPengguna: new Set(rows.map((r) => r.nip || r.namaPegawai)).size,
      };
    });
  }, [completedUsages, yearFilter]);

  const handleExportExcel = () => {
    if (reportType === 'item' || reportType === 'top10') {
      const slice = reportType === 'top10' ? itemReport.slice(0, 10) : itemReport;
      exportAtkReportToExcel(
        reportType === 'top10' ? 'Top 10 ATK' : 'Rekap Jenis ATK',
        `Rekap_Pemakaian_ATK_${reportType}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        slice.map((r, i) => ({
          No: i + 1,
          'Nama ATK': r.namaAtk,
          Kategori: r.kategori,
          Satuan: r.satuan,
          'Total Pemakaian': r.totalPemakaian,
          'Unit Kerja': r.unitKerja,
          'Jumlah Pengguna': r.jumlahPengguna,
          Periode: r.periode,
        }))
      );
      return;
    }
    if (reportType === 'employee') {
      exportAtkReportToExcel(
        'Rekap Per Pegawai',
        `Rekap_Pemakaian_ATK_Pegawai_${new Date().toISOString().slice(0, 10)}.xlsx`,
        employeeReport.map((r, i) => ({
          No: i + 1,
          'Nama Pegawai': r.namaPegawai,
          NIP: r.nip,
          Bidang: r.bidang,
          'Unit Kerja': r.unitKerja,
          'Jenis ATK Diambil': r.jenisCount,
          'Frekuensi Pengambilan': r.totalTransaksi,
          'Total Jumlah Unit': r.totalQty,
        }))
      );
      return;
    }
    if (reportType === 'bidang') {
      exportAtkReportToExcel(
        'Rekap Per Bidang',
        `Rekap_Pemakaian_ATK_Bidang_${new Date().toISOString().slice(0, 10)}.xlsx`,
        bidangReport.map((r, i) => ({
          No: i + 1,
          Bidang: r.bidang,
          'Unit Terkait': r.unitList,
          'Jumlah Pengguna': r.jumlahPengguna,
          'Frekuensi Pengambilan': r.totalTransaksi,
          'Total Jumlah Unit': r.totalQty,
        }))
      );
      return;
    }
    if (reportType === 'unit') {
      exportAtkReportToExcel(
        'Rekap Per Unit',
        `Rekap_Pemakaian_ATK_Unit_${new Date().toISOString().slice(0, 10)}.xlsx`,
        unitReport.map((r, i) => ({
          No: i + 1,
          'Unit Kerja': r.unitKerja,
          'Jenis ATK Terpakai': r.jumlahJenisAtk,
          'Jumlah Pengguna': r.jumlahPengguna,
          'Total Transaksi': r.totalTransaksi,
          'Total Pemakaian': r.totalQty,
        }))
      );
      return;
    }
    exportAtkReportToExcel(
      `Rekap Bulanan ${yearFilter}`,
      `Rekap_Pemakaian_ATK_Bulanan_${yearFilter}.xlsx`,
      monthlyReport.map((r) => ({
        Bulan: r.bulan,
        Tahun: r.tahun,
        'Frekuensi Pengambilan': r.transaksi,
        'Jumlah Pengguna': r.jumlahPengguna,
        'Total Pemakaian': r.totalPemakaian,
      }))
    );
  };

  const handleExportPdf = () => {
    if (reportType === 'item' || reportType === 'top10') {
      const slice = reportType === 'top10' ? itemReport.slice(0, 10) : itemReport;
      exportAtkReportToPdf({
        title:
          reportType === 'top10'
            ? 'TOP 10 JENIS ATK DENGAN PENGGUNAAN TERTINGGI'
            : 'REKAPITULASI PENGGUNAAN ATK BERDASARKAN JENIS ATK',
        subtitle: `Unit: ${unitFilter} · Periode: ${periodeLabel}`,
        headers: ['No', 'Nama ATK', 'Kategori', 'Satuan', 'Total Pemakaian', 'Unit Kerja', 'Jml Pengguna', 'Periode'],
        rows: slice.map((r, i) => [
          i + 1,
          r.namaAtk,
          r.kategori,
          r.satuan,
          r.totalPemakaian,
          r.unitKerja,
          r.jumlahPengguna,
          r.periode,
        ]),
        fileName: `Rekap_Pemakaian_ATK_${reportType}.pdf`,
      });
      return;
    }
    if (reportType === 'employee') {
      exportAtkReportToPdf({
        title: 'REKAPITULASI PENGGUNAAN ATK BERDASARKAN PEGAWAI',
        subtitle: `Unit: ${unitFilter} · Periode: ${periodeLabel}`,
        headers: ['No', 'Nama Pegawai', 'NIP', 'Bidang', 'Unit Kerja', 'Jenis ATK', 'Frekuensi', 'Total Qty'],
        rows: employeeReport.map((r, i) => [
          i + 1,
          r.namaPegawai,
          r.nip,
          r.bidang,
          r.unitKerja,
          r.jenisCount,
          r.totalTransaksi,
          r.totalQty,
        ]),
        fileName: 'Rekap_Pemakaian_ATK_Pegawai.pdf',
      });
      return;
    }
    if (reportType === 'bidang') {
      exportAtkReportToPdf({
        title: 'REKAPITULASI PENGGUNAAN ATK BERDASARKAN BIDANG',
        subtitle: `Unit: ${unitFilter} · Periode: ${periodeLabel}`,
        headers: ['No', 'Bidang', 'Unit Terkait', 'Jumlah Pengguna', 'Frekuensi', 'Total Pemakaian'],
        rows: bidangReport.map((r, i) => [
          i + 1,
          r.bidang,
          r.unitList,
          r.jumlahPengguna,
          r.totalTransaksi,
          r.totalQty,
        ]),
        fileName: 'Rekap_Pemakaian_ATK_Bidang.pdf',
      });
      return;
    }
    if (reportType === 'unit') {
      exportAtkReportToPdf({
        title: 'REKAPITULASI PENGGUNAAN ATK BERDASARKAN UNIT KERJA',
        subtitle: `Periode: ${periodeLabel}`,
        headers: ['No', 'Unit Kerja', 'Jenis ATK Terpakai', 'Jumlah Pengguna', 'Total Transaksi', 'Total Pemakaian'],
        rows: unitReport.map((r, i) => [
          i + 1,
          r.unitKerja,
          r.jumlahJenisAtk,
          r.jumlahPengguna,
          r.totalTransaksi,
          r.totalQty,
        ]),
        fileName: 'Rekap_Pemakaian_ATK_Unit.pdf',
      });
      return;
    }
    exportAtkReportToPdf({
      title: `REKAPITULASI PENGGUNAAN ATK BULANAN TAHUN ${yearFilter}`,
      subtitle: `Unit: ${unitFilter}`,
      headers: ['Bulan', 'Tahun', 'Frekuensi Transaksi', 'Jumlah Pengguna', 'Total Pemakaian'],
      rows: monthlyReport.map((r) => [
        r.bulan,
        r.tahun,
        r.transaksi,
        r.jumlahPengguna,
        r.totalPemakaian,
      ]),
      fileName: `Rekap_Pemakaian_ATK_Bulanan_${yearFilter}.pdf`,
    });
  };

  const tabs: Array<{ id: ReportTabType; label: string }> = [
    { id: 'item', label: 'A. Per Jenis ATK' },
    { id: 'employee', label: 'B. Per Pegawai' },
    { id: 'bidang', label: 'C. Per Bidang' },
    { id: 'unit', label: 'D. Per Unit Kerja' },
    { id: 'monthly', label: 'E. Bulanan & Tahunan' },
    { id: 'top10', label: 'F. Top 10 Penggunaan Tertinggi' },
  ];

  return (
    <div className="space-y-5">
      <SectionCard
        title="Rekapitulasi Penggunaan ATK"
        subtitle="Laporan multi-dimensi per jenis ATK, pegawai, bidang, unit kerja, dan tren bulanan/tahunan"
        icon={BarChart3}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:brightness-95 whitespace-nowrap"
            >
              <FileSpreadsheet size={14} /> Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
            >
              <Download size={14} /> Export PDF
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Sub-report tabs */}
          <div className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setReportType(t.id)}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap',
                  reportType === t.id
                    ? 'bg-[#0072BC] text-white shadow-xs'
                    : 'bg-[#F4F8FB] dark:bg-[#0B172A] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-[#0072BC]'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Filter bar */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200/80 dark:border-slate-800">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-400">Unit Kerja</label>
              <select
                value={unitFilter}
                disabled={Boolean(access.assignedUnit)}
                onChange={(e) => setUnitFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 disabled:opacity-65"
              >
                <option value="Semua">Semua Unit (UP Kapuas Konsolidasi)</option>
                {ATK_UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {reportType === 'monthly' ? (
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-400">Tahun</label>
                <select
                  value={yearFilter}
                  onChange={(e) => setYearFilter(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                >
                  {[2024, 2025, 2026, 2027].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-400">Dari Tanggal</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-400">Sampai Tanggal</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                  />
                </div>
              </>
            )}

            <div className="space-y-1 flex flex-col justify-end">
              <div className="px-3 py-2 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold tabular-nums">
                {completedUsages.length} Transaksi Selesai Terfilter
              </div>
            </div>
          </div>

          {/* Report Table Rendering */}
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            {(reportType === 'item' || reportType === 'top10') && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Nama ATK</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Unit Kerja</th>
                    <th className="px-4 py-3 text-right">Total Pemakaian</th>
                    <th className="px-4 py-3">Satuan</th>
                    <th className="px-4 py-3 text-right">Jumlah Pengguna</th>
                    <th className="px-4 py-3">Periode Pemakaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(reportType === 'top10' ? itemReport.slice(0, 10) : itemReport).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        Belum ada data pemakaian ATK pada periode yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    (reportType === 'top10' ? itemReport.slice(0, 10) : itemReport).map((r, i) => (
                      <tr key={i} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                        <td className="px-4 py-3 font-mono font-bold text-slate-400">{i + 1}</td>
                        <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">{r.namaAtk}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.kategori}</td>
                        <td className="px-4 py-3 font-medium">{r.unitKerja}</td>
                        <td className="px-4 py-3 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {r.totalPemakaian.toLocaleString('id-ID')}
                        </td>
                        <td className="px-4 py-3">{r.satuan}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-bold">{r.jumlahPengguna} Pegawai</td>
                        <td className="px-4 py-3 text-slate-500">{r.periode}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {reportType === 'employee' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Nama Pegawai</th>
                    <th className="px-4 py-3">NIP</th>
                    <th className="px-4 py-3">Bidang</th>
                    <th className="px-4 py-3">Unit Kerja</th>
                    <th className="px-4 py-3 text-right">Jenis ATK</th>
                    <th className="px-4 py-3 text-right">Frekuensi</th>
                    <th className="px-4 py-3 text-right">Total Unit Diambil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {employeeReport.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        Belum ada data pemakaian pegawai pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    employeeReport.map((r, i) => (
                      <tr key={i} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                        <td className="px-4 py-3 font-mono font-bold text-slate-400">{i + 1}</td>
                        <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">{r.namaPegawai}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">{r.nip}</td>
                        <td className="px-4 py-3">{r.bidang}</td>
                        <td className="px-4 py-3">{r.unitKerja}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{r.jenisCount}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{r.totalTransaksi}x</td>
                        <td className="px-4 py-3 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {r.totalQty.toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {reportType === 'bidang' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Bidang / Bagian</th>
                    <th className="px-4 py-3">Unit Terkait</th>
                    <th className="px-4 py-3 text-right">Jumlah Pengguna</th>
                    <th className="px-4 py-3 text-right">Frekuensi Transaksi</th>
                    <th className="px-4 py-3 text-right">Total Unit Diambil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {bidangReport.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                        Belum ada data pemakaian per bidang pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    bidangReport.map((r, i) => (
                      <tr key={i} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                        <td className="px-4 py-3 font-mono font-bold text-slate-400">{i + 1}</td>
                        <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">{r.bidang}</td>
                        <td className="px-4 py-3 text-slate-500">{r.unitList}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{r.jumlahPengguna} Pegawai</td>
                        <td className="px-4 py-3 text-right tabular-nums">{r.totalTransaksi}x</td>
                        <td className="px-4 py-3 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                          {r.totalQty.toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {reportType === 'unit' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Unit Kerja</th>
                    <th className="px-4 py-3 text-right">Jenis ATK Terpakai</th>
                    <th className="px-4 py-3 text-right">Jumlah Pengguna</th>
                    <th className="px-4 py-3 text-right">Frekuensi Pengambilan</th>
                    <th className="px-4 py-3 text-right">Total Unit Diambil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {unitReport.map((r, i) => (
                    <tr key={r.unitKerja} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                      <td className="px-4 py-3 font-mono font-bold text-slate-400">{i + 1}</td>
                      <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">{r.unitKerja}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.jumlahJenisAtk}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.jumlahPengguna} Pegawai</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.totalTransaksi}x</td>
                      <td className="px-4 py-3 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                        {r.totalQty.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'monthly' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Bulan</th>
                    <th className="px-4 py-3">Tahun</th>
                    <th className="px-4 py-3 text-right">Frekuensi Pengambilan</th>
                    <th className="px-4 py-3 text-right">Jumlah Pengguna</th>
                    <th className="px-4 py-3 text-right">Total Unit Terpakai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {monthlyReport.map((r) => (
                    <tr key={r.bulan} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                      <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">{r.bulan}</td>
                      <td className="px-4 py-3 tabular-nums">{r.tahun}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.transaksi}x</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.jumlahPengguna} Pegawai</td>
                      <td className="px-4 py-3 text-right font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                        {r.totalPemakaian.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Section 7: Rekapitulasi Anggaran Pembelian ATK                             */
/* -------------------------------------------------------------------------- */
export const AtkBudgetView: React.FC<{
  budgets: AtkBudget[];
  purchases: AtkPurchase[];
  access: AtkAccessProfile;
  onSaveBudget: (input: SaveAtkBudgetInput) => Promise<void>;
}> = ({ budgets, purchases, access, onSaveBudget }) => {
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [editingUnit, setEditingUnit] = useState<AtkUnitWork | null>(null);
  const [auditModalUnit, setAuditModalUnit] = useState<AtkBudget | null>(null);

  const visibleUnits = useMemo(
    () => (access.assignedUnit ? [access.assignedUnit] : ATK_UNIT_OPTIONS),
    [access.assignedUnit]
  );

  const unitRows = useMemo(() => {
    return visibleUnits.map((unit) => {
      const budgetDoc = budgets.find((b) => b.unitKerja === unit && b.tahun === selectedYear);
      const pagu = Number(budgetDoc?.paguAnggaran || 0);
      const unitYearPurchases = purchases.filter(
        (p) => p.unitKerja === unit && Number(p.tanggalPembelian.slice(0, 4)) === selectedYear
      );
      const realisasi = unitYearPurchases.reduce((acc, p) => acc + Number(p.totalBiaya || 0), 0);
      const sisa = pagu - realisasi;
      const pct = pagu > 0 ? (realisasi / pagu) * 100 : realisasi > 0 ? 101 : 0;

      let statusTone: 'green' | 'yellow' | 'red' = 'green';
      let statusLabel = 'Dalam Batas Anggaran';
      if (pct > ATK_BUDGET_ALERT_THRESHOLDS.EXCEEDED_PCT) {
        statusTone = 'red';
        statusLabel = 'Melebihi Anggaran';
      } else if (pct > ATK_BUDGET_ALERT_THRESHOLDS.WARNING_PCT) {
        statusTone = 'yellow';
        statusLabel = 'Mendekati Batas';
      }

      return {
        unitKerja: unit,
        tahun: selectedYear,
        pagu,
        realisasi,
        sisa,
        pct: pagu > 0 ? pct : 0,
        txCount: unitYearPurchases.length,
        statusTone,
        statusLabel,
        budgetDoc,
      };
    });
  }, [visibleUnits, budgets, purchases, selectedYear]);

  const consolidated = useMemo(() => {
    const totalPagu = unitRows.reduce((acc, r) => acc + r.pagu, 0);
    const totalRealisasi = unitRows.reduce((acc, r) => acc + r.realisasi, 0);
    const totalSisa = totalPagu - totalRealisasi;
    const totalTx = unitRows.reduce((acc, r) => acc + r.txCount, 0);
    const pct = totalPagu > 0 ? (totalRealisasi / totalPagu) * 100 : 0;
    return { totalPagu, totalRealisasi, totalSisa, totalTx, pct };
  }, [unitRows]);

  const monthlyRealizationData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return months.map((m, idx) => {
      const ym = `${selectedYear}-${String(idx + 1).padStart(2, '0')}`;
      const rows = purchases.filter(
        (p) =>
          p.tanggalPembelian.startsWith(ym) &&
          (!access.assignedUnit || p.unitKerja === access.assignedUnit)
      );
      return {
        bulan: m,
        realisasi: rows.reduce((acc, r) => acc + Number(r.totalBiaya || 0), 0),
        transaksi: rows.length,
      };
    });
  }, [purchases, selectedYear, access.assignedUnit]);

  const activeEditDoc = editingUnit
    ? budgets.find((b) => b.unitKerja === editingUnit && b.tahun === selectedYear)
    : undefined;

  return (
    <div className="space-y-6">
      <SectionCard
        title="Monitoring & Rekapitulasi Anggaran Pembelian ATK"
        subtitle="Pantau Pagu, Realisasi, Sisa Anggaran, serta Persentase Penyerapan per Unit Kerja"
        icon={Wallet}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
            >
              {[2024, 2025, 2026, 2027].map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                exportAtkReportToExcel(
                  `Anggaran ATK ${selectedYear}`,
                  `Rekap_Anggaran_ATK_UP_Kapuas_${selectedYear}.xlsx`,
                  unitRows.map((r) => ({
                    'Unit Kerja': r.unitKerja,
                    'Tahun Anggaran': r.tahun,
                    'Pagu Anggaran': r.pagu,
                    'Total Realisasi Pembelian': r.realisasi,
                    'Sisa Anggaran': r.sisa,
                    'Persentase Realisasi (%)': Number(r.pct.toFixed(1)),
                    'Jumlah Transaksi Pembelian': r.txCount,
                    Status: r.statusLabel,
                  }))
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap"
            >
              <FileSpreadsheet size={14} /> Export Excel
            </button>
            <button
              type="button"
              onClick={() =>
                exportAtkReportToPdf({
                  title: `REKAPITULASI ANGGARAN PEMBELIAN ATK TAHUN ${selectedYear}`,
                  subtitle: 'PT PLN Nusantara Power UP Kapuas · Seluruh Unit Kerja',
                  headers: [
                    'Unit Kerja',
                    'Tahun',
                    'Pagu Anggaran',
                    'Realisasi',
                    'Sisa Anggaran',
                    '% Serapan',
                    'Transaksi',
                    'Indikator',
                  ],
                  rows: unitRows.map((r) => [
                    r.unitKerja,
                    r.tahun,
                    formatRupiah(r.pagu),
                    formatRupiah(r.realisasi),
                    formatRupiah(r.sisa),
                    `${r.pct.toFixed(1)}%`,
                    r.txCount,
                    r.statusLabel,
                  ]),
                  fileName: `Rekap_Anggaran_ATK_${selectedYear}.pdf`,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
            >
              <Download size={14} /> Export PDF
            </button>
          </div>
        }
      >
        {/* Consolidated Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Pagu UP Kapuas ({selectedYear})
            </p>
            <p className="text-lg font-extrabold text-[#173B65] dark:text-white mt-1 tabular-nums">
              {formatRupiah(consolidated.totalPagu)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Realisasi Pembelian
            </p>
            <p className="text-lg font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-1 tabular-nums">
              {formatRupiah(consolidated.totalRealisasi)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {consolidated.totalTx} Transaksi Pembelian
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Sisa Anggaran
            </p>
            <p
              className={cn(
                'text-lg font-extrabold mt-1 tabular-nums',
                consolidated.totalSisa < 0 ? 'text-red-600' : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              {formatRupiah(consolidated.totalSisa)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Persentase Penyerapan Total
            </p>
            <p className="text-lg font-extrabold text-[#173B65] dark:text-[#F9D423] mt-1 tabular-nums">
              {consolidated.pct.toFixed(1)}%
            </p>
            <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full mt-2 overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  consolidated.pct > 100
                    ? 'bg-red-500'
                    : consolidated.pct > 80
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                )}
                style={{ width: `${Math.min(100, consolidated.pct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Per-Unit Budget Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl mb-6">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Unit Kerja</th>
                <th className="px-4 py-3 text-right">Pagu Anggaran</th>
                <th className="px-4 py-3 text-right">Total Realisasi</th>
                <th className="px-4 py-3 text-right">Sisa Anggaran</th>
                <th className="px-4 py-3 text-right">% Realisasi</th>
                <th className="px-4 py-3 text-right">Transaksi</th>
                <th className="px-4 py-3">Indikator</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {unitRows.map((row) => (
                <tr key={row.unitKerja} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                  <td className="px-4 py-3.5 font-bold text-[#173B65] dark:text-slate-100">
                    {row.unitKerja}
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold tabular-nums">
                    {formatRupiah(row.pagu)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                    {formatRupiah(row.realisasi)}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-3.5 text-right font-extrabold tabular-nums',
                      row.sisa < 0 ? 'text-red-600' : 'text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    {formatRupiah(row.sisa)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-extrabold tabular-nums">
                    {row.pct.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums">{row.txCount}</td>
                  <td className="px-4 py-3.5">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border',
                        row.statusTone === 'red'
                          ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                          : row.statusTone === 'yellow'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      )}
                    >
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full',
                          row.statusTone === 'red'
                            ? 'bg-red-500'
                            : row.statusTone === 'yellow'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        )}
                      />
                      {row.statusLabel}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                    {row.budgetDoc?.auditTrail?.length ? (
                      <button
                        type="button"
                        onClick={() => setAuditModalUnit(row.budgetDoc!)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold hover:bg-slate-200"
                        title="Lihat Audit Trail Pagu"
                      >
                        <History size={13} className="inline mr-1" /> Audit
                      </button>
                    ) : null}
                    {canUserManageAtkUnit(access, row.unitKerja) && (
                      <button
                        type="button"
                        onClick={() => setEditingUnit(row.unitKerja)}
                        className="px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold hover:brightness-95"
                      >
                        Atur Pagu
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B172A]">
            <h4 className="text-xs font-extrabold text-[#173B65] dark:text-white mb-3">
              Perbandingan Pagu vs Realisasi Antarunit ({selectedYear})
            </h4>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={unitRows} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="unitKerja" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${Math.round(v / 1000000)}jt`} />
                  <Tooltip formatter={(val: any) => formatRupiah(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="pagu" name="Pagu Anggaran" fill="#72C8F1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="realisasi" name="Realisasi" fill="#0072BC" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B172A]">
            <h4 className="text-xs font-extrabold text-[#173B65] dark:text-white mb-3">
              Monitoring Realisasi Bulanan ({selectedYear})
            </h4>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyRealizationData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="bulan" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${Math.round(v / 1000000)}jt`} />
                  <Tooltip formatter={(val: any) => formatRupiah(Number(val))} />
                  <Bar dataKey="realisasi" name="Realisasi Belanja" fill="#F9D423" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </SectionCard>

      {editingUnit && (
        <AtkBudgetModal
          open={Boolean(editingUnit)}
          onClose={() => setEditingUnit(null)}
          unitKerja={editingUnit}
          tahun={selectedYear}
          currentPagu={Number(activeEditDoc?.paguAnggaran || 0)}
          currentCatatan={activeEditDoc?.catatan}
          onSaveBudget={onSaveBudget}
        />
      )}

      {auditModalUnit && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAuditModalUnit(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#173B65] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History size={16} className="text-[#F9D423]" />
                <span className="text-xs font-extrabold">
                  Audit Trail Pagu · {auditModalUnit.unitKerja} ({auditModalUnit.tahun})
                </span>
              </div>
              <button type="button" onClick={() => setAuditModalUnit(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="p-5 max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(auditModalUnit.auditTrail || []).slice().reverse().map((a, idx) => (
                <div key={idx} className="py-3 space-y-1">
                  <div className="flex justify-between font-bold text-[#173B65] dark:text-slate-100">
                    <span>{a.updatedByName}</span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(a.updatedAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatRupiah(a.previousPagu)} →{' '}
                    <span className="font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      {formatRupiah(a.newPagu)}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">{a.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Section 9: Mutasi Stok Antarunit                                           */
/* -------------------------------------------------------------------------- */
export const AtkTransfersView: React.FC<{
  items: AtkItem[];
  transfers: AtkTransfer[];
  access: AtkAccessProfile;
  onSubmitTransfer: (input: SubmitAtkTransferInput) => Promise<AtkTransfer>;
  onConfirmOrReject: (
    transfer: AtkTransfer,
    decision: 'Selesai' | 'Ditolak',
    rejectionReason?: string
  ) => Promise<void>;
}> = ({ items, transfers, access, onSubmitTransfer, onConfirmOrReject }) => {
  const [showForm, setShowForm] = useState(false);
  const [unitAsal, setUnitAsal] = useState<AtkUnitWork>(access.assignedUnit || 'UP Kapuas');
  const [unitTujuan, setUnitTujuan] = useState<AtkUnitWork>('ULPLTD Sei Raya');
  const [itemIdAsal, setItemIdAsal] = useState('');
  const [jumlah, setJumlah] = useState(1);
  const [tanggalTransfer, setTanggalTransfer] = useState(() => new Date().toISOString().slice(0, 10));
  const [penanggungJawab, setPenanggungJawab] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [buktiFile, setBuktiFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AtkTransfer | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const sourceItems = useMemo(
    () => items.filter((i) => i.unitKerja === unitAsal && i.status === 'Aktif' && i.currentStock > 0),
    [items, unitAsal]
  );

  const selectedSource = sourceItems.find((i) => i.id === itemIdAsal);

  const handleOpenForm = () => {
    const startUnit = access.assignedUnit || 'UP Kapuas';
    setUnitAsal(startUnit);
    const otherUnit = ATK_UNIT_OPTIONS.find((u) => u !== startUnit) || 'ULPLTD Sei Raya';
    setUnitTujuan(otherUnit);
    const avail = items.filter((i) => i.unitKerja === startUnit && i.status === 'Aktif' && i.currentStock > 0);
    setItemIdAsal(avail[0]?.id || '');
    setJumlah(1);
    setTanggalTransfer(new Date().toISOString().slice(0, 10));
    setPenanggungJawab('');
    setKeterangan('');
    setBuktiFile(null);
    setErr(null);
    setShowForm(true);
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      await onSubmitTransfer({
        unitAsal,
        unitTujuan,
        itemIdAsal,
        jumlah,
        tanggalTransfer,
        penanggungJawab,
        keterangan,
        buktiFile,
      });
      setShowForm(false);
    } catch (error: any) {
      setErr(error?.message || 'Gagal mengajukan mutasi stok antarunit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Mutasi / Transfer Stok ATK Antarunit"
        subtitle="Realokasi stok antarunit kerja dengan konfirmasi serah terima dan pencatatan kartu stok otomatis"
        icon={ArrowLeftRight}
        action={
          access.canApproveTransactions && (
            <button
              type="button"
              onClick={handleOpenForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
            >
              <Plus size={14} /> Ajukan Mutasi Antarunit
            </button>
          )
        }
      >
        {err && !showForm && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-xs font-bold text-red-600">
            {err}
          </div>
        )}

        {transfers.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="Belum ada riwayat mutasi antarunit"
            description="Gunakan fitur ini untuk memindahkan kelebihan stok ATK dari satu unit ke unit lainnya."
          />
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Rute Mutasi</th>
                  <th className="px-4 py-3">Nama ATK</th>
                  <th className="px-4 py-3 text-right">Jumlah</th>
                  <th className="px-4 py-3">Penanggung Jawab</th>
                  <th className="px-4 py-3">Bukti</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {transfers.map((trf) => {
                  const canConfirmThis =
                    trf.status === 'Menunggu Konfirmasi' &&
                    (canUserManageAtkUnit(access, trf.unitAsal) ||
                      canUserManageAtkUnit(access, trf.unitTujuan));
                  return (
                    <tr key={trf.id} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                      <td className="px-4 py-3 font-mono font-bold text-[#0072BC] dark:text-[#72C8F1]">
                        {trf.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{trf.tanggalTransfer}</td>
                      <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">
                        {trf.unitAsal} → {trf.unitTujuan}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#173B65] dark:text-slate-100">{trf.namaAtk}</p>
                        <p className="text-[11px] text-slate-400">{trf.keterangan}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold tabular-nums">
                        {trf.jumlah} {trf.satuan}
                      </td>
                      <td className="px-4 py-3">{trf.penanggungJawab}</td>
                      <td className="px-4 py-3">
                        {trf.buktiSerahTerima ? (
                          <StoredFileLink
                            url={trf.buktiSerahTerima.url}
                            fileName={trf.buktiSerahTerima.name}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                          >
                            <FileText size={13} /> Lihat
                          </StoredFileLink>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-[11px] font-bold',
                            trf.status === 'Selesai'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : trf.status === 'Ditolak'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                          )}
                        >
                          {trf.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {canConfirmThis ? (
                          <>
                            <button
                              type="button"
                              disabled={processingId === trf.id}
                              onClick={async () => {
                                setErr(null);
                                setProcessingId(trf.id!);
                                try {
                                  await onConfirmOrReject(trf, 'Selesai');
                                } catch (e: any) {
                                  setErr(e?.message || 'Gagal mengonfirmasi transfer.');
                                } finally {
                                  setProcessingId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {processingId === trf.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={12} />
                              )}
                              Konfirmasi
                            </button>
                            <button
                              type="button"
                              disabled={processingId === trf.id}
                              onClick={() => {
                                setRejectTarget(trf);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-[11px] font-bold hover:bg-red-100"
                            >
                              <XCircle size={12} /> Tolak
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {trf.confirmedByName || '-'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Transfer Form Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
              <h3 className="text-sm font-extrabold">Form Mutasi Stok ATK Antarunit</h3>
              <button type="button" onClick={() => setShowForm(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateTransfer} className="p-6 space-y-4 text-xs">
              {err && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 font-bold text-red-600">
                  {err}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Unit Asal *</label>
                  <select
                    value={unitAsal}
                    disabled={Boolean(access.assignedUnit)}
                    onChange={(e) => {
                      const next = e.target.value as AtkUnitWork;
                      setUnitAsal(next);
                      const avail = items.filter(
                        (i) => i.unitKerja === next && i.status === 'Aktif' && i.currentStock > 0
                      );
                      setItemIdAsal(avail[0]?.id || '');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    {ATK_UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Unit Tujuan *</label>
                  <select
                    value={unitTujuan}
                    onChange={(e) => setUnitTujuan(e.target.value as AtkUnitWork)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    {ATK_UNIT_OPTIONS.filter((u) => u !== unitAsal).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Nama ATK *</label>
                  <select
                    required
                    value={itemIdAsal}
                    onChange={(e) => setItemIdAsal(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="">-- Pilih ATK --</option>
                    {sourceItems.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.kodeAtk} · {i.namaAtk} (Stok: {i.currentStock} {i.satuan})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">
                    Jumlah ({selectedSource?.satuan || 'Satuan'}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, selectedSource?.currentStock || 1)}
                    required
                    value={jumlah}
                    onChange={(e) => setJumlah(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Tanggal Transfer *</label>
                  <input
                    type="date"
                    required
                    value={tanggalTransfer}
                    onChange={(e) => setTanggalTransfer(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Penanggung Jawab *</label>
                  <input
                    type="text"
                    required
                    value={penanggungJawab}
                    onChange={(e) => setPenanggungJawab(e.target.value)}
                    placeholder="Nama PIC serah terima"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Bukti Serah Terima</label>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={(e) => setBuktiFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px]"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Keterangan *</label>
                  <input
                    type="text"
                    required
                    value={keterangan}
                    onChange={(e) => setKeterangan(e.target.value)}
                    placeholder="Keperluan distribusi antarunit..."
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !itemIdAsal}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] text-white font-bold disabled:opacity-50"
                >
                  {submitting && <Loader2 size={14} className="animate-spin" />}
                  Ajukan Mutasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRejectTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs"
          >
            <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white">
              Tolak Mutasi {rejectTarget.nomorTransaksi}
            </h4>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan mutasi antarunit..."
              className="w-full p-3 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || processingId === rejectTarget.id}
                onClick={async () => {
                  setProcessingId(rejectTarget.id!);
                  try {
                    await onConfirmOrReject(rejectTarget, 'Ditolak', rejectReason);
                    setRejectTarget(null);
                  } finally {
                    setProcessingId(null);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold disabled:opacity-50"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Section 10: Stock Opname & Penyesuaian Stok                                */
/* -------------------------------------------------------------------------- */
export const AtkOpnameView: React.FC<{
  items: AtkItem[];
  opnames: AtkStockOpname[];
  access: AtkAccessProfile;
  onSubmitOpname: (input: SubmitAtkOpnameInput) => Promise<AtkStockOpname>;
  onApproveOrReject: (
    opname: AtkStockOpname,
    decision: 'Disetujui' | 'Ditolak',
    rejectionReason?: string
  ) => Promise<void>;
}> = ({ items, opnames, access, onSubmitOpname, onApproveOrReject }) => {
  const [showForm, setShowForm] = useState(false);
  const [unitKerja, setUnitKerja] = useState<AtkUnitWork>(access.assignedUnit || 'UP Kapuas');
  const [tanggalOpname, setTanggalOpname] = useState(() => new Date().toISOString().slice(0, 10));
  const [itemId, setItemId] = useState('');
  const [stokFisik, setStokFisik] = useState(0);
  const [petugasPemeriksa, setPetugasPemeriksa] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [alasanPenyesuaian, setAlasanPenyesuaian] = useState('');
  const [saving, setSaving] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AtkStockOpname | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const unitItems = useMemo(
    () => items.filter((i) => i.unitKerja === unitKerja && i.status === 'Aktif'),
    [items, unitKerja]
  );
  const selectedItem = unitItems.find((i) => i.id === itemId);
  const stokSistem = Number(selectedItem?.currentStock || 0);
  const selisih = stokFisik - stokSistem;

  const handleOpen = () => {
    const startUnit = access.assignedUnit || 'UP Kapuas';
    setUnitKerja(startUnit);
    const avail = items.filter((i) => i.unitKerja === startUnit && i.status === 'Aktif');
    setItemId(avail[0]?.id || '');
    setStokFisik(Number(avail[0]?.currentStock || 0));
    setTanggalOpname(new Date().toISOString().slice(0, 10));
    setPetugasPemeriksa('');
    setKeterangan('');
    setAlasanPenyesuaian('');
    setErr(null);
    setShowForm(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await onSubmitOpname({
        unitKerja,
        tanggalOpname,
        itemId,
        stokFisik,
        keterangan,
        petugasPemeriksa,
        alasanPenyesuaian,
      });
      setShowForm(false);
    } catch (error: any) {
      setErr(error?.message || 'Gagal mencatat Stock Opname.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Stock Opname & Penyesuaian Stok"
        subtitle="Pencocokan stok fisik gudang dengan stok sistem; selisih diproses melalui persetujuan admin"
        icon={ClipboardList}
        action={
          access.canApproveTransactions && (
            <button
              type="button"
              onClick={handleOpen}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
            >
              <Plus size={14} /> Input Stock Opname
            </button>
          )
        }
      >
        {err && !showForm && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-600">
            {err}
          </div>
        )}

        {opnames.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Belum ada catatan Stock Opname"
            description="Lakukan pemeriksaan stok fisik secara berkala untuk menjaga akurasi persediaan."
          />
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">No. Opname</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Unit Kerja</th>
                  <th className="px-4 py-3">Nama ATK</th>
                  <th className="px-4 py-3 text-right">Sistem</th>
                  <th className="px-4 py-3 text-right">Fisik</th>
                  <th className="px-4 py-3 text-right">Selisih</th>
                  <th className="px-4 py-3">Alasan / Keterangan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {opnames.map((op) => {
                  const canApproveThis =
                    op.status === 'Menunggu Persetujuan' &&
                    canUserManageAtkUnit(access, op.unitKerja);
                  return (
                    <tr key={op.id} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                      <td className="px-4 py-3 font-mono font-bold text-[#0072BC] dark:text-[#72C8F1]">
                        {op.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{op.tanggalOpname}</td>
                      <td className="px-4 py-3">{op.unitKerja}</td>
                      <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">
                        {op.namaAtk}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {op.stokSistem} {op.satuan}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {op.stokFisik} {op.satuan}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-extrabold tabular-nums',
                          op.selisih === 0
                            ? 'text-emerald-600'
                            : op.selisih > 0
                            ? 'text-[#0072BC]'
                            : 'text-red-600'
                        )}
                      >
                        {op.selisih > 0 ? `+${op.selisih}` : op.selisih}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300">
                        <p className="font-semibold">{op.alasanPenyesuaian || op.keterangan}</p>
                        <p className="text-slate-400">Pemeriksa: {op.petugasPemeriksa}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-[11px] font-bold',
                            op.status === 'Sesuai' || op.status === 'Disetujui'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : op.status === 'Ditolak'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                          )}
                        >
                          {op.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {canApproveThis ? (
                          <>
                            <button
                              type="button"
                              disabled={processingId === op.id}
                              onClick={async () => {
                                setErr(null);
                                setProcessingId(op.id!);
                                try {
                                  await onApproveOrReject(op, 'Disetujui');
                                } catch (e: any) {
                                  setErr(e?.message || 'Gagal menyetujui penyesuaian.');
                                } finally {
                                  setProcessingId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                            >
                              {processingId === op.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={12} />
                              )}
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTarget(op);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-[11px] font-bold hover:bg-red-100"
                            >
                              <XCircle size={12} /> Tolak
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {op.approvedByName || '-'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
              <h3 className="text-sm font-extrabold">Input Stock Opname ATK</h3>
              <button type="button" onClick={() => setShowForm(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4 text-xs">
              {err && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 font-bold text-red-600">
                  {err}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Unit Kerja *</label>
                  <select
                    value={unitKerja}
                    disabled={Boolean(access.assignedUnit)}
                    onChange={(e) => {
                      const next = e.target.value as AtkUnitWork;
                      setUnitKerja(next);
                      const avail = items.filter((i) => i.unitKerja === next && i.status === 'Aktif');
                      setItemId(avail[0]?.id || '');
                      setStokFisik(Number(avail[0]?.currentStock || 0));
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    {ATK_UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Tanggal Stock Opname *</label>
                  <input
                    type="date"
                    required
                    value={tanggalOpname}
                    onChange={(e) => setTanggalOpname(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Nama ATK *</label>
                  <select
                    required
                    value={itemId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setItemId(id);
                      const found = unitItems.find((i) => i.id === id);
                      if (found) setStokFisik(Number(found.currentStock || 0));
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="">-- Pilih ATK --</option>
                    {unitItems.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.kodeAtk} · {i.namaAtk} (Stok Sistem: {i.currentStock} {i.satuan})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Stok Sistem</label>
                  <input
                    type="text"
                    readOnly
                    value={`${stokSistem} ${selectedItem?.satuan || ''}`}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Stok Fisik Hasil Hitung *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={stokFisik}
                    onChange={(e) => setStokFisik(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-bold tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Selisih Otomatis</label>
                  <div
                    className={cn(
                      'px-3 py-2.5 rounded-xl border font-extrabold tabular-nums',
                      selisih === 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-700'
                    )}
                  >
                    {selisih === 0
                      ? '0 (Sesuai)'
                      : `${selisih > 0 ? `+${selisih}` : selisih} ${selectedItem?.satuan || ''} (Perlu Persetujuan)`}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Petugas Pemeriksa *</label>
                  <input
                    type="text"
                    required
                    value={petugasPemeriksa}
                    onChange={(e) => setPetugasPemeriksa(e.target.value)}
                    placeholder="Nama petugas pemeriksa fisik"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                {selisih !== 0 && (
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] font-bold uppercase text-amber-600">
                      Alasan Penyesuaian Stok (Wajib karena ada selisih) *
                    </label>
                    <input
                      type="text"
                      required
                      value={alasanPenyesuaian}
                      onChange={(e) => setAlasanPenyesuaian(e.target.value)}
                      placeholder="Contoh: Barang rusak / pengambilan belum tercatat / salah hitung awal"
                      className="w-full px-3 py-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-300 font-medium"
                    />
                  </div>
                )}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Keterangan Pemeriksaan</label>
                  <input
                    type="text"
                    value={keterangan}
                    onChange={(e) => setKeterangan(e.target.value)}
                    placeholder="Catatan opname bulanan/triwulanan..."
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || !itemId}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] text-white font-bold disabled:opacity-50"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  Simpan Hasil Stock Opname
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRejectTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs"
          >
            <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white">
              Tolak Penyesuaian {rejectTarget.nomorTransaksi}
            </h4>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan penyesuaian stok..."
              className="w-full p-3 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || processingId === rejectTarget.id}
                onClick={async () => {
                  setProcessingId(rejectTarget.id!);
                  try {
                    await onApproveOrReject(rejectTarget, 'Ditolak', rejectReason);
                    setRejectTarget(null);
                  } finally {
                    setProcessingId(null);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold disabled:opacity-50"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Section 11: Kartu Stok & Riwayat Transaksi                                 */
/* -------------------------------------------------------------------------- */
export const AtkLedgerView: React.FC<{
  ledger: AtkLedgerEntry[];
  items: AtkItem[];
  access: AtkAccessProfile;
}> = ({ ledger, items, access }) => {
  const [unitFilter, setUnitFilter] = useState<string>(access.assignedUnit || 'Semua');
  const [itemFilter, setItemFilter] = useState<string>('Semua');
  const [typeFilter, setTypeFilter] = useState<string>('Semua');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [search, setSearch] = useState('');

  const itemChoices = useMemo(
    () => items.filter((i) => unitFilter === 'Semua' || i.unitKerja === unitFilter),
    [items, unitFilter]
  );

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledger.filter((row) => {
      if (unitFilter !== 'Semua' && row.unitKerja !== unitFilter) return false;
      if (itemFilter !== 'Semua' && row.itemId !== itemFilter) return false;
      if (typeFilter !== 'Semua' && row.jenisTransaksi !== typeFilter) return false;
      if (dateFrom && row.tanggalTransaksi < dateFrom) return false;
      if (dateTo && row.tanggalTransaksi > dateTo) return false;
      if (q) {
        const hay = `${row.nomorTransaksi} ${row.kodeAtk} ${row.namaAtk} ${row.keterangan} ${row.petugasName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ledger, unitFilter, itemFilter, typeFilter, dateFrom, dateTo, search]);

  const ledgerTypes: AtkLedgerType[] = [
    'Stok Awal',
    'Pembelian',
    'Pemakaian',
    'Transfer Masuk',
    'Transfer Keluar',
    'Penyesuaian',
  ];

  return (
    <SectionCard
      title="Kartu Stok & Riwayat Mutasi Transaksi ATK"
      subtitle="Buku besar stok permanen (immutable ledger) seluruh pergerakan barang masuk, keluar, transfer, dan penyesuaian"
      icon={BookOpen}
      action={
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#173B65] dark:text-slate-200 whitespace-nowrap"
          >
            <Printer size={14} /> Cetak
          </button>
          <button
            type="button"
            onClick={() =>
              exportAtkReportToExcel(
                'Kartu Stok ATK',
                `Kartu_Stok_ATK_UP_Kapuas_${new Date().toISOString().slice(0, 10)}.xlsx`,
                filteredLedger.map((r) => ({
                  Tanggal: r.tanggalTransaksi,
                  'Nomor Transaksi': r.nomorTransaksi,
                  'Unit Kerja': r.unitKerja,
                  'Kode ATK': r.kodeAtk,
                  'Nama ATK': r.namaAtk,
                  'Jenis Transaksi': r.jenisTransaksi,
                  'Stok Masuk': r.stokMasuk,
                  'Stok Keluar': r.stokKeluar,
                  'Saldo Stok': r.saldoStok,
                  Satuan: r.satuan,
                  Keterangan: r.keterangan,
                  Petugas: r.petugasName,
                }))
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap"
          >
            <FileSpreadsheet size={14} /> Export Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportAtkReportToPdf({
                title: 'KARTU STOK & RIWAYAT TRANSAKSI ATK',
                subtitle: `Unit: ${unitFilter} · Total Entri: ${filteredLedger.length}`,
                headers: [
                  'Tanggal',
                  'No. Transaksi',
                  'Unit',
                  'ATK',
                  'Jenis',
                  'Masuk',
                  'Keluar',
                  'Saldo',
                  'Keterangan',
                  'Petugas',
                ],
                rows: filteredLedger.map((r) => [
                  r.tanggalTransaksi,
                  r.nomorTransaksi,
                  r.unitKerja,
                  `${r.kodeAtk} · ${r.namaAtk}`,
                  r.jenisTransaksi,
                  r.stokMasuk,
                  r.stokKeluar,
                  `${r.saldoStok} ${r.satuan}`,
                  r.keterangan,
                  r.petugasName,
                ]),
                fileName: `Kartu_Stok_ATK_${new Date().toISOString().slice(0, 10)}.pdf`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
          >
            <Download size={14} /> Export PDF
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-5 p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200/80 dark:border-slate-800 print:hidden">
        <div className="relative lg:col-span-2">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor transaksi, kode, nama ATK, petugas..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>
        <select
          value={unitFilter}
          disabled={Boolean(access.assignedUnit)}
          onChange={(e) => {
            setUnitFilter(e.target.value);
            setItemFilter('Semua');
          }}
          className="px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold"
        >
          <option value="Semua">Semua Unit Kerja</option>
          {ATK_UNIT_OPTIONS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
        <select
          value={itemFilter}
          onChange={(e) => setItemFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold"
        >
          <option value="Semua">Semua Jenis ATK</option>
          {itemChoices.map((i) => (
            <option key={i.id} value={i.id}>
              {i.kodeAtk} · {i.namaAtk}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold"
        >
          <option value="Semua">Semua Transaksi</option>
          {ledgerTypes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Dari Tanggal"
            className="w-1/2 px-2 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Sampai Tanggal"
            className="w-1/2 px-2 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px]"
          />
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Tanggal</th>
              <th className="px-4 py-3">No. Transaksi</th>
              <th className="px-4 py-3">Unit Kerja</th>
              <th className="px-4 py-3">ATK</th>
              <th className="px-4 py-3">Jenis</th>
              <th className="px-4 py-3 text-right">Masuk</th>
              <th className="px-4 py-3 text-right">Keluar</th>
              <th className="px-4 py-3 text-right">Saldo Stok</th>
              <th className="px-4 py-3">Keterangan</th>
              <th className="px-4 py-3">Petugas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLedger.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                  Belum ada catatan mutasi pada filter Kartu Stok ini.
                </td>
              </tr>
            ) : (
              filteredLedger.map((r) => (
                <tr key={r.id} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap">{r.tanggalTransaksi}</td>
                  <td className="px-4 py-3 font-mono font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                    {r.nomorTransaksi}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{r.unitKerja}</td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-[#173B65] dark:text-slate-100">{r.namaAtk}</p>
                    <p className="text-[10px] font-mono text-slate-400">{r.kodeAtk}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md text-[10px] font-bold',
                        r.jenisTransaksi === 'Pembelian' || r.jenisTransaksi === 'Transfer Masuk'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : r.jenisTransaksi === 'Pemakaian' || r.jenisTransaksi === 'Transfer Keluar'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-[#EAF6FC] text-[#0072BC] dark:bg-[#0072BC]/20 dark:text-[#72C8F1]'
                      )}
                    >
                      {r.jenisTransaksi}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-emerald-600 tabular-nums">
                    {r.stokMasuk > 0 ? `+${r.stokMasuk}` : '-'}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-red-600 tabular-nums">
                    {r.stokKeluar > 0 ? `-${r.stokKeluar}` : '-'}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-[#173B65] dark:text-white tabular-nums whitespace-nowrap">
                    {r.saldoStok} {r.satuan}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-slate-500 max-w-xs truncate" title={r.keterangan}>
                    {r.keterangan}
                  </td>
                  <td className="px-4 py-3 text-[11px] font-semibold whitespace-nowrap">{r.petugasName}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
};
