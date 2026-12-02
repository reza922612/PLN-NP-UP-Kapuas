import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Loader2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Printer,
  Download,
  Tag,
  Package,
  ShoppingCart,
  ClipboardCheck,
  Wallet,
} from 'lucide-react';
import {
  ATK_SATUAN_OPTIONS,
  ATK_SUMBER_ANGGARAN_OPTIONS,
  ATK_UNIT_OPTIONS,
  formatRupiah,
  generateNextAtkCode,
  normalizeAtkUnit,
} from '../../data/atkConstants';
import {
  AtkCategory,
  AtkItem,
  AtkItemStatus,
  AtkUnitWork,
  AtkUsage,
  Employee,
} from '../../types';
import {
  SaveAtkBudgetInput,
  SaveAtkItemInput,
  SubmitAtkPurchaseInput,
  SubmitAtkUsageInput,
} from '../../hooks/useAtk';
import {
  downloadAtkMasterTemplateExcel,
  downloadUsageReceiptPdf,
  parseAtkMasterExcelFile,
  ParsedAtkExcelRow,
} from './atkExport';
import { cn } from '../../lib/utils';

/* -------------------------------------------------------------------------- */
/* 1. Dynamic Category Management Modal                                       */
/* -------------------------------------------------------------------------- */
interface AtkCategoryModalProps {
  open: boolean;
  onClose: () => void;
  categories: AtkCategory[];
  onSeedDefaults: () => Promise<void>;
  onSaveCategory: (
    input: { name: string; description?: string; isActive?: boolean },
    existing?: AtkCategory
  ) => Promise<void>;
}

