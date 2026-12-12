import React, { useEffect, useMemo, useState } from 'react';
import { X, Loader2, Users, Calculator, ShieldAlert } from 'lucide-react';
import {
  Employee,
  FtkFormationRecord,
  FtkMasterConfig,
  SppdUnitWork,
} from '../../types';
import { FTK_UNITS } from '../../data/ftkConstants';
import { isEmployeeActiveInOrg, resolveEmployeeBidang, resolveEmployeeUnit } from '../../data/orgUnits';
import { computeGapAndStatus, normalizeFtkText } from '../../lib/ftkEngine';
import { cn } from '../../lib/utils';

interface FtkFormationModalProps {
  open: boolean;
  editing: FtkFormationRecord | null;
  prefill?: Partial<FtkFormationRecord> | null;
  defaultUnit?: SppdUnitWork;
  nextNomorUrut: number;
  employees: Employee[];
  masterConfig: FtkMasterConfig;
  onClose: () => void;
  onSave: (
    data: Omit<
      FtkFormationRecord,
      'id' | 'formationId' | 'dedupeKey' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: FtkFormationRecord | null
  ) => Promise<void>;
}

const FtkFormationModal: React.FC<FtkFormationModalProps> = ({
  open,
  editing,
  prefill = null,
  defaultUnit = 'UP Kapuas',
  nextNomorUrut,
  employees,
  masterConfig,
  onClose,
  onSave,
}) => {
  const [nomorUrut, setNomorUrut] = useState(nextNomorUrut);
  const [unitKerja, setUnitKerja] = useState<SppdUnitWork>(defaultUnit);
  const [bidang, setBidang] = useState(masterConfig.bidangOptions[0] || 'Bidang Operasi');
  const [subBidang, setSubBidang] = useState('');
  const [namaJabatan, setNamaJabatan] = useState('');
  const [jenjangJabatan, setJenjangJabatan] = useState(
    masterConfig.jenjangOptions[0] || 'Pelaksana / Operator'
  );
  const [positionGrade, setPositionGrade] = useState(
    masterConfig.gradeOptions[0] || 'Grade 12'
  );
  const [ftkIdeal, setFtkIdeal] = useState<number>(1);
  const [useManualEksisting, setUseManualEksisting] = useState(false);
  const [manualEksisting, setManualEksisting] = useState<number>(0);
  const [manualAdjustmentNote, setManualAdjustmentNote] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [customJabatanMode, setCustomJabatanMode] = useState(false);

  const jabatanOptions = useMemo(() => {
    interface JabatanEntry {
      value: string;
      unitCount: number;
      totalActiveCount: number;
      sampleBidang?: string;
      sampleGrade?: string;
    }

    const byNorm = new Map<string, JabatanEntry>();

    employees.forEach((emp) => {
      const raw = (emp.jabatanLengkap || '').trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      const active = isEmployeeActiveInOrg(emp);
      const inSelectedUnit = resolveEmployeeUnit(emp) === unitKerja;

      const existing = byNorm.get(key);
      if (!existing) {
        const resolvedBidang = resolveEmployeeBidang(emp);
        byNorm.set(key, {
          value: raw,
          unitCount: active && inSelectedUnit ? 1 : 0,
          totalActiveCount: active ? 1 : 0,
          sampleBidang: resolvedBidang !== 'Penempatan Umum' ? resolvedBidang : undefined,
          sampleGrade: emp.positionGrade?.trim() || undefined,
        });
      } else {
        if (active) existing.totalActiveCount += 1;
        if (active && inSelectedUnit) existing.unitCount += 1;
        if (!existing.sampleBidang && inSelectedUnit) {
          const resolvedBidang = resolveEmployeeBidang(emp);
          if (resolvedBidang !== 'Penempatan Umum') existing.sampleBidang = resolvedBidang;
        }
        if (!existing.sampleGrade && emp.positionGrade?.trim()) {
          existing.sampleGrade = emp.positionGrade.trim();
        }
      }
    });

    const allEmployeeEntries = Array.from(byNorm.values());
    const currentUnitEntries = allEmployeeEntries
      .filter((e) => e.unitCount > 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));
    const otherEmployeeEntries = allEmployeeEntries
      .filter((e) => e.unitCount === 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));

    const employeeValueNorms = new Set(allEmployeeEntries.map((e) => e.value.toLowerCase()));
    const templateEntries = Array.from(
      new Set<string>(
        (masterConfig.jabatanTemplates || [])
          .map((t) => String(t || '').trim())
          .filter((t) => Boolean(t) && !employeeValueNorms.has(t.toLowerCase()))
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));

    const allSelectableValues = new Set<string>([
      ...currentUnitEntries.map((e) => e.value),
      ...otherEmployeeEntries.map((e) => e.value),
      ...templateEntries,
    ]);

    return {
      byValue: new Map(allEmployeeEntries.map((e) => [e.value, e])),
      currentUnitEntries,
      otherEmployeeEntries,
      templateEntries,
      totalUniqueEmployeeJabatan: allEmployeeEntries.length,
      allSelectableValues,
    };
  }, [employees, unitKerja, masterConfig.jabatanTemplates]);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setNomorUrut(editing.nomorUrut || 1);
      setUnitKerja(editing.unitKerja);
      setBidang(editing.bidang);
      setSubBidang(editing.subBidang === '-' ? '' : editing.subBidang || '');
      setNamaJabatan(editing.namaJabatan);
      setCustomJabatanMode(
        Boolean(
          editing.namaJabatan &&
            !jabatanOptions.allSelectableValues.has(editing.namaJabatan)
        )
      );
      setJenjangJabatan(editing.jenjangJabatan);
      setPositionGrade(editing.positionGrade || '-');
      setFtkIdeal(editing.ftkIdeal ?? 0);
      setUseManualEksisting(Boolean(editing.useManualEksisting));
      setManualEksisting(editing.manualEksisting ?? 0);
      setManualAdjustmentNote(editing.manualAdjustmentNote || '');
      setKeterangan(editing.keterangan || '');
    } else {
      const initialJabatan = prefill?.namaJabatan || '';
      setNomorUrut(prefill?.nomorUrut || nextNomorUrut);
      setUnitKerja(prefill?.unitKerja || defaultUnit);
      setBidang(
        prefill?.bidang ||
          masterConfig.bidangOptions[2] ||
          masterConfig.bidangOptions[0] ||
          'Bidang Operasi'
      );
      setSubBidang(prefill?.subBidang && prefill.subBidang !== '-' ? prefill.subBidang : '');
      setNamaJabatan(initialJabatan);
      setCustomJabatanMode(
        Boolean(initialJabatan && !jabatanOptions.allSelectableValues.has(initialJabatan))
      );
      setJenjangJabatan(
        prefill?.jenjangJabatan || masterConfig.jenjangOptions[0] || 'Pelaksana / Operator'
      );
      setPositionGrade(prefill?.positionGrade || masterConfig.gradeOptions[0] || 'Grade 12');
      setFtkIdeal(prefill?.ftkIdeal ?? 1);
      setUseManualEksisting(false);
      setManualEksisting(0);
      setManualAdjustmentNote('');
      setKeterangan(prefill?.keterangan || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, prefill, defaultUnit, nextNomorUrut, masterConfig]);

  const handleSelectJabatan = (selectedValue: string) => {
    if (selectedValue === '__CUSTOM__') {
      setCustomJabatanMode(true);
      setNamaJabatan('');
      return;
    }
    setCustomJabatanMode(false);
    setNamaJabatan(selectedValue);

    if (!editing) {
      const meta = jabatanOptions.byValue.get(selectedValue);
      if (meta?.sampleBidang) {
        setBidang(meta.sampleBidang);
      }
      if (meta?.sampleGrade) {
        setPositionGrade(meta.sampleGrade);
      }
    }
  };

  const liveSimapMatches = useMemo(() => {
    const jNorm = normalizeFtkText(namaJabatan);
    if (!jNorm) return [];
    return employees.filter((emp) => {
      if (!isEmployeeActiveInOrg(emp)) return false;
      if (resolveEmployeeUnit(emp) !== unitKerja) return false;
      const empJab = normalizeFtkText(emp.jabatanLengkap);
      return (
        empJab === jNorm ||
        (jNorm.length >= 5 && empJab.includes(jNorm)) ||
        (empJab.length >= 5 && jNorm.includes(empJab))
      );
    });
  }, [employees, unitKerja, namaJabatan]);

  const previewEksisting = useManualEksisting ? manualEksisting : liveSimapMatches.length;
  const previewCalc = computeGapAndStatus(ftkIdeal, previewEksisting);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaJabatan.trim()) {
      setError('Nama Formasi Jabatan wajib diisi.');
      return;
    }
    if (!bidang.trim()) {
      setError('Bidang wajib diisi.');
      return;
    }
    if (ftkIdeal < 0) {
      setError('FTK Ideal tidak boleh bernilai negatif.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          nomorUrut,
          unitKerja,
          bidang: bidang.trim(),
          subBidang: subBidang.trim() || '-',
          namaJabatan: namaJabatan.trim(),
          jenjangJabatan: jenjangJabatan.trim() || 'Pelaksana / Operator',
          positionGrade: positionGrade.trim() || '-',
          ftkIdeal: Math.max(0, Math.round(ftkIdeal)),
          useManualEksisting,
          manualEksisting: useManualEksisting ? Math.max(0, Math.round(manualEksisting)) : 0,
          manualAdjustmentNote: useManualEksisting ? manualAdjustmentNote.trim() || null : null,
          keterangan: keterangan.trim() || null,
          isActive: true,
        },
        editing
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan formasi FTK Ideal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full overflow-hidden my-6">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
          <div>
            <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
              {editing ? 'Edit Formasi FTK Ideal' : 'Tambah Formasi FTK Ideal'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Perhitungan GAP & persentase pemenuhan dihitung otomatis dari Data Pegawai SIMAP.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                No. Urut
              </label>
              <input
                type="number"
                min={1}
                value={nomorUrut}
                onChange={(e) => setNomorUrut(Number(e.target.value) || 1)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Unit Kerja *
              </label>
              <select
                value={unitKerja}
                onChange={(e) => setUnitKerja(e.target.value as SppdUnitWork)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              >
                {FTK_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Bidang *
              </label>
              <input
                list="ftk-bidang-options"
                value={bidang}
                onChange={(e) => setBidang(e.target.value)}
                placeholder="Contoh: Bidang Operasi"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
              <datalist id="ftk-bidang-options">
                {masterConfig.bidangOptions.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Subbidang
              </label>
              <input
                type="text"
                value={subBidang}
                onChange={(e) => setSubBidang(e.target.value)}
                placeholder="Contoh: Rendal Operasi dan Niaga"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Formasi Jabatan *
              </label>
              {customJabatanMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setCustomJabatanMode(false);
                    if (!jabatanOptions.allSelectableValues.has(namaJabatan)) {
                      setNamaJabatan('');
                    }
                  }}
                  className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                >
                  Pilih dari Dropdown Data Pegawai
                </button>
              ) : (
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                  {jabatanOptions.totalUniqueEmployeeJabatan} jabatan dari Data Pegawai
                </span>
              )}
            </div>

            {!customJabatanMode ? (
              <select
                value={namaJabatan}
                onChange={(e) => handleSelectJabatan(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              >
                <option value="">-- Pilih Jabatan dari Data Pegawai --</option>

                {jabatanOptions.currentUnitEntries.length > 0 && (
                  <optgroup label={`Jabatan Data Pegawai — ${unitKerja}`}>
                    {jabatanOptions.currentUnitEntries.map((item) => (
                      <option key={`unit-${item.value}`} value={item.value}>
                        {item.value} ({item.unitCount} pegawai)
                      </option>
                    ))}
                  </optgroup>
                )}

                {jabatanOptions.otherEmployeeEntries.length > 0 && (
                  <optgroup label="Jabatan Data Pegawai — Unit Lainnya">
                    {jabatanOptions.otherEmployeeEntries.map((item) => (
                      <option key={`other-${item.value}`} value={item.value}>
                        {item.value}
                        {item.totalActiveCount > 0 ? ` (${item.totalActiveCount} pegawai)` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}

                {jabatanOptions.templateEntries.length > 0 && (
                  <optgroup label="Referensi Standar FTK">
                    {jabatanOptions.templateEntries.map((tmpl) => (
                      <option key={`tmpl-${tmpl}`} value={tmpl}>
                        {tmpl}
                      </option>
                    ))}
                  </optgroup>
                )}

                <option value="__CUSTOM__">+ Ketik Manual Jabatan Baru...</option>
              </select>
            ) : (
              <input
                type="text"
                value={namaJabatan}
                onChange={(e) => setNamaJabatan(e.target.value)}
                placeholder="Ketik nama jabatan baru sesuai standar / SIMAP"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Jenjang Jabatan *
              </label>
              <input
                list="ftk-jenjang-options"
                value={jenjangJabatan}
                onChange={(e) => setJenjangJabatan(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
              <datalist id="ftk-jenjang-options">
                {masterConfig.jenjangOptions.map((j) => (
                  <option key={j} value={j} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Position Grade
              </label>
              <input
                list="ftk-grade-options"
                value={positionGrade}
                onChange={(e) => setPositionGrade(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
              <datalist id="ftk-grade-options">
                {masterConfig.gradeOptions.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                FTK Ideal (Orang) *
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={ftkIdeal}
                onChange={(e) => setFtkIdeal(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums outline-none focus:border-[#0072BC]"
              />
            </div>
          </div>

          {/* Live SIMAP Integration + Optional Manual Override */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B]/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users size={15} className="text-[#0072BC] dark:text-[#72C8F1]" />
                <span className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                  Integrasi Data Pegawai Eksisting SIMAP
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold tabular-nums">
                Terdeteksi Aktif: {liveSimapMatches.length} Pegawai
              </span>
            </div>

            {liveSimapMatches.length > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pegawai terpetakan: {liveSimapMatches.slice(0, 4).map((e) => e.fullName).join(', ')}
                {liveSimapMatches.length > 4 ? ` (+${liveSimapMatches.length - 4} lainnya)` : ''}
              </p>
            )}

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={useManualEksisting}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setUseManualEksisting(checked);
                  if (checked && manualEksisting === 0 && liveSimapMatches.length > 0) {
                    setManualEksisting(liveSimapMatches.length);
                  }
                }}
                className="mt-0.5 rounded border-slate-300 text-[#0072BC] focus:ring-[#0072BC]"
              />
              <span className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                <strong className="text-[#173B65] dark:text-slate-100">Penyesuaian Manual Kajian FTK</strong> — aktifkan hanya bila jumlah eksisting kajian berbeda dari data aktual SIMAP (akan ditandai badge <em>Kajian Manual</em>).
              </span>
            </label>

            {useManualEksisting && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 mb-1">
                    Eksisting Kajian Manual
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={manualEksisting}
                    onChange={(e) => setManualEksisting(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-amber-300 dark:border-amber-700 text-xs font-extrabold text-amber-800 dark:text-amber-200 tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 mb-1">
                    Alasan / Referensi Penyesuaian Kajian
                  </label>
                  <input
                    type="text"
                    value={manualAdjustmentNote}
                    onChange={(e) => setManualAdjustmentNote(e.target.value)}
                    placeholder="Contoh: Termasuk pegawai tugas belajar / data kajian SK terbaru"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-amber-300 dark:border-amber-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Live Automatic GAP Preview */}
          <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-white dark:bg-[#091426]">
            <div className="flex items-center gap-2">
              <Calculator size={16} className="text-[#0072BC] shrink-0" />
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">GAP Otomatis</p>
                <p
                  className={cn(
                    'text-sm font-extrabold tabular-nums',
                    previewCalc.gap > 0
                      ? 'text-red-600 dark:text-red-400'
                      : previewCalc.gap === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  )}
                >
                  {previewCalc.gap > 0 ? `Kurang ${previewCalc.gap}` : previewCalc.gap === 0 ? '0 (Pas)' : `Lebih ${Math.abs(previewCalc.gap)}`}
                </p>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">% Pemenuhan</p>
              <p className="text-sm font-extrabold text-[#173B65] dark:text-white tabular-nums">
                {previewCalc.fulfillmentPct}%
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Status Kebutuhan</p>
              <p className="text-xs font-bold text-[#173B65] dark:text-slate-200 mt-0.5">
                {previewCalc.statusKebutuhan}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Keterangan
            </label>
            <textarea
              rows={2}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Catatan tambahan formasi atau referensi dokumen FTK..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <ShieldAlert size={13} />
              Perubahan tercatat otomatis di Audit Trail
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                {editing ? 'Simpan Perubahan' : 'Simpan Formasi'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FtkFormationModal;
