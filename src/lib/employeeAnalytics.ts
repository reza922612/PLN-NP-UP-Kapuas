import { Employee } from '../types';

export type GradeAlignmentCategory =
  | 'SELEVEL'
  | 'BEDA_1_LEVEL'
  | 'BEDA_LEBIH'
  | 'BELUM_LENGKAP';

export interface GradeAlignmentResult {
  category: GradeAlignmentCategory;
  personGradeRaw: string;
  positionGradeRaw: string;
  diff: number | null; // positive => Person Grade higher than Position Grade; negative => lower
  direction: 'equal' | 'higher' | 'lower' | 'unknown';
  shortLabel: string;
  detailLabel: string;
}

export type TenureAlarmStatus = 'ALARM_EVALUASI' | 'NORMAL' | 'BELUM_DIISI';

export interface PositionTenureAlarmResult {
  hasStartDate: boolean;
  startDateIso: string;
  years: number;
  months: number;
  days: number;
  totalMonths: number;
  formattedTenure: string;
  isOverThreeYears: boolean;
  alarmStatus: TenureAlarmStatus;
  shortLabel: string;
  recommendation: string;
}

const COMPETENCY_RANK_MAP: Record<string, number> = {
  basic: 1,
  specific: 2,
  spesific: 2,
  system: 3,
  sistem: 3,
  optimization: 4,
  optimizing: 4,
  integration: 5,
  advance: 6,
  advanced: 6,
};

const isEmptyGrade = (val?: string | null): boolean => {
  const s = (val || '').trim();
  return !s || s === '-' || s === '—' || s.toLowerCase() === 'n/a';
};

interface ParsedGradeSpan {
  kind: 'numeric' | 'competency' | 'prefixed';
  prefix?: string;
  min: number;
  max: number;
}

function parseGradeSpan(raw: string): ParsedGradeSpan | null {
  const s = raw.trim();
  if (isEmptyGrade(s)) return null;

  const lower = s.toLowerCase();
  for (const [kw, rank] of Object.entries(COMPETENCY_RANK_MAP)) {
    if (lower.includes(kw)) {
      return { kind: 'competency', min: rank, max: rank };
    }
  }

  // Range / slash / dash of numbers like "09/10", "8/9/10", "11-12", "Grade 09/10"
  const cleanedNumeric = lower
    .replace(/^(person\s*grade|position\s*grade|grade|pg|pos)\s*[:\-]?\s*/i, '')
    .trim();

  if (/^\d+(?:\s*[/,\-&]\s*\d+)*$/.test(cleanedNumeric)) {
    const nums = cleanedNumeric
      .split(/[/,\-&]/)
      .map((part) => Number(part.trim()))
      .filter((n) => Number.isFinite(n));
    if (nums.length > 0) {
      return {
        kind: 'numeric',
        min: Math.min(...nums),
        max: Math.max(...nums),
      };
    }
  }

  // Prefixed code like "F6", "F5", "G12", "BOD-2"
  const prefixMatch = /^([a-zA-Z]+)[-\s]*(\d+)$/.exec(cleanedNumeric);
  if (prefixMatch) {
    const num = Number(prefixMatch[2]);
    if (Number.isFinite(num)) {
      // Note: BOD-1 > BOD-2 > BOD-3, so invert sign for BOD
      const prefix = prefixMatch[1].toLowerCase();
      const val = prefix === 'bod' ? -num : num;
      return {
        kind: 'prefixed',
        prefix,
        min: val,
        max: val,
      };
    }
  }

  return null;
}

