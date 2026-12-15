import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { CsvEmployeeImportRow } from '../hooks/useEmployees';
import type { Employee } from '../types';

export const normalizeHeaderKey = (raw: string): string =>
  raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

export const HEADER_ALIAS_MAP: Record<string, keyof CsvEmployeeImportRow> = {
  nip: 'nip',
  nomorindukpegawai: 'nip',
  noinduk: 'nip',
  nippegawai: 'nip',
  nokps: 'noKPS',
  nomorkps: 'noKPS',
  kps: 'noKPS',
  nomorkartupegawaisehat: 'noKPS',
  kartupegawaisehat: 'noKPS',
  namalengkap: 'fullName',
  nama: 'fullName',
  namapegawai: 'fullName',
  fullname: 'fullName',
  jabatan: 'jabatanLengkap',
  jabatanlengkap: 'jabatanLengkap',
  namajabatan: 'jabatanLengkap',
  unitpelaksana: 'unitPelaksana',
  unitkerja: 'unitPelaksana',
  unit: 'unitPelaksana',
  up: 'unitPelaksana',
  subunit: 'subUnit',
  bidang: 'subUnit',
  bagian: 'subUnit',
  seksi: 'subUnit',
  status: 'status',
  statuspegawai: 'status',
  statuskepegawaian: 'status',
  perusahaan: 'perusahaan',
  company: 'perusahaan',
  afiliasi: 'perusahaan',
  persongrade: 'personGrade',
  pg: 'personGrade',
  positiongrade: 'positionGrade',
  posgrade: 'positionGrade',
  email: 'emailKorporat',
  emailkorporat: 'emailKorporat',
  emailperusahaan: 'emailKorporat',
  nomortelepon: 'noTelepon',
  notelepon: 'noTelepon',
  telepon: 'noTelepon',
  nohp: 'noTelepon',
  hp: 'noTelepon',
  whatsapp: 'noTelepon',
  nowa: 'noTelepon',
  alamatlengkap: 'alamatLengkap',
  alamat: 'alamatLengkap',
  alamatdomisili: 'alamatLengkap',
  jeniskelamin: 'jenisKelamin',
  gender: 'jenisKelamin',
  jk: 'jenisKelamin',
  kelamin: 'jenisKelamin',
  agama: 'agama',
  religion: 'agama',
  pendidikanterakhir: 'pendidikanTerakhir',
  pendidikan: 'pendidikanTerakhir',
  noktp: 'noKTP',
  nomorktp: 'noKTP',
  ktp: 'noKTP',
  nik: 'noKTP',
  nonpwp: 'noNPWP',
  nomornpwp: 'noNPWP',
  npwp: 'noNPWP',
  nobpjskesehatan: 'noBPJSKesehatan',
  bpjskesehatan: 'noBPJSKesehatan',
  bpjskes: 'noBPJSKesehatan',
  nobpjsketenagakerjaan: 'noBPJSKetenagakerjaan',
  bpjsketenagakerjaan: 'noBPJSKetenagakerjaan',
  bpjstk: 'noBPJSKetenagakerjaan',
  jamsostek: 'noBPJSKetenagakerjaan',
  tanggallahir: 'tanggalLahir',
  tgllahir: 'tanggalLahir',
  tanggalmasuk: 'tanggalMasuk',
  tglmasuk: 'tanggalMasuk',
  tanggalcalonpegawai: 'tanggalCalonPegawai',
  tglcapeg: 'tanggalCalonPegawai',
  tanggalcp: 'tanggalCalonPegawai',
  tglcp: 'tanggalCalonPegawai',
  tanggalmulaijabatan: 'tanggalMulaiJabatan',
  tglmulaijabatan: 'tanggalMulaiJabatan',
  tmtjabatan: 'tanggalMulaiJabatan',
  tanggalpengangkatan: 'tanggalPengangkatan',
  tglpengangkatan: 'tanggalPengangkatan',
  tmtpengangkatan: 'tanggalPengangkatan',
  tanggalpensiunnormal: 'tanggalPensiunNormal',
  tanggalpensiun: 'tanggalPensiunNormal',
  tglpensiun: 'tanggalPensiunNormal',
  tanggalberakhirbekerja: 'tanggalBerakhirBekerja',
  tglakhirkerja: 'tanggalBerakhirBekerja',
  tanggalakhirkerja: 'tanggalBerakhirBekerja',
  atasannama: 'atasanNama',
  atasanlangsung: 'atasanNama',
  namaatasan: 'atasanNama',
  atasan: 'atasanNama',
  atasanjabatan: 'atasanJabatan',
  jabatanatasan: 'atasanJabatan',
};

