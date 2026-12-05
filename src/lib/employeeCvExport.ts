import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CvSectionConfig,
  Employee,
  EmployeeEducationHistory,
  EmployeeEvaluationHistory,
  EmployeeGradeHistory,
  EmployeePositionHistory,
  EmployeeTrainingHistory,
} from '../types';
import {
  buildProfessionalProfileSummary,
  formatDateId,
  getCurrentGradeRecord,
  getHighestEducationRecord,
  sortEducationsChronological,
  sortEvaluationsChronological,
  sortGradesDesc,
  sortPositionsDesc,
  sortTrainingsDesc,
} from './employeeHistoryUtils';
import { isStoredFileUrl, resolveStoredFile } from './fileStorage';

const escapeHtml = (val?: string | number | null): string => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

export const buildCvFileName = (employee: Employee, ext: 'pdf' | 'doc'): string => {
  const cleanNip = (employee.nip || 'PEGAWAI').trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  const cleanName = (employee.fullName || 'SIMAP')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `CV_${cleanNip}_${cleanName}.${ext}`;
};

export const resolveEmployeePhotoDataUrl = async (photoUrl?: string | null): Promise<string | null> => {
  if (!photoUrl) return null;
  try {
    let fetchUrl = photoUrl;
    if (isStoredFileUrl(photoUrl)) {
      const resolved = await resolveStoredFile(photoUrl);
      fetchUrl = resolved.blobUrl;
    }
    const resp = await fetch(fetchUrl);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    if (!blob.type.startsWith('image/')) return null;
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

export interface BuildCvDocumentParams {
  employee: Employee;
  educations: EmployeeEducationHistory[];
  trainings: EmployeeTrainingHistory[];
  evaluations: EmployeeEvaluationHistory[];
  positions: EmployeePositionHistory[];
  grades: EmployeeGradeHistory[];
  config: CvSectionConfig;
  canViewEvaluations: boolean;
  photoDataUrl?: string | null;
}

export const buildCvHtmlDocument = (params: BuildCvDocumentParams): string => {
  const {
    employee,
    educations,
    trainings,
    evaluations,
    positions,
    grades,
    config,
    canViewEvaluations,
    photoDataUrl,
  } = params;

  const sortedEdus = sortEducationsChronological(educations);
  const highestEdu = getHighestEducationRecord(educations);
  const sortedTrainingsAll = sortTrainingsDesc(trainings);
  const sortedTrainings =
    config.maxTrainings && config.maxTrainings > 0
      ? sortedTrainingsAll.slice(0, config.maxTrainings)
      : sortedTrainingsAll;
  const sortedPositions = sortPositionsDesc(positions);
  const sortedGrades = sortGradesDesc(grades);
  const currentGrade = getCurrentGradeRecord(grades);
  const sortedEvals = canViewEvaluations && config.includePenilaian
    ? sortEvaluationsChronological(evaluations, 'desc')
    : [];
  const profileSummary = buildProfessionalProfileSummary({
    employee,
    educations,
    trainings,
    positions,
    grades,
  });

  const activeGradeDisplay =
    currentGrade?.gradeBaru || currentGrade?.grade || employee.personGrade || '-';

  const photoHtml =
    config.includePhoto && photoDataUrl
      ? `<img src="${photoDataUrl}" alt="${escapeHtml(employee.fullName)}" style="width:92px;height:112px;object-fit:cover;border-radius:10px;border:3px solid #F9D423;background:#fff;" />`
      : config.includePhoto
      ? `<div style="width:92px;height:112px;border-radius:10px;border:2px dashed rgba(255,255,255,0.45);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#EAF6FC;background:rgba(255,255,255,0.08);">FOTO</div>`
      : '';

  const infoRows: Array<[string, string]> = [
    ['NIP', employee.nip || '-'],
    ['Unit Pelaksana', employee.unitPelaksana || '-'],
    ['Sub Unit / Bidang', employee.subUnit || employee.bidang || '-'],
    ['Jabatan Saat Ini', employee.jabatanLengkap || '-'],
    ['Status Kepegawaian', employee.status || '-'],
    ['Person / Position Grade', `${activeGradeDisplay} / ${employee.positionGrade || '-'}`],
    ['Pendidikan Tertinggi', highestEdu ? `${highestEdu.jenjangPendidikan}${highestEdu.jurusan ? ` (${highestEdu.jurusan})` : ''}` : employee.pendidikanTerakhir || '-'],
    ['Tanggal Pengangkatan', formatDateId(employee.tanggalPengangkatan)],
  ];

  if (config.includeKontakPribadi) {
    infoRows.push(['Email Korporat', employee.emailKorporat || '-']);
    infoRows.push(['No. Telepon', employee.noTelepon || '-']);
  }
  if (config.includeAlamatTtl) {
    infoRows.push(['Tanggal Lahir', formatDateId(employee.tanggalLahir)]);
    infoRows.push(['Alamat Domisili', employee.alamatLengkap || '-']);
  }

  const renderSectionTitle = (title: string, badge?: string) => `
    <div class="sec-head">
      <div class="sec-accent"></div>
      <h2>${escapeHtml(title)}</h2>
      ${badge ? `<span class="sec-badge">${escapeHtml(badge)}</span>` : ''}
    </div>
  `;

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(buildCvFileName(employee, 'pdf'))}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  @page {
    size: A4 portrait;
    margin: 14mm 14mm 16mm 14mm;
    @bottom-left {
      content: "SIMAP · PT PLN Nusantara Power UP Kapuas";
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8pt;
      color: #64748B;
    }
    @bottom-right {
      content: "Halaman " counter(page) " dari " counter(pages);
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8pt;
      font-weight: bold;
      color: #173B65;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    color: #0F172A;
    font-size: 10pt;
    line-height: 1.48;
    background: #FFFFFF;
  }
  .cv-banner {
    background: linear-gradient(135deg, #173B65 0%, #0072BC 100%);
    background-color: #173B65;
    color: #FFFFFF;
    padding: 18px 22px;
    border-radius: 10px;
    border-bottom: 4px solid #F9D423;
    margin-bottom: 16px;
  }
  .cv-banner-table {
    width: 100%;
    border-collapse: collapse;
  }
  .cv-banner h1 {
    margin: 0 0 4px 0;
    font-size: 18pt;
    line-height: 1.2;
    color: #FFFFFF;
    letter-spacing: -0.01em;
  }
  .cv-kicker {
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #F9D423;
    margin-bottom: 4px;
  }
  .cv-subtitle {
    font-size: 10.5pt;
    font-weight: 600;
    color: #EAF6FC;
    margin: 0 0 8px 0;
  }
  .cv-meta-pill {
    display: inline-block;
    background: rgba(255,255,255,0.14);
    color: #FFFFFF;
    font-size: 8.5pt;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 6px;
    margin-right: 6px;
  }
  .sec-block {
    margin-bottom: 15px;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .sec-head {
    display: flex;
    align-items: center;
    gap: 8px;
    border-bottom: 1.5px solid #D5EAF7;
    padding-bottom: 4px;
    margin-bottom: 8px;
    page-break-after: avoid;
    break-after: avoid;
  }
  .sec-accent {
    width: 5px;
    height: 15px;
    background: #0072BC;
    border-radius: 2px;
    display: inline-block;
  }
  .sec-head h2 {
    margin: 0;
    font-size: 11.5pt;
    font-weight: 800;
    color: #173B65;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .sec-badge {
    margin-left: auto;
    font-size: 8pt;
    font-weight: 700;
    color: #0072BC;
    background: #EAF6FC;
    padding: 2px 8px;
    border-radius: 999px;
  }
  .summary-box {
    background: #F8FBFD;
    border: 1px solid #D5EAF7;
    border-left: 4px solid #0072BC;
    padding: 10px 13px;
    border-radius: 6px;
    font-size: 9.5pt;
    color: #1E293B;
  }
  table.grid-info {
    width: 100%;
    border-collapse: collapse;
    font-size: 9pt;
  }
  table.grid-info td {
    padding: 5px 8px;
    border-bottom: 1px solid #E2E8F0;
    vertical-align: top;
  }
  table.grid-info td.lbl {
    width: 24%;
    font-weight: 700;
    color: #475569;
    background: #F8FAFC;
  }
  table.grid-info td.val {
    width: 26%;
    color: #0F172A;
    font-weight: 600;
  }
  table.data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.75pt;
  }
  table.data-table thead th {
    background: #173B65;
    color: #FFFFFF;
    text-align: left;
    padding: 6px 8px;
    font-size: 8pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    border: 1px solid #173B65;
  }
  table.data-table tbody td {
    padding: 6px 8px;
    border: 1px solid #CBD5E1;
    vertical-align: top;
  }
  table.data-table tbody tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  table.data-table tbody tr:nth-child(even) {
    background: #F8FBFD;
  }
  .badge-active {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 4px;
    background: #DCFCE7;
    color: #166534;
    font-size: 7.5pt;
    font-weight: 700;
  }
  .doc-footer {
    margin-top: 20px;
    padding-top: 8px;
    border-top: 1px solid #CBD5E1;
    font-size: 8pt;
    color: #64748B;
    display: flex;
    justify-content: space-between;
  }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .cv-banner { border-radius: 6px; }
  }
</style>
</head>
<body>
  <div class="cv-banner">
    <table class="cv-banner-table">
      <tr>
        <td style="vertical-align:middle;">
          <div class="cv-kicker">DAFTAR RIWAYAT HIDUP DIGITAL · PT PLN NUSANTARA POWER UP KAPUAS</div>
          <h1>${escapeHtml(employee.fullName)}</h1>
          <div class="cv-subtitle">${escapeHtml(employee.jabatanLengkap || '-')} · ${escapeHtml(employee.unitPelaksana || '-')}</div>
          <div>
            <span class="cv-meta-pill">NIP: ${escapeHtml(employee.nip)}</span>
            <span class="cv-meta-pill">${escapeHtml(employee.status || 'Pegawai')}</span>
            <span class="cv-meta-pill">Grade: ${escapeHtml(activeGradeDisplay)}</span>
          </div>
        </td>
        ${photoHtml ? `<td style="width:108px;text-align:right;vertical-align:middle;">${photoHtml}</td>` : ''}
      </tr>
    </table>
  </div>

  ${config.includeProfilProfesional ? `
  <div class="sec-block">
    ${renderSectionTitle('Profil Profesional')}
    <div class="summary-box">${escapeHtml(profileSummary)}</div>
  </div>
  ` : ''}

  ${config.includeDataKepegawaian ? `
  <div class="sec-block">
    ${renderSectionTitle('Identitas & Data Kepegawaian')}
    <table class="grid-info">
      ${Array.from({ length: Math.ceil(infoRows.length / 2) }, (_, idx) => {
        const left = infoRows[idx * 2];
        const right = infoRows[idx * 2 + 1];
        return `<tr>
          <td class="lbl">${escapeHtml(left[0])}</td>
          <td class="val">${escapeHtml(left[1])}</td>
          <td class="lbl">${right ? escapeHtml(right[0]) : ''}</td>
          <td class="val">${right ? escapeHtml(right[1]) : ''}</td>
        </tr>`;
      }).join('')}
    </table>
  </div>
  ` : ''}

  ${config.includePendidikan ? `
  <div class="sec-block">
    ${renderSectionTitle('Riwayat Pendidikan Formal', `${sortedEdus.length} Rekaman`)}
    ${sortedEdus.length === 0 ? `<div class="summary-box">Belum ada data riwayat pendidikan formal yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:10%;">Jenjang</th>
          <th style="width:28%;">Institusi / Sekolah / Universitas</th>
          <th style="width:22%;">Jurusan / Program Studi</th>
          <th style="width:14%;">Periode</th>
          <th style="width:12%;">Gelar</th>
          <th style="width:14%;">Status / No. Ijazah</th>
        </tr>
      </thead>
      <tbody>
        ${sortedEdus.map((ed) => `
          <tr>
            <td><strong>${escapeHtml(ed.jenjangPendidikan)}</strong></td>
            <td>${escapeHtml(ed.namaInstitusi)}${ed.kotaLokasi ? `<br/><span style="color:#64748B;font-size:8pt;">${escapeHtml(ed.kotaLokasi)}</span>` : ''}</td>
            <td>${escapeHtml(ed.jurusan || '-')}</td>
            <td>${escapeHtml(ed.tahunMasuk || '-')} – ${escapeHtml(ed.tahunLulus || 'Sekarang')}</td>
            <td>${escapeHtml(ed.gelarPendidikan || '-')}</td>
            <td>${escapeHtml(ed.statusPendidikan || 'Lulus')}${ed.nomorIjazah ? `<br/><span style="color:#475569;font-size:7.5pt;">${escapeHtml(ed.nomorIjazah)}</span>` : ''}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includeJabatan ? `
  <div class="sec-block">
    ${renderSectionTitle('Riwayat Jabatan & Penugasan', `${sortedPositions.length} Jabatan`)}
    ${sortedPositions.length === 0 ? `<div class="summary-box">Belum ada riwayat jabatan yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:28%;">Jabatan</th>
          <th style="width:24%;">Unit Kerja / Bidang</th>
          <th style="width:18%;">Periode</th>
          <th style="width:14%;">Jenis Perubahan</th>
          <th style="width:16%;">Nomor SK</th>
        </tr>
      </thead>
      <tbody>
        ${sortedPositions.map((pos) => `
          <tr>
            <td><strong>${escapeHtml(pos.jabatan)}</strong>${pos.isActivePosition || !pos.tanggalSelesai ? ` <span class="badge-active">AKTIF</span>` : ''}</td>
            <td>${escapeHtml(pos.unitKerja)}${pos.bidang ? `<br/><span style="color:#64748B;font-size:8pt;">${escapeHtml(pos.bidang)}</span>` : ''}</td>
            <td>${escapeHtml(formatDateId(pos.tanggalMulai))} – ${pos.tanggalSelesai ? escapeHtml(formatDateId(pos.tanggalSelesai)) : 'Sekarang'}</td>
            <td>${escapeHtml(pos.jenisPerubahan)}</td>
            <td>${escapeHtml(pos.nomorSk || '-')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includeGrade ? `
  <div class="sec-block">
    ${renderSectionTitle('Riwayat Grade Pegawai', `${sortedGrades.length} Perubahan`)}
    ${sortedGrades.length === 0 ? `<div class="summary-box">Belum ada riwayat perubahan grade yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:18%;">Grade Baru</th>
          <th style="width:18%;">Grade Sebelumnya</th>
          <th style="width:18%;">Tanggal Efektif</th>
          <th style="width:22%;">Jenis Perubahan</th>
          <th style="width:24%;">Nomor SK / Keterangan</th>
        </tr>
      </thead>
      <tbody>
        ${sortedGrades.map((g) => `
          <tr>
            <td><strong>${escapeHtml(g.gradeBaru || g.grade)}</strong>${g.isCurrentGrade ? ` <span class="badge-active">SAAT INI</span>` : ''}</td>
            <td>${escapeHtml(g.gradeSebelumnya || '-')}</td>
            <td>${escapeHtml(formatDateId(g.tanggalEfektif))}</td>
            <td>${escapeHtml(g.jenisPerubahan)}</td>
            <td>${escapeHtml(g.nomorSk || g.keterangan || '-')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includePelatihan ? `
  <div class="sec-block">
    ${renderSectionTitle('Riwayat Pelatihan / Pembelajaran', `${sortedTrainingsAll.length} Program${config.maxTrainings && sortedTrainingsAll.length > config.maxTrainings ? ` (Menampilkan ${config.maxTrainings} terbaru)` : ''}`)}
    ${sortedTrainings.length === 0 ? `<div class="summary-box">Belum ada riwayat pelatihan atau pembelajaran yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:12%;">Kode Judul</th>
          <th style="width:32%;">Nama Judul Pelatihan</th>
          <th style="width:18%;">UPDL / Penyelenggara</th>
          <th style="width:16%;">Tanggal</th>
          <th style="width:10%;">Nilai / Grade</th>
          <th style="width:12%;">Kelulusan / Sertifikat</th>
        </tr>
      </thead>
      <tbody>
        ${sortedTrainings.map((t) => `
          <tr>
            <td>${escapeHtml(t.kodeJudul || '-')}</td>
            <td><strong>${escapeHtml(t.namaJudul)}</strong></td>
            <td>${escapeHtml(t.updl || t.jnspenyelenggaraandiklat || '-')}</td>
            <td>${escapeHtml(formatDateId(t.rTglMulai || t.tglPenyelesaian))}</td>
            <td>${escapeHtml(t.nilai || '-')}${t.gradeNilai ? ` (${escapeHtml(t.gradeNilai)})` : ''}</td>
            <td>${escapeHtml(t.kelulusan || t.statusRealisasi || '-')}${t.kodeSertifikat ? `<br/><span style="color:#0072BC;font-size:7.5pt;">${escapeHtml(t.kodeSertifikat)}</span>` : ''}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includeSertifikasi && (employee.certifications?.length || 0) > 0 ? `
  <div class="sec-block">
    ${renderSectionTitle('Sertifikasi Kompetensi', `${employee.certifications?.length || 0} Sertifikat`)}
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:45%;">Nama Sertifikasi</th>
          <th style="width:25%;">Unit / Lembaga</th>
          <th style="width:15%;">Pelaksanaan</th>
          <th style="width:15%;">Masa Berlaku</th>
        </tr>
      </thead>
      <tbody>
        ${(employee.certifications || []).map((c) => `
          <tr>
            <td><strong>${escapeHtml(c.namaSertifikasi)}</strong></td>
            <td>${escapeHtml(c.unit || '-')}</td>
            <td>${escapeHtml(formatDateId(c.tanggalPelaksanaan))}</td>
            <td>${escapeHtml(formatDateId(c.masaBerlaku))}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  </div>
  ` : ''}

  ${canViewEvaluations && config.includePenilaian ? `
  <div class="sec-block">
    ${renderSectionTitle('Ringkasan Penilaian Kinerja Semester', `${sortedEvals.length} Periode`)}
    ${sortedEvals.length === 0 ? `<div class="summary-box">Belum ada riwayat penilaian semester tercatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:14%;">Tahun / Semester</th>
          <th style="width:24%;">Periode</th>
          <th style="width:14%;">Nilai</th>
          <th style="width:20%;">Predikat / Grade</th>
          <th style="width:28%;">Pejabat Penilai</th>
        </tr>
      </thead>
      <tbody>
        ${sortedEvals.map((ev) => `
          <tr>
            <td><strong>${escapeHtml(ev.tahunPenilaian)} · ${escapeHtml(ev.semester)}</strong></td>
            <td>${escapeHtml(ev.periodePenilaian || '-')}</td>
            <td><strong>${escapeHtml(ev.nilaiPenilaian)}</strong></td>
            <td>${escapeHtml(ev.predikat)}${ev.gradePenilaian ? ` (${escapeHtml(ev.gradePenilaian)})` : ''}</td>
            <td>${escapeHtml(ev.pejabatPenilai || '-')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  <div class="doc-footer">
    <span>Dokumen CV Digital dihasilkan resmi dari SIMAP · PT PLN Nusantara Power UP Kapuas</span>
    <span>Dicetak pada: ${escapeHtml(new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }))}</span>
  </div>
</body>
</html>`;
};

export const printEmployeeCv = (params: BuildCvDocumentParams) => {
  const html = buildCvHtmlDocument(params);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1200);
    }
  }, 350);
};

export const downloadEmployeeCvWord = (params: BuildCvDocumentParams) => {
  const html = buildCvHtmlDocument(params);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildCvFileName(params.employee, 'doc');
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadEmployeeCvPdf = (params: BuildCvDocumentParams) => {
  const {
    employee,
    educations,
    trainings,
    evaluations,
    positions,
    grades,
    config,
    canViewEvaluations,
    photoDataUrl,
  } = params;

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const sortedEdus = sortEducationsChronological(educations);
  const highestEdu = getHighestEducationRecord(educations);
  const sortedTrainingsAll = sortTrainingsDesc(trainings);
  const sortedTrainings =
    config.maxTrainings && config.maxTrainings > 0
      ? sortedTrainingsAll.slice(0, config.maxTrainings)
      : sortedTrainingsAll;
  const sortedPositions = sortPositionsDesc(positions);
  const sortedGrades = sortGradesDesc(grades);
  const currentGrade = getCurrentGradeRecord(grades);
  const activeGradeDisplay =
    currentGrade?.gradeBaru || currentGrade?.grade || employee.personGrade || '-';
  const sortedEvals =
    canViewEvaluations && config.includePenilaian
      ? sortEvaluationsChronological(evaluations, 'desc')
      : [];
  const profileSummary = buildProfessionalProfileSummary({
    employee,
    educations,
    trainings,
    positions,
    grades,
  });

  // Top Header Banner
  pdf.setFillColor(23, 59, 101); // #173B65
  pdf.roundedRect(margin, margin, contentWidth, 34, 3, 3, 'F');
  pdf.setFillColor(249, 212, 35); // #F9D423 accent bar
  pdf.rect(margin, margin + 32.5, contentWidth, 1.5, 'F');

  const textRightLimit = config.includePhoto && photoDataUrl ? contentWidth - 32 : contentWidth - 10;

  pdf.setTextColor(249, 212, 35);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.text('DAFTAR RIWAYAT HIDUP DIGITAL · PT PLN NUSANTARA POWER UP KAPUAS', margin + 5, margin + 7);

  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(15);
  const nameLines = pdf.splitTextToSize(employee.fullName || '-', textRightLimit);
  pdf.text(nameLines[0] || '-', margin + 5, margin + 15);

  pdf.setTextColor(234, 246, 252);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  const roleLine = pdf.splitTextToSize(
    `${employee.jabatanLengkap || '-'} · ${employee.unitPelaksana || '-'}`,
    textRightLimit
  );
  pdf.text(roleLine[0] || '-', margin + 5, margin + 21.5);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text(
    `NIP: ${employee.nip || '-'}   |   ${employee.status || 'Pegawai'}   |   Grade: ${activeGradeDisplay}`,
    margin + 5,
    margin + 28
  );

  if (config.includePhoto && photoDataUrl) {
    try {
      const imgFormat = photoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(pageWidth - margin - 26, margin + 3.5, 21.5, 26, 2, 2, 'F');
      pdf.addImage(photoDataUrl, imgFormat, pageWidth - margin - 25.2, margin + 4.3, 20, 24.4);
    } catch {
      // Skip unsupported image payload cleanly
    }
  }

  let cursorY = margin + 41;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > pageHeight - 18) {
      pdf.addPage();
      cursorY = margin;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(14);
    pdf.setFillColor(0, 114, 188);
    pdf.rect(margin, cursorY, 2, 5, 'F');
    pdf.setTextColor(23, 59, 101);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.text(title.toUpperCase(), margin + 4.5, cursorY + 4);
    pdf.setDrawColor(213, 234, 247);
    pdf.line(margin, cursorY + 6.5, pageWidth - margin, cursorY + 6.5);
    cursorY += 9.5;
  };

  if (config.includeProfilProfesional) {
    drawSectionHeading('Profil Profesional');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(30, 41, 59);
    const lines = pdf.splitTextToSize(profileSummary, contentWidth - 6);
    const boxH = lines.length * 4.5 + 5;
    ensureSpace(boxH + 3);
    pdf.setFillColor(248, 251, 253);
    pdf.setDrawColor(213, 234, 247);
    pdf.roundedRect(margin, cursorY, contentWidth, boxH, 2, 2, 'FD');
    pdf.text(lines, margin + 3, cursorY + 4.8);
    cursorY += boxH + 5;
  }

  if (config.includeDataKepegawaian) {
    drawSectionHeading('Identitas & Data Kepegawaian');
    const pairs: [string, string][] = [
      ['NIP', employee.nip || '-'],
      ['Unit Pelaksana', employee.unitPelaksana || '-'],
      ['Sub Unit / Bidang', employee.subUnit || employee.bidang || '-'],
      ['Jabatan Saat Ini', employee.jabatanLengkap || '-'],
      ['Status Pegawai', employee.status || '-'],
      ['Person / Position Grade', `${activeGradeDisplay} / ${employee.positionGrade || '-'}`],
      [
        'Pendidikan Tertinggi',
        highestEdu
          ? `${highestEdu.jenjangPendidikan}${highestEdu.jurusan ? ` (${highestEdu.jurusan})` : ''}`
          : employee.pendidikanTerakhir || '-',
      ],
      ['Tanggal Pengangkatan', formatDateId(employee.tanggalPengangkatan)],
    ];
    if (config.includeKontakPribadi) {
      pairs.push(['Email Korporat', employee.emailKorporat || '-']);
      pairs.push(['No. Telepon', employee.noTelepon || '-']);
    }
    if (config.includeAlamatTtl) {
      pairs.push(['Tanggal Lahir', formatDateId(employee.tanggalLahir)]);
      pairs.push(['Alamat', employee.alamatLengkap || '-']);
    }
    const bodyRows: string[][] = [];
    for (let i = 0; i < pairs.length; i += 2) {
      bodyRows.push([
        pairs[i][0],
        pairs[i][1],
        pairs[i + 1]?.[0] || '',
        pairs[i + 1]?.[1] || '',
      ]);
    }
    autoTable(pdf, {
      startY: cursorY,
      margin: { left: margin, right: margin, bottom: 16 },
      body: bodyRows,
      theme: 'grid',
      styles: { fontSize: 8.3, cellPadding: 2.2, textColor: [15, 23, 42] },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36, textColor: [71, 85, 105] },
        1: { cellWidth: 55 },
        2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36, textColor: [71, 85, 105] },
        3: { cellWidth: 55 },
      },
    });
    cursorY = (pdf as any).lastAutoTable.finalY + 6;
  }

  if (config.includePendidikan) {
    drawSectionHeading(`Riwayat Pendidikan Formal (${sortedEdus.length})`);
    if (sortedEdus.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Jenjang', 'Institusi', 'Jurusan', 'Periode', 'Gelar', 'Status / No. Ijazah']],
        body: sortedEdus.map((ed) => [
          ed.jenjangPendidikan,
          `${ed.namaInstitusi}${ed.kotaLokasi ? `\n(${ed.kotaLokasi})` : ''}`,
          ed.jurusan || '-',
          `${ed.tahunMasuk || '-'} - ${ed.tahunLulus || 'Sekarang'}`,
          ed.gelarPendidikan || '-',
          `${ed.statusPendidikan || 'Lulus'}${ed.nomorIjazah ? `\n${ed.nomorIjazah}` : ''}`,
        ]),
        styles: { fontSize: 8, cellPadding: 2.3 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Belum ada riwayat pendidikan formal yang dicatat.', margin + 2, cursorY + 3);
      cursorY += 9;
    }
  }

  if (config.includeJabatan) {
    drawSectionHeading(`Riwayat Jabatan (${sortedPositions.length})`);
    if (sortedPositions.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Jabatan', 'Unit Kerja / Bidang', 'Periode', 'Perubahan', 'No. SK']],
        body: sortedPositions.map((p) => [
          `${p.jabatan}${p.isActivePosition || !p.tanggalSelesai ? ' (Aktif)' : ''}`,
          `${p.unitKerja}${p.bidang ? `\n${p.bidang}` : ''}`,
          `${formatDateId(p.tanggalMulai)} - ${p.tanggalSelesai ? formatDateId(p.tanggalSelesai) : 'Sekarang'}`,
          p.jenisPerubahan,
          p.nomorSk || '-',
        ]),
        styles: { fontSize: 8, cellPadding: 2.3 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Belum ada riwayat jabatan yang dicatat.', margin + 2, cursorY + 3);
      cursorY += 9;
    }
  }

  if (config.includeGrade) {
    drawSectionHeading(`Riwayat Grade (${sortedGrades.length})`);
    if (sortedGrades.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Grade Baru', 'Grade Sebelumnya', 'Tgl Efektif', 'Jenis Perubahan', 'No. SK']],
        body: sortedGrades.map((g) => [
          `${g.gradeBaru || g.grade}${g.isCurrentGrade ? ' (Saat Ini)' : ''}`,
          g.gradeSebelumnya || '-',
          formatDateId(g.tanggalEfektif),
          g.jenisPerubahan,
          g.nomorSk || '-',
        ]),
        styles: { fontSize: 8, cellPadding: 2.3 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Belum ada riwayat grade yang dicatat.', margin + 2, cursorY + 3);
      cursorY += 9;
    }
  }

  if (config.includePelatihan) {
    drawSectionHeading(`Riwayat Pelatihan / Pembelajaran (${sortedTrainingsAll.length})`);
    if (sortedTrainings.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Kode', 'Nama Judul Pelatihan', 'UPDL / Penyelenggara', 'Tanggal', 'Nilai', 'Kelulusan / Sertifikat']],
        body: sortedTrainings.map((t) => [
          t.kodeJudul || '-',
          t.namaJudul,
          t.updl || t.jnspenyelenggaraandiklat || '-',
          formatDateId(t.rTglMulai || t.tglPenyelesaian),
          `${t.nilai || '-'}${t.gradeNilai ? ` (${t.gradeNilai})` : ''}`,
          `${t.kelulusan || t.statusRealisasi || '-'}${t.kodeSertifikat ? `\n${t.kodeSertifikat}` : ''}`,
        ]),
        styles: { fontSize: 7.8, cellPadding: 2.2 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Belum ada riwayat pelatihan yang dicatat.', margin + 2, cursorY + 3);
      cursorY += 9;
    }
  }

  if (config.includeSertifikasi && (employee.certifications?.length || 0) > 0) {
    drawSectionHeading(`Sertifikasi Kompetensi (${employee.certifications?.length || 0})`);
    autoTable(pdf, {
      startY: cursorY,
      margin: { left: margin, right: margin, bottom: 16 },
      head: [['Nama Sertifikasi', 'Unit / Lembaga', 'Pelaksanaan', 'Masa Berlaku']],
      body: (employee.certifications || []).map((c) => [
        c.namaSertifikasi,
        c.unit || '-',
        formatDateId(c.tanggalPelaksanaan),
        formatDateId(c.masaBerlaku),
      ]),
      styles: { fontSize: 8, cellPadding: 2.3 },
      headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 251, 253] },
    });
    cursorY = (pdf as any).lastAutoTable.finalY + 6;
  }

  if (canViewEvaluations && config.includePenilaian && sortedEvals.length > 0) {
    drawSectionHeading(`Penilaian Kinerja Semester (${sortedEvals.length})`);
    autoTable(pdf, {
      startY: cursorY,
      margin: { left: margin, right: margin, bottom: 16 },
      head: [['Tahun / Semester', 'Periode', 'Nilai', 'Predikat / Grade', 'Pejabat Penilai']],
      body: sortedEvals.map((ev) => [
        `${ev.tahunPenilaian} · ${ev.semester}`,
        ev.periodePenilaian || '-',
        String(ev.nilaiPenilaian),
        `${ev.predikat}${ev.gradePenilaian ? ` (${ev.gradePenilaian})` : ''}`,
        ev.pejabatPenilai || '-',
      ]),
      styles: { fontSize: 8, cellPadding: 2.3 },
      headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 251, 253] },
    });
  }

  // Page numbering footer on every page
  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    pdf.setPage(i);
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('SIMAP · PT PLN Nusantara Power UP Kapuas', margin, pageHeight - 7);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(23, 59, 101);
    pdf.text(`Halaman ${i} dari ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
  }

  pdf.save(buildCvFileName(employee, 'pdf'));
};
