import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db } from './firebase';
import {
  AiSettingsConfig,
  Employee,
  FtkFormationRecord,
  PowerPlantNode,
  TadEmployee,
  Unit,
  UserRole,
  WlaActivity,
  WlaFulfillmentRecommendation,
  WlaRiskItem,
  WlaStudy,
  WlaWorkTimeParams,
} from '../types';
import { computeEmployeeAnalyticsSummary } from './employeeAnalytics';
import { extractEvaluatedCertifications } from './certificationStatus';
import { evaluateWlaWorkspace } from './wlaEngine';

interface CachedModuleSnapshot {
  fetchedAtMs: number;
  uid: string;
  role: UserRole;
  rawCollections: Record<string, any[]>;
}

let moduleSnapshotCache: CachedModuleSnapshot | null = null;
const CACHE_TTL_MS = 60_000;

async function safeBoundedGetDocs(
  colName: string,
  maxDocs = 120,
  constraints: any[] = []
): Promise<any[]> {
  try {
    const q = query(collection(db, colName), ...constraints, limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn(`[SIMAP AI Context] Skip collection ${colName}:`, err);
    return [];
  }
}

export async function extractTextFromAttachment(file: File): Promise<{
  fileName: string;
  extractedText: string;
}> {
  const maxFileBytes = 5 * 1024 * 1024;
  if (file.size > maxFileBytes) {
    throw new Error('Ukuran lampiran maksimal 5 MB.');
  }

  const nameLower = file.name.toLowerCase();

  if (
    nameLower.endsWith('.txt') ||
    nameLower.endsWith('.md') ||
    nameLower.endsWith('.csv') ||
    nameLower.endsWith('.json') ||
    nameLower.endsWith('.log')
  ) {
    const text = await file.text();
    return {
      fileName: file.name,
      extractedText: text.slice(0, 55000),
    };
  }

  if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const parts: string[] = [];
    for (const sheetName of wb.SheetNames.slice(0, 8)) {
      const sheet = wb.Sheets[sheetName];
      if (!sheet) continue;
      const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
      const lines = csv.split(/\r?\n/).slice(0, 220).join('\n');
      parts.push(`[SHEET: ${sheetName}]\n${lines}`);
    }
    return {
      fileName: file.name,
      extractedText: parts.join('\n\n').slice(0, 55000),
    };
  }

  // Fallback for DOCX/PDF or other text-containable files uploaded as reference
  const rawText = await file.text().catch(() => '');
  const printable = rawText
    .replace(/[^\x20-\x7E\r\n\t\u00C0-\u024F]/g, ' ')
    .replace(/\s{3,}/g, ' ')
    .trim();

  if (printable.length < 40) {
    throw new Error(
      `Format ${file.name} tidak memiliki teks terbaca langsung. Gunakan file .xlsx, .csv, .txt, .md, atau .json.`
    );
  }

  return {
    fileName: file.name,
    extractedText: printable.slice(0, 55000),
  };
}

function tokenizeQuery(queryText: string): string[] {
  return Array.from(
    new Set(
      String(queryText || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 3)
    )
  ).slice(0, 12);
}

function scoreKeywordMatch(haystack: string, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const lower = haystack.toLowerCase();
  let score = 0;
  for (const t of tokens) {
    if (lower.includes(t)) score += 1;
  }
  return score;
}

function safeStr(val: unknown, max = 140): string {
  return String(val ?? '-').replace(/\s+/g, ' ').trim().slice(0, max);
}

export interface BuildContextParams {
  userUid: string;
  role: UserRole;
  employeeId?: string | null;
  employees: Employee[];
  units: Unit[];
  singleEmployeeData?: Employee | null;
  aiSettings: AiSettingsConfig;
  queryText: string;
}