export const DATE_FIELDS = new Set<keyof CsvEmployeeImportRow>([
  'tanggalLahir',
  'tanggalMasuk',
  'tanggalCalonPegawai',
  'tanggalMulaiJabatan',
  'tanggalPengangkatan',
  'tanggalPensiunNormal',
  'tanggalBerakhirBekerja',
]);

export const normalizeSpreadsheetDate = (raw: unknown): string => {
  if (raw === null || raw === undefined) return '';

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1 && raw < 2958465) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const yyyy = String(parsed.y).padStart(4, '0');
      const mm = String(parsed.m).padStart(2, '0');
      const dd = String(parsed.d).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const yyyy = String(raw.getFullYear()).padStart(4, '0');
    const mm = String(raw.getMonth() + 1).padStart(2, '0');
    const dd = String(raw.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  const val = String(raw).trim();
  if (!val || val === '-') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;

  const ymdSlash = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(val);
  if (ymdSlash) {
    return `${ymdSlash[1]}-${ymdSlash[2].padStart(2, '0')}-${ymdSlash[3].padStart(2, '0')}`;
  }

  const dmy = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(val);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    let yyyy = dmy[3];
    if (yyyy.length === 2) {
      yyyy = Number(yyyy) > 50 ? `19${yyyy}` : `20${yyyy}`;
    }
    return `${yyyy}-${mm}-${dd}`;
  }

  return val;
};

