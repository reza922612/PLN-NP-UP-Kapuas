import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { LAND_STATUS_META } from '../data/landConstants';
import { LandAuditLogEntry, LandDistrict, LandRecord } from '../types';
import { isStoredFileUrl, resolveStoredFile } from './fileStorage';
import {
  computeLandDashboardStats,
  displayLandOrDash,
  evaluateLandRecords,
  evaluateLandValidity,
  formatLandDate,
  formatLandDateTime,
  getLandDisplayLabel,
} from './landUtils';

export type LandReportType =
  | 'rekap_up'
  | 'rekap_distrik'
  | 'rekap_jenis'
  | 'rekap_status'
  | 'aktif'
  | 'akan_berakhir'
  | 'expired'
  | 'dasar_hukum'
  | 'remark_audit';

export interface LandReportPresetMeta {
  id: LandReportType;
  title: string;
  description: string;
}

export const LAND_REPORT_PRESETS: LandReportPresetMeta[] = [
  {
    id: 'rekap_up',
    title: 'Rekap Data Pertanahan UP Kapuas',
    description: 'Daftar lengkap seluruh data pertanahan beserta status masa berlaku otomatis.',
  },
  {
    id: 'rekap_distrik',
    title: 'Rekap Data per Distrik',
    description: 'Ringkasan jumlah aset tanah, sertifikat aktif, akan berakhir, dan expired per distrik.',
  },
  {
    id: 'rekap_jenis',
    title: 'Rekap Jenis Sertifikat',
    description: 'Distribusi dokumen pertanahan berdasarkan jenis sertifikat (SHGB, SHM, SHP, dll.).',
  },
  {
    id: 'rekap_status',
    title: 'Rekap Status Masa Berlaku',
    description: 'Rekapitulasi kategori AKTIF, AKAN BERAKHIR, PERLU PERHATIAN, SEGERA BERAKHIR, EXPIRED, dan BELUM DITENTUKAN.',
  },
  {
    id: 'aktif',
    title: 'Daftar Sertifikat Aktif',
    description: 'Sertifikat dengan sisa masa berlaku > 180 hari atau status aktif.',
  },
  {
    id: 'akan_berakhir',
    title: 'Daftar Sertifikat Akan Berakhir (≤ 180 Hari)',
    description: 'Sertifikat pada rentang peringatan 0 hingga 180 hari ke depan untuk prioritas perpanjangan.',
  },
  {
    id: 'expired',
    title: 'Daftar Sertifikat Expired',
    description: 'Sertifikat yang telah melewati tanggal berakhir dan memerlukan tindak lanjut segera.',
  },
  {
    id: 'dasar_hukum',
    title: 'Daftar Dokumen Dasar Hukum',
    description: 'Inventaris kode dasar hukum, keterangan dasar hukum, lembaga penerbit, dan lampiran.',
  },
  {
    id: 'remark_audit',
    title: 'Laporan Remark & Riwayat Perubahan',
    description: 'Data pertanahan yang memiliki remark tindak lanjut serta riwayat perubahan sistem.',
  },
];

export interface LandReportDataset {
  title: string;
  subtitle: string;
  columns: string[];
  rows: string[][];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerIframePrint(htmlContent: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(htmlContent);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1000);
  };

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  }, 350);
}

