import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  Printer,
  FileText,
  Eye,
  Download,
  Clock,
  History,
  X,
  CalendarClock,
  ShieldCheck,
} from 'lucide-react';
import { LAND_DOCUMENT_CATEGORIES, LAND_STATUS_META } from '../../data/landConstants';
import {
  displayLandOrDash,
  evaluateLandValidity,
  formatLandDate,
  formatLandDateTime,
  getLandDisplayLabel,
} from '../../lib/landUtils';
import { printLandDetailProfile } from '../../lib/landExport';
import { LandAuditLogEntry, LandDocumentCategory, LandRecord } from '../../types';
import { SectionCard } from '../common/DashboardUI';
import { StoredFileFrame, StoredFileLink, StoredImage } from '../common/StoredFileUI';
import LandStatusBadge from './LandStatusBadge';
import { cn } from '../../lib/utils';

interface LandDetailViewProps {
  record: LandRecord;
  auditLogs: LandAuditLogEntry[];
  canManage: boolean;
  onBack: () => void;
  onEdit: (record: LandRecord) => void;
}

const CATEGORY_LABEL_MAP: Record<LandDocumentCategory, string> = {
  sertifikat: 'Dokumen Sertifikat',
  dasar_hukum: 'Dokumen Dasar Hukum',
  pendukung: 'Dokumen Pendukung',
  foto_scan: 'Foto / Scan Dokumen',
};

function isImageNameOrUrl(name?: string | null): boolean {
  const s = (name || '').toLowerCase();
  return /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(s);
}

