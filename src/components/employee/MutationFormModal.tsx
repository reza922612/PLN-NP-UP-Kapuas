import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ArrowLeftRight,
  UserCheck,
  Building2,
  Briefcase,
  FileText,
  Upload,
  AlertCircle,
  Loader2,
  Search,
  ArrowRight,
  Info,
  CheckCircle2,
} from 'lucide-react';
import {
  Employee,
  EmployeeStatus,
  ExternalMutationDirection,
  MutationCategory,
  MutationType,
} from '../../types';
import {
  EXTERNAL_ENTITY_SUGGESTIONS,
  EXTERNAL_MUTATION_SUBTYPES,
  INTERNAL_MUTATION_SUBTYPES,
  RETIREMENT_MUTATION_SUBTYPES,
  MUTATION_CATEGORY_OPTIONS,
  MUTATION_UNIT_KERJA_OPTIONS,
  getBidangOptionsByUnit,
  resolveCurrentBidang,
} from '../../data/mutationConstants';
import { mapUnitPelaksanaToSppdUnit } from '../../data/sppdConstants';
import { SubmitMutationInput } from '../../hooks/useMutations';
import { cn } from '../../lib/utils';

interface MutationFormModalProps {
  open: boolean;
  onClose: () => void;
  employees: Employee[];
  defaultEmployee?: Employee | null;
  defaultJenisMutasi?: MutationType;
  defaultArahMutasi?: ExternalMutationDirection;
  onSubmit: (input: SubmitMutationInput) => Promise<string>;
  onSuccess?: (message: string) => void;
}

const MAX_FILE_BYTES = 50 * 1024 * 1024;

