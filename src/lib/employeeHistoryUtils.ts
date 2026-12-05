import {
  EDUCATION_LEVEL_RANK,
} from '../data/employeeHistoryConstants';
import { mapUnitPelaksanaToSppdUnit } from '../data/sppdConstants';
import {
  Employee,
  EmployeeEducationHistory,
  EmployeeEvaluationHistory,
  EmployeeGradeHistory,
  EmployeePositionHistory,
  EmployeeTrainingHistory,
} from '../types';

const ID_MONTHS: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  agt: 8,
  aug: 8,
  september: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
  dec: 12,
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

const isValidYmd = (y: number, m: number, d: number): boolean => {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/**
 * Parses string/number/Date inputs into canonical YYYY-MM-DD or returns null if invalid.
 */
export const normalizeDateValue = (raw: unknown): string | null => {
  if (raw === null || raw === undefined) return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getFullYear()}-${pad2(raw.getMonth() + 1)}-${pad2(raw.getDate())}`;
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000 && raw < 100000) {
    // Excel serial date (epoch 1899-12-30)
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
    }
  }

  const text = String(raw).trim();
  if (!text || text === '-' || text.toLowerCase() === 'null' || text.toLowerCase() === 'n/a') {
    return null;
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    return isValidYmd(y, m, d) ? `${y}-${pad2(m)}-${pad2(d)}` : null;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyMatch = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:\s.*)?$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    let y = Number(dmyMatch[3]);
    if (y < 100) y += y >= 50 ? 1900 : 2000;

    // Prefer DD/MM/YYYY (Indonesian standard); swap only if first <= 12 and second > 12
    let d = first;
    let m = second;
    if (m > 12 && d <= 12) {
      d = second;
      m = first;
    }
    return isValidYmd(y, m, d) ? `${y}-${pad2(m)}-${pad2(d)}` : null;
  }

  // "12 Januari 2024" or "12-Jan-2024"
  const namedMatch = text.match(/^(\d{1,2})[\s-]+([a-zA-Z]+)[\s-]+(\d{2,4})$/);
  if (namedMatch) {
    const d = Number(namedMatch[1]);
    const m = ID_MONTHS[namedMatch[2].toLowerCase()];
    let y = Number(namedMatch[3]);
    if (y < 100) y += y >= 50 ? 1900 : 2000;
    if (m && isValidYmd(y, m, d)) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  return null;
};

export const formatDateId = (raw?: string | null): string => {
  if (!raw) return '-';
  const normalized = normalizeDateValue(raw) || raw;
  const m = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return raw;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthIdx = Number(m[2]) - 1;
  return `${Number(m[3])} ${months[monthIdx] || m[2]} ${m[1]}`;
};

export const extractYearFromDate = (raw?: string | null): string => {
  if (!raw) return '';
  const norm = normalizeDateValue(raw);
  if (norm) return norm.slice(0, 4);
  const yearMatch = String(raw).match(/\b(19\d{2}|20\d{2})\b/);
  return yearMatch ? yearMatch[1] : '';
};

export const toSortableEpoch = (raw?: string | null, fallback = 0): number => {
  if (!raw) return fallback;
  const norm = normalizeDateValue(raw);
  if (norm) {
    const ms = Date.parse(`${norm}T00:00:00Z`);
    return Number.isNaN(ms) ? fallback : ms;
  }
  const yr = extractYearFromDate(raw);
  if (yr) return Date.parse(`${yr}-01-01T00:00:00Z`);
  return fallback;
};

export const normalizeTextKey = (val?: string | null): string =>
  (val || '').trim().toLowerCase().replace(/\s+/g, ' ');

export const buildTrainingDedupeKey = (
  nip: string,
  kodeJudul?: string | null,
  namaJudul?: string | null,
  rTglMulai?: string | null,
  tglPenyelesaian?: string | null
): string => {
  const cleanNip = (nip || '').trim().toUpperCase();
  const cleanCode = normalizeTextKey(kodeJudul);
  const cleanTitle = normalizeTextKey(namaJudul);
  const cleanDate =
    normalizeDateValue(rTglMulai) ||
    normalizeDateValue(tglPenyelesaian) ||
    normalizeTextKey(rTglMulai || tglPenyelesaian);
  return `${cleanNip}|${cleanCode}|${cleanTitle}|${cleanDate}`.slice(0, 480);
};

export const isTrainingPassed = (kelulusan?: string | null, statusRealisasi?: string | null): boolean => {
  const k = (kelulusan || '').trim().toLowerCase();
  const s = (statusRealisasi || '').trim().toLowerCase();
  if (k.includes('tidak') || k.includes('gagal') || k.includes('belum')) return false;
  if (k.includes('lulus') || k.includes('pass') || k.includes('kompeten') || k === 'ya') return true;
  if (s.includes('lulus') || s.includes('selesai')) return k === '' || k.includes('lulus');
  return false;
};

export const hasTrainingCertificate = (training: EmployeeTrainingHistory): boolean =>
  Boolean(
    (training.kodeSertifikat && training.kodeSertifikat.trim() !== '' && training.kodeSertifikat.trim() !== '-') ||
      (training.attachmentUrl && training.attachmentUrl.trim() !== '')
  );

export const sortEducationsChronological = (
  records: EmployeeEducationHistory[]
): EmployeeEducationHistory[] => {
  return [...records].sort((a, b) => {
    const startA = Number(extractYearFromDate(a.tahunMasuk)) || 0;
    const startB = Number(extractYearFromDate(b.tahunMasuk)) || 0;
    if (startA !== startB) return startA - startB;
    const rankA = EDUCATION_LEVEL_RANK[a.jenjangPendidikan] ?? 0;
    const rankB = EDUCATION_LEVEL_RANK[b.jenjangPendidikan] ?? 0;
    if (rankA !== rankB) return rankA - rankB;
    const endA = Number(extractYearFromDate(a.tahunLulus)) || 9999;
    const endB = Number(extractYearFromDate(b.tahunLulus)) || 9999;
    return endA - endB;
  });
};

export const getHighestEducationRecord = (
  records: EmployeeEducationHistory[]
): EmployeeEducationHistory | null => {
  if (records.length === 0) return null;
  const completed = records.filter((r) => (r.statusPendidikan || 'Lulus') === 'Lulus');
  const pool = completed.length > 0 ? completed : records;
  return [...pool].sort((a, b) => {
    const rankA = EDUCATION_LEVEL_RANK[a.jenjangPendidikan] ?? 0;
    const rankB = EDUCATION_LEVEL_RANK[b.jenjangPendidikan] ?? 0;
    if (rankA !== rankB) return rankB - rankA;
    const gradA = Number(extractYearFromDate(a.tahunLulus || a.tahunMasuk)) || 0;
    const gradB = Number(extractYearFromDate(b.tahunLulus || b.tahunMasuk)) || 0;
    return gradB - gradA;
  })[0];
};

export const sortTrainingsDesc = (
  records: EmployeeTrainingHistory[]
): EmployeeTrainingHistory[] => {
  return [...records].sort((a, b) => {
    const dateA = toSortableEpoch(a.tglPenyelesaian || a.rTglSelesai || a.rTglMulai, 0);
    const dateB = toSortableEpoch(b.tglPenyelesaian || b.rTglSelesai || b.rTglMulai, 0);
    if (dateA !== dateB) return dateB - dateA;
    return (a.namaJudul || '').localeCompare(b.namaJudul || '');
  });
};

export const groupTrainingsByYear = (
  records: EmployeeTrainingHistory[]
): { year: string; items: EmployeeTrainingHistory[] }[] => {
  const sorted = sortTrainingsDesc(records);
  const map = new Map<string, EmployeeTrainingHistory[]>();
  sorted.forEach((item) => {
    const yr =
      extractYearFromDate(item.tglPenyelesaian) ||
      extractYearFromDate(item.rTglMulai) ||
      extractYearFromDate(item.rTglSelesai) ||
      'Lainnya';
    const arr = map.get(yr) || [];
    arr.push(item);
    map.set(yr, arr);
  });
  return Array.from(map.entries())
    .sort((a, b) => {
      if (a[0] === 'Lainnya') return 1;
      if (b[0] === 'Lainnya') return -1;
      return Number(b[0]) - Number(a[0]);
    })
    .map(([year, items]) => ({ year, items }));
};

export const sortEvaluationsChronological = (
  records: EmployeeEvaluationHistory[],
  direction: 'asc' | 'desc' = 'asc'
): EmployeeEvaluationHistory[] => {
  return [...records].sort((a, b) => {
    const semA = a.semester === 'Semester 2' ? 2 : 1;
    const semB = b.semester === 'Semester 2' ? 2 : 1;
    const keyA = (Number(a.tahunPenilaian) || 0) * 10 + semA;
    const keyB = (Number(b.tahunPenilaian) || 0) * 10 + semB;
    return direction === 'asc' ? keyA - keyB : keyB - keyA;
  });
};

export const computeEvaluationSummary = (records: EmployeeEvaluationHistory[]) => {
  if (records.length === 0) {
    return {
      count: 0,
      averageScore: null as number | null,
      highestScore: null as number | null,
      lowestScore: null as number | null,
      latestRecord: null as EmployeeEvaluationHistory | null,
      predikatCounts: [] as { predikat: string; count: number }[],
    };
  }
  const scores = records.map((r) => Number(r.nilaiPenilaian)).filter((n) => Number.isFinite(n));
  const avg = scores.length > 0 ? Number((scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(2)) : null;
  const highestScore = scores.length > 0 ? Math.max(...scores) : null;
  const lowestScore = scores.length > 0 ? Math.min(...scores) : null;
  const desc = sortEvaluationsChronological(records, 'desc');
  const predMap = new Map<string, number>();
  records.forEach((r) => {
    const key = (r.predikat || 'Lainnya').trim();
    predMap.set(key, (predMap.get(key) || 0) + 1);
  });
  return {
    count: records.length,
    averageScore: avg,
    highestScore,
    lowestScore,
    latestRecord: desc[0] || null,
    predikatCounts: Array.from(predMap.entries()).map(([predikat, count]) => ({ predikat, count })),
  };
};

export const sortPositionsDesc = (
  records: EmployeePositionHistory[]
): EmployeePositionHistory[] => {
  return [...records].sort((a, b) => {
    const activeA = a.isActivePosition || !a.tanggalSelesai ? 1 : 0;
    const activeB = b.isActivePosition || !b.tanggalSelesai ? 1 : 0;
    if (activeA !== activeB) return activeB - activeA;
    const startA = toSortableEpoch(a.tanggalMulai, 0);
    const startB = toSortableEpoch(b.tanggalMulai, 0);
    return startB - startA;
  });
};

export const getActivePositionRecord = (
  records: EmployeePositionHistory[]
): EmployeePositionHistory | null => {
  if (records.length === 0) return null;
  return sortPositionsDesc(records)[0];
};

export const sortGradesDesc = (records: EmployeeGradeHistory[]): EmployeeGradeHistory[] => {
  return [...records].sort((a, b) => {
    const currA = a.isCurrentGrade ? 1 : 0;
    const currB = b.isCurrentGrade ? 1 : 0;
    if (currA !== currB) return currB - currA;
    const effA = toSortableEpoch(a.tanggalEfektif || a.tanggalPerubahan, 0);
    const effB = toSortableEpoch(b.tanggalEfektif || b.tanggalPerubahan, 0);
    return effB - effA;
  });
};

export const getCurrentGradeRecord = (
  records: EmployeeGradeHistory[]
): EmployeeGradeHistory | null => {
  if (records.length === 0) return null;
  return sortGradesDesc(records)[0];
};

/**
 * Synthesizes a concise, factual Profil Profesional strictly from recorded SIMAP data.
 * Never fabricates unrecorded claims, achievements, or years.
 */
export const buildProfessionalProfileSummary = (params: {
  employee: Employee;
  educations: EmployeeEducationHistory[];
  trainings: EmployeeTrainingHistory[];
  positions: EmployeePositionHistory[];
  grades: EmployeeGradeHistory[];
}): string => {
  const { employee, educations, trainings, positions, grades } = params;
  const parts: string[] = [];

  const jabatan = employee.jabatanLengkap?.trim() || 'Pegawai';
  const unit = employee.unitPelaksana?.trim() || 'PT PLN Nusantara Power UP Kapuas';
  const statusPeg = employee.status || 'Pegawai';
  parts.push(
    `${employee.fullName} (NIP: ${employee.nip}) adalah ${statusPeg} PT PLN Nusantara Power yang saat ini mengemban amanah sebagai ${jabatan} di ${unit}${employee.subUnit ? ` (${employee.subUnit})` : ''}.`
  );

  const highestEdu = getHighestEducationRecord(educations);
  if (highestEdu) {
    parts.push(
      `Memiliki latar belakang pendidikan terakhir ${highestEdu.jenjangPendidikan}${highestEdu.jurusan ? ` Program Studi ${highestEdu.jurusan}` : ''} di ${highestEdu.namaInstitusi}${highestEdu.tahunLulus ? ` (lulus tahun ${highestEdu.tahunLulus})` : ''}.`
    );
  } else if (employee.pendidikanTerakhir) {
    parts.push(`Memiliki kualifikasi pendidikan terakhir tingkat ${employee.pendidikanTerakhir}.`);
  }

  const passedTrainings = trainings.filter((t) => isTrainingPassed(t.kelulusan, t.statusRealisasi));
  const certCount = trainings.filter(hasTrainingCertificate).length + (employee.certifications?.length || 0);
  if (trainings.length > 0) {
    parts.push(
      `Tercatat telah mengikuti ${trainings.length} program pembelajaran/diklat${passedTrainings.length > 0 ? ` dengan ${passedTrainings.length} kelulusan tercatat` : ''}${certCount > 0 ? ` serta memiliki ${certCount} dokumen sertifikasi/sertifikat pelatihan` : ''}.`
    );
  } else if ((employee.certifications?.length || 0) > 0) {
    parts.push(`Memiliki ${employee.certifications?.length} sertifikasi kompetensi yang tercatat pada sistem SIMAP.`);
  }

  const sortedPositions = sortPositionsDesc(positions);
  if (sortedPositions.length > 0) {
    parts.push(
      `Rekam jejak penugasan mencatat ${sortedPositions.length} riwayat jabatan di lingkungan unit pembangkitan dan korporat.`
    );
  }

  const latestGrade = getCurrentGradeRecord(grades);
  const activeGrade = latestGrade?.gradeBaru || latestGrade?.grade || employee.personGrade;
  if (activeGrade && activeGrade !== '-') {
    parts.push(`Saat ini berada pada klasifikasi Person Grade ${activeGrade}.`);
  }

  return parts.join(' ');
};

export interface HistoryDashboardFilters {
  unitKerja: string;
  bidang: string;
  jabatan: string;
  grade: string;
  tahun: string;
  employeeId: string;
}

export const computeHistoryDashboardAnalytics = (params: {
  employees: Employee[];
  educations: EmployeeEducationHistory[];
  trainings: EmployeeTrainingHistory[];
  evaluations: EmployeeEvaluationHistory[];
  positions: EmployeePositionHistory[];
  grades: EmployeeGradeHistory[];
  canViewEvaluations: boolean;
  filters: HistoryDashboardFilters;
}) => {
  const { employees, educations, trainings, evaluations, positions, grades, canViewEvaluations, filters } = params;

  const filteredEmployees = employees.filter((emp) => {
    if (filters.unitKerja !== 'ALL') {
      const canonical = mapUnitPelaksanaToSppdUnit(emp.unitPelaksana);
      if (canonical !== filters.unitKerja && emp.unitPelaksana !== filters.unitKerja) return false;
    }
    if (filters.bidang !== 'ALL') {
      if ((emp.bidang || emp.subUnit || '').trim() !== filters.bidang) return false;
    }
    if (filters.jabatan !== 'ALL') {
      if ((emp.jabatanLengkap || '').trim() !== filters.jabatan) return false;
    }
    if (filters.grade !== 'ALL') {
      const g = (emp.personGrade || emp.positionGrade || '').trim();
      if (g !== filters.grade) return false;
    }
    if (filters.employeeId !== 'ALL' && emp.id !== filters.employeeId) {
      return false;
    }
    return true;
  });

  const allowedEmpIds = new Set(filteredEmployees.map((e) => e.id).filter(Boolean) as string[]);
  const empById = new Map<string, Employee>();
  filteredEmployees.forEach((e) => {
    if (e.id) empById.set(e.id, e);
  });

  const matchYear = (dateOrYear: string | number | null | undefined): boolean => {
    if (filters.tahun === 'ALL') return true;
    const yr = typeof dateOrYear === 'number' ? String(dateOrYear) : extractYearFromDate(dateOrYear);
    return yr === filters.tahun;
  };

  const fEducations = educations.filter(
    (r) => allowedEmpIds.has(r.employeeId) && (filters.tahun === 'ALL' || matchYear(r.tahunLulus || r.tahunMasuk))
  );
  const fTrainings = trainings.filter(
    (r) => allowedEmpIds.has(r.employeeId) && (filters.tahun === 'ALL' || matchYear(r.tglPenyelesaian || r.rTglMulai || r.rTglSelesai))
  );
  const fEvaluations = canViewEvaluations
    ? evaluations.filter((r) => allowedEmpIds.has(r.employeeId) && (filters.tahun === 'ALL' || String(r.tahunPenilaian) === filters.tahun))
    : [];
  const fPositions = positions.filter(
    (r) => allowedEmpIds.has(r.employeeId) && (filters.tahun === 'ALL' || matchYear(r.tanggalMulai))
  );
  const fGrades = grades.filter(
    (r) => allowedEmpIds.has(r.employeeId) && (filters.tahun === 'ALL' || matchYear(r.tanggalEfektif || r.tanggalPerubahan))
  );

  const uniqueCertCodes = new Set<string>();
  let totalCertificates = 0;
  fTrainings.forEach((t) => {
    if (hasTrainingCertificate(t)) {
      const code = (t.kodeSertifikat || '').trim();
      if (code && code !== '-') {
        uniqueCertCodes.add(`${t.nip}:${code}`);
      }
      totalCertificates += 1;
    }
  });
  filteredEmployees.forEach((emp) => {
    totalCertificates += emp.certifications?.length || 0;
  });

  // Pegawai dengan pelatihan terbanyak
  const trainingCountByEmp = new Map<string, { employeeId: string; nip: string; nama: string; unit: string; count: number; lulusCount: number }>();
  fTrainings.forEach((t) => {
    const emp = empById.get(t.employeeId);
    const cur = trainingCountByEmp.get(t.employeeId) || {
      employeeId: t.employeeId,
      nip: emp?.nip || t.nip,
      nama: emp?.fullName || t.nama,
      unit: emp?.unitPelaksana || t.unitLevel1 || '-',
      count: 0,
      lulusCount: 0,
    };
    cur.count += 1;
    if (isTrainingPassed(t.kelulusan, t.statusRealisasi)) cur.lulusCount += 1;
    trainingCountByEmp.set(t.employeeId, cur);
  });
  const topTrainedEmployees = Array.from(trainingCountByEmp.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Pegawai dengan pendidikan tertinggi + distribusi jenjang
  const eduLevelDistMap = new Map<string, number>();
  const highestEduEmployees: {
    employeeId: string;
    nip: string;
    nama: string;
    unit: string;
    jenjang: string;
    institusi: string;
    rank: number;
  }[] = [];

  filteredEmployees.forEach((emp) => {
    if (!emp.id) return;
    const empEdus = educations.filter((e) => e.employeeId === emp.id);
    const highest = getHighestEducationRecord(empEdus);
    const jenjang = highest?.jenjangPendidikan || emp.pendidikanTerakhir || 'Belum Tercatat';
    eduLevelDistMap.set(jenjang, (eduLevelDistMap.get(jenjang) || 0) + 1);
    const rank = EDUCATION_LEVEL_RANK[jenjang] ?? 0;
    if (highest || emp.pendidikanTerakhir) {
      highestEduEmployees.push({
        employeeId: emp.id,
        nip: emp.nip,
        nama: emp.fullName,
        unit: emp.unitPelaksana,
        jenjang,
        institusi: highest?.namaInstitusi || '-',
        rank,
      });
    }
  });
  highestEduEmployees.sort((a, b) => b.rank - a.rank || a.nama.localeCompare(b.nama));

  const educationDistribution = Array.from(eduLevelDistMap.entries())
    .map(([name, value]) => ({ name, value, rank: EDUCATION_LEVEL_RANK[name] ?? -1 }))
    .sort((a, b) => b.rank - a.rank || b.value - a.value);

  // Distribusi Grade (uses active/latest grade history or master personGrade)
  const gradeDistMap = new Map<string, number>();
  filteredEmployees.forEach((emp) => {
    const empGrades = grades.filter((g) => g.employeeId === emp.id);
    const latest = getCurrentGradeRecord(empGrades);
    const g = (latest?.gradeBaru || latest?.grade || emp.personGrade || 'Belum Diisi').trim() || 'Belum Diisi';
    gradeDistMap.set(g, (gradeDistMap.get(g) || 0) + 1);
  });
  const gradeDistribution = Array.from(gradeDistMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  // Distribusi Jabatan
  const jabatanDistMap = new Map<string, number>();
  filteredEmployees.forEach((emp) => {
    const j = (emp.jabatanLengkap || 'Belum Diisi').trim() || 'Belum Diisi';
    jabatanDistMap.set(j, (jabatanDistMap.get(j) || 0) + 1);
  });
  const jabatanDistribution = Array.from(jabatanDistMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  // Pegawai dengan Riwayat Kompetensi Lengkap (Educations + Trainings + Positions + Grades all >= 1)
  const eduSet = new Set(educations.map((r) => r.employeeId));
  const trnSet = new Set(trainings.map((r) => r.employeeId));
  const posSet = new Set(positions.map((r) => r.employeeId));
  const grdSet = new Set(grades.map((r) => r.employeeId));

  const completeCompetencyEmployees = filteredEmployees.filter(
    (emp) => emp.id && eduSet.has(emp.id) && trnSet.has(emp.id) && posSet.has(emp.id) && grdSet.has(emp.id)
  );

  // Evaluation stats (strictly RBAC-gated)
  const evaluationStats = canViewEvaluations
    ? {
        totalRecords: fEvaluations.length,
        averageScore:
          fEvaluations.length > 0
            ? Number(
                (
                  fEvaluations.reduce((s, r) => s + (Number(r.nilaiPenilaian) || 0), 0) /
                  fEvaluations.length
                ).toFixed(2)
              )
            : null,
        byPeriod: Array.from(
          fEvaluations.reduce((map, r) => {
            const label = `${r.tahunPenilaian} ${r.semester === 'Semester 1' ? 'S1' : 'S2'}`;
            const cur = map.get(label) || { label, sum: 0, count: 0, sortKey: r.tahunPenilaian * 10 + (r.semester === 'Semester 2' ? 2 : 1) };
            cur.sum += Number(r.nilaiPenilaian) || 0;
            cur.count += 1;
            map.set(label, cur);
            return map;
          }, new Map<string, { label: string; sum: number; count: number; sortKey: number }>())
        )
          .map(([, v]) => ({
            periode: v.label,
            rataRata: Number((v.sum / v.count).toFixed(2)),
            jumlah: v.count,
            sortKey: v.sortKey,
          }))
          .sort((a, b) => a.sortKey - b.sortKey),
      }
    : null;

  return {
    filteredEmployees,
    totalEmployees: filteredEmployees.length,
    totalEducations: fEducations.length,
    totalTrainings: fTrainings.length,
    totalCertificates,
    uniqueTrainingCertCodes: uniqueCertCodes.size,
    topTrainedEmployees,
    highestEduEmployees: highestEduEmployees.slice(0, 10),
    educationDistribution,
    gradeDistribution: gradeDistribution.slice(0, 10),
    jabatanDistribution: jabatanDistribution.slice(0, 10),
    evaluationStats,
    completeCompetencyCount: completeCompetencyEmployees.length,
    completeCompetencyEmployees,
    filteredPositionsCount: fPositions.length,
    filteredGradesCount: fGrades.length,
  };
};
