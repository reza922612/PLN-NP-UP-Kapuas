import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { FtkReportPresetId, FTK_REPORT_PRESETS } from '../data/ftkConstants';
import { FtkWorkspaceEvaluation } from './ftkEngine';

export interface FtkReportDocument {
  presetId: FtkReportPresetId;
  title: string;
  subtitle: string;
  unitScopeLabel: string;
  scenarioName: string;
  generatedAtLabel: string;
  kpis: { label: string; value: string }[];
  columns: string[];
  rows: (string | number)[][];
}

export const buildFtkReportDocument = (
  presetId: FtkReportPresetId,
  evalData: FtkWorkspaceEvaluation,
  scenarioName: string
): FtkReportDocument => {
  const preset =
    FTK_REPORT_PRESETS.find((p) => p.id === presetId) || FTK_REPORT_PRESETS[0];
  const unitScopeLabel =
    evalData.unitScope === 'ALL'
      ? 'Seluruh Unit UP Kapuas (Gabungan)'
      : evalData.unitScope;
  const generatedAtLabel = format(new Date(), 'dd MMMM yyyy, HH:mm', {
    locale: idLocale,
  });

  const m = evalData.metrics;
  const kpis = [
    { label: 'Total FTK Ideal', value: `${m.totalIdeal} Org` },
    { label: 'Total FTK Eksisting', value: `${m.totalEksisting} Org` },
    {
      label: 'Total GAP Bersih',
      value: `${m.totalGap > 0 ? `+${m.totalGap}` : m.totalGap} Org`,
    },
    { label: 'Pemenuhan FTK', value: `${m.fulfillmentPct}%` },
    { label: 'Formasi Kekurangan', value: `${m.formasiKekurangan}` },
    { label: 'Formasi Terpenuhi', value: `${m.formasiTerpenuhi}` },
    { label: 'Formasi Kelebihan', value: `${m.formasiKelebihan}` },
    { label: 'Rencana Pemenuhan', value: `${m.totalPlanned} Org` },
  ];

  let columns: string[] = [];
  let rows: (string | number)[][] = [];

  switch (presetId) {
    case 'ftk-up-kapuas':
    case 'perbandingan-ideal-eksisting': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Subbidang',
        'Formasi Jabatan',
        'Jenjang',
        'Grade',
        'FTK Ideal',
        'Aktual SIMAP',
        'Eksisting Efektif',
        'Sumber',
        'GAP',
        'Pemenuhan (%)',
        'Status',
      ];
      rows = evalData.evaluatedFormations.map((ev, i) => [
        i + 1,
        ev.formation.unitKerja,
        ev.formation.bidang,
        ev.formation.subBidang || '-',
        ev.formation.namaJabatan,
        ev.formation.jenjangJabatan,
        ev.formation.positionGrade || '-',
        ev.formation.ftkIdeal,
        ev.eksistingAktual,
        ev.effectiveEksisting,
        ev.eksistingSource === 'manual' ? 'Kajian Manual' : 'Aktual SIMAP',
        ev.gap,
        `${ev.fulfillmentPct}%`,
        ev.statusKebutuhan,
      ]);
      break;
    }

    case 'ftk-per-unit': {
      columns = [
        'No',
        'Unit Kerja',
        'Jumlah Formasi',
        'FTK Ideal',
        'FTK Eksisting',
        'GAP Bersih',
        'Formasi Terpenuhi',
        'Formasi Kurang',
        'Formasi Lebih',
        'Pemenuhan (%)',
      ];
      rows = evalData.byUnit.map((u, i) => [
        i + 1,
        u.label,
        u.totalFormasi,
        u.totalIdeal,
        u.totalEksisting,
        u.totalGap,
        u.formasiTerpenuhi,
        u.formasiKekurangan,
        u.formasiKelebihan,
        `${u.fulfillmentPct}%`,
      ]);
      break;
    }

    case 'gap-per-bidang': {
      columns = [
        'No',
        'Bidang',
        'Jumlah Formasi',
        'FTK Ideal',
        'FTK Eksisting',
        'GAP',
        'Rencana Pemenuhan',
        'Proyeksi GAP',
        'Pemenuhan (%)',
      ];
      rows = evalData.byBidang.map((b, i) => [
        i + 1,
        b.label,
        b.totalFormasi,
        b.totalIdeal,
        b.totalEksisting,
        b.totalGap,
        b.totalPlanned,
        b.projectedGap,
        `${b.fulfillmentPct}%`,
      ]);
      break;
    }

    case 'gap-per-jabatan': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Formasi Jabatan',
        'Position Grade',
        'FTK Ideal',
        'FTK Eksisting',
        'GAP',
        'Status Kebutuhan',
        'Pemenuhan (%)',
      ];
      rows = [...evalData.evaluatedFormations]
        .sort((a, b) => b.gap - a.gap)
        .map((ev, i) => [
          i + 1,
          ev.formation.unitKerja,
          ev.formation.bidang,
          ev.formation.namaJabatan,
          ev.formation.positionGrade || '-',
          ev.formation.ftkIdeal,
          ev.effectiveEksisting,
          ev.gap,
          ev.statusKebutuhan,
          `${ev.fulfillmentPct}%`,
        ]);
      break;
    }

    case 'analisis-kebutuhan': {
      columns = ['No', 'Kategori Indikator', 'Temuan Analisis SDM', 'Nilai / Metrik', 'Rekomendasi'];
      rows = [
        ...evalData.insights.map((ins, i) => [
          i + 1,
          ins.severity === 'red'
            ? 'Kekurangan Kritis'
            : ins.severity === 'green'
            ? 'Formasi Terpenuhi'
            : ins.severity === 'yellow'
            ? 'Perhatian / Redistribusi'
            : 'Proyeksi Perencanaan',
          `${ins.title}: ${ins.detail}`,
          ins.metric || '-',
          ins.severity === 'red'
            ? 'Prioritaskan pemenuhan melalui rekrutmen / mutasi pada periode berjalan'
            : ins.severity === 'yellow'
            ? 'Evaluasi redistribusi atau pengembangan kompetensi internal'
            : 'Pertahankan ketersediaan & pantau realisasi jadwal',
        ]),
      ];
      break;
    }

    case 'rencana-pemenuhan':
    case 'workforce-planning-2026-2027': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Jabatan',
        'Jenis Pemenuhan',
        'Jumlah',
        'Target Tahun',
        'Periode / Gelombang',
        'Status Usulan',
        'Kandidat / Pengganti',
        'Catatan',
      ];
      rows = evalData.scenarioPlans.map((p, i) => [
        i + 1,
        p.unitKerja,
        p.bidang,
        p.namaJabatan,
        p.jenisPemenuhan,
        p.rencanaPemenuhan,
        p.targetTahun,
        p.targetPeriode,
        p.statusUsulan,
        p.kandidatNama || '-',
        p.catatan || '-',
      ]);
      break;
    }
  }

  return {
    presetId,
    title: preset.title,
    subtitle: preset.subtitle,
    unitScopeLabel,
    scenarioName,
    generatedAtLabel,
    kpis,
    columns,
    rows,
  };
};