export function buildLandReportDataset(
  reportType: LandReportType,
  records: LandRecord[],
  districts: LandDistrict[],
  auditLogs: LandAuditLogEntry[] = [],
  referenceDate: Date = new Date()
): LandReportDataset {
  const evaluated = evaluateLandRecords(records, referenceDate);
  const stats = computeLandDashboardStats(records, districts, referenceDate);
  const presetMeta = LAND_REPORT_PRESETS.find((p) => p.id === reportType)!;
  const datePrinted = referenceDate.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  if (reportType === 'rekap_distrik') {
    const distMap = new Map<
      string,
      { total: number; aktif: number; warning: number; expired: number; noExpiry: number; remark: number }
    >();
    districts.forEach((d) =>
      distMap.set(d.name, { total: 0, aktif: 0, warning: 0, expired: 0, noExpiry: 0, remark: 0 })
    );
    evaluated.forEach(({ record, validity, hasRemark }) => {
      const k = (record.distrik || '').trim() || 'Belum Diisi';
      const entry = distMap.get(k) || {
        total: 0,
        aktif: 0,
        warning: 0,
        expired: 0,
        noExpiry: 0,
        remark: 0,
      };
      entry.total += 1;
      if (validity.status === 'AKTIF') entry.aktif += 1;
      if (validity.isExpiringWithin180) entry.warning += 1;
      if (validity.isExpired) entry.expired += 1;
      if (validity.hasNoExpiry) entry.noExpiry += 1;
      if (hasRemark) entry.remark += 1;
      distMap.set(k, entry);
    });
    const rows = Array.from(distMap.entries())
      .filter(([, v]) => v.total > 0)
      .map(([name, v], idx) => [
        String(idx + 1),
        name,
        String(v.total),
        String(v.aktif),
        String(v.warning),
        String(v.expired),
        String(v.noExpiry),
        String(v.remark),
      ]);
    return {
      title: presetMeta.title,
      subtitle: `PT PLN Nusantara Power UP Kapuas · Periode Evaluasi ${datePrinted}`,
      columns: [
        'No',
        'Distrik',
        'Total Data',
        'Aktif (>180h)',
        'Akan Berakhir (≤180h)',
        'Expired',
        'Tanpa Tgl Berakhir',
        'Memiliki Remark',
      ],
      rows,
    };
  }

  if (reportType === 'rekap_jenis') {
    const rows = stats.byJenis.map((j, idx) => [
      String(idx + 1),
      j.name,
      String(j.count),
      stats.totalData > 0 ? `${((j.count / stats.totalData) * 100).toFixed(1)}%` : '0%',
    ]);
    return {
      title: presetMeta.title,
      subtitle: `Total ${stats.totalData} data pertanahan · ${datePrinted}`,
      columns: ['No', 'Jenis Sertifikat', 'Jumlah Data', 'Persentase'],
      rows,
    };
  }

  if (reportType === 'rekap_status') {
    const rows = stats.byStatus.map((s, idx) => [
      String(idx + 1),
      s.status,
      LAND_STATUS_META[s.status].description,
      String(s.count),
      stats.totalData > 0 ? `${((s.count / stats.totalData) * 100).toFixed(1)}%` : '0%',
    ]);
    return {
      title: presetMeta.title,
      subtitle: `Evaluasi per tanggal ${datePrinted}`,
      columns: ['No', 'Status Expired', 'Keterangan Aturan', 'Jumlah', 'Persentase'],
      rows,
    };
  }

  if (reportType === 'dasar_hukum') {
    const rows = evaluated.map(({ record, validity }, idx) => [
      String(idx + 1),
      displayLandOrDash(record.distrik),
      displayLandOrDash(record.nomorSertifikat),
      displayLandOrDash(record.kodeDasarHukum),
      displayLandOrDash(record.keteranganDasarHukum),
      displayLandOrDash(record.lembaga),
      record.dokumenDasarHukumUrl ? record.dokumenDasarHukumName || 'Terlampir' : 'Belum diunggah',
      validity.status,
    ]);
    return {
      title: presetMeta.title,
      subtitle: `Inventaris Dasar Hukum Pertanahan UP Kapuas · ${datePrinted}`,
      columns: [
        'No',
        'Distrik',
        'Nomor Sertifikat',
        'Kode Dasar Hukum',
        'Keterangan Dasar Hukum',
        'Lembaga',
        'File Dasar Hukum',
        'Status Sertifikat',
      ],
      rows,
    };
  }

  if (reportType === 'remark_audit') {
    const withRemark = evaluated.filter((e) => e.hasRemark);
    const rows = withRemark.map(({ record, validity }, idx) => {
      const relatedAudits = auditLogs.filter((a) => a.entityId === (record.landId || record.id)).length;
      return [
        String(idx + 1),
        displayLandOrDash(record.distrik),
        displayLandOrDash(record.nomorSertifikat),
        displayLandOrDash(record.lokasiSertifikat),
        displayLandOrDash(record.keteranganRemark),
        formatLandDateTime(record.waktuRemark),
        validity.status,
        `${relatedAudits} log`,
      ];
    });
    return {
      title: presetMeta.title,
      subtitle: `${withRemark.length} data dengan remark aktif · Total ${auditLogs.length} audit log · ${datePrinted}`,
      columns: [
        'No',
        'Distrik',
        'Nomor Sertifikat',
        'Lokasi',
        'Keterangan Remark',
        'Waktu Remark',
        'Status Expired',
        'Riwayat Audit',
      ],
      rows,
    };
  }

  let filtered = evaluated;
  if (reportType === 'aktif') {
    filtered = evaluated.filter((e) => e.validity.status === 'AKTIF');
  } else if (reportType === 'akan_berakhir') {
    filtered = evaluated
      .filter((e) => e.validity.isExpiringWithin180)
      .sort((a, b) => (a.validity.daysRemaining ?? 999999) - (b.validity.daysRemaining ?? 999999));
  } else if (reportType === 'expired') {
    filtered = evaluated
      .filter((e) => e.validity.isExpired)
      .sort((a, b) => (a.validity.daysRemaining ?? 0) - (b.validity.daysRemaining ?? 0));
  }

  const rows = filtered.map(({ record, validity }, idx) => [
    String(idx + 1),
    displayLandOrDash(record.distrik),
    displayLandOrDash(record.jenisSertifikat),
    displayLandOrDash(record.nomorSertifikat),
    displayLandOrDash(record.lokasiSertifikat),
    displayLandOrDash(record.lembaga),
    formatLandDate(record.tanggalTerbit),
    formatLandDate(record.tanggalBerakhir),
    validity.remainingLabel,
    validity.status,
    displayLandOrDash(record.keteranganRemark),
  ]);

  return {
    title: presetMeta.title,
    subtitle: `PT PLN Nusantara Power UP Kapuas · Jumlah Data: ${filtered.length} · ${datePrinted}`,
    columns: [
      'No',
      'Distrik',
      'Jenis Sertifikat',
      'Nomor Sertifikat',
      'Lokasi Sertifikat',
      'Lembaga',
      'Tgl Terbit',
      'Tgl Berakhir',
      'Sisa Masa Berlaku',
      'Status Expired',
      'Remark',
    ],
    rows,
  };
}