export async function buildSimapRbacContext(params: BuildContextParams): Promise<string> {
  const {
    userUid,
    role,
    employeeId,
    employees,
    units,
    singleEmployeeData,
    aiSettings,
    queryText,
  } = params;

  const tokens = tokenizeQuery(queryText);
  const now = Date.now();
  const scopes = aiSettings.knowledgeScopes;

  let raw: Record<string, any[]> = {};

  if (
    moduleSnapshotCache &&
    moduleSnapshotCache.uid === userUid &&
    moduleSnapshotCache.role === role &&
    now - moduleSnapshotCache.fetchedAtMs < CACHE_TTL_MS
  ) {
    raw = moduleSnapshotCache.rawCollections;
  } else {
    if (role === 'employee') {
      const [
        ownEducations,
        ownTrainings,
        ownPositions,
        ownGrades,
        ownEvaluations,
        ownSppd,
        ownLetters,
        ownVehicles,
        ownAtkUsages,
        sopDocs,
        regDocs,
        perdirDocs,
        publications,
        ksfList,
        copList,
        inovasiList,
        powerPlants,
      ] = await Promise.all([
        employeeId ? safeBoundedGetDocs('employee_educations', 40, [where('employeeId', '==', employeeId)]) : Promise.resolve([]),
        employeeId ? safeBoundedGetDocs('employee_trainings', 50, [where('employeeId', '==', employeeId)]) : Promise.resolve([]),
        employeeId ? safeBoundedGetDocs('employee_positions', 40, [where('employeeId', '==', employeeId)]) : Promise.resolve([]),
        employeeId ? safeBoundedGetDocs('employee_grades', 40, [where('employeeId', '==', employeeId)]) : Promise.resolve([]),
        employeeId ? safeBoundedGetDocs('employee_evaluations', 30, [where('employeeId', '==', employeeId)]) : Promise.resolve([]),
        safeBoundedGetDocs('sppd_requests', 40, [where('applicantUid', '==', userUid)]),
        safeBoundedGetDocs('letter_number_requests', 40, [where('createdByUid', '==', userUid)]),
        safeBoundedGetDocs('vehicle_loans', 40, [where('createdByUid', '==', userUid)]),
        safeBoundedGetDocs('atk_usages', 40, [where('createdByUid', '==', userUid)]),
        scopes.sop ? safeBoundedGetDocs('sop_documents', 60) : Promise.resolve([]),
        scopes.regulasi ? safeBoundedGetDocs('regulations', 60) : Promise.resolve([]),
        scopes.perdir ? safeBoundedGetDocs('board_regulations', 60) : Promise.resolve([]),
        scopes.publications
          ? safeBoundedGetDocs('public_publications', 40, [where('isPublished', '==', true)])
          : Promise.resolve([]),
        scopes.ksf ? safeBoundedGetDocs('knowledge_sharing_forums', 40) : Promise.resolve([]),
        scopes.cop ? safeBoundedGetDocs('community_of_practices', 40) : Promise.resolve([]),
        scopes.inovasi ? safeBoundedGetDocs('innovations', 40) : Promise.resolve([]),
        safeBoundedGetDocs('power_plants', 40, [where('showOnLanding', '==', true)]),
      ]);

      raw = {
        ownEducations,
        ownTrainings,
        ownPositions,
        ownGrades,
        ownEvaluations,
        sppd: ownSppd,
        letters: ownLetters,
        vehicleLoans: ownVehicles,
        atkUsages: ownAtkUsages,
        sopDocs,
        regDocs,
        perdirDocs,
        publications,
        ksfList,
        copList,
        inovasiList,
        powerPlants,
      };
    } else {
      const isAdmin = role === 'admin' || role === 'super_admin';
      const [
        tadEmployees,
        mutations,
        sppd,
        letters,
        vehicles,
        vehicleLoans,
        atkItems,
        atkUsages,
        atkBudgets,
        ftkFormations,
        ftkPlans,
        wlaStudies,
        wlaParams,
        wlaActivities,
        wlaRisks,
        wlaRecs,
        orgStructures,
        landRecords,
        powerPlants,
        sopDocs,
        regDocs,
        perdirDocs,
        publications,
        ksfList,
        copList,
        inovasiList,
        activityLogs,
        evaluations,
      ] = await Promise.all([
        safeBoundedGetDocs('tad_employees', 150),
        safeBoundedGetDocs('employee_mutations', 100),
        safeBoundedGetDocs('sppd_requests', 100),
        safeBoundedGetDocs('letter_number_requests', 100),
        safeBoundedGetDocs('vehicles', 60),
        safeBoundedGetDocs('vehicle_loans', 100),
        safeBoundedGetDocs('atk_items', 120),
        safeBoundedGetDocs('atk_usages', 80),
        safeBoundedGetDocs('atk_budgets', 30),
        safeBoundedGetDocs('ftk_formations', 200),
        safeBoundedGetDocs('ftk_workforce_plans', 120),
        safeBoundedGetDocs('wla_studies', 25),
        safeBoundedGetDocs('wla_worktime_params', 25),
        safeBoundedGetDocs('wla_activities', 400),
        safeBoundedGetDocs('wla_risk_analyses', 120),
        safeBoundedGetDocs('wla_recommendations', 120),
        safeBoundedGetDocs('org_structures', 10),
        safeBoundedGetDocs('land_records', 100),
        safeBoundedGetDocs('power_plants', 50),
        scopes.sop ? safeBoundedGetDocs('sop_documents', 80) : Promise.resolve([]),
        scopes.regulasi ? safeBoundedGetDocs('regulations', 80) : Promise.resolve([]),
        scopes.perdir ? safeBoundedGetDocs('board_regulations', 80) : Promise.resolve([]),
        scopes.publications ? safeBoundedGetDocs('public_publications', 60) : Promise.resolve([]),
        scopes.ksf ? safeBoundedGetDocs('knowledge_sharing_forums', 50) : Promise.resolve([]),
        scopes.cop ? safeBoundedGetDocs('community_of_practices', 50) : Promise.resolve([]),
        scopes.inovasi ? safeBoundedGetDocs('innovations', 50) : Promise.resolve([]),
        safeBoundedGetDocs('activity_logs', 30),
        isAdmin ? safeBoundedGetDocs('employee_evaluations', 100) : Promise.resolve([]),
      ]);

      raw = {
        tadEmployees,
        mutations,
        sppd,
        letters,
        vehicles,
        vehicleLoans,
        atkItems,
        atkUsages,
        atkBudgets,
        ftkFormations,
        ftkPlans,
        wlaStudies,
        wlaParams,
        wlaActivities,
        wlaRisks,
        wlaRecs,
        orgStructures,
        landRecords,
        powerPlants,
        sopDocs,
        regDocs,
        perdirDocs,
        publications,
        ksfList,
        copList,
        inovasiList,
        activityLogs,
        evaluations,
      };
    }

    moduleSnapshotCache = {
      fetchedAtMs: now,
      uid: userUid,
      role,
      rawCollections: raw,
    };
  }

  const lines: string[] = [];

  if (role === 'employee') {
    lines.push('=== DATA PRIBADI PEGAWAI (SELF-SERVICE RBAC) ===');
    if (singleEmployeeData) {
      lines.push(
        `Nama: ${singleEmployeeData.fullName} | NIP: ${singleEmployeeData.nip} | Status: ${singleEmployeeData.status}`
      );
      lines.push(
        `Unit: ${singleEmployeeData.unitPelaksana} | Sub-Unit: ${singleEmployeeData.subUnit || '-'} | Bidang: ${singleEmployeeData.bidang || '-'}`
      );
      lines.push(
        `Jabatan: ${singleEmployeeData.jabatanLengkap} | Person Grade: ${singleEmployeeData.personGrade || '-'} | Position Grade: ${singleEmployeeData.positionGrade || '-'}`
      );
      lines.push(
        `Tgl Masuk PLN: ${singleEmployeeData.tanggalMasuk || '-'} | Tgl Mulai Jabatan: ${singleEmployeeData.tanggalMulaiJabatan || '-'} | Masa Jabatan: ${singleEmployeeData.masaJabatan || '-'}`
      );
      lines.push(
        `Pendidikan Terakhir: ${singleEmployeeData.pendidikanTerakhir || '-'} | Email: ${singleEmployeeData.emailKorporat || '-'}`
      );
      const myCerts = extractEvaluatedCertifications([singleEmployeeData]);
      if (myCerts.length > 0) {
        lines.push(
          `Sertifikasi Pribadi (${myCerts.length}): ` +
            myCerts
              .slice(0, 20)
              .map((c) => `${c.namaSertifikasi} (Exp: ${c.masaBerlaku || '-'}, Status: ${c.statusType})`)
              .join('; ')
        );
      }
    } else {
      lines.push('Profil pegawai belum tertaut.');
    }

    if (raw.ownEducations?.length) {
      lines.push(
        `Riwayat Pendidikan (${raw.ownEducations.length}): ` +
          raw.ownEducations
            .slice(0, 10)
            .map((e) => `${e.jenjangPendidikan} ${e.jurusan || ''} - ${e.namaInstitusi} (${e.tahunLulus || '-'})`)
            .join('; ')
      );
    }
    if (raw.ownTrainings?.length) {
      lines.push(
        `Riwayat Diklat/Pembelajaran (${raw.ownTrainings.length}): ` +
          raw.ownTrainings
            .slice(0, 15)
            .map((t) => `${t.namaJudul} (${t.rTglMulai || t.tglPenyelesaian || '-'}, ${t.statusRealisasi || '-'})`)
            .join('; ')
      );
    }
    if (raw.ownEvaluations?.length) {
      lines.push(
        `Riwayat Penilaian Semester (${raw.ownEvaluations.length}): ` +
          raw.ownEvaluations
            .slice(0, 10)
            .map((ev) => `${ev.tahunPenilaian} ${ev.semester}: Nilai ${ev.nilaiPenilaian} (${ev.predikat})`)
            .join('; ')
      );
    }
    if (raw.ownPositions?.length) {
      lines.push(
        `Riwayat Jabatan (${raw.ownPositions.length}): ` +
          raw.ownPositions
            .slice(0, 10)
            .map((p) => `${p.jabatan} @ ${p.unitKerja} (${p.tanggalMulai} s.d. ${p.tanggalSelesai || 'Sekarang'})`)
            .join('; ')
      );
    }
    if (raw.ownGrades?.length) {
      lines.push(
        `Riwayat Grade (${raw.ownGrades.length}): ` +
          raw.ownGrades
            .slice(0, 10)
            .map((g) => `${g.gradeBaru || g.grade} efektif ${g.tanggalEfektif || '-'}`)
            .join('; ')
      );
    }

    lines.push('', '=== PENGAJUAN PRIBADI PEGAWAI ===');
    lines.push(
      `SPPD Saya (${raw.sppd?.length || 0}): ` +
        (raw.sppd || [])
          .slice(0, 12)
          .map((s) => `${s.requestNumber}: ${safeStr(s.judulPerjalanan, 60)} (${s.kotaTujuan}, ${s.tanggalKeberangkatan}, Status: ${s.status})`)
          .join('; ')
    );
    lines.push(
      `Nomor Surat Saya (${raw.letters?.length || 0}): ` +
        (raw.letters || [])
          .slice(0, 12)
          .map((l) => `${l.nomorSurat} [${l.kodeSurat}] - ${safeStr(l.perihal || '-', 50)} (${l.status})`)
          .join('; ')
    );
    lines.push(
      `Peminjaman Kendaraan Saya (${raw.vehicleLoans?.length || 0}): ` +
        (raw.vehicleLoans || [])
          .slice(0, 10)
          .map((v) => `${v.loanNumber}: ${safeStr(v.tujuan, 50)} (${v.tanggalDipergunakan}, ${v.status})`)
          .join('; ')
    );
    lines.push(
      `Pengambilan ATK Saya (${raw.atkUsages?.length || 0}): ` +
        (raw.atkUsages || [])
          .slice(0, 10)
          .map((a) => `${a.namaAtk} x${a.jumlah} ${a.satuan} (${a.tanggalPengambilan}, ${a.status})`)
          .join('; ')
    );
  } else {
    // viewer, admin, super_admin
    const activeEmployees = employees.filter((e) => !e.placementStatus || e.placementStatus === 'Aktif');
    const unitCounts: Record<string, number> = {};
    const statusCounts: Record<string, number> = {};
    const bidangCounts: Record<string, number> = {};
    const eduCounts: Record<string, number> = {};

    for (const emp of activeEmployees) {
      const u = emp.unitPelaksana || 'Lainnya';
      unitCounts[u] = (unitCounts[u] || 0) + 1;
      statusCounts[emp.status] = (statusCounts[emp.status] || 0) + 1;
      const b = emp.bidang || 'Umum / Lainnya';
      bidangCounts[b] = (bidangCounts[b] || 0) + 1;
      const edu = emp.pendidikanTerakhir || 'Tidak Tercatat';
      eduCounts[edu] = (eduCounts[edu] || 0) + 1;
    }

    const empAnalytics = computeEmployeeAnalyticsSummary(activeEmployees);
    const certs = extractEvaluatedCertifications(activeEmployees);
    const warningCerts = certs.filter((c) => c.statusType === 'warning');
    const expiredCerts = certs.filter((c) => c.statusType === 'expired');

    lines.push('=== 1. REKAP DATA PEGAWAI SIMAP ===');
    lines.push(
      `Total Pegawai Tercatat: ${employees.length} (Aktif: ${activeEmployees.length}) | Status: ${JSON.stringify(statusCounts)}`
    );
    lines.push(`Sebaran Per Unit: ${JSON.stringify(unitCounts)}`);
    lines.push(`Sebaran Per Bidang: ${JSON.stringify(bidangCounts)}`);
    lines.push(`Sebaran Pendidikan: ${JSON.stringify(eduCounts)}`);
    lines.push(
      `Keselarasan Grade: Selevel=${empAnalytics.gradeSelevelCount}, Beda 1 Level=${empAnalytics.gradeDiff1Count} (Person>Pos=${empAnalytics.gradeDiff1HigherCount}, Person<Pos=${empAnalytics.gradeDiff1LowerCount}), Beda >1=${empAnalytics.gradeDiffMoreCount}, Belum Lengkap=${empAnalytics.gradeIncompleteCount}`
    );
    lines.push(
      `Alarm Masa Jabatan > 3 Tahun: ${empAnalytics.alarmOver3YearsCount} pegawai perlu evaluasi jabatan (Normal: ${empAnalytics.tenureNormalCount}, Tgl Belum Diisi: ${empAnalytics.tenureMissingDateCount}).`
    );
    if (empAnalytics.alarmedEmployees.length > 0) {
      lines.push(
        `Daftar Alarm Masa Jabatan >3 Thn (Top 25): ` +
          empAnalytics.alarmedEmployees
            .slice(0, 25)
            .map(
              (a) =>
                `${a.employee.fullName} (NIP ${a.employee.nip}, ${a.employee.unitPelaksana}, ${a.employee.jabatanLengkap}, Masa: ${a.tenure.formattedTenure})`
            )
            .join(' | ')
      );
    }

    lines.push(
      `Sertifikasi Pegawai: Total=${certs.length}, Akan Expired ≤30 Hari=${warningCerts.length}, Sudah Expired=${expiredCerts.length}`
    );
    if (warningCerts.length > 0 || expiredCerts.length > 0) {
      const urgent = [...warningCerts.slice(0, 12), ...expiredCerts.slice(0, 12)];
      lines.push(
        `Sertifikasi Kritis/Expired (Sampel): ` +
          urgent
            .map(
              (c) =>
                `${c.employeeName} (${c.unit}) - ${c.namaSertifikasi} [Exp: ${c.masaBerlaku}, ${c.statusType === 'expired' ? 'EXPIRED' : `sisa ${c.daysLeft} hari`}]`
            )
            .join(' | ')
      );
    }

    if (tokens.length > 0) {
      const matchedEmps = activeEmployees
        .map((e) => ({
          emp: e,
          score: scoreKeywordMatch(
            `${e.fullName} ${e.nip} ${e.unitPelaksana} ${e.bidang || ''} ${e.jabatanLengkap} ${e.personGrade || ''} ${e.positionGrade || ''}`,
            tokens
          ),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 15);
      if (matchedEmps.length > 0) {
        lines.push(
          `Pegawai Relevan dengan Kata Kunci: ` +
            matchedEmps
              .map(
                ({ emp }) =>
                  `${emp.fullName} (NIP ${emp.nip}, ${emp.status}, ${emp.unitPelaksana}, ${emp.jabatanLengkap}, PG:${emp.personGrade || '-'}/JG:${emp.positionGrade || '-'})`
              )
              .join(' | ')
        );
      }
    }

    // 2. TAD
    const tadList = (raw.tadEmployees || []) as TadEmployee[];
    const tadByUnit: Record<string, number> = {};
    const tadByVendor: Record<string, number> = {};
    for (const t of tadList) {
      const u = t.unitKerja || 'Lainnya';
      tadByUnit[u] = (tadByUnit[u] || 0) + 1;
      const v = t.perusahaan || 'Vendor Belum Diisi';
      tadByVendor[v] = (tadByVendor[v] || 0) + 1;
    }
    lines.push('', '=== 2. TENAGA ALIH DAYA (TAD) ===');
    lines.push(`Total TAD: ${tadList.length} | Per Unit: ${JSON.stringify(tadByUnit)} | Per Vendor: ${JSON.stringify(tadByVendor)}`);

    // 3. WLA & FTK
    const ftkList = (raw.ftkFormations || []) as FtkFormationRecord[];
    const ftkPlans = raw.ftkPlans || [];
    const activeFtk = ftkList.filter((f) => f.isActive !== false);
    const ftkTotalIdeal = activeFtk.reduce((acc, f) => acc + Number(f.ftkIdeal || 0), 0);

    lines.push('', '=== 3. WORKFORCE PLANNING (FTK IDEAL & WORK LOAD ANALYSIS) ===');
    lines.push(
      `FTK Ideal: ${activeFtk.length} formasi aktif, Total Kuota FTK Ideal=${ftkTotalIdeal} personel, Rencana Pemenuhan=${ftkPlans.length} usulan.`
    );

    const studies = (raw.wlaStudies || []) as WlaStudy[];
    const sortedStudies = [...studies].sort((a, b) => (b.versionNumber || 0) - (a.versionNumber || 0));
    const activeStudy =
      sortedStudies.find((s) => s.status === 'Final' || s.status === 'Disetujui') ||
      sortedStudies[0];

    if (activeStudy) {
      const studyActivities = ((raw.wlaActivities || []) as WlaActivity[]).filter(
        (a) => a.studyId === activeStudy.studyId && a.isActive !== false
      );
      const studyParams = ((raw.wlaParams || []) as WlaWorkTimeParams[]).find(
        (p) => p.studyId === activeStudy.studyId
      );
      const studyRisks = ((raw.wlaRisks || []) as WlaRiskItem[]).filter(
        (r) => r.studyId === activeStudy.studyId
      );
      const studyRecs = ((raw.wlaRecs || []) as WlaFulfillmentRecommendation[]).filter(
        (r) => r.studyId === activeStudy.studyId
      );

      const evalRes = evaluateWlaWorkspace({
        activities: studyActivities,
        workTimeParams: studyParams || null,
        risks: studyRisks,
        employees: activeEmployees,
        tadEmployees: tadList,
        ftkFormations: activeFtk,
        persistedRecommendations: studyRecs,
        unitScope: 'ALL',
        headcountMode: 'gabungan',
      });

      lines.push(
        `Kajian WLA Aktif: "${activeStudy.title}" (Tahun ${activeStudy.tahunKajian}, Versi ${activeStudy.versiKajian}, Status ${activeStudy.status}, PIC ${activeStudy.picPenyusun}).`
      );
      lines.push(
        `Parameter Waktu Kerja Efektif: ${evalRes.effectiveWorkTime.hariKerjaEfektif} hari efektif/tahun = ${evalRes.effectiveWorkTime.waktuKerjaEfektifMenit.toFixed(0)} menit/tahun (${evalRes.effectiveWorkTime.waktuKerjaEfektifJam.toFixed(1)} jam/tahun).`
      );
      lines.push(
        `KPI WLA Nasional/UP Kapuas Total: Aktivitas=${evalRes.kpis.totalAktivitas}, Total Workhour=${evalRes.kpis.totalWorkhourJam.toFixed(1)} jam/thn, Kebutuhan WLA=${evalRes.kpis.totalKebutuhanPersonelWla}, Existing PLN=${evalRes.kpis.totalExistingPln}, Existing TAD=${evalRes.kpis.totalExistingTad}, Existing Gabungan=${evalRes.kpis.totalExistingGabungan}, FTK Ideal=${evalRes.kpis.totalFtkIdeal}, Gap (WLA - Gabungan)=${evalRes.kpis.totalGapPersonel}, Utilisasi Rata-rata=${evalRes.kpis.tingkatUtilisasiRataRata.toFixed(1)}%.`
      );
      if (evalRes.byUnit.length > 0) {
        lines.push(
          `Ringkasan WLA Per Unit: ` +
            evalRes.byUnit
              .map(
                (u) =>
                  `${u.label}: Aktivitas=${u.activityCount}, Beban=${u.totalWorkhourJam.toFixed(0)}j, Kebutuhan=${u.totalKebutuhanWla}, EksistingGab=${u.totalExistingGabungan} (PLN:${u.totalExistingPln}/TAD:${u.totalExistingTad}), FTK=${u.totalFtkIdeal}, Gap=${u.totalGapPersonel}, Util=${u.tingkatUtilisasiPct.toFixed(1)}%`
              )
              .join(' | ')
        );
      }
      if (evalRes.byBidang.length > 0) {
        lines.push(
          `Ringkasan WLA Per Bidang (Top 15): ` +
            evalRes.byBidang
              .slice(0, 15)
              .map(
                (b) =>
                  `${b.label}: Beban=${b.totalWorkhourJam.toFixed(0)}j, KebWLA=${b.totalKebutuhanWla}, Eks=${b.totalEksisting}, Gap=${b.totalGapPersonel}, Util=${b.tingkatUtilisasiPct.toFixed(1)}%`
              )
              .join(' | ')
        );
      }
      const gapPositions = [...evalRes.jabatanEvaluations]
        .filter((j) => j.gapPersonel !== 0)
        .sort((a, b) => Math.abs(b.gapPersonel) - Math.abs(a.gapPersonel))
        .slice(0, 15);
      if (gapPositions.length > 0) {
        lines.push(
          `Jabatan dengan Gap Personel Tertinggi: ` +
            gapPositions
              .map(
                (j) =>
                  `${j.namaJabatan} (${j.unitKerja} - ${j.bidang}): KebWLA=${j.kebutuhanPersonelWla}, PLN=${j.existingPln}, TAD=${j.existingTad}, Gap=${j.gapPersonel} (${j.statusKebutuhan}), Util=${j.tingkatUtilisasiPct.toFixed(1)}%`
              )
              .join(' | ')
        );
      }
      if (studyRisks.length > 0) {
        const highRisks = [...studyRisks]
          .sort((a, b) => (b.riskScore || 0) - (a.riskScore || 0))
          .slice(0, 8);
        lines.push(
          `Risiko Beban Kerja (Top ${highRisks.length} dari ${studyRisks.length}): ` +
            highRisks
              .map(
                (r) =>
                  `${r.unitKerja}/${r.namaJabatan}: ${safeStr(r.risikoBebanKerja, 70)} [Skor ${r.riskScore} - ${r.riskLevel}] -> Mitigasi: ${safeStr(r.mitigasi, 70)}`
              )
              .join(' | ')
        );
      }
    } else {
      lines.push('Belum ada kajian WLA yang tersimpan pada sistem.');
    }

    // 4. Administrasi & GA & Aset
    const sppdList = raw.sppd || [];
    const sppdStatus: Record<string, number> = {};
    for (const s of sppdList) sppdStatus[s.status] = (sppdStatus[s.status] || 0) + 1;

    const letterList = raw.letters || [];
    const mutList = raw.mutations || [];
    const vehicleList = raw.vehicles || [];
    const loanList = raw.vehicleLoans || [];
    const atkItems = raw.atkItems || [];
    const lowStockAtk = atkItems.filter((i) => Number(i.currentStock || 0) <= Number(i.stokMinimum || 0));
    const atkBudgets = raw.atkBudgets || [];
    const landList = raw.landRecords || [];

    lines.push('', '=== 4. ADMINISTRASI, GA, ATK, PERTANAHAN & PEMBANGKIT ===');
    lines.push(`SPPD (${sppdList.length}): Status=${JSON.stringify(sppdStatus)}`);
    lines.push(
      `Nomor Surat & BA (${letterList.length}): Terbaru -> ` +
        letterList
          .slice(0, 8)
          .map((l) => `${l.nomorSurat} (${l.kodeSurat}, ${l.namaPengaju}, ${l.tanggalPengajuan}, ${l.status})`)
          .join('; ')
    );
    lines.push(`Mutasi Unit/Jabatan (${mutList.length} pengajuan tercatat).`);
    lines.push(
      `Kendaraan Dinas: ${vehicleList.length} unit kendaraan (${vehicleList.map((v) => `${v.noPol} ${v.namaKendaraan} [${v.status}]`).slice(0, 10).join(', ')}). Peminjaman tercatat: ${loanList.length}.`
    );
    lines.push(
      `ATK: ${atkItems.length} item master, ${lowStockAtk.length} item stok kritis/habis` +
        (lowStockAtk.length > 0
          ? ` (${lowStockAtk
              .slice(0, 12)
              .map((a) => `${a.namaAtk} [${a.unitKerja}: sisa ${a.currentStock}/${a.stokMinimum} ${a.satuan}]`)
              .join(', ')})`
          : '') +
        `. Pagu Anggaran ATK: ${atkBudgets.map((b) => `${b.unitKerja} ${b.tahun}: Rp${Number(b.paguAnggaran || 0).toLocaleString('id-ID')}`).join('; ')}`
    );
    lines.push(
      `Data Pertanahan UP Kapuas: ${landList.length} bidang/sertifikat tercatat` +
        (landList.length > 0
          ? ` (Sampel: ${landList
              .slice(0, 8)
              .map((l) => `${l.distrik || '-'} - ${l.nomorSertifikat || '-'} (${l.jenisSertifikat || '-'}, Remark: ${l.keteranganRemark || '-'})`)
              .join('; ')})`
          : '')
    );

    if (role === 'admin' || role === 'super_admin') {
      lines.push(
        `Evaluasi Semester Pegawai (Admin Scope): ${(raw.evaluations || []).length} data evaluasi terbaru tercatat di SIMAP.`
      );
    }

    if (raw.activityLogs?.length) {
      lines.push(
        `Log Aktivitas Terbaru: ` +
          raw.activityLogs
            .slice(0, 6)
            .map((l) => `[${l.action} ${l.entityType}] ${safeStr(l.entityName, 50)}: ${safeStr(l.description, 70)}`)
            .join(' | ')
      );
    }
  }

  // Power plants & units (shared safe overview)
  const ppList = (raw.powerPlants || []) as PowerPlantNode[];
  const totalDmn = ppList.reduce((acc, p) => acc + Number(p.dmnKw || 0), 0);
  const totalPeak = ppList.reduce((acc, p) => acc + Number(p.bebanPuncakKw || 0), 0);
  lines.push('', '=== 5. DATA PEMBANGKIT & UNIT ===');
  lines.push(`Unit SIMAP (${units.length}): ${units.map((u) => u.namaUnitLayananPusatListrik).join(', ')}`);
  if (ppList.length > 0) {
    lines.push(
      `Pembangkit (${ppList.length} node, Total DMN=${totalDmn.toLocaleString('id-ID')} kW, Beban Puncak=${totalPeak.toLocaleString('id-ID')} kW): ` +
        ppList
          .slice(0, 15)
          .map((p) => `${p.namaPembangkit} (${p.unitLayanan}, ${p.jenisPembangkit}, DMN ${p.dmnKw} kW)`)
          .join(' | ')
    );
  }

  // 6. Knowledge Base, SOP, Regulasi, Perdir, Publications/TJSL (respecting knowledgeScopes)
  lines.push('', '=== 6. KNOWLEDGE BASE, REGULASI & AGENDA TJSL ===');
  const docMatches: Array<{ label: string; score: number }> = [];

  if (scopes.sop && raw.sopDocs?.length) {
    for (const d of raw.sopDocs) {
      const text = `[SOP] ${d.nomorDokumen} | ${d.judul} | Bidang: ${d.bidang} | Berlaku: ${d.tanggalBerlaku} | ${safeStr(d.ringkasan || '', 120)}${d.fileUrl ? ` | Link: ${d.fileUrl}` : ''}`;
      docMatches.push({ label: text, score: scoreKeywordMatch(text, tokens) + 1 });
    }
  }
  if (scopes.regulasi && raw.regDocs?.length) {
    for (const d of raw.regDocs) {
      const text = `[Regulasi] ${d.nomorDokumen} | ${d.judul} | Penerbit: ${d.penerbit} | Berlaku: ${d.tanggalBerlaku} | ${safeStr(d.ringkasan || '', 120)}${d.fileUrl ? ` | Link: ${d.fileUrl}` : ''}`;
      docMatches.push({ label: text, score: scoreKeywordMatch(text, tokens) + 1 });
    }
  }
  if (scopes.perdir && raw.perdirDocs?.length) {
    for (const d of raw.perdirDocs) {
      const text = `[Perdir] ${d.nomorDokumen} | ${d.judul} | Berlaku: ${d.tanggalBerlaku} | ${safeStr(d.ringkasan || '', 120)}${d.fileUrl ? ` | Link: ${d.fileUrl}` : ''}`;
      docMatches.push({ label: text, score: scoreKeywordMatch(text, tokens) + 1 });
    }
  }
  if (scopes.publications && raw.publications?.length) {
    for (const p of raw.publications) {
      const text = `[Publikasi/${p.kategori}] ${p.judul} | Tgl: ${p.tanggalKegiatan} | Lokasi: ${p.lokasi} | PIC: ${p.penanggungJawab || '-'} | ${safeStr(p.ringkasan || p.konten || '', 140)}`;
      docMatches.push({ label: text, score: scoreKeywordMatch(text, tokens) + 1 });
    }
  }
  if (scopes.ksf && raw.ksfList?.length) {
    for (const k of raw.ksfList) {
      const text = `[KSF] ${k.judulMateri} | Pemateri: ${k.namaPemateri} | Tgl: ${k.tanggalPelaksanaan} | Metode: ${k.metodePelaksanaan}`;
      docMatches.push({ label: text, score: scoreKeywordMatch(text, tokens) });
    }
  }
  if (scopes.cop && raw.copList?.length) {
    for (const c of raw.copList) {
      const text = `[CoP] ${c.judulTopik} | Leader: ${c.namaLeader} | Bidang: ${c.bidang} | Tgl: ${c.tanggalPelaksanaan}`;
      docMatches.push({ label: text, score: scoreKeywordMatch(text, tokens) });
    }
  }
  if (scopes.inovasi && raw.inovasiList?.length) {
    for (const i of raw.inovasiList) {
      const text = `[Inovasi] ${i.judulInovasi} (${i.kategoriInovasi}) | Inovator: ${i.inovator1}${i.inovator2 ? `, ${i.inovator2}` : ''}`;
      docMatches.push({ label: text, score: scoreKeywordMatch(text, tokens) });
    }
  }

  docMatches.sort((a, b) => b.score - a.score);
  if (docMatches.length > 0) {
    lines.push(
      `Total Dokumen/Publikasi Terindeks: ${docMatches.length}. Sampel/Paling Relevan:\n` +
        docMatches
          .slice(0, 28)
          .map((m) => `- ${m.label}`)
          .join('\n')
    );
  } else {
    lines.push('Belum ada dokumen knowledge base aktif yang diizinkan pada scope saat ini.');
  }

  return lines.join('\n').slice(0, 110000);
}
