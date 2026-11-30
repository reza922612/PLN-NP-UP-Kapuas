import React, { useMemo, useState } from 'react';
import {
  Package,
  LayoutDashboard,
  Boxes,
  ShoppingCart,
  ClipboardCheck,
  BarChart3,
  Wallet,
  ArrowLeftRight,
  ClipboardList,
  BookOpen,
  Plus,
  Search,
  AlertTriangle,
  Bell,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  Power,
  Tag,
  FileSpreadsheet,
  Download,
  MessageSquare,
  ExternalLink,
  Receipt,
  Loader2,
  X,
  FileText,
  TrendingUp,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  ATK_UNIT_OPTIONS,
  canUserManageAtkUnit,
  evaluateAtkStockHealth,
  formatRupiah,
  normalizeAtkUnit,
} from '../../data/atkConstants';
import {
  buildAtkStockAlertWhatsAppMessage,
  dispatchSimapWhatsAppNotification,
  SIMAP_WHATSAPP_NUMBER_LOCAL,
  toWaMeLink,
} from '../../data/whatsappConstants';
import { useAtk } from '../../hooks/useAtk';
import { AtkItem, AtkPurchase, AtkUsage, Employee } from '../../types';
import { PageHeader, MetricCard, SectionCard, EmptyState, ConfirmDialog } from '../common/DashboardUI';
import { StoredFileLink } from '../common/StoredFileUI';
import {
  AtkCategoryModal,
  AtkExcelImportModal,
  AtkMasterFormModal,
  AtkPurchaseFormModal,
  AtkUsageFormModal,
  AtkUsageReceiptModal,
} from './AtkModals';
import {
  AtkBudgetView,
  AtkLedgerView,
  AtkOpnameView,
  AtkReportsView,
  AtkTransfersView,
} from './AtkOperationsViews';
import { downloadAtkMasterTemplateExcel } from './atkExport';
import { cn } from '../../lib/utils';

type AtkMainTab =
  | 'dashboard'
  | 'master'
  | 'purchases'
  | 'usages'
  | 'reports'
  | 'budget'
  | 'transfers'
  | 'opname'
  | 'ledger';

interface AtkManagementProps {
  employees: Employee[];
  defaultEmployee?: Employee;
  compactHeader?: boolean;
}

