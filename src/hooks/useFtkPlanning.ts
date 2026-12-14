import { useEffect, useMemo, useState, useCallback } from 'react';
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
import {
  FtkAuditAction,
  FtkAuditEntityType,
  FtkAuditLogEntry,
  FtkFormationRecord,
  FtkMasterConfig,
  FtkWorkforcePlanItem,
  FtkWorkforceScenario,
} from '../types';
import {
  FTK_DEFAULT_BIDANG_OPTIONS,
  FTK_DEFAULT_GRADE_OPTIONS,
  FTK_DEFAULT_JABATAN_TEMPLATES,
  FTK_DEFAULT_JENJANG_OPTIONS,
  FTK_DEFAULT_TARGET_YEARS,
  FTK_SEED_TEMPLATES,
} from '../data/ftkConstants';
import { buildFormationDedupeKey } from '../lib/ftkEngine';
import { ValidatedMasterImportRow, ValidatedPlanImportRow } from '../lib/ftkExcelImport';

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

export const DEFAULT_BASELINE_SCENARIO: FtkWorkforceScenario = {
  scenarioId: 'scn_baseline_2026_2027',
  name: 'Skenario Baseline 2026–2027',
  description: 'Skenario dasar pemenuhan formasi tenaga kerja ideal UP Kapuas periode 2026–2027.',
  targetYearStart: 2026,
  targetYearEnd: 2027,
  isBaseline: true,
  isActive: true,
  createdByUid: 'system',
  createdByName: 'Sistem SIMAP',
  updatedByUid: 'system',
  updatedByName: 'Sistem SIMAP',
  createdAt: null,
  updatedAt: null,
};

export const DEFAULT_FTK_MASTER_CONFIG: FtkMasterConfig = {
  settingId: 'master_reference',
  bidangOptions: FTK_DEFAULT_BIDANG_OPTIONS,
  jenjangOptions: FTK_DEFAULT_JENJANG_OPTIONS,
  gradeOptions: FTK_DEFAULT_GRADE_OPTIONS,
  jabatanTemplates: FTK_DEFAULT_JABATAN_TEMPLATES,
  targetYearOptions: FTK_DEFAULT_TARGET_YEARS,
  updatedByUid: 'system',
  updatedByName: 'Sistem SIMAP',
  updatedAt: null,
};

export interface FtkImportCommitResult {
  createdFormations: number;
  updatedFormations: number;
  createdPlans: number;
  skippedErrors: number;
}

