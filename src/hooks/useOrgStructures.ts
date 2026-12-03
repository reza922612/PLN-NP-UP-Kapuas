import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  OrgPositionCategoryItem,
  OrgPositionStatus,
  OrgStructureConfig,
  OrgStructureMode,
  OrgStructureNodeItem,
  OrgStructureRevision,
  SppdUnitWork,
} from '../types';
import {
  DEFAULT_ORG_POSITION_CATEGORIES,
  getSafeStoredPhotoUrl,
  getUnitCodeById,
  OrgUnitCode,
} from '../data/orgUnits';
import { logActivity } from '../lib/activityLogger';

const clampStr = (val: unknown, max: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val.trim() : '';
  if (!s) return fallback;
  return s.length > max ? s.slice(0, max) : s;
};

const clampOptStr = (val: unknown, max: number): string | null => {
  const s = typeof val === 'string' ? val.trim() : '';
  if (!s) return null;
  return s.length > max ? s.slice(0, max) : s;
};

const clampTierRank = (rank: unknown): 0 | 1 | 2 | 3 => {
  const n = typeof rank === 'number' ? Math.trunc(rank) : 3;
  if (n <= 0) return 0;
  if (n === 1) return 1;
  if (n === 2) return 2;
  return 3;
};

const sanitizeStatus = (status: unknown): OrgPositionStatus => {
  if (status === 'Kosong' || status === 'Nonaktif') return status;
  return 'Terisi';
};

export const sanitizeOrgCategories = (
  categories: OrgPositionCategoryItem[]
): OrgPositionCategoryItem[] => {
  const source = categories.length > 0 ? categories : DEFAULT_ORG_POSITION_CATEGORIES;
  const seen = new Set<string>();
  const cleaned: OrgPositionCategoryItem[] = [];

  for (const cat of source) {
    const id = clampStr(cat.id, 64, `cat-${cleaned.length + 1}`);
    if (seen.has(id)) continue;
    seen.add(id);
    cleaned.push({
      id,
      label: clampStr(cat.label, 128, 'Kategori Posisi'),
      tierRank: clampTierRank(cat.tierRank),
      isDefault: Boolean(cat.isDefault),
    });
    if (cleaned.length >= 40) break;
  }

  return cleaned.length > 0 ? cleaned : DEFAULT_ORG_POSITION_CATEGORIES;
};

export const sanitizeOrgNodes = (
  nodes: OrgStructureNodeItem[],
  unitId: SppdUnitWork
): OrgStructureNodeItem[] => {
  const seen = new Set<string>();
  const cleaned: OrgStructureNodeItem[] = [];

  for (let i = 0; i < nodes.length && cleaned.length < 500; i += 1) {
    const raw = nodes[i];
    const nodeId = clampStr(raw.nodeId, 128, `node_${i + 1}`);
    if (seen.has(nodeId)) continue;
    seen.add(nodeId);

    const status = sanitizeStatus(raw.status);
    const displayNameFallback = status === 'Kosong' ? 'Posisi Kosong' : 'Pegawai';

    cleaned.push({
      nodeId,
      unitId,
      positionTitle: clampStr(raw.positionTitle, 256, 'Staf Pelaksana'),
      categoryId: clampStr(raw.categoryId, 64, 'cat-staff-pelaksana'),
      categoryLabel: clampStr(raw.categoryLabel, 128, 'Staff / Pegawai Pelaksana'),
      tierRank: clampTierRank(raw.tierRank),
      bidang: clampStr(raw.bidang, 256, 'Penempatan Umum'),
      status,
      employeeId: clampOptStr(raw.employeeId, 128),
      displayName: clampStr(raw.displayName, 256, displayNameFallback),
      nip: clampOptStr(raw.nip, 64),
      photoUrl: getSafeStoredPhotoUrl(raw.photoUrl),
      refJabatanResmi: clampOptStr(raw.refJabatanResmi, 256),
      refBidangResmi: clampOptStr(raw.refBidangResmi, 256),
      refUnitResmi: clampOptStr(raw.refUnitResmi, 128),
      parentNodeId:
        raw.parentNodeId && raw.parentNodeId !== nodeId
          ? clampOptStr(raw.parentNodeId, 128)
          : null,
      externalCoordinatorLabel: clampOptStr(raw.externalCoordinatorLabel, 256),
      sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : (i + 1) * 10,
      allowDuplicateEmployee: Boolean(raw.allowDuplicateEmployee),
      notes: clampOptStr(raw.notes, 300),
    });
  }

  return cleaned;
};

export const sanitizeExcludedIds = (ids: string[]): string[] => {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const id of ids) {
    const trimmed = clampStr(id, 128);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= 500) break;
  }
  return cleaned;
};

export interface OrgActorInfo {
  uid: string;
  name: string;
  email: string;
}

export interface SaveUnitOrgStructureInput {
  unitId: SppdUnitWork;
  mode: OrgStructureMode;
  categories: OrgPositionCategoryItem[];
  nodes: OrgStructureNodeItem[];
  excludedEmployeeIds: string[];
  actionType: 'CREATE' | 'UPDATE' | 'SYNC' | 'ROLLBACK';
  changeSummary: string;
  actor: OrgActorInfo;
}

