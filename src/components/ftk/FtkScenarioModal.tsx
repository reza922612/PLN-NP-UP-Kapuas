import React, { useEffect, useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { FtkWorkforceScenario } from '../../types';

interface FtkScenarioModalProps {
  open: boolean;
  editing: FtkWorkforceScenario | null;
  onClose: () => void;
  onSave: (
    data: {
      name: string;
      description?: string | null;
      targetYearStart: number;
      targetYearEnd: number;
      isBaseline: boolean;
    },
    existing?: FtkWorkforceScenario | null
  ) => Promise<string | void>;
}

const FtkScenarioModal: React.FC<FtkScenarioModalProps> = ({
  open,
  editing,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetYearStart, setTargetYearStart] = useState(2026);
  const [targetYearEnd, setTargetYearEnd] = useState(2027);
  const [isBaseline, setIsBaseline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setName(editing.name);
      setDescription(editing.description || '');
      setTargetYearStart(editing.targetYearStart);
      setTargetYearEnd(editing.targetYearEnd);
      setIsBaseline(editing.isBaseline);
    } else {
      setName('');
      setDescription('');
      setTargetYearStart(2026);
      setTargetYearEnd(2027);
      setIsBaseline(false);
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Nama skenario wajib diisi.');
      return;
    }
    if (targetYearEnd < targetYearStart) {
      setError('Tahun akhir harus >= tahun mulai.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          name: name.trim(),
          description: description.trim() || null,
          targetYearStart,
          targetYearEnd,
          isBaseline,
        },
        editing
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan skenario.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
          <div>
            <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
              {editing ? 'Edit Skenario Perencanaan' : 'Buat Skenario Simulasi Baru'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Bandingkan beberapa alternatif strategi pemenuhan FTK 2026–2027.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Nama Skenario *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Skenario Akselerasi Rekrutmen & Mutasi 2026"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Tahun Mulai
              </label>
              <input
                type="number"
                min={2024}
                max={2050}
                value={targetYearStart}
                onChange={(e) => setTargetYearStart(Number(e.target.value) || 2026)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Tahun Akhir
              </label>
              <input
                type="number"
                min={2024}
                max={2050}
                value={targetYearEnd}
                onChange={(e) => setTargetYearEnd(Number(e.target.value) || 2027)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Deskripsi / Asumsi Skenario
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan fokus strategi pada skenario ini..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isBaseline}
              onChange={(e) => setIsBaseline(e.target.checked)}
              className="rounded border-slate-300 text-[#0072BC]"
            />
            Tandai sebagai Skenario Baseline Utama
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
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
              Simpan Skenario
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FtkScenarioModal;
