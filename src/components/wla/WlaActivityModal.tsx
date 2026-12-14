import React, { useEffect, useMemo, useState } from 'react';
import { X, Calculator, Save, Loader2, Upload } from 'lucide-react';
import { Employee, SppdUnitWork, WlaActivity } from '../../types';
import {
  getAllBidangOptionsForUnit,
  getBidangStructureForUnit,
  WLA_SATUAN_OPTIONS,
  WLA_UNITS,
} from '../../data/wlaConstants';
import {
  FTK_DEFAULT_GRADE_OPTIONS,
  FTK_DEFAULT_JABATAN_TEMPLATES,
  FTK_DEFAULT_JENJANG_OPTIONS,
  FTK_NEW_STO_CATALOG,
} from '../../data/ftkConstants';
import { computeActivityWorkhourMinutes } from '../../lib/wlaEngine';

interface WlaActivityModalProps {
  open: boolean;
  editing: WlaActivity | null;
  defaultUnit: SppdUnitWork;
  nextNomorUrut: number;
  employees?: Employee[];
  onOpenExcelImport?: () => void;
  onClose: () => void;
  onSave: (
    input: Omit<
      WlaActivity,
      | 'id'
      | 'activityId'
      | 'studyId'
      | 'dedupeKey'
      | 'totalWorkhourMenit'
      | 'createdByUid'
      | 'createdByName'
      | 'updatedByUid'
      | 'updatedByName'
      | 'createdAt'
      | 'updatedAt'
    >,
    existing?: WlaActivity | null
  ) => Promise<void>;
}

const normalizeKey = (val?: string | null) =>
  String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');

