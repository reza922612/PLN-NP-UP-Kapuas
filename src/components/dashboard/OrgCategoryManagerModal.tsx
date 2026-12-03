import React, { useEffect, useState } from 'react';
import { Layers, Plus, Trash2, X } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  OrgPositionCategoryItem,
  OrgStructureNodeItem,
  SppdUnitWork,
} from '../../types';
import { cn } from '../../lib/utils';

interface OrgCategoryManagerModalProps {
  open: boolean;
  unitId: SppdUnitWork;
  categories: OrgPositionCategoryItem[];
  nodes: OrgStructureNodeItem[];
  onClose: () => void;
  onSaveCategories: (categories: OrgPositionCategoryItem[]) => void;
}

const TIER_OPTIONS: Array<{ rank: 0 | 1 | 2 | 3; label: string }> = [
  { rank: 0, label: 'Level 1 · Pimpinan Unit (Emas)' },
  { rank: 1, label: 'Level 2 · Pejabat Bidang (Biru)' },
  { rank: 2, label: 'Level 3 · Team Leader (Cyan)' },
  { rank: 3, label: 'Level 4 · Fungsional & Staff (Abu)' },
];

const OrgCategoryManagerModal: React.FC<OrgCategoryManagerModalProps> = ({
  open,
  unitId,
  categories,
  nodes,
  onClose,
  onSaveCategories,
}) => {
  const [draft, setDraft] = useState<OrgPositionCategoryItem[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newTierRank, setNewTierRank] = useState<0 | 1 | 2 | 3>(3);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(categories.map((c) => ({ ...c })));
    setNewLabel('');
    setNewTierRank(3);
    setErrorMsg(null);
  }, [open, categories]);

  const handleAddCategory = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setErrorMsg('Nama kategori posisi tidak boleh kosong.');
      return;
    }
    if (draft.some((c) => c.label.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg('Kategori dengan nama tersebut sudah ada.');
      return;
    }
    const id = `cat-${trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36)}-${Date.now().toString(36).slice(-4)}`;

    setDraft((prev) => [
      ...prev,
      {
        id,
        label: trimmed,
        tierRank: newTierRank,
        isDefault: false,
      },
    ]);
    setNewLabel('');
    setErrorMsg(null);
  };

  const handleDeleteCategory = (cat: OrgPositionCategoryItem) => {
    if (draft.length <= 1) {
      setErrorMsg('Minimal harus terdapat satu kategori posisi.');
      return;
    }
    const isUsed = nodes.some((n) => n.categoryId === cat.id);
    if (isUsed) {
      setErrorMsg(
        `Kategori "${cat.label}" masih dipakai oleh posisi pada bagan. Ubah posisi terkait terlebih dahulu sebelum menghapus.`
      );
      return;
    }
    setDraft((prev) => prev.filter((c) => c.id !== cat.id));
    setErrorMsg(null);
  };

  const handleSave = () => {
    const cleaned = draft.map((c) => ({
      ...c,
      label: c.label.trim() || 'Kategori Posisi',
    }));
    onSaveCategories(cleaned);
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-[#F8FBFD] dark:bg-[#11223B]/70">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center">
              <Layers size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                Kelola Kategori Posisi Organisasi
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Unit {unitId} · Tambah atau sesuaikan kelompok jabatan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Tambah Kategori Kustom */}
          <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-3">
            <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
              Tambah Kategori Posisi Baru
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Misal: Koordinator Shift / Plt. Manager"
                className="sm:col-span-6 px-3 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
              <select
                value={newTierRank}
                onChange={(e) => setNewTierRank(Number(e.target.value) as 0 | 1 | 2 | 3)}
                className="sm:col-span-4 px-3 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                {TIER_OPTIONS.map((t) => (
                  <option key={t.rank} value={t.rank} className="dark:bg-slate-900">
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddCategory}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors"
              >
                <Plus size={14} />
                Tambah
              </button>
            </div>
          </div>

          {/* Daftar Kategori */}
          <div className="space-y-2.5">
            {draft.map((cat) => {
              const usageCount = nodes.filter((n) => n.categoryId === cat.id).length;
              return (
                <div
                  key={cat.id}
                  className="p-3 rounded-xl bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={cat.label}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.map((item) =>
                          item.id === cat.id ? { ...item, label: e.target.value } : item
                        )
                      )
                    }
                    className="flex-1 px-3 py-1.5 bg-[#F4F8FB] dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />

                  <select
                    value={cat.tierRank}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.map((item) =>
                          item.id === cat.id
                            ? { ...item, tierRank: Number(e.target.value) as 0 | 1 | 2 | 3 }
                            : item
                        )
                      )
                    }
                    className="px-2.5 py-1.5 bg-[#F4F8FB] dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-semibold text-[#173B65] dark:text-slate-200 outline-none"
                  >
                    {TIER_OPTIONS.map((t) => (
                      <option key={t.rank} value={t.rank} className="dark:bg-slate-900">
                        {t.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {usageCount} posisi
                    </span>
                    <button
                      type="button"
                      disabled={usageCount > 0}
                      onClick={() => handleDeleteCategory(cat)}
                      title={
                        usageCount > 0
                          ? 'Masih digunakan oleh posisi pada bagan'
                          : 'Hapus kategori'
                      }
                      className={cn(
                        'p-1.5 rounded-lg transition-colors',
                        usageCount > 0
                          ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                          : 'text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40'
                      )}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors"
          >
            Terapkan Kategori
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default OrgCategoryManagerModal;
