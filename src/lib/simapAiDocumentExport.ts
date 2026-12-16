import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AiDocumentDraft, AiTableSpec } from '../types';

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFileName(base: string, ext: string): string {
  const cleaned = String(base || 'Dokumen_SIMAP_AI')
    .replace(/[^a-zA-Z0-9_\-\s]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 80);
  const datePart = new Date().toISOString().slice(0, 10);
  return `${cleaned || 'Dokumen_SIMAP_AI'}_${datePart}.${ext}`;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function buildPlainTextDraft(draft: AiDocumentDraft, table?: AiTableSpec | null): string {
  const lines = [
    'PT PLN NUSANTARA POWER',
    'UNIT PEMBANGKITAN KAPUAS',
    '============================================================',
    `JENIS DOKUMEN : ${draft.documentType}`,
    `JUDUL         : ${draft.title}`,
  ];
  if (draft.subtitle) lines.push(`PERIHAL       : ${draft.subtitle}`);
  if (draft.recipient) lines.push(`KEPADA        : ${draft.recipient}`);
  if (draft.senderUnit) lines.push(`PENGIRIM      : ${draft.senderUnit}`);
  lines.push('============================================================', '');
  lines.push(draft.bodyMarkdown);

  if (table && table.columns.length > 0 && table.rows.length > 0) {
    lines.push('', `LAMPIRAN TABEL: ${table.title || 'Data Terstruktur'}`);
    lines.push(table.columns.join(' | '));
    lines.push(table.columns.map(() => '---').join(' | '));
    for (const row of table.rows) {
      lines.push(row.join(' | '));
    }
  }

  if (draft.placeholdersNote) {
    lines.push('', `Catatan Placeholder: ${draft.placeholdersNote}`);
  }
  return lines.join('\n');
}

export function exportDraftToTxt(draft: AiDocumentDraft, table?: AiTableSpec | null) {
  const content = buildPlainTextDraft(draft, table);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, safeFileName(draft.title || draft.documentType, 'txt'));
}