export function exportLandDatasetToExcel(dataset: LandReportDataset, filePrefix = 'Laporan_Pertanahan'): void {
  const aoa = [dataset.columns, ...dataset.rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Pertanahan');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${filePrefix}_${today}.xlsx`);
}

export function exportLandDatasetToCsv(dataset: LandReportDataset, filePrefix = 'Laporan_Pertanahan'): void {
  const csv = Papa.unparse({
    fields: dataset.columns,
    data: dataset.rows,
  });
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filePrefix}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportLandDatasetToPdf(dataset: LandReportDataset, filePrefix = 'Laporan_Pertanahan'): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(23, 59, 101);
  doc.text(dataset.title.toUpperCase(), 14, 15);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(dataset.subtitle, 14, 21.5);

  autoTable(doc, {
    head: [dataset.columns],
    body: dataset.rows,
    startY: 27,
    styles: {
      fontSize: 7.2,
      cellPadding: 2,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [0, 114, 188],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 251, 253],
    },
    margin: { left: 14, right: 14 },
  });

  const today = new Date().toISOString().slice(0, 10);
  doc.save(`${filePrefix}_${today}.pdf`);
}

export function printLandDataset(dataset: LandReportDataset): void {
  const headHtml = dataset.columns
    .map((col) => `<th>${escapeHtml(col)}</th>`)
    .join('');

  const rowsHtml = dataset.rows
    .map(
      (r) =>
        `<tr>${r
          .map((cell) => `<td>${escapeHtml(cell)}</td>`)
          .join('')}</tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(dataset.title)} - SIMAP UP Kapuas</title>
      <style>
        @page { size: A4 landscape; margin: 11mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 10.5px; }
        .header { border-bottom: 2px solid #0072BC; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
        .title { font-size: 15px; font-weight: 800; color: #173B65; margin: 0; }
        .subtitle { font-size: 10.5px; color: #475569; margin: 3px 0 0; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; vertical-align: top; }
        th { background: #0072BC; color: #ffffff; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.03em; }
        tr:nth-child(even) td { background: #f8fafc; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1 class="title">${escapeHtml(dataset.title)}</h1>
          <p class="subtitle">${escapeHtml(dataset.subtitle)}</p>
        </div>
        <div style="font-size:10px;color:#475569;">Dicetak dari SIMAP UP Kapuas</div>
      </div>
      <table>
        <thead><tr>${headHtml}</tr></thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="${dataset.columns.length}" style="text-align:center;padding:18px;">Tidak ada data</td></tr>`}
        </tbody>
      </table>
    </body>
  </html>`;

  triggerIframePrint(html);
}

export function buildFilteredRecordsDataset(
  records: LandRecord[],
  filterLabel = 'Semua Data Pertanahan',
  referenceDate: Date = new Date()
): LandReportDataset {
  const evaluated = evaluateLandRecords(records, referenceDate);
  const rows = evaluated.map(({ record, validity }, idx) => [
    String(idx + 1),
    displayLandOrDash(record.distrik),
    displayLandOrDash(record.jenisSertifikat),
    displayLandOrDash(record.nomorSertifikat),
    displayLandOrDash(record.lokasiSertifikat),
    displayLandOrDash(record.kodeDasarHukum),
    displayLandOrDash(record.lembaga),
    formatLandDate(record.tanggalTerbit),
    formatLandDate(record.tanggalBerakhir),
    validity.remainingLabel,
    validity.status,
    displayLandOrDash(record.keteranganRemark),
    formatLandDateTime(record.waktuRemark),
  ]);

  return {
    title: 'DATA PERTANAHAN UP KAPUAS',
    subtitle: `Cakupan: ${filterLabel} · Total Data: ${records.length} · Tanggal Evaluasi: ${referenceDate.toLocaleDateString('id-ID')}`,
    columns: [
      'No',
      'Distrik',
      'Jenis Sertifikat',
      'Nomor Sertifikat',
      'Lokasi Sertifikat',
      'Kode Dasar Hukum',
      'Lembaga',
      'Tgl Terbit',
      'Tgl Berakhir',
      'Sisa Masa Berlaku',
      'Status Expired',
      'Keterangan Remark',
      'Waktu Remark',
    ],
    rows,
  };
}

async function resolveImageForPrint(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (!isStoredFileUrl(url)) return url;
  try {
    const res = await resolveStoredFile(url);
    return res.mimeType.startsWith('image/') ? res.blobUrl : null;
  } catch {
    return null;
  }
}

export async function printLandDetailProfile(
  record: LandRecord,
  referenceDate: Date = new Date()
): Promise<void> {
  const validity = evaluateLandValidity(record.tanggalTerbit, record.tanggalBerakhir, referenceDate);
  const statusMeta = LAND_STATUS_META[validity.status];
  const scanImg = await resolveImageForPrint(record.fotoScanUrl);

  const docsHtml = (record.documentHistory || [])
    .map(
      (d, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${escapeHtml(d.category)}</td>
        <td>${escapeHtml(d.fileName)}</td>
        <td>${escapeHtml(d.uploadedByName)}</td>
        <td>${escapeHtml(formatLandDateTime(d.uploadedAt))}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>Detail Pertanahan - ${escapeHtml(getLandDisplayLabel(record))}</title>
      <style>
        @page { size: A4 portrait; margin: 14mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
        .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0072BC; padding-bottom: 10px; margin-bottom: 14px; }
        .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-weight: 800; font-size: 10px; color: #fff; background: ${statusMeta.colorHex}; }
        .grid { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
        .grid td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
        .grid td.lbl { width: 34%; color: #475569; font-weight: 700; }
        .section-title { font-size: 11.5px; font-weight: 800; color: #173B65; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin: 14px 0 8px; }
        table.hist { width: 100%; border-collapse: collapse; font-size: 10px; }
        table.hist th, table.hist td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; }
        table.hist th { background: #173B65; color: #fff; }
      </style>
    </head>
    <body>
      <div class="top">
        <div>
          <div style="font-size:15px;font-weight:800;color:#173B65;">DOKUMEN LEGALITAS PERTANAHAN</div>
          <div style="font-size:10px;color:#475569;">PT PLN Nusantara Power Unit Pembangkitan Kapuas · SIMAP</div>
        </div>
        <span class="badge">${escapeHtml(validity.status)}</span>
      </div>

      <table class="grid">
        <tr><td class="lbl">1. Distrik</td><td>${escapeHtml(displayLandOrDash(record.distrik))}</td></tr>
        <tr><td class="lbl">2. Jenis Sertifikat</td><td>${escapeHtml(displayLandOrDash(record.jenisSertifikat))}</td></tr>
        <tr><td class="lbl">3. Lokasi Sertifikat</td><td>${escapeHtml(displayLandOrDash(record.lokasiSertifikat))}</td></tr>
        <tr><td class="lbl">4. Nomor Sertifikat</td><td><strong>${escapeHtml(displayLandOrDash(record.nomorSertifikat))}</strong></td></tr>
        <tr><td class="lbl">5. Kode Dasar Hukum</td><td>${escapeHtml(displayLandOrDash(record.kodeDasarHukum))}</td></tr>
        <tr><td class="lbl">6. Keterangan Dasar Hukum</td><td>${escapeHtml(displayLandOrDash(record.keteranganDasarHukum))}</td></tr>
        <tr><td class="lbl">7. Spesifikasi</td><td>${escapeHtml(displayLandOrDash(record.spesifikasi))}</td></tr>
        <tr><td class="lbl">8. Lembaga Penerbit</td><td>${escapeHtml(displayLandOrDash(record.lembaga))}</td></tr>
        <tr><td class="lbl">9. Tanggal Terbit</td><td>${escapeHtml(formatLandDate(record.tanggalTerbit))}</td></tr>
        <tr><td class="lbl">10. Tanggal Berakhir</td><td>${escapeHtml(formatLandDate(record.tanggalBerakhir))}</td></tr>
        <tr><td class="lbl">11. Status Expired (Otomatis)</td><td><strong>${escapeHtml(validity.status)}</strong> · ${escapeHtml(validity.remainingLabel)}</td></tr>
        <tr><td class="lbl">Lama Sertifikat Berlaku</td><td>${escapeHtml(validity.durationLabel)}</td></tr>
        <tr><td class="lbl">12. Keterangan Remark</td><td>${escapeHtml(displayLandOrDash(record.keteranganRemark))}</td></tr>
        <tr><td class="lbl">13. Waktu Remark</td><td>${escapeHtml(formatLandDateTime(record.waktuRemark))}</td></tr>
        <tr><td class="lbl">14. Keterangan</td><td>${escapeHtml(displayLandOrDash(record.keterangan))}</td></tr>
        <tr><td class="lbl">Tanggal Input / Petugas</td><td>${escapeHtml(formatLandDateTime(record.tanggalInputData))} · ${escapeHtml(displayLandOrDash(record.inputByName))}</td></tr>
      </table>

      ${scanImg ? `<div style="margin-bottom:14px;"><div class="section-title">Lampiran Foto / Scan</div><img src="${scanImg}" style="max-width:100%;max-height:220px;border:1px solid #cbd5e1;border-radius:6px;" /></div>` : ''}

      <div class="section-title">Riwayat Upload Dokumen (${record.documentHistory?.length || 0})</div>
      <table class="hist">
        <thead>
          <tr>
            <th style="width:28px;text-align:center;">No</th>
            <th>Kategori</th>
            <th>Nama Berkas</th>
            <th>Diunggah Oleh</th>
            <th>Waktu Unggah</th>
          </tr>
        </thead>
        <tbody>
          ${docsHtml || '<tr><td colspan="5" style="text-align:center;color:#64748b;">Belum ada riwayat unggah dokumen</td></tr>'}
        </tbody>
      </table>
    </body>
  </html>`;

  triggerIframePrint(html);
}