const LandDetailView: React.FC<LandDetailViewProps> = ({
  record,
  auditLogs,
  canManage,
  onBack,
  onEdit,
}) => {
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url: string;
    fileName?: string | null;
  } | null>(null);

  const validity = useMemo(
    () => evaluateLandValidity(record.tanggalTerbit, record.tanggalBerakhir),
    [record.tanggalTerbit, record.tanggalBerakhir]
  );

  const statusMeta = LAND_STATUS_META[validity.status];

  const recordId = record.landId || record.id || '';
  const recordAudits = useMemo(
    () => auditLogs.filter((a) => a.entityId === recordId),
    [auditLogs, recordId]
  );

  const docSlots = useMemo(
    () => [
      {
        category: 'sertifikat' as LandDocumentCategory,
        label: LAND_DOCUMENT_CATEGORIES[0].label,
        url: record.dokumenSertifikatUrl,
        name: record.dokumenSertifikatName || 'Dokumen Sertifikat',
      },
      {
        category: 'dasar_hukum' as LandDocumentCategory,
        label: LAND_DOCUMENT_CATEGORIES[1].label,
        url: record.dokumenDasarHukumUrl,
        name: record.dokumenDasarHukumName || 'Dokumen Dasar Hukum',
      },
      {
        category: 'pendukung' as LandDocumentCategory,
        label: LAND_DOCUMENT_CATEGORIES[2].label,
        url: record.dokumenPendukungUrl,
        name: record.dokumenPendukungName || 'Dokumen Pendukung',
      },
      {
        category: 'foto_scan' as LandDocumentCategory,
        label: LAND_DOCUMENT_CATEGORIES[3].label,
        url: record.fotoScanUrl,
        name: record.fotoScanName || 'Foto / Scan Dokumen',
      },
    ],
    [record]
  );

  const docHistory = useMemo(
    () => [...(record.documentHistory || [])].reverse(),
    [record.documentHistory]
  );

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] transition-colors"
        >
          <ArrowLeft size={15} />
          <span>Kembali ke Daftar</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => printLandDetailProfile(record)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] transition-colors"
          >
            <Printer size={14} />
            <span>Cetak Profil Pertanahan</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => onEdit(record)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors"
            >
              <Edit3 size={14} />
              <span>Edit Data</span>
            </button>
          )}
        </div>
      </div>

      {/* Hero Summary Card */}
      <div
        className={cn(
          'corporate-card p-6 border-l-4 space-y-4',
          statusMeta.borderClass
        )}
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold">
                {displayLandOrDash(record.distrik)}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                {displayLandOrDash(record.jenisSertifikat)}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-[#173B65] dark:text-white">
              Nomor Sertifikat: {displayLandOrDash(record.nomorSertifikat)}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {displayLandOrDash(record.lokasiSertifikat)}
            </p>
          </div>
          <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
            <LandStatusBadge
              status={validity.status}
              daysRemaining={validity.daysRemaining}
            />
            <span className="text-xs font-bold text-[#173B65] dark:text-slate-200">
              {validity.remainingLabel}
            </span>
            <span className="text-[11px] text-slate-400">
              Lama Berlaku: {validity.durationLabel}
            </span>
          </div>
        </div>

        {/* Validity Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Tanggal Terbit</p>
            <p className="font-bold text-[#173B65] dark:text-slate-100 mt-0.5">
              {formatLandDate(record.tanggalTerbit)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Tanggal Berakhir</p>
            <p className="font-bold text-[#173B65] dark:text-slate-100 mt-0.5">
              {formatLandDate(record.tanggalBerakhir)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Lembaga Penerbit</p>
            <p className="font-bold text-[#173B65] dark:text-slate-100 mt-0.5">
              {displayLandOrDash(record.lembaga)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Diinput Oleh</p>
            <p className="font-bold text-[#173B65] dark:text-slate-100 mt-0.5 truncate">
              {displayLandOrDash(record.inputByName)} ·{' '}
              {formatLandDate(record.tanggalInputData)}
            </p>
          </div>
        </div>
      </div>

      {/* 14 Fields Complete Specification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title="Detail Legalitas & Identitas (14 Field Standar)"
          subtitle={getLandDisplayLabel(record)}
          icon={ShieldCheck}
        >
          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {[
              ['1. Distrik', displayLandOrDash(record.distrik)],
              ['2. Jenis Sertifikat', displayLandOrDash(record.jenisSertifikat)],
              ['3. Lokasi Sertifikat', displayLandOrDash(record.lokasiSertifikat)],
              ['4. Nomor Sertifikat', displayLandOrDash(record.nomorSertifikat)],
              ['5. Kode Dasar Hukum', displayLandOrDash(record.kodeDasarHukum)],
              ['6. Keterangan Dasar Hukum', displayLandOrDash(record.keteranganDasarHukum)],
              ['7. Spesifikasi', displayLandOrDash(record.spesifikasi)],
              ['8. Lembaga', displayLandOrDash(record.lembaga)],
              ['9. Tanggal Terbit', formatLandDate(record.tanggalTerbit)],
              ['10. Tanggal Berakhir', formatLandDate(record.tanggalBerakhir)],
              ['11. Status Expired (Otomatis)', `${validity.status} · ${validity.remainingLabel}`],
              ['12. Keterangan Remark', displayLandOrDash(record.keteranganRemark)],
              ['13. Waktu Remark', formatLandDateTime(record.waktuRemark)],
              ['14. Keterangan', displayLandOrDash(record.keterangan)],
            ].map(([label, val]) => (
              <div key={label} className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3">
                <dt className="font-bold text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="sm:col-span-2 font-semibold text-[#173B65] dark:text-slate-100 whitespace-pre-wrap break-words">
                  {val}
                </dd>
              </div>
            ))}
          </dl>
        </SectionCard>

        {/* Document Files & Image Preview */}
        <SectionCard
          title="Arsip Dokumen & Scan Lampiran"
          subtitle="Pratinjau langsung dokumen sertifikat, dasar hukum, pendukung, dan foto lokasi"
          icon={FileText}
        >
          <div className="space-y-3">
            {docSlots.map((slot) => (
              <div
                key={slot.category}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {slot.label}
                  </p>
                  <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate mt-0.5">
                    {slot.url ? slot.name : 'Belum diunggah'}
                  </p>
                </div>
                {slot.url ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          title: slot.label,
                          url: slot.url!,
                          fileName: slot.name,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold hover:brightness-95"
                    >
                      <Eye size={13} />
                      <span>Preview</span>
                    </button>
                    <StoredFileLink
                      url={slot.url}
                      fileName={slot.name}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC]"
                    >
                      <Download size={13} />
                      <span>Unduh</span>
                    </StoredFileLink>
                  </div>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-400 shrink-0">—</span>
                )}
              </div>
            ))}

            {record.fotoScanUrl && isImageNameOrUrl(record.fotoScanName || record.fotoScanUrl) && (
              <div className="pt-2">
                <p className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                  Pratinjau Foto / Scan Lokasi
                </p>
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-56 bg-slate-100 dark:bg-slate-900">
                  <StoredImage
                    src={record.fotoScanUrl}
                    alt="Foto / Scan Lokasi"
                    className="w-full h-56 object-contain"
                  />
                </div>
              </div>
            )}
          </div>
        </SectionCard>
      </div>

      {/* Riwayat Upload Dokumen */}
      <SectionCard
        title={`Riwayat Upload Dokumen (${docHistory.length})`}
        subtitle="Seluruh versi unggahan dokumen tersimpan permanen meskipun file aktif diperbarui"
        icon={Clock}
      >
        {docHistory.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Belum ada riwayat unggah dokumen untuk data ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-400">
                  <th className="py-2 pr-3">Kategori</th>
                  <th className="py-2 pr-3">Nama Berkas</th>
                  <th className="py-2 pr-3">Diunggah Oleh</th>
                  <th className="py-2 pr-3">Waktu Unggah</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {docHistory.map((item) => (
                  <tr key={item.docId}>
                    <td className="py-2.5 pr-3 font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      {CATEGORY_LABEL_MAP[item.category] || item.category}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-[#173B65] dark:text-slate-100">
                      {item.fileName}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400">
                      {item.uploadedByName}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400">
                      {formatLandDateTime(item.uploadedAt)}
                    </td>
                    <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            title: CATEGORY_LABEL_MAP[item.category] || 'Dokumen',
                            url: item.fileUrl,
                            fileName: item.fileName,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-bold"
                      >
                        <Eye size={12} />
                        <span>Lihat</span>
                      </button>
                      <StoredFileLink
                        url={item.fileUrl}
                        fileName={item.fileName}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200 font-bold"
                      >
                        <Download size={12} />
                        <span>Unduh</span>
                      </StoredFileLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Riwayat Perubahan Data */}
      <SectionCard
        title={`Riwayat Perubahan Data (${recordAudits.length})`}
        subtitle="Audit trail perubahan field untuk nomor sertifikat dan lahan ini"
        icon={History}
      >
        {recordAudits.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Belum ada catatan perubahan tambahan untuk data ini.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recordAudits.map((log) => {
              const dt = log.createdAt?.toDate
                ? log.createdAt.toDate()
                : log.createdAt?.seconds
                ? new Date(log.createdAt.seconds * 1000)
                : null;
              return (
                <div key={log.auditId || log.id} className="py-3 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-extrabold">
                        {log.action}
                      </span>
                      <span className="font-bold text-[#173B65] dark:text-slate-100">
                        {log.changeSummary}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {log.actorName} · {dt ? dt.toLocaleString('id-ID') : 'Baru saja'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                  {previewDoc.title} — {previewDoc.fileName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StoredFileLink
                  url={previewDoc.url}
                  fileName={previewDoc.fileName || undefined}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0072BC] text-white text-xs font-bold"
                >
                  <Download size={13} />
                  <span>Download</span>
                </StoredFileLink>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-[#071120]">
              {isImageNameOrUrl(previewDoc.fileName || previewDoc.url) ? (
                <div className="flex items-center justify-center max-h-[70vh] overflow-auto">
                  <StoredImage
                    src={previewDoc.url}
                    alt={previewDoc.fileName || 'Preview Dokumen'}
                    className="max-h-[68vh] rounded-lg object-contain"
                  />
                </div>
              ) : (
                <StoredFileFrame
                  url={previewDoc.url}
                  title={previewDoc.fileName || previewDoc.title}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LandDetailView;