export const AtkCategoryModal: React.FC<AtkCategoryModalProps> = ({
  open,
  onClose,
  categories,
  onSeedDefaults,
  onSaveCategory,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editing, setEditing] = useState<AtkCategory | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
      setEditing(undefined);
      setErr(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await onSaveCategory({ name, description, isActive: editing?.isActive ?? true }, editing);
      setName('');
      setDescription('');
      setEditing(undefined);
    } catch (error: any) {
      setErr(error?.message || 'Gagal menyimpan kategori ATK.');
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
        className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2.5">
            <Tag size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Kelola Kategori ATK</h3>
              <p className="text-[11px] text-white/75">
                Tambah, edit, atau aktif/nonaktifkan kategori standar SIMAP UP Kapuas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {err && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-300">
              {err}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                {editing ? `Edit Kategori: ${editing.name}` : 'Tambah Kategori Baru'}
              </p>
              {categories.length === 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onSeedDefaults();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                >
                  Isi 8 Kategori Standar
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama kategori (misal: Kertas dan Amplop)"
                className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Keterangan singkat (opsional)"
                className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              {editing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(undefined);
                    setName('');
                    setDescription('');
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  Batal Edit
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                {editing ? 'Simpan Perubahan' : 'Tambah Kategori'}
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {categories.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400 font-medium">
                Belum ada kategori di database. Klik &ldquo;Isi 8 Kategori Standar&rdquo; atau tambahkan manual di atas.
              </p>
            ) : (
              categories.map((cat) => (
                <div
                  key={cat.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-[#0E1A2E]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {cat.name}
                    </p>
                    {cat.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {cat.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(cat);
                        setName(cat.name);
                        setDescription(cat.description || '');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold hover:brightness-95"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveCategory(
                          { name: cat.name, description: cat.description || '', isActive: !cat.isActive },
                          cat
                        )
                      }
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors',
                        cat.isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      )}
                    >
                      {cat.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Master Data ATK Add/Edit Modal                                          */
/* -------------------------------------------------------------------------- */
interface AtkMasterFormModalProps {
  open: boolean;
  onClose: () => void;
  existing?: AtkItem;
  items: AtkItem[];
  categoryOptions: string[];
  lockedUnit?: AtkUnitWork | null;
  defaultUnit?: AtkUnitWork;
  onSave: (input: SaveAtkItemInput, existing?: AtkItem) => Promise<string>;
}

export const AtkMasterFormModal: React.FC<AtkMasterFormModalProps> = ({
  open,
  onClose,
  existing,
  items,
  categoryOptions,
  lockedUnit,
  defaultUnit = 'UP Kapuas',
  onSave,
}) => {
  const [unitKerja, setUnitKerja] = useState<AtkUnitWork>(lockedUnit || defaultUnit);
  const [namaAtk, setNamaAtk] = useState('');
  const [kategoriAtk, setKategoriAtk] = useState(categoryOptions[0] || 'Kertas dan Amplop');
  const [spesifikasi, setSpesifikasi] = useState('');
  const [satuan, setSatuan] = useState('Pcs');
  const [stokAwal, setStokAwal] = useState(0);
  const [stokMinimum, setStokMinimum] = useState(5);
  const [hargaSatuanTerakhir, setHargaSatuanTerakhir] = useState(0);
  const [lokasiPenyimpanan, setLokasiPenyimpanan] = useState('Gudang ATK Unit');
  const [status, setStatus] = useState<AtkItemStatus>('Aktif');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (existing) {
      setUnitKerja(existing.unitKerja);
      setNamaAtk(existing.namaAtk);
      setKategoriAtk(existing.kategoriAtk);
      setSpesifikasi(existing.spesifikasi || '');
      setSatuan(existing.satuan);
      setStokAwal(existing.stokAwal);
      setStokMinimum(existing.stokMinimum);
      setHargaSatuanTerakhir(existing.hargaSatuanTerakhir);
      setLokasiPenyimpanan(existing.lokasiPenyimpanan);
      setStatus(existing.status);
    } else {
      const targetUnit = lockedUnit || defaultUnit;
      setUnitKerja(targetUnit);
      setNamaAtk('');
      setKategoriAtk(categoryOptions[0] || 'Kertas dan Amplop');
      setSpesifikasi('');
      setSatuan('Pcs');
      setStokAwal(0);
      setStokMinimum(5);
      setHargaSatuanTerakhir(0);
      setLokasiPenyimpanan(`Gudang ATK ${targetUnit}`);
      setStatus('Aktif');
    }
  }, [open, existing, lockedUnit, defaultUnit, categoryOptions]);

  const previewKodeAtk = useMemo(() => {
    if (existing?.kodeAtk) return existing.kodeAtk;
    const unitCodes = items.filter((i) => i.unitKerja === unitKerja).map((i) => i.kodeAtk);
    return generateNextAtkCode(unitKerja, unitCodes);
  }, [existing, items, unitKerja]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await onSave(
        {
          unitKerja,
          kodeAtk: previewKodeAtk,
          namaAtk,
          kategoriAtk,
          spesifikasi,
          satuan,
          stokAwal,
          stokMinimum,
          hargaSatuanTerakhir,
          lokasiPenyimpanan,
          status,
        },
        existing
      );
      onClose();
    } catch (error: any) {
      setErr(error?.message || 'Gagal menyimpan Master ATK.');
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
            <Package size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">
                {existing ? 'Edit Master Data ATK' : 'Tambah Master Data ATK Baru'}
              </h3>
              <p className="text-[11px] text-white/75">
                Kode ATK otomatis: <span className="font-mono font-bold text-[#F9D423]">{previewKodeAtk}</span>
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
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Unit Kerja
              </label>
              <select
                value={unitKerja}
                disabled={Boolean(lockedUnit) || Boolean(existing)}
                onChange={(e) => setUnitKerja(e.target.value as AtkUnitWork)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 disabled:opacity-65 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                {ATK_UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Kode ATK (Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={previewKodeAtk}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-[#0072BC] dark:text-[#72C8F1]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Nama ATK *
              </label>
              <input
                type="text"
                required
                value={namaAtk}
                onChange={(e) => setNamaAtk(e.target.value)}
                placeholder="Contoh: Kertas HVS A4 80 Gram"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Kategori ATK *
              </label>
              <select
                value={kategoriAtk}
                onChange={(e) => setKategoriAtk(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Satuan *
              </label>
              <select
                required
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                {satuan && !ATK_SATUAN_OPTIONS.includes(satuan) && (
                  <option value={satuan}>{satuan}</option>
                )}
                {ATK_SATUAN_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Spesifikasi / Deskripsi
              </label>
              <input
                type="text"
                value={spesifikasi}
                onChange={(e) => setSpesifikasi(e.target.value)}
                placeholder="Merk, ukuran, warna, atau spesifikasi teknis"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            {!existing ? (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Stok Awal *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={stokAwal}
                  onChange={(e) => setStokAwal(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Stok Saat Ini (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={`${existing.currentStock} ${existing.satuan}`}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-slate-500"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Stok Minimum (Ambang Alarm) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={stokMinimum}
                onChange={(e) => setStokMinimum(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Harga Satuan Terakhir (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={hargaSatuanTerakhir}
                onChange={(e) =>
                  setHargaSatuanTerakhir(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Status Item
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AtkItemStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Lokasi Penyimpanan *
              </label>
              <input
                type="text"
                required
                value={lokasiPenyimpanan}
                onChange={(e) => setLokasiPenyimpanan(e.target.value)}
                placeholder="Contoh: Lemari Arsip Lt. 2 / Gudang ATK Sei Raya"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {existing ? 'Simpan Perubahan' : 'Simpan Master ATK'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Excel Bulk Import Modal                                                 */
/* -------------------------------------------------------------------------- */
interface AtkExcelImportModalProps {
  open: boolean;
  onClose: () => void;
  defaultUnit: AtkUnitWork;
  onImport: (rows: ParsedAtkExcelRow[]) => Promise<{
    inserted: number;
    skipped: number;
    errors: string[];
  }>;
}

export const AtkExcelImportModal: React.FC<AtkExcelImportModalProps> = ({
  open,
  onClose,
  defaultUnit,
  onImport,
}) => {
  const [rows, setRows] = useState<ParsedAtkExcelRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{
    inserted: number;
    skipped: number;
    errors: string[];
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setRows([]);
      setResult(null);
      setErr(null);
    }
  }, [open]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setResult(null);
    setParsing(true);
    try {
      const parsed = await parseAtkMasterExcelFile(file, defaultUnit);
      setRows(parsed);
      if (parsed.length === 0) {
        setErr('Tidak ditemukan baris ATK yang valid di file tersebut.');
      }
    } catch (error: any) {
      setErr(error?.message || 'Gagal membaca file Excel/CSV.');
    } finally {
      setParsing(false);
    }
  };

  const handleRunImport = async () => {
    if (!rows.length) return;
    setImporting(true);
    setErr(null);
    try {
      const res = await onImport(rows);
      setResult(res);
    } catch (error: any) {
      setErr(error?.message || 'Gagal mengimpor data ATK.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Impor Master Data ATK dari Excel</h3>
              <p className="text-[11px] text-white/75">
                Unggah file .xlsx / .xls / .csv sesuai template standar SIMAP UP Kapuas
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

        <div className="p-6 overflow-y-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/40">
            <div className="text-xs text-[#173B65] dark:text-slate-200">
              <p className="font-extrabold">Gunakan Template Resmi Master ATK</p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Unit yang valid: UP Kapuas, ULPLTD Sei Raya, ULPLTG/D Siantan, ULPLTD Ketapang, ULPLTD Sanggau dan Sintang.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadAtkMasterTemplateExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:border-[#0072BC] shrink-0 whitespace-nowrap"
            >
              <Download size={14} />
              Unduh Template Excel
            </button>
          </div>

          <label className="block cursor-pointer p-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0072BC] bg-[#F8FBFD] dark:bg-[#0B172A] text-center space-y-2 transition-colors">
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            {parsing ? (
              <Loader2 size={24} className="mx-auto animate-spin text-[#0072BC]" />
            ) : (
              <Upload size={24} className="mx-auto text-[#0072BC] dark:text-[#72C8F1]" />
            )}
            <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
              Klik untuk memilih file Excel (.xlsx / .xls / .csv)
            </p>
            <p className="text-[11px] text-slate-400">
              Otomatis menghasilkan Kode ATK dan mencatat Stok Awal ke Kartu Stok.
            </p>
          </label>

          {err && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-300">
              {err}
            </div>
          )}

          {result && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 size={16} />
                Impor Selesai: {result.inserted} ditambahkan, {result.skipped} dilewati.
              </div>
              {result.errors.length > 0 && (
                <ul className="list-disc pl-5 text-[11px] text-amber-700 dark:text-amber-300 space-y-0.5 max-h-28 overflow-y-auto">
                  {result.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {rows.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F4F8FB] dark:bg-[#0B172A] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-[#173B65] dark:text-slate-200">
                <span>Pratinjau Data Terbaca ({rows.length} baris)</span>
              </div>
              <div className="max-h-56 overflow-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 uppercase font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Unit Kerja</th>
                      <th className="px-3 py-2">Nama ATK</th>
                      <th className="px-3 py-2">Kategori</th>
                      <th className="px-3 py-2 text-right">Stok Awal</th>
                      <th className="px-3 py-2">Satuan</th>
                      <th className="px-3 py-2 text-right">Harga</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.slice(0, 50).map((r, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-semibold">{r.unitKerja}</td>
                        <td className="px-3 py-2 font-bold text-[#173B65] dark:text-slate-100">{r.namaAtk}</td>
                        <td className="px-3 py-2 text-slate-500">{r.kategoriAtk}</td>
                        <td className="px-3 py-2 text-right tabular-nums font-bold">{r.stokAwal}</td>
                        <td className="px-3 py-2">{r.satuan}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(r.hargaSatuanTerakhir)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={!rows.length || importing || Boolean(result)}
              onClick={handleRunImport}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {importing && <Loader2 size={14} className="animate-spin" />}
              Impor {rows.length} Item ke Master ATK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Multi-Item Input Pembelian ATK Modal                                    */
/* -------------------------------------------------------------------------- */
interface AtkPurchaseFormModalProps {
  open: boolean;
  onClose: () => void;
  items: AtkItem[];
  lockedUnit?: AtkUnitWork | null;
  defaultUnit?: AtkUnitWork;
  onSubmitPurchase: (input: SubmitAtkPurchaseInput) => Promise<any>;
}

export const AtkPurchaseFormModal: React.FC<AtkPurchaseFormModalProps> = ({
  open,
  onClose,
  items,
  lockedUnit,
  defaultUnit = 'UP Kapuas',
  onSubmitPurchase,
}) => {
  const [unitKerja, setUnitKerja] = useState<AtkUnitWork>(lockedUnit || defaultUnit);
  const [tanggalPembelian, setTanggalPembelian] = useState(() => new Date().toISOString().slice(0, 10));
  const [namaToko, setNamaToko] = useState('');
  const [nomorNota, setNomorNota] = useState('');
  const [nomorPrkCoa, setNomorPrkCoa] = useState('');
  const [sumberAnggaran, setSumberAnggaran] = useState(ATK_SUMBER_ANGGARAN_OPTIONS[0]);
  const [keterangan, setKeterangan] = useState('');
  const [notaFile, setNotaFile] = useState<File | null>(null);
  const [lineItems, setLineItems] = useState<Array<{ itemId: string; jumlah: number; hargaSatuan: number }>>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const unitActiveItems = useMemo(
    () => items.filter((i) => i.unitKerja === unitKerja && i.status === 'Aktif'),
    [items, unitKerja]
  );

  useEffect(() => {
    if (!open) return;
    const u = lockedUnit || defaultUnit;
    setUnitKerja(u);
    setTanggalPembelian(new Date().toISOString().slice(0, 10));
    setNamaToko('');
    setNomorNota('');
    setNomorPrkCoa('');
    setSumberAnggaran(ATK_SUMBER_ANGGARAN_OPTIONS[0]);
    setKeterangan('');
    setNotaFile(null);
    setErr(null);
    const avail = items.filter((i) => i.unitKerja === u && i.status === 'Aktif');
    setLineItems(
      avail.length > 0
        ? [{ itemId: avail[0].id!, jumlah: 1, hargaSatuan: avail[0].hargaSatuanTerakhir || 0 }]
        : [{ itemId: '', jumlah: 1, hargaSatuan: 0 }]
    );
  }, [open, lockedUnit, defaultUnit, items]);

  // Update default line items if unit switches
  const handleUnitChange = (nextUnit: AtkUnitWork) => {
    setUnitKerja(nextUnit);
    const avail = items.filter((i) => i.unitKerja === nextUnit && i.status === 'Aktif');
    setLineItems(
      avail.length > 0
        ? [{ itemId: avail[0].id!, jumlah: 1, hargaSatuan: avail[0].hargaSatuanTerakhir || 0 }]
        : [{ itemId: '', jumlah: 1, hargaSatuan: 0 }]
    );
  };

  const grandTotal = useMemo(
    () =>
      lineItems.reduce(
        (acc, li) => acc + Math.max(0, Number(li.jumlah) || 0) * Math.max(0, Number(li.hargaSatuan) || 0),
        0
      ),
    [lineItems]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await onSubmitPurchase({
        unitKerja,
        tanggalPembelian,
        namaToko,
        nomorNota,
        nomorPrkCoa,
        sumberAnggaran,
        keterangan,
        items: lineItems.filter((l) => l.itemId && l.jumlah > 0),
        notaFile,
      });
      onClose();
    } catch (error: any) {
      setErr(error?.message || 'Gagal mencatat transaksi pembelian ATK.');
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
        className="w-full max-w-4xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2.5">
            <ShoppingCart size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Input Pembelian ATK (Multi-Item)</h3>
              <p className="text-[11px] text-white/75">
                Stok unit, harga terakhir, kartu stok, dan realisasi anggaran otomatis diperbarui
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

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {err && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-600 dark:text-red-300">
              {err}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Unit Kerja *
              </label>
              <select
                value={unitKerja}
                disabled={Boolean(lockedUnit)}
                onChange={(e) => handleUnitChange(e.target.value as AtkUnitWork)}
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
                Tanggal Pembelian *
              </label>
              <input
                type="date"
                required
                value={tanggalPembelian}
                onChange={(e) => setTanggalPembelian(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Nomor Nota / Invoice *
              </label>
              <input
                type="text"
                required
                value={nomorNota}
                onChange={(e) => setNomorNota(e.target.value)}
                placeholder="Contoh: INV-2026-0412"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Nama Toko / Penyedia *
              </label>
              <input
                type="text"
                required
                value={namaToko}
                onChange={(e) => setNamaToko(e.target.value)}
                placeholder="Contoh: CV Mitra Kertas Pontianak"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Sumber Anggaran *
              </label>
              <select
                value={sumberAnggaran}
                onChange={(e) => setSumberAnggaran(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
              >
                {ATK_SUMBER_ANGGARAN_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Nomor PRK / COA (Opsional)
              </label>
              <input
                type="text"
                value={nomorPrkCoa}
                onChange={(e) => setNomorPrkCoa(e.target.value)}
                placeholder="Contoh: PRK-UPKS-ATK-2026"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
              />
            </div>
          </div>

          {/* Multi-item line builder */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-[#F4F8FB] dark:bg-[#0B172A] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                Daftar Jenis ATK Dibeli ({unitActiveItems.length} tersedia di {unitKerja})
              </span>
              <button
                type="button"
                disabled={unitActiveItems.length === 0}
                onClick={() =>
                  setLineItems((prev) => [
                    ...prev,
                    {
                      itemId: unitActiveItems[0]?.id || '',
                      jumlah: 1,
                      hargaSatuan: unitActiveItems[0]?.hargaSatuanTerakhir || 0,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-[11px] font-bold hover:bg-[#173B65] disabled:opacity-40 whitespace-nowrap"
              >
                <Plus size={13} /> Tambah Baris ATK
              </button>
            </div>

            {unitActiveItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-amber-600 dark:text-amber-400 font-semibold">
                Belum ada Master Data ATK berstatus Aktif untuk unit {unitKerja}. Tambahkan terlebih dahulu melalui menu Master Data ATK.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {lineItems.map((li, idx) => {
                  const selected = unitActiveItems.find((i) => i.id === li.itemId);
                  const subtotal =
                    Math.max(0, Number(li.jumlah) || 0) * Math.max(0, Number(li.hargaSatuan) || 0);
                  return (
                    <div
                      key={idx}
                      className="p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-white dark:bg-[#0E1A2E]"
                    >
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[10px] font-bold uppercase text-slate-400">
                          Nama ATK
                        </label>
                        <select
                          required
                          value={li.itemId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const found = unitActiveItems.find((i) => i.id === nextId);
                            setLineItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? {
                                      ...row,
                                      itemId: nextId,
                                      hargaSatuan: found?.hargaSatuanTerakhir ?? row.hargaSatuan,
                                    }
                                  : row
                              )
                            );
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                        >
                          <option value="">-- Pilih ATK --</option>
                          {unitActiveItems.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.kodeAtk} · {item.namaAtk} (Stok: {item.currentStock} {item.satuan})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[10px] font-bold uppercase text-slate-400">
                          Jumlah ({selected?.satuan || '-'})
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={li.jumlah}
                          onChange={(e) => {
                            const qty = Math.max(1, Number(e.target.value) || 1);
                            setLineItems((prev) =>
                              prev.map((row, rIdx) => (rIdx === idx ? { ...row, jumlah: qty } : row))
                            );
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-[#173B65] dark:text-slate-100"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[10px] font-bold uppercase text-slate-400">
                          Harga Satuan (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={li.hargaSatuan}
                          onChange={(e) => {
                            const price = Math.max(0, Number(e.target.value) || 0);
                            setLineItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx ? { ...row, hargaSatuan: price } : row
                              )
                            );
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-[#173B65] dark:text-slate-100"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[10px] font-bold uppercase text-slate-400">
                          Subtotal
                        </label>
                        <p className="px-2 py-2 text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums truncate">
                          {formatRupiah(subtotal)}
                        </p>
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={lineItems.length <= 1}
                          onClick={() =>
                            setLineItems((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                          }
                          className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-30"
                          title="Hapus baris"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="px-4 py-3 bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Total Nilai Pembelian Transaksi Ini
              </span>
              <span className="text-base font-extrabold text-[#173B65] dark:text-[#F9D423] tabular-nums">
                {formatRupiah(grandTotal)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Upload Nota Pembelian / Bukti Transaksi
              </label>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setNotaFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#EAF6FC] file:text-[#0072BC] hover:file:bg-[#72C8F1]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Keterangan Tambahan
              </label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan pengadaan rutin / mendesak..."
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
              disabled={saving || unitActiveItems.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Simpan Pembelian &amp; Tambah Stok
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Input Pemakaian / Pengambilan ATK Modal                                 */
/* -------------------------------------------------------------------------- */
interface AtkUsageFormModalProps {
  open: boolean;
  onClose: () => void;
  items: AtkItem[];
  employees: Employee[];
  defaultEmployee?: Employee;
  lockedUnit?: AtkUnitWork | null;
  defaultUnit?: AtkUnitWork;
  isEmployeeSelfService?: boolean;
  onSubmitUsage: (input: SubmitAtkUsageInput) => Promise<AtkUsage>;
  onSuccessReceipt?: (usage: AtkUsage) => void;
}

export const AtkUsageFormModal: React.FC<AtkUsageFormModalProps> = ({
  open,
  onClose,
  items,
  employees,
  defaultEmployee,
  lockedUnit,
  defaultUnit = 'UP Kapuas',
  isEmployeeSelfService = false,
  onSubmitUsage,
  onSuccessReceipt,
}) => {
  const [unitKerja, setUnitKerja] = useState<AtkUnitWork>(
    lockedUnit || (defaultEmployee ? normalizeAtkUnit(defaultEmployee.unitPelaksana) : defaultUnit)
  );
  const [itemId, setItemId] = useState('');
  const [jumlah, setJumlah] = useState(1);
  const [selectedEmpId, setSelectedEmpId] = useState(defaultEmployee?.id || '');
  const [namaPegawai, setNamaPegawai] = useState(defaultEmployee?.fullName || '');
  const [nip, setNip] = useState(defaultEmployee?.nip || '');
  const [bidang, setBidang] = useState(defaultEmployee?.bidang || defaultEmployee?.subUnit || 'UP Kapuas');
  const [tanggalPengambilan, setTanggalPengambilan] = useState(() => new Date().toISOString().slice(0, 10));
  const [keperluan, setKeperluan] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const unitActiveItems = useMemo(
    () => items.filter((i) => i.unitKerja === unitKerja && i.status === 'Aktif'),
    [items, unitKerja]
  );

  const selectedItem = useMemo(
    () => unitActiveItems.find((i) => i.id === itemId),
    [unitActiveItems, itemId]
  );

  useEffect(() => {
    if (!open) return;
    const targetUnit =
      lockedUnit ||
      (defaultEmployee ? normalizeAtkUnit(defaultEmployee.unitPelaksana) : defaultUnit);
    setUnitKerja(targetUnit);
    const avail = items.filter((i) => i.unitKerja === targetUnit && i.status === 'Aktif');
    setItemId(avail[0]?.id || '');
    setJumlah(1);
    setTanggalPengambilan(new Date().toISOString().slice(0, 10));
    setKeperluan('');
    setErr(null);

    if (defaultEmployee) {
      setSelectedEmpId(defaultEmployee.id || '');
      setNamaPegawai(defaultEmployee.fullName);
      setNip(defaultEmployee.nip);
      setBidang(defaultEmployee.bidang || defaultEmployee.subUnit || defaultEmployee.unitPelaksana);
    } else if (employees.length > 0) {
      const firstEmp = employees[0];
      setSelectedEmpId(firstEmp.id || '');
      setNamaPegawai(firstEmp.fullName);
      setNip(firstEmp.nip);
      setBidang(firstEmp.bidang || firstEmp.subUnit || firstEmp.unitPelaksana);
    } else {
      setSelectedEmpId('');
      setNamaPegawai('');
      setNip('');
      setBidang('');
    }
  }, [open, lockedUnit, defaultUnit, defaultEmployee, employees, items]);

  if (!open) return null;

  const availableStock = selectedItem ? Number(selectedItem.currentStock || 0) : 0;
  const exceedsStock = Boolean(selectedItem) && jumlah > availableStock;

  const handleEmployeeChange = (empId: string) => {
    setSelectedEmpId(empId);
    const emp = employees.find((e) => e.id === empId);
    if (emp) {
      setNamaPegawai(emp.fullName);
      setNip(emp.nip);
      setBidang(emp.bidang || emp.subUnit || emp.unitPelaksana || 'UP Kapuas');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!selectedItem) {
      setErr('Pilih ATK yang tersedia terlebih dahulu.');
      return;
    }
    if (exceedsStock) {
      setErr(`Jumlah pengambilan melebihi stok tersedia (${availableStock} ${selectedItem.satuan}).`);
      return;
    }
    setSaving(true);
    try {
      const created = await onSubmitUsage({
        unitKerja,
        itemId: selectedItem.id!,
        jumlah,
        employeeId: selectedEmpId || null,
        namaPegawai,
        nip,
        bidang,
        tanggalPengambilan,
        keperluan,
      });
      onClose();
      if (onSuccessReceipt) onSuccessReceipt(created);
    } catch (error: any) {
      setErr(error?.message || 'Gagal mencatat pengambilan ATK.');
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
            <ClipboardCheck size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">
                {isEmployeeSelfService
                  ? 'Ajukan Permintaan Pengambilan ATK'
                  : 'Input Pemakaian / Pengambilan ATK'}
              </h3>
              <p className="text-[11px] text-white/75">
                {isEmployeeSelfService
                  ? 'Permintaan akan diverifikasi Admin Pengelola ATK sebelum stok dikurangi'
                  : 'Stok unit langsung berkurang otomatis dan bukti pengambilan siap dicetak'}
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
                Tanggal Pengambilan *
              </label>
              <input
                type="date"
                required
                value={tanggalPengambilan}
                onChange={(e) => setTanggalPengambilan(e.target.value)}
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
                onChange={(e) => setItemId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                <option value="">-- Pilih ATK --</option>
                {unitActiveItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.kodeAtk} · {i.namaAtk} — Stok Tersedia: {i.currentStock} {i.satuan}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Jumlah Pengambilan ({selectedItem?.satuan || 'Satuan'}) *
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, availableStock)}
                required
                value={jumlah}
                onChange={(e) => setJumlah(Math.max(1, Number(e.target.value) || 1))}
                className={cn(
                  'w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border text-xs font-bold tabular-nums outline-none focus:ring-2',
                  exceedsStock
                    ? 'border-red-500 text-red-600 focus:ring-red-500'
                    : 'border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 focus:ring-[#0072BC]'
                )}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Sisa Stok Setelah Transaksi
              </label>
              <div
                className={cn(
                  'px-3.5 py-2.5 rounded-xl border text-xs font-extrabold tabular-nums',
                  exceedsStock
                    ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-600 dark:text-red-300'
                    : 'bg-[#EAF6FC] dark:bg-[#0072BC]/15 border-[#72C8F1]/40 text-[#0072BC] dark:text-[#72C8F1]'
                )}
              >
                {selectedItem
                  ? exceedsStock
                    ? `Stok Tidak Cukup (Tersedia ${availableStock} ${selectedItem.satuan})`
                    : `${availableStock - jumlah} ${selectedItem.satuan} (dari ${availableStock})`
                  : '-'}
              </div>
            </div>

            {/* SIMAP Employee lookup */}
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Pegawai Yang Mengambil (Database SIMAP) *
              </label>
              {isEmployeeSelfService && defaultEmployee ? (
                <input
                  type="text"
                  readOnly
                  value={`${defaultEmployee.fullName} (${defaultEmployee.nip})`}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                />
              ) : (
                <select
                  required
                  value={selectedEmpId}
                  onChange={(e) => handleEmployeeChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                >
                  <option value="">-- Pilih Pegawai SIMAP --</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} — {emp.nip} ({emp.unitPelaksana})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                NIP (Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={nip}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-600 dark:text-slate-300"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Bidang / Bagian (Otomatis)
              </label>
              <input
                type="text"
                value={bidang}
                onChange={(e) => setBidang(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Keterangan / Keperluan Pengambilan *
              </label>
              <textarea
                rows={2}
                required
                value={keperluan}
                onChange={(e) => setKeperluan(e.target.value)}
                placeholder="Contoh: Kebutuhan cetak dokumen evaluasi K3 triwulan"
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
              disabled={saving || exceedsStock || !selectedItem}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {isEmployeeSelfService ? 'Kirim Pengajuan ATK' : 'Simpan Pengambilan ATK'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. Bukti Pengambilan ATK Modal (Print + PDF Download)                      */
/* -------------------------------------------------------------------------- */
export const AtkUsageReceiptModal: React.FC<{
  usage: AtkUsage | null;
  onClose: () => void;
}> = ({ usage, onClose }) => {
  if (!usage) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423] print:hidden">
          <div className="flex items-center gap-2">
            <ClipboardCheck size={18} className="text-[#F9D423]" />
            <span className="text-sm font-extrabold">Bukti Pengambilan ATK</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#0072BC] dark:text-[#72C8F1]">
                PT PLN Nusantara Power · UP Kapuas
              </p>
              <h4 className="text-base font-extrabold text-[#173B65] dark:text-white mt-0.5">
                Tanda Terima Pengambilan ATK
              </h4>
              <p className="text-[11px] font-mono font-bold text-slate-500 mt-1">
                {usage.nomorTransaksi}
              </p>
            </div>
            <span
              className={cn(
                'px-2.5 py-1 rounded-lg text-[11px] font-extrabold',
                usage.status === 'Selesai'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : usage.status === 'Ditolak'
                  ? 'bg-red-50 text-red-700'
                  : 'bg-amber-50 text-amber-700'
              )}
            >
              {usage.status}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-[#F4F8FB] dark:bg-[#0B172A] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Nama Pegawai</p>
              <p className="font-bold text-[#173B65] dark:text-slate-100">{usage.namaPegawai}</p>
              <p className="font-mono text-[11px] text-slate-500">{usage.nip}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Unit &amp; Bidang</p>
              <p className="font-bold text-[#173B65] dark:text-slate-100">{usage.unitKerja}</p>
              <p className="text-[11px] text-slate-500">{usage.bidang}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Tanggal Pengambilan</p>
              <p className="font-bold text-[#173B65] dark:text-slate-100">{usage.tanggalPengambilan}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Petugas Pencatat</p>
              <p className="font-bold text-[#173B65] dark:text-slate-100">
                {usage.approvedByName || usage.createdByName}
              </p>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                  {usage.kodeAtk}
                </p>
                <p className="text-sm font-extrabold text-[#173B65] dark:text-white">
                  {usage.namaAtk}
                </p>
                <p className="text-[11px] text-slate-500">{usage.kategoriAtk}</p>
              </div>
              <div className="text-right">
                <p className="text-lg font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                  {usage.jumlah} {usage.satuan}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Sisa stok: <span className="font-bold">{usage.stokSesudah} {usage.satuan}</span>
                </p>
              </div>
            </div>
            <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="font-bold">Keperluan:</span> {usage.keperluan}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200 font-bold hover:bg-slate-200"
            >
              <Printer size={14} /> Cetak
            </button>
            <button
              type="button"
              onClick={() => downloadUsageReceiptPdf(usage)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white font-bold"
            >
              <Download size={14} /> Unduh Bukti PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. Budget Pagu Editor Modal                                                */
/* -------------------------------------------------------------------------- */
interface AtkBudgetModalProps {
  open: boolean;
  onClose: () => void;
  unitKerja: AtkUnitWork;
  tahun: number;
  currentPagu: number;
  currentCatatan?: string | null;
  onSaveBudget: (input: SaveAtkBudgetInput) => Promise<void>;
}

export const AtkBudgetModal: React.FC<AtkBudgetModalProps> = ({
  open,
  onClose,
  unitKerja,
  tahun,
  currentPagu,
  currentCatatan,
  onSaveBudget,
}) => {
  const [paguAnggaran, setPaguAnggaran] = useState(currentPagu);
  const [catatan, setCatatan] = useState(currentCatatan || '');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPaguAnggaran(currentPagu);
    setCatatan(currentCatatan || '');
    setReason('');
    setErr(null);
  }, [open, currentPagu, currentCatatan]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await onSaveBudget({ unitKerja, tahun, paguAnggaran, catatan, reason });
      onClose();
    } catch (error: any) {
      setErr(error?.message || 'Gagal menyimpan pagu anggaran ATK.');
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
        className="w-full max-w-md bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white flex items-center justify-between border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-2">
            <Wallet size={18} className="text-[#F9D423]" />
            <div>
              <h3 className="text-sm font-extrabold">Atur Pagu Anggaran ATK</h3>
              <p className="text-[11px] text-white/75">
                {unitKerja} · Tahun Anggaran {tahun}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {err && (
            <div className="p-3 rounded-xl bg-red-50 text-xs font-bold text-red-600 border border-red-200 flex items-center gap-2">
              <AlertTriangle size={14} /> {err}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pagu Anggaran Tahunan (Rp) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={paguAnggaran}
              onChange={(e) => setPaguAnggaran(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-sm font-extrabold tabular-nums text-[#173B65] dark:text-white"
            />
            <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1] font-bold">
              {formatRupiah(paguAnggaran)}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Alasan / Dasar Penetapan (Audit Log)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: RKAP Tahun 2026 / Revisi Anggaran Triwulan II"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Catatan Tambahan
            </label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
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
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Simpan Pagu Anggaran
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
