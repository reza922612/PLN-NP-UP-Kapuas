import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { TadEmployee, TadVendorMaster } from '../types';
import {
  displayOrDash,
  formatTadDate,
  getTadDisplayLabel,
  resolveTadLogoUrl,
} from './tadUtils';
import { resolveStoredFile, isStoredFileUrl } from './fileStorage';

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

export function exportTadToExcel(records: TadEmployee[]): void {
  const rows = records.map((r, index) => ({
    No: index + 1,
    Nama: displayOrDash(r.nama),
    NID: displayOrDash(r.nid),
    Jabatan: displayOrDash(r.jabatan),
    'Unit Kerja': displayOrDash(r.unitKerja),
    'Lokasi Pembangkit': displayOrDash(r.lokasiPembangkit),
    'Atasan Langsung': displayOrDash(r.atasanNama),
    'Jabatan Atasan': displayOrDash(r.atasanJabatan),
    'Perusahaan Penyedia': displayOrDash(r.perusahaan),
    Agama: displayOrDash(r.agama),
    'Tempat Lahir': displayOrDash(r.tempatLahir),
    'Tanggal Lahir': formatTadDate(r.tanggalLahir),
    'Tanggal Masuk Kerja': formatTadDate(r.tanggalMasukKerja),
    'Nomor KTP': displayOrDash(r.nomorKtp),
    'Nomor NPWP': displayOrDash(r.nomorNpwp),
    Email: displayOrDash(r.email),
    'Pendidikan Terakhir': displayOrDash(r.pendidikanTerakhir),
    'Alamat Lengkap': displayOrDash(r.alamatLengkap),
    'Jumlah Sertifikasi': r.riwayatSertifikasi?.length || 0,
    'Daftar Sertifikasi':
      r.riwayatSertifikasi && r.riwayatSertifikasi.length > 0
        ? r.riwayatSertifikasi
            .map((c) => `${displayOrDash(c.namaSertifikasi)} (${displayOrDash(c.nomorSertifikat)})`)
            .join('; ')
        : '—',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Tenaga Alih Daya');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Data_TAD_PLN_NP_UP_Kapuas_${today}.xlsx`);
}

export function exportTadToPdf(records: TadEmployee[], filterLabel = 'Semua Unit & Perusahaan'): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(23, 59, 101);
  doc.text('DATA TENAGA ALIH DAYA (TAD)', 14, 15);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('PT PLN Nusantara Power Unit Pembangkitan Kapuas (SIMAP)', 14, 21);
  doc.text(
    `Cakupan: ${filterLabel}   |   Total Data: ${records.length} Personel   |   Dicetak: ${new Date().toLocaleDateString('id-ID')}`,
    14,
    26.5
  );

  const head = [
    [
      'No',
      'Nama',
      'NID',
      'Jabatan',
      'Unit Kerja',
      'Lokasi Pembangkit',
      'Perusahaan Penyedia',
      'Pendidikan',
      'Tgl Masuk',
      'Sertifikasi',
    ],
  ];

  const body = records.map((r, idx) => [
    String(idx + 1),
    displayOrDash(r.nama),
    displayOrDash(r.nid),
    displayOrDash(r.jabatan),
    displayOrDash(r.unitKerja),
    displayOrDash(r.lokasiPembangkit),
    displayOrDash(r.perusahaan),
    displayOrDash(r.pendidikanTerakhir),
    formatTadDate(r.tanggalMasukKerja),
    String(r.riwayatSertifikasi?.length || 0),
  ]);

  autoTable(doc, {
    head,
    body,
    startY: 31,
    styles: {
      fontSize: 7.5,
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
  doc.save(`Laporan_Data_TAD_UP_Kapuas_${today}.pdf`);
}

export function printTadList(records: TadEmployee[], filterLabel = 'Semua Data'): void {
  const rowsHtml = records
    .map(
      (r, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${escapeHtml(displayOrDash(r.nama))}</strong><br/><span style="color:#64748b;font-size:10px;">${escapeHtml(displayOrDash(r.email))}</span></td>
        <td>${escapeHtml(displayOrDash(r.nid))}</td>
        <td>${escapeHtml(displayOrDash(r.jabatan))}</td>
        <td>${escapeHtml(displayOrDash(r.unitKerja))}</td>
        <td>${escapeHtml(displayOrDash(r.lokasiPembangkit))}</td>
        <td>${escapeHtml(displayOrDash(r.perusahaan))}</td>
        <td>${escapeHtml(displayOrDash(r.pendidikanTerakhir))}</td>
        <td style="text-align:center;">${r.riwayatSertifikasi?.length || 0}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>Cetak Data Tenaga Alih Daya (TAD) - SIMAP UP Kapuas</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
        .header { border-bottom: 2px solid #0072BC; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
        .title { font-size: 16px; font-weight: 800; color: #173B65; margin: 0; }
        .subtitle { font-size: 11px; color: #475569; margin: 3px 0 0; }
        .meta { text-align: right; font-size: 10px; color: #475569; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
        th { background: #0072BC; color: #ffffff; font-size: 10px; text-transform: uppercase; letter-spacing: 0.03em; }
        tr:nth-child(even) td { background: #f8fafc; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1 class="title">DATA TENAGA ALIH DAYA (TAD)</h1>
          <p class="subtitle">PT PLN Nusantara Power Unit Pembangkitan Kapuas · SIMAP</p>
        </div>
        <div class="meta">
          <div>Filter: <strong>${escapeHtml(filterLabel)}</strong></div>
          <div>Total Personel: <strong>${records.length}</strong> · Dicetak: ${escapeHtml(new Date().toLocaleDateString('id-ID'))}</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:30px;text-align:center;">No</th>
            <th>Nama &amp; Email</th>
            <th>NID</th>
            <th>Jabatan</th>
            <th>Unit Kerja</th>
            <th>Lokasi Pembangkit</th>
            <th>Perusahaan Penyedia</th>
            <th>Pendidikan</th>
            <th style="width:65px;text-align:center;">Sertifikat</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:18px;">Belum ada data TAD</td></tr>'}
        </tbody>
      </table>
    </body>
  </html>`;

  triggerIframePrint(html);
}

async function resolveImageUrlForPrint(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (!isStoredFileUrl(url)) return url;
  try {
    const resolved = await resolveStoredFile(url);
    return resolved.blobUrl;
  } catch {
    return null;
  }
}

export async function printTadProfile(
  record: TadEmployee,
  vendors: TadVendorMaster[]
): Promise<void> {
  const logoRaw = resolveTadLogoUrl(record, vendors);
  const [photoSrc, logoSrc] = await Promise.all([
    resolveImageUrlForPrint(record.fotoUrl),
    resolveImageUrlForPrint(logoRaw),
  ]);

  const certRows =
    record.riwayatSertifikasi && record.riwayatSertifikasi.length > 0
      ? record.riwayatSertifikasi
          .map(
            (c, i) => `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td><strong>${escapeHtml(displayOrDash(c.namaSertifikasi))}</strong></td>
          <td>${escapeHtml(displayOrDash(c.nomorSertifikat))}</td>
          <td>${escapeHtml(displayOrDash(c.lembagaPenerbit))}</td>
          <td>${escapeHtml(formatTadDate(c.tanggalTerbit))}</td>
          <td>${escapeHtml(formatTadDate(c.tanggalKedaluwarsa))}</td>
          <td>${escapeHtml(displayOrDash(c.keterangan))}</td>
        </tr>`
          )
          .join('')
      : '<tr><td colspan="7" style="text-align:center;color:#64748b;">Belum ada riwayat sertifikasi</td></tr>';

  const html = `<!DOCTYPE html>
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>Profil TAD - ${escapeHtml(getTadDisplayLabel(record))}</title>
      <style>
        @page { size: A4 portrait; margin: 14mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
        .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0072BC; padding-bottom: 10px; margin-bottom: 16px; }
        .hero { display: flex; gap: 16px; align-items: center; padding: 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #f8fbfd; margin-bottom: 16px; }
        .photo { width: 88px; height: 106px; border-radius: 8px; object-fit: cover; border: 1px solid #cbd5e1; background: #e2e8f0; }
        .logo-box { max-width: 140px; max-height: 54px; object-fit: contain; }
        .section { margin-bottom: 16px; }
        .section-title { font-size: 12px; font-weight: 800; color: #173B65; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 8px; }
        .grid { width: 100%; border-collapse: collapse; }
        .grid td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; }
        .grid td.lbl { width: 32%; color: #475569; font-weight: 700; }
        table.certs { width: 100%; border-collapse: collapse; margin-top: 6px; }
        table.certs th, table.certs td { border: 1px solid #cbd5e1; padding: 5px 7px; font-size: 10px; text-align: left; }
        table.certs th { background: #173B65; color: #ffffff; }
      </style>
    </head>
    <body>
      <div class="top">
        <div>
          <div style="font-size:15px;font-weight:800;color:#173B65;">PROFIL TENAGA ALIH DAYA (TAD)</div>
          <div style="font-size:10px;color:#475569;">PT PLN Nusantara Power Unit Pembangkitan Kapuas · SIMAP</div>
        </div>
        ${logoSrc ? `<img src="${logoSrc}" class="logo-box" alt="Logo Perusahaan" />` : ''}
      </div>

      <div class="hero">
        ${
          photoSrc
            ? `<img src="${photoSrc}" class="photo" alt="Foto TAD" />`
            : `<div class="photo" style="display:flex;align-items:center;justify-content:center;font-weight:800;color:#64748b;font-size:20px;">TAD</div>`
        }
        <div>
          <div style="font-size:16px;font-weight:800;color:#173B65;">${escapeHtml(displayOrDash(record.nama))}</div>
          <div style="font-size:12px;color:#0072BC;font-weight:700;margin-top:2px;">${escapeHtml(displayOrDash(record.jabatan))}</div>
          <div style="margin-top:6px;color:#475569;">
            <strong>NID:</strong> ${escapeHtml(displayOrDash(record.nid))} &nbsp;|&nbsp;
            <strong>Perusahaan:</strong> ${escapeHtml(displayOrDash(record.perusahaan))}
          </div>
          <div style="margin-top:3px;color:#475569;">
            <strong>Unit Kerja:</strong> ${escapeHtml(displayOrDash(record.unitKerja))} &nbsp;|&nbsp;
            <strong>Lokasi Pembangkit:</strong> ${escapeHtml(displayOrDash(record.lokasiPembangkit))}
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Data Identitas &amp; Penugasan</div>
        <table class="grid">
          <tr><td class="lbl">Nama Lengkap</td><td>${escapeHtml(displayOrDash(record.nama))}</td></tr>
          <tr><td class="lbl">NID</td><td>${escapeHtml(displayOrDash(record.nid))}</td></tr>
          <tr><td class="lbl">Jabatan</td><td>${escapeHtml(displayOrDash(record.jabatan))}</td></tr>
          <tr><td class="lbl">Unit Kerja</td><td>${escapeHtml(displayOrDash(record.unitKerja))}</td></tr>
          <tr><td class="lbl">Lokasi Pembangkit</td><td>${escapeHtml(displayOrDash(record.lokasiPembangkit))}</td></tr>
          <tr><td class="lbl">Atasan Langsung</td><td>${escapeHtml(
            record.atasanNama
              ? record.atasanJabatan
                ? `${record.atasanNama} (${record.atasanJabatan})`
                : record.atasanNama
              : '—'
          )}</td></tr>
          <tr><td class="lbl">Perusahaan Penyedia</td><td>${escapeHtml(displayOrDash(record.perusahaan))}</td></tr>
          <tr><td class="lbl">Tanggal Masuk Kerja</td><td>${escapeHtml(formatTadDate(record.tanggalMasukKerja))}</td></tr>
          <tr><td class="lbl">Pendidikan Terakhir</td><td>${escapeHtml(displayOrDash(record.pendidikanTerakhir))}</td></tr>
          <tr><td class="lbl">Agama</td><td>${escapeHtml(displayOrDash(record.agama))}</td></tr>
          <tr><td class="lbl">Tempat, Tanggal Lahir</td><td>${escapeHtml(displayOrDash(record.tempatLahir))}, ${escapeHtml(formatTadDate(record.tanggalLahir))}</td></tr>
          <tr><td class="lbl">Nomor KTP</td><td>${escapeHtml(displayOrDash(record.nomorKtp))}</td></tr>
          <tr><td class="lbl">Nomor NPWP</td><td>${escapeHtml(displayOrDash(record.nomorNpwp))}</td></tr>
          <tr><td class="lbl">Email</td><td>${escapeHtml(displayOrDash(record.email))}</td></tr>
          <tr><td class="lbl">Alamat Lengkap</td><td>${escapeHtml(displayOrDash(record.alamatLengkap))}</td></tr>
        </table>
      </div>

      <div class="section">
        <div class="section-title">Riwayat Sertifikasi (${record.riwayatSertifikasi?.length || 0})</div>
        <table class="certs">
          <thead>
            <tr>
              <th style="width:24px;text-align:center;">No</th>
              <th>Nama Sertifikasi</th>
              <th>Nomor Sertifikat</th>
              <th>Lembaga Penerbit</th>
              <th>Tgl Terbit</th>
              <th>Kedaluwarsa</th>
              <th>Keterangan</th>
            </tr>
          </thead>
          <tbody>
            ${certRows}
          </tbody>
        </table>
      </div>
    </body>
  </html>`;

  triggerIframePrint(html);
}
