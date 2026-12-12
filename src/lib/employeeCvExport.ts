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
  computeEvaluationSummary,
  formatDateId,
  getCurrentGradeRecord,
  getHighestEducationRecord,
  hasTrainingCertificate,
  isTrainingPassed,
  sortEducationsChronological,
  sortEvaluationsChronological,
  sortGradesDesc,
  sortPositionsDesc,
  sortTrainingsDesc,
} from './employeeHistoryUtils';
import { resolveEmployeeLifecycleStatus } from '../data/orgUnits';
import { isStoredFileUrl, resolveStoredFile } from './fileStorage';
import { calculateAge, calculatePositionTenure, calculateTenure } from './utils';

const escapeHtml = (val?: string | number | null): string => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const formatAgeDisplay = (birthDate?: string | null): string => {
  if (!birthDate) return '-';
  const age = calculateAge(birthDate);
  if (!Number.isFinite(age) || age <= 0) return formatDateId(birthDate);
  return `${formatDateId(birthDate)} (${age} Thn)`;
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

const buildPersonalRows = (
  employee: Employee,
  highestEdu: EmployeeEducationHistory | null,
  config: CvSectionConfig
): Array<[string, string]> => {
  const rows: Array<[string, string]> = [
    ['Nama Lengkap', employee.fullName || '-'],
    ['NIP', employee.nip || '-'],
    ['Jenis Kelamin', employee.jenisKelamin || '-'],
    ['Agama', employee.agama || '-'],
    [
      'Pendidikan Terakhir',
      highestEdu
        ? `${highestEdu.jenjangPendidikan}${highestEdu.jurusan ? ` (${highestEdu.jurusan})` : ''}`
        : employee.pendidikanTerakhir || '-',
    ],
  ];

  if (config.includeAlamatTtl) {
    rows.push(['Tanggal Lahir / Usia', formatAgeDisplay(employee.tanggalLahir)]);
    rows.push(['Alamat Domisili', employee.alamatLengkap || '-']);
  }
  if (config.includeKontakPribadi) {
    rows.push(['Email Korporat', employee.emailKorporat || '-']);
    rows.push(['Nomor Telepon', employee.noTelepon || '-']);
  }
  if (config.includeIdentitasLegal) {
    rows.push(['Nomor KTP (NIK)', employee.noKTP || '-']);
    rows.push(['Nomor NPWP', employee.noNPWP || '-']);
    rows.push(['BPJS Kesehatan', employee.noBPJSKesehatan || '-']);
    rows.push(['BPJS Ketenagakerjaan', employee.noBPJSKetenagakerjaan || '-']);
    rows.push(['Nomor KPS Pegawai', employee.noKPS || '-']);
  }
  return rows;
};

const buildEmploymentRows = (
  employee: Employee,
  activeGradeDisplay: string
): Array<[string, string]> => {
  const lifecycleStatus = resolveEmployeeLifecycleStatus(employee);
  const placementLabel =
    lifecycleStatus === 'Pensiun'
      ? 'Pensiun / Purna Tugas'
      : lifecycleStatus === 'Mutasi Keluar'
      ? `Mutasi Keluar${employee.externalEntity ? ` (${employee.externalEntity})` : ''}`
      : 'Aktif Bertugas';
  const atasanText = employee.atasanNama
    ? employee.atasanJabatan
      ? `${employee.atasanNama} (${employee.atasanJabatan})`
      : employee.atasanNama
    : '-';

  return [
    ['Perusahaan', employee.perusahaan || '-'],
    ['Status Kepegawaian', employee.status || '-'],
    ['Unit Pelaksana', employee.unitPelaksana || '-'],
    ['Bidang / Sub Unit', employee.bidang || employee.subUnit || '-'],
    ['Jabatan Saat Ini', employee.jabatanLengkap || '-'],
    ['Atasan Langsung', atasanText],
    ['Person Grade', activeGradeDisplay],
    ['Position Grade', employee.positionGrade || '-'],
    ['Status Penempatan', placementLabel],
    ['Masa Kerja', calculateTenure(employee.tanggalPengangkatan)],
    ['Tanggal Masuk', formatDateId(employee.tanggalMasuk)],
    ['Tanggal Calon Pegawai', formatDateId(employee.tanggalCalonPegawai)],
    ['Tanggal Pengangkatan', formatDateId(employee.tanggalPengangkatan)],
    ['Mulai Jabatan Saat Ini', formatDateId(employee.tanggalMulaiJabatan)],
    ['Masa Jabatan', calculatePositionTenure(employee.tanggalMulaiJabatan) || employee.masaJabatan || '-'],
    ['Tgl Pensiun Normal', formatDateId(employee.tanggalPensiunNormal)],
    ['Tgl Berakhir Bekerja', formatDateId(employee.tanggalBerakhirBekerja)],
    ['SK Mutasi Terakhir', employee.lastMutationSkNumber || '-'],
  ];
};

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
  const passedTrainingCount = sortedTrainingsAll.filter((t) =>
    isTrainingPassed(t.kelulusan, t.statusRealisasi)
  ).length;
  const trainingCertCount = sortedTrainingsAll.filter(hasTrainingCertificate).length;

  const sortedPositions = sortPositionsDesc(positions);
  const sortedGrades = sortGradesDesc(grades);
  const currentGrade = getCurrentGradeRecord(grades);
  const sortedEvals =
    canViewEvaluations && config.includePenilaian
      ? sortEvaluationsChronological(evaluations, 'desc')
      : [];
  const evalSummary = computeEvaluationSummary(sortedEvals);
  const familyMembers = Array.isArray(employee.familyMembers) ? employee.familyMembers : [];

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

  const personalRows = buildPersonalRows(employee, highestEdu, config);
  const employmentRows = buildEmploymentRows(employee, activeGradeDisplay);

  const renderPairTable = (rows: Array<[string, string]>) => `
    <table class="grid-info">
      ${Array.from({ length: Math.ceil(rows.length / 2) }, (_, idx) => {
        const left = rows[idx * 2];
        const right = rows[idx * 2 + 1];
        return `<tr>
          <td class="lbl">${escapeHtml(left[0])}</td>
          <td class="val">${escapeHtml(left[1])}</td>
          <td class="lbl">${right ? escapeHtml(right[0]) : ''}</td>
          <td class="val">${right ? escapeHtml(right[1]) : ''}</td>
        </tr>`;
      }).join('')}
    </table>
  `;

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
    margin: 13mm 13mm 15mm 13mm;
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
    font-size: 9.5pt;
    line-height: 1.45;
    background: #FFFFFF;
  }
  .cv-banner {
    background: linear-gradient(135deg, #173B65 0%, #0072BC 100%);
    background-color: #173B65;
    color: #FFFFFF;
    padding: 16px 20px;
    border-radius: 10px;
    border-bottom: 4px solid #F9D423;
    margin-bottom: 14px;
  }
  .cv-banner-table {
    width: 100%;
    border-collapse: collapse;
  }
  .cv-banner h1 {
    margin: 0 0 4px 0;
    font-size: 17pt;
    line-height: 1.2;
    color: #FFFFFF;
    letter-spacing: -0.01em;
  }
  .cv-kicker {
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #F9D423;
    margin-bottom: 4px;
  }
  .cv-subtitle {
    font-size: 10pt;
    font-weight: 600;
    color: #EAF6FC;
    margin: 0 0 8px 0;
  }
  .cv-meta-pill {
    display: inline-block;
    background: rgba(255,255,255,0.15);
    color: #FFFFFF;
    font-size: 8pt;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 6px;
    margin-right: 5px;
  }
  .sec-block {
    margin-bottom: 14px;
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
    font-size: 11pt;
    font-weight: 800;
    color: #173B65;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .sec-badge {
    margin-left: auto;
    font-size: 7.8pt;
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
    padding: 9px 12px;
    border-radius: 6px;
    font-size: 9pt;
    color: #1E293B;
  }
  .kpi-strip {
    width: 100%;
    border-collapse: separate;
    border-spacing: 6px 0;
    margin: 0 -6px 8px -6px;
  }
  .kpi-cell {
    background: #F4F8FB;
    border: 1px solid #D5EAF7;
    border-radius: 6px;
    padding: 6px 8px;
    width: 25%;
  }
  .kpi-lbl {
    font-size: 7pt;
    text-transform: uppercase;
    color: #64748B;
    font-weight: 700;
  }
  .kpi-val {
    font-size: 10pt;
    font-weight: 800;
    color: #173B65;
    margin-top: 2px;
  }
  table.grid-info {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.5pt;
  }
  table.grid-info td {
    padding: 5px 7px;
    border: 1px solid #E2E8F0;
    vertical-align: top;
  }
  table.grid-info td.lbl {
    width: 21%;
    font-weight: 700;
    color: #475569;
    background: #F8FAFC;
  }
  table.grid-info td.val {
    width: 29%;
    color: #0F172A;
    font-weight: 600;
  }
  table.data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.2pt;
  }
  table.data-table thead th {
    background: #173B65;
    color: #FFFFFF;
    text-align: left;
    padding: 5.5px 7px;
    font-size: 7.5pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    border: 1px solid #173B65;
  }
  table.data-table tbody td {
    padding: 5.5px 7px;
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
  .sub-meta {
    color: #64748B;
    font-size: 7.5pt;
  }
  .badge-active {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 4px;
    background: #DCFCE7;
    color: #166534;
    font-size: 7pt;
    font-weight: 700;
  }
  .badge-muted {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 4px;
    background: #E2E8F0;
    color: #475569;
    font-size: 7pt;
    font-weight: 700;
  }
  .doc-footer {
    margin-top: 18px;
    padding-top: 8px;
    border-top: 1px solid #CBD5E1;
    font-size: 7.8pt;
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
            <span class="cv-meta-pill">Person Grade: ${escapeHtml(activeGradeDisplay)}</span>
            <span class="cv-meta-pill">Masa Kerja: ${escapeHtml(calculateTenure(employee.tanggalPengangkatan))}</span>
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

  ${config.includeDataPribadi ? `
  <div class="sec-block">
    ${renderSectionTitle('Data Pribadi & Identitas Legal')}
    ${renderPairTable(personalRows)}
  </div>
  ` : ''}

  ${config.includeDataKeluarga ? `
  <div class="sec-block">
    ${renderSectionTitle('Data Keluarga & Jaminan Kesehatan', `${familyMembers.length} Anggota`)}
    ${familyMembers.length === 0 ? `<div class="summary-box">Belum ada data anggota keluarga yang tercatat untuk pegawai ini.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:6%;">No</th>
          <th style="width:28%;">Nama Anggota Keluarga</th>
          <th style="width:18%;">Hubungan</th>
          <th style="width:13%;">Jenis Kelamin</th>
          <th style="width:17%;">Tgl Lahir / Usia</th>
          <th style="width:10%;">Jaminan</th>
          <th style="width:8%;">No. KPS</th>
        </tr>
      </thead>
      <tbody>
        ${familyMembers.map((m, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(m.nama)}</strong></td>
            <td>${escapeHtml(m.hubunganKeluarga)}</td>
            <td>${escapeHtml(m.jenisKelamin)}</td>
            <td>${escapeHtml(formatAgeDisplay(m.tanggalLahir))}</td>
            <td><span class="${m.jaminanKesehatan === 'Dijamin' ? 'badge-active' : 'badge-muted'}">${escapeHtml(m.jaminanKesehatan)}</span></td>
            <td>${escapeHtml(m.noKPS || '-')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includeDataKepegawaian ? `
  <div class="sec-block">
    ${renderSectionTitle('Data Kepegawaian & Organisasi')}
    ${renderPairTable(employmentRows)}
  </div>
  ` : ''}

  ${config.includePendidikan ? `
  <div class="sec-block">
    ${renderSectionTitle('History Pendidikan Formal', `${sortedEdus.length} Rekaman`)}
    ${sortedEdus.length === 0 ? `<div class="summary-box">Belum ada data history pendidikan formal yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:9%;">Jenjang</th>
          <th style="width:26%;">Institusi &amp; Lokasi</th>
          <th style="width:20%;">Jurusan / Program Studi</th>
          <th style="width:13%;">Periode</th>
          <th style="width:10%;">Gelar</th>
          <th style="width:22%;">Status, No. Ijazah &amp; Catatan</th>
        </tr>
      </thead>
      <tbody>
        ${sortedEdus.map((ed) => `
          <tr>
            <td><strong>${escapeHtml(ed.jenjangPendidikan)}</strong></td>
            <td><strong>${escapeHtml(ed.namaInstitusi)}</strong>${ed.kotaLokasi ? `<br/><span class="sub-meta">${escapeHtml(ed.kotaLokasi)}</span>` : ''}</td>
            <td>${escapeHtml(ed.jurusan || '-')}</td>
            <td>${escapeHtml(ed.tahunMasuk || '-')} – ${escapeHtml(ed.tahunLulus || 'Sekarang')}</td>
            <td>${escapeHtml(ed.gelarPendidikan || '-')}</td>
            <td>
              <strong>${escapeHtml(ed.statusPendidikan || 'Lulus')}</strong>
              ${ed.nomorIjazah ? `<br/><span class="sub-meta">Ijazah: ${escapeHtml(ed.nomorIjazah)}</span>` : ''}
              ${ed.keterangan ? `<br/><span class="sub-meta">${escapeHtml(ed.keterangan)}</span>` : ''}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includeJabatan ? `
  <div class="sec-block">
    ${renderSectionTitle('History Jabatan & Penugasan', `${sortedPositions.length} Jabatan`)}
    ${sortedPositions.length === 0 ? `<div class="summary-box">Belum ada history jabatan yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:25%;">Jabatan &amp; Level</th>
          <th style="width:23%;">Unit Kerja / Bidang / Lokasi</th>
          <th style="width:18%;">Periode &amp; Atasan</th>
          <th style="width:14%;">Jenis Perubahan</th>
          <th style="width:20%;">Nomor SK &amp; Keterangan</th>
        </tr>
      </thead>
      <tbody>
        ${sortedPositions.map((pos) => `
          <tr>
            <td>
              <strong>${escapeHtml(pos.jabatan)}</strong>
              ${pos.isActivePosition || !pos.tanggalSelesai ? ` <span class="badge-active">AKTIF</span>` : ''}
              ${pos.levelJabatan ? `<br/><span class="sub-meta">Level: ${escapeHtml(pos.levelJabatan)}</span>` : ''}
            </td>
            <td>
              ${escapeHtml(pos.unitKerja)}
              ${pos.bidang || pos.subbidang ? `<br/><span class="sub-meta">${escapeHtml([pos.bidang, pos.subbidang].filter(Boolean).join(' · '))}</span>` : ''}
              ${pos.lokasiPembangkit ? `<br/><span class="sub-meta">${escapeHtml(pos.lokasiPembangkit)}</span>` : ''}
            </td>
            <td>
              ${escapeHtml(formatDateId(pos.tanggalMulai))} – ${pos.tanggalSelesai ? escapeHtml(formatDateId(pos.tanggalSelesai)) : 'Sekarang'}
              ${pos.atasanLangsung ? `<br/><span class="sub-meta">Atasan: ${escapeHtml(pos.atasanLangsung)}</span>` : ''}
            </td>
            <td>${escapeHtml(pos.jenisPerubahan)}</td>
            <td>
              ${escapeHtml(pos.nomorSk || '-')}
              ${pos.tanggalSk ? `<br/><span class="sub-meta">Tgl SK: ${escapeHtml(formatDateId(pos.tanggalSk))}</span>` : ''}
              ${pos.keterangan ? `<br/><span class="sub-meta">${escapeHtml(pos.keterangan)}</span>` : ''}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includeGrade ? `
  <div class="sec-block">
    ${renderSectionTitle('History Grade Pegawai', `${sortedGrades.length} Perubahan`)}
    ${sortedGrades.length === 0 ? `<div class="summary-box">Belum ada history perubahan grade yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:18%;">Grade Baru</th>
          <th style="width:15%;">Grade Sebelumnya</th>
          <th style="width:18%;">Tanggal Efektif</th>
          <th style="width:20%;">Jenis Perubahan</th>
          <th style="width:29%;">Nomor SK &amp; Keterangan</th>
        </tr>
      </thead>
      <tbody>
        ${sortedGrades.map((g) => `
          <tr>
            <td><strong>${escapeHtml(g.gradeBaru || g.grade)}</strong>${g.isCurrentGrade ? ` <span class="badge-active">SAAT INI</span>` : ''}</td>
            <td>${escapeHtml(g.gradeSebelumnya || '-')}</td>
            <td>
              ${escapeHtml(formatDateId(g.tanggalEfektif))}
              ${g.tanggalPerubahan && g.tanggalPerubahan !== g.tanggalEfektif ? `<br/><span class="sub-meta">Ubah: ${escapeHtml(formatDateId(g.tanggalPerubahan))}</span>` : ''}
            </td>
            <td>${escapeHtml(g.jenisPerubahan)}</td>
            <td>
              ${escapeHtml(g.nomorSk || '-')}
              ${g.keterangan ? `<br/><span class="sub-meta">${escapeHtml(g.keterangan)}</span>` : ''}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>
  ` : ''}

  ${config.includePelatihan ? `
  <div class="sec-block">
    ${renderSectionTitle('History Pelatihan / Pembelajaran', `${sortedTrainingsAll.length} Program${config.maxTrainings && sortedTrainingsAll.length > config.maxTrainings ? ` (Menampilkan ${config.maxTrainings} terbaru)` : ''}`)}
    ${sortedTrainingsAll.length > 0 ? `
    <table class="kpi-strip">
      <tr>
        <td class="kpi-cell"><div class="kpi-lbl">Total Diklat</div><div class="kpi-val">${sortedTrainingsAll.length}</div></td>
        <td class="kpi-cell"><div class="kpi-lbl">Lulus / Kompeten</div><div class="kpi-val">${passedTrainingCount}</div></td>
        <td class="kpi-cell"><div class="kpi-lbl">Bersertifikat</div><div class="kpi-val">${trainingCertCount}</div></td>
        <td class="kpi-cell"><div class="kpi-lbl">Ditampilkan di CV</div><div class="kpi-val">${sortedTrainings.length}</div></td>
      </tr>
    </table>
    ` : ''}
    ${sortedTrainings.length === 0 ? `<div class="summary-box">Belum ada history pelatihan atau pembelajaran yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:10%;">Kode</th>
          <th style="width:28%;">Nama Judul &amp; Jenis Diklat</th>
          <th style="width:19%;">UPDL / Penyelenggara</th>
          <th style="width:15%;">Periode &amp; Selesai</th>
          <th style="width:13%;">Kehadiran / Nilai</th>
          <th style="width:15%;">Kelulusan &amp; Sertifikat</th>
        </tr>
      </thead>
      <tbody>
        ${sortedTrainings.map((t) => `
          <tr>
            <td>${escapeHtml(t.kodeJudul || '-')}</td>
            <td>
              <strong>${escapeHtml(t.namaJudul)}</strong>
              ${t.jnspermintaandiklat ? `<br/><span class="sub-meta">${escapeHtml(t.jnspermintaandiklat)}</span>` : ''}
            </td>
            <td>
              ${escapeHtml(t.updl || '-')}
              ${t.jnspenyelenggaraandiklat ? `<br/><span class="sub-meta">${escapeHtml(t.jnspenyelenggaraandiklat)}</span>` : ''}
              ${t.unitLevel1 ? `<br/><span class="sub-meta">${escapeHtml(t.unitLevel1)}</span>` : ''}
            </td>
            <td>
              ${escapeHtml(formatDateId(t.rTglMulai || t.tglPenyelesaian))}
              ${t.rTglSelesai && t.rTglSelesai !== t.rTglMulai ? `<br/><span class="sub-meta">s.d. ${escapeHtml(formatDateId(t.rTglSelesai))}</span>` : ''}
              ${t.tglPenyelesaian ? `<br/><span class="sub-meta">Selesai: ${escapeHtml(formatDateId(t.tglPenyelesaian))}</span>` : ''}
            </td>
            <td>
              ${t.kehadiran ? `Hadir: ${escapeHtml(t.kehadiran)}<br/>` : ''}
              Nilai: <strong>${escapeHtml(t.nilai || '-')}</strong>${t.gradeNilai ? ` (${escapeHtml(t.gradeNilai)})` : ''}
            </td>
            <td>
              <strong>${escapeHtml(t.kelulusan || t.statusRealisasi || '-')}</strong>
              ${t.statusRealisasi && t.kelulusan && t.statusRealisasi !== t.kelulusan ? `<br/><span class="sub-meta">${escapeHtml(t.statusRealisasi)}</span>` : ''}
              ${t.kodeSertifikat ? `<br/><span class="sub-meta" style="color:#0072BC;">Sert: ${escapeHtml(t.kodeSertifikat)}</span>` : ''}
            </td>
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
    ${renderSectionTitle('History Penilaian Kinerja Semester', `${sortedEvals.length} Periode`)}
    ${sortedEvals.length > 0 ? `
    <table class="kpi-strip">
      <tr>
        <td class="kpi-cell"><div class="kpi-lbl">Total Periode</div><div class="kpi-val">${evalSummary.count}</div></td>
        <td class="kpi-cell"><div class="kpi-lbl">Rata-Rata Nilai</div><div class="kpi-val">${evalSummary.averageScore ?? '-'}</div></td>
        <td class="kpi-cell"><div class="kpi-lbl">Nilai Tertinggi</div><div class="kpi-val">${evalSummary.highestScore ?? '-'}</div></td>
        <td class="kpi-cell"><div class="kpi-lbl">Predikat Terakhir</div><div class="kpi-val">${escapeHtml(evalSummary.latestRecord?.predikat || '-')}</div></td>
      </tr>
    </table>
    ` : ''}
    ${sortedEvals.length === 0 ? `<div class="summary-box">Belum ada history penilaian kinerja semester yang dicatat.</div>` : `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:16%;">Tahun / Semester</th>
          <th style="width:20%;">Periode &amp; Tanggal</th>
          <th style="width:10%;">Nilai</th>
          <th style="width:18%;">Predikat / Grade</th>
          <th style="width:12%;">Status</th>
          <th style="width:24%;">Pejabat Penilai &amp; Catatan</th>
        </tr>
      </thead>
      <tbody>
        ${sortedEvals.map((ev) => `
          <tr>
            <td><strong>${escapeHtml(ev.tahunPenilaian)} · ${escapeHtml(ev.semester)}</strong></td>
            <td>
              ${escapeHtml(ev.periodePenilaian || '-')}
              ${ev.tanggalPenilaian ? `<br/><span class="sub-meta">Tgl: ${escapeHtml(formatDateId(ev.tanggalPenilaian))}</span>` : ''}
            </td>
            <td><strong>${escapeHtml(ev.nilaiPenilaian)}</strong></td>
            <td><strong>${escapeHtml(ev.predikat)}</strong>${ev.gradePenilaian ? `<br/><span class="sub-meta">Grade: ${escapeHtml(ev.gradePenilaian)}</span>` : ''}</td>
            <td>${escapeHtml(ev.statusPenilaian || '-')}</td>
            <td>
              ${escapeHtml(ev.pejabatPenilai || '-')}
              ${ev.atasanPenilai ? `<br/><span class="sub-meta">Atasan: ${escapeHtml(ev.atasanPenilai)}</span>` : ''}
              ${ev.catatan ? `<br/><span class="sub-meta">${escapeHtml(ev.catatan)}</span>` : ''}
            </td>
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
  const margin = 13;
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
  const evalSummary = computeEvaluationSummary(sortedEvals);
  const familyMembers = Array.isArray(employee.familyMembers) ? employee.familyMembers : [];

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
  pdf.setFontSize(14.5);
  const nameLines = pdf.splitTextToSize(employee.fullName || '-', textRightLimit);
  pdf.text(nameLines[0] || '-', margin + 5, margin + 15);

  pdf.setTextColor(234, 246, 252);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.2);
  const roleLine = pdf.splitTextToSize(
    `${employee.jabatanLengkap || '-'} · ${employee.unitPelaksana || '-'}`,
    textRightLimit
  );
  pdf.text(roleLine[0] || '-', margin + 5, margin + 21.5);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.8);
  pdf.text(
    `NIP: ${employee.nip || '-'}   |   ${employee.status || 'Pegawai'}   |   Grade: ${activeGradeDisplay}   |   Masa Kerja: ${calculateTenure(employee.tanggalPengangkatan)}`,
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
    pdf.setFontSize(10.2);
    pdf.text(title.toUpperCase(), margin + 4.5, cursorY + 4);
    pdf.setDrawColor(213, 234, 247);
    pdf.line(margin, cursorY + 6.5, pageWidth - margin, cursorY + 6.5);
    cursorY += 9.2;
  };

  const drawEmptyNote = (text: string) => {
    ensureSpace(9);
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8.3);
    pdf.setTextColor(100, 116, 139);
    pdf.text(text, margin + 2, cursorY + 3);
    cursorY += 8.5;
  };

  const drawPairGrid = (pairs: Array<[string, string]>) => {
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
      styles: { fontSize: 8, cellPadding: 2, textColor: [15, 23, 42] },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 37, textColor: [71, 85, 105] },
        1: { cellWidth: 55 },
        2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 37, textColor: [71, 85, 105] },
        3: { cellWidth: 55 },
      },
    });
    cursorY = (pdf as any).lastAutoTable.finalY + 6;
  };

  if (config.includeProfilProfesional) {
    drawSectionHeading('Profil Profesional');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.8);
    pdf.setTextColor(30, 41, 59);
    const lines = pdf.splitTextToSize(profileSummary, contentWidth - 6);
    const boxH = lines.length * 4.3 + 5;
    ensureSpace(boxH + 3);
    pdf.setFillColor(248, 251, 253);
    pdf.setDrawColor(213, 234, 247);
    pdf.roundedRect(margin, cursorY, contentWidth, boxH, 2, 2, 'FD');
    pdf.text(lines, margin + 3, cursorY + 4.6);
    cursorY += boxH + 5.5;
  }

  if (config.includeDataPribadi) {
    drawSectionHeading('Data Pribadi & Identitas Legal');
    drawPairGrid(buildPersonalRows(employee, highestEdu, config));
  }

  if (config.includeDataKeluarga) {
    drawSectionHeading(`Data Keluarga & Jaminan Kesehatan (${familyMembers.length})`);
    if (familyMembers.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['No', 'Nama Anggota Keluarga', 'Hubungan', 'Jenis Kelamin', 'Tgl Lahir / Usia', 'Jaminan', 'No. KPS']],
        body: familyMembers.map((m, idx) => [
          String(idx + 1),
          m.nama || '-',
          m.hubunganKeluarga || '-',
          m.jenisKelamin || '-',
          formatAgeDisplay(m.tanggalLahir),
          m.jaminanKesehatan || '-',
          m.noKPS || '-',
        ]),
        styles: { fontSize: 7.8, cellPadding: 2.1 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      drawEmptyNote('Belum ada data anggota keluarga yang dicatat.');
    }
  }

  if (config.includeDataKepegawaian) {
    drawSectionHeading('Data Kepegawaian & Organisasi');
    drawPairGrid(buildEmploymentRows(employee, activeGradeDisplay));
  }

  if (config.includePendidikan) {
    drawSectionHeading(`History Pendidikan Formal (${sortedEdus.length})`);
    if (sortedEdus.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Jenjang', 'Institusi & Lokasi', 'Jurusan', 'Periode', 'Gelar', 'Status / No. Ijazah']],
        body: sortedEdus.map((ed) => [
          ed.jenjangPendidikan,
          `${ed.namaInstitusi}${ed.kotaLokasi ? `\n(${ed.kotaLokasi})` : ''}`,
          ed.jurusan || '-',
          `${ed.tahunMasuk || '-'} - ${ed.tahunLulus || 'Sekarang'}`,
          ed.gelarPendidikan || '-',
          `${ed.statusPendidikan || 'Lulus'}${ed.nomorIjazah ? `\nIjazah: ${ed.nomorIjazah}` : ''}${ed.keterangan ? `\n${ed.keterangan}` : ''}`,
        ]),
        styles: { fontSize: 7.8, cellPadding: 2.2 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      drawEmptyNote('Belum ada history pendidikan formal yang dicatat.');
    }
  }

  if (config.includeJabatan) {
    drawSectionHeading(`History Jabatan & Penugasan (${sortedPositions.length})`);
    if (sortedPositions.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Jabatan', 'Unit Kerja / Bidang', 'Periode & Atasan', 'Perubahan', 'No. & Tgl SK']],
        body: sortedPositions.map((p) => [
          `${p.jabatan}${p.isActivePosition || !p.tanggalSelesai ? ' (Aktif)' : ''}${p.levelJabatan ? `\nLevel: ${p.levelJabatan}` : ''}`,
          `${p.unitKerja}${p.bidang || p.subbidang ? `\n${[p.bidang, p.subbidang].filter(Boolean).join(' · ')}` : ''}${p.lokasiPembangkit ? `\n${p.lokasiPembangkit}` : ''}`,
          `${formatDateId(p.tanggalMulai)} - ${p.tanggalSelesai ? formatDateId(p.tanggalSelesai) : 'Sekarang'}${p.atasanLangsung ? `\nAtasan: ${p.atasanLangsung}` : ''}`,
          p.jenisPerubahan,
          `${p.nomorSk || '-'}${p.tanggalSk ? `\nTgl: ${formatDateId(p.tanggalSk)}` : ''}${p.keterangan ? `\n${p.keterangan}` : ''}`,
        ]),
        styles: { fontSize: 7.7, cellPadding: 2.2 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      drawEmptyNote('Belum ada history jabatan yang dicatat.');
    }
  }

  if (config.includeGrade) {
    drawSectionHeading(`History Grade Pegawai (${sortedGrades.length})`);
    if (sortedGrades.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Grade Baru', 'Grade Sebelumnya', 'Tgl Efektif', 'Jenis Perubahan', 'No. SK & Keterangan']],
        body: sortedGrades.map((g) => [
          `${g.gradeBaru || g.grade}${g.isCurrentGrade ? ' (Saat Ini)' : ''}`,
          g.gradeSebelumnya || '-',
          `${formatDateId(g.tanggalEfektif)}${g.tanggalPerubahan && g.tanggalPerubahan !== g.tanggalEfektif ? `\nUbah: ${formatDateId(g.tanggalPerubahan)}` : ''}`,
          g.jenisPerubahan,
          `${g.nomorSk || '-'}${g.keterangan ? `\n${g.keterangan}` : ''}`,
        ]),
        styles: { fontSize: 7.8, cellPadding: 2.2 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      drawEmptyNote('Belum ada history grade yang dicatat.');
    }
  }

  if (config.includePelatihan) {
    drawSectionHeading(`History Pelatihan / Pembelajaran (${sortedTrainingsAll.length})`);
    if (sortedTrainings.length > 0) {
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Kode', 'Nama Judul & Jenis', 'UPDL / Penyelenggara', 'Periode & Selesai', 'Hadir / Nilai', 'Kelulusan / Sertifikat']],
        body: sortedTrainings.map((t) => [
          t.kodeJudul || '-',
          `${t.namaJudul}${t.jnspermintaandiklat ? `\n(${t.jnspermintaandiklat})` : ''}`,
          `${t.updl || '-'}${t.jnspenyelenggaraandiklat ? `\n${t.jnspenyelenggaraandiklat}` : ''}`,
          `${formatDateId(t.rTglMulai || t.tglPenyelesaian)}${t.rTglSelesai && t.rTglSelesai !== t.rTglMulai ? `\ns.d. ${formatDateId(t.rTglSelesai)}` : ''}`,
          `${t.kehadiran ? `Hadir: ${t.kehadiran}\n` : ''}${t.nilai || '-'}${t.gradeNilai ? ` (${t.gradeNilai})` : ''}`,
          `${t.kelulusan || t.statusRealisasi || '-'}${t.kodeSertifikat ? `\n${t.kodeSertifikat}` : ''}`,
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
      cursorY = (pdf as any).lastAutoTable.finalY + 6;
    } else {
      drawEmptyNote('Belum ada history pelatihan yang dicatat.');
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
      styles: { fontSize: 7.8, cellPadding: 2.2 },
      headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 251, 253] },
    });
    cursorY = (pdf as any).lastAutoTable.finalY + 6;
  }

  if (canViewEvaluations && config.includePenilaian) {
    drawSectionHeading(`History Penilaian Kinerja Semester (${sortedEvals.length})`);
    if (sortedEvals.length > 0) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(23, 59, 101);
      ensureSpace(8);
      pdf.text(
        `Ringkasan: ${evalSummary.count} Periode  |  Rata-rata: ${evalSummary.averageScore ?? '-'}  |  Tertinggi: ${evalSummary.highestScore ?? '-'}  |  Predikat Terakhir: ${evalSummary.latestRecord?.predikat || '-'}`,
        margin + 1,
        cursorY + 3
      );
      cursorY += 6.5;
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [['Tahun / Semester', 'Periode & Tgl', 'Nilai', 'Predikat / Grade', 'Status', 'Penilai & Catatan']],
        body: sortedEvals.map((ev) => [
          `${ev.tahunPenilaian} · ${ev.semester}`,
          `${ev.periodePenilaian || '-'}${ev.tanggalPenilaian ? `\n${formatDateId(ev.tanggalPenilaian)}` : ''}`,
          String(ev.nilaiPenilaian),
          `${ev.predikat}${ev.gradePenilaian ? `\nGrade: ${ev.gradePenilaian}` : ''}`,
          ev.statusPenilaian || '-',
          `${ev.pejabatPenilai || '-'}${ev.atasanPenilai ? `\nAtasan: ${ev.atasanPenilai}` : ''}${ev.catatan ? `\n${ev.catatan}` : ''}`,
        ]),
        styles: { fontSize: 7.7, cellPadding: 2.1 },
        headStyles: { fillColor: [23, 59, 101], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 251, 253] },
      });
    } else {
      drawEmptyNote('Belum ada history penilaian semester yang dicatat.');
    }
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
