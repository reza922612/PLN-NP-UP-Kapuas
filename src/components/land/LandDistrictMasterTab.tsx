import React, { useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Edit3,
  Power,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
} from 'lucide-react';
import { LandDistrict, LandRecord } from '../../types';
import { SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface LandDistrictMasterTabProps {
  districts: LandDistrict[];
  records: LandRecord[];
  canManage: boolean;
  onSaveDistrict: (input: {
    districtId?: string;
    name: string;
    code?: string | null;
    description?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }) => Promise<string>;
  onToggleActive: (district: LandDistrict) => Promise<void>;
}

const LandDistrictMasterTab: React.FC<LandDistrictMasterTabProps> = ({
  districts,
  records,
  canManage,
  onSaveDistrict,
  onToggleActive,
}) => {
  const [editing, setEditing] = useState<LandDistrict | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const recordCountMap = useMemo(() => {
    const map = new Map<string, number>();
    records.forEach((r) => {
      const k = (r.distrik || '').trim().toLowerCase();
      if (!k) return;
      map.set(k, (map.get(k) || 0) + 1);
    });
    return map;
  }, [records]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCode('');
    setDescription('');
    setSortOrder(districts.length + 1);
    setErrorMsg('');
    setShowForm(true);
  };

  const openEdit = (d: LandDistrict) => {
    setEditing(d);
    setName(d.name);
    setCode(d.code || '');
    setDescription(d.description || '');
    setSortOrder(d.sortOrder || 1);
    setErrorMsg('');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    try {
      await onSaveDistrict({
        districtId: editing?.districtId,
        name,
        code,
        description,
        isActive: editing ? editing.isActive : true,
        sortOrder,
      });
      setShowForm(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan distrik.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (d: LandDistrict) => {
    setTogglingId(d.districtId);
    try {
      await onToggleActive(d);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <SectionCard
        title="Master Distrik Pertanahan (Dinamis)"
        subtitle="Tambah, edit, atau aktif/nonaktifkan daftar distrik untuk dropdown input & pengelompokan laporan"
        icon={Building2}
        action={
          canManage ? (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
            >
              <Plus size={14} />
              <span>Tambah Distrik</span>
            </button>
          ) : undefined
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {districts.map((d) => {
            const count = recordCountMap.get(d.name.trim().toLowerCase()) || 0;
            return (
              <div
                key={d.districtId}
                className={cn(
                  'p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3',
                  d.isActive
                    ? 'bg-[#F8FBFD] dark:bg-[#0B172A] border-slate-200 dark:border-slate-800'
                    : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800/70 opacity-75'
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {d.code && (
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-extrabold shrink-0">
                          {d.code}
                        </span>
                      )}
                      <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                        {d.name}
                      </h4>
                    </div>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0',
                        d.isActive
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      )}
                    >
                      {d.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {d.description || 'Wilayah pengelolaan pertanahan UP Kapuas'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#0072BC] dark:text-[#72C8F1]">
                    {count} Data Pertanahan
                  </span>
                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC]"
                      >
                        <Edit3 size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={togglingId === d.districtId}
                        onClick={() => handleToggle(d)}
                        className={cn(
                          'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors',
                          d.isActive
                            ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                        )}
                      >
                        {togglingId === d.districtId ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Power size={12} />
                        )}
                        <span>{d.isActive ? 'Nonaktifkan' : 'Aktifkan'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
              <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                {editing ? 'Edit Distrik Pertanahan' : 'Tambah Distrik Baru'}
              </h4>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertTriangle size={14} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1">
                  Nama Distrik *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Pontianak Kota / ULPLTD Putussibau"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Kode Singkat
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Mis. PTK"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1">
                    Urutan Tampil
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value) || 1)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1">
                  Keterangan Wilayah
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Deskripsi cakupan wilayah atau aset pertanahan distrik..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold disabled:opacity-50"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  <span>Simpan Distrik</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LandDistrictMasterTab;