const formatCellText = (rawVal: unknown, formattedVal?: unknown): string => {
  if (formattedVal !== undefined && formattedVal !== null && String(formattedVal).trim() !== '') {
    const f = String(formattedVal).trim();
    // Avoid using formatted string if Excel truncated long digits to ###
    if (!/^#+$/.test(f)) return f;
  }
  if (rawVal === undefined || rawVal === null) return '';
  if (typeof rawVal === 'number') {
    if (!Number.isFinite(rawVal)) return '';
    return Number.isInteger(rawVal) ? rawVal.toFixed(0) : String(rawVal);
  }
  return String(rawVal).trim();
};

export interface ParsedEmployeeSpreadsheetResult {
  rows: CsvEmployeeImportRow[];
  detectedHeaders: string[];
  sheetName?: string;
}

function buildMappedHeaders(rawFields: string[]) {
  const mappedHeaders: string[] = [];
  const fieldMap: Record<string, keyof CsvEmployeeImportRow> = {};

  rawFields.forEach((rawCol) => {
    const norm = normalizeHeaderKey(rawCol);
    const target = HEADER_ALIAS_MAP[norm];
    if (target && !Object.values(fieldMap).includes(target)) {
      fieldMap[rawCol] = target;
      mappedHeaders.push(`${rawCol} → ${target}`);
    } else if (target) {
      // Allow alias fallback if key doesn't collide
      fieldMap[rawCol] = target;
    }
  });

  return { mappedHeaders, fieldMap };
}

export async function parseEmployeeSpreadsheetFile(
  file: File
): Promise<ParsedEmployeeSpreadsheetResult> {
  const lowerName = file.name.toLowerCase();
  const isCsv =
    lowerName.endsWith('.csv') ||
    file.type === 'text/csv' ||
    file.type === 'application/csv';
  const isExcel =
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    file.type.includes('spreadsheetml') ||
    file.type.includes('ms-excel');

  if (!isCsv && !isExcel) {
    throw new Error('Format file harus berupa Excel (.xlsx / .xls) atau CSV (.csv).');
  }

  if (isCsv) {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, string>>(file, {
        header: true,
        skipEmptyLines: true,
        encoding: 'UTF-8',
        complete: (res) => {
          if (res.errors.length > 0 && res.data.length === 0) {
            reject(new Error(`Gagal membaca file CSV: ${res.errors[0].message}`));
            return;
          }

          const rawFields = res.meta.fields || [];
          const { mappedHeaders, fieldMap } = buildMappedHeaders(rawFields);

          if (!Object.values(fieldMap).includes('nip')) {
            reject(
              new Error(
                'Kolom "NIP" wajib ada pada header file untuk mencocokkan/menginput pegawai.'
              )
            );
            return;
          }

          const rows: CsvEmployeeImportRow[] = [];
          res.data.forEach((rawObj, idx) => {
            const entry: CsvEmployeeImportRow = {
              rowNumber: idx + 2,
              nip: '',
            };
            let hasAnyContent = false;

            Object.entries(fieldMap).forEach(([rawKey, targetKey]) => {
              if (targetKey === 'rowNumber') return;
              const rawVal = rawObj[rawKey] != null ? String(rawObj[rawKey]).trim() : '';
              if (!rawVal) return;
              hasAnyContent = true;
              (entry as any)[targetKey] = DATE_FIELDS.has(targetKey)
                ? normalizeSpreadsheetDate(rawVal)
                : rawVal;
            });

            if (hasAnyContent) {
              rows.push(entry);
            }
          });

          if (rows.length === 0) {
            reject(new Error('File CSV tidak memiliki baris data pegawai untuk diproses.'));
            return;
          }

          resolve({ rows, detectedHeaders: mappedHeaders });
        },
        error: (err) => {
          reject(new Error(`Error membaca file CSV: ${err.message}`));
        },
      });
    });
  }

  // Excel (.xlsx / .xls)
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }

  // Pick first sheet that has a recognizable NIP header, fallback to first sheet
  let chosenSheetName = workbook.SheetNames[0];
  for (const sheetName of workbook.SheetNames) {
    const wsCandidate = workbook.Sheets[sheetName];
    const headerMatrix = XLSX.utils.sheet_to_json<unknown[]>(wsCandidate, {
      header: 1,
      blankrows: false,
    });
    const firstRow = Array.isArray(headerMatrix[0]) ? headerMatrix[0] : [];
    const hasNipHeader = firstRow.some(
      (cell) => HEADER_ALIAS_MAP[normalizeHeaderKey(String(cell ?? ''))] === 'nip'
    );
    if (hasNipHeader) {
      chosenSheetName = sheetName;
      break;
    }
  }

  const worksheet = workbook.Sheets[chosenSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    raw: true,
    defval: '',
  });
  const formattedObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    raw: false,
    defval: '',
  });

  if (rawObjects.length === 0) {
    throw new Error(`Sheet "${chosenSheetName}" kosong atau tidak berisi baris data pegawai.`);
  }

  const rawFields = Array.from(
    new Set(rawObjects.flatMap((obj) => Object.keys(obj)))
  );
  const { mappedHeaders, fieldMap } = buildMappedHeaders(rawFields);

  if (!Object.values(fieldMap).includes('nip')) {
    throw new Error(
      `Kolom "NIP" wajib ada pada header sheet "${chosenSheetName}" untuk menginput pegawai.`
    );
  }

  const rows: CsvEmployeeImportRow[] = [];
  rawObjects.forEach((rawObj, idx) => {
    const fmtObj = formattedObjects[idx] || {};
    const entry: CsvEmployeeImportRow = {
      rowNumber: idx + 2,
      nip: '',
    };
    let hasAnyContent = false;

    Object.entries(fieldMap).forEach(([rawKey, targetKey]) => {
      if (targetKey === 'rowNumber') return;
      const rawVal = rawObj[rawKey];
      const fmtVal = fmtObj[rawKey];

      if (DATE_FIELDS.has(targetKey)) {
        const dateVal = normalizeSpreadsheetDate(rawVal !== '' ? rawVal : fmtVal);
        if (dateVal) {
          hasAnyContent = true;
          (entry as any)[targetKey] = dateVal;
        }
        return;
      }

      const strVal = formatCellText(rawVal, fmtVal);
      if (strVal) {
        hasAnyContent = true;
        (entry as any)[targetKey] = strVal;
      }
    });

    if (hasAnyContent) {
      rows.push(entry);
    }
  });

  if (rows.length === 0) {
    throw new Error(`Sheet "${chosenSheetName}" tidak memiliki baris data yang terisi.`);
  }

  return {
    rows,
    detectedHeaders: mappedHeaders,
    sheetName: chosenSheetName,
  };
}

