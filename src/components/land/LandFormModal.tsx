import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Save,
  Loader2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Trash2,
  CalendarClock,
} from 'lucide-react';
import {
  LAND_CERTIFICATE_TYPES,
  LAND_DOCUMENT_CATEGORIES,
  LAND_STATUS_META,
} from '../../data/landConstants';
import { MAX_UPLOAD_SIZE_BYTES, MAX_UPLOAD_SIZE_MB, uploadFileSmart } from '../../lib/fileStorage';
import {
  evaluateLandValidity,
  formatLandDateTime,
  LandRecordInput,
} from '../../lib/landUtils';
import { LandDistrict, LandDocumentCategory, LandRecord } from '../../types';
import LandStatusBadge from './LandStatusBadge';
import { cn } from '../../lib/utils';

interface LandFormModalProps {
  open: boolean;
  initialRecord?: LandRecord | null;
  districts: LandDistrict[];
  currentUserName: string;
  onClose: () => void;
  onSave: (input: LandRecordInput, existingRecord?: LandRecord | null) => Promise<string>;
}

const CUSTOM_TYPE_VALUE = '__CUSTOM__';

const LandFormModal: React.FC<LandFormModalProps> = ({
  open,
  initialRecord,
  districts,
  currentUserName,
  onClose,
  onSave,
}) => {
  const [distrik, setDistrik] = useState('');
  const [jenisMode, setJenisMode] = useState<'preset' | 'custom'>('preset');
  const [jenisPreset, setJenisPreset] = useState('');
  const [jenisCustom, setJenisCustom] = useState('');
  const [lokasiSertifikat, setLokasiSertifikat] = useState('');
  const [nomorSertifikat, setNomorSertifikat] = useState('');
  const [kodeDasarHukum, setKodeDasarHukum] = useState('');
  const [keteranganDasarHukum, setKeteranganDasarHukum] = useState('');
  const [spesifikasi, setSpesifikasi] = useState('');
  const [lembaga, setLembaga] = useState('');
  const [tanggalTerbit, setTanggalTerbit] = useState('');
  const [tanggalBerakhir, setTanggalBerakhir] = useState('');
  const [keteranganRemark, setKeteranganRemark] = useState('');
  const [waktuRemark, setWaktuRemark] = useState('');
  const [keterangan, setKeterangan] = useState('');

  const [dokumenSertifikatUrl, setDokumenSertifikatUrl] = useState('');
  const [dokumenSertifikatName, setDokumenSertifikatName] = useState('');
  const [dokumenDasarHukumUrl, setDokumenDasarHukumUrl] = useState('');
  const [dokumenDasarHukumName, setDokumenDasarHukumName] = useState('');
  const [dokumenPendukungUrl, setDokumenPendukungUrl] = useState('');
  const [dokumenPendukungName, setDokumenPendukungName] = useState('');
  const [fotoScanUrl, setFotoScanUrl] = useState('');
  const [fotoScanName, setFotoScanName] = useState('');

  const [uploadingCat, setUploadingCat] = useState<LandDocumentCategory | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (initialRecord) {
      setDistrik(initialRecord.distrik || '');
      const existingJenis = (initialRecord.jenisSertifikat || '').trim();
      if (!existingJenis) {
        setJenisMode('preset');
        setJenisPreset('');
        setJenisCustom('');
      } else if (LAND_CERTIFICATE_TYPES.includes(existingJenis)) {
        setJenisMode('preset');
        setJenisPreset(existingJenis);
        setJenisCustom('');
      } else {
        setJenisMode('custom');
        setJenisPreset(CUSTOM_TYPE_VALUE);
        setJenisCustom(existingJenis);
      }
      setLokasiSertifikat(initialRecord.lokasiSertifikat || '');
      setNomorSertifikat(initialRecord.nomorSertifikat || '');
      setKodeDasarHukum(initialRecord.kodeDasarHukum || '');
      setKeteranganDasarHukum(initialRecord.keteranganDasarHukum || '');
      setSpesifikasi(initialRecord.spesifikasi || '');
      setLembaga(initialRecord.lembaga || '');
      setTanggalTerbit(initialRecord.tanggalTerbit || '');
      setTanggalBerakhir(initialRecord.tanggalBerakhir || '');
      setKeteranganRemark(initialRecord.keteranganRemark || '');
      setWaktuRemark(
        initialRecord.waktuRemark
          ? initialRecord.waktuRemark.slice(0, 16)
          : ''
      );
      setKeterangan(initialRecord.keterangan || '');
      setDokumenSertifikatUrl(initialRecord.dokumenSertifikatUrl || '');
      setDokumenSertifikatName(initialRecord.dokumenSertifikatName || '');
      setDokumenDasarHukumUrl(initialRecord.dokumenDasarHukumUrl || '');
      setDokumenDasarHukumName(initialRecord.dokumenDasarHukumName || '');
      setDokumenPendukungUrl(initialRecord.dokumenPendukungUrl || '');
      setDokumenPendukungName(initialRecord.dokumenPendukungName || '');
      setFotoScanUrl(initialRecord.fotoScanUrl || '');
      setFotoScanName(initialRecord.fotoScanName || '');
    } else {
      setDistrik('');
      setJenisMode('preset');
      setJenisPreset('');
      setJenisCustom('');
      setLokasiSertifikat('');
      setNomorSertifikat('');
      setKodeDasarHukum('');
      setKeteranganDasarHukum('');
      setSpesifikasi('');
      setLembaga('');
      setTanggalTerbit('');
      setTanggalBerakhir('');
      setKeteranganRemark('');
      setWaktuRemark('');
      setKeterangan('');
      setDokumenSertifikatUrl('');
      setDokumenSertifikatName('');
      setDokumenDasarHukumUrl('');
      setDokumenDasarHukumName('');
      setDokumenPendukungUrl('');
      setDokumenPendukungName('');
      setFotoScanUrl('');
      setFotoScanName('');
    }
  }, [open, initialRecord]);

  const activeDistrictNames = useMemo(
    () => districts.filter((d) => d.isActive).map((d) => d.name),
    [districts]
  );

  // Preserve current district option if editing a record belonging to an inactive/custom district
  const districtOptions = useMemo(() => {
    const list = [...activeDistrictNames];
    if (distrik && !list.some((n) => n.toLowerCase() === distrik.toLowerCase())) {
      list.push(distrik);
    }
    return list;
  }, [activeDistrictNames, distrik]);

  const autoValidity = useMemo(
    () => evaluateLandValidity(tanggalTerbit || null, tanggalBerakhir || null),
    [tanggalTerbit, tanggalBerakhir]
  );

  const handleFileUpload = async (
    category: LandDocumentCategory,
    file: File | undefined
  ) => {
    if (!file) return;
    setErrorMsg('');
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      setErrorMsg(`Ukuran file maksimal ${MAX_UPLOAD_SIZE_MB} MB.`);
      return;
    }

    const meta = LAND_DOCUMENT_CATEGORIES.find((c) => c.category === category)!;
    setUploadingCat(category);
    setUploadProgress(5);
    try {
      const storagePath = `land_records/${Date.now()}_${category}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const url = await uploadFileSmart({
        file,
        fileName: file.name,
        storagePath,
        category: meta.storageCategory,
        label: meta.label,
        onProgress: (pct) => setUploadProgress(pct),
      });

      if (category === 'sertifikat') {
        setDokumenSertifikatUrl(url);
        setDokumenSertifikatName(file.name);
      } else if (category === 'dasar_hukum') {
        setDokumenDasarHukumUrl(url);
        setDokumenDasarHukumName(file.name);
      } else if (category === 'pendukung') {
        setDokumenPendukungUrl(url);
        setDokumenPendukungName(file.name);
      } else {
        setFotoScanUrl(url);
        setFotoScanName(file.name);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunggah berkas dokumen.');
    } finally {
      setUploadingCat(null);
      setUploadProgress(0);
    }
  };

  const getAttachmentState = (category: LandDocumentCategory) => {
    if (category === 'sertifikat') {
      return {
        url: dokumenSertifikatUrl,
        name: dokumenSertifikatName,
        clear: () => {
          setDokumenSertifikatUrl('');
          setDokumenSertifikatName('');
        },
      };
    }
    if (category === 'dasar_hukum') {
      return {
        url: dokumenDasarHukumUrl,
        name: dokumenDasarHukumName,
        clear: () => {
          setDokumenDasarHukumUrl('');
          setDokumenDasarHukumName('');
        },
      };
    }
    if (category === 'pendukung') {
      return {
        url: dokumenPendukungUrl,
        name: dokumenPendukungName,
        clear: () => {
          setDokumenPendukungUrl('');
          setDokumenPendukungName('');
        },
      };
    }
    return {
      url: fotoScanUrl,
      name: fotoScanName,
      clear: () => {
        setFotoScanUrl('');
        setFotoScanName('');
      },
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const jenisSertifikat =
        jenisMode === 'custom' ? jenisCustom.trim() : jenisPreset.trim();

      await onSave(
        {
          distrik: distrik || null,
          jenisSertifikat: jenisSertifikat || null,
          lokasiSertifikat: lokasiSertifikat || null,
          nomorSertifikat: nomorSertifikat || null,
          kodeDasarHukum: kodeDasarHukum || null,
          keteranganDasarHukum: keteranganDasarHukum || null,
          spesifikasi: spesifikasi || null,
          lembaga: lembaga || null,
          tanggalTerbit: tanggalTerbit || null,
          tanggalBerakhir: tanggalBerakhir || null,
          keteranganRemark: keteranganRemark || null,
          waktuRemark: waktuRemark || null,
          keterangan: keterangan || null,
          dokumenSertifikatUrl: dokumenSertifikatUrl || null,
          dokumenSertifikatName: dokumenSertifikatName || null,
          dokumenDasarHukumUrl: dokumenDasarHukumUrl || null,
          dokumenDasarHukumName: dokumenDasarHukumName || null,
          dokumenPendukungUrl: dokumenPendukungUrl || null,
          dokumenPendukungName: dokumenPendukungName || null,
          fotoScanUrl: fotoScanUrl || null,
          fotoScanName: fotoScanName || null,
        },
        initialRecord
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan data pertanahan.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const isEdit = Boolean(initialRecord);
  const statusMeta = LAND_STATUS_META[autoValidity.status];

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
          <div>
            <h3 className="text-base font-extrabold text-[#173B65] dark:text-slate-100">
              {isEdit ? 'Edit Data Pertanahan UP Kapuas' : 'Input Data Pertanahan Baru'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Semua field bersifat fleksibel; data yang belum lengkap tetap dapat disimpan dan dilengkapi kemudian.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Auto Validity Preview Banner (Field 11) */}
          <div
            className={cn(
              'p-4 rounded-xl border border-l-4 bg-[#F8FBFD] dark:bg-[#0B172A] border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
              statusMeta.borderClass
            )}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <CalendarClock size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                <span>11. Status Expired (Perhitungan Otomatis)</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Sisa Masa Berlaku:{' '}
                <strong className="text-[#173B65] dark:text-white">
                  {autoValidity.remainingLabel}
                </strong>{' '}
                · Durasi:{' '}
                <strong className="text-[#173B65] dark:text-white">
                  {autoValidity.durationLabel}
                </strong>
              </p>
            </div>
            <LandStatusBadge
              status={autoValidity.status}
              daysRemaining={autoValidity.daysRemaining}
            />
          </div>

          {/* Section 1: Identitas Lahan & Sertifikat */}
          <div className="space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1] border-b border-slate-100 dark:border-slate-800 pb-1.5">
              A. Identitas Lahan &amp; Sertifikat
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. Distrik */}
              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  1. Distrik
                </label>
                <select
                  value={distrik}
                  onChange={(e) => setDistrik(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                >
                  <option value="">-- Pilih Distrik --</option>
                  {districtOptions.map((dName) => (
                    <option key={dName} value={dName}>
                      {dName}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Jenis Sertifikat */}
              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  2. Jenis Sertifikat
                </label>
                <select
                  value={jenisMode === 'custom' ? CUSTOM_TYPE_VALUE : jenisPreset}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === CUSTOM_TYPE_VALUE) {
                      setJenisMode('custom');
                      setJenisPreset(CUSTOM_TYPE_VALUE);
                    } else {
                      setJenisMode('preset');
                      setJenisPreset(val);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                >
                  <option value="">-- Pilih Jenis Sertifikat --</option>
                  {LAND_CERTIFICATE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value={CUSTOM_TYPE_VALUE}>+ Input Jenis Lainnya (Manual)</option>
                </select>
                {jenisMode === 'custom' && (
                  <input
                    type="text"
                    value={jenisCustom}
                    onChange={(e) => setJenisCustom(e.target.value)}
                    placeholder="Ketik jenis sertifikat secara manual..."
                    className="mt-2 w-full px-3.5 py-2 rounded-xl border border-[#72C8F1] bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                  />
                )}
              </div>

              {/* 4. Nomor Sertifikat */}
              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  4. Nomor Sertifikat
                </label>
                <input
                  type="text"
                  value={nomorSertifikat}
                  onChange={(e) => setNomorSertifikat(e.target.value)}
                  placeholder="Contoh: 14.01.05.02.3.00125"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              </div>

              {/* 8. Lembaga */}
              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  8. Lembaga Penerbit
                </label>
                <input
                  type="text"
                  value={lembaga}
                  onChange={(e) => setLembaga(e.target.value)}
                  placeholder="Contoh: ATR/BPN Kota Pontianak"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              </div>
            </div>

            {/* 3. Lokasi Sertifikat */}
            <div>
              <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                3. Lokasi Sertifikat
              </label>
              <textarea
                rows={2}
                value={lokasiSertifikat}
                onChange={(e) => setLokasiSertifikat(e.target.value)}
                placeholder="Alamat lengkap / kelurahan / kecamatan / koordinat lokasi lahan..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            </div>

            {/* 7. Spesifikasi */}
            <div>
              <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                7. Spesifikasi (Luas, Batas, Peruntukan)
              </label>
              <textarea
                rows={2}
                value={spesifikasi}
                onChange={(e) => setSpesifikasi(e.target.value)}
                placeholder="Contoh: Luas 15.420 m² · Areal Pembangkit & Gardu Induk"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            </div>
          </div>

          {/* Section 2: Dasar Hukum & Masa Berlaku */}
          <div className="space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1] border-b border-slate-100 dark:border-slate-800 pb-1.5">
              B. Dasar Hukum &amp; Masa Berlaku Sertifikat
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 5. Kode Dasar Hukum */}
              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  5. Kode Dasar Hukum
                </label>
                <input
                  type="text"
                  value={kodeDasarHukum}
                  onChange={(e) => setKodeDasarHukum(e.target.value)}
                  placeholder="Contoh: SK-BPN-2010/045"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              </div>

              {/* 9. Tanggal Terbit */}
              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  9. Tanggal Terbit
                </label>
                <input
                  type="date"
                  value={tanggalTerbit}
                  onChange={(e) => setTanggalTerbit(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              </div>

              {/* 10. Tanggal Berakhir */}
              <div>
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  10. Tanggal Berakhir
                </label>
                <input
                  type="date"
                  value={tanggalBerakhir}
                  onChange={(e) => setTanggalBerakhir(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Kosongkan jika belum ada / berlaku tetap (status: BELUM DITENTUKAN).
                </p>
              </div>
            </div>

            {/* 6. Keterangan Dasar Hukum */}
            <div>
              <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                6. Keterangan Dasar Hukum
              </label>
              <textarea
                rows={2}
                value={keteranganDasarHukum}
                onChange={(e) => setKeteranganDasarHukum(e.target.value)}
                placeholder="Uraian SK, Akta Perolehan, Peraturan, atau Riwayat Penguasaan Tanah..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            </div>
          </div>

          {/* Section 3: Remark & Keterangan Tambahan */}
          <div className="space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1] border-b border-slate-100 dark:border-slate-800 pb-1.5">
              C. Remark &amp; Catatan Pengawasan
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 12. Keterangan Remark */}
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                  12. Keterangan Remark
                </label>
                <textarea
                  rows={2}
                  value={keteranganRemark}
                  onChange={(e) => setKeteranganRemark(e.target.value)}
                  placeholder="Catatan tindak lanjut, proses perpanjangan, atau kendala legalitas..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              </div>

              {/* 13. Waktu Remark */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200">
                    13. Waktu Remark
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      const pad = (n: number) => String(n).padStart(2, '0');
                      setWaktuRemark(
                        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
                      );
                    }}
                    className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                  >
                    Isi Sekarang
                  </button>
                </div>
                <input
                  type="datetime-local"
                  value={waktuRemark}
                  onChange={(e) => setWaktuRemark(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              </div>
            </div>

            {/* 14. Keterangan */}
            <div>
              <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-1.5">
                14. Keterangan
              </label>
              <textarea
                rows={2}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan umum lokasi penyimpanan arsip fisik atau keterangan tambahan..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            </div>
          </div>

          {/* Section 4: Upload Dokumen Pendukung (Appended to documentHistory on save) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                D. Upload Dokumen &amp; Arsip Digital (Maks. {MAX_UPLOAD_SIZE_MB} MB / berkas)
              </h4>
              <span className="text-[10px] text-slate-400">
                Riwayat versi upload sebelumnya tetap tersimpan otomatis
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {LAND_DOCUMENT_CATEGORIES.map((cat) => {
                const state = getAttachmentState(cat.category);
                const isUploading = uploadingCat === cat.category;
                return (
                  <div
                    key={cat.category}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                          {cat.label}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {cat.description}
                        </p>
                      </div>
                      {state.url && (
                        <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
                      )}
                    </div>

                    {state.url ? (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-emerald-200 dark:border-emerald-800/60">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                          <FileText size={13} className="shrink-0" />
                          <span className="truncate">{state.name || cat.label}</span>
                        </span>
                        <button
                          type="button"
                          onClick={state.clear}
                          title="Lepas dokumen aktif (riwayat lama tetap tercatat)"
                          className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ) : null}

                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 hover:border-[#0072BC] text-[11px] font-bold text-[#173B65] dark:text-slate-200 cursor-pointer transition-colors">
                      {isUploading ? (
                        <>
                          <Loader2 size={13} className="animate-spin text-[#0072BC]" />
                          <span>Mengunggah ({uploadProgress}%)...</span>
                        </>
                      ) : (
                        <>
                          <Upload size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
                          <span>{state.url ? 'Ganti / Unggah Versi Baru' : 'Pilih File Dokumen'}</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept={cat.accept}
                        disabled={Boolean(uploadingCat)}
                        className="hidden"
                        onChange={(e) => {
                          handleFileUpload(cat.category, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Audit Footer Info */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Tanggal Input Data:{' '}
              <strong className="text-[#173B65] dark:text-slate-200">
                {initialRecord?.tanggalInputData
                  ? formatLandDateTime(initialRecord.tanggalInputData)
                  : formatLandDateTime(new Date().toISOString())}
              </strong>
            </span>
            <span>
              User Input / Pembaruan:{' '}
              <strong className="text-[#173B65] dark:text-slate-200">
                {initialRecord?.inputByName || currentUserName}
              </strong>
            </span>
          </div>
        </form>

        {/* Actions Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting || Boolean(uploadingCat)}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting || Boolean(uploadingCat)}
            onClick={handleSubmit}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Save size={15} />
            )}
            <span>{isEdit ? 'Simpan Perubahan' : 'Simpan Data Pertanahan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default LandFormModal;
