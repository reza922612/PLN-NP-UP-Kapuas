import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { logActivity } from '../lib/activityLogger';
import { buildFormationDedupeKey } from '../lib/ftkEngine';
import {
  FtkFormationRecord,
  SppdUnitWork,
  WlaActivity,
  WlaAuditAction,
  WlaAuditEntityType,
  WlaAuditLogEntry,
  WlaFulfillmentRecommendation,
  WlaRiskItem,
  WlaStudy,
  WlaStudyStatus,
  WlaWorkTimeParams,
} from '../types';
import {
  DEFAULT_WLA_WORKTIME_PARAMS,
  WLA_SEED_ACTIVITIES,
  WLA_SEED_RISKS,
} from '../data/wlaConstants';
import {
  buildWlaActivityDedupeKey,
  computeActivityWorkhourMinutes,
  computeRiskScoreAndLevel,
  WlaJabatanEvaluation,
} from '../lib/wlaEngine';
import {
  ParsedWlaWorkbookSheet,
  ValidatedWlaActivityImportRow,
  ValidatedWlaRiskImportRow,
} from '../lib/wlaExcelImport';

const clampStr = (val: unknown, max: number, fallback = ''): string => {
  const s = String(val ?? '').trim();
  if (!s) return fallback;
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
};

const safeJsonSnapshot = (obj: unknown): string | null => {
  if (!obj) return null;
  try {
    const clean = JSON.stringify(obj);
    return clean.length > 15500 ? `${clean.slice(0, 15450)}...` : clean;
  } catch {
    return null;
  }
};

const genDocId = (prefix: string): string => {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
};

export type WlaExcelImportMode = 'merge' | 'replace_study' | 'new_study';

export interface WlaImportCommitResult {
  studyId: string;
  createdActivities: number;
  updatedActivities: number;
  deletedActivities: number;
  createdRisks: number;
  updatedSimulasi: boolean;
  skippedErrors: number;
}