export const FULL_EMPLOYEE_TEMPLATE_SAMPLE: Record<string, string>[] = [
  {
    NIP: '199205102018011002',
    'Nama Lengkap': 'Budi Santoso',
    'Jenis Kelamin': 'Laki-laki',
    Agama: 'Islam',
    'Tanggal Lahir': '1992-05-10',
    'Email Korporat': 'budi.santoso@plnnusantarapower.co.id',
    'Nomor Telepon': '081234567890',
    'Pendidikan Terakhir': 'S1 Teknik Elektro',
    'Alamat Lengkap': 'Jl. Ahmad Yani No. 10, Pontianak',
    'Jabatan Lengkap': 'Team Leader Pemeliharaan',
    'Unit Pelaksana': 'UP Kapuas',
    'Sub Unit': 'Bidang Pemeliharaan',
    'Person Grade': '12',
    'Position Grade': '11',
    'Status Pegawai': 'Pegawai Organik',
    Perusahaan: 'PT PLN Nusantara Power',
    'Tanggal Masuk': '2018-01-15',
    'Tanggal CP': '2018-07-01',
    'Tgl Mulai Jabatan': '2024-03-01',
    'Tanggal Pengangkatan': '2019-01-15',
    'Tanggal Pensiun Normal': '2048-05-10',
    'Nomor KTP': '6171011005920001',
    'Nomor NPWP': '123456789012345',
    'BPJS Kesehatan': '0001234567890',
    'BPJS Ketenagakerjaan': '18001234567',
    'Nomor KPS': 'KPS-2026-0001',
    'Atasan Langsung': '',
    'Jabatan Atasan': '',
  },
];

export function downloadCsvRows(rows: Record<string, string>[], downloadName: string) {
  const csv = Papa.unparse(rows);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', downloadName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadExcelRows(
  rows: Record<string, string>[],
  downloadName: string,
  sheetName: string = 'Data Pegawai'
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  ws['!cols'] = headers.map((header) => {
    const maxLen = Math.max(
      header.length,
      ...rows.map((r) => String(r[header] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 4, 14), 36) };
  });

  // Format text-sensitive identifier cells (NIP, KTP, NPWP, BPJS, Phone) as text
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let R = range.s.r; R <= range.e.r; ++R) {
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (cell && typeof cell.v === 'string') {
        cell.t = 's';
        cell.z = '@';
      }
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, downloadName);
}

export function buildMissingKpsRows(employees: Employee[]): Record<string, string>[] {
  const missing = employees.filter((e) => !e.noKPS || !e.noKPS.trim());
  const source = missing.length > 0 ? missing : employees;
  if (source.length === 0) {
    return [
      {
        NIP: '199001012015011001',
        'Nama Lengkap': 'Contoh Pegawai PLN NP',
        'Unit Pelaksana': 'UP Kapuas',
        'Nomor KPS': 'KPS-00012345',
      },
    ];
  }
  return source.map((e) => ({
    NIP: e.nip || '',
    'Nama Lengkap': e.fullName || '',
    'Unit Pelaksana': e.unitPelaksana || 'UP Kapuas',
    'Nomor KPS': e.noKPS || '',
  }));
}

export interface CompleteEmployeeExportExtra {
  educations?: Array<{
    employeeId: string;
    jenjang?: string;
    jurusan?: string;
    institusi?: string;
    tahunLulus?: string | number;
  }>;
  trainings?: Array<{
    employeeId: string;
    namaPelatihan?: string;
    penyelenggara?: string;
    tanggalMulai?: string;
    tanggalSelesai?: string;
    nomorSertifikat?: string;
  }>;
  positions?: Array<{
    employeeId: string;
    jabatan?: string;
    unitKerja?: string;
    bidang?: string;
    tmtMulai?: string;
    tmtSelesai?: string;
    nomorSk?: string;
  }>;
  grades?: Array<{
    employeeId: string;
    gradeBaru?: string;
    grade?: string;
    tmtGrade?: string;
    nomorSk?: string;
  }>;
}

