import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ATK_UNIT_OPTIONS,
  formatRupiah,
  normalizeAtkUnit,
} from '../../data/atkConstants';
import { AtkUnitWork, AtkUsage } from '../../types';

export interface ParsedAtkExcelRow {
  unitKerja: AtkUnitWork;
  namaAtk: string;
  kategoriAtk: string;
  spesifikasi: string;
  satuan: string;
  stokAwal: number;
  stokMinimum: number;
  hargaSatuanTerakhir: number;
  lokasiPenyimpanan: string;
}

export function downloadAtkMasterTemplateExcel() {
  const sampleRows = [
    {
      'Unit Kerja': 'UP Kapuas',
      'Nama ATK': 'Kertas HVS A4 80 Gram',
      'Kategori ATK': 'Kertas dan Amplop',
      Spesifikasi: 'PaperOne A4 80 gsm 500 lembar',
      Satuan: 'Rim',
      'Stok Awal': 40,
      'Stok Minimum': 10,
      'Harga Satuan Terakhir': 58000,
      'Lokasi Penyimpanan': 'Lemari ATK Lantai 1 UP Kapuas',
    },
    {
      'Unit Kerja': 'ULPLTD Sei Raya',
      'Nama ATK': 'Pulpen Gel Hitam 0.5mm',
      'Kategori ATK': 'Alat Tulis',
      Spesifikasi: 'Tinta gel hitam tahan air',
      Satuan: 'Box',
      'Stok Awal': 12,
      'Stok Minimum': 4,
      'Harga Satuan Terakhir': 36000,
      'Lokasi Penyimpanan': 'Gudang Administrasi ULPLTD Sei Raya',
    },
  ];

  const guideRows = [
    {
      Kolom: 'Unit Kerja',
      Keterangan: `Wajib salah satu dari: ${ATK_UNIT_OPTIONS.join(' | ')}`,
    },
    {
      Kolom: 'Nama ATK',
      Keterangan: 'Nama barang ATK (wajib diisi).',
    },
    {
      Kolom: 'Kategori ATK',
      Keterangan:
        'Misal: Kertas dan Amplop, Alat Tulis, Perlengkapan Arsip, Perlengkapan Kantor, Perlengkapan Cetak, Perlengkapan Komputer, Perlengkapan Kebersihan, Kebutuhan Administrasi Lainnya.',
    },
    {
      Kolom: 'Satuan',
      Keterangan: 'Pcs, Buah, Rim, Box, Pack, Lusin, Unit, Set, Roll, Botol, Buku, dll.',
    },
    {
      Kolom: 'Stok Awal / Stok Minimum / Harga Satuan Terakhir',
      Keterangan: 'Angka numerik tanpa simbol Rp atau pemisah ribuan.',
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(sampleRows);
  wsData['!cols'] = [
    { wch: 26 },
    { wch: 28 },
    { wch: 22 },
    { wch: 30 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 22 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsData, 'Template Master ATK');

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 34 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan Pengisian');

  XLSX.writeFile(wb, 'Template_Import_Master_ATK_SIMAP_UP_Kapuas.xlsx');
}

export async function parseAtkMasterExcelFile(
  file: File,
  fallbackUnit: AtkUnitWork
): Promise<ParsedAtkExcelRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) {
    throw new Error('File Excel/CSV tidak memiliki worksheet yang valid.');
  }
  const ws = wb.Sheets[firstSheet];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
  });

  const pickVal = (row: Record<string, unknown>, keys: string[]): string => {
    const entries = Object.entries(row);
    for (const key of keys) {
      const found = entries.find(
        ([col]) => col.trim().toLowerCase() === key.toLowerCase()
      );
      if (found && String(found[1] ?? '').trim() !== '') {
        return String(found[1]).trim();
      }
    }
    return '';
  };

  const toNumber = (val: string, def = 0): number => {
    if (!val) return def;
    const cleaned = val.replace(/[^\d.-]/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : def;
  };

  return rawObjects
    .map((row) => {
      const unitRaw = pickVal(row, ['Unit Kerja', 'Unit', 'unitKerja']);
      const namaAtk = pickVal(row, ['Nama ATK', 'Nama Barang', 'namaAtk', 'Nama']);
      const kategoriAtk =
        pickVal(row, ['Kategori ATK', 'Kategori', 'kategoriAtk']) ||
        'Kebutuhan Administrasi Lainnya';
      const spesifikasi = pickVal(row, ['Spesifikasi', 'Deskripsi', 'spesifikasi']);
      const satuan = pickVal(row, ['Satuan', 'satuan']) || 'Pcs';
      const stokAwal = toNumber(pickVal(row, ['Stok Awal', 'Stok', 'stokAwal']), 0);
      const stokMinimum = toNumber(
        pickVal(row, ['Stok Minimum', 'Stok Min', 'stokMinimum']),
        5
      );
      const hargaSatuanTerakhir = toNumber(
        pickVal(row, [
          'Harga Satuan Terakhir',
          'Harga Satuan',
          'Harga',
          'hargaSatuanTerakhir',
        ]),
        0
      );
      const lokasiPenyimpanan =
        pickVal(row, ['Lokasi Penyimpanan', 'Lokasi', 'lokasiPenyimpanan']) ||
        'Gudang ATK Unit';

      return {
        unitKerja: unitRaw ? normalizeAtkUnit(unitRaw) : fallbackUnit,
        namaAtk,
        kategoriAtk,
        spesifikasi,
        satuan,
        stokAwal,
        stokMinimum,
        hargaSatuanTerakhir,
        lokasiPenyimpanan,
      };
    })
    .filter((r) => Boolean(r.namaAtk));
}