export function analyzeEmployeeGradeAlignment(
  personGrade?: string | null,
  positionGrade?: string | null
): GradeAlignmentResult {
  const pgRaw = (personGrade || '').trim();
  const posRaw = (positionGrade || '').trim();

  if (isEmptyGrade(pgRaw) || isEmptyGrade(posRaw)) {
    return {
      category: 'BELUM_LENGKAP',
      personGradeRaw: isEmptyGrade(pgRaw) ? '-' : pgRaw,
      positionGradeRaw: isEmptyGrade(posRaw) ? '-' : posRaw,
      diff: null,
      direction: 'unknown',
      shortLabel: 'Belum Lengkap',
      detailLabel: 'Person Grade atau Position Grade belum terisi lengkap',
    };
  }

  const normPg = pgRaw.toLowerCase().replace(/\s+/g, '');
  const normPos = posRaw.toLowerCase().replace(/\s+/g, '');

  if (normPg === normPos) {
    return {
      category: 'SELEVEL',
      personGradeRaw: pgRaw,
      positionGradeRaw: posRaw,
      diff: 0,
      direction: 'equal',
      shortLabel: 'Selevel / Sama',
      detailLabel: `Person Grade (${pgRaw}) sama/selevel dengan Position Grade (${posRaw})`,
    };
  }

  const spanPg = parseGradeSpan(pgRaw);
  const spanPos = parseGradeSpan(posRaw);

  if (spanPg && spanPos) {
    const compatibleKind =
      spanPg.kind === spanPos.kind &&
      (spanPg.kind !== 'prefixed' || spanPg.prefix === spanPos.prefix);

    if (compatibleKind) {
      // Overlap means Person Grade fits inside Position Grade band (e.g. PG 10 vs Pos 09/10)
      if (spanPg.min <= spanPos.max && spanPg.max >= spanPos.min) {
        return {
          category: 'SELEVEL',
          personGradeRaw: pgRaw,
          positionGradeRaw: posRaw,
          diff: 0,
          direction: 'equal',
          shortLabel: 'Selevel / Sama',
          detailLabel: `Person Grade (${pgRaw}) selevel dengan Position Grade (${posRaw})`,
        };
      }

      const diff =
        spanPg.max < spanPos.min
          ? spanPg.max - spanPos.min // negative (Person lower than Position)
          : spanPg.min - spanPos.max; // positive (Person higher than Position)

      if (Math.abs(diff) === 1) {
        const sign = diff > 0 ? '+1' : '-1';
        return {
          category: 'BEDA_1_LEVEL',
          personGradeRaw: pgRaw,
          positionGradeRaw: posRaw,
          diff,
          direction: diff > 0 ? 'higher' : 'lower',
          shortLabel: `Berbeda 1 Level (${sign})`,
          detailLabel:
            diff > 0
              ? `Person Grade (${pgRaw}) lebih tinggi 1 level dari Position Grade (${posRaw})`
              : `Person Grade (${pgRaw}) lebih rendah 1 level dari Position Grade (${posRaw})`,
        };
      }

      const sign = diff > 0 ? `+${diff}` : `${diff}`;
      return {
        category: 'BEDA_LEBIH',
        personGradeRaw: pgRaw,
        positionGradeRaw: posRaw,
        diff,
        direction: diff > 0 ? 'higher' : 'lower',
        shortLabel: `Berbeda ${Math.abs(diff)} Level (${sign})`,
        detailLabel: `Person Grade (${pgRaw}) berbeda ${Math.abs(diff)} level terhadap Position Grade (${posRaw})`,
      };
    }
  }

  return {
    category: 'BEDA_LEBIH',
    personGradeRaw: pgRaw,
    positionGradeRaw: posRaw,
    diff: null,
    direction: 'unknown',
    shortLabel: 'Tidak Selevel',
    detailLabel: `Person Grade (${pgRaw}) berbeda dengan Position Grade (${posRaw})`,
  };
}

