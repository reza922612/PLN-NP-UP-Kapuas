import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Calculator,
  Save,
  Loader2,
  Upload,
  Plus,
  Trash2,
  Building2,
  FileSpreadsheet,
  Info,
} from 'lucide-react';
import { Employee, SppdUnitWork, TadEmployee, WlaActivity } from '../../types';
import {
  getAllBidangOptionsForUnit,
  getBidangStructureForUnit,
  getPlantsForWlaUnit,
  WLA_ACTIVITY_CATEGORIES,
  WLA_SATUAN_OPTIONS,
  WLA_UNITS,
} from '../../data/wlaConstants';
import {
  isEmployeeActiveInOrg,
  resolveEmployeeBidang,
  resolveEmployeeUnit,
} from '../../data/orgUnits';
import {
  FTK_DEFAULT_GRADE_OPTIONS,
  FTK_DEFAULT_JABATAN_TEMPLATES,
  FTK_DEFAULT_JENJANG_OPTIONS,
  FTK_NEW_STO_CATALOG,
} from '../../data/ftkConstants';
import { computeActivityWorkhourMinutes } from '../../lib/wlaEngine';
import { cn } from '../../lib/utils';

export type WlaActivitySaveInput = Omit<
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
>;

interface WlaActivityModalProps {
  open: boolean;
  editing: WlaActivity | null;
  defaultUnit: SppdUnitWork;
  nextNomorUrut: number;
  employees?: Employee[];
  tadEmployees?: TadEmployee[];
  onOpenExcelImport?: () => void;
  onClose: () => void;
  onSave: (input: WlaActivitySaveInput, existing?: WlaActivity | null) => Promise<void>;
  onSaveBatch?: (inputs: WlaActivitySaveInput[]) => Promise<void>;
}

interface TemplateActivityDraftRow {
  rowKey: string;
  nomorUrut: number;
  namaAktivitas: string;
  mulChecked: boolean;
  tlChecked: boolean;
  staffChecked: boolean;
  hasilKerjaOutput: string;
  frekuensiPerTahun: number;
  satuanPekerjaan: string;
  waktuMenit: number;
  jumlahPersonelDibutuhkan: number;
  kategoriAktivitas: string;
}

const normalizeKey = (val?: string | null) =>
  String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');

const makeBlankRow = (
  nomorUrut: number,
  kategoriAktivitas = 'Aktivitas Rutin'
): TemplateActivityDraftRow => ({
  rowKey: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  nomorUrut,
  namaAktivitas: '',
  mulChecked: false,
  tlChecked: false,
  staffChecked: true,
  hasilKerjaOutput: '',
  frekuensiPerTahun: 12,
  satuanPekerjaan: 'Laporan',
  waktuMenit: 60,
  jumlahPersonelDibutuhkan: 1,
  kategoriAktivitas,
});

