import React, { useState } from 'react';
import {
  ArrowLeft,
  Edit,
  Printer,
  MapPin,
  Building2,
  Award,
  User,
  Mail,
  GraduationCap,
  Calendar,
  FileText,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { TadEmployee, TadVendorMaster } from '../../types';
import {
  displayOrDash,
  formatTadDate,
  getTadDisplayLabel,
  resolveTadLogoUrl,
} from '../../lib/tadUtils';
import { printTadProfile } from '../../lib/tadExport';
import { SectionCard, EmptyState } from '../common/DashboardUI';
import { StoredFileLink } from '../common/StoredFileUI';
import { TadAvatar, TadLogoBadge } from './TadLogoBadge';

interface TadDetailViewProps {
  record: TadEmployee;
  vendors: TadVendorMaster[];
  canEdit: boolean;
  onBack: () => void;
  onEdit: () => void;
}

export const TadDetailView: React.FC<TadDetailViewProps> = ({
  record,
  vendors,
  canEdit,
  onBack,
  onEdit,
}) => {
  const [printing, setPrinting] = useState(false);
  const logoUrl = resolveTadLogoUrl(record, vendors);
  const certs = record.riwayatSertifikasi || [];

  const handlePrintProfile = async () => {
    setPrinting(true);
    try {
      await printTadProfile(record, vendors);
    } finally {
      setPrinting(false);
    }
  };

  const identityItems = [
    { label: 'Nama Lengkap', value: displayOrDash(record.nama) },
    { label: 'NID', value: displayOrDash(record.nid) },
    { label: 'Jabatan', value: displayOrDash(record.jabatan) },
    { label: 'Unit Kerja', value: displayOrDash(record.unitKerja) },
    { label: 'Lokasi Pembangkit', value: displayOrDash(record.lokasiPembangkit) },
    {
      label: 'Atasan Langsung',
      value: record.atasanNama
        ? record.atasanJabatan
          ? `${record.atasanNama} (${record.atasanJabatan})`
          : record.atasanNama
        : '—',
    },
    { label: 'Perusahaan Penyedia', value: displayOrDash(record.perusahaan) },
    { label: 'Tanggal Masuk Kerja', value: formatTadDate(record.tanggalMasukKerja) },
    { label: 'Pendidikan Terakhir', value: displayOrDash(record.pendidikanTerakhir) },
    { label: 'Agama', value: displayOrDash(record.agama) },
    { label: 'Tempat Lahir', value: displayOrDash(record.tempatLahir) },
    { label: 'Tanggal Lahir', value: formatTadDate(record.tanggalLahir) },
    { label: 'Nomor KTP (NIK)', value: displayOrDash(record.nomorKtp) },
    { label: 'Nomor NPWP', value: displayOrDash(record.nomorNpwp) },
    { label: 'Email', value: displayOrDash(record.email) },
  ];

  return (
    <div className="space-y-6 pb-16">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] transition-colors"
        >
          <ArrowLeft size={15} />
          Kembali ke Daftar TAD
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={printing}
            onClick={handlePrintProfile}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] transition-colors disabled:opacity-50"
          >
            {printing ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Printer size={14} />
            )}
            Cetak Profil
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Edit size={14} />
              Edit Data TAD
            </button>
          )}
        </div>
      </div>

      {/* Corporate Profile Hero Card */}
      <div className="corporate-card p-6 bg-gradient-to-br from-white via-[#F8FBFD] to-[#EAF6FC]/60 dark:from-[#0E1A2E] dark:via-[#0E1A2E] dark:to-[#11223B]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
            <TadAvatar fotoUrl={record.fotoUrl} nama={record.nama} size="lg" />
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-extrabold uppercase tracking-wider">
                  Tenaga Alih Daya (TAD)
                </span>
                {record.nid && (
                  <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200 text-[10px] font-bold tabular-nums">
                    NID: {record.nid}
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#173B65] dark:text-white tracking-tight">
                {getTadDisplayLabel(record)}
              </h2>
              <p className="text-sm font-bold text-[#0072BC] dark:text-[#72C8F1]">
                {displayOrDash(record.jabatan)}
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <MapPin size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  {displayOrDash(record.unitKerja)} ·{' '}
                  <strong className="text-[#173B65] dark:text-white">
                    {displayOrDash(record.lokasiPembangkit)}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Calendar size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  Masuk: {formatTadDate(record.tanggalMasukKerja)}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <GraduationCap size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  {displayOrDash(record.pendidikanTerakhir)}
                </span>
                {record.email && (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Mail size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                    {record.email}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex sm:flex-row lg:flex-col items-center lg:items-end justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#091426] border border-slate-200/80 dark:border-slate-800 shrink-0">
            <TadLogoBadge
              logoUrl={logoUrl}
              companyName={record.perusahaan}
              size="lg"
            />
            <div className="text-left lg:text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Perusahaan Penyedia
              </p>
              <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 max-w-[220px]">
                {displayOrDash(record.perusahaan)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Identity & Education Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <SectionCard
            title="Data Identitas, Penugasan &amp; Pendidikan"
            subtitle="Field yang belum dilengkapi ditampilkan dengan tanda (—)"
            icon={User}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {identityItems.map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-100 dark:border-slate-800"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {item.label}
                  </p>
                  <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 mt-1 break-words">
                    {item.value}
                  </p>
                </div>
              ))}
              <div className="sm:col-span-2 p-3 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Alamat Lengkap
                </p>
                <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 mt-1 whitespace-pre-line">
                  {displayOrDash(record.alamatLengkap)}
                </p>
              </div>
            </div>
          </SectionCard>
        </div>

        <div>
          <SectionCard
            title="Ringkasan Unit &amp; Penyedia"
            subtitle="Keterikatan penempatan & perusahaan"
            icon={Building2}
          >
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-100 dark:border-slate-800 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Unit Kerja (Unit Layanan)
                </p>
                <p className="font-extrabold text-[#173B65] dark:text-slate-100">
                  {displayOrDash(record.unitKerja)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-100 dark:border-slate-800 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Lokasi Pembangkit
                </p>
                <p className="font-extrabold text-[#0072BC] dark:text-[#72C8F1]">
                  {displayOrDash(record.lokasiPembangkit)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-100 dark:border-slate-800 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Atasan Langsung
                </p>
                <p className="font-extrabold text-[#173B65] dark:text-slate-100">
                  {displayOrDash(record.atasanNama)}
                </p>
                {record.atasanJabatan && (
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {record.atasanJabatan}
                  </p>
                )}
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-100 dark:border-slate-800 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  ID Internal SIMAP TAD
                </p>
                <p className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 break-all">
                  {record.tadId || record.id}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-100 dark:border-slate-800 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Pembaruan Terakhir
                </p>
                <p className="font-bold text-[#173B65] dark:text-slate-200">
                  {record.updatedByName || 'Administrator'}
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Riwayat Sertifikasi */}
      <SectionCard
        title={`Riwayat Sertifikasi (${certs.length})`}
        subtitle="Daftar sertifikat kompetensi, lembaga penerbit, masa berlaku, dan berkas lampiran"
        icon={Award}
      >
        {certs.length === 0 ? (
          <EmptyState
            icon={Award}
            title="Belum Ada Riwayat Sertifikasi"
            description="Sertifikasi kompetensi atau keahlian TAD dapat ditambahkan kapan saja melalui menu Edit Data TAD."
            action={
              canEdit ? (
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0072BC] hover:bg-[#173B65] text-white rounded-xl text-xs font-bold"
                >
                  <Edit size={14} />
                  Tambah Sertifikasi
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F4F8FB] dark:bg-[#0B172A] border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">No</th>
                  <th className="py-3 px-4">Nama Sertifikasi</th>
                  <th className="py-3 px-4">Nomor Sertifikat</th>
                  <th className="py-3 px-4">Lembaga Penerbit</th>
                  <th className="py-3 px-4">Tanggal Terbit</th>
                  <th className="py-3 px-4">Kedaluwarsa</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 text-right">Berkas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {certs.map((cert, idx) => (
                  <tr key={cert.certId || idx} className="hover:bg-[#EAF6FC]/30 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-bold text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4 font-extrabold text-[#173B65] dark:text-slate-100">
                      {displayOrDash(cert.namaSertifikasi)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {displayOrDash(cert.nomorSertifikat)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                      {displayOrDash(cert.lembagaPenerbit)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {formatTadDate(cert.tanggalTerbit)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {formatTadDate(cert.tanggalKedaluwarsa)}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                      {displayOrDash(cert.keterangan)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {cert.fileUrl ? (
                        <StoredFileLink
                          url={cert.fileUrl}
                          fileName={cert.fileName || 'sertifikat'}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-bold text-[11px] hover:brightness-95"
                        >
                          <FileText size={12} />
                          <span>Lihat</span>
                          <ExternalLink size={11} />
                        </StoredFileLink>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