const AtkManagement: React.FC<AtkManagementProps> = ({
  employees,
  defaultEmployee,
  compactHeader = false,
}) => {
  const {
    access,
    loading,
    categories,
    activeCategoryNames,
    items,
    purchases,
    usages,
    transfers,
    opnames,
    budgets,
    ledger,
    stockAlarms,
    seedDefaultCategories,
    saveCategory,
    saveItem,
    toggleItemStatus,
    deleteItemControlled,
    importItemsFromExcel,
    submitPurchase,
    submitUsage,
    approveOrRejectUsage,
    submitTransfer,
    confirmOrRejectTransfer,
    submitOpname,
    approveOrRejectOpname,
    saveBudget,
  } = useAtk(true);

  const [activeTab, setActiveTab] = useState<AtkMainTab>('dashboard');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Dashboard filters
  const currentYear = new Date().getFullYear();
  const [dashYear, setDashYear] = useState<number>(currentYear);
  const [dashMonth, setDashMonth] = useState<string>(new Date().toISOString().slice(5, 7));
  const [dashUnit, setDashUnit] = useState<string>(access.assignedUnit || 'Semua');
  const [dashCategory, setDashCategory] = useState<string>('Semua');

  // Master ATK filters & modals
  const [masterSearch, setMasterSearch] = useState('');
  const [masterUnit, setMasterUnit] = useState<string>(access.assignedUnit || 'Semua');
  const [masterCategory, setMasterCategory] = useState<string>('Semua');
  const [masterHealth, setMasterHealth] = useState<string>('Semua');
  const [masterStatus, setMasterStatus] = useState<string>('Semua');
  const [showMasterModal, setShowMasterModal] = useState(false);
  const [editingMasterItem, setEditingMasterItem] = useState<AtkItem | undefined>(undefined);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AtkItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Purchases modals & filters
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [purchaseUnit, setPurchaseUnit] = useState<string>(access.assignedUnit || 'Semua');
  const [detailPurchase, setDetailPurchase] = useState<AtkPurchase | null>(null);

  // Usages modals & filters
  const [showUsageModal, setShowUsageModal] = useState(false);
  const [usageSearch, setUsageSearch] = useState('');
  const [usageUnit, setUsageUnit] = useState<string>(access.assignedUnit || 'Semua');
  const [receiptUsage, setReceiptUsage] = useState<AtkUsage | null>(null);
  const [rejectUsageTarget, setRejectUsageTarget] = useState<AtkUsage | null>(null);
  const [rejectUsageReason, setRejectUsageReason] = useState('');
  const [processingUsageId, setProcessingUsageId] = useState<string | null>(null);

  // WhatsApp stock alert modal
  const [showWaModal, setShowWaModal] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [waPicName, setWaPicName] = useState('Pengelola ATK UP Kapuas');
  const [waSending, setWaSending] = useState(false);
  const [waResultMsg, setWaResultMsg] = useState<string | null>(null);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  /* ------------------------------------------------------------------------ */
  /* Employee Self-Service View (Section 12: Pegawai)                         */
  /* ------------------------------------------------------------------------ */
  const employeeOwnUnit = defaultEmployee
    ? normalizeAtkUnit(defaultEmployee.unitPelaksana)
    : access.assignedUnit || 'UP Kapuas';

  const employeeCatalogItems = useMemo(() => {
    const q = masterSearch.trim().toLowerCase();
    return items.filter((i) => {
      if (i.status !== 'Aktif') return false;
      if (masterUnit !== 'Semua' && i.unitKerja !== masterUnit) return false;
      if (q && !`${i.kodeAtk} ${i.namaAtk} ${i.kategoriAtk}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, masterUnit, masterSearch]);

  /* ------------------------------------------------------------------------ */
  /* Dashboard Computations (Section 5)                                       */
  /* ------------------------------------------------------------------------ */
  const effectiveDashUnit = access.assignedUnit || dashUnit;

  const dashFilteredItems = useMemo(() => {
    return items.filter((i) => {
      if (i.status !== 'Aktif') return false;
      if (effectiveDashUnit !== 'Semua' && i.unitKerja !== effectiveDashUnit) return false;
      if (dashCategory !== 'Semua' && i.kategoriAtk !== dashCategory) return false;
      return true;
    });
  }, [items, effectiveDashUnit, dashCategory]);

  const dashMonthPrefix = `${dashYear}-${dashMonth}`;

  const dashKpis = useMemo(() => {
    const totalJenis = dashFilteredItems.length;
    const totalStok = dashFilteredItems.reduce((acc, i) => acc + Number(i.currentStock || 0), 0);

    let habisCount = 0;
    let menipisCount = 0;
    dashFilteredItems.forEach((i) => {
      const h = evaluateAtkStockHealth(i.currentStock, i.stokMinimum);
      if (h.status === 'Habis') habisCount += 1;
      else if (h.status === 'Kritis' || h.status === 'Menipis') menipisCount += 1;
    });

    const monthPurchases = purchases.filter((p) => {
      if (!p.tanggalPembelian.startsWith(dashMonthPrefix)) return false;
      if (effectiveDashUnit !== 'Semua' && p.unitKerja !== effectiveDashUnit) return false;
      return true;
    });

    const totalPembelianBulanIni = monthPurchases.reduce((acc, p) => {
      if (dashCategory === 'Semua') return acc + Number(p.totalBiaya || 0);
      return (
        acc +
        p.items
          .filter((li) => li.kategoriAtk === dashCategory)
          .reduce((s, li) => s + Number(li.subtotal || 0), 0)
      );
    }, 0);

    const monthUsages = usages.filter((u) => {
      if (u.status !== 'Selesai') return false;
      if (!u.tanggalPengambilan.startsWith(dashMonthPrefix)) return false;
      if (effectiveDashUnit !== 'Semua' && u.unitKerja !== effectiveDashUnit) return false;
      if (dashCategory !== 'Semua' && u.kategoriAtk !== dashCategory) return false;
      return true;
    });
    const totalPemakaianBulanIni = monthUsages.reduce((acc, u) => acc + Number(u.jumlah || 0), 0);

    const yearBudgets = budgets.filter(
      (b) =>
        b.tahun === dashYear &&
        (effectiveDashUnit === 'Semua' || b.unitKerja === effectiveDashUnit)
    );
    const totalPagu = yearBudgets.reduce((acc, b) => acc + Number(b.paguAnggaran || 0), 0);

    const yearPurchases = purchases.filter(
      (p) =>
        Number(p.tanggalPembelian.slice(0, 4)) === dashYear &&
        (effectiveDashUnit === 'Semua' || p.unitKerja === effectiveDashUnit)
    );
    const totalRealisasiYear = yearPurchases.reduce((acc, p) => acc + Number(p.totalBiaya || 0), 0);
    const sisaAnggaran = totalPagu - totalRealisasiYear;

    return {
      totalJenis,
      totalStok,
      totalPembelianBulanIni,
      totalPemakaianBulanIni,
      totalPagu,
      sisaAnggaran,
      menipisCount,
      habisCount,
    };
  }, [
    dashFilteredItems,
    purchases,
    usages,
    budgets,
    dashMonthPrefix,
    effectiveDashUnit,
    dashCategory,
    dashYear,
  ]);

  const monthlyChartsData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return months.map((bulan, idx) => {
      const ym = `${dashYear}-${String(idx + 1).padStart(2, '0')}`;
      const pRows = purchases.filter(
        (p) =>
          p.tanggalPembelian.startsWith(ym) &&
          (effectiveDashUnit === 'Semua' || p.unitKerja === effectiveDashUnit)
      );
      const uRows = usages.filter(
        (u) =>
          u.status === 'Selesai' &&
          u.tanggalPengambilan.startsWith(ym) &&
          (effectiveDashUnit === 'Semua' || u.unitKerja === effectiveDashUnit) &&
          (dashCategory === 'Semua' || u.kategoriAtk === dashCategory)
      );
      return {
        bulan,
        pembelian: pRows.reduce((acc, p) => acc + Number(p.totalBiaya || 0), 0),
        pemakaian: uRows.reduce((acc, u) => acc + Number(u.jumlah || 0), 0),
      };
    });
  }, [purchases, usages, dashYear, effectiveDashUnit, dashCategory]);

  const usageByCategoryChart = useMemo(() => {
    const map = new Map<string, number>();
    usages
      .filter(
        (u) =>
          u.status === 'Selesai' &&
          Number(u.tanggalPengambilan.slice(0, 4)) === dashYear &&
          (effectiveDashUnit === 'Semua' || u.unitKerja === effectiveDashUnit)
      )
      .forEach((u) => {
        map.set(u.kategoriAtk, (map.get(u.kategoriAtk) || 0) + Number(u.jumlah || 0));
      });
    return Array.from(map.entries())
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty);
  }, [usages, dashYear, effectiveDashUnit]);

  const usageByUnitChart = useMemo(() => {
    return ATK_UNIT_OPTIONS.map((unit) => ({
      unit: unit.replace('ULPLTD ', '').replace('ULPLTG/D ', ''),
      qty: usages
        .filter(
          (u) =>
            u.status === 'Selesai' &&
            u.unitKerja === unit &&
            Number(u.tanggalPengambilan.slice(0, 4)) === dashYear &&
            (dashCategory === 'Semua' || u.kategoriAtk === dashCategory)
        )
        .reduce((acc, u) => acc + Number(u.jumlah || 0), 0),
    }));
  }, [usages, dashYear, dashCategory]);

  const budgetComparisonChart = useMemo(() => {
    return ATK_UNIT_OPTIONS.map((unit) => {
      const pagu = Number(
        budgets.find((b) => b.unitKerja === unit && b.tahun === dashYear)?.paguAnggaran || 0
      );
      const realisasi = purchases
        .filter((p) => p.unitKerja === unit && Number(p.tanggalPembelian.slice(0, 4)) === dashYear)
        .reduce((acc, p) => acc + Number(p.totalBiaya || 0), 0);
      return {
        unit: unit.replace('ULPLTD ', '').replace('ULPLTG/D ', ''),
        pagu,
        realisasi,
      };
    });
  }, [budgets, purchases, dashYear]);

  const top10Chart = useMemo(() => {
    const map = new Map<string, number>();
    usages
      .filter(
        (u) =>
          u.status === 'Selesai' &&
          Number(u.tanggalPengambilan.slice(0, 4)) === dashYear &&
          (effectiveDashUnit === 'Semua' || u.unitKerja === effectiveDashUnit) &&
          (dashCategory === 'Semua' || u.kategoriAtk === dashCategory)
      )
      .forEach((u) => {
        map.set(u.namaAtk, (map.get(u.namaAtk) || 0) + Number(u.jumlah || 0));
      });
    return Array.from(map.entries())
      .map(([nama, total]) => ({ nama, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [usages, dashYear, effectiveDashUnit, dashCategory]);

  // Master Data filtered
  const filteredMasterItems = useMemo(() => {
    const q = masterSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (access.assignedUnit && item.unitKerja !== access.assignedUnit) return false;
      if (masterUnit !== 'Semua' && item.unitKerja !== masterUnit) return false;
      if (masterCategory !== 'Semua' && item.kategoriAtk !== masterCategory) return false;
      if (masterStatus !== 'Semua' && item.status !== masterStatus) return false;
      if (masterHealth !== 'Semua') {
        const h = evaluateAtkStockHealth(item.currentStock, item.stokMinimum);
        if (h.status !== masterHealth) return false;
      }
      if (q) {
        const hay = `${item.kodeAtk} ${item.namaAtk} ${item.spesifikasi} ${item.lokasiPenyimpanan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, access.assignedUnit, masterUnit, masterCategory, masterStatus, masterHealth, masterSearch]);

  const filteredPurchases = useMemo(() => {
    const q = purchaseSearch.trim().toLowerCase();
    return purchases.filter((p) => {
      if (access.assignedUnit && p.unitKerja !== access.assignedUnit) return false;
      if (purchaseUnit !== 'Semua' && p.unitKerja !== purchaseUnit) return false;
      if (q) {
        const hay = `${p.nomorTransaksi} ${p.nomorNota} ${p.namaToko} ${p.items.map((i) => i.namaAtk).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [purchases, access.assignedUnit, purchaseUnit, purchaseSearch]);

  const filteredUsages = useMemo(() => {
    const q = usageSearch.trim().toLowerCase();
    return usages.filter((u) => {
      if (access.assignedUnit && u.unitKerja !== access.assignedUnit) return false;
      if (usageUnit !== 'Semua' && u.unitKerja !== usageUnit) return false;
      if (q) {
        const hay = `${u.nomorTransaksi} ${u.namaAtk} ${u.namaPegawai} ${u.nip} ${u.bidang}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [usages, access.assignedUnit, usageUnit, usageSearch]);

  const pendingUsages = useMemo(
    () =>
      usages.filter(
        (u) =>
          u.status === 'Menunggu Persetujuan' &&
          (!access.assignedUnit || u.unitKerja === access.assignedUnit)
      ),
    [usages, access.assignedUnit]
  );

  // Critical items for WhatsApp alert
  const criticalItemsForWa = useMemo(() => {
    const targetUnit = effectiveDashUnit === 'Semua' ? null : effectiveDashUnit;
    return [...stockAlarms.habis, ...stockAlarms.kritis, ...stockAlarms.menipis].filter(
      (i) => !targetUnit || i.unitKerja === targetUnit
    );
  }, [stockAlarms, effectiveDashUnit]);

  const waAlertPreviewText = useMemo(() => {
    const summaryLines = criticalItemsForWa
      .slice(0, 12)
      .map(
        (i, idx) =>
          `${idx + 1}. [${i.unitKerja}] ${i.namaAtk} (${i.kodeAtk}) — Sisa: *${i.currentStock} ${i.satuan}* (Min: ${i.stokMinimum})`
      );
    if (criticalItemsForWa.length > 12) {
      summaryLines.push(`...dan ${criticalItemsForWa.length - 12} item lainnya di dashboard SIMAP.`);
    }
    return buildAtkStockAlertWhatsAppMessage({
      recipientName: waPicName,
      unitKerja: effectiveDashUnit === 'Semua' ? 'UP Kapuas (Konsolidasi)' : effectiveDashUnit,
      itemsSummary:
        summaryLines.length > 0 ? summaryLines.join('\n') : 'Tidak ada item stok kritis.',
      totalCriticalCount: criticalItemsForWa.length,
      tanggal: new Date().toISOString().slice(0, 10),
    });
  }, [criticalItemsForWa, waPicName, effectiveDashUnit]);

  const handleSendWaStockAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaSending(true);
    setWaResultMsg(null);
    try {
      const summaryLines = criticalItemsForWa
        .slice(0, 12)
        .map(
          (i, idx) =>
            `${idx + 1}. [${i.unitKerja}] ${i.namaAtk} (${i.kodeAtk}) — Sisa: *${i.currentStock} ${i.satuan}* (Min: ${i.stokMinimum})`
        );
      const res = await dispatchSimapWhatsAppNotification({
        category: 'atk_stock_alert',
        nomorWhatsapp: waPhone,
        recipientName: waPicName,
        unitKerja: effectiveDashUnit === 'Semua' ? 'UP Kapuas (Konsolidasi)' : effectiveDashUnit,
        itemsSummary: summaryLines.join('\n'),
        totalCriticalCount: criticalItemsForWa.length,
        tanggal: new Date().toISOString().slice(0, 10),
      });
      if (res.sent) {
        setWaResultMsg(`Notifikasi WhatsApp berhasil dikirim dari ${SIMAP_WHATSAPP_NUMBER_LOCAL}.`);
      } else {
        setWaResultMsg(
          res.error ||
            'Gateway API belum aktif — klik tombol "Kirim via WhatsApp Web" di bawah untuk mengirim langsung.'
        );
      }
    } finally {
      setWaSending(false);
    }
  };

  if (loading && items.length === 0) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-xs font-bold text-slate-400">
        <Loader2 size={28} className="animate-spin text-[#0072BC]" />
        <span>Memuat Sistem Pengelolaan ATK SIMAP UP Kapuas...</span>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* EMPLOYEE SELF-SERVICE PORTAL                                             */
  /* ------------------------------------------------------------------------ */
  if (access.atkRole === 'pegawai') {
    return (
      <div className="space-y-6 pb-16">
        <PageHeader
          title="Pengambilan Alat Tulis Kantor (ATK)"
          subtitle="Cek ketersediaan stok ATK unit kerja dan ajukan pengambilan ATK secara digital"
          icon={Package}
          badge={employeeOwnUnit}
          actions={
            <button
              type="button"
              onClick={() => setShowUsageModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
            >
              <Plus size={15} className="text-[#F9D423]" />
              Ajukan Pengambilan ATK
            </button>
          }
        />

        {toast && (
          <div
            className={cn(
              'p-4 rounded-xl border text-xs font-bold flex items-center justify-between',
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-red-50 border-red-200 text-red-700'
            )}
          >
            <span>{toast.message}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X size={14} />
            </button>
          </div>
        )}

        <SectionCard
          title="Riwayat Pengajuan Pengambilan ATK Anda"
          subtitle="Pantau persetujuan Admin Pengelola ATK dan cetak Bukti Pengambilan"
          icon={ClipboardCheck}
        >
          {usages.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="Belum ada pengajuan pengambilan ATK"
              description="Klik tombol Ajukan Pengambilan ATK di atas apabila membutuhkan perlengkapan kerja."
            />
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">No. Transaksi</th>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Nama ATK</th>
                    <th className="px-4 py-3 text-right">Jumlah</th>
                    <th className="px-4 py-3">Keperluan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {usages.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-mono font-bold text-[#0072BC]">{u.nomorTransaksi}</td>
                      <td className="px-4 py-3 tabular-nums">{u.tanggalPengambilan}</td>
                      <td className="px-4 py-3">{u.unitKerja}</td>
                      <td className="px-4 py-3 font-bold text-[#173B65] dark:text-slate-100">{u.namaAtk}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {u.jumlah} {u.satuan}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{u.keperluan}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-[11px] font-bold',
                            u.status === 'Selesai'
                              ? 'bg-emerald-50 text-emerald-700'
                              : u.status === 'Ditolak'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                          )}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptUsage(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF6FC] text-[#0072BC] text-[11px] font-bold"
                        >
                          <Receipt size={12} /> Bukti
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Ketersediaan ATK Unit Kerja"
          subtitle="Daftar ATK aktif yang tersedia untuk diajukan"
          icon={Boxes}
        >
          <div className="flex flex-wrap gap-3 mb-4">
            <input
              type="text"
              value={masterSearch}
              onChange={(e) => setMasterSearch(e.target.value)}
              placeholder="Cari nama atau kode ATK..."
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs"
            />
            <select
              value={masterUnit}
              onChange={(e) => setMasterUnit(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="Semua">Semua Unit Kerja</option>
              {ATK_UNIT_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {employeeCatalogItems.map((i) => {
              const health = evaluateAtkStockHealth(i.currentStock, i.stokMinimum);
              return (
                <div
                  key={i.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono text-[#0072BC] font-bold">{i.kodeAtk}</p>
                    <p className="text-xs font-bold text-[#173B65] dark:text-white truncate">{i.namaAtk}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {i.unitKerja} · {i.kategoriAtk}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold tabular-nums text-[#173B65] dark:text-white">
                      {i.currentStock} {i.satuan}
                    </p>
                    <span className={cn('inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold', health.badgeClass)}>
                      {health.shortLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>

        <AtkUsageFormModal
          open={showUsageModal}
          onClose={() => setShowUsageModal(false)}
          items={items}
          employees={employees}
          defaultEmployee={defaultEmployee}
          isEmployeeSelfService={true}
          onSubmitUsage={submitUsage}
          onSuccessReceipt={(u) => {
            showNotice('success', `Pengajuan ${u.nomorTransaksi} terkirim dan menunggu persetujuan Admin.`);
          }}
        />
        <AtkUsageReceiptModal usage={receiptUsage} onClose={() => setReceiptUsage(null)} />
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* CORPORATE ADMIN / MANAGER WORKSPACE                                      */
  /* ------------------------------------------------------------------------ */
  const navTabs: Array<{ id: AtkMainTab; label: string; icon: any; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard & Alarm', icon: LayoutDashboard, badge: stockAlarms.habis.length + stockAlarms.kritis.length },
    { id: 'master', label: 'Master Data ATK', icon: Boxes },
    { id: 'purchases', label: 'Pembelian ATK', icon: ShoppingCart },
    { id: 'usages', label: 'Pemakaian ATK', icon: ClipboardCheck, badge: pendingUsages.length },
    { id: 'reports', label: 'Rekap Penggunaan', icon: BarChart3 },
    { id: 'budget', label: 'Anggaran ATK', icon: Wallet },
    { id: 'transfers', label: 'Mutasi Antarunit', icon: ArrowLeftRight, badge: transfers.filter((t) => t.status === 'Menunggu Konfirmasi').length },
    { id: 'opname', label: 'Stock Opname', icon: ClipboardList, badge: opnames.filter((o) => o.status === 'Menunggu Persetujuan').length },
    { id: 'ledger', label: 'Kartu Stok', icon: BookOpen },
  ];

  return (
    <div className="space-y-6 pb-20">
      {!compactHeader && (
        <PageHeader
          title="Pengelolaan Alat Tulis Kantor (ATK)"
          subtitle="Sistem Inventaris, Pembelian, Pemakaian, Anggaran, Mutasi Antarunit & Kartu Stok Terintegrasi"
          icon={Package}
          badge={access.roleLabel}
          actions={
            access.canApproveTransactions ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPurchaseModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 text-xs font-bold hover:brightness-95 whitespace-nowrap"
                >
                  <ShoppingCart size={14} /> Input Pembelian
                </button>
                <button
                  type="button"
                  onClick={() => setShowUsageModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white text-xs font-bold hover:brightness-110 shadow-sm whitespace-nowrap"
                >
                  <Plus size={14} className="text-[#F9D423]" /> Catat Pengambilan ATK
                </button>
              </div>
            ) : undefined
          }
        />
      )}

      {toast && (
        <div
          role="status"
          className={cn(
            'p-4 rounded-xl border text-xs font-bold flex items-center justify-between gap-3',
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          )}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Horizontal Tab Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 px-3.5 py-2.5 rounded-t-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 border-b-2',
                active
                  ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] border-[#0072BC]'
                  : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-[#173B65] dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-[#0E1A2E]/50'
              )}
            >
              <Icon size={15} className={active ? 'text-[#0072BC] dark:text-[#F9D423]' : ''} />
              <span>{t.label}</span>
              {Boolean(t.badge) && (
                <span className="px-1.5 py-0.5 rounded bg-red-500 text-white text-[10px] font-extrabold leading-none tabular-nums">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: DASHBOARD MONITORING & ALARM STOK ATK                         */}
      {/* ==================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-400">Tahun</label>
              <select
                value={dashYear}
                onChange={(e) => setDashYear(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                {[2024, 2025, 2026, 2027].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-400">Bulan</label>
              <select
                value={dashMonth}
                onChange={(e) => setDashMonth(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                {[
                  ['01', 'Januari'],
                  ['02', 'Februari'],
                  ['03', 'Maret'],
                  ['04', 'April'],
                  ['05', 'Mei'],
                  ['06', 'Juni'],
                  ['07', 'Juli'],
                  ['08', 'Agustus'],
                  ['09', 'September'],
                  ['10', 'Oktober'],
                  ['11', 'November'],
                  ['12', 'Desember'],
                ].map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-400">Unit Kerja</label>
              <select
                value={effectiveDashUnit}
                disabled={Boolean(access.assignedUnit)}
                onChange={(e) => setDashUnit(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-65"
              >
                <option value="Semua">Semua Unit (UP Kapuas Terpusat)</option>
                {ATK_UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-400">Kategori ATK</label>
              <select
                value={dashCategory}
                onChange={(e) => setDashCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                <option value="Semua">Semua Kategori</option>
                {activeCategoryNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 8 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <MetricCard
              title="Total Jenis ATK"
              value={dashKpis.totalJenis}
              subtitle="Master ATK berstatus Aktif"
              icon={Boxes}
              accent="blue"
              onClick={() => setActiveTab('master')}
            />
            <MetricCard
              title="Total Stok ATK"
              value={dashKpis.totalStok.toLocaleString('id-ID')}
              subtitle="Akumulasi unit persediaan"
              icon={Package}
              accent="cyan"
            />
            <MetricCard
              title="Pembelian Bulan Ini"
              value={formatRupiah(dashKpis.totalPembelianBulanIni)}
              subtitle={`Periode ${dashMonth}/${dashYear}`}
              icon={ShoppingCart}
              accent="emerald"
              onClick={() => setActiveTab('purchases')}
            />
            <MetricCard
              title="Pemakaian Bulan Ini"
              value={dashKpis.totalPemakaianBulanIni.toLocaleString('id-ID')}
              unit="Unit"
              subtitle={`Periode ${dashMonth}/${dashYear}`}
              icon={ClipboardCheck}
              accent="navy"
              onClick={() => setActiveTab('usages')}
            />
            <MetricCard
              title="Total Anggaran Pembelian"
              value={formatRupiah(dashKpis.totalPagu)}
              subtitle={`Pagu Tahun ${dashYear}`}
              icon={Wallet}
              accent="yellow"
              onClick={() => setActiveTab('budget')}
            />
            <MetricCard
              title="Sisa Anggaran"
              value={formatRupiah(dashKpis.sisaAnggaran)}
              subtitle={`Tahun ${dashYear}`}
              icon={TrendingUp}
              accent={dashKpis.sisaAnggaran < 0 ? 'red' : 'emerald'}
              onClick={() => setActiveTab('budget')}
            />
            <MetricCard
              title="ATK Stok Menipis"
              value={dashKpis.menipisCount}
              subtitle="Kritis & mendekati minimum"
              icon={AlertTriangle}
              accent={dashKpis.menipisCount > 0 ? 'amber' : 'emerald'}
              onClick={() => {
                setMasterHealth('Kritis');
                setActiveTab('master');
              }}
            />
            <MetricCard
              title="ATK Stok Habis"
              value={dashKpis.habisCount}
              subtitle="Stok 0 — Perlu pengadaan"
              icon={XCircle}
              accent={dashKpis.habisCount > 0 ? 'red' : 'emerald'}
              onClick={() => {
                setMasterHealth('Habis');
                setActiveTab('master');
              }}
            />
          </div>

          {/* Alarm & Notifikasi Stok ATK + Aktivitas Terbaru */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <SectionCard
              className="lg:col-span-2"
              title="Alarm & Peringatan Stok ATK"
              subtitle="Monitoring otomatis ATK Habis, Harus Segera Dibeli (< Min), dan Mendekati Batas Minimum"
              icon={Bell}
              action={
                criticalItemsForWa.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setWaResultMsg(null);
                      setShowWaModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                  >
                    <MessageSquare size={14} /> Kirim Alert WhatsApp ({criticalItemsForWa.length})
                  </button>
                )
              }
            >
              {criticalItemsForWa.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <CheckCircle2 size={28} className="mx-auto text-emerald-500" />
                  <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                    Seluruh Persediaan ATK Dalam Kondisi Aman
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Tidak ada ATK yang berada di bawah atau mendekati batas minimum stok.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {criticalItemsForWa.map((item) => {
                    const health = evaluateAtkStockHealth(item.currentStock, item.stokMinimum);
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={cn('px-2 py-0.5 rounded text-[10px] font-extrabold', health.badgeClass)}>
                              {health.status === 'Habis'
                                ? 'ATK Habis'
                                : health.status === 'Kritis'
                                ? 'Harus Segera Dibeli'
                                : 'Mendekati Minimum'}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">{item.kodeAtk}</span>
                            <span className="text-[11px] font-bold text-[#0072BC]">{item.unitKerja}</span>
                          </div>
                          <p className="text-xs font-extrabold text-[#173B65] dark:text-white mt-1">
                            {item.namaAtk}
                          </p>
                          <p className="text-[11px] text-slate-500">{health.description}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={cn('text-sm font-extrabold tabular-nums', health.textClass)}>
                            {item.currentStock} {item.satuan}
                          </p>
                          <p className="text-[10px] text-slate-400 tabular-nums">
                            Min: {item.stokMinimum} {item.satuan}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Pembelian & Pengambilan Terbaru"
              subtitle="Feed aktivitas transaksi ATK terkini"
              icon={TrendingUp}
            >
              <div className="space-y-3 max-h-72 overflow-y-auto">
                {purchases.slice(0, 3).map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 text-xs"
                  >
                    <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-300">
                      <span>Pembelian Baru · {p.unitKerja}</span>
                      <span className="tabular-nums">{p.tanggalPembelian}</span>
                    </div>
                    <p className="text-[11px] font-bold text-[#173B65] dark:text-slate-100 mt-0.5">
                      {p.namaToko} ({p.items.length} jenis · {formatRupiah(p.totalBiaya)})
                    </p>
                  </div>
                ))}
                {usages.slice(0, 4).map((u) => (
                  <div
                    key={u.id}
                    className="p-3 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 text-xs"
                  >
                    <div className="flex justify-between font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      <span>Pengambilan · {u.unitKerja}</span>
                      <span className="tabular-nums">{u.tanggalPengambilan}</span>
                    </div>
                    <p className="text-[11px] font-bold text-[#173B65] dark:text-slate-100 mt-0.5">
                      {u.namaPegawai} — {u.jumlah} {u.satuan} {u.namaAtk}
                    </p>
                  </div>
                ))}
                {purchases.length === 0 && usages.length === 0 && (
                  <p className="py-10 text-center text-xs text-slate-400">
                    Belum ada transaksi pembelian atau pengambilan ATK.
                  </p>
                )}
              </div>
            </SectionCard>
          </div>

          {/* 6 Recharts Visualizations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionCard title={`Grafik Pembelian ATK per Bulan (${dashYear})`} icon={ShoppingCart}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChartsData} margin={{ top: 8, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${Math.round(v / 1000000)}jt`} />
                    <Tooltip formatter={(val: any) => formatRupiah(Number(val))} />
                    <Bar dataKey="pembelian" name="Nilai Pembelian" fill="#0072BC" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title={`Grafik Pemakaian ATK per Bulan (${dashYear})`} icon={ClipboardCheck}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyChartsData} margin={{ top: 8, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="pemakaian"
                      name="Total Pemakaian (Unit)"
                      stroke="#F9D423"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#0072BC' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Pemakaian Berdasarkan Kategori ATK" icon={Tag}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={usageByCategoryChart} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }} />
                    <Tooltip />
                    <Bar dataKey="qty" name="Total Pemakaian" fill="#72C8F1" radius={[0, 5, 5, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Pemakaian Berdasarkan Unit Kerja" icon={Boxes}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={usageByUnitChart} margin={{ top: 8, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="unit" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="qty" name="Total Pemakaian" fill="#173B65" radius={[5, 5, 0, 0]} barSize={34} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Perbandingan Anggaran Pembelian Antarunit" icon={Wallet}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={budgetComparisonChart} margin={{ top: 8, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="unit" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${Math.round(v / 1000000)}jt`} />
                    <Tooltip formatter={(val: any) => formatRupiah(Number(val))} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="pagu" name="Pagu" fill="#72C8F1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="realisasi" name="Realisasi" fill="#0072BC" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Top 10 ATK Paling Banyak Digunakan" icon={BarChart3}>
              <div className="h-64">
                {top10Chart.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Belum ada data pemakaian ATK untuk tahun {dashYear}.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top10Chart} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#94a3b8" strokeOpacity={0.2} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                      <YAxis type="category" dataKey="nama" width={140} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }} />
                      <Tooltip />
                      <Bar dataKey="total" name="Pemakaian" fill="#F9D423" radius={[0, 5, 5, 0]} barSize={15} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </SectionCard>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: MASTER DATA ATK                                               */}
      {/* ==================================================================== */}
      {activeTab === 'master' && (
        <SectionCard
          title="Master Data ATK per Unit Kerja"
          subtitle="Kelola katalog item ATK, stok minimum, lokasi penyimpanan, kategori dinamis, dan impor Excel"
          icon={Boxes}
          action={
            access.canEditMaster && (
              <div className="flex flex-wrap items-center gap-2">
                {access.canManageAllUnits && (
                  <button
                    type="button"
                    onClick={() => setShowCategoryModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200 text-xs font-bold hover:bg-slate-200 whitespace-nowrap"
                  >
                    <Tag size={14} /> Kategori
                  </button>
                )}
                <button
                  type="button"
                  onClick={downloadAtkMasterTemplateExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold whitespace-nowrap"
                >
                  <Download size={14} /> Template
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap"
                >
                  <FileSpreadsheet size={14} /> Impor Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMasterItem(undefined);
                    setShowMasterModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
                >
                  <Plus size={14} /> Tambah ATK
                </button>
              </div>
            )
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5 p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200/80 dark:border-slate-800">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={masterSearch}
                onChange={(e) => setMasterSearch(e.target.value)}
                placeholder="Cari kode, nama, lokasi..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <select
              value={access.assignedUnit || masterUnit}
              disabled={Boolean(access.assignedUnit)}
              onChange={(e) => setMasterUnit(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-65"
            >
              <option value="Semua">Semua Unit Kerja</option>
              {ATK_UNIT_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <select
              value={masterCategory}
              onChange={(e) => setMasterCategory(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="Semua">Semua Kategori</option>
              {activeCategoryNames.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={masterHealth}
              onChange={(e) => setMasterHealth(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="Semua">Semua Kondisi Stok</option>
              <option value="Habis">Stok Habis (0)</option>
              <option value="Kritis">Stok Kritis (&lt; Min)</option>
              <option value="Menipis">Stok Menipis</option>
              <option value="Aman">Stok Aman</option>
            </select>
            <select
              value={masterStatus}
              onChange={(e) => setMasterStatus(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="Semua">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Nonaktif">Nonaktif</option>
            </select>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Kode ATK</th>
                  <th className="px-4 py-3">Nama ATK &amp; Spesifikasi</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Unit &amp; Lokasi</th>
                  <th className="px-4 py-3 text-right">Stok / Min</th>
                  <th className="px-4 py-3">Kondisi</th>
                  <th className="px-4 py-3 text-right">Harga Terakhir</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMasterItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                      Belum ada data ATK yang sesuai dengan filter. Klik &ldquo;Tambah ATK&rdquo; atau &ldquo;Impor Excel&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredMasterItems.map((item) => {
                    const health = evaluateAtkStockHealth(item.currentStock, item.stokMinimum);
                    const canManageUnit = canUserManageAtkUnit(access, item.unitKerja);
                    return (
                      <tr key={item.id} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                        <td className="px-4 py-3 font-mono font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                          {item.kodeAtk}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#173B65] dark:text-slate-100">{item.namaAtk}</p>
                          {item.spesifikasi && (
                            <p className="text-[11px] text-slate-400 truncate max-w-xs">{item.spesifikasi}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">{item.kategoriAtk}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#173B65] dark:text-slate-200">{item.unitKerja}</p>
                          <p className="text-[11px] text-slate-400">{item.lokasiPenyimpanan}</p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                          <span className="font-extrabold text-[#173B65] dark:text-white">
                            {item.currentStock} {item.satuan}
                          </span>
                          <p className="text-[10px] text-slate-400">Min: {item.stokMinimum}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn('px-2 py-0.5 rounded text-[10px] font-extrabold', health.badgeClass)}>
                            {health.shortLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                          {formatRupiah(item.hargaSatuanTerakhir)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded text-[10px] font-bold',
                              item.status === 'Aktif'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                            )}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          {canManageUnit && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMasterItem(item);
                                  setShowMasterModal(true);
                                }}
                                className="p-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] hover:brightness-95"
                                title="Edit Master ATK"
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await toggleItemStatus(item);
                                    showNotice(
                                      'success',
                                      `Status ${item.namaAtk} diubah menjadi ${
                                        item.status === 'Aktif' ? 'Nonaktif' : 'Aktif'
                                      }.`
                                    );
                                  } catch (e: any) {
                                    showNotice('error', e?.message || 'Gagal mengubah status.');
                                  }
                                }}
                                className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 hover:brightness-95"
                                title={item.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                              >
                                <Power size={13} />
                              </button>
                              {access.atkRole === 'super_admin' && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 hover:brightness-95"
                                  title="Hapus Terkendali (Super Admin)"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: INPUT & RIWAYAT PEMBELIAN ATK                                 */}
      {/* ==================================================================== */}
      {activeTab === 'purchases' && (
        <SectionCard
          title="Transaksi Pembelian ATK"
          subtitle="Riwayat pengadaan multi-item, bukti nota/invoice, dan sinkronisasi otomatis ke stok & anggaran"
          icon={ShoppingCart}
          action={
            access.canApproveTransactions && (
              <button
                type="button"
                onClick={() => setShowPurchaseModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
              >
                <Plus size={14} /> Input Pembelian ATK
              </button>
            )
          }
        >
          <div className="flex flex-wrap gap-3 mb-5">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={purchaseSearch}
                onChange={(e) => setPurchaseSearch(e.target.value)}
                placeholder="Cari no. transaksi, nota/invoice, toko, nama ATK..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <select
              value={access.assignedUnit || purchaseUnit}
              disabled={Boolean(access.assignedUnit)}
              onChange={(e) => setPurchaseUnit(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-65"
            >
              <option value="Semua">Semua Unit Kerja</option>
              {ATK_UNIT_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Unit Kerja</th>
                  <th className="px-4 py-3">Penyedia &amp; Nota</th>
                  <th className="px-4 py-3">PRK / Sumber Anggaran</th>
                  <th className="px-4 py-3 text-right">Item</th>
                  <th className="px-4 py-3 text-right">Total Biaya</th>
                  <th className="px-4 py-3">Nota</th>
                  <th className="px-4 py-3 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPurchases.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                      Belum ada transaksi pembelian ATK tercatat.
                    </td>
                  </tr>
                ) : (
                  filteredPurchases.map((p) => (
                    <tr key={p.id} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                      <td className="px-4 py-3 font-mono font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                        {p.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3 tabular-nums whitespace-nowrap">{p.tanggalPembelian}</td>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">{p.unitKerja}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#173B65] dark:text-slate-100">{p.namaToko}</p>
                        <p className="text-[11px] font-mono text-slate-400">Nota: {p.nomorNota}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{p.sumberAnggaran}</p>
                        {p.nomorPrkCoa && <p className="text-[11px] text-slate-400">{p.nomorPrkCoa}</p>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {p.items.length} jenis ({p.totalItemQty} qty)
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-[#173B65] dark:text-[#F9D423] tabular-nums whitespace-nowrap">
                        {formatRupiah(p.totalBiaya)}
                      </td>
                      <td className="px-4 py-3">
                        {p.dokumenBukti ? (
                          <StoredFileLink
                            url={p.dokumenBukti.url}
                            fileName={p.dokumenBukti.name}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0072BC] hover:underline"
                          >
                            <FileText size={13} /> Nota
                          </StoredFileLink>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailPurchase(p)}
                          className="px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold"
                        >
                          Rincian
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: PEMAKAIAN / PENGAMBILAN ATK                                   */}
      {/* ==================================================================== */}
      {activeTab === 'usages' && (
        <div className="space-y-5">
          {pendingUsages.length > 0 && access.canApproveTransactions && (
            <SectionCard
              title={`Antrean Pengajuan Pengambilan ATK Pegawai (${pendingUsages.length})`}
              subtitle="Pengajuan dari Portal Pegawai menunggu persetujuan Admin Pengelola ATK"
              icon={AlertTriangle}
            >
              <div className="space-y-2.5">
                {pendingUsages.map((u) => (
                  <div
                    key={u.id}
                    className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-extrabold text-[#173B65] dark:text-white">
                        {u.namaPegawai} ({u.nip}) · {u.bidang}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                        Meminta <span className="font-bold">{u.jumlah} {u.satuan} {u.namaAtk}</span> ({u.unitKerja}) · {u.keperluan}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={processingUsageId === u.id}
                        onClick={async () => {
                          setProcessingUsageId(u.id!);
                          try {
                            await approveOrRejectUsage(u, 'Selesai');
                            showNotice('success', `Pengambilan ${u.namaAtk} oleh ${u.namaPegawai} disetujui.`);
                          } catch (e: any) {
                            showNotice('error', e?.message || 'Gagal menyetujui pengajuan.');
                          } finally {
                            setProcessingUsageId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {processingUsageId === u.id ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={12} />
                        )}
                        Setujui &amp; Potong Stok
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectUsageTarget(u);
                          setRejectUsageReason('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-600 font-bold hover:bg-red-100"
                      >
                        <XCircle size={12} /> Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          <SectionCard
            title="Riwayat Pemakaian & Pengambilan ATK"
            subtitle="Pencatatan pengambilan ATK terintegrasi Data Pegawai SIMAP beserta cetak Bukti Pengambilan"
            icon={ClipboardCheck}
            action={
              access.canApproveTransactions && (
                <button
                  type="button"
                  onClick={() => setShowUsageModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap"
                >
                  <Plus size={14} /> Input Pengambilan ATK
                </button>
              )
            }
          >
            <div className="flex flex-wrap gap-3 mb-5">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={usageSearch}
                  onChange={(e) => setUsageSearch(e.target.value)}
                  placeholder="Cari no. transaksi, nama ATK, pegawai, NIP, bidang..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <select
                value={access.assignedUnit || usageUnit}
                disabled={Boolean(access.assignedUnit)}
                onChange={(e) => setUsageUnit(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-65"
              >
                <option value="Semua">Semua Unit Kerja</option>
                {ATK_UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">No. Transaksi</th>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Unit Kerja</th>
                    <th className="px-4 py-3">Nama ATK</th>
                    <th className="px-4 py-3 text-right">Jumlah</th>
                    <th className="px-4 py-3 text-right">Sisa Stok</th>
                    <th className="px-4 py-3">Pegawai Pengambil</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredUsages.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        Belum ada riwayat pemakaian / pengambilan ATK.
                      </td>
                    </tr>
                  ) : (
                    filteredUsages.map((u) => (
                      <tr key={u.id} className="hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10">
                        <td className="px-4 py-3 font-mono font-bold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                          {u.nomorTransaksi}
                        </td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap">{u.tanggalPengambilan}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{u.unitKerja}</td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#173B65] dark:text-slate-100">{u.namaAtk}</p>
                          <p className="text-[11px] text-slate-400 truncate max-w-xs">{u.keperluan}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold tabular-nums">
                          {u.jumlah} {u.satuan}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                          {u.stokSesudah} {u.satuan}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#173B65] dark:text-slate-100">{u.namaPegawai}</p>
                          <p className="text-[11px] text-slate-400">
                            {u.nip} · {u.bidang}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded text-[10px] font-bold',
                              u.status === 'Selesai'
                                ? 'bg-emerald-50 text-emerald-700'
                                : u.status === 'Ditolak'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-700'
                            )}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setReceiptUsage(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold hover:brightness-95"
                          >
                            <Receipt size={12} /> Bukti
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* TABS 5 - 9 */}
      {activeTab === 'reports' && <AtkReportsView usages={usages} access={access} />}
      {activeTab === 'budget' && (
        <AtkBudgetView
          budgets={budgets}
          purchases={purchases}
          access={access}
          onSaveBudget={saveBudget}
        />
      )}
      {activeTab === 'transfers' && (
        <AtkTransfersView
          items={items}
          transfers={transfers}
          access={access}
          onSubmitTransfer={submitTransfer}
          onConfirmOrReject={confirmOrRejectTransfer}
        />
      )}
      {activeTab === 'opname' && (
        <AtkOpnameView
          items={items}
          opnames={opnames}
          access={access}
          onSubmitOpname={submitOpname}
          onApproveOrReject={approveOrRejectOpname}
        />
      )}
      {activeTab === 'ledger' && <AtkLedgerView ledger={ledger} items={items} access={access} />}

      {/* ==================================================================== */}
      {/* MODALS                                                               */}
      {/* ==================================================================== */}
      <AtkCategoryModal
        open={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        categories={categories}
        onSeedDefaults={seedDefaultCategories}
        onSaveCategory={saveCategory}
      />

      <AtkMasterFormModal
        open={showMasterModal}
        onClose={() => setShowMasterModal(false)}
        existing={editingMasterItem}
        items={items}
        categoryOptions={activeCategoryNames}
        lockedUnit={access.assignedUnit}
        onSave={async (input, existing) => {
          const id = await saveItem(input, existing);
          showNotice(
            'success',
            existing
              ? `Master ATK "${input.namaAtk}" berhasil diperbarui.`
              : `Master ATK "${input.namaAtk}" berhasil ditambahkan.`
          );
          return id;
        }}
      />

      <AtkExcelImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        defaultUnit={access.assignedUnit || 'UP Kapuas'}
        onImport={importItemsFromExcel}
      />

      <AtkPurchaseFormModal
        open={showPurchaseModal}
        onClose={() => setShowPurchaseModal(false)}
        items={items}
        lockedUnit={access.assignedUnit}
        onSubmitPurchase={async (input) => {
          const created = await submitPurchase(input);
          showNotice(
            'success',
            `Pembelian ${created.nomorTransaksi} (${formatRupiah(created.totalBiaya)}) berhasil disimpan & stok bertambah.`
          );
          return created;
        }}
      />

      <AtkUsageFormModal
        open={showUsageModal}
        onClose={() => setShowUsageModal(false)}
        items={items}
        employees={employees}
        lockedUnit={access.assignedUnit}
        onSubmitUsage={submitUsage}
        onSuccessReceipt={(u) => {
          showNotice(
            'success',
            `Pengambilan ${u.jumlah} ${u.satuan} ${u.namaAtk} tercatat. Sisa stok: ${u.stokSesudah} ${u.satuan}.`
          );
          setReceiptUsage(u);
        }}
      />

      <AtkUsageReceiptModal usage={receiptUsage} onClose={() => setReceiptUsage(null)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Master Data ATK?"
        description={
          deleteTarget
            ? `Anda akan menghapus "${deleteTarget.namaAtk}" (${deleteTarget.kodeAtk}). Penghapusan hanya diizinkan apabila item belum pernah memiliki riwayat transaksi.`
            : ''
        }
        confirmLabel="Ya, Hapus Permanen"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await deleteItemControlled(deleteTarget);
            showNotice('success', `Item "${deleteTarget.namaAtk}" dihapus.`);
            setDeleteTarget(null);
          } catch (e: any) {
            showNotice('error', e?.message || 'Gagal menghapus item ATK.');
            setDeleteTarget(null);
          } finally {
            setDeleting(false);
          }
        }}
      />

      {/* Purchase Detail Modal */}
      {detailPurchase && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDetailPurchase(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
              <div>
                <h3 className="text-sm font-extrabold">{detailPurchase.nomorTransaksi}</h3>
                <p className="text-[11px] text-white/75">
                  {detailPurchase.unitKerja} · {detailPurchase.tanggalPembelian}
                </p>
              </div>
              <button type="button" onClick={() => setDetailPurchase(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-[#F4F8FB] dark:bg-[#0B172A] p-4 rounded-xl">
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Penyedia / Toko</p>
                  <p className="font-bold text-[#173B65] dark:text-white">{detailPurchase.namaToko}</p>
                  <p className="font-mono text-[11px] text-slate-500">Nota: {detailPurchase.nomorNota}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Sumber Anggaran</p>
                  <p className="font-bold text-[#173B65] dark:text-white">{detailPurchase.sumberAnggaran}</p>
                  {detailPurchase.nomorPrkCoa && (
                    <p className="text-[11px] text-slate-500">PRK/COA: {detailPurchase.nomorPrkCoa}</p>
                  )}
                </div>
              </div>
              <table className="w-full text-left border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Nama ATK</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Harga Satuan</th>
                    <th className="px-3 py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {detailPurchase.items.map((li, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-bold">{li.namaAtk}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {li.jumlah} {li.satuan}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(li.hargaSatuan)}</td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">{formatRupiah(li.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex items-center justify-between pt-2">
                <span className="font-bold text-slate-500">Petugas: {detailPurchase.createdByName}</span>
                <span className="text-base font-extrabold text-[#0072BC] dark:text-[#F9D423] tabular-nums">
                  Total: {formatRupiah(detailPurchase.totalBiaya)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Employee Usage Modal */}
      {rejectUsageTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRejectUsageTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs"
          >
            <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white">
              Tolak Pengajuan {rejectUsageTarget.nomorTransaksi}
            </h4>
            <textarea
              rows={3}
              required
              value={rejectUsageReason}
              onChange={(e) => setRejectUsageReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan pengambilan ATK..."
              className="w-full p-3 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectUsageTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!rejectUsageReason.trim() || processingUsageId === rejectUsageTarget.id}
                onClick={async () => {
                  setProcessingUsageId(rejectUsageTarget.id!);
                  try {
                    await approveOrRejectUsage(rejectUsageTarget, 'Ditolak', rejectUsageReason);
                    setRejectUsageTarget(null);
                    showNotice('success', 'Pengajuan pengambilan ATK ditolak.');
                  } finally {
                    setProcessingUsageId(null);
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

      {/* WhatsApp Critical Stock Alert Modal */}
      {showWaModal && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowWaModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-gradient-to-r from-emerald-700 to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
              <div className="flex items-center gap-2">
                <MessageSquare size={18} className="text-[#F9D423]" />
                <div>
                  <h3 className="text-sm font-extrabold">Notifikasi WhatsApp Stok Kritis ATK</h3>
                  <p className="text-[11px] text-white/75">
                    Pengirim Resmi SIMAP: {SIMAP_WHATSAPP_NUMBER_LOCAL}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setShowWaModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSendWaStockAlert} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">
                    Nama Pengelola / PIC ATK *
                  </label>
                  <input
                    type="text"
                    required
                    value={waPicName}
                    onChange={(e) => setWaPicName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">
                    No. WhatsApp Penerima *
                  </label>
                  <input
                    type="tel"
                    required
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-500">
                  Pratinjau Pesan Peringatan Stok ({criticalItemsForWa.length} Item)
                </label>
                <pre className="p-3 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 text-[11px] whitespace-pre-wrap max-h-48 overflow-y-auto font-sans">
                  {waAlertPreviewText}
                </pre>
              </div>

              {waResultMsg && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-amber-800 dark:text-amber-300 font-semibold">
                  {waResultMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {waPhone.trim() && (
                  <a
                    href={toWaMeLink(waPhone, waAlertPreviewText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    <ExternalLink size={13} /> Kirim via WhatsApp Web
                  </a>
                )}
                <button
                  type="submit"
                  disabled={waSending || !waPhone.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white font-bold disabled:opacity-50"
                >
                  {waSending && <Loader2 size={13} className="animate-spin" />}
                  Kirim via Gateway SIMAP
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AtkManagement;