const MutationFormModal: React.FC<MutationFormModalProps> = ({
  open,
  onClose,
  employees,
  defaultEmployee = null,
  defaultJenisMutasi = 'Internal',
  defaultArahMutasi = 'Masuk',
  onSubmit,
  onSuccess,
}) => {
  const [empSearch, setEmpSearch] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState<string>('');
  const [jenisMutasi, setJenisMutasi] = useState<MutationType>(defaultJenisMutasi);
  const [arahMutasi, setArahMutasi] = useState<ExternalMutationDirection>(defaultArahMutasi);
  const [subJenisMutasi, setSubJenisMutasi] = useState<string>(INTERNAL_MUTATION_SUBTYPES[0]);
  const [kategoriMutasi, setKategoriMutasi] = useState<MutationCategory>('Mutasi Unit');
  const [jabatanBaru, setJabatanBaru] = useState('');
  const [unitKerjaBaru, setUnitKerjaBaru] = useState<string>('UP Kapuas');
  const [bidangBaru, setBidangBaru] = useState<string>('Manager UP');
  const [statusBaru, setStatusBaru] = useState<EmployeeStatus>('Pegawai Organik');
  const [entitasEksternal, setEntitasEksternal] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [nomorSk, setNomorSk] = useState('');
  const [tanggalSk, setTanggalSk] = useState('');
  const [alasanMutasi, setAlasanMutasi] = useState('');
  const [dokumenFile, setDokumenFile] = useState<File | null>(null);
  const [autoApproveAndApply, setAutoApproveAndApply] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return [...employees]
      .filter((e) => {
        if (!q) return true;
        return (
          e.fullName.toLowerCase().includes(q) ||
          e.nip.toLowerCase().includes(q) ||
          (e.jabatanLengkap || '').toLowerCase().includes(q) ||
          (e.unitPelaksana || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [employees, empSearch]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmpId) || null,
    [employees, selectedEmpId]
  );

  const currentBidang = useMemo(() => {
    if (!selectedEmployee) return '-';
    return resolveCurrentBidang(
      selectedEmployee.bidang,
      selectedEmployee.subUnit,
      selectedEmployee.unitPelaksana
    );
  }, [selectedEmployee]);

  const currentUnitMapped = useMemo(() => {
    if (!selectedEmployee) return 'UP Kapuas';
    return mapUnitPelaksanaToSppdUnit(selectedEmployee.unitPelaksana);
  }, [selectedEmployee]);

  // Reset form when opening
  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setEmpSearch('');
    setDokumenFile(null);
    setEffectiveDate(todayIso);
    setTanggalSk(todayIso);
    setNomorSk('');
    setAlasanMutasi('');
    setEntitasEksternal('');
    setAutoApproveAndApply(true);

    const initJenis = defaultJenisMutasi || 'Internal';
    const initArah = defaultArahMutasi || 'Masuk';
    setJenisMutasi(initJenis);
    setArahMutasi(initArah);

    if (initJenis === 'Pensiun') {
      setSubJenisMutasi(RETIREMENT_MUTATION_SUBTYPES[0]);
      setKategoriMutasi('Pensiun / Purna Tugas');
    } else if (initJenis === 'Eksternal') {
      setSubJenisMutasi(EXTERNAL_MUTATION_SUBTYPES[initArah][0]);
      setKategoriMutasi('Mutasi Unit');
    } else {
      setSubJenisMutasi(INTERNAL_MUTATION_SUBTYPES[0]);
      setKategoriMutasi('Mutasi Unit');
    }

    const initialEmp = defaultEmployee || employees[0] || null;
    if (initialEmp?.id) {
      setSelectedEmpId(initialEmp.id);
      setJabatanBaru(initialEmp.jabatanLengkap || '');
      const mappedUnit = mapUnitPelaksanaToSppdUnit(initialEmp.unitPelaksana);
      setUnitKerjaBaru(mappedUnit);
      const validBidangs = getBidangOptionsByUnit(mappedUnit);
      const curBid = resolveCurrentBidang(
        initialEmp.bidang,
        initialEmp.subUnit,
        initialEmp.unitPelaksana
      );
      setBidangBaru(validBidangs.includes(curBid) ? curBid : validBidangs[0]);
      setStatusBaru(initialEmp.status || 'Pegawai Organik');
    } else {
      setSelectedEmpId('');
    }
  }, [open, defaultEmployee, defaultJenisMutasi, defaultArahMutasi, employees, todayIso]);

  // Sync current employee fields whenever selected employee changes
  useEffect(() => {
    if (!selectedEmployee) return;
    setJabatanBaru(selectedEmployee.jabatanLengkap || '');
    const mappedUnit = mapUnitPelaksanaToSppdUnit(selectedEmployee.unitPelaksana);
    setUnitKerjaBaru(mappedUnit);
    const validBidangs = getBidangOptionsByUnit(mappedUnit);
    const curBid = resolveCurrentBidang(
      selectedEmployee.bidang,
      selectedEmployee.subUnit,
      selectedEmployee.unitPelaksana
    );
    setBidangBaru(validBidangs.includes(curBid) ? curBid : validBidangs[0]);
    setStatusBaru(selectedEmployee.status || 'Pegawai Organik');
  }, [selectedEmployee]);

  // Keep subJenisMutasi & kategoriMutasi synchronized with jenisMutasi / arahMutasi
  useEffect(() => {
    if (jenisMutasi === 'Internal') {
      if (!(INTERNAL_MUTATION_SUBTYPES as readonly string[]).includes(subJenisMutasi)) {
        setSubJenisMutasi(INTERNAL_MUTATION_SUBTYPES[0]);
      }
      if (kategoriMutasi === 'Pensiun / Purna Tugas') {
        setKategoriMutasi('Mutasi Unit');
      }
    } else if (jenisMutasi === 'Eksternal') {
      const list = EXTERNAL_MUTATION_SUBTYPES[arahMutasi];
      if (!list.includes(subJenisMutasi)) {
        setSubJenisMutasi(list[0]);
      }
      if (kategoriMutasi === 'Pensiun / Purna Tugas') {
        setKategoriMutasi('Mutasi Unit');
      }
    } else {
      if (!(RETIREMENT_MUTATION_SUBTYPES as readonly string[]).includes(subJenisMutasi)) {
        setSubJenisMutasi(RETIREMENT_MUTATION_SUBTYPES[0]);
      }
      if (kategoriMutasi !== 'Pensiun / Purna Tugas') {
        setKategoriMutasi('Pensiun / Purna Tugas');
      }
    }
  }, [jenisMutasi, arahMutasi, subJenisMutasi, kategoriMutasi]);

  // Dynamically adapt bidang & jabatan suggestions based on unitKerjaBaru / employees
  const availableBidangOptions = useMemo(
    () => getBidangOptionsByUnit(unitKerjaBaru),
    [unitKerjaBaru]
  );

  const jabatanSuggestions = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.jabatanLengkap?.trim()) set.add(e.jabatanLengkap.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [employees]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file && file.size > MAX_FILE_BYTES) {
      setErrorMsg('Ukuran dokumen SK Mutasi maksimal 50 MB.');
      return;
    }
    setErrorMsg(null);
    setDokumenFile(file);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedEmployee) {
      setErrorMsg('Silakan pilih pegawai terlebih dahulu.');
      return;
    }
    if (jenisMutasi === 'Eksternal' && !entitasEksternal.trim()) {
      setErrorMsg('Perusahaan / Entitas Asal atau Tujuan wajib diisi untuk mutasi eksternal.');
      return;
    }
    if (!effectiveDate || !nomorSk.trim() || !tanggalSk) {
      setErrorMsg('Tanggal Efektif, Nomor SK Mutasi, dan Tanggal SK wajib dilengkapi.');
      return;
    }
    if (!alasanMutasi.trim()) {
      setErrorMsg('Alasan / keterangan mutasi wajib diisi.');
      return;
    }

    const resolvedUnitBaru =
      jenisMutasi === 'Pensiun'
        ? selectedEmployee.unitPelaksana || 'UP Kapuas'
        : unitKerjaBaru.trim() || selectedEmployee.unitPelaksana || 'UP Kapuas';
    const resolvedBidangBaru =
      jenisMutasi === 'Pensiun'
        ? currentBidang !== '-'
          ? currentBidang
          : '-'
        : bidangBaru.trim() || (currentBidang !== '-' ? currentBidang : '') || '-';
    const resolvedJabatanBaru =
      jenisMutasi === 'Pensiun'
        ? selectedEmployee.jabatanLengkap || '-'
        : jabatanBaru.trim() || selectedEmployee.jabatanLengkap || '-';

    setSubmitting(true);
    try {
      await onSubmit({
        employee: selectedEmployee,
        jenisMutasi,
        arahMutasi: jenisMutasi === 'Eksternal' ? arahMutasi : null,
        subJenisMutasi,
        kategoriMutasi: jenisMutasi === 'Pensiun' ? 'Pensiun / Purna Tugas' : kategoriMutasi,
        jabatanBaru: resolvedJabatanBaru,
        bidangBaru: resolvedBidangBaru,
        unitKerjaBaru: resolvedUnitBaru,
        statusKepegawaianBaru: statusBaru,
        entitasEksternal: jenisMutasi === 'Eksternal' ? entitasEksternal.trim() : null,
        effectiveDate,
        nomorSk: nomorSk.trim(),
        tanggalSk,
        alasanMutasi: alasanMutasi.trim(),
        dokumenFile,
        autoApproveAndApply,
      });

      const docNum = nomorSk.trim();
      if (autoApproveAndApply && effectiveDate <= todayIso) {
        onSuccess?.(
          jenisMutasi === 'Pensiun'
            ? `Status pensiun ${selectedEmployee.fullName} (SK ${docNum}) langsung diterapkan & jumlah pegawai terkini diperbarui.`
            : `Mutasi ${selectedEmployee.fullName} (SK ${docNum}) langsung disetujui & data jumlah pegawai terkini diperbarui.`
        );
      } else if (autoApproveAndApply) {
        onSuccess?.(
          `Mutasi ${selectedEmployee.fullName} (SK ${docNum}) disetujui dan dijadwalkan aktif pada ${effectiveDate}.`
        );
      } else {
        onSuccess?.(
          `Pengajuan mutasi ${selectedEmployee.fullName} (SK ${docNum}) berhasil disimpan dan menunggu persetujuan pejabat berwenang.`
        );
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan pengajuan mutasi. Periksa data dan ulangi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={() => !submitting && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        {/* Modal Header */}
        <div className="pln-gradient px-6 py-4 text-white flex items-center justify-between gap-4 shrink-0 border-b-2 border-[#F9D423]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ArrowLeftRight size={19} className="text-[#F9D423]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                Form Pengajuan Mutasi Unit &amp; Jabatan
              </h3>
              <p className="text-[11px] text-white/80 truncate">
                SIMAP Employee Movement Management · PT PLN Nusantara Power UP Kapuas
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
            aria-label="Tutup Form"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 text-xs font-bold flex items-start gap-2.5">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* SECTION A: DATA PEGAWAI */}
          <div className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/70 p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck size={16} className="text-[#0072BC] dark:text-[#72C8F1]" />
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#173B65] dark:text-slate-100">
                  A. Data Pegawai Saat Ini
                </h4>
              </div>
              {!defaultEmployee && (
                <div className="relative sm:w-64">
                  <Search
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Filter nama / NIP pegawai..."
                    className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2 lg:col-span-2 space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1. Nama Pegawai <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedEmpId}
                  disabled={Boolean(defaultEmployee)}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none disabled:opacity-75"
                >
                  <option value="">-- Pilih Pegawai --</option>
                  {filteredEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id} className="dark:bg-slate-900">
                      {emp.fullName} — {emp.nip} ({emp.unitPelaksana})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  2. NIP (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={selectedEmployee?.nip || '-'}
                  className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-[#173B65] dark:text-slate-200 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  3. Jabatan Saat Ini
                </label>
                <input
                  type="text"
                  readOnly
                  value={selectedEmployee?.jabatanLengkap || '-'}
                  className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-200 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  4. Bidang Saat Ini
                </label>
                <input
                  type="text"
                  readOnly
                  value={currentBidang}
                  className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-200 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  5. Unit Kerja Saat Ini
                </label>
                <input
                  type="text"
                  readOnly
                  value={selectedEmployee?.unitPelaksana || '-'}
                  className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-200 outline-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION B: INFORMASI MUTASI */}
          <div className="space-y-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1A2E] p-4 sm:p-5">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Building2 size={16} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#173B65] dark:text-slate-100">
                B. Informasi &amp; Target Penempatan Mutasi
              </h4>
            </div>

            {/* Jenis & Kategori */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  6. Jenis Mutasi / Pergerakan <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Internal', 'Eksternal', 'Pensiun'] as MutationType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setJenisMutasi(type)}
                      className={cn(
                        'py-2.5 px-2 rounded-xl text-xs font-extrabold border transition-all',
                        jenisMutasi === type
                          ? type === 'Pensiun'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                            : 'bg-[#0072BC] text-white border-[#0072BC] shadow-xs'
                          : 'bg-[#F4F8FB] dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0072BC]'
                      )}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {jenisMutasi === 'Eksternal' && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Arah Mutasi Eksternal <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Masuk', 'Keluar'] as ExternalMutationDirection[]).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setArahMutasi(dir)}
                        className={cn(
                          'py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all',
                          arahMutasi === dir
                            ? dir === 'Masuk'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-amber-600 text-white border-amber-600'
                            : 'bg-[#F4F8FB] dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        )}
                      >
                        Mutasi {dir}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div
                className={cn(
                  'space-y-1.5',
                  jenisMutasi !== 'Eksternal' ? 'sm:col-span-1 lg:col-span-2' : ''
                )}
              >
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  7. Kategori Mutasi <span className="text-red-500">*</span>
                </label>
                {jenisMutasi === 'Pensiun' ? (
                  <input
                    type="text"
                    readOnly
                    value="Pensiun / Purna Tugas"
                    className="w-full px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs font-bold text-rose-700 dark:text-rose-300 outline-none"
                  />
                ) : (
                  <select
                    value={kategoriMutasi}
                    onChange={(e) => setKategoriMutasi(e.target.value as MutationCategory)}
                    className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                  >
                    {MUTATION_CATEGORY_OPTIONS.map((kat) => (
                      <option key={kat} value={kat} className="dark:bg-slate-900">
                        {kat}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Sub-jenis & Entitas Eksternal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {jenisMutasi === 'Pensiun' ? 'Rincian Status Pensiun' : 'Rincian Skema Mutasi'}{' '}
                  <span className="text-red-500">*</span>
                </label>
                <select
                  value={subJenisMutasi}
                  onChange={(e) => setSubJenisMutasi(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                >
                  {(jenisMutasi === 'Internal'
                    ? INTERNAL_MUTATION_SUBTYPES
                    : jenisMutasi === 'Eksternal'
                    ? EXTERNAL_MUTATION_SUBTYPES[arahMutasi]
                    : RETIREMENT_MUTATION_SUBTYPES
                  ).map((sub) => (
                    <option key={sub} value={sub} className="dark:bg-slate-900">
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              {jenisMutasi === 'Eksternal' ? (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    11. Perusahaan / Entitas {arahMutasi === 'Masuk' ? 'Asal' : 'Tujuan'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    list="external-entities-list"
                    value={entitasEksternal}
                    onChange={(e) => setEntitasEksternal(e.target.value)}
                    placeholder="Contoh: PT PLN Nusantara Power UP Muara Karang"
                    className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                  />
                  <datalist id="external-entities-list">
                    {EXTERNAL_ENTITY_SUGGESTIONS.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Status Kepegawaian
                  </label>
                  <select
                    value={statusBaru}
                    onChange={(e) => setStatusBaru(e.target.value as EmployeeStatus)}
                    disabled={jenisMutasi === 'Pensiun'}
                    className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none disabled:opacity-70"
                  >
                    <option value="Pegawai Organik" className="dark:bg-slate-900">
                      Pegawai Organik
                    </option>
                    <option value="Pegawai Tugas Khusus" className="dark:bg-slate-900">
                      Pegawai Tugas Khusus
                    </option>
                    <option value="Tenaga Alih Daya" className="dark:bg-slate-900">
                      Tenaga Alih Daya
                    </option>
                  </select>
                </div>
              )}
            </div>

            {jenisMutasi === 'Eksternal' && arahMutasi === 'Keluar' && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5">
                <Info size={16} className="shrink-0 mt-0.5" />
                <span>
                  Untuk <strong>Mutasi Keluar</strong>, identitas pegawai, NIP, dan seluruh riwayat
                  tetap tersimpan permanen. Status penempatan otomatis berubah menjadi{' '}
                  <strong>Mutasi Keluar</strong> dan jumlah pegawai aktif terkini langsung berkurang.
                </span>
              </div>
            )}

            {jenisMutasi === 'Eksternal' && arahMutasi === 'Masuk' && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 text-xs flex items-start gap-2.5">
                <Info size={16} className="shrink-0 mt-0.5" />
                <span>
                  Untuk <strong>Mutasi Masuk</strong>, pegawai akan langsung tercatat{' '}
                  <strong>Aktif</strong> di unit tujuan dan jumlah pegawai aktif terkini bertambah
                  otomatis saat diterapkan.
                </span>
              </div>
            )}

            {jenisMutasi === 'Pensiun' && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2.5">
                <Info size={16} className="shrink-0 mt-0.5" />
                <span>
                  Untuk <strong>Pensiun / Purna Tugas</strong>, data induk pegawai, NIP, dan arsip
                  riwayat tetap tersimpan permanen. Status penempatan menjadi{' '}
                  <strong>Pensiun</strong> dan jumlah pegawai aktif terkini langsung berkurang
                  otomatis.
                </span>
              </div>
            )}

            {/* Unit Kerja Baru, Bidang Baru, Jabatan Baru (Opsional & Bisa Diketik Manual) */}
            {jenisMutasi !== 'Pensiun' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      10. Unit Kerja Baru{' '}
                      <span className="text-[10px] font-medium normal-case text-slate-400">
                        (Opsional)
                      </span>
                    </label>
                    {unitKerjaBaru && (
                      <button
                        type="button"
                        onClick={() => setUnitKerjaBaru('')}
                        className="text-[10px] font-semibold text-slate-400 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    list="mutation-unit-kerja-list"
                    value={unitKerjaBaru}
                    onChange={(e) => setUnitKerjaBaru(e.target.value)}
                    placeholder={currentUnitMapped || 'Ketik manual atau pilih unit...'}
                    className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                  />
                  <datalist id="mutation-unit-kerja-list">
                    {MUTATION_UNIT_KERJA_OPTIONS.map((unit) => (
                      <option key={unit} value={unit} />
                    ))}
                  </datalist>
                  <span className="block text-[10px] text-slate-400 font-medium">
                    Ketik manual atau pilih daftar · Kosongkan jika tetap
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      9. Bidang Baru{' '}
                      <span className="text-[10px] font-medium normal-case text-slate-400">
                        (Opsional)
                      </span>
                    </label>
                    {bidangBaru && (
                      <button
                        type="button"
                        onClick={() => setBidangBaru('')}
                        className="text-[10px] font-semibold text-slate-400 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    list="mutation-bidang-list"
                    value={bidangBaru}
                    onChange={(e) => setBidangBaru(e.target.value)}
                    placeholder={currentBidang !== '-' ? currentBidang : 'Ketik manual atau pilih bidang...'}
                    className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                  />
                  <datalist id="mutation-bidang-list">
                    {availableBidangOptions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                  <span className="block text-[10px] text-slate-400 font-medium">
                    Ketik manual atau pilih saran bidang{unitKerjaBaru ? ` ${unitKerjaBaru}` : ''}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      8. Jabatan Baru{' '}
                      <span className="text-[10px] font-medium normal-case text-slate-400">
                        (Opsional)
                      </span>
                    </label>
                    {jabatanBaru && (
                      <button
                        type="button"
                        onClick={() => setJabatanBaru('')}
                        className="text-[10px] font-semibold text-slate-400 hover:text-[#0072BC] dark:hover:text-[#72C8F1]"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    list="mutation-jabatan-list"
                    value={jabatanBaru}
                    onChange={(e) => setJabatanBaru(e.target.value)}
                    placeholder={
                      selectedEmployee?.jabatanLengkap || 'Ketik manual jabatan baru...'
                    }
                    className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                  />
                  <datalist id="mutation-jabatan-list">
                    {jabatanSuggestions.map((j) => (
                      <option key={j} value={j} />
                    ))}
                  </datalist>
                  <span className="block text-[10px] text-slate-400 font-medium">
                    Ketik manual jabatan baru · Kosongkan jika tetap
                  </span>
                </div>
              </div>
            )}

            {/* SK, Dates, Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  12. Tanggal Efektif Mutasi <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  13. Nomor SK Mutasi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={nomorSk}
                  onChange={(e) => setNomorSk(e.target.value)}
                  placeholder="Contoh: 045.K/SDM.02.01/PLN-NP/2026"
                  className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  14. Tanggal SK Mutasi <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={tanggalSk}
                  onChange={(e) => setTanggalSk(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                />
              </div>
            </div>

            {/* Reason & Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  15. Alasan / Keterangan Mutasi <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={alasanMutasi}
                  onChange={(e) => setAlasanMutasi(e.target.value)}
                  placeholder="Tuliskan dasar kebutuhan organisasi, rotasi kompetensi, atau keterangan SK mutasi..."
                  className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  16. Upload Dokumen Pendukung (SK Mutasi / Surat Keputusan)
                </label>
                <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-[#F4F8FB] dark:bg-slate-800/50 hover:border-[#0072BC] transition-colors cursor-pointer min-h-[86px]">
                  <Upload size={18} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  {dokumenFile ? (
                    <div className="text-center">
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 truncate max-w-[260px]">
                        {dokumenFile.name}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {(dokumenFile.size / 1024).toFixed(1)} KB · Klik untuk ganti file
                      </p>
                    </div>
                  ) : (
                    <div className="text-center">
                      <p className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                        Pilih PDF / Gambar SK Mutasi
                      </p>
                      <p className="text-[10px] text-slate-400">Maksimal 50 MB (Opsional)</p>
                    </div>
                  )}
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Live Before -> After Summary */}
            {selectedEmployee && (
              <div className="p-4 rounded-xl bg-[#EAF6FC]/65 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#0072BC]/40 grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
                <div className="md:col-span-5 space-y-0.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Posisi Saat Ini
                  </p>
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                    {selectedEmployee.jabatanLengkap}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {selectedEmployee.unitPelaksana} · {currentBidang}
                  </p>
                </div>
                <div className="md:col-span-1 flex justify-center">
                  <div
                    className={cn(
                      'w-8 h-8 rounded-full text-white flex items-center justify-center',
                      jenisMutasi === 'Pensiun'
                        ? 'bg-rose-600'
                        : jenisMutasi === 'Eksternal' && arahMutasi === 'Keluar'
                        ? 'bg-amber-600'
                        : 'bg-[#0072BC]'
                    )}
                  >
                    <ArrowRight size={15} />
                  </div>
                </div>
                <div className="md:col-span-5 space-y-0.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                    {jenisMutasi === 'Pensiun'
                      ? 'Status Akhir Penempatan'
                      : jenisMutasi === 'Eksternal' && arahMutasi === 'Keluar'
                      ? 'Status Penempatan Keluar'
                      : 'Rencana Penempatan Baru'}
                  </p>
                  {jenisMutasi === 'Pensiun' ? (
                    <>
                      <p className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                        Pensiun / Purna Tugas
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                        Efektif {effectiveDate || todayIso} · Jumlah Pegawai Aktif (-1)
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-extrabold text-[#173B65] dark:text-white">
                        {jabatanBaru.trim() || selectedEmployee.jabatanLengkap || '-'}
                      </p>
                      <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1] font-semibold">
                        {unitKerjaBaru.trim() || selectedEmployee.unitPelaksana} ·{' '}
                        {bidangBaru.trim() || currentBidang}
                        {jenisMutasi === 'Eksternal' && entitasEksternal
                          ? ` (${arahMutasi}: ${entitasEksternal})`
                          : ''}
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Toggle Langsung Terapkan ke Data Pegawai */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#72C8F1]/50 dark:border-[#0072BC]/40 bg-[#F4F8FB] dark:bg-[#11223B]/60 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoApproveAndApply}
                onChange={(e) => setAutoApproveAndApply(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0072BC] focus:ring-[#0072BC]"
              />
              <div className="space-y-0.5">
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                  Langsung setujui &amp; perbarui jumlah Data Pegawai terkini
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {autoApproveAndApply
                    ? effectiveDate && effectiveDate <= todayIso
                      ? 'Karena tanggal efektif sudah tiba, Data Pegawai & rekap jumlah pegawai terkini akan langsung diperbarui saat disimpan.'
                      : 'Disetujui otomatis dan jumlah Data Pegawai akan langsung diperbarui pada tanggal efektif.'
                    : 'Pengajuan akan masuk antrean Menunggu Persetujuan pejabat terlebih dahulu sebelum memperbarui Data Pegawai.'}
                </p>
              </div>
            </label>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Briefcase size={13} className="text-[#0072BC]" />
              {autoApproveAndApply && effectiveDate <= todayIso
                ? 'Langsung memperbarui Data Pegawai & jumlah pegawai terkini.'
                : autoApproveAndApply
                ? 'Berstatus Disetujui (Terjadwal) hingga tanggal efektif.'
                : 'Berstatus Menunggu Persetujuan sampai disetujui pejabat.'}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedEmployee}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white text-xs font-bold hover:brightness-110 transition-all shadow-md disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <FileText size={15} className="text-[#F9D423]" />
                    {jenisMutasi === 'Pensiun'
                      ? 'Simpan Data Pensiun'
                      : autoApproveAndApply && effectiveDate <= todayIso
                      ? 'Simpan & Terapkan Sekarang'
                      : 'Ajukan Mutasi Pegawai'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default MutationFormModal;