export const exportFtkReportToExcel = (docData: FtkReportDocument): void => {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    ['PT PLN NUSANTARA POWER - UNIT PEMBANGKITAN KAPUAS'],
    ['SISTEM INFORMASI MANAJEMEN ADMINISTRASI PEGAWAI (SIMAP)'],
    [docData.title.toUpperCase()],
    ['Cakupan Unit', docData.unitScopeLabel],
    ['Skenario Perencanaan', docData.scenarioName],
    ['Tanggal Cetak', docData.generatedAtLabel],
    [],
    ['RINGKASAN KPI UTAMA', 'NILAI'],
    ...docData.kpis.map((k) => [k.label, k.value]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 36 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan KPI');

  const dataSheetAoA = [docData.columns, ...docData.rows];
  const wsData = XLSX.utils.aoa_to_sheet(dataSheetAoA);
  wsData['!cols'] = docData.columns.map((col) => ({
    wch: Math.max(14, Math.min(38, col.length + 10)),
  }));
  XLSX.utils.book_append_sheet(wb, wsData, 'Data Laporan');

  const slug = docData.presetId.replace(/[^a-z0-9-]/gi, '-');
  const datePart = format(new Date(), 'yyyyMMdd');
  XLSX.writeFile(wb, `SIMAP-FTK-${slug}-${datePart}.xlsx`);
};

export const exportFtkReportToPdf = (docData: FtkReportDocument): void => {
  const isWide = docData.columns.length > 9;
  const pdf = new jsPDF({
    orientation: isWide ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = pdf.internal.pageSize.getWidth();

  // Corporate Navy Banner
  pdf.setFillColor(23, 59, 101);
  pdf.rect(0, 0, pageW, 24, 'F');
  pdf.setFillColor(249, 212, 35);
  pdf.rect(0, 24, pageW, 1.5, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(12);
  pdf.setFont('helvetica', 'bold');
  pdf.text('PT PLN NUSANTARA POWER · UP KAPUAS', 12, 10);

  pdf.setFontSize(9.5);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`SIMAP — ${docData.title}`, 12, 16.5);

  pdf.setFontSize(8);
  pdf.text(`Cakupan: ${docData.unitScopeLabel} | Skenario: ${docData.scenarioName}`, pageW - 12, 10, {
    align: 'right',
  });
  pdf.text(`Dicetak: ${docData.generatedAtLabel}`, pageW - 12, 16.5, {
    align: 'right',
  });

  // KPI Summary Strip
  const kpiPairs = docData.kpis.slice(0, 4);
  const boxW = (pageW - 24 - 9) / 4;
  kpiPairs.forEach((kpi, idx) => {
    const x = 12 + idx * (boxW + 3);
    pdf.setFillColor(244, 248, 251);
    pdf.setDrawColor(215, 226, 238);
    pdf.roundedRect(x, 29, boxW, 14, 2, 2, 'FD');

    pdf.setTextColor(90, 105, 125);
    pdf.setFontSize(7);
    pdf.setFont('helvetica', 'bold');
    pdf.text(kpi.label.toUpperCase(), x + 3, 34.5);

    pdf.setTextColor(23, 59, 101);
    pdf.setFontSize(10.5);
    pdf.text(kpi.value, x + 3, 40.5);
  });

  autoTable(pdf, {
    startY: 47,
    head: [docData.columns],
    body: docData.rows.map((r) => r.map((c) => String(c))),
    styles: {
      fontSize: isWide ? 7 : 8,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [0, 114, 188],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: isWide ? 7 : 8,
    },
    alternateRowStyles: {
      fillColor: [248, 251, 253],
    },
    margin: { left: 12, right: 12, bottom: 14 },
    didDrawPage: (data) => {
      const pageCount = pdf.getNumberOfPages();
      pdf.setFontSize(7.5);
      pdf.setTextColor(120, 130, 145);
      pdf.text(
        `SIMAP FTK Ideal & Workforce Planning · Halaman ${data.pageNumber} dari ${pageCount}`,
        pageW / 2,
        pdf.internal.pageSize.getHeight() - 6,
        { align: 'center' }
      );
    },
  });

  const slug = docData.presetId.replace(/[^a-z0-9-]/gi, '-');
  const datePart = format(new Date(), 'yyyyMMdd');
  pdf.save(`SIMAP-FTK-${slug}-${datePart}.pdf`);
};

export const printFtkReportDocument = (docData: FtkReportDocument): void => {
  const escapeHtml = (val: string | number): string =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(docData.title)}</title>
<style>
  @page { size: ${docData.columns.length > 8 ? 'A4 landscape' : 'A4 portrait'}; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; font-size: 11px; }
  .header { border-bottom: 3px solid #0072BC; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
  .brand { font-size: 10px; font-weight: 700; color: #0072BC; letter-spacing: 0.08em; text-transform: uppercase; }
  h1 { margin: 4px 0 2px; font-size: 16px; color: #173B65; }
  .sub { margin: 0; color: #64748b; font-size: 11px; }
  .meta { text-align: right; font-size: 10px; color: #475569; line-height: 1.5; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
  .kpi-label { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; }
  .kpi-val { font-size: 14px; font-weight: 800; color: #173B65; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: #173B65; color: #fff; text-align: left; padding: 6px 7px; font-size: 9.5px; border: 1px solid #173B65; }
  td { padding: 5px 7px; border: 1px solid #e2e8f0; font-size: 9.5px; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fbfd; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">PT PLN Nusantara Power · Unit Pembangkitan Kapuas</div>
      <h1>${escapeHtml(docData.title)}</h1>
      <p class="sub">${escapeHtml(docData.subtitle)}</p>
    </div>
    <div class="meta">
      <div><strong>Unit:</strong> ${escapeHtml(docData.unitScopeLabel)}</div>
      <div><strong>Skenario:</strong> ${escapeHtml(docData.scenarioName)}</div>
      <div><strong>Dicetak:</strong> ${escapeHtml(docData.generatedAtLabel)}</div>
    </div>
  </div>
  <div class="kpis">
    ${docData.kpis
      .map(
        (k) => `<div class="kpi"><div class="kpi-label">${escapeHtml(k.label)}</div><div class="kpi-val">${escapeHtml(k.value)}</div></div>`
      )
      .join('')}
  </div>
  <table>
    <thead>
      <tr>${docData.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${docData.rows
        .map(
          (row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
        )
        .join('')}
    </tbody>
  </table>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 1000);
    }, 250);
  }
};
