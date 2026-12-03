import React, { useEffect, useState } from 'react';
import {
  Sliders,
  ShieldCheck,
  Plus,
  X,
  Save,
  RotateCcw,
  Loader2,
  History,
  ChevronDown,
  ChevronUp,
  Lock,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { FtkAuditLogEntry, FtkMasterConfig } from '../../types';
import {
  FTK_DEFAULT_BIDANG_OPTIONS,
  FTK_DEFAULT_GRADE_OPTIONS,
  FTK_DEFAULT_JABATAN_TEMPLATES,
  FTK_DEFAULT_JENJANG_OPTIONS,
  FTK_DEFAULT_TARGET_YEARS,
} from '../../data/ftkConstants';
import { SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface FtkAdminSettingsTabProps {
  masterConfig: FtkMasterConfig;
  auditLogs: FtkAuditLogEntry[];
  canManage: boolean;
  onSaveMasterConfig: (
    next: Omit<FtkMasterConfig, 'id' | 'settingId' | 'updatedByUid' | 'updatedByName' | 'updatedAt'>
  ) => Promise<void>;
}

const FtkAdminSettingsTab: React.FC<FtkAdminSettingsTabProps> = ({
  masterConfig,
  auditLogs,
  canManage,
  onSaveMasterConfig,
}) => {
  const [bidangOptions, setBidangOptions] = useState<string[]>(masterConfig.bidangOptions);
  const [jenjangOptions, setJenjangOptions] = useState<string[]>(masterConfig.jenjangOptions);
  const [gradeOptions, setGradeOptions] = useState<string[]>(masterConfig.gradeOptions);
  const [jabatanTemplates, setJabatanTemplates] = useState<string[]>(
    masterConfig.jabatanTemplates
  );
  const [targetYearOptions, setTargetYearOptions] = useState<number[]>(
    masterConfig.targetYearOptions
  );

  const [newBidang, setNewBidang] = useState('');
  const [newJenjang, setNewJenjang] = useState('');
  const [newGrade, setNewGrade] = useState('');
  const [newJabatan, setNewJabatan] = useState('');
  const [newYear, setNewYear] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const [auditFilterAction, setAuditFilterAction] = useState('ALL');
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  useEffect(() => {
    setBidangOptions(masterConfig.bidangOptions);
    setJenjangOptions(masterConfig.jenjangOptions);
    setGradeOptions(masterConfig.gradeOptions);
    setJabatanTemplates(masterConfig.jabatanTemplates);
    setTargetYearOptions(masterConfig.targetYearOptions);
  }, [masterConfig]);

  const addItem = (
    val: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: () => void
  ) => {
    const clean = val.trim();
    if (!clean || list.includes(clean)) return;
    setter([...list, clean]);
    clearInput();
  };

  const handleSave = async () => {
    if (!canManage) return;
    setSaving(true);
    setSavedNotice('');
    try {
      await onSaveMasterConfig({
        bidangOptions,
        jenjangOptions,
        gradeOptions,
        jabatanTemplates,
        targetYearOptions,
      });
      setSavedNotice('Master referensi FTK berhasil disimpan dan dicatat ke Audit Trail.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setBidangOptions(FTK_DEFAULT_BIDANG_OPTIONS);
    setJenjangOptions(FTK_DEFAULT_JENJANG_OPTIONS);
    setGradeOptions(FTK_DEFAULT_GRADE_OPTIONS);
    setJabatanTemplates(FTK_DEFAULT_JABATAN_TEMPLATES);
    setTargetYearOptions(FTK_DEFAULT_TARGET_YEARS);
  };

  const filteredAudit = auditLogs.filter(
    (a) => auditFilterAction === 'ALL' || a.action === auditFilterAction
  );

  const formatTimestamp = (ts: any) => {
    if (!ts) return 'Baru saja';
    const dt = ts?.toDate ? ts.toDate() : ts?.seconds ? new Date(ts.seconds * 1000) : null;
    return dt ? format(dt, 'dd MMM yyyy, HH:mm', { locale: idLocale }) : 'Baru saja';
  };

  return (
    <div className="space-y-6">
      {/* Master Referensi Editor */}
      <SectionCard
        title="Pengaturan Master Referensi FTK Ideal (Admin)"
        subtitle="Kelola daftar pilihan standar Bidang, Jenjang Jabatan, Position Grade, Template Jabatan, dan Tahun Target"
        icon={Sliders}
        action={
          canManage ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                <RotateCcw size={13} />
                Reset Default
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Simpan Referensi
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-500">
              <Lock size={13} />
              Mode Baca (Viewer)
            </span>
          )
        }
      >
        <div className="space-y-5">
          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {savedNotice}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Bidang */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                Daftar Bidang Organisasi ({bidangOptions.length})
              </p>
              {canManage && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBidang}
                    onChange={(e) => setNewBidang(e.target.value)}
                    placeholder="Tambah nama bidang..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addItem(newBidang, bidangOptions, setBidangOptions, () => setNewBidang(''))
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-xs font-bold"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {bidangOptions.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#173B65] dark:text-[#72C8F1] text-[11px] font-semibold"
                  >
                    {item}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setBidangOptions((p) => p.filter((x) => x !== item))}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Jenjang Jabatan */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                Jenjang Jabatan ({jenjangOptions.length})
              </p>
              {canManage && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newJenjang}
                    onChange={(e) => setNewJenjang(e.target.value)}
                    placeholder="Tambah jenjang jabatan..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addItem(newJenjang, jenjangOptions, setJenjangOptions, () => setNewJenjang(''))
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-xs font-bold"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {jenjangOptions.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                  >
                    {item}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setJenjangOptions((p) => p.filter((x) => x !== item))}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Position Grade */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                Position Grade ({gradeOptions.length})
              </p>
              {canManage && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newGrade}
                    onChange={(e) => setNewGrade(e.target.value)}
                    placeholder="Tambah position grade..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addItem(newGrade, gradeOptions, setGradeOptions, () => setNewGrade(''))
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-xs font-bold"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {gradeOptions.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold"
                  >
                    {item}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setGradeOptions((p) => p.filter((x) => x !== item))}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Target Years + Jabatan Templates */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                Tahun Target Perencanaan &amp; Template Jabatan ({jabatanTemplates.length})
              </p>
              {canManage && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={2024}
                      max={2050}
                      value={newYear}
                      onChange={(e) => setNewYear(e.target.value)}
                      placeholder="Tahun (mis. 2029)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const yr = Number(newYear);
                        if (yr >= 2024 && yr <= 2050 && !targetYearOptions.includes(yr)) {
                          setTargetYearOptions((p) => [...p, yr].sort((a, b) => a - b));
                          setNewYear('');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-xs font-bold"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newJabatan}
                      onChange={(e) => setNewJabatan(e.target.value)}
                      placeholder="Tambah template jabatan..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addItem(newJabatan, jabatanTemplates, setJabatanTemplates, () =>
                          setNewJabatan('')
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-xs font-bold"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                {targetYearOptions.map((yr) => (
                  <span
                    key={yr}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold tabular-nums"
                  >
                    Tahun {yr}
                    {canManage && targetYearOptions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setTargetYearOptions((p) => p.filter((y) => y !== yr))}
                        className="text-amber-600 hover:text-red-600"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {jabatanTemplates.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]"
                  >
                    {item}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setJabatanTemplates((p) => p.filter((x) => x !== item))}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Immutable Audit Trail */}
      <SectionCard
        title="Jejak Audit Modul FTK Ideal (Immutable Audit Trail)"
        subtitle="Seluruh perubahan formasi, penyesuaian kajian manual, impor Excel, dan perencanaan SDM tercatat permanen dan tidak dapat diubah"
        icon={History}
        action={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
              <ShieldCheck size={12} />
              Write-Once Protected
            </span>
            <select
              value={auditFilterAction}
              onChange={(e) => setAuditFilterAction(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
            >
              <option value="ALL">Semua Aktivitas</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
              <option value="IMPORT">IMPORT</option>
              <option value="SETTINGS">SETTINGS</option>
            </select>
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[480px] overflow-y-auto">
          {filteredAudit.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">
              Belum ada catatan audit pada modul FTK Ideal.
            </p>
          ) : (
            filteredAudit.map((entry) => {
              const isOpen = expandedAuditId === entry.auditId;
              const hasDiff = Boolean(entry.beforeDataJson || entry.afterDataJson);
              return (
                <div key={entry.auditId} className="p-4 hover:bg-[#F8FBFD] dark:hover:bg-slate-800/30">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded text-[10px] font-extrabold uppercase',
                            entry.action === 'CREATE'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : entry.action === 'UPDATE'
                              ? 'bg-[#EAF6FC] text-[#0072BC] dark:bg-[#0072BC]/20 dark:text-[#72C8F1]'
                              : entry.action === 'DELETE'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : entry.action === 'IMPORT'
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          )}
                        >
                          {entry.action}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          {entry.entityType}
                        </span>
                        <span className="text-xs font-extrabold text-[#173B65] dark:text-white truncate">
                          {entry.entityLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {entry.changeSummary}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Oleh: <strong className="text-slate-600 dark:text-slate-300">{entry.actorName}</strong> ({entry.actorEmail}) ·{' '}
                        {formatTimestamp(entry.createdAt)}
                      </p>
                    </div>

                    {hasDiff && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedAuditId((prev) =>
                            prev === entry.auditId ? null : entry.auditId
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0"
                      >
                        Snapshot JSON
                        {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    )}
                  </div>

                  {isOpen && hasDiff && (
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                      <div className="p-3 rounded-xl bg-red-50/60 dark:bg-red-950/25 border border-red-200/70 dark:border-red-900/40">
                        <p className="font-bold text-red-700 dark:text-red-300 mb-1">
                          Sebelum Perubahan
                        </p>
                        <pre className="whitespace-pre-wrap break-all font-mono text-[10px] text-slate-700 dark:text-slate-300">
                          {entry.beforeDataJson || '— (Entri Baru)'}
                        </pre>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/40">
                        <p className="font-bold text-emerald-700 dark:text-emerald-300 mb-1">
                          Sesudah Perubahan
                        </p>
                        <pre className="whitespace-pre-wrap break-all font-mono text-[10px] text-slate-700 dark:text-slate-300">
                          {entry.afterDataJson || '— (Dihapus)'}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SectionCard>
    </div>
  );
};

export default FtkAdminSettingsTab;
