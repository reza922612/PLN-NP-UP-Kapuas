import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logActivity } from '../lib/activityLogger';
import {
  DEFAULT_LAND_DISTRICTS,
  makeDistrictIdFromName,
} from '../data/landConstants';
import {
  buildUpdatedDocumentHistory,
  cleanOptionalLandText,
  findDuplicateLandByCertNo,
  getLandDisplayLabel,
  LandRecordInput,
  normalizeLandPayload,
} from '../lib/landUtils';
import {
  LandDuplicateStrategy,
  LandImportCommitResult,
  ValidatedLandImportRow,
} from '../lib/landImport';
import { LandJsonBackupPayload } from '../lib/landExport';
import {
  LandAuditAction,
  LandAuditEntityType,
  LandAuditLogEntry,
  LandDistrict,
  LandRecord,
} from '../types';

function makeActorMeta() {
  const user = auth.currentUser;
  return {
    uid: user?.uid || 'system',
    name: user?.displayName || user?.email?.split('@')[0] || 'Administrator',
    email: user?.email || 'admin@plnnusantarapower.co.id',
  };
}

function makeUniqueId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

async function writeLandAudit(params: {
  action: LandAuditAction;
  entityType: LandAuditEntityType;
  entityId: string;
  entityLabel: string;
  changeSummary: string;
  beforeData?: unknown;
  afterData?: unknown;
}) {
  if (!auth.currentUser) return;
  const actor = makeActorMeta();
  const auditId = makeUniqueId('land_audit');
  const clamp = (v: string, max: number) =>
    v.length > max ? `${v.slice(0, max - 3)}...` : v;
  const serialize = (obj: unknown) => {
    if (!obj) return null;
    try {
      const s = JSON.stringify(obj);
      return s.length > 3500 ? `${s.slice(0, 3500)}...` : s;
    } catch {
      return null;
    }
  };

  try {
    await setDoc(doc(db, 'land_audit_logs', auditId), {
      auditId,
      action: params.action,
      entityType: params.entityType,
      entityId: clamp(params.entityId, 128),
      entityLabel: clamp(params.entityLabel || 'Pertanahan', 256),
      changeSummary: clamp(params.changeSummary || 'Perubahan data pertanahan', 512),
      beforeDataJson: serialize(params.beforeData),
      afterDataJson: serialize(params.afterData),
      actorUid: actor.uid,
      actorName: clamp(actor.name, 256),
      actorEmail: clamp(actor.email, 256),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Land audit log write skipped:', err);
  }
}

function pickAuditSnapshot(record: Partial<LandRecord>) {
  return {
    distrik: record.distrik || null,
    jenisSertifikat: record.jenisSertifikat || null,
    nomorSertifikat: record.nomorSertifikat || null,
    lokasiSertifikat: record.lokasiSertifikat || null,
    kodeDasarHukum: record.kodeDasarHukum || null,
    lembaga: record.lembaga || null,
    tanggalTerbit: record.tanggalTerbit || null,
    tanggalBerakhir: record.tanggalBerakhir || null,
    keteranganRemark: record.keteranganRemark || null,
    waktuRemark: record.waktuRemark || null,
    jumlahHistoriDokumen: record.documentHistory?.length || 0,
  };
}

export function useLandRecords(enabled = true) {
  const [records, setRecords] = useState<LandRecord[]>([]);
  const [districtDocs, setDistrictDocs] = useState<LandDistrict[]>([]);
  const [auditLogs, setAuditLogs] = useState<LandAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setRecords([]);
      setDistrictDocs([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const qRecords = query(
      collection(db, 'land_records'),
      orderBy('updatedAt', 'desc')
    );
    const unsubRecords = onSnapshot(
      qRecords,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LandRecord, 'id'>),
        }));
        setRecords(list);
        setLoading(false);
      },
      (err) => {
        console.error('Failed to subscribe land_records:', err);
        setError('Gagal memuat data pertanahan UP Kapuas.');
        setLoading(false);
      }
    );

    const qDistricts = query(
      collection(db, 'land_districts'),
      orderBy('sortOrder', 'asc')
    );
    const unsubDistricts = onSnapshot(
      qDistricts,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LandDistrict, 'id'>),
        }));
        setDistrictDocs(list);
      },
      (err) => {
        console.warn('Failed to subscribe land_districts:', err);
      }
    );

    const qAudits = query(
      collection(db, 'land_audit_logs'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const unsubAudits = onSnapshot(
      qAudits,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LandAuditLogEntry, 'id'>),
        }));
        setAuditLogs(list);
      },
      (err) => {
        console.warn('Failed to subscribe land_audit_logs:', err);
      }
    );

    return () => {
      unsubRecords();
      unsubDistricts();
      unsubAudits();
    };
  }, [enabled]);

  /**
   * Dynamic master distrik merging default starter presets with Firestore records.
   * Any edit or deactivation saved to Firestore overrides the preset cleanly.
   */
  const districts = useMemo<LandDistrict[]>(() => {
    const byId = new Map<string, LandDistrict>();
    const byName = new Map<string, LandDistrict>();

    districtDocs.forEach((d) => {
      byId.set(d.districtId, d);
      byName.set(d.name.trim().toLowerCase(), d);
    });

    const merged: LandDistrict[] = DEFAULT_LAND_DISTRICTS.map((preset) => {
      const matched =
        byId.get(preset.districtId) ||
        byName.get(preset.name.toLowerCase());
      if (matched) return matched;
      return {
        districtId: preset.districtId,
        name: preset.name,
        code: preset.code,
        description: preset.description,
        isActive: true,
        sortOrder: preset.sortOrder,
        createdByUid: 'system',
        createdByName: 'Master Default',
        updatedByUid: 'system',
        updatedByName: 'Master Default',
        createdAt: null,
        updatedAt: null,
      };
    });

    const knownNames = new Set(merged.map((m) => m.name.trim().toLowerCase()));
    districtDocs.forEach((docItem) => {
      if (!knownNames.has(docItem.name.trim().toLowerCase())) {
        merged.push(docItem);
      }
    });

    return merged.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }, [districtDocs]);

  const activeDistricts = useMemo(
    () => districts.filter((d) => d.isActive),
    [districts]
  );

  const saveLandDistrict = async (input: {
    districtId?: string;
    name: string;
    code?: string | null;
    description?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }): Promise<string> => {
    const nameClean = cleanOptionalLandText(input.name, 128);
    if (!nameClean) {
      throw new Error('Nama distrik tidak boleh kosong.');
    }

    const districtId = input.districtId || makeDistrictIdFromName(nameClean);
    const existingDoc = districtDocs.find((d) => d.districtId === districtId);
    const duplicateName = districts.find(
      (d) =>
        d.districtId !== districtId &&
        d.name.trim().toLowerCase() === nameClean.toLowerCase()
    );
    if (duplicateName) {
      throw new Error(`Distrik "${nameClean}" sudah terdaftar.`);
    }

    const actor = makeActorMeta();
    const payload = {
      districtId,
      name: nameClean,
      code: cleanOptionalLandText(input.code, 32),
      description: cleanOptionalLandText(input.description, 512),
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      sortOrder:
        typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
          ? input.sortOrder
          : districts.length + 1,
      updatedByUid: actor.uid,
      updatedByName: actor.name,
      updatedAt: serverTimestamp(),
    };

    try {
      const ref = doc(db, 'land_districts', districtId);
      if (existingDoc) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdByUid: actor.uid,
          createdByName: actor.name,
          createdAt: serverTimestamp(),
        });
      }

      void Promise.allSettled([
        writeLandAudit({
          action: 'DISTRICT',
          entityType: 'land_district',
          entityId: districtId,
          entityLabel: nameClean,
          changeSummary: existingDoc
            ? `Memperbarui Master Distrik: ${nameClean} (${payload.isActive ? 'Aktif' : 'Nonaktif'})`
            : `Menambahkan Distrik baru: ${nameClean}`,
          beforeData: existingDoc
            ? { name: existingDoc.name, code: existingDoc.code, isActive: existingDoc.isActive }
            : null,
          afterData: { name: nameClean, code: payload.code, isActive: payload.isActive },
        }),
        logActivity({
          action: existingDoc ? 'UPDATE' : 'CREATE',
          entityType: 'land_record',
          entityId: districtId,
          entityName: `Distrik ${nameClean}`,
          description: existingDoc
            ? `Memperbarui Master Distrik Pertanahan: ${nameClean}`
            : `Menambahkan Master Distrik Pertanahan baru: ${nameClean}`,
        }),
      ]);

      return districtId;
    } catch (err) {
      handleFirestoreError(
        err,
        existingDoc ? OperationType.UPDATE : OperationType.CREATE,
        `land_districts/${districtId}`
      );
      throw err;
    }
  };

  const toggleDistrictActive = async (district: LandDistrict): Promise<void> => {
    await saveLandDistrict({
      districtId: district.districtId,
      name: district.name,
      code: district.code,
      description: district.description,
      sortOrder: district.sortOrder,
      isActive: !district.isActive,
    });
  };

  const saveLandRecord = async (
    input: LandRecordInput,
    existingRecord?: LandRecord | null
  ): Promise<string> => {
    const normalized = normalizeLandPayload(input);
    const existingId = existingRecord ? existingRecord.landId || existingRecord.id : null;

    if (normalized.nomorSertifikat) {
      const dup = findDuplicateLandByCertNo(normalized.nomorSertifikat, records, existingId);
      if (dup) {
        throw new Error(
          `Nomor Sertifikat "${normalized.nomorSertifikat}" sudah terdaftar pada ${getLandDisplayLabel(dup)}.`
        );
      }
    }

    const actor = makeActorMeta();
    const landId = existingId || makeUniqueId('land');
    const docRef = doc(db, 'land_records', landId);
    const nowIso = new Date().toISOString();

    const nextDocumentHistory = buildUpdatedDocumentHistory({
      existingHistory: existingRecord?.documentHistory,
      previousRecord: existingRecord || null,
      nextPayload: normalized,
      actorUid: actor.uid,
      actorName: actor.name,
      uploadedAt: nowIso,
    });

    try {
      if (existingId && existingRecord) {
        await updateDoc(docRef, {
          ...normalized,
          tanggalInputData: existingRecord.tanggalInputData || normalized.tanggalInputData || nowIso,
          documentHistory: nextDocumentHistory,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          updatedAt: serverTimestamp(),
        });

        const label = getLandDisplayLabel({ ...normalized, landId });
        void Promise.allSettled([
          writeLandAudit({
            action: 'UPDATE',
            entityType: 'land_record',
            entityId: landId,
            entityLabel: label,
            changeSummary: `Memperbarui data pertanahan: ${label}`,
            beforeData: pickAuditSnapshot(existingRecord),
            afterData: pickAuditSnapshot({ ...normalized, documentHistory: nextDocumentHistory }),
          }),
          logActivity({
            action: 'UPDATE',
            entityType: 'land_record',
            entityId: landId,
            entityName: label,
            description: `Memperbarui data pertanahan ${label} · Distrik: ${normalized.distrik || '—'}`,
          }),
        ]);
      } else {
        const tanggalInputData = normalized.tanggalInputData || nowIso;
        await setDoc(docRef, {
          landId,
          ...normalized,
          tanggalInputData,
          documentHistory: nextDocumentHistory,
          inputByUid: actor.uid,
          inputByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const label = getLandDisplayLabel({ ...normalized, landId });
        void Promise.allSettled([
          writeLandAudit({
            action: 'CREATE',
            entityType: 'land_record',
            entityId: landId,
            entityLabel: label,
            changeSummary: `Menambahkan data pertanahan baru: ${label}`,
            afterData: pickAuditSnapshot({ ...normalized, documentHistory: nextDocumentHistory }),
          }),
          logActivity({
            action: 'CREATE',
            entityType: 'land_record',
            entityId: landId,
            entityName: label,
            description: `Menambahkan data pertanahan baru ${label} · Distrik: ${normalized.distrik || '—'}`,
          }),
        ]);
      }

      return landId;
    } catch (err) {
      handleFirestoreError(
        err,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        `land_records/${landId}`
      );
      throw err;
    }
  };

  const deleteLandRecord = async (record: LandRecord): Promise<void> => {
    const landId = record.landId || record.id;
    if (!landId) return;
    const label = getLandDisplayLabel(record);

    try {
      await deleteDoc(doc(db, 'land_records', landId));
      void Promise.allSettled([
        writeLandAudit({
          action: 'DELETE',
          entityType: 'land_record',
          entityId: landId,
          entityLabel: label,
          changeSummary: `Menghapus data pertanahan: ${label}`,
          beforeData: pickAuditSnapshot(record),
        }),
        logActivity({
          action: 'DELETE',
          entityType: 'land_record',
          entityId: landId,
          entityName: label,
          description: `Menghapus data pertanahan: ${label}`,
        }),
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `land_records/${landId}`);
      throw err;
    }
  };

  const commitLandBulkImport = async (params: {
    fileName: string;
    rows: ValidatedLandImportRow[];
    duplicateStrategy: LandDuplicateStrategy;
  }): Promise<LandImportCommitResult> => {
    const actor = makeActorMeta();
    const nowIso = new Date().toISOString();

    const byCert = new Map<string, LandRecord>();
    records.forEach((r) => {
      const k = (r.nomorSertifikat || '').trim().toLowerCase();
      if (k && !byCert.has(k)) byCert.set(k, r);
    });

    let createdCount = 0;
    let updatedCount = 0;
    let skippedDuplicateCount = 0;
    const failedRows: LandImportCommitResult['failedRows'] = [];

    // Also auto-register unknown districts if needed? Keep districts clean or only store distrik string
    for (const row of params.rows) {
      if (!row.isValid) {
        failedRows.push({
          rowIndex: row.rowIndex,
          nomorSertifikat: row.payload.nomorSertifikat || '',
          distrik: row.payload.distrik || '',
          reason: row.errors.join('; ') || 'Data tidak valid',
        });
        continue;
      }

      const normalized = normalizeLandPayload(row.payload);
      const certKey = (normalized.nomorSertifikat || '').trim().toLowerCase();
      const existingMatch = certKey ? byCert.get(certKey) : undefined;

      if (existingMatch && params.duplicateStrategy === 'skip') {
        skippedDuplicateCount += 1;
        continue;
      }

      try {
        if (existingMatch) {
          const landId = existingMatch.landId || existingMatch.id!;
          const mergedPayload = {
            ...normalized,
            dokumenSertifikatUrl: existingMatch.dokumenSertifikatUrl || null,
            dokumenSertifikatName: existingMatch.dokumenSertifikatName || null,
            dokumenDasarHukumUrl: existingMatch.dokumenDasarHukumUrl || null,
            dokumenDasarHukumName: existingMatch.dokumenDasarHukumName || null,
            dokumenPendukungUrl: existingMatch.dokumenPendukungUrl || null,
            dokumenPendukungName: existingMatch.dokumenPendukungName || null,
            fotoScanUrl: existingMatch.fotoScanUrl || null,
            fotoScanName: existingMatch.fotoScanName || null,
          };
          const preservedHistory = Array.isArray(existingMatch.documentHistory)
            ? existingMatch.documentHistory
            : [];

          await updateDoc(doc(db, 'land_records', landId), {
            ...mergedPayload,
            tanggalInputData: existingMatch.tanggalInputData || nowIso,
            documentHistory: preservedHistory,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            updatedAt: serverTimestamp(),
          });

          byCert.set(certKey, { ...existingMatch, ...mergedPayload, landId });
          updatedCount += 1;
        } else {
          const landId = makeUniqueId('land');
          const newDoc = {
            landId,
            ...normalized,
            tanggalInputData: nowIso,
            documentHistory: [],
            inputByUid: actor.uid,
            inputByName: actor.name,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
          };
          await setDoc(doc(db, 'land_records', landId), {
            ...newDoc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (certKey) {
            byCert.set(certKey, { ...newDoc, createdAt: null, updatedAt: null });
          }
          createdCount += 1;
        }
      } catch (err: any) {
        failedRows.push({
          rowIndex: row.rowIndex,
          nomorSertifikat: normalized.nomorSertifikat || '',
          distrik: normalized.distrik || '',
          reason: err?.message || 'Gagal menyimpan ke database',
        });
      }
    }

    const summaryText = `Import ${params.fileName}: ${createdCount} baru, ${updatedCount} diperbarui, ${skippedDuplicateCount} duplikat dilewati, ${failedRows.length} gagal.`;

    void Promise.allSettled([
      writeLandAudit({
        action: 'IMPORT',
        entityType: 'bulk_import',
        entityId: makeUniqueId('import'),
        entityLabel: params.fileName,
        changeSummary: summaryText,
        afterData: {
          totalSelected: params.rows.length,
          createdCount,
          updatedCount,
          skippedDuplicateCount,
          failedCount: failedRows.length,
          duplicateStrategy: params.duplicateStrategy,
        },
      }),
      logActivity({
        action: createdCount === 0 && updatedCount > 0 ? 'UPDATE' : 'CREATE',
        entityType: 'land_record',
        entityId: 'bulk_import',
        entityName: params.fileName,
        description: summaryText,
      }),
    ]);

    return {
      totalSelected: params.rows.length,
      createdCount,
      updatedCount,
      skippedDuplicateCount,
      failedCount: failedRows.length,
      failedRows,
    };
  };

  const restoreLandJsonBackup = async (
    backup: LandJsonBackupPayload,
    overwriteExisting: boolean
  ): Promise<{ restoredRecords: number; restoredDistricts: number; skipped: number }> => {
    const actor = makeActorMeta();
    let restoredDistricts = 0;
    let restoredRecords = 0;
    let skipped = 0;

    if (Array.isArray(backup.districts)) {
      for (const d of backup.districts) {
        if (!d.name) continue;
        const distId = d.districtId || makeDistrictIdFromName(d.name);
        const existingDist = districtDocs.find((x) => x.districtId === distId);
        if (existingDist && !overwriteExisting) continue;
        const ref = doc(db, 'land_districts', distId);
        const payload = {
          districtId: distId,
          name: cleanOptionalLandText(d.name, 128) || d.name,
          code: cleanOptionalLandText(d.code, 32),
          description: cleanOptionalLandText(d.description, 512),
          isActive: Boolean(d.isActive),
          sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 1,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          updatedAt: serverTimestamp(),
        };
        if (existingDist) {
          await updateDoc(ref, payload);
        } else {
          await setDoc(ref, {
            ...payload,
            createdByUid: actor.uid,
            createdByName: actor.name,
            createdAt: serverTimestamp(),
          });
        }
        restoredDistricts += 1;
      }
    }

    const existingMap = new Map<string, LandRecord>(
      records.map((r) => [r.landId || r.id || '', r])
    );
    for (const item of backup.records) {
      const landId = item.landId && /^[a-zA-Z0-9_-]+$/.test(item.landId)
        ? item.landId
        : makeUniqueId('land');
      const existingRec = existingMap.get(landId);
      if (existingRec && !overwriteExisting) {
        skipped += 1;
        continue;
      }
      const normalized = normalizeLandPayload(item);
      const mergedHistory = Array.isArray(item.documentHistory)
        ? item.documentHistory
        : existingRec?.documentHistory || [];
      const ref = doc(db, 'land_records', landId);
      if (existingRec) {
        const finalHistory =
          mergedHistory.length >= (existingRec.documentHistory?.length || 0)
            ? mergedHistory
            : existingRec.documentHistory || [];
        await updateDoc(ref, {
          ...normalized,
          documentHistory: finalHistory,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          landId,
          ...normalized,
          tanggalInputData: normalized.tanggalInputData || new Date().toISOString(),
          documentHistory: mergedHistory,
          inputByUid: actor.uid,
          inputByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      restoredRecords += 1;
    }

    const summary = `Restore JSON Backup (${backup.exportedAt}): ${restoredRecords} data pertanahan & ${restoredDistricts} distrik dipulihkan (${skipped} dilewati).`;
    void Promise.allSettled([
      writeLandAudit({
        action: 'BACKUP_RESTORE',
        entityType: 'backup_restore',
        entityId: makeUniqueId('restore'),
        entityLabel: `Backup ${backup.exportedAt.slice(0, 10)}`,
        changeSummary: summary,
        afterData: { restoredRecords, restoredDistricts, skipped, overwriteExisting },
      }),
      logActivity({
        action: 'CREATE',
        entityType: 'land_record',
        entityId: 'backup_restore',
        entityName: 'Restore Backup Data Pertanahan',
        description: summary,
      }),
    ]);

    return { restoredRecords, restoredDistricts, skipped };
  };

  return {
    records,
    districts,
    activeDistricts,
    auditLogs,
    loading,
    error,
    saveLandDistrict,
    toggleDistrictActive,
    saveLandRecord,
    deleteLandRecord,
    commitLandBulkImport,
    restoreLandJsonBackup,
  };
}
