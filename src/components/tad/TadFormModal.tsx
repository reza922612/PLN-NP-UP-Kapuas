import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Save,
  Upload,
  Plus,
  Trash2,
  Loader2,
  Award,
  User,
  Building2,
  Info,
  AlertCircle,
  CheckCircle2,
  UserCheck,
  Search,
} from 'lucide-react';
import {
  Employee,
  TadCertificationItem,
  TadEmployee,
  TadVendorMaster,
} from '../../types';
import {
  getLocationsForTadUnit,
  isLocationValidForTadUnit,
  TAD_EDUCATION_LEVELS,
  TAD_RELIGIONS,
  TAD_UNIT_OPTIONS,
} from '../../data/tadConstants';
import { isEmployeeActiveInOrg, resolveEmployeeUnit } from '../../data/orgUnits';
import {
  TadEmployeeInput,
  validateTadCertFile,
  validateTadFormInput,
  validateTadImageFile,
} from '../../lib/tadUtils';
import { uploadFileSmart } from '../../lib/fileStorage';
import { StoredFileLink } from '../common/StoredFileUI';
import { TadAvatar, TadLogoBadge } from './TadLogoBadge';

interface TadFormModalProps {
  open: boolean;
  initialData?: TadEmployee | null;
  vendors: TadVendorMaster[];
  employees?: Employee[];
  onSave: (input: TadEmployeeInput, existing?: TadEmployee | null) => Promise<string>;
  onClose: () => void;
}