export const useFtkPlanning = (enabled: boolean = true) => {
  const { user, profile } = useAuth();
  const [formations, setFormations] = useState<FtkFormationRecord[]>([]);
  const [scenarios, setScenarios] = useState<FtkWorkforceScenario[]>([]);
  const [plans, setPlans] = useState<FtkWorkforcePlanItem[]>([]);
  const [masterConfig, setMasterConfig] = useState<FtkMasterConfig>(DEFAULT_FTK_MASTER_CONFIG);
  const [auditLogs, setAuditLogs] = useState<FtkAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const canManage = profile?.role === 'admin' || profile?.role === 'super_admin';

  useEffect(() => {
    if (!enabled || !user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let pending = 5;
    const markReady = () => {
      pending -= 1;
      if (pending <= 0) setLoading(false);
    };

    const unsubFormations = onSnapshot(
      query(collection(db, 'ftk_formations'), orderBy('nomorUrut', 'asc')),
      (snap) => {
        setFormations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as FtkFormationRecord) }))
        );
        markReady();
      },
      (err) => {
        console.warn('FTK formations listener warning:', err.message);
        markReady();
      }
    );

    const unsubScenarios = onSnapshot(
      query(collection(db, 'ftk_scenarios'), orderBy('createdAt', 'asc')),
      (snap) => {
        setScenarios(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as FtkWorkforceScenario) }))
        );
        markReady();
      },
      (err) => {
        console.warn('FTK scenarios listener warning:', err.message);
        markReady();
      }
    );

    const unsubPlans = onSnapshot(
      query(collection(db, 'ftk_workforce_plans'), orderBy('targetTahun', 'asc')),
      (snap) => {
        setPlans(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as FtkWorkforcePlanItem) }))
        );
        markReady();
      },
      (err) => {
        console.warn('FTK plans listener warning:', err.message);
        markReady();
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'ftk_settings', 'master_reference'),
      (snap) => {
        if (snap.exists()) {
          setMasterConfig({ id: snap.id, ...(snap.data() as FtkMasterConfig) });
        } else {
          setMasterConfig(DEFAULT_FTK_MASTER_CONFIG);
        }
        markReady();
      },
      (err) => {
        console.warn('FTK settings listener warning:', err.message);
        markReady();
      }
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'ftk_audit_logs'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as FtkAuditLogEntry) }))
        );
        markReady();
      },
      (err) => {
        console.warn('FTK audit listener warning:', err.message);
        markReady();
      }
    );

    return () => {
      unsubFormations();
      unsubScenarios();
      unsubPlans();
      unsubSettings();
      unsubAudit();
    };
  }, [enabled, user]);

  const effectiveScenarios = useMemo(() => {
    return scenarios.length > 0 ? scenarios : [DEFAULT_BASELINE_SCENARIO];
  }, [scenarios]);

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
      action: FtkAuditAction;
      entityType: FtkAuditEntityType;
      entityId: string;
      entityLabel: string;
      changeSummary: string;
      beforeData?: unknown;
      afterData?: unknown;
    }
  ) => {
    const actor = getActorMeta();
    const auditId = genDocId('ftkaudit');
    const auditRef = doc(db, 'ftk_audit_logs', auditId);
    batch.set(auditRef, {
      auditId,
      action: params.action,
      entityType: params.entityType,
      entityId: clampStr(params.entityId, 128, 'unknown'),
      entityLabel: clampStr(params.entityLabel, 256, 'Item FTK'),
      changeSummary: clampStr(params.changeSummary, 512, 'Perubahan data FTK'),
      beforeDataJson: safeJsonSnapshot(params.beforeData),
      afterDataJson: safeJsonSnapshot(params.afterData),
      actorUid: actor.uid,
      actorName: actor.name,
      actorEmail: actor.email,
      createdAt: serverTimestamp(),
    });
  };

  const saveFormation = async (
    input: Omit<
      FtkFormationRecord,
      'id' | 'formationId' | 'dedupeKey' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: FtkFormationRecord | null
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak: hanya Admin/Super Admin.');
    const actor = getActorMeta();
    const formationId = existing?.formationId || genDocId('ftkform');
    const dedupeKey = buildFormationDedupeKey(
      input.unitKerja,
      input.bidang,
      input.namaJabatan,
      input.positionGrade
    );

    const cleanFields = {
      formationId,
      dedupeKey,
      nomorUrut: Math.max(0, Number(input.nomorUrut) || (formations.length + 1)),
      unitKerja: input.unitKerja,
      bidang: clampStr(input.bidang, 256, 'Penempatan Umum'),
      subBidang: clampStr(input.subBidang, 256, '-'),
      namaJabatan: clampStr(input.namaJabatan, 256),
      jenjangJabatan: clampStr(input.jenjangJabatan, 128, 'Pelaksana / Operator'),
      positionGrade: clampStr(input.positionGrade, 64, '-'),
      ftkIdeal: Math.max(0, Math.min(10000, Math.round(Number(input.ftkIdeal) || 0))),
      useManualEksisting: Boolean(input.useManualEksisting),
      manualEksisting: Math.max(0, Math.min(10000, Math.round(Number(input.manualEksisting) || 0))),
      manualAdjustmentNote: input.manualAdjustmentNote ? clampStr(input.manualAdjustmentNote, 500) : null,
      keterangan: input.keterangan ? clampStr(input.keterangan, 1000) : null,
      isActive: input.isActive !== false,
    };

    try {
      const batch = writeBatch(db);
      const ref = doc(db, 'ftk_formations', formationId);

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
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'formation',
        entityId: formationId,
        entityLabel: `${cleanFields.namaJabatan} (${cleanFields.unitKerja})`,
        changeSummary: existing
          ? `Memperbarui formasi ${cleanFields.namaJabatan} di ${cleanFields.unitKerja} (FTK Ideal: ${cleanFields.ftkIdeal})`
          : `Menambahkan formasi baru ${cleanFields.namaJabatan} di ${cleanFields.unitKerja} (FTK Ideal: ${cleanFields.ftkIdeal})`,
        beforeData: existing
          ? {
              unitKerja: existing.unitKerja,
              bidang: existing.bidang,
              namaJabatan: existing.namaJabatan,
              positionGrade: existing.positionGrade,
              ftkIdeal: existing.ftkIdeal,
              useManualEksisting: existing.useManualEksisting,
              manualEksisting: existing.manualEksisting,
            }
          : null,
        afterData: {
          unitKerja: cleanFields.unitKerja,
          bidang: cleanFields.bidang,
          namaJabatan: cleanFields.namaJabatan,
          positionGrade: cleanFields.positionGrade,
          ftkIdeal: cleanFields.ftkIdeal,
          useManualEksisting: cleanFields.useManualEksisting,
          manualEksisting: cleanFields.manualEksisting,
        },
      });

      await batch.commit();
      await logActivity({
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'ftk_ideal',
        entityId: formationId,
        entityName: `${cleanFields.namaJabatan} — ${cleanFields.unitKerja}`,
        description: `${existing ? 'Memperbarui' : 'Menambahkan'} formasi FTK Ideal ${cleanFields.namaJabatan} (${cleanFields.unitKerja})`,
      });
    } catch (error) {
      handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, `ftk_formations/${formationId}`);
    }
  };

  const deleteFormation = async (formation: FtkFormationRecord): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak: hanya Admin/Super Admin.');
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'ftk_formations', formation.formationId));
      appendAuditToBatch(batch, {
        action: 'DELETE',
        entityType: 'formation',
        entityId: formation.formationId,
        entityLabel: `${formation.namaJabatan} (${formation.unitKerja})`,
        changeSummary: `Menghapus formasi FTK ${formation.namaJabatan} dari ${formation.unitKerja}`,
        beforeData: {
          unitKerja: formation.unitKerja,
          bidang: formation.bidang,
          namaJabatan: formation.namaJabatan,
          ftkIdeal: formation.ftkIdeal,
        },
        afterData: null,
      });
      await batch.commit();

      await logActivity({
        action: 'DELETE',
        entityType: 'ftk_ideal',
        entityId: formation.formationId,
        entityName: `${formation.namaJabatan} — ${formation.unitKerja}`,
        description: `Menghapus formasi FTK Ideal ${formation.namaJabatan} di ${formation.unitKerja}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `ftk_formations/${formation.formationId}`);
    }
  };

  const seedDefaultFormations = async (): Promise<number> => {
    if (!canManage) throw new Error('Akses ditolak.');
    const actor = getActorMeta();
    const existingKeys = new Set(formations.map((f) => f.dedupeKey));
    const toInsert = FTK_SEED_TEMPLATES.filter((tpl) => {
      const key = buildFormationDedupeKey(
        tpl.unitKerja,
        tpl.bidang,
        tpl.namaJabatan,
        tpl.positionGrade
      );
      return !existingKeys.has(key);
    });

    if (toInsert.length === 0) return 0;

    try {
      const batch = writeBatch(db);
      let nextNo = formations.length + 1;

      if (scenarios.length === 0) {
        const scRef = doc(db, 'ftk_scenarios', DEFAULT_BASELINE_SCENARIO.scenarioId);
        batch.set(scRef, {
          ...DEFAULT_BASELINE_SCENARIO,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      toInsert.forEach((tpl) => {
        const formationId = genDocId('ftkform');
        const dedupeKey = buildFormationDedupeKey(
          tpl.unitKerja,
          tpl.bidang,
          tpl.namaJabatan,
          tpl.positionGrade
        );
        batch.set(doc(db, 'ftk_formations', formationId), {
          formationId,
          dedupeKey,
          nomorUrut: nextNo++,
          unitKerja: tpl.unitKerja,
          bidang: tpl.bidang,
          subBidang: tpl.subBidang,
          namaJabatan: tpl.namaJabatan,
          jenjangJabatan: tpl.jenjangJabatan,
          positionGrade: tpl.positionGrade,
          ftkIdeal: tpl.ftkIdeal,
          useManualEksisting: false,
          manualEksisting: 0,
          manualAdjustmentNote: null,
          keterangan: tpl.keterangan,
          isActive: true,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      appendAuditToBatch(batch, {
        action: 'CREATE',
        entityType: 'bulk_import',
        entityId: 'seed_up_kapuas',
        entityLabel: 'Template Formasi Standar UP Kapuas',
        changeSummary: `Memuat ${toInsert.length} formasi template standar FTK Ideal UP Kapuas (5 unit)`,
        afterData: { insertedCount: toInsert.length },
      });

      await batch.commit();
      await logActivity({
        action: 'CREATE',
        entityType: 'ftk_ideal',
        entityId: 'seed_up_kapuas',
        entityName: `Template Formasi Standar (${toInsert.length} Jabatan)`,
        description: `Memuat ${toInsert.length} formasi standar FTK Ideal ke 5 unit UP Kapuas`,
      });
      return toInsert.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'ftk_formations');
      return 0;
    }
  };

  const saveScenario = async (
    input: {
      name: string;
      description?: string | null;
      targetYearStart: number;
      targetYearEnd: number;
      isBaseline: boolean;
    },
    existing?: FtkWorkforceScenario | null
  ): Promise<string> => {
    if (!canManage) throw new Error('Akses ditolak.');
    const actor = getActorMeta();
    const isExistingPersisted = Boolean(existing && scenarios.some((s) => s.scenarioId === existing.scenarioId));
    const scenarioId = isExistingPersisted ? existing!.scenarioId : genDocId('scn');

    const cleanFields = {
      scenarioId,
      name: clampStr(input.name, 200, 'Skenario Workforce Planning'),
      description: input.description ? clampStr(input.description, 600) : null,
      targetYearStart: Math.max(2024, Math.min(2050, Math.round(input.targetYearStart))),
      targetYearEnd: Math.max(
        Math.max(2024, Math.min(2050, Math.round(input.targetYearStart))),
        Math.min(2050, Math.round(input.targetYearEnd))
      ),
      isBaseline: Boolean(input.isBaseline),
      isActive: true,
    };

    try {
      const batch = writeBatch(db);
      const ref = doc(db, 'ftk_scenarios', scenarioId);
      if (isExistingPersisted && existing) {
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
        action: isExistingPersisted ? 'UPDATE' : 'CREATE',
        entityType: 'scenario',
        entityId: scenarioId,
        entityLabel: cleanFields.name,
        changeSummary: `${isExistingPersisted ? 'Memperbarui' : 'Membuat'} skenario perencanaan ${cleanFields.name} (${cleanFields.targetYearStart}–${cleanFields.targetYearEnd})`,
        beforeData: isExistingPersisted ? existing : null,
        afterData: cleanFields,
      });

      await batch.commit();
      return scenarioId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `ftk_scenarios/${scenarioId}`);
      return scenarioId;
    }
  };

  const deleteScenario = async (scenario: FtkWorkforceScenario): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'ftk_scenarios', scenario.scenarioId));
      appendAuditToBatch(batch, {
        action: 'DELETE',
        entityType: 'scenario',
        entityId: scenario.scenarioId,
        entityLabel: scenario.name,
        changeSummary: `Menghapus skenario perencanaan ${scenario.name}`,
        beforeData: { name: scenario.name, targetYearStart: scenario.targetYearStart, targetYearEnd: scenario.targetYearEnd },
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `ftk_scenarios/${scenario.scenarioId}`);
    }
  };

  const saveWorkforcePlan = async (
    input: Omit<
      FtkWorkforcePlanItem,
      'id' | 'planId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: FtkWorkforcePlanItem | null
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    const actor = getActorMeta();
    const planId = existing?.planId || genDocId('ftkplan');
    const scenarioId = input.scenarioId || DEFAULT_BASELINE_SCENARIO.scenarioId;

    const cleanFields = {
      planId,
      scenarioId: clampStr(scenarioId, 128, DEFAULT_BASELINE_SCENARIO.scenarioId),
      formationId: input.formationId ? clampStr(input.formationId, 128) : null,
      unitKerja: input.unitKerja,
      bidang: clampStr(input.bidang, 256, 'Bidang Operasi'),
      namaJabatan: clampStr(input.namaJabatan, 256),
      rencanaPemenuhan: Math.max(0, Math.min(10000, Math.round(Number(input.rencanaPemenuhan) || 0))),
      jenisPemenuhan: input.jenisPemenuhan,
      targetTahun: Math.max(2024, Math.min(2050, Math.round(Number(input.targetTahun) || 2026))),
      targetPeriode: clampStr(input.targetPeriode, 64, 'TW I'),
      statusUsulan: input.statusUsulan,
      kandidatNama: input.kandidatNama ? clampStr(input.kandidatNama, 256) : null,
      kandidatEmployeeId: input.kandidatEmployeeId ? clampStr(input.kandidatEmployeeId, 128) : null,
      catatan: input.catatan ? clampStr(input.catatan, 1000) : null,
    };

    try {
      const batch = writeBatch(db);

      // Ensure baseline scenario exists in Firestore if user saves first plan onto default baseline
      if (!scenarios.some((s) => s.scenarioId === cleanFields.scenarioId)) {
        batch.set(doc(db, 'ftk_scenarios', cleanFields.scenarioId), {
          ...DEFAULT_BASELINE_SCENARIO,
          scenarioId: cleanFields.scenarioId,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const ref = doc(db, 'ftk_workforce_plans', planId);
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
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'workforce_plan',
        entityId: planId,
        entityLabel: `${cleanFields.namaJabatan} (${cleanFields.targetTahun} ${cleanFields.targetPeriode})`,
        changeSummary: `${existing ? 'Memperbarui' : 'Menambahkan'} rencana pemenuhan ${cleanFields.rencanaPemenuhan} org via ${cleanFields.jenisPemenuhan} (${cleanFields.statusUsulan})`,
        beforeData: existing
          ? {
              unitKerja: existing.unitKerja,
              namaJabatan: existing.namaJabatan,
              rencanaPemenuhan: existing.rencanaPemenuhan,
              jenisPemenuhan: existing.jenisPemenuhan,
              targetTahun: existing.targetTahun,
              statusUsulan: existing.statusUsulan,
            }
          : null,
        afterData: {
          unitKerja: cleanFields.unitKerja,
          namaJabatan: cleanFields.namaJabatan,
          rencanaPemenuhan: cleanFields.rencanaPemenuhan,
          jenisPemenuhan: cleanFields.jenisPemenuhan,
          targetTahun: cleanFields.targetTahun,
          statusUsulan: cleanFields.statusUsulan,
        },
      });

      await batch.commit();
      await logActivity({
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'workforce_planning',
        entityId: planId,
        entityName: `${cleanFields.namaJabatan} — ${cleanFields.unitKerja}`,
        description: `${existing ? 'Memperbarui' : 'Menambahkan'} rencana pemenuhan SDM ${cleanFields.rencanaPemenuhan} pegawai (${cleanFields.jenisPemenuhan}, ${cleanFields.targetTahun})`,
      });
    } catch (error) {
      handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, `ftk_workforce_plans/${planId}`);
    }
  };

  const deleteWorkforcePlan = async (plan: FtkWorkforcePlanItem): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'ftk_workforce_plans', plan.planId));
      appendAuditToBatch(batch, {
        action: 'DELETE',
        entityType: 'workforce_plan',
        entityId: plan.planId,
        entityLabel: `${plan.namaJabatan} (${plan.unitKerja})`,
        changeSummary: `Menghapus rencana pemenuhan ${plan.namaJabatan} (${plan.rencanaPemenuhan} org, ${plan.targetTahun})`,
        beforeData: {
          unitKerja: plan.unitKerja,
          namaJabatan: plan.namaJabatan,
          rencanaPemenuhan: plan.rencanaPemenuhan,
          jenisPemenuhan: plan.jenisPemenuhan,
        },
      });
      await batch.commit();
      await logActivity({
        action: 'DELETE',
        entityType: 'workforce_planning',
        entityId: plan.planId,
        entityName: `${plan.namaJabatan} — ${plan.unitKerja}`,
        description: `Menghapus rencana pemenuhan FTK ${plan.namaJabatan}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `ftk_workforce_plans/${plan.planId}`);
    }
  };

  const saveMasterConfig = async (
    nextConfig: Omit<FtkMasterConfig, 'id' | 'settingId' | 'updatedByUid' | 'updatedByName' | 'updatedAt'>
  ): Promise<void> => {
    if (!canManage) throw new Error('Akses ditolak.');
    const actor = getActorMeta();
    const payload = {
      settingId: 'master_reference',
      bidangOptions: nextConfig.bidangOptions.filter(Boolean).slice(0, 100),
      jenjangOptions: nextConfig.jenjangOptions.filter(Boolean).slice(0, 50),
      gradeOptions: nextConfig.gradeOptions.filter(Boolean).slice(0, 50),
      jabatanTemplates: nextConfig.jabatanTemplates.filter(Boolean).slice(0, 250),
      targetYearOptions: nextConfig.targetYearOptions
        .filter((y) => Number.isInteger(y) && y >= 2024 && y <= 2050)
        .slice(0, 20),
      updatedByUid: actor.uid,
      updatedByName: actor.name,
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'ftk_settings', 'master_reference'), payload);
      appendAuditToBatch(batch, {
        action: 'SETTINGS',
        entityType: 'settings',
        entityId: 'master_reference',
        entityLabel: 'Master Referensi FTK Ideal',
        changeSummary: 'Memperbarui daftar master referensi Bidang, Jenjang, Position Grade, dan Tahun Target',
        beforeData: {
          bidangCount: masterConfig.bidangOptions.length,
          jenjangCount: masterConfig.jenjangOptions.length,
          gradeCount: masterConfig.gradeOptions.length,
        },
        afterData: {
          bidangCount: payload.bidangOptions.length,
          jenjangCount: payload.jenjangOptions.length,
          gradeCount: payload.gradeOptions.length,
        },
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'ftk_settings/master_reference');
    }
  };

  const executeWorkbookImport = async (params: {
    fileName: string;
    masterRows: ValidatedMasterImportRow[];
    planRows: ValidatedPlanImportRow[];
    scenarioId: string;
  }): Promise<FtkImportCommitResult> => {
    if (!canManage) throw new Error('Akses ditolak.');
    const { fileName, masterRows, planRows, scenarioId } = params;
    const actor = getActorMeta();

    const validMaster = masterRows.filter((r) => r.action !== 'error');
    const validPlans = planRows.filter((r) => r.action !== 'error');
    const skippedErrors =
      masterRows.filter((r) => r.action === 'error').length +
      planRows.filter((r) => r.action === 'error').length;

    const existingById = new Map<string, FtkFormationRecord>();
    formations.forEach((f) => existingById.set(f.formationId, f));

    let createdFormations = 0;
    let updatedFormations = 0;
    let createdPlans = 0;
    let nextNomorUrut = formations.reduce((max, f) => Math.max(max, f.nomorUrut || 0), 0) + 1;

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    const createdFormationIdByKey = new Map<string, string>();

    validMaster.forEach((row) => {
      const existing = row.existingFormationId
        ? existingById.get(row.existingFormationId)
        : undefined;
      const formationId = existing?.formationId || genDocId('ftkform');
      createdFormationIdByKey.set(`${row.unitKerja}|${row.namaJabatan.toLowerCase()}`, formationId);

      if (existing) {
        updatedFormations += 1;
        const resolvedNo =
          typeof row.nomorUrut === 'number' && Number.isFinite(row.nomorUrut) && row.nomorUrut >= 0 && row.nomorUrut <= 100000
            ? row.nomorUrut
            : existing.nomorUrut;
        ops.push((batch) => {
          batch.update(doc(db, 'ftk_formations', formationId), {
            formationId,
            dedupeKey: row.dedupeKey,
            nomorUrut: resolvedNo,
            unitKerja: row.unitKerja,
            bidang: clampStr(row.bidang, 256, existing.bidang),
            subBidang: clampStr(row.subBidang, 256, existing.subBidang),
            namaJabatan: clampStr(row.namaJabatan, 256, existing.namaJabatan),
            jenjangJabatan: clampStr(row.jenjangJabatan, 128, existing.jenjangJabatan),
            positionGrade: clampStr(row.positionGrade, 64, existing.positionGrade),
            ftkIdeal: Math.max(0, Math.min(10000, row.ftkIdeal)),
            useManualEksisting: row.useManualEksisting,
            manualEksisting: Math.max(0, Math.min(10000, row.manualEksisting)),
            manualAdjustmentNote: row.useManualEksisting
              ? `Diimpor dari ${clampStr(fileName, 120)}`
              : existing.manualAdjustmentNote ?? null,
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
        createdFormations += 1;
        const assignedNo =
          typeof row.nomorUrut === 'number' && Number.isFinite(row.nomorUrut) && row.nomorUrut >= 0 && row.nomorUrut <= 100000
            ? row.nomorUrut
            : nextNomorUrut++;
        ops.push((batch) => {
          batch.set(doc(db, 'ftk_formations', formationId), {
            formationId,
            dedupeKey: row.dedupeKey,
            nomorUrut: assignedNo,
            unitKerja: row.unitKerja,
            bidang: clampStr(row.bidang, 256, 'Penempatan Umum'),
            subBidang: clampStr(row.subBidang, 256, '-'),
            namaJabatan: clampStr(row.namaJabatan, 256),
            jenjangJabatan: clampStr(row.jenjangJabatan, 128, 'Generalist 2'),
            positionGrade: clampStr(row.positionGrade, 64, '-'),
            ftkIdeal: Math.max(0, Math.min(10000, row.ftkIdeal)),
            useManualEksisting: row.useManualEksisting,
            manualEksisting: Math.max(0, Math.min(10000, row.manualEksisting)),
            manualAdjustmentNote: row.useManualEksisting
              ? `Diimpor dari ${clampStr(fileName, 120)}`
              : null,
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

    const targetScenarioId = scenarioId || DEFAULT_BASELINE_SCENARIO.scenarioId;
    if (validPlans.length > 0 && !scenarios.some((s) => s.scenarioId === targetScenarioId)) {
      ops.push((batch) => {
        batch.set(doc(db, 'ftk_scenarios', targetScenarioId), {
          ...DEFAULT_BASELINE_SCENARIO,
          scenarioId: targetScenarioId,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    validPlans.forEach((plan) => {
      createdPlans += 1;
      const planId = genDocId('ftkplan');
      const linkedFormationId =
        plan.matchedFormationId ||
        createdFormationIdByKey.get(`${plan.unitKerja}|${plan.namaJabatan.toLowerCase()}`) ||
        null;
      ops.push((batch) => {
        batch.set(doc(db, 'ftk_workforce_plans', planId), {
          planId,
          scenarioId: targetScenarioId,
          formationId: linkedFormationId,
          unitKerja: plan.unitKerja,
          bidang: clampStr(plan.bidang, 256, 'Bidang Operasi'),
          namaJabatan: clampStr(plan.namaJabatan, 256),
          rencanaPemenuhan: Math.max(0, Math.min(10000, plan.rencanaPemenuhan)),
          jenisPemenuhan: plan.jenisPemenuhan,
          targetTahun: plan.targetTahun,
          targetPeriode: clampStr(plan.targetPeriode, 64, 'TW I'),
          statusUsulan: plan.statusUsulan,
          kandidatNama: plan.kandidatNama ? clampStr(plan.kandidatNama, 256) : null,
          kandidatEmployeeId: null,
          catatan: plan.catatan ? clampStr(plan.catatan, 1000) : null,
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
      const CHUNK = 400;
      for (let i = 0; i < ops.length; i += CHUNK) {
        const batch = writeBatch(db);
        ops.slice(i, i + CHUNK).forEach((fn) => fn(batch));
        if (i + CHUNK >= ops.length) {
          appendAuditToBatch(batch, {
            action: 'IMPORT',
            entityType: 'bulk_import',
            entityId: 'excel_import',
            entityLabel: clampStr(fileName, 256, 'Impor Excel FTK'),
            changeSummary: `Impor Excel ${fileName}: ${createdFormations} formasi baru, ${updatedFormations} formasi diperbarui, ${createdPlans} rencana pemenuhan ditambahkan (${skippedErrors} baris gagal validasi)`,
            afterData: {
              fileName,
              createdFormations,
              updatedFormations,
              createdPlans,
              skippedErrors,
            },
          });
        }
        await batch.commit();
      }

      if (ops.length > 0) {
        await logActivity({
          action: 'CREATE',
          entityType: 'ftk_ideal',
          entityId: 'excel_import',
          entityName: clampStr(fileName, 256, 'Impor Excel FTK Ideal'),
          description: `Impor Excel FTK selesai: ${createdFormations} baru, ${updatedFormations} diperbarui, ${createdPlans} rencana pemenuhan.`,
        });
      }

      return {
        createdFormations,
        updatedFormations,
        createdPlans,
        skippedErrors,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'ftk_formations');
      return {
        createdFormations: 0,
        updatedFormations: 0,
        createdPlans: 0,
        skippedErrors,
      };
    }
  };

  return {
    formations,
    scenarios: effectiveScenarios,
    rawScenarios: scenarios,
    plans,
    masterConfig,
    auditLogs,
    loading,
    canManage,
    saveFormation,
    deleteFormation,
    seedDefaultFormations,
    saveScenario,
    deleteScenario,
    saveWorkforcePlan,
    deleteWorkforcePlan,
    saveMasterConfig,
    executeWorkbookImport,
  };
};