export interface LandJsonBackupPayload {
  module: 'DATA_PERTANAHAN_UP_KAPUAS';
  exportedAt: string;
  version: 1;
  districts: {
    districtId: string;
    name: string;
    code?: string | null;
    description?: string | null;
    isActive: boolean;
    sortOrder: number;
  }[];
  records: {
    landId: string;
    distrik?: string | null;
    jenisSertifikat?: string | null;
    lokasiSertifikat?: string | null;
    nomorSertifikat?: string | null;
    kodeDasarHukum?: string | null;
    keteranganDasarHukum?: string | null;
    spesifikasi?: string | null;
    lembaga?: string | null;
    tanggalTerbit?: string | null;
    tanggalBerakhir?: string | null;
    keteranganRemark?: string | null;
    waktuRemark?: string | null;
    keterangan?: string | null;
    dokumenSertifikatUrl?: string | null;
    dokumenSertifikatName?: string | null;
    dokumenDasarHukumUrl?: string | null;
    dokumenDasarHukumName?: string | null;
    dokumenPendukungUrl?: string | null;
    dokumenPendukungName?: string | null;
    fotoScanUrl?: string | null;
    fotoScanName?: string | null;
    documentHistory?: LandRecord['documentHistory'];
    tanggalInputData?: string | null;
  }[];
}