const emptyCertEntry = (): TadCertificationItem => ({
  certId: `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  namaSertifikasi: '',
  nomorSertifikat: '',
  lembagaPenerbit: '',
  tanggalTerbit: '',
  tanggalKedaluwarsa: '',
  fileUrl: '',
  fileName: '',
  keterangan: '',
});

export const TadFormModal: React.FC<TadFormModalProps> = ({
  open,
  initialData,
  vendors,
  employees = [],
  onSave,
  onClose,
}) => {
  const [nama, setNama] = useState('');
  const [nid, setNid] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [unitKerja, setUnitKerja] = useState('');
  const [lokasiPembangkit, setLokasiPembangkit] = useState('');
  const [atasanId, setAtasanId] = useState('');
  const [atasanNama, setAtasanNama] = useState('');
  const [atasanJabatan, setAtasanJabatan] = useState('');
  const [atasanSearch, setAtasanSearch] = useState('');
  const [manualAtasanMode, setManualAtasanMode] = useState(false);
  const [perusahaan, setPerusahaan] = useState('');
  const [logoPerusahaanUrl, setLogoPerusahaanUrl] = useState('');
  const [agama, setAgama] = useState('');
  const [alamatLengkap, setAlamatLengkap] = useState('');
  const [tempatLahir, setTempatLahir] = useState('');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [tanggalMasukKerja, setTanggalMasukKerja] = useState('');
  const [nomorKtp, setNomorKtp] = useState('');
  const [nomorNpwp, setNomorNpwp] = useState('');
  const [email, setEmail] = useState('');
  const [pendidikanTerakhir, setPendidikanTerakhir] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [riwayatSertifikasi, setRiwayatSertifikasi] = useState<TadCertificationItem[]>([]);

  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCertIdx, setUploadingCertIdx] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setAtasanSearch('');
    if (initialData) {
      setNama(initialData.nama || '');
      setNid(initialData.nid || '');
      setJabatan(initialData.jabatan || '');
      setUnitKerja(initialData.unitKerja || '');
      setLokasiPembangkit(initialData.lokasiPembangkit || '');
      setAtasanId(initialData.atasanId || '');
      setAtasanNama(initialData.atasanNama || '');
      setAtasanJabatan(initialData.atasanJabatan || '');
      setManualAtasanMode(Boolean(initialData.atasanNama && !initialData.atasanId));
      setPerusahaan(initialData.perusahaan || '');
      setLogoPerusahaanUrl(initialData.logoPerusahaanUrl || '');
      setAgama(initialData.agama || '');
      setAlamatLengkap(initialData.alamatLengkap || '');
      setTempatLahir(initialData.tempatLahir || '');
      setTanggalLahir(initialData.tanggalLahir || '');
      setTanggalMasukKerja(initialData.tanggalMasukKerja || '');
      setNomorKtp(initialData.nomorKtp || '');
      setNomorNpwp(initialData.nomorNpwp || '');
      setEmail(initialData.email || '');
      setPendidikanTerakhir(initialData.pendidikanTerakhir || '');
      setFotoUrl(initialData.fotoUrl || '');
      setRiwayatSertifikasi(
        Array.isArray(initialData.riwayatSertifikasi)
          ? initialData.riwayatSertifikasi.map((c) => ({ ...c }))
          : []
      );
    } else {
      setNama('');
      setNid('');
      setJabatan('');
      setUnitKerja('');
      setLokasiPembangkit('');
      setAtasanId('');
      setAtasanNama('');
      setAtasanJabatan('');
      setManualAtasanMode(false);
      setPerusahaan('');
      setLogoPerusahaanUrl('');
      setAgama('');
      setAlamatLengkap('');
      setTempatLahir('');
      setTanggalLahir('');
      setTanggalMasukKerja('');
      setNomorKtp('');
      setNomorNpwp('');
      setEmail('');
      setPendidikanTerakhir('');
      setFotoUrl('');
      setRiwayatSertifikasi([]);
    }
  }, [open, initialData]);

  const activeEmployees = useMemo(
    () => employees.filter(isEmployeeActiveInOrg),
    [employees]
  );

  const atasanCandidates = useMemo(() => {
    const q = atasanSearch.trim().toLowerCase();
    const targetUnit = unitKerja.trim().toLowerCase();
    return activeEmployees
      .filter((emp) => {
        if (!q) return true;
        return (
          (emp.fullName || '').toLowerCase().includes(q) ||
          (emp.nip || '').toLowerCase().includes(q) ||
          (emp.jabatanLengkap || '').toLowerCase().includes(q) ||
          (emp.unitPelaksana || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aUnit = resolveEmployeeUnit(a).toLowerCase();
        const bUnit = resolveEmployeeUnit(b).toLowerCase();
        const aMatch = targetUnit && (aUnit === targetUnit || targetUnit.includes(aUnit) || aUnit.includes(targetUnit));
        const bMatch = targetUnit && (bUnit === targetUnit || targetUnit.includes(bUnit) || bUnit.includes(targetUnit));
        if (aMatch && !bMatch) return -1;
        if (!aMatch && bMatch) return 1;
        return (a.fullName || '').localeCompare(b.fullName || '', 'id');
      });
  }, [activeEmployees, atasanSearch, unitKerja]);

  const matchedAtasanEmployee = useMemo(
    () =>
      atasanId
        ? activeEmployees.find((emp) => emp.id === atasanId) ||
          employees.find((emp) => emp.id === atasanId) ||
          null
        : null,
    [activeEmployees, employees, atasanId]
  );

  const locationOptions = useMemo(() => {
    const base = getLocationsForTadUnit(unitKerja);
    if (
      lokasiPembangkit &&
      !base.includes(lokasiPembangkit) &&
      isLocationValidForTadUnit(unitKerja, lokasiPembangkit)
    ) {
      return [...base, lokasiPembangkit];
    }
    return base;
  }, [unitKerja, lokasiPembangkit]);

  const selectedVendorLogo = useMemo(() => {
    if (logoPerusahaanUrl.trim()) return logoPerusahaanUrl.trim();
    const matched = vendors.find(
      (v) => v.namaPerusahaan.trim().toLowerCase() === perusahaan.trim().toLowerCase()
    );
    return matched?.logoUrl || null;
  }, [logoPerusahaanUrl, perusahaan, vendors]);

  if (!open) return null;

  const handleUnitChange = (nextUnit: string) => {
    setUnitKerja(nextUnit);
    if (!nextUnit) {
      setLokasiPembangkit('');
      return;
    }
    const locs = getLocationsForTadUnit(nextUnit);
    if (locs.length === 1) {
      setLokasiPembangkit(locs[0]);
    } else if (!locs.includes(lokasiPembangkit)) {
      setLokasiPembangkit('');
    }
  };

  const handlePerusahaanChange = (nextPerusahaan: string) => {
    setPerusahaan(nextPerusahaan);
    const matched = vendors.find(
      (v) => v.namaPerusahaan.trim().toLowerCase() === nextPerusahaan.trim().toLowerCase()
    );
    if (matched?.logoUrl) {
      setLogoPerusahaanUrl(matched.logoUrl);
    } else if (!nextPerusahaan) {
      setLogoPerusahaanUrl('');
    }
  };

  const handleUploadFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const fileErr = validateTadImageFile(file, 'Foto TAD');
    if (fileErr) {
      setErrorMsg(fileErr);
      return;
    }
    setErrorMsg(null);
    setUploadingFoto(true);
    setUploadProgress(0);
    try {
      const url = await uploadFileSmart({
        file,
        storagePath: 'tad/photos',
        category: 'tad_photo',
        label: 'Foto TAD',
        onProgress: (pct) => setUploadProgress(pct),
      });
      setFotoUrl(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah foto TAD.');
    } finally {
      setUploadingFoto(false);
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const fileErr = validateTadImageFile(file, 'Logo Perusahaan');
    if (fileErr) {
      setErrorMsg(fileErr);
      return;
    }
    setErrorMsg(null);
    setUploadingLogo(true);
    setUploadProgress(0);
    try {
      const url = await uploadFileSmart({
        file,
        storagePath: 'tad/logos',
        category: 'tad_vendor_logo',
        label: 'Logo Perusahaan',
        onProgress: (pct) => setUploadProgress(pct),
      });
      setLogoPerusahaanUrl(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunggah logo perusahaan.'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUploadCertFile = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const fileErr = validateTadCertFile(file);
    if (fileErr) {
      setErrorMsg(fileErr);
      return;
    }
    setErrorMsg(null);
    setUploadingCertIdx(idx);
    setUploadProgress(0);
    try {
      const url = await uploadFileSmart({
        file,
        storagePath: 'tad/certifications',
        category: 'tad_cert',
        label: 'File Sertifikat',
        onProgress: (pct) => setUploadProgress(pct),
      });
      setRiwayatSertifikasi((prev) =>
        prev.map((item, i) =>
          i === idx ? { ...item, fileUrl: url, fileName: file.name } : item
        )
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunggah file sertifikat.'
      );
    } finally {
      setUploadingCertIdx(null);
    }
  };

  const updateCertField = (
    idx: number,
    field: keyof TadCertificationItem,
    value: string
  ) => {
    setRiwayatSertifikasi((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: TadEmployeeInput = {
      nama,
      nid,
      jabatan,
      unitKerja,
      lokasiPembangkit,
      atasanId: atasanId || null,
      atasanNama,
      atasanJabatan,
      perusahaan,
      logoPerusahaanUrl: logoPerusahaanUrl || selectedVendorLogo || '',
      agama,
      alamatLengkap,
      tempatLahir,
      tanggalLahir,
      tanggalMasukKerja,
      nomorKtp,
      nomorNpwp,
      email,
      pendidikanTerakhir,
      fotoUrl,
      riwayatSertifikasi,
    };

    const validation = validateTadFormInput(payload);
    if (!validation.valid) {
      setErrorMsg(Object.values(validation.errors)[0] || 'Periksa kembali format input.');
      return;
    }

    setSaving(true);
    try {
      await onSave(payload, initialData || null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data TAD.');
    } finally {
      setSaving(false);
    }
  };

  const isAnyUploading = uploadingFoto || uploadingLogo || uploadingCertIdx !== null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={() => !saving && !isAnyUploading && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center shrink-0">
              <User size={19} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                {initialData ? 'Edit Data Tenaga Alih Daya (TAD)' : 'Form Input Data Tenaga Alih Daya (TAD)'}
              </h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                UP Kapuas &amp; Unit Layanan · Seluruh 17 field bersifat opsional
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving || isAnyUploading}
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="p-3.5 rounded-xl bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25 flex items-start gap-2.5 text-xs text-[#173B65] dark:text-[#72C8F1]">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              <strong>Fleksibilitas Input:</strong> Semua field bersifat <strong>opsional</strong> (tidak wajib diisi saat awal input). Anda tetap dapat menekan tombol <strong>Simpan</strong> meski form masih kosong atau terisi sebagian, lalu melengkapinya kapan saja.
            </span>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/50 flex items-center gap-2.5 text-xs font-bold text-red-600 dark:text-red-300">
              <AlertCircle size={16} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section 1: Foto & Penempatan Utama */}
          <div className="space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1] border-b border-slate-100 dark:border-slate-800 pb-2">
              A. Identitas Pekerjaan, Unit &amp; Perusahaan Penyedia
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* 16. Foto TAD */}
              <div className="md:col-span-4 flex flex-col items-center justify-center p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#091426] space-y-3">
                <TadAvatar fotoUrl={fotoUrl} nama={nama} size="lg" />
                <div className="text-center space-y-1.5 w-full">
                  <p className="text-[11px] font-bold text-[#173B65] dark:text-slate-200">
                    16. Foto TAD (Opsional)
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0072BC] hover:bg-[#173B65] text-white text-[11px] font-bold cursor-pointer transition-colors">
                      {uploadingFoto ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          {uploadProgress}%
                        </>
                      ) : (
                        <>
                          <Upload size={13} />
                          Unggah Foto
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleUploadFoto}
                        disabled={uploadingFoto}
                        className="hidden"
                      />
                    </label>
                    {fotoUrl && (
                      <button
                        type="button"
                        onClick={() => setFotoUrl('')}
                        className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-[11px] font-bold hover:bg-red-100"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400">JPG, PNG, WEBP</p>
                </div>
              </div>

              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    1. Nama Lengkap
                  </label>
                  <input
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Ahmad Kurniawan (Opsional)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    2. NID
                  </label>
                  <input
                    type="text"
                    value={nid}
                    onChange={(e) => setNid(e.target.value)}
                    placeholder="Contoh: TAD-2026001 (Opsional)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    3. Jabatan
                  </label>
                  <input
                    type="text"
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    placeholder="Contoh: Operator PLTD / Security / CS"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    11. Tanggal Masuk Kerja
                  </label>
                  <input
                    type="date"
                    value={tanggalMasukKerja}
                    onChange={(e) => setTanggalMasukKerja(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    4. Unit Kerja (Unit Layanan)
                  </label>
                  <select
                    value={unitKerja}
                    onChange={(e) => handleUnitChange(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    <option value="">— Pilih Unit Kerja (Opsional) —</option>
                    {TAD_UNIT_OPTIONS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    4b. Lokasi Pembangkit
                  </label>
                  <select
                    value={lokasiPembangkit}
                    onChange={(e) => setLokasiPembangkit(e.target.value)}
                    disabled={!unitKerja}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC] disabled:opacity-50"
                  >
                    <option value="">
                      {unitKerja
                        ? '— Pilih Lokasi Pembangkit (Opsional) —'
                        : 'Pilih Unit Kerja terlebih dahulu'}
                    </option>
                    {locationOptions.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 4c. Atasan Langsung (diambil dari Data Pegawai SIMAP) */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#091426] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#173B65] dark:text-slate-200">
                    <UserCheck size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                    Atasan Langsung (Dari Data Pegawai SIMAP)
                  </label>
                  <p className="text-[10px] text-slate-400">
                    Pilih atasan langsung / pembina dari daftar pegawai aktif PLN NP UP Kapuas (opsional).
                  </p>
                </div>
                <div className="relative sm:w-64">
                  <Search
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={atasanSearch}
                    onChange={(e) => setAtasanSearch(e.target.value)}
                    placeholder="Cari nama / NIP / jabatan atasan..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={!manualAtasanMode ? 'sm:col-span-2' : ''}>
                  <select
                    value={manualAtasanMode ? '__manual__' : atasanId}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__manual__') {
                        setManualAtasanMode(true);
                        setAtasanId('');
                      } else if (!val) {
                        setManualAtasanMode(false);
                        setAtasanId('');
                        setAtasanNama('');
                        setAtasanJabatan('');
                      } else {
                        setManualAtasanMode(false);
                        const chosen =
                          activeEmployees.find((emp) => emp.id === val) ||
                          employees.find((emp) => emp.id === val);
                        setAtasanId(val);
                        setAtasanNama(chosen?.fullName || '');
                        setAtasanJabatan(chosen?.jabatanLengkap || '');
                      }
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    <option value="">— Belum Dipilih / Tidak Ada Atasan (Opsional) —</option>
                    {atasanCandidates.map((emp) => (
                      <option key={emp.id || emp.nip} value={emp.id || ''}>
                        {emp.fullName} — {emp.jabatanLengkap || 'Tanpa Jabatan'} ({emp.unitPelaksana} · NIP {emp.nip})
                      </option>
                    ))}
                    {atasanId && !matchedAtasanEmployee && atasanNama && (
                      <option value={atasanId}>
                        {atasanNama}
                        {atasanJabatan ? ` — ${atasanJabatan}` : ''} (Tersimpan)
                      </option>
                    )}
                    <option value="__manual__">
                      + Input Nama Atasan Manual (Tidak Terdaftar di Data Pegawai)
                    </option>
                  </select>
                </div>

                {!manualAtasanMode && (atasanId || atasanNama) && (
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 text-xs">
                    <div className="text-[#173B65] dark:text-slate-200">
                      <span className="font-bold">Atasan Terpilih:</span>{' '}
                      <span className="font-extrabold">
                        {matchedAtasanEmployee?.fullName || atasanNama}
                      </span>
                      {(matchedAtasanEmployee?.jabatanLengkap || atasanJabatan) && (
                        <span className="text-slate-600 dark:text-slate-300">
                          {' '}
                          · {matchedAtasanEmployee?.jabatanLengkap || atasanJabatan}
                        </span>
                      )}
                      {matchedAtasanEmployee?.unitPelaksana && (
                        <span className="text-[#0072BC] dark:text-[#72C8F1] font-semibold">
                          {' '}
                          ({matchedAtasanEmployee.unitPelaksana})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAtasanId('');
                        setAtasanNama('');
                        setAtasanJabatan('');
                      }}
                      className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline"
                    >
                      Hapus Pilihan
                    </button>
                  </div>
                )}

                {manualAtasanMode && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        Nama Atasan Langsung
                      </label>
                      <input
                        type="text"
                        value={atasanNama}
                        onChange={(e) => setAtasanNama(e.target.value)}
                        placeholder="Masukkan nama lengkap atasan"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        Jabatan Atasan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={atasanJabatan}
                        onChange={(e) => setAtasanJabatan(e.target.value)}
                        placeholder="Contoh: Team Leader Operasi"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* 5. Perusahaan & 6. Logo Perusahaan */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#091426] grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-7 space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  5. Perusahaan Penyedia TAD
                </label>
                <select
                  value={perusahaan}
                  onChange={(e) => handlePerusahaanChange(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                >
                  <option value="">— Pilih Perusahaan Penyedia (Opsional) —</option>
                  {vendors.map((v) => (
                    <option key={v.vendorId} value={v.namaPerusahaan}>
                      {v.namaPerusahaan}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400">
                  Logo perusahaan dari Master Perusahaan akan tampil otomatis saat perusahaan dipilih.
                </p>
              </div>

              <div className="sm:col-span-5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    6. Logo Perusahaan
                  </p>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold cursor-pointer hover:border-[#0072BC] transition-colors">
                      {uploadingLogo ? (
                        <>
                          <Loader2 size={12} className="animate-spin" />
                          {uploadProgress}%
                        </>
                      ) : (
                        <>
                          <Upload size={12} />
                          Upload Logo
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleUploadLogo}
                        disabled={uploadingLogo}
                        className="hidden"
                      />
                    </label>
                    {logoPerusahaanUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoPerusahaanUrl('')}
                        className="text-[11px] font-bold text-red-500 hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <TadLogoBadge
                  logoUrl={selectedVendorLogo}
                  companyName={perusahaan}
                  size="lg"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Data Pribadi & Kontak */}
          <div className="space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1] border-b border-slate-100 dark:border-slate-800 pb-2">
              B. Data Identitas Pribadi, Pendidikan &amp; Kontak
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  7. Agama
                </label>
                <select
                  value={agama}
                  onChange={(e) => setAgama(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                >
                  <option value="">— Pilih Agama (Opsional) —</option>
                  {TAD_RELIGIONS.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  9. Tempat Lahir
                </label>
                <input
                  type="text"
                  value={tempatLahir}
                  onChange={(e) => setTempatLahir(e.target.value)}
                  placeholder="Contoh: Pontianak"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  10. Tanggal Lahir
                </label>
                <input
                  type="date"
                  value={tanggalLahir}
                  onChange={(e) => setTanggalLahir(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  12. Nomor KTP (NIK)
                </label>
                <input
                  type="text"
                  value={nomorKtp}
                  onChange={(e) => setNomorKtp(e.target.value)}
                  placeholder="16 digit NIK (Opsional)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  13. Nomor NPWP
                </label>
                <input
                  type="text"
                  value={nomorNpwp}
                  onChange={(e) => setNomorNpwp(e.target.value)}
                  placeholder="Nomor NPWP (Opsional)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  14. Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com (Opsional)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  15. Pendidikan Terakhir
                </label>
                <select
                  value={pendidikanTerakhir}
                  onChange={(e) => setPendidikanTerakhir(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                >
                  <option value="">— Pilih Pendidikan Terakhir (Opsional) —</option>
                  {TAD_EDUCATION_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  8. Alamat Lengkap
                </label>
                <textarea
                  rows={2}
                  value={alamatLengkap}
                  onChange={(e) => setAlamatLengkap(e.target.value)}
                  placeholder="Alamat domisili lengkap sesuai KTP / tempat tinggal (Opsional)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>
            </div>
          </div>

          {/* Section 3: 17. Riwayat Sertifikasi Multiple Entry */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Award size={15} className="text-[#0072BC] dark:text-[#72C8F1]" />
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                  17. Riwayat Sertifikasi (Multiple Entry &amp; Upload)
                </h4>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRiwayatSertifikasi((prev) => [...prev, emptyCertEntry()])
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:brightness-95 transition-all"
              >
                <Plus size={14} />
                Tambah Sertifikasi
              </button>
            </div>

            {riwayatSertifikasi.length === 0 ? (
              <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Belum ada entri sertifikasi ditambahkan (Opsional).
                </p>
                <button
                  type="button"
                  onClick={() => setRiwayatSertifikasi([emptyCertEntry()])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:bg-slate-200"
                >
                  <Plus size={13} />
                  Tambah Entri Sertifikasi
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {riwayatSertifikasi.map((cert, idx) => (
                  <div
                    key={cert.certId || idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#091426] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#173B65] dark:text-slate-200">
                        Sertifikasi #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRiwayatSertifikasi((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-[11px] font-bold hover:bg-red-100"
                      >
                        <Trash2 size={12} />
                        Hapus Baris
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Nama Sertifikasi
                        </label>
                        <input
                          type="text"
                          value={cert.namaSertifikasi || ''}
                          onChange={(e) =>
                            updateCertField(idx, 'namaSertifikasi', e.target.value)
                          }
                          placeholder="Contoh: Ahli K3 Umum"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Nomor Sertifikat
                        </label>
                        <input
                          type="text"
                          value={cert.nomorSertifikat || ''}
                          onChange={(e) =>
                            updateCertField(idx, 'nomorSertifikat', e.target.value)
                          }
                          placeholder="Nomor sertifikat"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Lembaga Penerbit
                        </label>
                        <input
                          type="text"
                          value={cert.lembagaPenerbit || ''}
                          onChange={(e) =>
                            updateCertField(idx, 'lembagaPenerbit', e.target.value)
                          }
                          placeholder="Contoh: Kemnaker / BNSP / PLN"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Tanggal Terbit
                        </label>
                        <input
                          type="date"
                          value={cert.tanggalTerbit || ''}
                          onChange={(e) =>
                            updateCertField(idx, 'tanggalTerbit', e.target.value)
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Tanggal Kedaluwarsa
                        </label>
                        <input
                          type="date"
                          value={cert.tanggalKedaluwarsa || ''}
                          onChange={(e) =>
                            updateCertField(idx, 'tanggalKedaluwarsa', e.target.value)
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          File Sertifikat (PDF/JPG/PNG/DOC)
                        </label>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold cursor-pointer hover:border-[#0072BC]">
                            {uploadingCertIdx === idx ? (
                              <>
                                <Loader2 size={12} className="animate-spin" />
                                {uploadProgress}%
                              </>
                            ) : (
                              <>
                                <Upload size={12} />
                                {cert.fileUrl ? 'Ganti File' : 'Unggah File'}
                              </>
                            )}
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                              onChange={(e) => handleUploadCertFile(idx, e)}
                              disabled={uploadingCertIdx === idx}
                              className="hidden"
                            />
                          </label>
                          {cert.fileUrl && (
                            <StoredFileLink
                              url={cert.fileUrl}
                              fileName={cert.fileName || 'sertifikat'}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline truncate max-w-[140px]"
                            >
                              <CheckCircle2 size={12} />
                              <span className="truncate">{cert.fileName || 'Lihat Berkas'}</span>
                            </StoredFileLink>
                          )}
                        </div>
                      </div>

                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Keterangan Tambahan
                        </label>
                        <input
                          type="text"
                          value={cert.keterangan || ''}
                          onChange={(e) =>
                            updateCertField(idx, 'keterangan', e.target.value)
                          }
                          placeholder="Catatan sertifikasi (opsional)"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sticky Footer Actions */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] font-medium text-slate-400">
              {initialData
                ? `ID Internal: ${initialData.tadId || initialData.id}`
                : 'ID Internal TAD dibuat otomatis saat disimpan'}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={saving || isAnyUploading}
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || isAnyUploading}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-md transition-all disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Save size={14} />
                    {initialData ? 'Simpan Perubahan' : 'Simpan Data TAD'}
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