export function useOrgStructures() {
  const [configs, setConfigs] = useState<OrgStructureConfig[]>([]);
  const [revisions, setRevisions] = useState<OrgStructureRevision[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubConfigs = onSnapshot(
      collection(db, 'org_structures'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as OrgStructureConfig[];
        setConfigs(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'org_structures');
      }
    );

    const revQuery = query(
      collection(db, 'org_structure_revisions'),
      orderBy('createdAt', 'desc'),
      limit(80)
    );
    const unsubRevs = onSnapshot(
      revQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as OrgStructureRevision[];
        setRevisions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'org_structure_revisions');
      }
    );

    return () => {
      unsubConfigs();
      unsubRevs();
    };
  }, []);

  const configByUnit = useMemo(() => {
    const map = new Map<SppdUnitWork, OrgStructureConfig>();
    configs.forEach((cfg) => {
      map.set(cfg.unitId, cfg);
    });
    return map;
  }, [configs]);

  const getRevisionsForUnit = useCallback(
    (unitId: SppdUnitWork) => {
      const code = getUnitCodeById(unitId);
      return revisions
        .filter((r) => r.unitCode === code || r.unitId === unitId)
        .sort((a, b) => (b.version || 0) - (a.version || 0));
    },
    [revisions]
  );

  const saveUnitOrgStructure = useCallback(
    async (input: SaveUnitOrgStructureInput) => {
      const unitCode: OrgUnitCode = getUnitCodeById(input.unitId);
      const existing = configs.find((c) => c.unitCode === unitCode || c.unitId === input.unitId);
      const nextVersion = Math.min(100000, (existing?.version || 0) + 1);

      const cleanCategories = sanitizeOrgCategories(input.categories);
      const cleanNodes = sanitizeOrgNodes(input.nodes, input.unitId);
      const cleanExcluded = sanitizeExcludedIds(input.excludedEmployeeIds);
      const cleanSummary = clampStr(
        input.changeSummary,
        500,
        `Pembaruan struktur organisasi ${input.unitId}`
      );
      const actorUid = clampStr(input.actor.uid, 128, 'unknown');
      const actorName = clampStr(input.actor.name, 256, 'Administrator');
      const actorEmail = clampStr(input.actor.email, 256, 'admin@plnnusantarapower.co.id');

      const approxBytes = new Blob([
        JSON.stringify({ cleanCategories, cleanNodes, cleanExcluded }),
      ]).size;
      if (approxBytes > 900_000) {
        throw new Error(
          'Ukuran data struktur melebihi batas dokumen Firestore. Kurangi jumlah catatan atau node nonaktif.'
        );
      }

      const revisionId = `rev_${unitCode}_v${nextVersion}_${Date.now()}`;
      const batch = writeBatch(db);

      const configRef = doc(db, 'org_structures', unitCode);
      const configPayload: Record<string, unknown> = {
        unitCode,
        unitId: input.unitId,
        mode: input.mode,
        categories: cleanCategories,
        nodes: cleanNodes,
        excludedEmployeeIds: cleanExcluded,
        version: nextVersion,
        lastChangeSummary: cleanSummary,
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedByEmail: actorEmail,
        createdAt: existing?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const revisionRef = doc(db, 'org_structure_revisions', revisionId);
      const revisionPayload: Record<string, unknown> = {
        revisionId,
        unitCode,
        unitId: input.unitId,
        version: nextVersion,
        actionType: existing ? input.actionType : 'CREATE',
        changeSummary: cleanSummary,
        actorUid,
        actorName,
        actorEmail,
        snapshot: {
          mode: input.mode,
          categories: cleanCategories,
          nodes: cleanNodes,
          excludedEmployeeIds: cleanExcluded,
        },
        createdAt: serverTimestamp(),
      };

      batch.set(configRef, configPayload);
      batch.set(revisionRef, revisionPayload);

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `org_structures/${unitCode}`
        );
      }

      await logActivity({
        action: existing ? 'UPDATE' : 'CREATE',
        entityType: 'org_structure',
        entityId: unitCode,
        entityName: `Struktur Organisasi ${input.unitId} (v${nextVersion})`,
        description: cleanSummary,
      });

      return { unitCode, version: nextVersion, revisionId };
    },
    [configs]
  );

  const rollbackUnitOrgStructure = useCallback(
    async (revision: OrgStructureRevision, actor: OrgActorInfo) => {
      return saveUnitOrgStructure({
        unitId: revision.unitId,
        mode: revision.snapshot.mode,
        categories: revision.snapshot.categories,
        nodes: revision.snapshot.nodes,
        excludedEmployeeIds: revision.snapshot.excludedEmployeeIds,
        actionType: 'ROLLBACK',
        changeSummary: `Rollback struktur ${revision.unitId} ke Revisi v${revision.version} (${revision.changeSummary})`,
        actor,
      });
    },
    [saveUnitOrgStructure]
  );

  return {
    configs,
    configByUnit,
    revisions,
    getRevisionsForUnit,
    loading,
    saveUnitOrgStructure,
    rollbackUnitOrgStructure,
  };
}