export async function exportDraftToDocx(draft: AiDocumentDraft, table?: AiTableSpec | null) {
  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: 'PT PLN NUSANTARA POWER',
          bold: true,
          size: 28,
          color: '173B65',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      border: {
        bottom: {
          color: '0072BC',
          size: 14,
          space: 6,
          style: BorderStyle.SINGLE,
        },
      },
      children: [
        new TextRun({
          text: 'UNIT PEMBANGKITAN KAPUAS',
          bold: true,
          size: 24,
          color: '0072BC',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 220, after: 80 },
      children: [
        new TextRun({
          text: draft.title || draft.documentType,
          bold: true,
          size: 26,
          color: '173B65',
          font: 'Calibri',
        }),
      ],
    }),
  ];

  const metaItems = [
    draft.documentType ? `Jenis Dokumen: ${draft.documentType}` : null,
    draft.subtitle ? `Perihal: ${draft.subtitle}` : null,
    draft.recipient ? `Kepada: ${draft.recipient}` : null,
    draft.senderUnit ? `Unit Penerbit: ${draft.senderUnit}` : null,
  ].filter(Boolean) as string[];

  for (const meta of metaItems) {
    children.push(
      new Paragraph({
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: meta,
            size: 20,
            color: '475569',
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  const bodyLines = (draft.bodyMarkdown || '').split(/\r?\n/);
  for (const rawLine of bodyLines) {
    const line = rawLine.trim();
    if (!line) {
      children.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
      continue;
    }

    if (line.startsWith('### ')) {
      children.push(
        new Paragraph({
          spacing: { before: 160, after: 60 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(line.slice(4)),
              bold: true,
              size: 22,
              color: '173B65',
              font: 'Calibri',
            }),
          ],
        })
      );
    } else if (line.startsWith('## ') || line.startsWith('# ')) {
      const text = line.replace(/^#{1,3}\s+/, '');
      children.push(
        new Paragraph({
          spacing: { before: 200, after: 80 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(text),
              bold: true,
              size: 24,
              color: '0072BC',
              font: 'Calibri',
            }),
          ],
        })
      );
    } else if (/^[-*]\s+/.test(line)) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(line.replace(/^[-*]\s+/, '')),
              size: 22,
              font: 'Calibri',
            }),
          ],
        })
      );
    } else {
      children.push(
        new Paragraph({
          spacing: { after: 80 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(line),
              size: 22,
              font: 'Calibri',
            }),
          ],
        })
      );
    }
  }

  if (table && table.columns.length > 0 && table.rows.length > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 80 },
        children: [
          new TextRun({
            text: table.title || 'Lampiran Data Terstruktur',
            bold: true,
            size: 22,
            color: '173B65',
            font: 'Calibri',
          }),
        ],
      })
    );
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: table.columns.join('  |  '),
            bold: true,
            size: 20,
            font: 'Calibri',
          }),
        ],
      })
    );
    for (const row of table.rows) {
      children.push(
        new Paragraph({
          spacing: { after: 40 },
          children: [
            new TextRun({
              text: row.join('  |  '),
              size: 20,
              font: 'Calibri',
            }),
          ],
        })
      );
    }
  }

  if (draft.placeholdersNote) {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 60 },
        children: [
          new TextRun({
            text: `Catatan Verifikasi: ${draft.placeholdersNote}`,
            italics: true,
            size: 18,
            color: '64748B',
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, safeFileName(draft.title || draft.documentType, 'docx'));
}

export function exportDraftToPdf(draft: AiDocumentDraft, table?: AiTableSpec | null) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 18;
  const maxWidth = pageWidth - marginX * 2;
  let y = 18;

  // Corporate header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.setTextColor(23, 59, 101);
  pdf.text('PT PLN NUSANTARA POWER', pageWidth / 2, y, { align: 'center' });
  y += 5.5;
  pdf.setFontSize(10.5);
  pdf.setTextColor(0, 114, 188);
  pdf.text('UNIT PEMBANGKITAN KAPUAS', pageWidth / 2, y, { align: 'center' });
  y += 3.5;
  pdf.setDrawColor(0, 114, 188);
  pdf.setLineWidth(0.7);
  pdf.line(marginX, y, pageWidth - marginX, y);
  y += 8;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(23, 59, 101);
  const titleLines = pdf.splitTextToSize(draft.title || draft.documentType, maxWidth);
  pdf.text(titleLines, marginX, y);
  y += titleLines.length * 5.5 + 2;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(71, 85, 105);
  const metaRows = [
    `Jenis Dokumen: ${draft.documentType}`,
    draft.subtitle ? `Perihal: ${draft.subtitle}` : null,
    draft.recipient ? `Kepada: ${draft.recipient}` : null,
    draft.senderUnit ? `Unit: ${draft.senderUnit}` : null,
  ].filter(Boolean) as string[];

  for (const m of metaRows) {
    const wrapped = pdf.splitTextToSize(m, maxWidth);
    pdf.text(wrapped, marginX, y);
    y += wrapped.length * 4.5;
  }
  y += 4;

  const lines = (draft.bodyMarkdown || '').split(/\r?\n/);
  pdf.setTextColor(30, 41, 59);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      y += 3.2;
      continue;
    }

    const isHeading = /^#{1,3}\s+/.test(line);
    const cleanText = stripInlineMarkdown(line.replace(/^#{1,3}\s+/, ''));
    pdf.setFont('helvetica', isHeading ? 'bold' : 'normal');
    pdf.setFontSize(isHeading ? 10.5 : 10);
    pdf.setTextColor(isHeading ? 23 : 30, isHeading ? 59 : 41, isHeading ? 101 : 59);

    const wrapped = pdf.splitTextToSize(cleanText, maxWidth);
    if (y + wrapped.length * 5 > pageHeight - 18) {
      pdf.addPage();
      y = 18;
    }
    pdf.text(wrapped, marginX, y);
    y += wrapped.length * 4.8 + (isHeading ? 1.5 : 0.8);
  }

  if (table && table.columns.length > 0 && table.rows.length > 0) {
    if (y > pageHeight - 40) {
      pdf.addPage();
      y = 18;
    } else {
      y += 4;
    }
    autoTable(pdf, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [table.columns],
      body: table.rows,
      headStyles: { fillColor: [23, 59, 101], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      theme: 'grid',
    });
    y = ((pdf as any).lastAutoTable?.finalY || y) + 6;
  }

  if (draft.placeholdersNote) {
    if (y > pageHeight - 20) {
      pdf.addPage();
      y = 18;
    }
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    const noteLines = pdf.splitTextToSize(`Catatan: ${draft.placeholdersNote}`, maxWidth);
    pdf.text(noteLines, marginX, y);
  }

  pdf.save(safeFileName(draft.title || draft.documentType, 'pdf'));
}
