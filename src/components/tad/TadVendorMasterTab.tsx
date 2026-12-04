import React, { useMemo, useState } from 'react';
import {
  Building2,
  Upload,
  Loader2,
  Plus,
  Edit,
  Save,
  X,
  AlertCircle,
  CheckCircle2,
  Users,
} from 'lucide-react';
import { TadEmployee, TadVendorMaster } from '../../types';
import { uploadFileSmart } from '../../lib/fileStorage';
import { validateTadImageFile } from '../../lib/tadUtils';
import { SectionCard } from '../common/DashboardUI';
import { TadLogoBadge } from './TadLogoBadge';

interface TadVendorMasterTabProps {
  vendors: TadVendorMaster[];
  records: TadEmployee[];
  canEdit: boolean;
  onSaveVendor: (input: {
    vendorId?: string;
    namaPerusahaan: string;
    kodeVendor?: string | null;
    logoUrl?: string | null;
    alamat?: string | null;
    kontakPic?: string | null;
    nomorTelepon?: string | null;
    email?: string | null;
    isActive?: boolean;
  }) => Promise<string>;
}

export const TadVendorMasterTab: React.FC<TadVendorMasterTabProps> = ({
  vendors,
  records,
  canEdit,
  onSaveVendor,
}) => {
  const [uploadingVendorId, setUploadingVendorId] = useState<string | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [editingVendor, setEditingVendor] = useState<TadVendorMaster | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  const [formNama, setFormNama] = useState('');
  const [formKode, setFormKode] = useState('');
  const [formAlamat, setFormAlamat] = useState('');
  const [formPic, setFormPic] = useState('');
  const [formTelp, setFormTelp] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [savingForm, setSavingForm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const tadCountByVendor = useMemo(() => {
    const map = new Map<string, number>();
    records.forEach((r) => {
      const key = (r.perusahaan || '').trim().toLowerCase();
      if (key) {
        map.set(key, (map.get(key) || 0) + 1);
      }
    });
    return map;
  }, [records]);

  const handleQuickLogoUpload = async (
    vendor: TadVendorMaster,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const err = validateTadImageFile(file, 'Logo Perusahaan');
    if (err) {
      setFeedback({ type: 'err', text: err });
      return;
    }

    setFeedback(null);
    setUploadingVendorId(vendor.vendorId);
    setUploadPct(0);
    try {
      const url = await uploadFileSmart({
        file,
        storagePath: `tad/vendors/${vendor.vendorId}`,
        category: 'tad_vendor_logo',
        label: `Logo ${vendor.namaPerusahaan}`,
        onProgress: (p) => setUploadPct(p),
      });
      await onSaveVendor({
        vendorId: vendor.vendorId,
        namaPerusahaan: vendor.namaPerusahaan,
        kodeVendor: vendor.kodeVendor,
        logoUrl: url,
        alamat: vendor.alamat,
        kontakPic: vendor.kontakPic,
        nomorTelepon: vendor.nomorTelepon,
        email: vendor.email,
        isActive: vendor.isActive,
      });
      setFeedback({
        type: 'ok',
        text: `Logo ${vendor.namaPerusahaan} berhasil diperbarui dan otomatis tampil di modul TAD.`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'Gagal mengunggah logo vendor.',
      });
    } finally {
      setUploadingVendorId(null);
    }
  };

  const openEditModal = (vendor: TadVendorMaster) => {
    setEditingVendor(vendor);
    setCreatingNew(false);
    setFormNama(vendor.namaPerusahaan);
    setFormKode(vendor.kodeVendor || '');
    setFormAlamat(vendor.alamat || '');
    setFormPic(vendor.kontakPic || '');
    setFormTelp(vendor.nomorTelepon || '');
    setFormEmail(vendor.email || '');
  };

  const openCreateModal = () => {
    setEditingVendor(null);
    setCreatingNew(true);
    setFormNama('');
    setFormKode('');
    setFormAlamat('');
    setFormPic('');
    setFormTelp('');
    setFormEmail('');
  };

  const handleSaveVendorForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNama.trim()) {
      setFeedback({ type: 'err', text: 'Nama perusahaan penyedia harus diisi.' });
      return;
    }
    setSavingForm(true);
    setFeedback(null);
    try {
      await onSaveVendor({
        vendorId: editingVendor?.vendorId,
        namaPerusahaan: formNama.trim(),
        kodeVendor: formKode,
        logoUrl: editingVendor?.logoUrl || null,
        alamat: formAlamat,
        kontakPic: formPic,
        nomorTelepon: formTelp,
        email: formEmail,
        isActive: true,
      });
      setFeedback({
        type: 'ok',
        text: `Data perusahaan penyedia "${formNama.trim()}" berhasil disimpan.`,
      });
      setEditingVendor(null);
      setCreatingNew(false);
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'Gagal menyimpan vendor.',
      });
    } finally {
      setSavingForm(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionCard
        title="Master Perusahaan Penyedia TAD &amp; Pengaturan Logo"
        subtitle="Logo yang diunggah pada Master Perusahaan akan otomatis tampil saat perusahaan dipilih di form maupun profil TAD"
        icon={Building2}
        action={
          canEdit ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
            >
              <Plus size={14} />
              Tambah Perusahaan
            </button>
          ) : undefined
        }
      >
        {feedback && (
          <div
            className={`mb-4 p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-bold ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-300'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 size={16} />
            ) : (
              <AlertCircle size={16} />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {vendors.map((vendor) => {
            const count =
              tadCountByVendor.get(vendor.namaPerusahaan.trim().toLowerCase()) || 0;
            const isUploading = uploadingVendorId === vendor.vendorId;
            return (
              <div
                key={vendor.vendorId}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#091426] flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <TadLogoBadge
                      logoUrl={vendor.logoUrl}
                      companyName={vendor.namaPerusahaan}
                      size="lg"
                    />
                    <div className="min-w-0 space-y-1">
                      <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100 leading-snug">
                        {vendor.namaPerusahaan}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {vendor.kodeVendor && (
                          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1] font-bold">
                            {vendor.kodeVendor}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Users size={12} className="text-[#0072BC] dark:text-[#72C8F1]" />
                          <strong className="text-[#173B65] dark:text-slate-100 tabular-nums">
                            {count}
                          </strong>{' '}
                          TAD aktif
                        </span>
                      </div>
                      {(vendor.kontakPic || vendor.nomorTelepon || vendor.email) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {[vendor.kontakPic, vendor.nomorTelepon, vendor.email]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {canEdit && (
                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold cursor-pointer transition-colors">
                      {isUploading ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          Mengunggah {uploadPct}%
                        </>
                      ) : (
                        <>
                          <Upload size={13} />
                          {vendor.logoUrl ? 'Ganti Logo Perusahaan' : 'Upload Logo Perusahaan'}
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={(e) => handleQuickLogoUpload(vendor, e)}
                        disabled={isUploading}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => openEditModal(vendor)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] transition-colors"
                    >
                      <Edit size={13} />
                      Edit Info Vendor
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>

      {(editingVendor || creatingNew) && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!savingForm) {
              setEditingVendor(null);
              setCreatingNew(false);
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
              <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                {editingVendor
                  ? 'Edit Informasi Perusahaan Penyedia TAD'
                  : 'Tambah Perusahaan Penyedia TAD Baru'}
              </h4>
              <button
                type="button"
                disabled={savingForm}
                onClick={() => {
                  setEditingVendor(null);
                  setCreatingNew(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveVendorForm} className="p-6 space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Nama Perusahaan Penyedia
                </label>
                <input
                  type="text"
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  placeholder="Contoh: PT ..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Kode Singkat
                  </label>
                  <input
                    type="text"
                    value={formKode}
                    onChange={(e) => setFormKode(e.target.value)}
                    placeholder="Contoh: PCN / MKP"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    PIC Perusahaan
                  </label>
                  <input
                    type="text"
                    value={formPic}
                    onChange={(e) => setFormPic(e.target.value)}
                    placeholder="Nama PIC (opsional)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Nomor Telepon
                  </label>
                  <input
                    type="text"
                    value={formTelp}
                    onChange={(e) => setFormTelp(e.target.value)}
                    placeholder="Nomor kontak (opsional)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Email Perusahaan
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="email@perusahaan.co.id"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Alamat Kantor
                </label>
                <textarea
                  rows={2}
                  value={formAlamat}
                  onChange={(e) => setFormAlamat(e.target.value)}
                  placeholder="Alamat perusahaan (opsional)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingForm}
                  onClick={() => {
                    setEditingVendor(null);
                    setCreatingNew(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold"
                >
                  {savingForm ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  Simpan Vendor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