function parseIsoDateLocal(raw?: string | null): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return null;

  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymd) {
    const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export function analyzePositionTenureAlarm(
  tanggalMulaiJabatan?: string | null,
  referenceDate: Date = new Date()
): PositionTenureAlarmResult {
  const start = parseIsoDateLocal(tanggalMulaiJabatan);
  if (!start) {
    return {
      hasStartDate: false,
      startDateIso: '',
      years: 0,
      months: 0,
      days: 0,
      totalMonths: 0,
      formattedTenure: '-',
      isOverThreeYears: false,
      alarmStatus: 'BELUM_DIISI',
      shortLabel: 'Tgl Mulai Jabatan Kosong',
      recommendation: 'Lengkapi tanggal mulai jabatan untuk pemantauan batas 3 tahun',
    };
  }

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  if (start > today) {
    return {
      hasStartDate: true,
      startDateIso: (tanggalMulaiJabatan || '').trim(),
      years: 0,
      months: 0,
      days: 0,
      totalMonths: 0,
      formattedTenure: '0 Tahun 0 Bulan',
      isOverThreeYears: false,
      alarmStatus: 'NORMAL',
      shortLabel: 'Normal (< 3 Tahun)',
      recommendation: 'Masa jabatan masih dalam batas normal (< 3 tahun)',
    };
  }

  let years = today.getFullYear() - start.getFullYear();
  let months = today.getMonth() - start.getMonth();
  let days = today.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalMonths = years * 12 + months;
  const formattedTenure =
    years === 0 && months === 0
      ? `0 Tahun 0 Bulan (${days} Hari)`
      : `${years} Tahun ${months} Bulan`;

  // Strictly exceeds 3 years (> 3 tahun)
  const isOverThreeYears = years > 3 || (years === 3 && (months > 0 || days > 0));

  return {
    hasStartDate: true,
    startDateIso: (tanggalMulaiJabatan || '').trim(),
    years,
    months,
    days,
    totalMonths,
    formattedTenure,
    isOverThreeYears,
    alarmStatus: isOverThreeYears ? 'ALARM_EVALUASI' : 'NORMAL',
    shortLabel: isOverThreeYears ? 'Alarm > 3 Tahun' : 'Normal (≤ 3 Tahun)',
    recommendation: isOverThreeYears
      ? 'Disarankan untuk diusulkan evaluasi jabatan'
      : 'Masa jabatan masih dalam batas wajar (≤ 3 tahun)',
  };
}

export interface EmployeeAnalyticsSummary {
  totalEvaluated: number;
  gradeSelevelCount: number;
  gradeDiff1Count: number;
  gradeDiff1HigherCount: number;
  gradeDiff1LowerCount: number;
  gradeDiffMoreCount: number;
  gradeIncompleteCount: number;
  alarmOver3YearsCount: number;
  tenureNormalCount: number;
  tenureMissingDateCount: number;
  alarmedEmployees: Array<{
    employee: Employee;
    tenure: PositionTenureAlarmResult;
    grade: GradeAlignmentResult;
  }>;
}

export function computeEmployeeAnalyticsSummary(
  employees: Employee[],
  referenceDate: Date = new Date()
): EmployeeAnalyticsSummary {
  let gradeSelevelCount = 0;
  let gradeDiff1Count = 0;
  let gradeDiff1HigherCount = 0;
  let gradeDiff1LowerCount = 0;
  let gradeDiffMoreCount = 0;
  let gradeIncompleteCount = 0;
  let alarmOver3YearsCount = 0;
  let tenureNormalCount = 0;
  let tenureMissingDateCount = 0;

  const alarmedEmployees: EmployeeAnalyticsSummary['alarmedEmployees'] = [];

  for (const emp of employees) {
    const grade = analyzeEmployeeGradeAlignment(emp.personGrade, emp.positionGrade);
    if (grade.category === 'SELEVEL') gradeSelevelCount += 1;
    else if (grade.category === 'BEDA_1_LEVEL') {
      gradeDiff1Count += 1;
      if (grade.direction === 'higher') gradeDiff1HigherCount += 1;
      else if (grade.direction === 'lower') gradeDiff1LowerCount += 1;
    } else if (grade.category === 'BEDA_LEBIH') gradeDiffMoreCount += 1;
    else gradeIncompleteCount += 1;

    const tenure = analyzePositionTenureAlarm(emp.tanggalMulaiJabatan, referenceDate);
    if (tenure.alarmStatus === 'ALARM_EVALUASI') {
      alarmOver3YearsCount += 1;
      alarmedEmployees.push({ employee: emp, tenure, grade });
    } else if (tenure.alarmStatus === 'NORMAL') {
      tenureNormalCount += 1;
    } else {
      tenureMissingDateCount += 1;
    }
  }

  alarmedEmployees.sort((a, b) => {
    const mDiff = b.tenure.totalMonths - a.tenure.totalMonths;
    if (mDiff !== 0) return mDiff;
    const dDiff = b.tenure.days - a.tenure.days;
    if (dDiff !== 0) return dDiff;
    return a.employee.fullName.localeCompare(b.employee.fullName);
  });

  return {
    totalEvaluated: employees.length,
    gradeSelevelCount,
    gradeDiff1Count,
    gradeDiff1HigherCount,
    gradeDiff1LowerCount,
    gradeDiffMoreCount,
    gradeIncompleteCount,
    alarmOver3YearsCount,
    tenureNormalCount,
    tenureMissingDateCount,
    alarmedEmployees,
  };
}