const WlaActivityModal: React.FC<WlaActivityModalProps> = ({
  open,
  editing,
  defaultUnit,
  nextNomorUrut,
  employees = [],
  onOpenExcelImport,
  onClose,
  onSave,
}) => {
  const [nomorUrut, setNomorUrut] = useState(nextNomorUrut);
  const [unitKerja, setUnitKerja] = useState<SppdUnitWork>(defaultUnit);
  const [bidang, setBidang] = useState('');
  const [subBidang, setSubBidang] = useState('');
  const [namaJabatan, setNamaJabatan] = useState('');
  const [jenjangJabatan, setJenjangJabatan] = useState('Generalist 2');
  const [positionGrade, setPositionGrade] = useState('11');
  const [uraianJabatan, setUraianJabatan] = useState('');
  const [targetKinerja, setTargetKinerja] = useState('');
  const [namaAktivitas, setNamaAktivitas] = useState('');
  const [frekuensiPerTahun, setFrekuensiPerTahun] = useState(240);
  const [satuanPekerjaan, setSatuanPekerjaan] = useState('Laporan');
  const [waktuMenit, setWaktuMenit] = useState(60);
  const [jumlahPersonelDibutuhkan, setJumlahPersonelDibutuhkan] = useState(1);
  const [hasilKerjaOutput, setHasilKerjaOutput] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (editing) {
      setNomorUrut(editing.nomorUrut || nextNomorUrut);
      setUnitKerja(editing.unitKerja);
      setBidang(editing.bidang);
      setSubBidang(editing.subBidang || '-');
      setNamaJabatan(editing.namaJabatan);
      setJenjangJabatan(editing.jenjangJabatan || 'Generalist 2');
      setPositionGrade(editing.positionGrade || '-');
      setUraianJabatan(editing.uraianJabatan || '');
      setTargetKinerja(editing.targetKinerja || '');
      setNamaAktivitas(editing.namaAktivitas);
      setFrekuensiPerTahun(editing.frekuensiPerTahun);
      setSatuanPekerjaan(editing.satuanPekerjaan || 'Kegiatan');
      setWaktuMenit(editing.waktuMenit);
      setJumlahPersonelDibutuhkan(editing.jumlahPersonelDibutuhkan);
      setHasilKerjaOutput(editing.hasilKerjaOutput || '');
      setKeterangan(editing.keterangan || '');
    } else {
      const defBidang = defaultUnit === 'UP Kapuas' ? 'Operasi' : 'Operasi UL';
      const firstSto = FTK_NEW_STO_CATALOG.find((item) => item.unitKerja === defaultUnit);
      setNomorUrut(nextNomorUrut);
      setUnitKerja(defaultUnit);
      setBidang(firstSto?.bidang || defBidang);
      setSubBidang(firstSto?.subBidang || '-');
      setNamaJabatan('');
      setJenjangJabatan('Generalist 2');
      setPositionGrade('11');
      setUraianJabatan('');
      setTargetKinerja('');
      setNamaAktivitas('');
      setFrekuensiPerTahun(240);
      setSatuanPekerjaan('Laporan');
      setWaktuMenit(90);
      setJumlahPersonelDibutuhkan(1);
      setHasilKerjaOutput('');
      setKeterangan('');
    }
  }, [open, editing, defaultUnit, nextNomorUrut]);

  const activeEmployees = useMemo(
    () => employees.filter((emp) => !emp.status || emp.status === 'Active'),
    [employees]
  );

  const jabatanOptions = useMemo(() => {
    const unitFirstSto = FTK_NEW_STO_CATALOG.filter((item) => item.unitKerja === unitKerja).map(
      (item) => item.namaJabatan
    );
    const simapUnitPositions = activeEmployees
      .filter((emp) => !emp.unitWork || emp.unitWork === unitKerja)
      .map((emp) => emp.positionName)
      .filter(Boolean);
    const simapAllPositions = activeEmployees
      .map((emp) => emp.positionName)
      .filter(Boolean);
    return Array.from(
      new Set([
        ...(namaJabatan ? [namaJabatan] : []),
        ...unitFirstSto,
        ...simapUnitPositions,
        ...simapAllPositions,
        ...FTK_DEFAULT_JABATAN_TEMPLATES,
      ])
    );
  }, [unitKerja, activeEmployees, namaJabatan]);

  const handleSelectOrTypeJabatan = (nextJabatan: string) => {
    setNamaJabatan(nextJabatan);
    if (editing) return;
    const target = normalizeKey(nextJabatan);
    if (!target) return;

    const stoMatch =
      FTK_NEW_STO_CATALOG.find(
        (item) => item.unitKerja === unitKerja && normalizeKey(item.namaJabatan) === target
      ) ||
      FTK_NEW_STO_CATALOG.find((item) => normalizeKey(item.namaJabatan) === target);

    if (stoMatch) {
      setBidang(stoMatch.bidang);
      setSubBidang(stoMatch.subBidang);
      setJenjangJabatan(stoMatch.jenjangJabatan);
      setPositionGrade(stoMatch.positionGrade);
      return;
    }

    const empMatch =
      activeEmployees.find(
        (emp) => emp.unitWork === unitKerja && normalizeKey(emp.positionName) === target
      ) || activeEmployees.find((emp) => normalizeKey(emp.positionName) === target);

    if (empMatch) {
      if (empMatch.bidang) setBidang(empMatch.bidang);
      if (empMatch.subBidang) setSubBidang(empMatch.subBidang);
      if (empMatch.jenjangJabatan) setJenjangJabatan(empMatch.jenjangJabatan);
      if (empMatch.positionGrade) setPositionGrade(empMatch.positionGrade);
    }
  };

  const bidangOptions = useMemo(() => {
    const stoBidangs = FTK_NEW_STO_CATALOG.filter((item) => item.unitKerja === unitKerja).map(
      (item) => item.bidang
    );
    const empBidangs = activeEmployees
      .filter((emp) => !emp.unitWork || emp.unitWork === unitKerja)
      .map((emp) => emp.bidang)
      .filter((b): b is string => Boolean(b && b.trim()));
    const opts = Array.from(
      new Set([
        ...stoBidangs,
        ...empBidangs,
        ...getAllBidangOptionsForUnit(unitKerja),
      ])
    );
    if (bidang && !opts.includes(bidang)) return [bidang, ...opts];
    return opts;
  }, [unitKerja, bidang, activeEmployees]);

  const subBidangOptions = useMemo(() => {
    const stoSubs = FTK_NEW_STO_CATALOG.filter(
      (item) => item.unitKerja === unitKerja && (!bidang || item.bidang === bidang)
    ).map((item) => item.subBidang);
    const empSubs = activeEmployees
      .filter(
        (emp) =>
          (!emp.unitWork || emp.unitWork === unitKerja) &&
          (!bidang || emp.bidang === bidang)
      )
      .map((emp) => emp.subBidang)
      .filter((s): s is string => Boolean(s && s.trim()));
    const struct = getBidangStructureForUnit(unitKerja);
    const matched = struct.find((b) => b.bidang === bidang);
    const list = Array.from(
      new Set([...stoSubs, ...empSubs, ...(matched ? matched.subBidangs : []), '-'])
    );
    if (subBidang && !list.includes(subBidang)) return [subBidang, ...list];
    return list;
  }, [unitKerja, bidang, subBidang, activeEmployees]);

  const jenjangOptions = useMemo(() => {
    const empJenjang = activeEmployees
      .map((emp) => emp.jenjangJabatan)
      .filter((j): j is string => Boolean(j && j.trim()));
    return Array.from(
      new Set([...(jenjangJabatan ? [jenjangJabatan] : []), ...FTK_DEFAULT_JENJANG_OPTIONS, ...empJenjang])
    );
  }, [activeEmployees, jenjangJabatan]);

  const gradeOptions = useMemo(() => {
    const empGrades = activeEmployees
      .map((emp) => emp.positionGrade)
      .filter((g): g is string => Boolean(g && g.trim()));
    return Array.from(
      new Set([...(positionGrade ? [positionGrade] : []), ...FTK_DEFAULT_GRADE_OPTIONS, ...empGrades])
    );
  }, [activeEmployees, positionGrade]);

  const liveWorkhourMenit = useMemo(
    () => computeActivityWorkhourMinutes(frekuensiPerTahun, waktuMenit, jumlahPersonelDibutuhkan),
    [frekuensiPerTahun, waktuMenit, jumlahPersonelDibutuhkan]
  );
  const liveWorkhourJam = Math.round((liveWorkhourMenit / 60) * 100) / 100;

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaJabatan.trim()) {
      setErrorMsg('Nama Jabatan wajib diisi.');
      return;
    }
    if (!namaAktivitas.trim()) {
      setErrorMsg('Nama Aktivitas / Pekerjaan wajib diisi.');
      return;
    }
    if (frekuensiPerTahun < 0 || waktuMenit < 0 || jumlahPersonelDibutuhkan <= 0) {
      setErrorMsg('Frekuensi dan waktu tidak boleh negatif; jumlah personel harus > 0.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      await onSave(
        {
          nomorUrut,
          unitKerja,
          bidang: bidang.trim() || 'Operasi',
          subBidang: subBidang.trim() || '-',
          namaJabatan: namaJabatan.trim(),
          jenjangJabatan: jenjangJabatan.trim() || 'Generalist 2',
          positionGrade: positionGrade.trim() || '-',
          uraianJabatan: uraianJabatan.trim(),
          targetKinerja: targetKinerja.trim(),
          namaAktivitas: namaAktivitas.trim(),
          frekuensiPerTahun,
          satuanPekerjaan: satuanPekerjaan.trim() || 'Kegiatan',
          waktuMenit,
          jumlahPersonelDibutuhkan,
          hasilKerjaOutput: hasilKerjaOutput.trim(),
          keterangan: keterangan.trim() || null,
          isActive: true,
        },
        editing
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan aktivitas WLA.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-4xl w-full overflow-hidden my-6">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#F8FBFD] dark:bg-[#11223B]">
          <div>
            <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
              {editing ? 'Edit Aktivitas Beban Kerja (WLA)' : 'Tambah Aktivitas Beban Kerja Baru'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Atribut form diselaraskan dengan Data Pegawai SIMAP &amp; katalog jabatan. Total Workhour dihitung otomatis.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!editing && onOpenExcelImport && (
              <button
                type="button"
                onClick={onOpenExcelImport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
              >
                <Upload size={13} />
                Upload Excel WLA
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 max-h-[78vh] overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Live Workhour Formula Banner */}
          <div className="p-4 rounded-xl bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0072BC] text-white flex items-center justify-center">
                <Calculator size={17} />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                  Kalkulasi Otomatis Total Workhour
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {frekuensiPerTahun.toLocaleString('id-ID')} × {waktuMenit.toLocaleString('id-ID')} mnt × {jumlahPersonelDibutuhkan} org
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-extrabold text-[#173B65] dark:text-white tabular-nums">
                {liveWorkhourMenit.toLocaleString('id-ID')} Menit/Thn
              </p>
              <p className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                {liveWorkhourJam.toLocaleString('id-ID')} Jam / Manhour per Tahun
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Nomor Urut
              </label>
              <input
                type="number"
                min={1}
                value={nomorUrut}
                onChange={(e) => setNomorUrut(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Unit Kerja *
              </label>
              <select
                value={unitKerja}
                onChange={(e) => {
                  const nextUnit = e.target.value as SppdUnitWork;
                  setUnitKerja(nextUnit);
                  const firstSto = FTK_NEW_STO_CATALOG.find((item) => item.unitKerja === nextUnit);
                  if (firstSto) {
                    setBidang(firstSto.bidang);
                    setSubBidang(firstSto.subBidang);
                  } else {
                    const struct = getBidangStructureForUnit(nextUnit);
                    if (struct[0]) {
                      setBidang(struct[0].bidang);
                      setSubBidang(struct[0].subBidangs[0] || '-');
                    }
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {WLA_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Bidang *
              </label>
              <select
                value={bidang}
                onChange={(e) => {
                  const nextBidang = e.target.value;
                  setBidang(nextBidang);
                  const stoSub = FTK_NEW_STO_CATALOG.find(
                    (item) => item.unitKerja === unitKerja && item.bidang === nextBidang
                  );
                  if (stoSub) {
                    setSubBidang(stoSub.subBidang);
                  } else {
                    const struct = getBidangStructureForUnit(unitKerja);
                    const matched = struct.find((b) => b.bidang === nextBidang);
                    if (matched?.subBidangs[0]) setSubBidang(matched.subBidangs[0]);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {bidangOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Subbidang
              </label>
              <select
                value={subBidang}
                onChange={(e) => setSubBidang(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {subBidangOptions.map((sb) => (
                  <option key={sb} value={sb}>
                    {sb}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Nama Jabatan * (Ketik atau pilih dari Data Pegawai)
              </label>
              <input
                type="text"
                list="wla-jabatan-templates"
                value={namaJabatan}
                onChange={(e) => handleSelectOrTypeJabatan(e.target.value)}
                placeholder="Pilih atau ketik nama jabatan..."
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
              <datalist id="wla-jabatan-templates">
                {jabatanOptions.map((tpl) => (
                  <option key={tpl} value={tpl} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Jenjang Jabatan
              </label>
              <select
                value={jenjangJabatan}
                onChange={(e) => setJenjangJabatan(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {jenjangOptions.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Position Grade
              </label>
              <select
                value={positionGrade}
                onChange={(e) => setPositionGrade(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {gradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
                <option value="-">-</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Uraian Jabatan
              </label>
              <textarea
                rows={2}
                value={uraianJabatan}
                onChange={(e) => setUraianJabatan(e.target.value)}
                placeholder="Ringkasan tanggung jawab jabatan..."
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Target Kinerja (KPI)
              </label>
              <textarea
                rows={2}
                value={targetKinerja}
                onChange={(e) => setTargetKinerja(e.target.value)}
                placeholder="Contoh: Realisasi PM >= 98% & Zero Accident"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Nama Aktivitas / Pekerjaan *
              </label>
              <input
                type="text"
                value={namaAktivitas}
                onChange={(e) => setNamaAktivitas(e.target.value)}
                placeholder="Contoh: Eksekusi Preventive Maintenance (P1–P5) & Overhaul Ringan Mesin"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Frekuensi / Tahun *
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={frekuensiPerTahun}
                onChange={(e) => setFrekuensiPerTahun(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Satuan Pekerjaan *
              </label>
              <select
                value={satuanPekerjaan}
                onChange={(e) => setSatuanPekerjaan(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {WLA_SATUAN_OPTIONS.map((sat) => (
                  <option key={sat} value={sat}>
                    {sat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Waktu / Tugas (Menit) *
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={waktuMenit}
                onChange={(e) => setWaktuMenit(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Jml Personel Dibutuhkan *
              </label>
              <input
                type="number"
                min={0.5}
                step="any"
                value={jumlahPersonelDibutuhkan}
                onChange={(e) =>
                  setJumlahPersonelDibutuhkan(Math.max(0.5, Number(e.target.value) || 1))
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Hasil Kerja / Output
              </label>
              <input
                type="text"
                value={hasilKerjaOutput}
                onChange={(e) => setHasilKerjaOutput(e.target.value)}
                placeholder="Contoh: Laporan inspeksi & Work Order selesai"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Keterangan Tambahan
              </label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan metode kerja / shift / regulasi"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {editing ? 'Simpan Perubahan' : 'Simpan Aktivitas'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default WlaActivityModal;
