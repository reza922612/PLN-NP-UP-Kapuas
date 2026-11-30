import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ArrowLeftRight,
  ClipboardList,
  Loader2,
  AlertTriangle,
  History,
  ShoppingBag,
} from 'lucide-react';
import { ATK_UNIT_OPTIONS, formatRupiah } from '../../data/atkConstants';
import {
  AtkBudget,
  AtkItem,
  AtkPurchase,
  AtkUnitWork,
} from '../../types';
import { SubmitAtkOpnameInput, SubmitAtkTransferInput } from '../../hooks/useAtk';
import { StoredFileLink } from '../common/StoredFileUI';
import { cn } from '../../lib/utils';

/* -------------------------------------------------------------------------- */
/* 1. Mutasi Stok Antarunit Modal                                             */
/* -------------------------------------------------------------------------- */
interface AtkTransferModalProps {
  open: boolean;
  onClose: () => void;
  items: AtkItem[];
  lockedUnit?: AtkUnitWork | null;
  defaultUnit?: AtkUnitWork;
  defaultStaffName?: string;
  onSubmitTransfer: (input: SubmitAtkTransferInput) => Promise<any>;
}

export const AtkTransferModal: React.FC<AtkTransferModalProps> = ({
  open,
  onClose,
  items,
  lockedUnit,
  defaultUnit = 'UP Kapuas',
  defaultStaffName = '',
  onSubmitTransfer,
}) => {
  const [unitAsal, setUnitAsal] = useState<AtkUnitWork>(lockedUnit || defaultUnit);
  const [unitTujuan, setUnitTujuan] = useState<AtkUnitWork>('ULPLTD Sei Raya');
  const [itemIdAsal, setItemIdAsal] = useState('');
  const [jumlah, setJumlah] = useState(1);
  const [tanggalTransfer, setTanggalTransfer] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [penanggungJawab, setPenanggungJawab] = useState(defaultStaffName);
  const [keterangan, setKeterangan] = useState('');
  const [buktiFile, setBuktiFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const sourceItems = useMemo(
    () =>
      items.filter(
        (i) => i.unitKerja === unitAsal && i.status === 'Aktif' && i.currentStock > 0
      ),
    [items, unitAsal]
  );

  const selectedSource = useMemo(
    () => sourceItems.find((i) => i.id === itemIdAsal),
    [sourceItems, itemIdAsal]
  );

  useEffect(() => {
    if (!open) return;
    const src = lockedUnit || defaultUnit;
    setUnitAsal(src);
    const firstDest = ATK_UNIT_OPTIONS.find((u) => u !== src) || 'ULPLTD Sei Raya';
    setUnitTujuan(firstDest);
    const avail = items.filter(
      (i) => i.unitKerja === src && i.status === 'Aktif' && i.currentStock > 0
    );
    setItemIdAsal(avail[0]?.id || '');
    setJumlah(1);
    setTanggalTransfer(new Date().toISOString().slice(0, 10));
    setPenanggungJawab(defaultStaffName);
    setKeterangan('');
    setBuktiFile(null);
    setErr(null);
  }, [open, lockedUnit, defaultUnit, defaultStaffName, items]);

  if (!open) return null;

  const handleUnitAsalChange = (u: AtkUnitWork) => {
    setUnitAsal(u);
    if (unitTujuan === u) {
      setUnitTujuan(ATK_UNIT_OPTIONS.find((x) => x !== u) || 'UP Kapuas');
    }
    const avail = items.filter(
      (i) => i.unitKerja === u && i.status === 'Aktif' && i.currentStock > 0
    );
    setItemIdAsal(avail[0]?.id || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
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
      onClose();
    } catch (error: any) {
      setErr(error?.message || 'Gagal mengajukan mutasi stok antarunit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Mutasi Stok ATK Antarunit</h3>
              <p className="text-[11px] text-white/75">
                Stok unit asal berkurang &amp; unit tujuan bertambah otomatis setelah konfirmasi penerimaan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {err && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-300">
              {err}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Unit Asal *
              </label>
              <select
                value={unitAsal}
                disabled={Boolean(lockedUnit)}
                onChange={(e) => handleUnitAsalChange(e.target.value as AtkUnitWork)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 disabled:opacity-65"
              >
                {ATK_UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Unit Tujuan *
              </label>
              <select
                value={unitTujuan}
                onChange={(e) => setUnitTujuan(e.target.value as AtkUnitWork)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {ATK_UNIT_OPTIONS.filter((u) => u !== unitAsal).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                ATK Yang Dipindahkan *
              </label>
              <select
                required
                value={itemIdAsal}
                onChange={(e) => setItemIdAsal(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                <option value="">-- Pilih ATK Unit Asal --</option>
                {sourceItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.kodeAtk} · {i.namaAtk} — Tersedia: {i.currentStock} {i.satuan}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Jumlah Transfer ({selectedSource?.satuan || 'Satuan'}) *
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, selectedSource?.currentStock || 1)}
                required
                value={jumlah}
                onChange={(e) => setJumlah(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Tanggal Transfer *
              </label>
              <input
                type="date"
                required
                value={tanggalTransfer}
                onChange={(e) => setTanggalTransfer(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Penanggung Jawab Serah Terima *
              </label>
              <input
                type="text"
                required
                value={penanggungJawab}
                onChange={(e) => setPenanggungJawab(e.target.value)}
                placeholder="Nama petugas pembawa / pengirim"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Upload Bukti Serah Terima (Opsional)
              </label>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setBuktiFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#EAF6FC] file:text-[#0072BC]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Keterangan Mutasi *
              </label>
              <textarea
                rows={2}
                required
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Alasan pemindahan stok ke unit tujuan..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !selectedSource}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Kirim Pengajuan Mutasi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Stock Opname & Penyesuaian Stok Modal                                   */
/* -------------------------------------------------------------------------- */
interface AtkOpnameModalProps {
  open: boolean;
  onClose: () => void;
  items: AtkItem[];
  lockedUnit?: AtkUnitWork | null;
  defaultUnit?: AtkUnitWork;
  defaultInspectorName?: string;
  onSubmitOpname: (input: SubmitAtkOpnameInput) => Promise<any>;
}

export const AtkOpnameModal: React.FC<AtkOpnameModalProps> = ({
  open,
  onClose,
  items,
  lockedUnit,
  defaultUnit = 'UP Kapuas',
  defaultInspectorName = '',
  onSubmitOpname,
}) => {
  const [unitKerja, setUnitKerja] = useState<AtkUnitWork>(lockedUnit || defaultUnit);
  const [tanggalOpname, setTanggalOpname] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [itemId, setItemId] = useState('');
  const [stokFisik, setStokFisik] = useState(0);
  const [petugasPemeriksa, setPetugasPemeriksa] = useState(defaultInspectorName);
  const [keterangan, setKeterangan] = useState('');
  const [alasanPenyesuaian, setAlasanPenyesuaian] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const unitItems = useMemo(
    () => items.filter((i) => i.unitKerja === unitKerja && i.status === 'Aktif'),
    [items, unitKerja]
  );

  const selectedItem = useMemo(
    () => unitItems.find((i) => i.id === itemId),
    [unitItems, itemId]
  );

  useEffect(() => {
    if (!open) return;
    const u = lockedUnit || defaultUnit;
    setUnitKerja(u);
    const avail = items.filter((i) => i.unitKerja === u && i.status === 'Aktif');
    setItemId(avail[0]?.id || '');
    setStokFisik(avail[0]?.currentStock ?? 0);
    setTanggalOpname(new Date().toISOString().slice(0, 10));
    setPetugasPemeriksa(defaultInspectorName);
    setKeterangan('');
    setAlasanPenyesuaian('');
    setErr(null);
  }, [open, lockedUnit, defaultUnit, defaultInspectorName, items]);

  if (!open) return null;

  const stokSistem = selectedItem ? Number(selectedItem.currentStock || 0) : 0;
  const selisih = stokFisik - stokSistem;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await onSubmitOpname({
        unitKerja,
        tanggalOpname,
        itemId,
        stokFisik,
        petugasPemeriksa,
        keterangan,
        alasanPenyesuaian: selisih !== 0 ? alasanPenyesuaian : undefined,
      });
      onClose();
    } catch (error: any) {
      setErr(error?.message || 'Gagal mencatat Stock Opname.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2.5">
            <ClipboardList size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Input Stock Opname &amp; Penyesuaian</h3>
              <p className="text-[11px] text-white/75">
                Jika terdapat selisih stok sistem vs fisik, penyesuaian memerlukan persetujuan Admin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {err && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-300">
              {err}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Unit Kerja *
              </label>
              <select
                value={unitKerja}
                disabled={Boolean(lockedUnit)}
                onChange={(e) => {
                  const u = e.target.value as AtkUnitWork;
                  setUnitKerja(u);
                  const avail = items.filter((i) => i.unitKerja === u && i.status === 'Aktif');
                  setItemId(avail[0]?.id || '');
                  setStokFisik(avail[0]?.currentStock ?? 0);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 disabled:opacity-65"
              >
                {ATK_UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Tanggal Stock Opname *
              </label>
              <input
                type="date"
                required
                value={tanggalOpname}
                onChange={(e) => setTanggalOpname(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Nama ATK *
              </label>
              <select
                required
                value={itemId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setItemId(nextId);
                  const found = unitItems.find((i) => i.id === nextId);
                  if (found) setStokFisik(found.currentStock);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                <option value="">-- Pilih ATK --</option>
                {unitItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.kodeAtk} · {i.namaAtk} ({i.satuan})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Stok Sistem (Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={selectedItem ? `${stokSistem} ${selectedItem.satuan}` : '-'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Stok Fisik Hasil Hitung *
              </label>
              <input
                type="number"
                min={0}
                required
                value={stokFisik}
                onChange={(e) => setStokFisik(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F8FB] dark:bg-[#0B172A] flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Selisih Otomatis (Fisik − Sistem)
              </span>
              <span
                className={cn(
                  'text-sm font-extrabold tabular-nums',
                  selisih === 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : selisih > 0
                    ? 'text-[#0072BC] dark:text-[#72C8F1]'
                    : 'text-red-600 dark:text-red-400'
                )}
              >
                {selisih > 0 ? `+${selisih}` : selisih} {selectedItem?.satuan || ''}
              </span>
            </div>

            {selisih !== 0 && (
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Alasan Penyesuaian Stok (Wajib karena terdapat selisih) *
                </label>
                <input
                  type="text"
                  required
                  value={alasanPenyesuaian}
                  onChange={(e) => setAlasanPenyesuaian(e.target.value)}
                  placeholder="Misal: Selisih hitung fisik / barang rusak / pemakaian belum tercatat"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Petugas Pemeriksa *
              </label>
              <input
                type="text"
                required
                value={petugasPemeriksa}
                onChange={(e) => setPetugasPemeriksa(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Keterangan Pemeriksaan
              </label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan opname triwulan / bulanan"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !selectedItem}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {selisih === 0 ? 'Simpan Stock Opname (Sesuai)' : 'Ajukan Penyesuaian Stok'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Rejection Reason Modal (No window.prompt)                               */
/* -------------------------------------------------------------------------- */
export const AtkRejectionModal: React.FC<{
  open: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}> = ({ open, title, subtitle, onClose, onConfirm }) => {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setErr(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErr('Alasan penolakan wajib diisi.');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (error: any) {
      setErr(error?.message || 'Gagal memproses penolakan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <AlertTriangle size={19} />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white">{title}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {err && (
            <p className="text-xs font-bold text-red-600 bg-red-50 p-2.5 rounded-lg">{err}</p>
          )}
          <textarea
            rows={3}
            required
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Tuliskan alasan penolakan secara jelas..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Tolak Transaksi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Purchase Invoice Detail Modal                                           */
/* -------------------------------------------------------------------------- */
export const AtkPurchaseDetailModal: React.FC<{
  purchase: AtkPurchase | null;
  onClose: () => void;
}> = ({ purchase, onClose }) => {
  if (!purchase) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2">
            <ShoppingBag size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Detail Transaksi Pembelian ATK</h3>
              <p className="text-[11px] font-mono text-white/80">{purchase.nomorTransaksi}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Unit Kerja</p>
              <p className="font-bold text-[#173B65] dark:text-slate-100">{purchase.unitKerja}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Tanggal</p>
              <p className="font-bold text-[#173B65] dark:text-slate-100">{purchase.tanggalPembelian}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Nomor Nota</p>
              <p className="font-mono font-bold text-[#0072BC] dark:text-[#72C8F1]">{purchase.nomorNota}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Toko / Penyedia</p>
              <p className="font-bold text-[#173B65] dark:text-slate-100">{purchase.namaToko}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Sumber Anggaran</p>
              <p className="font-semibold text-[#173B65] dark:text-slate-100">{purchase.sumberAnggaran}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">PRK / COA</p>
              <p className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                {purchase.nomorPrkCoa || '-'}
              </p>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 uppercase font-bold">
                <tr>
                  <th className="px-4 py-2.5">Kode &amp; Nama ATK</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Harga Satuan</th>
                  <th className="px-4 py-2.5 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {purchase.items.map((li, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5">
                      <p className="font-bold text-[#173B65] dark:text-slate-100">{li.namaAtk}</p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {li.kodeAtk} · {li.kategoriAtk}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-bold">
                      {li.jumlah} {li.satuan}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatRupiah(li.hargaSatuan)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      {formatRupiah(li.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#EAF6FC]/60 dark:bg-[#0072BC]/15 font-extrabold">
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-right text-[#173B65] dark:text-slate-100">
                    TOTAL BIAYA PEMBELIAN
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sm text-[#0072BC] dark:text-[#F9D423]">
                    {formatRupiah(purchase.totalBiaya)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              Dicatat oleh <span className="font-bold">{purchase.createdByName}</span>
              {purchase.keterangan ? ` · ${purchase.keterangan}` : ''}
            </p>
            {purchase.dokumenBukti?.url && (
              <StoredFileLink
                url={purchase.dokumenBukti.url}
                fileName={purchase.dokumenBukti.name}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-bold hover:brightness-95"
              >
                Lihat Nota / Bukti ({purchase.dokumenBukti.name})
              </StoredFileLink>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Budget Audit Trail Modal                                                */
/* -------------------------------------------------------------------------- */
export const AtkBudgetAuditModal: React.FC<{
  budget: AtkBudget | null;
  onClose: () => void;
}> = ({ budget, onClose }) => {
  if (!budget) return null;
  const entries = [...(budget.auditTrail || [])].reverse();
  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2">
            <History size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Riwayat Perubahan Pagu Anggaran</h3>
              <p className="text-[11px] text-white/75">
                {budget.unitKerja} · Tahun {budget.tahun}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3">
          {entries.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Belum ada catatan perubahan pagu.
            </p>
          ) : (
            entries.map((e, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#173B65] dark:text-slate-100">
                    {e.updatedByName}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {new Date(e.updatedAt).toLocaleString('id-ID')}
                  </span>
                </div>
                <p className="font-bold tabular-nums text-[#0072BC] dark:text-[#72C8F1]">
                  {formatRupiah(e.previousPagu)} → {formatRupiah(e.newPagu)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{e.reason}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