export function exportAtkReportToExcel(
  sheetName: string,
  fileName: string,
  rows: Record<string, string | number>[]
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export function exportAtkReportToPdf(params: {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  fileName: string;
  orientation?: 'portrait' | 'landscape';
}) {
  const docPdf = new jsPDF({
    orientation: params.orientation || 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = docPdf.internal.pageSize.getWidth();

  // Corporate header strip
  docPdf.setFillColor(23, 59, 101);
  docPdf.rect(0, 0, pageWidth, 24, 'F');
  docPdf.setFillColor(249, 212, 35);
  docPdf.rect(0, 24, pageWidth, 1.5, 'F');

  docPdf.setTextColor(255, 255, 255);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.text('PT PLN NUSANTARA POWER · UNIT PEMBANGKITAN KAPUAS', 14, 10);
  docPdf.setFontSize(13);
  docPdf.text(params.title, 14, 18);

  docPdf.setTextColor(71, 85, 105);
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9);
  docPdf.text(params.subtitle, 14, 32);
  docPdf.text(
    `Dicetak: ${new Date().toLocaleString('id-ID')}`,
    pageWidth - 14,
    32,
    { align: 'right' }
  );

  autoTable(docPdf, {
    startY: 37,
    head: [params.headers],
    body: params.rows,
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [23, 59, 101],
    },
    headStyles: {
      fillColor: [0, 114, 188],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [244, 248, 251],
    },
    margin: { left: 14, right: 14 },
  });

  docPdf.save(params.fileName.endsWith('.pdf') ? params.fileName : `${params.fileName}.pdf`);
}

export function downloadUsageReceiptPdf(usage: AtkUsage) {
  const docPdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = docPdf.internal.pageSize.getWidth();

  docPdf.setFillColor(23, 59, 101);
  docPdf.rect(0, 0, pageWidth, 28, 'F');
  docPdf.setFillColor(249, 212, 35);
  docPdf.rect(0, 28, pageWidth, 1.5, 'F');

  docPdf.setTextColor(255, 255, 255);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(10);
  docPdf.text('PT PLN NUSANTARA POWER · UNIT PEMBANGKITAN KAPUAS', 16, 11);
  docPdf.setFontSize(14);
  docPdf.text('BUKTI PENGAMBILAN ALAT TULIS KANTOR (ATK)', 16, 20);

  docPdf.setTextColor(23, 59, 101);
  docPdf.setFontSize(10);
  docPdf.text(`No. Transaksi : ${usage.nomorTransaksi}`, 16, 40);
  docPdf.text(`Tanggal       : ${usage.tanggalPengambilan}`, 16, 46);
  docPdf.text(`Unit Kerja    : ${usage.unitKerja}`, 16, 52);
  docPdf.text(`Status        : ${usage.status}`, 16, 58);

  autoTable(docPdf, {
    startY: 66,
    head: [['Informasi Penerima / Pemohon', 'Detail']],
    body: [
      ['Nama Pegawai', usage.namaPegawai],
      ['NIP', usage.nip],
      ['Bidang / Bagian', usage.bidang],
      ['Keperluan', usage.keperluan],
    ],
    headStyles: { fillColor: [0, 114, 188], textColor: [255, 255, 255] },
    styles: { fontSize: 9.5, cellPadding: 3 },
    columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
    margin: { left: 16, right: 16 },
  });

  const nextY = ((docPdf as any).lastAutoTable?.finalY || 110) + 8;

  autoTable(docPdf, {
    startY: nextY,
    head: [['Kode ATK', 'Nama ATK', 'Kategori', 'Jumlah', 'Stok Awal', 'Sisa Stok']],
    body: [
      [
        usage.kodeAtk,
        usage.namaAtk,
        usage.kategoriAtk,
        `${usage.jumlah} ${usage.satuan}`,
        `${usage.stokSebelum} ${usage.satuan}`,
        `${usage.stokSesudah} ${usage.satuan}`,
      ],
    ],
    headStyles: { fillColor: [23, 59, 101], textColor: [255, 255, 255] },
    styles: { fontSize: 9, cellPadding: 3 },
    margin: { left: 16, right: 16 },
  });

  const sigY = ((docPdf as any).lastAutoTable?.finalY || 150) + 18;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9.5);
  docPdf.text('Penerima / Pemohon ATK,', 32, sigY);
  docPdf.text('Petugas Pengelola ATK,', pageWidth - 68, sigY);

  docPdf.setFont('helvetica', 'bold');
  docPdf.text(usage.namaPegawai, 32, sigY + 24);
  docPdf.text(usage.approvedByName || usage.createdByName || 'Admin ATK', pageWidth - 68, sigY + 24);
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(8.5);
  docPdf.text(`NIP. ${usage.nip}`, 32, sigY + 29);

  docPdf.save(`Bukti_Pengambilan_ATK_${usage.nomorTransaksi}.pdf`);
}

export { formatRupiah };