function appendFormattedSheet(
  wb: XLSX.WorkBook,
  rows: Record<string, string | number>[],
  sheetName: string,
  textKeys: Set<string> = new Set([
    'NIP',
    'Nomor KTP',
    'Nomor NPWP',
    'BPJS Kesehatan',
    'BPJS Ketenagakerjaan',
    'Nomor KPS',
    'Nomor Telepon',
    'Person Grade',
    'Position Grade',
    'No',
  ])
) {
  const safeRows = rows.length > 0 ? rows : [{ Keterangan: 'Tidak ada data' }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  const headers = Object.keys(safeRows[0]);
  ws['!cols'] = headers.map((header) => {
    const maxLen = Math.max(
      header.length,
      ...safeRows.map((r) => String(r[header] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 48) };
  });

  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let R = range.s.r; R <= range.e.r; ++R) {
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      const header = headers[C];
      if (cell && typeof cell.v === 'string' && (R === 0 || textKeys.has(header))) {
        cell.t = 's';
        cell.z = '@';
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
}

export interface CompleteEmployeeExportHelpers {
  resolveLifecycleStatus: (emp: Employee) => string;
  resolveBidang: (emp: Employee) => string;
  calculateAge: (birthDate: string) => number;
  calculateTenure: (appointmentDate: string) => string;
  formatDate: (dateVal?: string | null) => string;
  analyzeGradeAlignment: (
    personGrade?: string | null,
    positionGrade?: string | null
  ) => {
    category: string;
    personGradeRaw: string;
    positionGradeRaw: string;
    diff: number | null;
    shortLabel: string;
    detailLabel: string;
  };
  analyzeTenureAlarm: (tanggalMulaiJabatan?: string | null) => {
    formattedTenure: string;
    isOverThreeYears: boolean;
    shortLabel: string;
    recommendation: string;
    years: number;
    months: number;
  };
}

export function downloadCompleteEmployeeWorkbook(
  allEmployees: Employee[],
  helpers: CompleteEmployeeExportHelpers,
  extra?: CompleteEmployeeExportExtra,
  downloadName?: string
) {
  const sortedEmployees = [...allEmployees].sort((a, b) => {
    const unitDiff = (a.unitPelaksana || '').localeCompare(b.unitPelaksana || '');
    if (unitDiff !== 0) return unitDiff;
    return (a.fullName || '').localeCompare(b.fullName || '');
  });

  const empById = new Map<string, Employee>();
  sortedEmployees.forEach((e) => {
    if (e.id) empById.set(e.id, e);
  });

  const mainRows: Record<string, string | number>[] = sortedEmployees.map((e, index) => {
    const lifecycle = helpers.resolveLifecycleStatus(e);
    const bidangResolved = helpers.resolveBidang(e);
    const gradeInfo = helpers.analyzeGradeAlignment(e.personGrade, e.positionGrade);
    const tenureAlarm = helpers.analyzeTenureAlarm(e.tanggalMulaiJabatan);
    const ageVal = e.tanggalLahir ? helpers.calculateAge(e.tanggalLahir) : 0;

    const familySummary = (e.familyMembers || [])
      .map(
        (f) =>
          `${f.nama} (${f.hubunganKeluarga}, ${f.jenisKelamin}, Lahir ${f.tanggalLahir || '-'}, ${f.jaminanKesehatan}${f.noKPS ? `, KPS: ${f.noKPS}` : ''})`
      )
      .join('; ');

    const historyTrainings = (extra?.trainings || []).filter((t) => t.employeeId === e.id);
    const mergedTrainingCount = Math.max(e.trainings?.length || 0, historyTrainings.length);
    const trainingSummary =
      historyTrainings.length > 0
        ? historyTrainings
            .map((t) => `${t.namaPelatihan || '-'} (${t.tanggalMulai || '-'})`)
            .join('; ')
        : (e.trainings || [])
            .map((t) => `${t.namaPelatihan || '-'} (${t.tanggalPelaksanaan || '-'})`)
            .join('; ');

    const certSummary = (e.certifications || [])
      .map(
        (c) =>
          `${c.namaSertifikasi || '-'} (Tgl: ${c.tanggalPelaksanaan || '-'}, Berlaku: ${c.masaBerlaku || '-'})`
      )
      .join('; ');

    const eduList = (extra?.educations || []).filter((ed) => ed.employeeId === e.id);
    const eduSummary = eduList
      .map((ed) => `${ed.jenjang || ''} ${ed.jurusan || ''} - ${ed.institusi || ''} (${ed.tahunLulus || '-'})`.trim())
      .join('; ');

    return {
      No: String(index + 1),
      NIP: e.nip || '-',
      'Nama Lengkap': e.fullName || '-',
      'Jenis Kelamin': e.jenisKelamin || '-',
      Agama: e.agama || '-',
      'Tanggal Lahir': e.tanggalLahir || '-',
      'Tanggal Lahir (Format)': helpers.formatDate(e.tanggalLahir),
      'Usia (Tahun)': ageVal || 0,
      'Email Korporat': e.emailKorporat || '-',
      'Nomor Telepon': e.noTelepon || '-',
      'Pendidikan Terakhir': e.pendidikanTerakhir || '-',
      'Riwayat Pendidikan (History)': eduSummary || '-',
      'Alamat Lengkap': e.alamatLengkap || '-',
      'Unit Pelaksana': e.unitPelaksana || '-',
      'Sub Unit': e.subUnit || '-',
      Bidang: bidangResolved || '-',
      'Jabatan Lengkap': e.jabatanLengkap || '-',
      'Atasan Langsung': e.atasanNama || '-',
      'Jabatan Atasan': e.atasanJabatan || '-',
      'Person Grade': e.personGrade || '-',
      'Position Grade': e.positionGrade || '-',
      'Kesesuaian Grade': gradeInfo.shortLabel,
      'Selisih Level Grade': gradeInfo.diff === null ? '-' : String(gradeInfo.diff),
      'Keterangan Kesesuaian Grade': gradeInfo.detailLabel,
      'Status Pegawai': e.status || '-',
      'Status Penempatan': lifecycle,
      Perusahaan: e.perusahaan || '-',
      'Entitas Eksternal': e.externalEntity || '-',
      'Tanggal Masuk': e.tanggalMasuk || '-',
      'Tanggal CP': e.tanggalCalonPegawai || '-',
      'Tanggal Pengangkatan': e.tanggalPengangkatan || '-',
      'Masa Kerja': helpers.calculateTenure(e.tanggalPengangkatan),
      'Tgl Mulai Jabatan': e.tanggalMulaiJabatan || '-',
      'Masa Jabatan': tenureAlarm.formattedTenure !== '-' ? tenureAlarm.formattedTenure : (e.masaJabatan || '-'),
      'Status Alarm Masa Jabatan (> 3 Thn)': tenureAlarm.shortLabel,
      'Rekomendasi Evaluasi Jabatan': tenureAlarm.recommendation,
      'Tanggal Pensiun Normal': e.tanggalPensiunNormal || '-',
      'Tanggal Berakhir Bekerja': e.tanggalBerakhirBekerja || '-',
      'Nomor KTP': e.noKTP || '-',
      'Nomor NPWP': e.noNPWP || '-',
      'BPJS Kesehatan': e.noBPJSKesehatan || '-',
      'BPJS Ketenagakerjaan': e.noBPJSKetenagakerjaan || '-',
      'Nomor KPS': e.noKPS || '-',
      'Nomor SK Mutasi Terakhir': e.lastMutationSkNumber || '-',
      'Tanggal Mutasi Terakhir': e.lastMutationDate || '-',
      'Jumlah Anggota Keluarga': e.familyMembers?.length || 0,
      'Daftar Anggota Keluarga': familySummary || '-',
      'Jumlah Pelatihan': mergedTrainingCount,
      'Daftar Pelatihan': trainingSummary || '-',
      'Jumlah Sertifikasi': e.certifications?.length || 0,
      'Daftar Sertifikasi': certSummary || '-',
      'Jumlah Dokumen Terpindai': e.scannedDocuments?.length || 0,
      'URL Foto': e.photoUrl || '-',
      'URL Dossier': e.dossierUrl || '-',
    };
  });

  // Sheet 2: Kesesuaian Person Grade vs Position Grade
  const gradeRows: Record<string, string | number>[] = sortedEmployees.map((e, idx) => {
    const g = helpers.analyzeGradeAlignment(e.personGrade, e.positionGrade);
    return {
      No: String(idx + 1),
      NIP: e.nip || '-',
      'Nama Lengkap': e.fullName || '-',
      'Unit Pelaksana': e.unitPelaksana || '-',
      Bidang: helpers.resolveBidang(e),
      'Jabatan Lengkap': e.jabatanLengkap || '-',
      'Person Grade': g.personGradeRaw,
      'Position Grade': g.positionGradeRaw,
      'Kategori Kesesuaian': g.shortLabel,
      'Selisih Level': g.diff === null ? '-' : String(g.diff),
      'Analisis Detail': g.detailLabel,
    };
  });

  // Sheet 3: Alarm Masa Jabatan > 3 Tahun
  const alarmRows: Record<string, string | number>[] = sortedEmployees
    .map((e) => ({
      emp: e,
      tenure: helpers.analyzeTenureAlarm(e.tanggalMulaiJabatan),
      grade: helpers.analyzeGradeAlignment(e.personGrade, e.positionGrade),
    }))
    .filter((item) => item.tenure.isOverThreeYears)
    .sort((a, b) => b.tenure.years * 12 + b.tenure.months - (a.tenure.years * 12 + a.tenure.months))
    .map((item, idx) => ({
      No: String(idx + 1),
      NIP: item.emp.nip || '-',
      'Nama Lengkap': item.emp.fullName || '-',
      'Unit Pelaksana': item.emp.unitPelaksana || '-',
      Bidang: helpers.resolveBidang(item.emp),
      'Jabatan Lengkap': item.emp.jabatanLengkap || '-',
      'Tgl Mulai Jabatan': item.emp.tanggalMulaiJabatan || '-',
      'Masa Jabatan': item.tenure.formattedTenure,
      'Person Grade': item.emp.personGrade || '-',
      'Position Grade': item.emp.positionGrade || '-',
      'Kesesuaian Grade': item.grade.shortLabel,
      'Status Alarm': 'MELEWATI BATAS 3 TAHUN',
      'Saran Tindak Lanjut': item.tenure.recommendation,
    }));

  // Sheet 4: Data Keluarga
  const familyRows: Record<string, string | number>[] = [];
  sortedEmployees.forEach((e) => {
    (e.familyMembers || []).forEach((f) => {
      familyRows.push({
        'NIP Pegawai': e.nip || '-',
        'Nama Pegawai': e.fullName || '-',
        'Unit Pelaksana': e.unitPelaksana || '-',
        'Nama Anggota Keluarga': f.nama || '-',
        'Hubungan Keluarga': f.hubunganKeluarga || '-',
        'Jenis Kelamin': f.jenisKelamin || '-',
        'Tanggal Lahir': f.tanggalLahir || '-',
        'Jaminan Kesehatan': f.jaminanKesehatan || '-',
        'Nomor KPS': f.noKPS || '-',
      });
    });
  });

  // Sheet 5: Pelatihan & Sertifikasi
  const trainingCertRows: Record<string, string | number>[] = [];
  sortedEmployees.forEach((e) => {
    (e.trainings || []).forEach((t) => {
      trainingCertRows.push({
        NIP: e.nip || '-',
        'Nama Pegawai': e.fullName || '-',
        'Unit Pelaksana': e.unitPelaksana || '-',
        Jenis: 'Pelatihan (Profil)',
        'Nama Kegiatan / Sertifikasi': t.namaPelatihan || '-',
        'Tanggal Pelaksanaan': t.tanggalPelaksanaan || '-',
        'Masa Berlaku / Keterangan': '-',
      });
    });
    (e.certifications || []).forEach((c) => {
      trainingCertRows.push({
        NIP: e.nip || '-',
        'Nama Pegawai': e.fullName || '-',
        'Unit Pelaksana': e.unitPelaksana || '-',
        Jenis: 'Sertifikasi',
        'Nama Kegiatan / Sertifikasi': c.namaSertifikasi || '-',
        'Tanggal Pelaksanaan': c.tanggalPelaksanaan || '-',
        'Masa Berlaku / Keterangan': c.masaBerlaku || '-',
      });
    });
  });
  (extra?.trainings || []).forEach((t) => {
    const emp = empById.get(t.employeeId);
    trainingCertRows.push({
      NIP: emp?.nip || '-',
      'Nama Pegawai': emp?.fullName || '-',
      'Unit Pelaksana': emp?.unitPelaksana || '-',
      Jenis: 'Pelatihan (History)',
      'Nama Kegiatan / Sertifikasi': t.namaPelatihan || '-',
      'Tanggal Pelaksanaan': t.tanggalMulai || t.tanggalSelesai || '-',
      'Masa Berlaku / Keterangan': [t.penyelenggara, t.nomorSertifikat].filter(Boolean).join(' · ') || '-',
    });
  });

  const wb = XLSX.utils.book_new();
  appendFormattedSheet(wb, mainRows, 'Data Pegawai Lengkap');
  appendFormattedSheet(wb, gradeRows, 'Kesesuaian Grade');
  appendFormattedSheet(wb, alarmRows, 'Alarm Jabatan (>3 Thn)');
  appendFormattedSheet(
    wb,
    familyRows,
    'Data Keluarga',
    new Set(['NIP Pegawai', 'Nomor KPS'])
  );
  appendFormattedSheet(wb, trainingCertRows, 'Pelatihan & Sertifikasi');

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, downloadName || `Data_Pegawai_Lengkap_PLN_NP_Kapuas_${dateStamp}.xlsx`);
}