export const useWla = (enabled: boolean = true) => {
  const { user, profile } = useAuth();
  const [studies, setStudies] = useState<WlaStudy[]>([]);
  const [workTimeParamsList, setWorkTimeParamsList] = useState<WlaWorkTimeParams[]>([]);
  const [activities, setActivities] = useState<WlaActivity[]>([]);
  const [risks, setRisks] = useState<WlaRiskItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<WlaAuditLogEntry[]>([]);
  const [recommendations, setRecommendations] = useState<WlaFulfillmentRecommendation[]>([]);
  const [ftkFormations, setFtkFormations] = useState<FtkFormationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const canManage = profile?.role === 'admin' || profile?.role === 'super_admin';
  const isSuperAdmin = profile?.role === 'super_admin';

  useEffect(() => {
    if (!enabled || !user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let pending = 7;
    const markReady = () => {
      pending -= 1;
      if (pending <= 0) setLoading(false);
    };

    const unsubStudies = onSnapshot(
      query(collection(db, 'wla_studies'), orderBy('tahunKajian', 'desc')),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as WlaStudy) }));
        rows.sort((a, b) => b.tahunKajian - a.tahunKajian || b.versionNumber - a.versionNumber);
        setStudies(rows);
        markReady();
      },
      (err) => {
        console.warn('WLA studies listener warning:', err.message);
        markReady();
      }
    );

    const unsubParams = onSnapshot(
      collection(db, 'wla_worktime_params'),
      (snap) => {
        setWorkTimeParamsList(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as WlaWorkTimeParams) }))
        );
        markReady();
      },
      (err) => {
        console.warn('WLA worktime params listener warning:', err.message);
        markReady();
      }
    );

    const unsubActivities = onSnapshot(
      query(collection(db, 'wla_activities'), orderBy('nomorUrut', 'asc')),
      (snap) => {
        setActivities(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as WlaActivity) }))
        );
        markReady();
      },
      (err) => {
        console.warn('WLA activities listener warning:', err.message);
        markReady();
      }
    );

    const unsubRisks = onSnapshot(
      query(collection(db, 'wla_risk_analyses'), orderBy('nomorUrut', 'asc')),
      (snap) => {
        setRisks(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as WlaRiskItem) }))
        );
        markReady();
      },
      (err) => {
        console.warn('WLA risks listener warning:', err.message);
        markReady();
      }
    );

    const unsubRecommendations = onSnapshot(
      collection(db, 'wla_recommendations'),
      (snap) => {
        setRecommendations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as WlaFulfillmentRecommendation) }))
        );
        markReady();
      },
      (err) => {
        console.warn('WLA recommendations listener warning:', err.message);
        markReady();
      }
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'wla_audit_logs'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as WlaAuditLogEntry) }))
        );
        markReady();
      },
      (err) => {
        console.warn('WLA audit listener warning:', err.message);
        markReady();
      }
    );

    const unsubFtk = onSnapshot(
      query(collection(db, 'ftk_formations'), orderBy('nomorUrut', 'asc')),
      (snap) => {
        setFtkFormations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as FtkFormationRecord) }))
        );
        markReady();
      },
      (err) => {
        console.warn('WLA FTK read listener warning:', err.message);
        markReady();
      }
    );

    return () => {
      unsubStudies();
      unsubParams();
      unsubActivities();
      unsubRisks();
      unsubRecommendations();
      unsubAudit();
      unsubFtk();
    };
  }, [enabled, user]);

  const getActorMeta = useCallback(() => {
    const currentUser = auth.currentUser;
    return {
      uid: currentUser?.uid || profile?.uid || '',
      name: clampStr(
        profile?.displayName || currentUser?.displayName || currentUser?.email?.split('@')[0],
        256,
        'Admin SIMAP'
      ),
      email: clampStr(
        currentUser?.email || profile?.email,
        256,
        'admin@plnnusantarapower.co.id'
      ),
    };
  }, [profile]);

  const appendAuditToBatch = (
    batch: ReturnType<typeof writeBatch>,
    params: {
      studyId?: string | null;
      action: WlaAuditAction;
      entityType: WlaAuditEntityType;
      entityId: string;
      entityLabel: string;
      changeSummary: string;
      beforeData?: unknown;
      afterData?: unknown;
    }
  ) => {
    const actor = getActorMeta();
    const auditId = genDocId('wlaaudit');
    batch.set(doc(db, 'wla_audit_logs', auditId), {
      auditId,
      studyId: params.studyId ? clampStr(params.studyId, 128) : null,
      action: params.action,
      entityType: params.entityType,
      entityId: clampStr(params.entityId, 128, 'unknown'),
      entityLabel: clampStr(params.entityLabel, 256, 'Item WLA'),
      changeSummary: clampStr(params.changeSummary, 512, 'Perubahan data WLA'),
      beforeDataJson: safeJsonSnapshot(params.beforeData),
      afterDataJson: safeJsonSnapshot(params.afterData),
      actorUid: actor.uid,
      actorName: actor.name,
      actorEmail: actor.email,
      createdAt: serverTimestamp(),
    });
  };

  const assertStudyEditable = (studyId: string) => {
    const st = studies.find((s) => s.studyId === studyId);
    if (st && st.status === 'Final' && !isSuperAdmin) {
      throw new Error(
        'Kajian ini berstatus Final dan terkunci. Buat versi revisi baru untuk melakukan perubahan.'
      );
    }
  };

  const seedDefaultStudy = async (): Promise<string> => {
    if (!canManage) throw new Error('Akses ditolak: hanya Admin/Super Admin.');
    const actor = getActorMeta();
    const studyId = genDocId('wlastudy');
    const tahunKajian = new Date().getFullYear() >= 2026 ? new Date().getFullYear() : 2026;
    const todayStr = new Date().toISOString().slice(0, 10);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'wla_studies', studyId), {
        studyId,
        title: `Kajian WLA UP Kapuas & Unit Layanan ${tahunKajian}`,
        tahunKajian,
        versiKajian: 'v1.0',
        versionNumber: 1,
        status: 'Draft',
        picPenyusun: actor.name,
        reviewer: null,
        tanggalKajian: todayStr,
        catatanPerubahan: 'Inisiasi dataset standar WLA UP Kapuas dan 4 Unit Layanan.',
        parentStudyId: null,
        unitScopeLabel: 'UP Kapuas & 4 Unit Layanan',
        finalizedByUid: null,
        finalizedByName: null,
        finalizedAt: null,
        createdByUid: actor.uid,
        createdByName: actor.name,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'wla_worktime_params', studyId), {
        paramId: studyId,
        studyId,
        ...DEFAULT_WLA_WORKTIME_PARAMS,
        tahunKajian,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      WLA_SEED_ACTIVITIES.forEach((tpl, idx) => {
        const activityId = genDocId('wlaact');
        const dedupeKey = buildWlaActivityDedupeKey(
          studyId,
          tpl.unitKerja,
          tpl.bidang,
          tpl.namaJabatan,
          tpl.namaAktivitas
        );
        const totalWorkhourMenit = computeActivityWorkhourMinutes(
          tpl.frekuensiPerTahun,
          tpl.waktuMenit,
          tpl.jumlahPersonelDibutuhkan
        );
        batch.set(doc(db, 'wla_activities', activityId), {
          activityId,
          studyId,
          dedupeKey,
          nomorUrut: idx + 1,
          unitKerja: tpl.unitKerja,
          bidang: tpl.bidang,
          subBidang: tpl.subBidang,
          namaJabatan: tpl.namaJabatan,
          jenjangJabatan: tpl.jenjangJabatan,
          positionGrade: tpl.positionGrade,
          uraianJabatan: tpl.uraianJabatan,
          targetKinerja: tpl.targetKinerja,
          namaAktivitas: tpl.namaAktivitas,
          frekuensiPerTahun: tpl.frekuensiPerTahun,
          satuanPekerjaan: tpl.satuanPekerjaan,
          waktuMenit: tpl.waktuMenit,
          jumlahPersonelDibutuhkan: tpl.jumlahPersonelDibutuhkan,
          hasilKerjaOutput: tpl.hasilKerjaOutput,
          totalWorkhourMenit,
          keterangan: tpl.keterangan || null,
          isActive: true,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      WLA_SEED_RISKS.forEach((rk, idx) => {
        const riskId = genDocId('wlarisk');
        const { score, level } = computeRiskScoreAndLevel(rk.likelihood, rk.impact);
        batch.set(doc(db, 'wla_risk_analyses', riskId), {
          riskId,
          studyId,
          nomorUrut: idx + 1,
          unitKerja: rk.unitKerja,
          bidang: rk.bidang,
          namaJabatan: rk.namaJabatan,
          risikoBebanKerja: rk.risikoBebanKerja,
          penyebabRisiko: rk.penyebabRisiko,
          dampak: rk.dampak,
          mitigasi: rk.mitigasi,
          kategoriMitigasi: rk.kategoriMitigasi,
          pic: rk.pic,
          statusMitigasi: rk.statusMitigasi,
          likelihood: rk.likelihood,
          impact: rk.impact,
          riskScore: score,
          riskLevel: level,
          keterangan: rk.keterangan || null,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      appendAuditToBatch(batch, {
        studyId,
        action: 'CREATE',
        entityType: 'study',
        entityId: studyId,
        entityLabel: `Kajian WLA UP Kapuas ${tahunKajian} (v1.0)`,
        changeSummary: `Membuat kajian baseline WLA dengan ${WLA_SEED_ACTIVITIES.length} aktivitas standar dan ${WLA_SEED_RISKS.length} identifikasi risiko.`,
        afterData: {
          studyId,
          tahunKajian,
          seedActivities: WLA_SEED_ACTIVITIES.length,
          seedRisks: WLA_SEED_RISKS.length,
        },
      });

      await batch.commit();
      await logActivity({
        action: 'CREATE',
        entityType: 'wla',
        entityId: studyId,
        entityName: `Kajian WLA ${tahunKajian} (v1.0)`,
        description: `Menginisialisasi dataset standar WLA UP Kapuas (${WLA_SEED_ACTIVITIES.length} aktivitas, ${WLA_SEED_RISKS.length} risiko).`,
      });
      return studyId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'wla_studies');
      return '';
    }
  };

  const createStudy = async (input: {
    title: string;
    tahunKajian: number;
    picPenyusun: string;
    reviewer?: string | null;
    tanggalKajian: string;
    catatanPerubahan?: string | null;
    unitScopeLabel?: string;
  }): Promise<string> => {
    if (!canManage) throw new Error('Akses ditolak: hanya Admin/Super Admin.');
    const actor = getActorMeta();
    const studyId = genDocId('wlastudy');
    const tahun = Math.max(2024, Math.min(2050, Math.round(input.tahunKajian || 2026)));
    const sameYearMax = studies
      .filter((s) => s.tahunKajian === tahun)
      .reduce((max, s) => Math.max(max, s.versionNumber || 0), 0);
    const nextVersionNumber = sameYearMax + 1;
    const versiKajian = `v${nextVersionNumber}.0`;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'wla_studies', studyId), {
        studyId,
        title: clampStr(input.title, 256, `Kajian WLA ${tahun}`),
        tahunKajian: tahun,
        versiKajian,
        versionNumber: nextVersionNumber,
        status: 'Draft',
        picPenyusun: clampStr(input.picPenyusun, 256, actor.name),
        reviewer: input.reviewer ? clampStr(input.reviewer, 256) : null,
        tanggalKajian: clampStr(input.tanggalKajian, 32, new Date().toISOString().slice(0, 10)),
        catatanPerubahan: input.catatanPerubahan ? clampStr(input.catatanPerubahan, 1000) : null,
        parentStudyId: null,
        unitScopeLabel: clampStr(input.unitScopeLabel, 256, 'UP Kapuas & 4 Unit Layanan'),
        finalizedByUid: null,
        finalizedByName: null,
        finalizedAt: null,
        createdByUid: actor.uid,
        createdByName: actor.name,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'wla_worktime_params', studyId), {
        paramId: studyId,
        studyId,
        ...DEFAULT_WLA_WORKTIME_PARAMS,
        tahunKajian: tahun,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      appendAuditToBatch(batch, {
        studyId,
        action: 'CREATE',
        entityType: 'study',
        entityId: studyId,
        entityLabel: `${clampStr(input.title, 200)} (${versiKajian})`,
        changeSummary: `Membuat kajian WLA baru untuk tahun ${tahun} (${versiKajian}).`,
      });

      await batch.commit();
      await logActivity({
        action: 'CREATE',
        entityType: 'wla',
        entityId: studyId,
        entityName: clampStr(input.title, 200),
        description: `Membuat kajian WLA baru ${tahun} (${versiKajian})`,
      });
      return studyId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `wla_studies/${studyId}`);
      return '';
    }
  };

  const cloneStudyAsNewVersion = async (
    sourceStudy: WlaStudy,
    options?: {
      title?: string;
      tahunKajian?: number;
      catatanPerubahan?: string;
      picPenyusun?: string;
    }
  ): Promise<string> => {
    if (!canManage) throw new Error('Akses ditolak: hanya Admin/Super Admin.');
    const actor = getActorMeta();
    const newStudyId = genDocId('wlastudy');
    const targetYear = options?.tahunKajian
      ? Math.max(2024, Math.min(2050, Math.round(options.tahunKajian)))
      : sourceStudy.tahunKajian;

    const maxVer = studies
      .filter((s) => s.tahunKajian === targetYear)
      .reduce((max, s) => Math.max(max, s.versionNumber || 0), 0);
    const nextVersionNumber = maxVer + 1;
    const versiKajian = `v${nextVersionNumber}.0`;
    const newTitle = clampStr(
      options?.title || `${sourceStudy.title.replace(/\s*\(Revisi.*?\)$/i, '')} (${versiKajian})`,
      256
    );

    const sourceParams =
      workTimeParamsList.find((p) => p.studyId === sourceStudy.studyId) ||
      DEFAULT_WLA_WORKTIME_PARAMS;
    const sourceActs = activities.filter((a) => a.studyId === sourceStudy.studyId);
    const sourceRisks = risks.filter((r) => r.studyId === sourceStudy.studyId);

    try {
      // Commit study + params first so subsequent chunked batches pass parent status rules cleanly
      const headBatch = writeBatch(db);
      headBatch.set(doc(db, 'wla_studies', newStudyId), {
        studyId: newStudyId,
        title: newTitle,
        tahunKajian: targetYear,
        versiKajian,
        versionNumber: nextVersionNumber,
        status: 'Draft',
        picPenyusun: clampStr(options?.picPenyusun || actor.name, 256),
        reviewer: sourceStudy.reviewer || null,
        tanggalKajian: new Date().toISOString().slice(0, 10),
        catatanPerubahan: clampStr(
          options?.catatanPerubahan ||
            `Revisi dari ${sourceStudy.title} (${sourceStudy.versiKajian}).`,
          1000
        ),
        parentStudyId: sourceStudy.studyId,
        unitScopeLabel: sourceStudy.unitScopeLabel || 'UP Kapuas & 4 Unit Layanan',
        finalizedByUid: null,
        finalizedByName: null,
        finalizedAt: null,
        createdByUid: actor.uid,
        createdByName: actor.name,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      headBatch.set(doc(db, 'wla_worktime_params', newStudyId), {
        paramId: newStudyId,
        studyId: newStudyId,
        tahunKajian: targetYear,
        hariKerjaPertahun: sourceParams.hariKerjaPertahun,
        cutiTahunan: sourceParams.cutiTahunan,
        cutiBesar: sourceParams.cutiBesar,
        hariLiburNasional: sourceParams.hariLiburNasional,
        estimasiSppdDinasLuar: sourceParams.estimasiSppdDinasLuar,
        upacaraNasional: sourceParams.upacaraNasional,
        kegiatanRutinPerusahaan: sourceParams.kegiatanRutinPerusahaan,
        kelonggaranPribadiPct: sourceParams.kelonggaranPribadiPct,
        jamKerjaPerHari: sourceParams.jamKerjaPerHari,
        menitKerjaPerHari: sourceParams.menitKerjaPerHari,
        metodePembulatan: sourceParams.metodePembulatan,
        skenarioLabel: sourceParams.skenarioLabel || null,
        bidangOverrides: sourceParams.bidangOverrides || [],
        catatanSimulasi: sourceParams.catatanSimulasi || null,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await headBatch.commit();

      const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
      sourceActs.forEach((act) => {
        const activityId = genDocId('wlaact');
        const dedupeKey = buildWlaActivityDedupeKey(
          newStudyId,
          act.unitKerja,
          act.bidang,
          act.namaJabatan,
          act.namaAktivitas,
          act.lokasiPembangkit
        );
        ops.push((b) => {
          b.set(doc(db, 'wla_activities', activityId), {
            activityId,
            studyId: newStudyId,
            dedupeKey,
            nomorUrut: act.nomorUrut,
            unitKerja: act.unitKerja,
            bidang: act.bidang,
            subBidang: act.subBidang,
            lokasiPembangkit: act.lokasiPembangkit || null,
            kategoriAktivitas: act.kategoriAktivitas || null,
            namaJabatan: act.namaJabatan,
            jenjangJabatan: act.jenjangJabatan,
            positionGrade: act.positionGrade,
            roleMul: act.roleMul || null,
            roleTeamLeader: act.roleTeamLeader || null,
            roleStaff: act.roleStaff || null,
            uraianJabatan: act.uraianJabatan,
            targetKinerja: act.targetKinerja,
            namaAktivitas: act.namaAktivitas,
            frekuensiPerTahun: act.frekuensiPerTahun,
            satuanPekerjaan: act.satuanPekerjaan,
            waktuMenit: act.waktuMenit,
            jumlahPersonelDibutuhkan: act.jumlahPersonelDibutuhkan,
            hasilKerjaOutput: act.hasilKerjaOutput,
            totalWorkhourMenit: act.totalWorkhourMenit,
            keterangan: act.keterangan || null,
            isActive: act.isActive !== false,
            createdByUid: actor.uid,
            createdByName: actor.name,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      });

      sourceRisks.forEach((rk) => {
        const riskId = genDocId('wlarisk');
        ops.push((b) => {
          b.set(doc(db, 'wla_risk_analyses', riskId), {
            riskId,
            studyId: newStudyId,
            nomorUrut: rk.nomorUrut,
            unitKerja: rk.unitKerja,
            bidang: rk.bidang,
            lokasiPembangkit: rk.lokasiPembangkit || null,
            namaJabatan: rk.namaJabatan,
            risikoBebanKerja: rk.risikoBebanKerja,
            penyebabRisiko: rk.penyebabRisiko,
            dampak: rk.dampak,
            mitigasi: rk.mitigasi,
            rekomendasiTindakLanjut: rk.rekomendasiTindakLanjut || null,
            gapPersonel: rk.gapPersonel ?? null,
            kategoriMitigasi: rk.kategoriMitigasi,
            pic: rk.pic,
            statusMitigasi: rk.statusMitigasi,
            likelihood: rk.likelihood,
            impact: rk.impact,
            riskScore: rk.riskScore,
            riskLevel: rk.riskLevel,
            keterangan: rk.keterangan || null,
            createdByUid: actor.uid,
            createdByName: actor.name,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      });

      const CHUNK = 380;
      for (let i = 0; i < Math.max(1, ops.length); i += CHUNK) {
        const batch = writeBatch(db);
        ops.slice(i, i + CHUNK).forEach((fn) => fn(batch));
        if (i + CHUNK >= ops.length) {
          appendAuditToBatch(batch, {
            studyId: newStudyId,
            action: 'VERSION_CLONE',
            entityType: 'study',
            entityId: newStudyId,
            entityLabel: `${newTitle}`,
            changeSummary: `Membuat revisi baru ${versiKajian} dari ${sourceStudy.title} (${sourceStudy.versiKajian}) dengan ${sourceActs.length} aktivitas & ${sourceRisks.length} risiko.`,
            beforeData: {
              parentStudyId: sourceStudy.studyId,
              parentVersi: sourceStudy.versiKajian,
            },
            afterData: {
              newStudyId,
              versiKajian,
              activitiesCopied: sourceActs.length,
              risksCopied: sourceRisks.length,
            },
          });
        }
        await batch.commit();
      }

      await logActivity({
        action: 'CREATE',
        entityType: 'wla',
        entityId: newStudyId,
        entityName: newTitle,
        description: `Membuat revisi kajian WLA ${versiKajian} (${sourceActs.length} aktivitas disalin).`,
      });

      return newStudyId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `wla_studies/${newStudyId}`);
      return '';
    }
  };

  const updateStudyMetadataAndStatus = async (
    study: WlaStudy,
    patch: {
      title?: string;
      status?: WlaStudyStatus;
      picPenyusun?: string;
      reviewer?: string | null;
      tanggalKajian?: string;
      catatanPerubahan?: string | null;
      catatanValidasi?: string | null;
      unitScopeLabel?: string;
    }
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    if (study.status === 'Final' && !isSuperAdmin) {
      throw new Error('Kajian Final terkunci. Hanya Super Admin yang dapat membuka kembali atau ubah lewat Revisi Baru.');
    }
    const actor = getActorMeta();
    const nextStatus = patch.status || study.status;
    const isApproving = nextStatus === 'Disetujui' && study.status !== 'Disetujui';
    const isFinalizing = nextStatus === 'Final' && study.status !== 'Final';

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'wla_studies', study.studyId), {
        studyId: study.studyId,
        title: clampStr(patch.title ?? study.title, 256, study.title),
        tahunKajian: study.tahunKajian,
        versiKajian: study.versiKajian,
        versionNumber: study.versionNumber,
        status: nextStatus,
        picPenyusun: clampStr(patch.picPenyusun ?? study.picPenyusun, 256, actor.name),
        reviewer:
          patch.reviewer !== undefined
            ? patch.reviewer
              ? clampStr(patch.reviewer, 256)
              : null
            : study.reviewer || null,
        tanggalKajian: clampStr(patch.tanggalKajian ?? study.tanggalKajian, 32),
        catatanPerubahan:
          patch.catatanPerubahan !== undefined
            ? patch.catatanPerubahan
              ? clampStr(patch.catatanPerubahan, 1000)
              : null
            : study.catatanPerubahan || null,
        catatanValidasi:
          patch.catatanValidasi !== undefined
            ? patch.catatanValidasi
              ? clampStr(patch.catatanValidasi, 1000)
              : null
            : study.catatanValidasi || null,
        parentStudyId: study.parentStudyId || null,
        unitScopeLabel: clampStr(patch.unitScopeLabel ?? study.unitScopeLabel, 256, 'UP Kapuas & 4 Unit Layanan'),
        approvedByUid: isApproving
          ? actor.uid
          : nextStatus === 'Disetujui' || nextStatus === 'Final'
          ? study.approvedByUid || null
          : null,
        approvedByName: isApproving
          ? actor.name
          : nextStatus === 'Disetujui' || nextStatus === 'Final'
          ? study.approvedByName || null
          : null,
        approvedAt: isApproving
          ? new Date().toISOString()
          : nextStatus === 'Disetujui' || nextStatus === 'Final'
          ? study.approvedAt || null
          : null,
        finalizedByUid: isFinalizing
          ? actor.uid
          : nextStatus === 'Final'
          ? study.finalizedByUid || actor.uid
          : null,
        finalizedByName: isFinalizing
          ? actor.name
          : nextStatus === 'Final'
          ? study.finalizedByName || actor.name
          : null,
        finalizedAt: isFinalizing
          ? new Date().toISOString()
          : nextStatus === 'Final'
          ? study.finalizedAt || new Date().toISOString()
          : null,
        createdByUid: study.createdByUid,
        createdByName: study.createdByName,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        createdAt: study.createdAt,
        updatedAt: serverTimestamp(),
      });

      appendAuditToBatch(batch, {
        studyId: study.studyId,
        action: nextStatus !== study.status ? 'STATUS_CHANGE' : 'UPDATE',
        entityType: 'study',
        entityId: study.studyId,
        entityLabel: `${clampStr(patch.title ?? study.title, 200)} (${study.versiKajian})`,
        changeSummary:
          nextStatus !== study.status
            ? `Mengubah status kajian dari ${study.status} menjadi ${nextStatus}.`
            : `Memperbarui metadata kajian WLA ${study.versiKajian}.`,
        beforeData: { status: study.status, title: study.title, reviewer: study.reviewer },
        afterData: { status: nextStatus, title: patch.title ?? study.title, reviewer: patch.reviewer },
      });

      await batch.commit();
      await logActivity({
        action: 'UPDATE',
        entityType: 'wla',
        entityId: study.studyId,
        entityName: study.title,
        description: `Memperbarui kajian WLA (${study.versiKajian}) → Status: ${nextStatus}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `wla_studies/${study.studyId}`);
    }
  };

  const saveWorkTimeParams = async (
    studyId: string,
    input: Omit<
      WlaWorkTimeParams,
      'id' | 'paramId' | 'studyId' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: WlaWorkTimeParams | null
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    assertStudyEditable(studyId);
    const actor = getActorMeta();

    const jamKerjaPerHari = Math.max(1, Math.min(24, Number(input.jamKerjaPerHari) || 8));
    const menitKerjaPerHari = Math.round(jamKerjaPerHari * 60);

    const cleanFields = {
      paramId: studyId,
      studyId,
      tahunKajian: Math.max(2024, Math.min(2050, Math.round(Number(input.tahunKajian) || 2026))),
      hariKerjaPertahun: Math.max(1, Math.min(366, Math.round(Number(input.hariKerjaPertahun) || 260))),
      cutiTahunan: Math.max(0, Math.min(100, Math.round(Number(input.cutiTahunan) || 0))),
      cutiBesar: Math.max(0, Math.min(100, Math.round(Number(input.cutiBesar) || 0))),
      hariLiburNasional: Math.max(0, Math.min(100, Math.round(Number(input.hariLiburNasional) || 0))),
      estimasiSppdDinasLuar: Math.max(0, Math.min(200, Math.round(Number(input.estimasiSppdDinasLuar) || 0))),
      upacaraNasional: Math.max(0, Math.min(60, Math.round(Number(input.upacaraNasional) || 0))),
      kegiatanRutinPerusahaan: Math.max(0, Math.min(120, Math.round(Number(input.kegiatanRutinPerusahaan) || 0))),
      kelonggaranPribadiPct: Math.max(0, Math.min(50, Number(input.kelonggaranPribadiPct) || 0)),
      jamKerjaPerHari,
      menitKerjaPerHari,
      metodePembulatan: input.metodePembulatan || 'ceil',
      skenarioLabel: input.skenarioLabel ? clampStr(input.skenarioLabel, 128) : null,
      bidangOverrides: Array.isArray(input.bidangOverrides) ? input.bidangOverrides.slice(0, 50) : [],
      catatanSimulasi: input.catatanSimulasi ? clampStr(input.catatanSimulasi, 1000) : null,
      updatedByUid: actor.uid,
      updatedByName: actor.name,
    };

    try {
      const batch = writeBatch(db);
      const ref = doc(db, 'wla_worktime_params', studyId);
      if (existing) {
        batch.update(ref, {
          ...cleanFields,
          createdAt: existing.createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...cleanFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      appendAuditToBatch(batch, {
        studyId,
        action: 'PARAMS',
        entityType: 'worktime_params',
        entityId: studyId,
        entityLabel: `Simulasi Waktu Kerja (${cleanFields.tahunKajian})`,
        changeSummary: `Memperbarui parameter SIMULASI (Hari Kerja: ${cleanFields.hariKerjaPertahun}, Allowance: ${cleanFields.kelonggaranPribadiPct}%, Pembulatan: ${cleanFields.metodePembulatan}).`,
        beforeData: existing
          ? {
              hariKerjaPertahun: existing.hariKerjaPertahun,
              cutiTahunan: existing.cutiTahunan,
              kelonggaranPribadiPct: existing.kelonggaranPribadiPct,
              metodePembulatan: existing.metodePembulatan,
            }
          : null,
        afterData: {
          hariKerjaPertahun: cleanFields.hariKerjaPertahun,
          cutiTahunan: cleanFields.cutiTahunan,
          kelonggaranPribadiPct: cleanFields.kelonggaranPribadiPct,
          metodePembulatan: cleanFields.metodePembulatan,
        },
      });

      await batch.commit();
      await logActivity({
        action: 'UPDATE',
        entityType: 'wla',
        entityId: studyId,
        entityName: `Simulasi Waktu Kerja WLA ${cleanFields.tahunKajian}`,
        description: `Memperbarui parameter simulasi waktu kerja efektif WLA.`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `wla_worktime_params/${studyId}`);
    }
  };

  const saveActivity = async (
    studyId: string,
    input: Omit<
      WlaActivity,
      | 'id'
      | 'activityId'
      | 'studyId'
      | 'dedupeKey'
      | 'totalWorkhourMenit'
      | 'createdByUid'
      | 'createdByName'
      | 'updatedByUid'
      | 'updatedByName'
      | 'createdAt'
      | 'updatedAt'
    >,
    existing?: WlaActivity | null
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    assertStudyEditable(studyId);
    const actor = getActorMeta();
    const activityId = existing?.activityId || genDocId('wlaact');

    const freq = Math.max(0, Math.min(1000000, Number(input.frekuensiPerTahun) || 0));
    const waktu = Math.max(0, Math.min(100000, Number(input.waktuMenit) || 0));
    const personel = Math.max(0, Math.min(500, Number(input.jumlahPersonelDibutuhkan) || 0));
    const totalWorkhourMenit = computeActivityWorkhourMinutes(freq, waktu, personel);

    const dedupeKey = buildWlaActivityDedupeKey(
      studyId,
      input.unitKerja,
      input.bidang,
      input.namaJabatan,
      input.namaAktivitas,
      input.lokasiPembangkit
    );

    const studyActCount = activities.filter((a) => a.studyId === studyId).length;
    const cleanFields = {
      activityId,
      studyId,
      dedupeKey,
      nomorUrut: Math.max(0, Math.min(100000, Number(input.nomorUrut) || studyActCount + 1)),
      unitKerja: input.unitKerja,
      bidang: clampStr(input.bidang, 256, 'Bidang Operasi'),
      subBidang: clampStr(input.subBidang, 256, '-'),
      lokasiPembangkit: input.lokasiPembangkit ? clampStr(input.lokasiPembangkit, 160) : null,
      kategoriAktivitas: input.kategoriAktivitas ? clampStr(input.kategoriAktivitas, 160) : 'Aktivitas Rutin',
      namaJabatan: clampStr(input.namaJabatan, 256),
      jenjangJabatan: clampStr(input.jenjangJabatan, 128, 'Pelaksana / Operator'),
      positionGrade: clampStr(input.positionGrade, 64, '-'),
      roleMul: input.roleMul ? clampStr(input.roleMul, 160) : null,
      roleTeamLeader: input.roleTeamLeader ? clampStr(input.roleTeamLeader, 160) : null,
      roleStaff: input.roleStaff ? clampStr(input.roleStaff, 160) : null,
      uraianJabatan: clampStr(input.uraianJabatan, 1000, ''),
      targetKinerja: clampStr(input.targetKinerja, 500, ''),
      namaAktivitas: clampStr(input.namaAktivitas, 500),
      frekuensiPerTahun: freq,
      satuanPekerjaan: clampStr(input.satuanPekerjaan, 128, 'Kegiatan'),
      waktuMenit: waktu,
      jumlahPersonelDibutuhkan: personel,
      hasilKerjaOutput: clampStr(input.hasilKerjaOutput, 500, ''),
      totalWorkhourMenit,
      keterangan: input.keterangan ? clampStr(input.keterangan, 1000) : null,
      isActive: input.isActive !== false,
    };

    try {
      const batch = writeBatch(db);
      const ref = doc(db, 'wla_activities', activityId);
      if (existing) {
        batch.update(ref, {
          ...cleanFields,
          createdByUid: existing.createdByUid,
          createdByName: existing.createdByName,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: existing.createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...cleanFields,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      appendAuditToBatch(batch, {
        studyId,
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'activity',
        entityId: activityId,
        entityLabel: `${cleanFields.namaAktivitas.slice(0, 80)} (${cleanFields.namaJabatan})`,
        changeSummary: `${existing ? 'Memperbarui' : 'Menambahkan'} aktivitas WLA pada ${cleanFields.namaJabatan} · ${cleanFields.unitKerja} (${totalWorkhourMenit} menit/thn).`,
        beforeData: existing
          ? {
              namaAktivitas: existing.namaAktivitas,
              frekuensiPerTahun: existing.frekuensiPerTahun,
              waktuMenit: existing.waktuMenit,
              jumlahPersonelDibutuhkan: existing.jumlahPersonelDibutuhkan,
              totalWorkhourMenit: existing.totalWorkhourMenit,
            }
          : null,
        afterData: {
          namaAktivitas: cleanFields.namaAktivitas,
          frekuensiPerTahun: cleanFields.frekuensiPerTahun,
          waktuMenit: cleanFields.waktuMenit,
          jumlahPersonelDibutuhkan: cleanFields.jumlahPersonelDibutuhkan,
          totalWorkhourMenit,
        },
      });

      await batch.commit();
      await logActivity({
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'wla',
        entityId: activityId,
        entityName: `${cleanFields.namaJabatan} — ${cleanFields.unitKerja}`,
        description: `${existing ? 'Memperbarui' : 'Menambahkan'} aktivitas WLA: ${cleanFields.namaAktivitas}`,
      });
    } catch (error) {
      handleFirestoreError(
        error,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `wla_activities/${activityId}`
      );
    }
  };

  const saveActivitiesBatch = async (
    studyId: string,
    inputs: Array<
      Omit<
        WlaActivity,
        | 'id'
        | 'activityId'
        | 'studyId'
        | 'dedupeKey'
        | 'totalWorkhourMenit'
        | 'createdByUid'
        | 'createdByName'
        | 'updatedByUid'
        | 'updatedByName'
        | 'createdAt'
        | 'updatedAt'
      >
    >
  ): Promise<number> => {
    if (!canManage) throw new Error('Akses ditolak.');
    if (inputs.length === 0) return 0;
    assertStudyEditable(studyId);
    const actor = getActorMeta();
    const baseNo =
      activities
        .filter((a) => a.studyId === studyId)
        .reduce((m, a) => Math.max(m, a.nomorUrut || 0), 0) + 1;

    try {
      const CHUNK = 380;
      let totalSaved = 0;
      for (let i = 0; i < inputs.length; i += CHUNK) {
        const batch = writeBatch(db);
        const slice = inputs.slice(i, i + CHUNK);
        slice.forEach((input, idx) => {
          const activityId = genDocId('wlaact');
          const freq = Math.max(0, Math.min(1000000, Number(input.frekuensiPerTahun) || 0));
          const waktu = Math.max(0, Math.min(100000, Number(input.waktuMenit) || 0));
          const personel = Math.max(0, Math.min(500, Number(input.jumlahPersonelDibutuhkan) || 0));
          const totalWorkhourMenit = computeActivityWorkhourMinutes(freq, waktu, personel);
          const dedupeKey = buildWlaActivityDedupeKey(
            studyId,
            input.unitKerja,
            input.bidang,
            input.namaJabatan,
            input.namaAktivitas,
            input.lokasiPembangkit
          );
          batch.set(doc(db, 'wla_activities', activityId), {
            activityId,
            studyId,
            dedupeKey,
            nomorUrut: Math.max(1, Math.min(100000, Number(input.nomorUrut) || baseNo + i + idx)),
            unitKerja: input.unitKerja,
            bidang: clampStr(input.bidang, 256, 'Bidang Operasi'),
            subBidang: clampStr(input.subBidang, 256, '-'),
            lokasiPembangkit: input.lokasiPembangkit ? clampStr(input.lokasiPembangkit, 160) : null,
            kategoriAktivitas: input.kategoriAktivitas ? clampStr(input.kategoriAktivitas, 160) : 'Aktivitas Rutin',
            namaJabatan: clampStr(input.namaJabatan, 256),
            jenjangJabatan: clampStr(input.jenjangJabatan, 128, 'Generalist 2'),
            positionGrade: clampStr(input.positionGrade, 64, '-'),
            roleMul: input.roleMul ? clampStr(input.roleMul, 160) : null,
            roleTeamLeader: input.roleTeamLeader ? clampStr(input.roleTeamLeader, 160) : null,
            roleStaff: input.roleStaff ? clampStr(input.roleStaff, 160) : null,
            uraianJabatan: clampStr(input.uraianJabatan, 1000, ''),
            targetKinerja: clampStr(input.targetKinerja, 500, ''),
            namaAktivitas: clampStr(input.namaAktivitas, 500),
            frekuensiPerTahun: freq,
            satuanPekerjaan: clampStr(input.satuanPekerjaan, 128, 'Kegiatan'),
            waktuMenit: waktu,
            jumlahPersonelDibutuhkan: personel,
            hasilKerjaOutput: clampStr(input.hasilKerjaOutput, 500, ''),
            totalWorkhourMenit,
            keterangan: input.keterangan ? clampStr(input.keterangan, 1000) : null,
            isActive: true,
            createdByUid: actor.uid,
            createdByName: actor.name,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          totalSaved += 1;
        });

        if (i + CHUNK >= inputs.length) {
          const first = inputs[0];
          appendAuditToBatch(batch, {
            studyId,
            action: 'CREATE',
            entityType: 'activity',
            entityId: studyId,
            entityLabel: `${first.namaJabatan} (${inputs.length} aktivitas)`,
            changeSummary: `Menambahkan ${inputs.length} aktivitas form template WLA pada ${first.namaJabatan} (${first.unitKerja}).`,
            afterData: {
              count: inputs.length,
              unitKerja: first.unitKerja,
              bidang: first.bidang,
              namaJabatan: first.namaJabatan,
            },
          });
        }
        await batch.commit();
      }

      const first = inputs[0];
      await logActivity({
        action: 'CREATE',
        entityType: 'wla',
        entityId: studyId,
        entityName: `${first.namaJabatan} — ${first.unitKerja}`,
        description: `Menambahkan ${inputs.length} aktivitas WLA via form template (${first.bidang}).`,
      });
      return totalSaved;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'wla_activities');
      return 0;
    }
  };

  const duplicateActivity = async (studyId: string, source: WlaActivity): Promise<void> => {
    const nextNo =
      activities
        .filter((a) => a.studyId === studyId)
        .reduce((max, a) => Math.max(max, a.nomorUrut || 0), 0) + 1;
    await saveActivity(studyId, {
      nomorUrut: nextNo,
      unitKerja: source.unitKerja,
      bidang: source.bidang,
      subBidang: source.subBidang,
      lokasiPembangkit: source.lokasiPembangkit || null,
      kategoriAktivitas: source.kategoriAktivitas || null,
      namaJabatan: source.namaJabatan,
      jenjangJabatan: source.jenjangJabatan,
      positionGrade: source.positionGrade,
      roleMul: source.roleMul || null,
      roleTeamLeader: source.roleTeamLeader || null,
      roleStaff: source.roleStaff || null,
      uraianJabatan: source.uraianJabatan,
      targetKinerja: source.targetKinerja,
      namaAktivitas: `${source.namaAktivitas} (Salinan)`,
      frekuensiPerTahun: source.frekuensiPerTahun,
      satuanPekerjaan: source.satuanPekerjaan,
      waktuMenit: source.waktuMenit,
      jumlahPersonelDibutuhkan: source.jumlahPersonelDibutuhkan,
      hasilKerjaOutput: source.hasilKerjaOutput,
      keterangan: source.keterangan || null,
      isActive: true,
    });
  };

  const deleteActivity = async (activity: WlaActivity): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    assertStudyEditable(activity.studyId);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'wla_activities', activity.activityId));
      appendAuditToBatch(batch, {
        studyId: activity.studyId,
        action: 'DELETE',
        entityType: 'activity',
        entityId: activity.activityId,
        entityLabel: `${activity.namaAktivitas.slice(0, 80)} (${activity.namaJabatan})`,
        changeSummary: `Menghapus aktivitas WLA dari ${activity.namaJabatan} (${activity.unitKerja}).`,
        beforeData: {
          unitKerja: activity.unitKerja,
          namaJabatan: activity.namaJabatan,
          namaAktivitas: activity.namaAktivitas,
          totalWorkhourMenit: activity.totalWorkhourMenit,
        },
      });
      await batch.commit();
      await logActivity({
        action: 'DELETE',
        entityType: 'wla',
        entityId: activity.activityId,
        entityName: `${activity.namaJabatan} — ${activity.unitKerja}`,
        description: `Menghapus aktivitas WLA: ${activity.namaAktivitas}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `wla_activities/${activity.activityId}`);
    }
  };

  const saveRiskItem = async (
    studyId: string,
    input: Omit<
      WlaRiskItem,
      | 'id'
      | 'riskId'
      | 'studyId'
      | 'riskScore'
      | 'riskLevel'
      | 'createdByUid'
      | 'createdByName'
      | 'updatedByUid'
      | 'updatedByName'
      | 'createdAt'
      | 'updatedAt'
    >,
    existing?: WlaRiskItem | null
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    assertStudyEditable(studyId);
    const actor = getActorMeta();
    const riskId = existing?.riskId || genDocId('wlarisk');
    const l = Math.max(1, Math.min(5, Math.round(Number(input.likelihood) || 1)));
    const i = Math.max(1, Math.min(5, Math.round(Number(input.impact) || 1)));
    const { score, level } = computeRiskScoreAndLevel(l, i);

    const studyRiskCount = risks.filter((r) => r.studyId === studyId).length;
    const cleanFields = {
      riskId,
      studyId,
      nomorUrut: Math.max(0, Math.min(100000, Number(input.nomorUrut) || studyRiskCount + 1)),
      unitKerja: input.unitKerja,
      bidang: clampStr(input.bidang, 256, 'Bidang Operasi'),
      lokasiPembangkit: input.lokasiPembangkit ? clampStr(input.lokasiPembangkit, 160) : null,
      namaJabatan: clampStr(input.namaJabatan, 256),
      risikoBebanKerja: clampStr(input.risikoBebanKerja, 500),
      penyebabRisiko: clampStr(input.penyebabRisiko, 800, '-'),
      dampak: clampStr(input.dampak, 800, '-'),
      mitigasi: clampStr(input.mitigasi, 1000),
      rekomendasiTindakLanjut: input.rekomendasiTindakLanjut ? clampStr(input.rekomendasiTindakLanjut, 1000) : null,
      gapPersonel: typeof input.gapPersonel === 'number' && Number.isFinite(input.gapPersonel) ? input.gapPersonel : null,
      kategoriMitigasi: input.kategoriMitigasi,
      pic: clampStr(input.pic, 256),
      statusMitigasi: input.statusMitigasi,
      likelihood: l,
      impact: i,
      riskScore: score,
      riskLevel: level,
      keterangan: input.keterangan ? clampStr(input.keterangan, 1000) : null,
    };

    try {
      const batch = writeBatch(db);
      const ref = doc(db, 'wla_risk_analyses', riskId);
      if (existing) {
        batch.update(ref, {
          ...cleanFields,
          createdByUid: existing.createdByUid,
          createdByName: existing.createdByName,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: existing.createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...cleanFields,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      appendAuditToBatch(batch, {
        studyId,
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'risk',
        entityId: riskId,
        entityLabel: `${cleanFields.namaJabatan} (${level} · ${score})`,
        changeSummary: `${existing ? 'Memperbarui' : 'Menambahkan'} analisis risiko beban kerja pada ${cleanFields.namaJabatan} (${cleanFields.kategoriMitigasi}).`,
        afterData: {
          unitKerja: cleanFields.unitKerja,
          namaJabatan: cleanFields.namaJabatan,
          riskScore: score,
          riskLevel: level,
          statusMitigasi: cleanFields.statusMitigasi,
        },
      });

      await batch.commit();
      await logActivity({
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'wla',
        entityId: riskId,
        entityName: `Risiko WLA — ${cleanFields.namaJabatan}`,
        description: `${existing ? 'Memperbarui' : 'Menambahkan'} risiko beban kerja (${level}, skor ${score}).`,
      });
    } catch (error) {
      handleFirestoreError(
        error,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `wla_risk_analyses/${riskId}`
      );
    }
  };

  const deleteRiskItem = async (risk: WlaRiskItem): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    assertStudyEditable(risk.studyId);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'wla_risk_analyses', risk.riskId));
      appendAuditToBatch(batch, {
        studyId: risk.studyId,
        action: 'DELETE',
        entityType: 'risk',
        entityId: risk.riskId,
        entityLabel: `${risk.namaJabatan} (${risk.riskLevel})`,
        changeSummary: `Menghapus identifikasi risiko beban kerja: ${risk.risikoBebanKerja.slice(0, 120)}`,
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `wla_risk_analyses/${risk.riskId}`);
    }
  };

  const executeWlaWorkbookImport = async (params: {
    studyId: string;
    fileName: string;
    importMode?: WlaExcelImportMode;
    newStudyTitle?: string;
    newStudyYear?: number;
    activityRows: ValidatedWlaActivityImportRow[];
    riskRows: ValidatedWlaRiskImportRow[];
    simulasiPatch?: ParsedWlaWorkbookSheet['extractedSimulasi'];
  }): Promise<WlaImportCommitResult> => {
    if (!canManage) throw new Error('Akses ditolak.');

    const {
      fileName,
      activityRows,
      riskRows,
      simulasiPatch,
    } = params;
    const requestedMode: WlaExcelImportMode =
      !params.studyId || params.importMode === 'new_study'
        ? 'new_study'
        : params.importMode || 'merge';

    const targetStudyId =
      requestedMode === 'new_study' ? genDocId('wlastudy') : params.studyId;

    if (requestedMode !== 'new_study') {
      assertStudyEditable(targetStudyId);
    }

    const actor = getActorMeta();
    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultYear =
      params.newStudyYear && params.newStudyYear >= 2024 && params.newStudyYear <= 2050
        ? Math.round(params.newStudyYear)
        : Math.max(2026, new Date().getFullYear());

    const validActs = activityRows.filter((r) => r.action !== 'error' && r.action !== 'skip');
    const validRisks = riskRows.filter((r) => r.action !== 'error');
    const skippedErrors =
      activityRows.filter((r) => r.action === 'error').length +
      riskRows.filter((r) => r.action === 'error').length;

    const existingStudyActs = activities.filter((a) => a.studyId === targetStudyId);
    const existingActById = new Map<string, WlaActivity>();
    existingStudyActs.forEach((a) => existingActById.set(a.activityId, a));
    const existingStudyRisks = risks.filter((r) => r.studyId === targetStudyId);

    let createdActivities = 0;
    let updatedActivities = 0;
    let deletedActivities = 0;
    let createdRisks = 0;
    let updatedSimulasi = false;

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    if (requestedMode === 'new_study') {
      const nextVersionNum =
        studies
          .filter((s) => s.tahunKajian === defaultYear)
          .reduce((m, s) => Math.max(m, s.versionNumber || 0), 0) + 1;
      const versiKajian = `v${nextVersionNum}.0`;
      const cleanTitle = clampStr(
        params.newStudyTitle || fileName.replace(/\.(xlsx|xls|csv)$/i, ''),
        256,
        `Kajian WLA Impor ${defaultYear}`
      );
      const uniqueUnits = Array.from(new Set(validActs.map((a) => a.unitKerja)));
      const unitScopeLabel =
        uniqueUnits.length === 1 ? uniqueUnits[0] : 'UP Kapuas & Unit Layanan';

      ops.push((batch) => {
        batch.set(doc(db, 'wla_studies', targetStudyId), {
          studyId: targetStudyId,
          title: cleanTitle,
          tahunKajian: defaultYear,
          versiKajian,
          versionNumber: nextVersionNum,
          status: 'Draft',
          picPenyusun: actor.name,
          reviewer: null,
          tanggalKajian: todayStr,
          catatanPerubahan: `Dibuat dari unggahan Excel: ${clampStr(fileName, 160)}`,
          parentStudyId: null,
          unitScopeLabel,
          finalizedByUid: null,
          finalizedByName: null,
          finalizedAt: null,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const base = DEFAULT_WLA_WORKTIME_PARAMS;
        const jam = simulasiPatch?.jamKerjaPerHari ?? base.jamKerjaPerHari;
        batch.set(doc(db, 'wla_worktime_params', targetStudyId), {
          paramId: targetStudyId,
          studyId: targetStudyId,
          tahunKajian: defaultYear,
          hariKerjaPertahun: simulasiPatch?.hariKerjaPertahun ?? base.hariKerjaPertahun,
          cutiTahunan: simulasiPatch?.cutiTahunan ?? base.cutiTahunan,
          cutiBesar: simulasiPatch?.cutiBesar ?? base.cutiBesar,
          hariLiburNasional: simulasiPatch?.hariLiburNasional ?? base.hariLiburNasional,
          estimasiSppdDinasLuar:
            simulasiPatch?.estimasiSppdDinasLuar ?? base.estimasiSppdDinasLuar,
          upacaraNasional: simulasiPatch?.upacaraNasional ?? base.upacaraNasional,
          kegiatanRutinPerusahaan:
            simulasiPatch?.kegiatanRutinPerusahaan ?? base.kegiatanRutinPerusahaan,
          kelonggaranPribadiPct:
            simulasiPatch?.kelonggaranPribadiPct ?? base.kelonggaranPribadiPct,
          jamKerjaPerHari: jam,
          menitKerjaPerHari: simulasiPatch?.menitKerjaPerHari ?? Math.round(jam * 60),
          metodePembulatan: simulasiPatch?.metodePembulatan ?? base.metodePembulatan,
          catatanSimulasi: simulasiPatch
            ? `Diimpor dari ${clampStr(fileName, 140)}`
            : 'Parameter default otomatis saat impor Excel',
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      if (simulasiPatch && Object.keys(simulasiPatch).length > 0) {
        updatedSimulasi = true;
      }
    } else if (simulasiPatch && Object.keys(simulasiPatch).length > 0) {
      updatedSimulasi = true;
      const existingParam = workTimeParamsList.find((p) => p.studyId === targetStudyId);
      const studyObj = studies.find((s) => s.studyId === targetStudyId);
      const base = existingParam || DEFAULT_WLA_WORKTIME_PARAMS;
      const jam = simulasiPatch.jamKerjaPerHari ?? base.jamKerjaPerHari;
      const merged = {
        paramId: targetStudyId,
        studyId: targetStudyId,
        tahunKajian: studyObj?.tahunKajian || base.tahunKajian,
        hariKerjaPertahun: simulasiPatch.hariKerjaPertahun ?? base.hariKerjaPertahun,
        cutiTahunan: simulasiPatch.cutiTahunan ?? base.cutiTahunan,
        cutiBesar: simulasiPatch.cutiBesar ?? base.cutiBesar,
        hariLiburNasional: simulasiPatch.hariLiburNasional ?? base.hariLiburNasional,
        estimasiSppdDinasLuar: simulasiPatch.estimasiSppdDinasLuar ?? base.estimasiSppdDinasLuar,
        upacaraNasional: simulasiPatch.upacaraNasional ?? base.upacaraNasional,
        kegiatanRutinPerusahaan:
          simulasiPatch.kegiatanRutinPerusahaan ?? base.kegiatanRutinPerusahaan,
        kelonggaranPribadiPct:
          simulasiPatch.kelonggaranPribadiPct ?? base.kelonggaranPribadiPct,
        jamKerjaPerHari: jam,
        menitKerjaPerHari: simulasiPatch.menitKerjaPerHari ?? Math.round(jam * 60),
        metodePembulatan: simulasiPatch.metodePembulatan ?? base.metodePembulatan,
        catatanSimulasi: `Diimpor dari ${clampStr(fileName, 140)}`,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
      };
      ops.push((batch) => {
        const ref = doc(db, 'wla_worktime_params', targetStudyId);
        if (existingParam) {
          batch.update(ref, {
            ...merged,
            createdAt: existingParam.createdAt,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ...merged,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });
    }

    if (requestedMode === 'replace_study' && validActs.length > 0) {
      existingStudyActs.forEach((oldAct) => {
        deletedActivities += 1;
        ops.push((batch) => {
          batch.delete(doc(db, 'wla_activities', oldAct.activityId));
        });
      });
    }

    if (requestedMode === 'replace_study' && validRisks.length > 0) {
      existingStudyRisks.forEach((oldRisk) => {
        ops.push((batch) => {
          batch.delete(doc(db, 'wla_risk_analyses', oldRisk.riskId));
        });
      });
    }

    let nextActNo =
      requestedMode === 'merge'
        ? existingStudyActs.reduce((m, a) => Math.max(m, a.nomorUrut || 0), 0) + 1
        : 1;

    validActs.forEach((row) => {
      const existing =
        requestedMode === 'merge' && row.existingActivityId
          ? existingActById.get(row.existingActivityId)
          : undefined;
      const activityId = existing?.activityId || genDocId('wlaact');
      const finalDedupeKey = buildWlaActivityDedupeKey(
        targetStudyId,
        row.unitKerja,
        row.bidang,
        row.namaJabatan,
        row.namaAktivitas,
        row.lokasiPembangkit
      );

      if (existing) {
        updatedActivities += 1;
        ops.push((batch) => {
          batch.update(doc(db, 'wla_activities', activityId), {
            activityId,
            studyId: targetStudyId,
            dedupeKey: finalDedupeKey,
            nomorUrut: existing.nomorUrut,
            unitKerja: row.unitKerja,
            bidang: clampStr(row.bidang, 256, existing.bidang),
            subBidang: clampStr(row.subBidang, 256, existing.subBidang),
            lokasiPembangkit: row.lokasiPembangkit ? clampStr(row.lokasiPembangkit, 160) : existing.lokasiPembangkit ?? null,
            kategoriAktivitas: row.kategoriAktivitas ? clampStr(row.kategoriAktivitas, 160) : existing.kategoriAktivitas ?? 'Aktivitas Rutin',
            namaJabatan: clampStr(row.namaJabatan, 256, existing.namaJabatan),
            jenjangJabatan: clampStr(row.jenjangJabatan, 128, existing.jenjangJabatan),
            positionGrade: clampStr(row.positionGrade, 64, existing.positionGrade),
            roleMul: row.roleMul ? clampStr(row.roleMul, 160) : existing.roleMul ?? null,
            roleTeamLeader: row.roleTeamLeader ? clampStr(row.roleTeamLeader, 160) : existing.roleTeamLeader ?? null,
            roleStaff: row.roleStaff ? clampStr(row.roleStaff, 160) : existing.roleStaff ?? null,
            uraianJabatan: clampStr(row.uraianJabatan, 1000, existing.uraianJabatan),
            targetKinerja: clampStr(row.targetKinerja, 500, existing.targetKinerja),
            namaAktivitas: clampStr(row.namaAktivitas, 500, existing.namaAktivitas),
            frekuensiPerTahun: row.frekuensiPerTahun,
            satuanPekerjaan: clampStr(row.satuanPekerjaan, 128, existing.satuanPekerjaan),
            waktuMenit: row.waktuMenit,
            jumlahPersonelDibutuhkan: row.jumlahPersonelDibutuhkan,
            hasilKerjaOutput: clampStr(row.hasilKerjaOutput, 500, existing.hasilKerjaOutput),
            totalWorkhourMenit: row.totalWorkhourMenit,
            keterangan: row.keterangan ? clampStr(row.keterangan, 1000) : existing.keterangan ?? null,
            isActive: true,
            createdByUid: existing.createdByUid,
            createdByName: existing.createdByName,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: existing.createdAt,
            updatedAt: serverTimestamp(),
          });
        });
      } else {
        createdActivities += 1;
        const no = row.nomorUrut > 0 ? row.nomorUrut : nextActNo++;
        ops.push((batch) => {
          batch.set(doc(db, 'wla_activities', activityId), {
            activityId,
            studyId: targetStudyId,
            dedupeKey: finalDedupeKey,
            nomorUrut: no,
            unitKerja: row.unitKerja,
            bidang: clampStr(row.bidang, 256, 'Bidang Operasi'),
            subBidang: clampStr(row.subBidang, 256, '-'),
            lokasiPembangkit: row.lokasiPembangkit ? clampStr(row.lokasiPembangkit, 160) : null,
            kategoriAktivitas: row.kategoriAktivitas ? clampStr(row.kategoriAktivitas, 160) : 'Aktivitas Rutin',
            namaJabatan: clampStr(row.namaJabatan, 256),
            jenjangJabatan: clampStr(row.jenjangJabatan, 128, 'Generalist 2'),
            positionGrade: clampStr(row.positionGrade, 64, '-'),
            roleMul: row.roleMul ? clampStr(row.roleMul, 160) : null,
            roleTeamLeader: row.roleTeamLeader ? clampStr(row.roleTeamLeader, 160) : null,
            roleStaff: row.roleStaff ? clampStr(row.roleStaff, 160) : null,
            uraianJabatan: clampStr(row.uraianJabatan, 1000, ''),
            targetKinerja: clampStr(row.targetKinerja, 500, ''),
            namaAktivitas: clampStr(row.namaAktivitas, 500),
            frekuensiPerTahun: row.frekuensiPerTahun,
            satuanPekerjaan: clampStr(row.satuanPekerjaan, 128, 'Kegiatan'),
            waktuMenit: row.waktuMenit,
            jumlahPersonelDibutuhkan: row.jumlahPersonelDibutuhkan,
            hasilKerjaOutput: clampStr(row.hasilKerjaOutput, 500, ''),
            totalWorkhourMenit: row.totalWorkhourMenit,
            keterangan: row.keterangan ? clampStr(row.keterangan, 1000) : null,
            isActive: true,
            createdByUid: actor.uid,
            createdByName: actor.name,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }
    });

    let nextRiskNo =
      requestedMode === 'merge'
        ? existingStudyRisks.reduce((m, r) => Math.max(m, r.nomorUrut || 0), 0) + 1
        : 1;

    validRisks.forEach((rk) => {
      createdRisks += 1;
      const riskId = genDocId('wlarisk');
      const no = nextRiskNo++;
      const { score, level } = computeRiskScoreAndLevel(rk.likelihood, rk.impact);
      ops.push((batch) => {
        batch.set(doc(db, 'wla_risk_analyses', riskId), {
          riskId,
          studyId: targetStudyId,
          nomorUrut: no,
          unitKerja: rk.unitKerja,
          bidang: clampStr(rk.bidang, 256, 'Bidang Operasi'),
          lokasiPembangkit: rk.lokasiPembangkit ? clampStr(rk.lokasiPembangkit, 160) : null,
          namaJabatan: clampStr(rk.namaJabatan, 256),
          risikoBebanKerja: clampStr(rk.risikoBebanKerja, 500),
          penyebabRisiko: clampStr(rk.penyebabRisiko, 800, '-'),
          dampak: clampStr(rk.dampak, 800, '-'),
          mitigasi: clampStr(rk.mitigasi, 1000),
          rekomendasiTindakLanjut: rk.rekomendasiTindakLanjut ? clampStr(rk.rekomendasiTindakLanjut, 1000) : null,
          gapPersonel: null,
          kategoriMitigasi: rk.kategoriMitigasi,
          pic: clampStr(rk.pic, 256),
          statusMitigasi: rk.statusMitigasi,
          likelihood: rk.likelihood,
          impact: rk.impact,
          riskScore: score,
          riskLevel: level,
          keterangan: rk.keterangan ? clampStr(rk.keterangan, 1000) : null,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });

    try {
      const CHUNK = 380;
      for (let i = 0; i < ops.length; i += CHUNK) {
        const batch = writeBatch(db);
        ops.slice(i, i + CHUNK).forEach((fn) => fn(batch));
        if (i + CHUNK >= ops.length) {
          appendAuditToBatch(batch, {
            studyId: targetStudyId,
            action: 'IMPORT',
            entityType: 'bulk_import',
            entityId: 'wla_excel_import',
            entityLabel: clampStr(fileName, 256, 'Impor Excel WLA'),
            changeSummary: `Impor Excel ${fileName} (mode: ${requestedMode}): ${createdActivities} aktivitas baru, ${updatedActivities} diperbarui, ${deletedActivities} diganti, ${createdRisks} risiko ditambahkan${updatedSimulasi ? ', parameter SIMULASI diperbarui' : ''} (${skippedErrors} baris gagal).`,
            afterData: {
              fileName,
              importMode: requestedMode,
              createdActivities,
              updatedActivities,
              deletedActivities,
              createdRisks,
              updatedSimulasi,
              skippedErrors,
            },
          });
        }
        await batch.commit();
      }

      if (ops.length > 0) {
        await logActivity({
          action: 'CREATE',
          entityType: 'wla',
          entityId: targetStudyId,
          entityName: clampStr(fileName, 200, 'Impor Excel WLA'),
          description: `Impor Excel WLA (${requestedMode}) selesai: ${createdActivities} baru, ${updatedActivities} diperbarui, ${createdRisks} risiko.`,
        });
      }

      return {
        studyId: targetStudyId,
        createdActivities,
        updatedActivities,
        deletedActivities,
        createdRisks,
        updatedSimulasi,
        skippedErrors,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'wla_activities');
      return {
        studyId: targetStudyId,
        createdActivities: 0,
        updatedActivities: 0,
        deletedActivities: 0,
        createdRisks: 0,
        updatedSimulasi: false,
        skippedErrors,
      };
    }
  };

  /**
   * Explicit Admin-confirmed sync of approved WLA headcount recommendations to FTK Ideal (`ftk_formations`).
   * Never auto-runs; must be triggered by explicit Admin confirmation in UI.
   */
  const syncApprovedRecommendationsToFtk = async (
    studyId: string,
    selectedPositions: WlaJabatanEvaluation[]
  ): Promise<{ updated: number; created: number }> => {
    if (!canManage) throw new Error('Akses ditolak: hanya Admin/Super Admin yang dapat menyinkronkan ke FTK Ideal.');
    if (selectedPositions.length === 0) return { updated: 0, created: 0 };

    const actor = getActorMeta();
    const formationById = new Map<string, FtkFormationRecord>();
    ftkFormations.forEach((f) => formationById.set(f.formationId, f));

    let nextNomorUrut =
      ftkFormations.reduce((m, f) => Math.max(m, f.nomorUrut || 0), 0) + 1;
    let updated = 0;
    let created = 0;

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    selectedPositions.forEach((pos) => {
      const existing = pos.matchedFormationId
        ? formationById.get(pos.matchedFormationId)
        : undefined;
      const newIdeal = Math.max(0, Math.min(10000, Math.round(pos.kebutuhanPersonelWla)));

      if (existing) {
        updated += 1;
        ops.push((batch) => {
          batch.update(doc(db, 'ftk_formations', existing.formationId), {
            formationId: existing.formationId,
            dedupeKey: existing.dedupeKey,
            nomorUrut: existing.nomorUrut,
            unitKerja: existing.unitKerja,
            bidang: existing.bidang,
            subBidang: existing.subBidang,
            namaJabatan: existing.namaJabatan,
            jenjangJabatan: existing.jenjangJabatan,
            positionGrade: existing.positionGrade,
            ftkIdeal: newIdeal,
            useManualEksisting: existing.useManualEksisting,
            manualEksisting: existing.manualEksisting,
            manualAdjustmentNote: existing.manualAdjustmentNote ?? null,
            keterangan: `Disinkronkan dari kajian WLA (${pos.totalWorkhourJam} jam/thn)`,
            isActive: true,
            createdByUid: existing.createdByUid,
            createdByName: existing.createdByName,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: existing.createdAt,
            updatedAt: serverTimestamp(),
          });

          const ftkAuditId = genDocId('ftkaudit');
          batch.set(doc(db, 'ftk_audit_logs', ftkAuditId), {
            auditId: ftkAuditId,
            action: 'UPDATE',
            entityType: 'formation',
            entityId: existing.formationId,
            entityLabel: `${existing.namaJabatan} (${existing.unitKerja})`,
            changeSummary: `Sinkronisasi rekomendasi WLA: FTK Ideal diubah dari ${existing.ftkIdeal} menjadi ${newIdeal} org.`,
            beforeDataJson: safeJsonSnapshot({ ftkIdeal: existing.ftkIdeal }),
            afterDataJson: safeJsonSnapshot({ ftkIdeal: newIdeal }),
            actorUid: actor.uid,
            actorName: actor.name,
            actorEmail: actor.email,
            createdAt: serverTimestamp(),
          });
        });
      } else {
        created += 1;
        const formationId = genDocId('ftkform');
        const dedupeKey = buildFormationDedupeKey(
          pos.unitKerja as SppdUnitWork,
          pos.bidang,
          pos.namaJabatan,
          pos.positionGrade
        ).slice(0, 256);
        const no = nextNomorUrut++;
        ops.push((batch) => {
          batch.set(doc(db, 'ftk_formations', formationId), {
            formationId,
            dedupeKey,
            nomorUrut: no,
            unitKerja: pos.unitKerja,
            bidang: clampStr(pos.bidang, 256, 'Penempatan Umum'),
            subBidang: clampStr(pos.subBidang, 256, '-'),
            namaJabatan: clampStr(pos.namaJabatan, 256),
            jenjangJabatan: clampStr(pos.jenjangJabatan, 128, 'Pelaksana / Operator'),
            positionGrade: clampStr(pos.positionGrade, 64, '-'),
            ftkIdeal: newIdeal,
            useManualEksisting: false,
            manualEksisting: 0,
            manualAdjustmentNote: null,
            keterangan: `Dibuat dari sinkronisasi kajian WLA (${pos.totalWorkhourJam} jam/thn)`,
            isActive: true,
            createdByUid: actor.uid,
            createdByName: actor.name,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const ftkAuditId = genDocId('ftkaudit');
          batch.set(doc(db, 'ftk_audit_logs', ftkAuditId), {
            auditId: ftkAuditId,
            action: 'CREATE',
            entityType: 'formation',
            entityId: formationId,
            entityLabel: `${clampStr(pos.namaJabatan, 200)} (${pos.unitKerja})`,
            changeSummary: `Formasi baru dibuat dari sinkronisasi kajian WLA (FTK Ideal: ${newIdeal} org).`,
            beforeDataJson: null,
            afterDataJson: safeJsonSnapshot({ ftkIdeal: newIdeal }),
            actorUid: actor.uid,
            actorName: actor.name,
            actorEmail: actor.email,
            createdAt: serverTimestamp(),
          });
        });
      }
    });

    try {
      const CHUNK = 180; // each op writes 2 docs (formation + ftk_audit_log)
      for (let i = 0; i < ops.length; i += CHUNK) {
        const batch = writeBatch(db);
        ops.slice(i, i + CHUNK).forEach((fn) => fn(batch));
        if (i + CHUNK >= ops.length) {
          appendAuditToBatch(batch, {
            studyId,
            action: 'FTK_SYNC',
            entityType: 'ftk_sync',
            entityId: studyId,
            entityLabel: `Sinkronisasi WLA → FTK Ideal (${selectedPositions.length} formasi)`,
            changeSummary: `Admin menyetujui sinkronisasi ${selectedPositions.length} jabatan WLA ke Master FTK Ideal (${updated} diperbarui, ${created} formasi baru).`,
            afterData: {
              updated,
              created,
              positions: selectedPositions.map((p) => ({
                unitKerja: p.unitKerja,
                namaJabatan: p.namaJabatan,
                kebutuhanPersonelWla: p.kebutuhanPersonelWla,
              })),
            },
          });
        }
        await batch.commit();
      }

      await logActivity({
        action: 'UPDATE',
        entityType: 'wla',
        entityId: studyId,
        entityName: 'Sinkronisasi WLA ke FTK Ideal',
        description: `Menyinkronkan ${selectedPositions.length} rekomendasi kebutuhan personel WLA ke FTK Ideal (${updated} diperbarui, ${created} dibuat).`,
      });

      return { updated, created };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'ftk_formations');
      return { updated: 0, created: 0 };
    }
  };

  const saveRecommendation = async (
    studyId: string,
    input: Omit<
      WlaFulfillmentRecommendation,
      'id' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: WlaFulfillmentRecommendation | null
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    assertStudyEditable(studyId);
    const actor = getActorMeta();
    const recId = existing?.recommendationId || input.recommendationId || genDocId('wlarec');

    const cleanFields = {
      recommendationId: recId,
      studyId,
      unitKerja: input.unitKerja,
      bidang: clampStr(input.bidang, 256, 'Umum'),
      lokasiPembangkit: input.lokasiPembangkit ? clampStr(input.lokasiPembangkit, 160) : null,
      namaJabatan: clampStr(input.namaJabatan, 256),
      kebutuhanWla: Math.max(0, Number(input.kebutuhanWla) || 0),
      existingPln: Math.max(0, Number(input.existingPln) || 0),
      existingTad: Math.max(0, Number(input.existingTad) || 0),
      gapPersonel: Number(input.gapPersonel) || 0,
      utilisasiPct: Math.max(0, Number(input.utilisasiPct) || 0),
      prioritas: input.prioritas,
      strategiPemenuhan: input.strategiPemenuhan,
      rekomendasiJumlahPln: Math.max(0, Number(input.rekomendasiJumlahPln) || 0),
      rekomendasiJumlahTad: Math.max(0, Number(input.rekomendasiJumlahTad) || 0),
      alasanKajian: clampStr(input.alasanKajian, 1000, '-'),
      statusUsulan: input.statusUsulan || 'Usulan Analitik',
      catatanReviewer: input.catatanReviewer ? clampStr(input.catatanReviewer, 1000) : null,
      updatedByUid: actor.uid,
      updatedByName: actor.name,
    };

    try {
      const batch = writeBatch(db);
      const ref = doc(db, 'wla_recommendations', recId);
      if (existing) {
        batch.update(ref, {
          ...cleanFields,
          createdAt: existing.createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...cleanFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      appendAuditToBatch(batch, {
        studyId,
        action: 'RECOMMENDATION',
        entityType: 'recommendation',
        entityId: recId,
        entityLabel: `${cleanFields.namaJabatan} (${cleanFields.prioritas})`,
        changeSummary: `Menyimpan usulan pemenuhan SDM (${cleanFields.strategiPemenuhan} · PLN +${cleanFields.rekomendasiJumlahPln}, TAD +${cleanFields.rekomendasiJumlahTad}) [${cleanFields.statusUsulan}].`,
        afterData: {
          prioritas: cleanFields.prioritas,
          strategiPemenuhan: cleanFields.strategiPemenuhan,
          rekomendasiJumlahPln: cleanFields.rekomendasiJumlahPln,
          rekomendasiJumlahTad: cleanFields.rekomendasiJumlahTad,
          statusUsulan: cleanFields.statusUsulan,
        },
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `wla_recommendations/${recId}`
      );
    }
  };

  const resetStudyToZero = async (
    studyId: string,
    options?: {
      unitKerja?: SppdUnitWork | 'ALL' | 'KANTOR_UP';
      includeRisks?: boolean;
      includeRecommendations?: boolean;
    }
  ): Promise<{
    deletedActivities: number;
    deletedRisks: number;
    deletedRecommendations: number;
  }> => {
    if (!canManage) {
      throw new Error('Akses ditolak: hanya Admin/Super Admin yang dapat mereset data WLA.');
    }
    assertStudyEditable(studyId);

    const scope = options?.unitKerja || 'ALL';
    const matchesUnit = (unit: SppdUnitWork) => {
      if (scope === 'ALL') return true;
      if (scope === 'KANTOR_UP') return unit === 'UP Kapuas';
      return unit === scope;
    };

    const targetActs = activities.filter(
      (a) => a.studyId === studyId && matchesUnit(a.unitKerja)
    );
    const targetRisks =
      options?.includeRisks === false
        ? []
        : risks.filter((r) => r.studyId === studyId && matchesUnit(r.unitKerja));
    const targetRecs =
      options?.includeRecommendations === false
        ? []
        : recommendations.filter((rec) => rec.studyId === studyId && matchesUnit(rec.unitKerja));

    if (targetActs.length === 0 && targetRisks.length === 0 && targetRecs.length === 0) {
      return { deletedActivities: 0, deletedRisks: 0, deletedRecommendations: 0 };
    }

    const studyObj = studies.find((s) => s.studyId === studyId);
    const scopeLabel =
      scope === 'ALL'
        ? 'Seluruh Unit (Kajian Aktif)'
        : scope === 'KANTOR_UP'
        ? 'Kantor UP Kapuas'
        : scope;

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    targetActs.forEach((act) => {
      ops.push((batch) => batch.delete(doc(db, 'wla_activities', act.activityId)));
    });
    targetRisks.forEach((rk) => {
      ops.push((batch) => batch.delete(doc(db, 'wla_risk_analyses', rk.riskId)));
    });
    targetRecs.forEach((rec) => {
      ops.push((batch) => batch.delete(doc(db, 'wla_recommendations', rec.recommendationId)));
    });

    try {
      const CHUNK = 380;
      for (let i = 0; i < ops.length; i += CHUNK) {
        const batch = writeBatch(db);
        ops.slice(i, i + CHUNK).forEach((fn) => fn(batch));
        if (i + CHUNK >= ops.length) {
          appendAuditToBatch(batch, {
            studyId,
            action: 'DELETE',
            entityType: 'study',
            entityId: studyId,
            entityLabel: clampStr(
              `${studyObj?.title || 'Kajian WLA'} — Reset ke 0 (${scopeLabel})`,
              256
            ),
            changeSummary: `Reset data WLA ke 0 pada cakupan ${scopeLabel}: ${targetActs.length} aktivitas, ${targetRisks.length} risiko, dan ${targetRecs.length} rekomendasi usulan dikosongkan.`,
            beforeData: {
              scope: scopeLabel,
              deletedActivities: targetActs.length,
              deletedRisks: targetRisks.length,
              deletedRecommendations: targetRecs.length,
            },
            afterData: {
              totalAktivitas: 0,
              totalWorkhourMenit: 0,
              totalRisiko: 0,
            },
          });
        }
        await batch.commit();
      }

      await logActivity({
        action: 'DELETE',
        entityType: 'wla',
        entityId: studyId,
        entityName: clampStr(studyObj?.title || 'Kajian WLA', 200),
        description: `Reset data WLA ke 0 (${scopeLabel}): ${targetActs.length} aktivitas, ${targetRisks.length} risiko, ${targetRecs.length} rekomendasi dihapus.`,
      });

      return {
        deletedActivities: targetActs.length,
        deletedRisks: targetRisks.length,
        deletedRecommendations: targetRecs.length,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'wla_activities');
      return { deletedActivities: 0, deletedRisks: 0, deletedRecommendations: 0 };
    }
  };

  return {
    studies,
    workTimeParamsList,
    activities,
    risks,
    recommendations,
    auditLogs,
    ftkFormations,
    loading,
    canManage,
    isSuperAdmin,
    seedDefaultStudy,
    createStudy,
    cloneStudyAsNewVersion,
    updateStudyMetadataAndStatus,
    saveWorkTimeParams,
    saveActivity,
    saveActivitiesBatch,
    duplicateActivity,
    deleteActivity,
    saveRiskItem,
    deleteRiskItem,
    saveRecommendation,
    executeWlaWorkbookImport,
    syncApprovedRecommendationsToFtk,
    resetStudyToZero,
  };
};
