import React, { useEffect, useMemo, useState } from 'react';
import { X, Loader2, Sparkles } from 'lucide-react';
import {
  Employee,
  FtkMasterConfig,
  FtkPlanProposalStatus,
  FtkWorkforceFulfillmentType,
  FtkWorkforcePlanItem,
  SppdUnitWork,
} from '../../types';
import {
  FTK_FULFILLMENT_TYPES,
  FTK_PERIODE_OPTIONS,
  FTK_PLAN_STATUS_OPTIONS,
  FTK_UNITS,
} from '../../data/ftkConstants';
import { EvaluatedFtkFormation } from '../../lib/ftkEngine';
import { isEmployeeActiveInOrg } from '../../data/orgUnits';

interface FtkPlanModalProps {
  open: boolean;
  editing: FtkWorkforcePlanItem | null;
  scenarioId: string;
  evaluatedFormations: EvaluatedFtkFormation[];
  employees: Employee[];
  masterConfig: FtkMasterConfig;
  defaultFormation?: EvaluatedFtkFormation | null;
  onClose: () => void;
  onSave: (
    data: Omit<
      FtkWorkforcePlanItem,
      'id' | 'planId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: FtkWorkforcePlanItem | null
  ) => Promise<void>;
}

const FtkPlanModal: React.FC<FtkPlanModalProps> = ({
  open,
  editing,
  scenarioId,
  evaluatedFormations,
  employees,
  masterConfig,
  defaultFormation,
  onClose,
  onSave,
}) => {
  const [formationId, setFormationId] = useState<string>('');
  const [unitKerja, setUnitKerja] = useState<SppdUnitWork>('UP Kapuas');
  const [bidang, setBidang] = useState('Bidang Operasi');
  const [namaJabatan, setNamaJabatan] = useState('');
  const [rencanaPemenuhan, setRencanaPemenuhan] = useState<number>(1);
  const [jenisPemenuhan, setJenisPemenuhan] =
    useState<FtkWorkforceFulfillmentType>('Rekrutmen Pegawai');
  const [targetTahun, setTargetTahun] = useState<number>(2026);
  const [targetPeriode, setTargetPeriode] = useState<string>('TW I');
  const [statusUsulan, setStatusUsulan] = useState<FtkPlanProposalStatus>('Draft');
  const [kandidatEmployeeId, setKandidatEmployeeId] = useState<string>('');
  const [kandidatNama, setKandidatNama] = useState<string>('');
  const [catatan, setCatatan] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setFormationId(editing.formationId || '');
      setUnitKerja(editing.unitKerja);
      setBidang(editing.bidang);
      setNamaJabatan(editing.namaJabatan);
      setRencanaPemenuhan(editing.rencanaPemenuhan || 1);
      setJenisPemenuhan(editing.jenisPemenuhan);
      setTargetTahun(editing.targetTahun || 2026);
      setTargetPeriode(editing.targetPeriode || 'TW I');
      setStatusUsulan(editing.statusUsulan);
      setKandidatEmployeeId(editing.kandidatEmployeeId || '');
      setKandidatNama(editing.kandidatNama || '');
      setCatatan(editing.catatan || '');
    } else if (defaultFormation) {
      setFormationId(defaultFormation.formation.formationId);
      setUnitKerja(defaultFormation.formation.unitKerja);
      setBidang(defaultFormation.formation.bidang);
      setNamaJabatan(defaultFormation.formation.namaJabatan);
      setRencanaPemenuhan(Math.max(1, defaultFormation.gap));
      setJenisPemenuhan('Rekrutmen Pegawai');
      setTargetTahun(2026);
      setTargetPeriode('TW I');
      setStatusUsulan('Draft');
      setKandidatEmployeeId('');
      setKandidatNama('');
      setCatatan('');
    } else {
      setFormationId('');
      setUnitKerja('UP Kapuas');
      setBidang(masterConfig.bidangOptions[2] || 'Bidang Operasi');
      setNamaJabatan('');
      setRencanaPemenuhan(1);
      setJenisPemenuhan('Rekrutmen Pegawai');
      setTargetTahun(masterConfig.targetYearOptions[0] || 2026);
      setTargetPeriode('TW I');
      setStatusUsulan('Draft');
      setKandidatEmployeeId('');
      setKandidatNama('');
      setCatatan('');
    }
  }, [open, editing, defaultFormation, masterConfig]);

  const linkedFormation = useMemo(
    () => evaluatedFormations.find((ev) => ev.formation.formationId === formationId) || null,
    [evaluatedFormations, formationId]
  );

  const activeEmployees = useMemo(
    () =>
      employees
        .filter(isEmployeeActiveInOrg)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [employees]
  );

  if (!open) return null;

  const handleSelectFormation = (nextId: string) => {
    setFormationId(nextId);
    const found = evaluatedFormations.find((ev) => ev.formation.formationId === nextId);
    if (found) {
      setUnitKerja(found.formation.unitKerja);
      setBidang(found.formation.bidang);
      setNamaJabatan(found.formation.namaJabatan);
      if (!editing && found.gap > 0) {
        setRencanaPemenuhan(found.gap);
      }
    }
  };

  const handleSelectEmployeeCandidate = (empId: string) => {
    setKandidatEmployeeId(empId);
    if (!empId) return;
    const emp = activeEmployees.find((e) => e.id === empId);
    if (emp) {
      setKandidatNama(`${emp.fullName} (${emp.nip})`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaJabatan.trim()) {
      setError('Nama Jabatan wajib diisi.');
      return;
    }
    if (rencanaPemenuhan <= 0) {
      setError('Jumlah rencana pemenuhan minimal 1.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          scenarioId,
          formationId: formationId || null,
          unitKerja,
          bidang: bidang.trim() || 'Penempatan Umum',
          namaJabatan: namaJabatan.trim(),
          rencanaPemenuhan: Math.max(1, Math.round(rencanaPemenuhan)),
          jenisPemenuhan,
          targetTahun: Math.round(targetTahun),
          targetPeriode,
          statusUsulan,
          kandidatNama: kandidatNama.trim() || null,
          kandidatEmployeeId: kandidatEmployeeId || null,
          catatan: catatan.trim() || null,
        },
        editing
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan rencana kebutuhan pegawai.');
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
              {editing ? 'Edit Rencana Kebutuhan Pegawai' : 'Tambah Rencana Pemenuhan FTK'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Proyeksikan pemenuhan GAP formasi untuk tahun 2026–2027 beserta skema mutasi/rekrutmen.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Tautkan ke Formasi Master FTK Ideal (Opsional)
            </label>
            <select
              value={formationId}
              onChange={(e) => handleSelectFormation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
            >
              <option value="">-- Input Jabatan Manual / Formasi Baru --</option>
              {evaluatedFormations.map((ev) => (
                <option key={ev.formation.formationId} value={ev.formation.formationId}>
                  [{ev.formation.unitKerja}] {ev.formation.namaJabatan} — Ideal {ev.formation.ftkIdeal} / Eksisting {ev.effectiveEksisting} (GAP: {ev.gap})
                </option>
              ))}
            </select>
          </div>

          {linkedFormation && (
            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">FTK Ideal</p>
                <p className="font-extrabold text-[#173B65] dark:text-white tabular-nums">
                  {linkedFormation.formation.ftkIdeal} Orang
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">FTK Eksisting</p>
                <p className="font-extrabold text-[#173B65] dark:text-white tabular-nums">
                  {linkedFormation.effectiveEksisting} Orang
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">GAP Saat Ini</p>
                <p className="font-extrabold text-red-600 dark:text-red-400 tabular-nums">
                  {linkedFormation.gap} Orang
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Unit Kerja *
              </label>
              <select
                value={unitKerja}
                onChange={(e) => setUnitKerja(e.target.value as SppdUnitWork)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {FTK_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Bidang *
              </label>
              <input
                list="ftk-plan-bidang"
                value={bidang}
                onChange={(e) => setBidang(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
              />
              <datalist id="ftk-plan-bidang">
                {masterConfig.bidangOptions.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Nama Jabatan / Formasi *
              </label>
              <input
                type="text"
                value={namaJabatan}
                onChange={(e) => setNamaJabatan(e.target.value)}
                placeholder="Nama jabatan yang akan dipenuhi"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Jumlah Rencana (Org) *
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                value={rencanaPemenuhan}
                onChange={(e) => setRencanaPemenuhan(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Jenis Pemenuhan *
              </label>
              <select
                value={jenisPemenuhan}
                onChange={(e) => setJenisPemenuhan(e.target.value as FtkWorkforceFulfillmentType)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {FTK_FULFILLMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Status Usulan *
              </label>
              <select
                value={statusUsulan}
                onChange={(e) => setStatusUsulan(e.target.value as FtkPlanProposalStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {FTK_PLAN_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Target Tahun *
              </label>
              <select
                value={targetTahun}
                onChange={(e) => setTargetTahun(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              >
                {Array.from(new Set([...masterConfig.targetYearOptions, 2026, 2027, 2028]))
                  .sort((a, b) => a - b)
                  .map((yr) => (
                    <option key={yr} value={yr}>
                      Tahun {yr}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Target Periode / Gelombang *
              </label>
              <input
                list="ftk-periode-options"
                value={targetPeriode}
                onChange={(e) => setTargetPeriode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
              <datalist id="ftk-periode-options">
                {FTK_PERIODE_OPTIONS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Pilih Kandidat dari SIMAP (Opsional)
              </label>
              <select
                value={kandidatEmployeeId}
                onChange={(e) => handleSelectEmployeeCandidate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
              >
                <option value="">-- Tidak / Ketik Manual di Sebelah --</option>
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.nip}) — {emp.unitPelaksana}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Nama Pegawai Pengganti / Kandidat
              </label>
              <input
                type="text"
                value={kandidatNama}
                onChange={(e) => setKandidatNama(e.target.value)}
                placeholder="Ketik manual jika kandidat eksternal / belum ada"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Keterangan / Catatan Rencana
            </label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan urgensi pemenuhan, sertifikasi yang dibutuhkan, atau proyeksi mutasi..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
            />
          </div>

          {linkedFormation && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
              <Sparkles size={15} className="shrink-0" />
              <span>
                Simulasi setelah rencana ini: Eksisting menjadi{' '}
                <strong className="tabular-nums">
                  {linkedFormation.effectiveEksisting + rencanaPemenuhan}
                </strong>{' '}
                dari Ideal{' '}
                <strong className="tabular-nums">{linkedFormation.formation.ftkIdeal}</strong> (Sisa GAP:{' '}
                <strong className="tabular-nums">
                  {linkedFormation.formation.ftkIdeal -
                    (linkedFormation.effectiveEksisting + rencanaPemenuhan)}
                </strong>
                ).
              </span>
            </div>
          )}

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
              {editing ? 'Simpan Perubahan' : 'Simpan Rencana'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FtkPlanModal;