const WlaActivityModal: React.FC<WlaActivityModalProps> = ({
  open,
  editing,
  defaultUnit,
  nextNomorUrut,
  employees = [],
  tadEmployees = [],
  onOpenExcelImport,
  onClose,
  onSave,
  onSaveBatch,
}) => {
  // Kop Dokumen / Header Jabatan (Sesuai baris 2-11 template REKAP AKTIVITAS)
  const [unitKerja, setUnitKerja] = useState<SppdUnitWork>(defaultUnit);
  const [bidang, setBidang] = useState('');
  const [subBidang, setSubBidang] = useState('');
  const [lokasiPembangkit, setLokasiPembangkit] = useState('');
  const [kategoriAktivitas, setKategoriAktivitas] = useState('Aktivitas Rutin');
  const [namaJabatan, setNamaJabatan] = useState('');
  const [jenjangJabatan, setJenjangJabatan] = useState('Generalist 2');
  const [positionGrade, setPositionGrade] = useState('F6');
  const [uraianJabatan, setUraianJabatan] = useState('Uraian Jabatan dari Job Desk UP Kapuas');
  const [targetKinerja, setTargetKinerja] = useState('');

  // Kode Template Role Baris 10–11 (SPVA | SPV D | F6)
  const [mulCode, setMulCode] = useState('SPVA');
  const [tlCode, setTlCode] = useState('SPV D');
  const [staffCode, setStaffCode] = useState('F6');
  const [staffColumnLabel, setStaffColumnLabel] = useState('STAFF PEMELIHARAAN');

  // Single-row state (used in Edit Mode)
  const [nomorUrut, setNomorUrut] = useState(nextNomorUrut);
  const [roleMul, setRoleMul] = useState('');
  const [roleTeamLeader, setRoleTeamLeader] = useState('');
  const [roleStaff, setRoleStaff] = useState('');
  const [namaAktivitas, setNamaAktivitas] = useState('');
  const [frekuensiPerTahun, setFrekuensiPerTahun] = useState(240);
  const [satuanPekerjaan, setSatuanPekerjaan] = useState('Laporan');
  const [waktuMenit, setWaktuMenit] = useState(60);
  const [jumlahPersonelDibutuhkan, setJumlahPersonelDibutuhkan] = useState(1);
  const [hasilKerjaOutput, setHasilKerjaOutput] = useState('');
  const [keterangan, setKeterangan] = useState('');

  // Multi-row spreadsheet state (used in Create Mode)
  const [draftRows, setDraftRows] = useState<TemplateActivityDraftRow[]>([]);
  const [showTemplateNotes, setShowTemplateNotes] = useState(false);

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
      setLokasiPembangkit(
        editing.lokasiPembangkit || getPlantsForWlaUnit(editing.unitKerja)[0] || ''
      );
      setKategoriAktivitas(editing.kategoriAktivitas || 'Aktivitas Rutin');
      setNamaJabatan(editing.namaJabatan);
      setJenjangJabatan(editing.jenjangJabatan || 'Generalist 2');
      setPositionGrade(editing.positionGrade || '-');
      setRoleMul(editing.roleMul || '');
      setRoleTeamLeader(editing.roleTeamLeader || '');
      setRoleStaff(editing.roleStaff || '');
      setUraianJabatan(editing.uraianJabatan || '');
      setTargetKinerja(editing.targetKinerja || '');
      setNamaAktivitas(editing.namaAktivitas);
      setFrekuensiPerTahun(editing.frekuensiPerTahun);
      setSatuanPekerjaan(editing.satuanPekerjaan || 'Kegiatan');
      setWaktuMenit(editing.waktuMenit);
      setJumlahPersonelDibutuhkan(editing.jumlahPersonelDibutuhkan);
      setHasilKerjaOutput(editing.hasilKerjaOutput || '');
      setKeterangan(editing.keterangan || '');
      setMulCode('SPVA');
      setTlCode('SPV D');
      setStaffCode(editing.positionGrade && editing.positionGrade !== '-' ? editing.positionGrade : 'F6');
      setStaffColumnLabel(
        editing.bidang
          ? `STAFF ${editing.bidang.replace(/^Bidang\s+/i, '').toUpperCase()}`
          : 'STAFF PELAKSANA'
      );
    } else {
      const firstSto = FTK_NEW_STO_CATALOG.find((item) => item.unitKerja === defaultUnit);
      const defBidang = firstSto?.bidang || 'Bidang Operasi';
      setNomorUrut(nextNomorUrut);
      setUnitKerja(defaultUnit);
      setBidang(defBidang);
      setSubBidang(firstSto?.subBidang || '-');
      setLokasiPembangkit(getPlantsForWlaUnit(defaultUnit)[0] || '');
      setKategoriAktivitas('Aktivitas Rutin');
      setNamaJabatan('');
      setJenjangJabatan('Generalist 2');
      setPositionGrade('F6');
      setRoleMul('');
      setRoleTeamLeader('');
      setRoleStaff('');
      setUraianJabatan('Uraian Jabatan dari Job Desk UP Kapuas');
      setTargetKinerja('');
      setMulCode('SPVA');
      setTlCode('SPV D');
      setStaffCode('F6');
      setStaffColumnLabel(
        `STAFF ${defBidang.replace(/^Bidang\s+/i, '').toUpperCase()}`
      );
      setKeterangan('');
      setDraftRows([
        makeBlankRow(nextNomorUrut, 'Aktivitas Rutin'),
        makeBlankRow(nextNomorUrut + 1, 'Aktivitas Rutin'),
        makeBlankRow(nextNomorUrut + 2, 'Aktivitas Rutin'),
      ]);
    }
  }, [open, editing, defaultUnit, nextNomorUrut]);

  const activeEmployees = useMemo(
    () => employees.filter(isEmployeeActiveInOrg),
    [employees]
  );

  const activeTad = useMemo(
    () => tadEmployees.filter((t) => t.statusAktif !== 'Nonaktif'),
    [tadEmployees]
  );

  const plantOptions = useMemo(() => {
    const base = getPlantsForWlaUnit(unitKerja);
    if (lokasiPembangkit && !base.includes(lokasiPembangkit)) {
      return [lokasiPembangkit, ...base];
    }
    return base;
  }, [unitKerja, lokasiPembangkit]);

  const jabatanOptions = useMemo(() => {
    const unitFirstSto = FTK_NEW_STO_CATALOG.filter((item) => item.unitKerja === unitKerja).map(
      (item) => item.namaJabatan
    );
    const simapUnitPositions = activeEmployees
      .filter((emp) => resolveEmployeeUnit(emp) === unitKerja)
      .map((emp) => emp.jabatanLengkap)
      .filter(Boolean);
    const simapAllPositions = activeEmployees
      .map((emp) => emp.jabatanLengkap)
      .filter(Boolean);
    const tadPositions = activeTad
      .filter((t) => !t.unitKerja || t.unitKerja === unitKerja)
      .map((t) => t.jabatan)
      .filter(Boolean);
    return Array.from(
      new Set([
        ...(namaJabatan ? [namaJabatan] : []),
        ...unitFirstSto,
        ...simapUnitPositions,
        ...tadPositions,
        ...simapAllPositions,
        ...FTK_DEFAULT_JABATAN_TEMPLATES,
      ])
    );
  }, [unitKerja, activeEmployees, activeTad, namaJabatan]);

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
      setStaffColumnLabel(`STAFF ${stoMatch.bidang.replace(/^Bidang\s+/i, '').toUpperCase()}`);
      return;
    }

    const empMatch =
      activeEmployees.find(
        (emp) =>
          resolveEmployeeUnit(emp) === unitKerja &&
          normalizeKey(emp.jabatanLengkap) === target
      ) || activeEmployees.find((emp) => normalizeKey(emp.jabatanLengkap) === target);

    if (empMatch) {
      const empBid = resolveEmployeeBidang(empMatch);
      if (empBid) {
        setBidang(empBid);
        setStaffColumnLabel(`STAFF ${empBid.replace(/^Bidang\s+/i, '').toUpperCase()}`);
      }
      if (empMatch.subUnit) setSubBidang(empMatch.subUnit);
      if (empMatch.jenjangJabatan) setJenjangJabatan(empMatch.jenjangJabatan);
      if (empMatch.positionGrade) setPositionGrade(empMatch.positionGrade);
      return;
    }

    const tadMatch = activeTad.find((t) => normalizeKey(t.jabatan) === target);
    if (tadMatch && tadMatch.bidang) {
      setBidang(tadMatch.bidang);
      setStaffColumnLabel(`STAFF ${tadMatch.bidang.replace(/^Bidang\s+/i, '').toUpperCase()}`);
    }
  };

  const bidangOptions = useMemo(() => {
    const empBidangs = activeEmployees
      .filter((emp) => resolveEmployeeUnit(emp) === unitKerja)
      .map((emp) => resolveEmployeeBidang(emp))
      .filter((b): b is string => Boolean(b && b.trim()));
    const tadBidangs = activeTad
      .filter((t) => t.unitKerja === unitKerja)
      .map((t) => t.bidang)
      .filter((b): b is string => Boolean(b && b.trim()));
    const opts = Array.from(
      new Set([
        ...getAllBidangOptionsForUnit(unitKerja),
        ...empBidangs,
        ...tadBidangs,
      ])
    );
    if (bidang && !opts.includes(bidang)) return [bidang, ...opts];
    return opts;
  }, [unitKerja, bidang, activeEmployees, activeTad]);

  const subBidangOptions = useMemo(() => {
    const stoSubs = FTK_NEW_STO_CATALOG.filter(
      (item) => item.unitKerja === unitKerja && (!bidang || item.bidang === bidang)
    ).map((item) => item.subBidang);
    const empSubs = activeEmployees
      .filter(
        (emp) =>
          resolveEmployeeUnit(emp) === unitKerja &&
          (!bidang || resolveEmployeeBidang(emp) === bidang)
      )
      .map((emp) => emp.subUnit)
      .filter((s): s is string => Boolean(s && s.trim()));
    const struct = getBidangStructureForUnit(unitKerja);
    const matched = struct.find((b) => b.bidang === bidang);
    const list = Array.from(
      new Set([...(matched ? matched.subBidangs : []), ...stoSubs, ...empSubs, '-'])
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
      new Set([
        ...(positionGrade ? [positionGrade] : []),
        'F6',
        ...FTK_DEFAULT_GRADE_OPTIONS,
        ...empGrades,
      ])
    );
  }, [activeEmployees, positionGrade]);

  const liveEditWorkhourMenit = useMemo(
    () => computeActivityWorkhourMinutes(frekuensiPerTahun, waktuMenit, jumlahPersonelDibutuhkan),
    [frekuensiPerTahun, waktuMenit, jumlahPersonelDibutuhkan]
  );

  const batchSummary = useMemo(() => {
    const filled = draftRows.filter((r) => r.namaAktivitas.trim().length > 0);
    const totalMenit = draftRows.reduce(
      (sum, r) =>
        r.namaAktivitas.trim()
          ? sum +
            computeActivityWorkhourMinutes(
              r.frekuensiPerTahun,
              r.waktuMenit,
              r.jumlahPersonelDibutuhkan
            )
          : sum,
      0
    );
    return {
      filledCount: filled.length,
      totalMenit,
      totalJam: Math.round((totalMenit / 60) * 100) / 100,
      totalFrek: draftRows.reduce(
        (sum, r) => (r.namaAktivitas.trim() ? sum + (Number(r.frekuensiPerTahun) || 0) : sum),
        0
      ),
    };
  }, [draftRows]);

  if (!open) return null;

  const updateDraftRow = (
    rowKey: string,
    patch: Partial<TemplateActivityDraftRow>
  ) => {
    setDraftRows((prev) =>
      prev.map((row) => (row.rowKey === rowKey ? { ...row, ...patch } : row))
    );
  };

  const appendDraftRows = (count = 1) => {
    setDraftRows((prev) => {
      const maxNo = prev.reduce((m, r) => Math.max(m, r.nomorUrut), nextNomorUrut - 1);
      const additions: TemplateActivityDraftRow[] = [];
      for (let i = 1; i <= count; i++) {
        additions.push(makeBlankRow(maxNo + i, kategoriAktivitas));
      }
      return [...prev, ...additions];
    });
  };

  const removeDraftRow = (rowKey: string) => {
    setDraftRows((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((r) => r.rowKey !== rowKey);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaJabatan.trim()) {
      setErrorMsg('Formasi / Nama Jabatan wajib diisi (misal: Staff Pemeliharaan / Officer Rendal).');
      return;
    }

    if (editing) {
      if (!namaAktivitas.trim()) {
        setErrorMsg('Uraian Aktivitas wajib diisi.');
        return;
      }
      if (frekuensiPerTahun < 0 || waktuMenit < 0 || jumlahPersonelDibutuhkan <= 0) {
        setErrorMsg('Frekuensi dan waktu tidak boleh negatif; jumlah personil harus > 0.');
        return;
      }

      setSaving(true);
      setErrorMsg('');
      try {
        await onSave(
          {
            nomorUrut,
            unitKerja,
            bidang: bidang.trim() || 'Bidang Operasi',
            subBidang: subBidang.trim() || '-',
            lokasiPembangkit: lokasiPembangkit.trim() || null,
            kategoriAktivitas: kategoriAktivitas.trim() || 'Aktivitas Rutin',
            namaJabatan: namaJabatan.trim(),
            jenjangJabatan: jenjangJabatan.trim() || 'Generalist 2',
            positionGrade: positionGrade.trim() || '-',
            roleMul: roleMul.trim() || null,
            roleTeamLeader: roleTeamLeader.trim() || null,
            roleStaff: roleStaff.trim() || null,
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
      return;
    }

    // Create Mode: multi-row spreadsheet submit
    const nonEmptyRows = draftRows.filter((r) => r.namaAktivitas.trim().length > 0);
    if (nonEmptyRows.length === 0) {
      setErrorMsg('Isi minimal 1 baris uraian AKTIVITAS pada tabel di bawah.');
      return;
    }

    for (const row of nonEmptyRows) {
      if (
        row.frekuensiPerTahun < 0 ||
        row.waktuMenit < 0 ||
        row.jumlahPersonelDibutuhkan <= 0
      ) {
        setErrorMsg(
          `Baris #${row.nomorUrut} (${row.namaAktivitas.slice(0, 30)}): Frekuensi & waktu tidak boleh negatif dan jumlah personil harus > 0.`
        );
        return;
      }
    }

    const payloads: WlaActivitySaveInput[] = nonEmptyRows.map((row) => ({
      nomorUrut: row.nomorUrut,
      unitKerja,
      bidang: bidang.trim() || 'Bidang Operasi',
      subBidang: subBidang.trim() || '-',
      lokasiPembangkit: lokasiPembangkit.trim() || null,
      kategoriAktivitas: row.kategoriAktivitas.trim() || kategoriAktivitas.trim() || 'Aktivitas Rutin',
      namaJabatan: namaJabatan.trim(),
      jenjangJabatan: jenjangJabatan.trim() || 'Generalist 2',
      positionGrade: positionGrade.trim() || '-',
      roleMul: row.mulChecked ? `MUL${mulCode.trim() ? ` (${mulCode.trim()})` : ''}` : null,
      roleTeamLeader: row.tlChecked
        ? `Team Leader${tlCode.trim() ? ` (${tlCode.trim()})` : ''}`
        : null,
      roleStaff: row.staffChecked
        ? `${staffColumnLabel.trim() || 'Staff Pelaksana'}${staffCode.trim() ? ` (${staffCode.trim()})` : ''}`
        : null,
      uraianJabatan: uraianJabatan.trim(),
      targetKinerja: targetKinerja.trim(),
      namaAktivitas: row.namaAktivitas.trim(),
      frekuensiPerTahun: row.frekuensiPerTahun,
      satuanPekerjaan: row.satuanPekerjaan.trim() || 'Kegiatan',
      waktuMenit: row.waktuMenit,
      jumlahPersonelDibutuhkan: row.jumlahPersonelDibutuhkan,
      hasilKerjaOutput: row.hasilKerjaOutput.trim(),
      keterangan: keterangan.trim() || null,
      isActive: true,
    }));

    setSaving(true);
    setErrorMsg('');
    try {
      if (onSaveBatch) {
        await onSaveBatch(payloads);
      } else {
        for (const item of payloads) {
          await onSave(item, null);
        }
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan baris aktivitas WLA.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-6xl w-full overflow-hidden my-4">
        {/* Modal Top Title Bar */}
        <div className="px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#F8FBFD] dark:bg-[#11223B]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0072BC] text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                {editing
                  ? 'Edit Aktivitas — Form REKAP AKTIVITAS WLA'
                  : 'Input WLA — Format Template REKAP AKTIVITAS'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Struktur kop jabatan &amp; tabel kerja sesuai template{' '}
                <strong>Work Load Analysis (REKAP AKTIVITAS)</strong>, terintegrasi Data Pegawai SIMAP &amp; TAD.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!editing && onOpenExcelImport && (
              <button
                type="button"
                onClick={onOpenExcelImport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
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

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* SECTION 1: KOP DOKUMEN TEMPLATE (Row 2 - Row 9 of Work Load Analysis) */}
          <div className="rounded-xl border border-[#0072BC]/25 bg-[#F8FBFD] dark:bg-[#091426]/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-[#173B65] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 size={15} className="text-[#72C8F1]" />
                <span className="text-xs font-extrabold tracking-wide uppercase">
                  PT PLN Nusantara Power · {unitKerja}
                </span>
              </div>
              <span className="text-[11px] font-bold text-[#72C8F1]">
                WORK LOAD ANALYSIS — {bidang || 'Bidang Terpilih'}
                {lokasiPembangkit ? ` (${lokasiPembangkit})` : ''}
              </span>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Unit Kerja *
                </label>
                <select
                  value={unitKerja}
                  onChange={(e) => {
                    const nextUnit = e.target.value as SppdUnitWork;
                    setUnitKerja(nextUnit);
                    setLokasiPembangkit(getPlantsForWlaUnit(nextUnit)[0] || '');
                    const struct = getBidangStructureForUnit(nextUnit);
                    if (struct[0]) {
                      setBidang(struct[0].bidang);
                      setSubBidang(struct[0].subBidangs[0] || '-');
                      setStaffColumnLabel(
                        `STAFF ${struct[0].bidang.replace(/^Bidang\s+/i, '').toUpperCase()}`
                      );
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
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
                  Lokasi Pembangkit
                </label>
                <select
                  value={lokasiPembangkit}
                  onChange={(e) => setLokasiPembangkit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                >
                  <option value="">-- Umum / Semua Lokasi --</option>
                  {plantOptions.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Bidang * (Master Organisasi SIMAP)
                </label>
                <select
                  value={bidang}
                  onChange={(e) => {
                    const nextBidang = e.target.value;
                    setBidang(nextBidang);
                    setStaffColumnLabel(
                      `STAFF ${nextBidang.replace(/^Bidang\s+/i, '').toUpperCase()}`
                    );
                    const struct = getBidangStructureForUnit(unitKerja);
                    const matched = struct.find((b) => b.bidang === nextBidang);
                    if (matched?.subBidangs[0]) setSubBidang(matched.subBidangs[0]);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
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
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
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
                  Formasi / Nama Jabatan Utama * (SIMAP / TAD)
                </label>
                <input
                  type="text"
                  list="wla-jabatan-templates"
                  value={namaJabatan}
                  onChange={(e) => handleSelectOrTypeJabatan(e.target.value)}
                  placeholder="Pilih atau ketik jabatan (mis: Junior Technician Pemeliharaan)..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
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
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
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
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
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
                  Uraian Jabatan (Job Desk UP Kapuas)
                </label>
                <input
                  type="text"
                  value={uraianJabatan}
                  onChange={(e) => setUraianJabatan(e.target.value)}
                  placeholder="Uraian Jabatan dari Job Desk UP Kapuas"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Target Kinerja (KPI)
                </label>
                <input
                  type="text"
                  value={targetKinerja}
                  onChange={(e) => setTargetKinerja(e.target.value)}
                  placeholder="Contoh: Realisasi PM ≥ 98%, Zero Accident & EAF Optimal"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                />
              </div>

              {/* Role Codes Configuration mirroring Row 10-11 (SPVA | SPV D | F6) */}
              {!editing && (
                <div className="sm:col-span-4 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Kode Kolom MUL
                    </label>
                    <input
                      type="text"
                      value={mulCode}
                      onChange={(e) => setMulCode(e.target.value)}
                      placeholder="SPVA"
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Kode Kolom TEAM LEADER
                    </label>
                    <input
                      type="text"
                      value={tlCode}
                      onChange={(e) => setTlCode(e.target.value)}
                      placeholder="SPV D"
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Label &amp; Kode Kolom STAFF ({staffCode || 'F6'})
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={staffColumnLabel}
                        onChange={(e) => setStaffColumnLabel(e.target.value)}
                        placeholder="STAFF PEMELIHARAAN"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={staffCode}
                        onChange={(e) => setStaffCode(e.target.value)}
                        placeholder="F6"
                        className="w-16 px-2 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-center text-[#0072BC] dark:text-[#72C8F1]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Kategori Aktivitas Default
                    </label>
                    <input
                      type="text"
                      list="wla-kategori-list"
                      value={kategoriAktivitas}
                      onChange={(e) => setKategoriAktivitas(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    />
                    <datalist id="wla-kategori-list">
                      {WLA_ACTIVITY_CATEGORIES.map((kat) => (
                        <option key={kat} value={kat} />
                      ))}
                    </datalist>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: TABEL REKAP AKTIVITAS (MULTI-ROW SPREADSHEET IN CREATE MODE) */}
          {!editing ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                    Tabel Aktivitas Template REKAP AKTIVITAS ({batchSummary.filledCount} baris terisi)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Centang kolom <strong>MUL / TEAM LEADER / STAFF</strong> (tanda <code>1</code>) untuk menentukan pelaksana, lalu isi hasil kerja, frekuensi/tahun, waktu (menit), dan jumlah personil.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => appendDraftRows(1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#d8eefb] whitespace-nowrap shrink-0"
                  >
                    <Plus size={13} />
                    Tambah Baris
                  </button>
                  <button
                    type="button"
                    onClick={() => appendDraftRows(5)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    +5 Baris
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full min-w-[1040px] text-xs text-left border-collapse">
                  <thead>
                    {/* Row 10: Grade / Code band matching SPVA | SPV D | F6 */}
                    <tr className="bg-[#EAF6FC]/70 dark:bg-[#11223B] text-[10px] font-extrabold text-[#0072BC] dark:text-[#72C8F1] border-b border-slate-200 dark:border-slate-700">
                      <th className="px-2 py-1.5 text-center" colSpan={2}>
                        FORM TEMPLATE
                      </th>
                      <th className="px-2 py-1.5 text-center border-l border-slate-200 dark:border-slate-700">
                        {mulCode || 'SPVA'}
                      </th>
                      <th className="px-2 py-1.5 text-center border-l border-slate-200 dark:border-slate-700">
                        {tlCode || 'SPV D'}
                      </th>
                      <th className="px-2 py-1.5 text-center border-l border-slate-200 dark:border-slate-700">
                        {staffCode || 'F6'}
                      </th>
                      <th
                        className="px-2 py-1.5 text-center border-l border-slate-200 dark:border-slate-700 text-slate-500"
                        colSpan={7}
                      >
                        FORMULA OTOMATIS: WORKHOUR (MENIT) = FREKUENSI × WAKTU × PERSONIL
                      </th>
                    </tr>
                    {/* Row 11: Column Headers */}
                    <tr className="bg-slate-100 dark:bg-slate-800/90 text-[10px] font-extrabold uppercase text-[#173B65] dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                      <th className="px-2.5 py-2.5 w-14 text-center">No</th>
                      <th className="px-2.5 py-2.5 min-w-[230px]">AKTIVITAS *</th>
                      <th className="px-2 py-2.5 w-16 text-center border-l border-slate-200 dark:border-slate-700">
                        MUL
                      </th>
                      <th className="px-2 py-2.5 w-20 text-center border-l border-slate-200 dark:border-slate-700">
                        TEAM LEADER
                      </th>
                      <th className="px-2 py-2.5 w-24 text-center border-l border-slate-200 dark:border-slate-700">
                        {staffColumnLabel || 'STAFF'}
                      </th>
                      <th className="px-2.5 py-2.5 min-w-[150px] border-l border-slate-200 dark:border-slate-700">
                        HASIL KERJA
                      </th>
                      <th className="px-2 py-2.5 w-24 text-right">FREKUENSI / TAHUN *</th>
                      <th className="px-2 py-2.5 w-24">SATUAN</th>
                      <th className="px-2 py-2.5 w-24 text-right">WAKTU (MENIT) *</th>
                      <th className="px-2 py-2.5 w-20 text-right">JML PERSONIL *</th>
                      <th className="px-2.5 py-2.5 w-28 text-right">WORKHOUR (MENIT)</th>
                      <th className="px-2 py-2.5 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#0E1A2E]">
                    {draftRows.map((row) => {
                      const rowWorkhour = computeActivityWorkhourMinutes(
                        row.frekuensiPerTahun,
                        row.waktuMenit,
                        row.jumlahPersonelDibutuhkan
                      );
                      return (
                        <tr
                          key={row.rowKey}
                          className="hover:bg-[#F8FBFD] dark:hover:bg-[#11223B]/40 align-middle"
                        >
                          <td className="px-2 py-2 text-center">
                            <input
                              type="number"
                              min={1}
                              value={row.nomorUrut}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, {
                                  nomorUrut: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-12 px-1.5 py-1 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-center font-bold tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={row.namaAktivitas}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, { namaAktivitas: e.target.value })
                              }
                              placeholder="Uraian aktivitas pekerjaan..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100"
                            />
                          </td>
                          <td className="px-2 py-2 text-center border-l border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftRow(row.rowKey, { mulChecked: !row.mulChecked })
                              }
                              title="Tandai pelaksana MUL"
                              className={cn(
                                'w-8 h-7 rounded-lg text-xs font-extrabold transition-colors',
                                row.mulChecked
                                  ? 'bg-[#0072BC] text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                              )}
                            >
                              {row.mulChecked ? '1' : '-'}
                            </button>
                          </td>
                          <td className="px-2 py-2 text-center border-l border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftRow(row.rowKey, { tlChecked: !row.tlChecked })
                              }
                              title="Tandai pelaksana Team Leader"
                              className={cn(
                                'w-8 h-7 rounded-lg text-xs font-extrabold transition-colors',
                                row.tlChecked
                                  ? 'bg-[#0072BC] text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                              )}
                            >
                              {row.tlChecked ? '1' : '-'}
                            </button>
                          </td>
                          <td className="px-2 py-2 text-center border-l border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftRow(row.rowKey, { staffChecked: !row.staffChecked })
                              }
                              title="Tandai pelaksana Staff"
                              className={cn(
                                'w-8 h-7 rounded-lg text-xs font-extrabold transition-colors',
                                row.staffChecked
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                              )}
                            >
                              {row.staffChecked ? '1' : '-'}
                            </button>
                          </td>
                          <td className="px-2 py-2 border-l border-slate-100 dark:border-slate-800">
                            <input
                              type="text"
                              value={row.hasilKerjaOutput}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, { hasilKerjaOutput: e.target.value })
                              }
                              placeholder="Output / Dokumen"
                              className="w-full px-2 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={row.frekuensiPerTahun}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, {
                                  frekuensiPerTahun: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-right font-bold tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={row.satuanPekerjaan}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, { satuanPekerjaan: e.target.value })
                              }
                              className="w-full px-1.5 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                            >
                              {WLA_SATUAN_OPTIONS.map((sat) => (
                                <option key={sat} value={sat}>
                                  {sat}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={row.waktuMenit}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, {
                                  waktuMenit: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-right font-bold tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={0.5}
                              step="any"
                              value={row.jumlahPersonelDibutuhkan}
                              onChange={(e) =>
                                updateDraftRow(row.rowKey, {
                                  jumlahPersonelDibutuhkan: Math.max(
                                    0.5,
                                    Number(e.target.value) || 1
                                  ),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-right font-bold tabular-nums"
                            />
                          </td>
                          <td className="px-2.5 py-2 text-right font-extrabold text-[#173B65] dark:text-[#72C8F1] tabular-nums">
                            {row.namaAktivitas.trim()
                              ? rowWorkhour.toLocaleString('id-ID')
                              : '0'}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              disabled={draftRows.length <= 1}
                              onClick={() => removeDraftRow(row.rowKey)}
                              className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-30"
                              title="Hapus baris"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#EAF6FC]/90 dark:bg-[#11223B] border-t-2 border-[#0072BC]/30 font-extrabold text-[#173B65] dark:text-white">
                      <td className="px-3 py-2.5 text-right" colSpan={6}>
                        TOTAL WORKHOUR ({batchSummary.filledCount} Aktivitas Terisi)
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">
                        {batchSummary.totalFrek.toLocaleString('id-ID')}
                      </td>
                      <td className="px-2 py-2.5" colSpan={3}></td>
                      <td className="px-2.5 py-2.5 text-right text-sm text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                        {batchSummary.totalMenit.toLocaleString('id-ID')} mnt
                        <span className="block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {batchSummary.totalJam.toLocaleString('id-ID')} Jam/Thn
                        </span>
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Keterangan Tambahan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={keterangan}
                    onChange={(e) => setKeterangan(e.target.value)}
                    placeholder="Catatan metode kerja / shift / regulasi"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#091426]/60 px-3.5 py-2">
                  <button
                    type="button"
                    onClick={() => setShowTemplateNotes((s) => !s)}
                    className="w-full flex items-center justify-between text-[11px] font-bold text-[#173B65] dark:text-slate-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Info size={13} className="text-[#0072BC]" />
                      Keterangan Standar Template WLA (6 Poin Acuan)
                    </span>
                    <span className="text-[#0072BC]">{showTemplateNotes ? 'Sembunyikan' : 'Lihat'}</span>
                  </button>
                  {showTemplateNotes && (
                    <ol className="mt-2 pl-4 list-decimal text-[10.5px] text-slate-600 dark:text-slate-400 space-y-0.5">
                      <li>Jumlah jam efektif per hari sesuai parameter tab Simulasi (standar 6–7 jam).</li>
                      <li>Hari kerja 1 tahun = hari dalam 1 tahun − HBN − hak cuti.</li>
                      <li>Hak cuti yang diperhitungkan adalah cuti tahunan dan cuti besar.</li>
                      <li>Cuti tahunan = 12 hari, cuti besar proporsional (78/6 = 13 hari).</li>
                      <li>Hari Besar Nasional (HBN) diasumsikan 14 hari pada hari kerja.</li>
                      <li>Dinas luar terhitung SPPD Pelatihan (10 HOT/thn) &amp; SPPD Dinas (12 hari/thn).</li>
                    </ol>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* EDIT MODE: SINGLE ACTIVITY WITH LIVE WORKHOUR FORMULA */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#0072BC] text-white flex items-center justify-center shrink-0">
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
                    {liveEditWorkhourMenit.toLocaleString('id-ID')} Menit/Thn
                  </p>
                  <p className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                    {(Math.round((liveEditWorkhourMenit / 60) * 100) / 100).toLocaleString('id-ID')} Jam / Manhour per Tahun
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    No Aktivitas
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={nomorUrut}
                    onChange={(e) => setNomorUrut(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    MUL ({mulCode})
                  </label>
                  <input
                    type="text"
                    value={roleMul}
                    onChange={(e) => setRoleMul(e.target.value)}
                    placeholder="Kosong / MUL (SPVA)"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Team Leader ({tlCode})
                  </label>
                  <input
                    type="text"
                    value={roleTeamLeader}
                    onChange={(e) => setRoleTeamLeader(e.target.value)}
                    placeholder="Kosong / Team Leader (SPV D)"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Staff / Pelaksana ({staffCode})
                  </label>
                  <input
                    type="text"
                    value={roleStaff}
                    onChange={(e) => setRoleStaff(e.target.value)}
                    placeholder="Staff Pelaksana (F6)"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Aktivitas / Uraian Pekerjaan *
                  </label>
                  <input
                    type="text"
                    value={namaAktivitas}
                    onChange={(e) => setNamaAktivitas(e.target.value)}
                    placeholder="Contoh: Eksekusi Preventive Maintenance (P1–P5)"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Kategori Aktivitas
                  </label>
                  <input
                    type="text"
                    list="wla-kategori-list-edit"
                    value={kategoriAktivitas}
                    onChange={(e) => setKategoriAktivitas(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                  />
                  <datalist id="wla-kategori-list-edit">
                    {WLA_ACTIVITY_CATEGORIES.map((kat) => (
                      <option key={kat} value={kat} />
                    ))}
                  </datalist>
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
                    Waktu / Satuan Tugas (Menit) *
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
                    Jml Personil Dibutuhkan *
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
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {editing
                ? 'Perubahan tercatat otomatis di Audit Trail WLA.'
                : `${batchSummary.filledCount} baris aktivitas siap disimpan · Total ${batchSummary.totalMenit.toLocaleString('id-ID')} menit/tahun`}
            </p>
            <div className="flex items-center gap-2">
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
                {editing
                  ? 'Simpan Perubahan'
                  : `Simpan ${batchSummary.filledCount > 1 ? `${batchSummary.filledCount} Aktivitas` : 'Aktivitas'}`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default WlaActivityModal;