export function exportLandJsonBackup(records: LandRecord[], districts: LandDistrict[]): void {
  const payload: LandJsonBackupPayload = {
    module: 'DATA_PERTANAHAN_UP_KAPUAS',
    exportedAt: new Date().toISOString(),
    version: 1,
    districts: districts.map((d) => ({
      districtId: d.districtId,
      name: d.name,
      code: d.code || null,
      description: d.description || null,
      isActive: d.isActive,
      sortOrder: d.sortOrder,
    })),
    records: records.map((r) => ({
      landId: r.landId || r.id || '',
      distrik: r.distrik || null,
      jenisSertifikat: r.jenisSertifikat || null,
      lokasiSertifikat: r.lokasiSertifikat || null,
      nomorSertifikat: r.nomorSertifikat || null,
      kodeDasarHukum: r.kodeDasarHukum || null,
      keteranganDasarHukum: r.keteranganDasarHukum || null,
      spesifikasi: r.spesifikasi || null,
      lembaga: r.lembaga || null,
      tanggalTerbit: r.tanggalTerbit || null,
      tanggalBerakhir: r.tanggalBerakhir || null,
      keteranganRemark: r.keteranganRemark || null,
      waktuRemark: r.waktuRemark || null,
      keterangan: r.keterangan || null,
      dokumenSertifikatUrl: r.dokumenSertifikatUrl || null,
      dokumenSertifikatName: r.dokumenSertifikatName || null,
      dokumenDasarHukumUrl: r.dokumenDasarHukumUrl || null,
      dokumenDasarHukumName: r.dokumenDasarHukumName || null,
      dokumenPendukungUrl: r.dokumenPendukungUrl || null,
      dokumenPendukungName: r.dokumenPendukungName || null,
      fotoScanUrl: r.fotoScanUrl || null,
      fotoScanName: r.fotoScanName || null,
      documentHistory: r.documentHistory || [],
      tanggalInputData: r.tanggalInputData || null,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_Pertanahan_UP_Kapuas_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseLandJsonBackup(rawJson: string): LandJsonBackupPayload {
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Format file JSON backup tidak valid.');
  }
  if (
    !parsed ||
    parsed.module !== 'DATA_PERTANAHAN_UP_KAPUAS' ||
    !Array.isArray(parsed.records)
  ) {
    throw new Error('File JSON bukan backup modul Data Pertanahan UP Kapuas yang valid.');
  }
  return parsed as LandJsonBackupPayload;
}
