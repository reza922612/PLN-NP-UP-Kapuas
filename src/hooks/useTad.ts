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
  DEFAULT_TAD_VENDORS,
  makeVendorIdFromName,
} from '../data/tadConstants';
import {
  findDuplicateTadByNid,
  getTadDisplayLabel,
  normalizeTadPayload,
  TadEmployeeInput,
  validateTadFormInput,
} from '../lib/tadUtils';
import {
  TadAuditAction,
  TadAuditEntityType,
  TadAuditLogEntry,
  TadEmployee,
  TadVendorMaster,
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

async function writeTadAudit(params: {
  action: TadAuditAction;
  entityType: TadAuditEntityType;
  entityId: string;
  entityLabel: string;
  changeSummary: string;
  beforeData?: unknown;
  afterData?: unknown;
}) {
  const actor = makeActorMeta();
  if (!auth.currentUser) return;
  const auditId = makeUniqueId('tad_audit');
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
    await setDoc(doc(db, 'tad_audit_logs', auditId), {
      auditId,
      action: params.action,
      entityType: params.entityType,
      entityId: clamp(params.entityId, 128),
      entityLabel: clamp(params.entityLabel || 'TAD', 256),
      changeSummary: clamp(params.changeSummary || 'Perubahan data TAD', 512),
      beforeDataJson: serialize(params.beforeData),
      afterDataJson: serialize(params.afterData),
      actorUid: actor.uid,
      actorName: clamp(actor.name, 256),
      actorEmail: clamp(actor.email, 256),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('TAD audit log write skipped:', err);
  }
}

export function useTad(enabled = true) {
  const [records, setRecords] = useState<TadEmployee[]>([]);
  const [vendorDocs, setVendorDocs] = useState<TadVendorMaster[]>([]);
  const [auditLogs, setAuditLogs] = useState<TadAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setRecords([]);
      setVendorDocs([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const qEmployees = query(
      collection(db, 'tad_employees'),
      orderBy('updatedAt', 'desc')
    );
    const unsubEmployees = onSnapshot(
      qEmployees,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TadEmployee, 'id'>),
        }));
        setRecords(list);
        setLoading(false);
      },
      (err) => {
        console.error('Failed to subscribe tad_employees:', err);
        setError('Gagal memuat data Tenaga Alih Daya.');
        setLoading(false);
      }
    );

    const qVendors = query(
      collection(db, 'tad_vendors'),
      orderBy('namaPerusahaan', 'asc')
    );
    const unsubVendors = onSnapshot(
      qVendors,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TadVendorMaster, 'id'>),
        }));
        setVendorDocs(list);
      },
      (err) => {
        console.warn('Failed to subscribe tad_vendors:', err);
      }
    );

    const qAudits = query(
      collection(db, 'tad_audit_logs'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const unsubAudits = onSnapshot(
      qAudits,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TadAuditLogEntry, 'id'>),
        }));
        setAuditLogs(list);
      },
      (err) => {
        console.warn('Failed to subscribe tad_audit_logs:', err);
      }
    );

    return () => {
      unsubEmployees();
      unsubVendors();
      unsubAudits();
    };
  }, [enabled]);

  /**
   * Ensures all 4 default TAD provider companies always appear in Master & Dropdowns,
   * merged seamlessly with Firestore vendor docs containing uploaded logos / edits.
   */
  const vendors = useMemo<TadVendorMaster[]>(() => {
    const byId = new Map<string, TadVendorMaster>();
    const byName = new Map<string, TadVendorMaster>();

    vendorDocs.forEach((docItem) => {
      byId.set(docItem.vendorId, docItem);
      byName.set(docItem.namaPerusahaan.trim().toLowerCase(), docItem);
    });

    const merged: TadVendorMaster[] = DEFAULT_TAD_VENDORS.map((preset) => {
      const matched =
        byId.get(preset.vendorId) ||
        byName.get(preset.namaPerusahaan.toLowerCase());
      if (matched) return matched;
      return {
        vendorId: preset.vendorId,
        namaPerusahaan: preset.namaPerusahaan,
        kodeVendor: preset.kodeVendor,
        logoUrl: null,
        alamat: null,
        kontakPic: null,
        nomorTelepon: null,
        email: null,
        isActive: true,
        updatedByUid: 'system',
        updatedByName: 'Master Default',
        createdAt: null,
        updatedAt: null,
      };
    });

    const knownNames = new Set(
      merged.map((m) => m.namaPerusahaan.trim().toLowerCase())
    );
    vendorDocs.forEach((docItem) => {
      if (!knownNames.has(docItem.namaPerusahaan.trim().toLowerCase())) {
        merged.push(docItem);
      }
    });

    return merged;
  }, [vendorDocs]);

  const saveTadEmployee = async (
    input: TadEmployeeInput,
    existingRecord?: TadEmployee | null
  ): Promise<string> => {
    const validation = validateTadFormInput(input);
    if (!validation.valid) {
      const firstErr = Object.values(validation.errors)[0];
      throw new Error(firstErr || 'Format input tidak valid.');
    }

    const normalized = normalizeTadPayload(input);
    const existingId = existingRecord ? existingRecord.tadId || existingRecord.id : null;

    // Prevent duplicate NID ONLY when non-empty
    if (normalized.nid) {
      const duplicate = findDuplicateTadByNid(normalized.nid, records, existingId);
      if (duplicate) {
        throw new Error(
          `NID "${normalized.nid}" sudah terdaftar atas nama ${getTadDisplayLabel(duplicate)}.`
        );
      }
    }

    const actor = makeActorMeta();
    const tadId = existingId || makeUniqueId('tad');
    const docRef = doc(db, 'tad_employees', tadId);

    try {
      if (existingId && existingRecord) {
        await updateDoc(docRef, {
          ...normalized,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          updatedAt: serverTimestamp(),
        });

        const label = getTadDisplayLabel({ ...normalized, tadId });
        void Promise.allSettled([
          writeTadAudit({
            action: 'UPDATE',
            entityType: 'tad_employee',
            entityId: tadId,
            entityLabel: label,
            changeSummary: `Memperbarui data Tenaga Alih Daya: ${label}`,
            beforeData: {
              nama: existingRecord.nama,
              nid: existingRecord.nid,
              jabatan: existingRecord.jabatan,
              unitKerja: existingRecord.unitKerja,
              lokasiPembangkit: existingRecord.lokasiPembangkit,
              atasanNama: existingRecord.atasanNama,
              atasanJabatan: existingRecord.atasanJabatan,
              perusahaan: existingRecord.perusahaan,
            },
            afterData: {
              nama: normalized.nama,
              nid: normalized.nid,
              jabatan: normalized.jabatan,
              unitKerja: normalized.unitKerja,
              lokasiPembangkit: normalized.lokasiPembangkit,
              atasanNama: normalized.atasanNama,
              atasanJabatan: normalized.atasanJabatan,
              perusahaan: normalized.perusahaan,
            },
          }),
          logActivity({
            action: 'UPDATE',
            entityType: 'tad',
            entityId: tadId,
            entityName: label,
            description: `Memperbarui data Tenaga Alih Daya (TAD) ${label} · Unit: ${normalized.unitKerja || '—'}`,
          }),
        ]);
      } else {
        await setDoc(docRef, {
          tadId,
          ...normalized,
          createdByUid: actor.uid,
          createdByName: actor.name,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const label = getTadDisplayLabel({ ...normalized, tadId });
        void Promise.allSettled([
          writeTadAudit({
            action: 'CREATE',
            entityType: 'tad_employee',
            entityId: tadId,
            entityLabel: label,
            changeSummary: `Menambahkan data Tenaga Alih Daya baru: ${label}`,
            afterData: {
              nama: normalized.nama,
              nid: normalized.nid,
              jabatan: normalized.jabatan,
              unitKerja: normalized.unitKerja,
              lokasiPembangkit: normalized.lokasiPembangkit,
              atasanNama: normalized.atasanNama,
              atasanJabatan: normalized.atasanJabatan,
              perusahaan: normalized.perusahaan,
            },
          }),
          logActivity({
            action: 'CREATE',
            entityType: 'tad',
            entityId: tadId,
            entityName: label,
            description: `Menambahkan data Tenaga Alih Daya (TAD) baru: ${label}`,
          }),
        ]);
      }
      return tadId;
    } catch (err) {
      handleFirestoreError(
        err,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        `tad_employees/${tadId}`
      );
      throw err;
    }
  };

  const deleteTadEmployee = async (record: TadEmployee): Promise<void> => {
    const tadId = record.tadId || record.id;
    if (!tadId) return;
    const label = getTadDisplayLabel(record);

    try {
      await deleteDoc(doc(db, 'tad_employees', tadId));
      void Promise.allSettled([
        writeTadAudit({
          action: 'DELETE',
          entityType: 'tad_employee',
          entityId: tadId,
          entityLabel: label,
          changeSummary: `Menghapus data Tenaga Alih Daya: ${label}`,
          beforeData: {
            nama: record.nama,
            nid: record.nid,
            jabatan: record.jabatan,
            unitKerja: record.unitKerja,
            lokasiPembangkit: record.lokasiPembangkit,
            perusahaan: record.perusahaan,
          },
        }),
        logActivity({
          action: 'DELETE',
          entityType: 'tad',
          entityId: tadId,
          entityName: label,
          description: `Menghapus data Tenaga Alih Daya (TAD): ${label}`,
        }),
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tad_employees/${tadId}`);
      throw err;
    }
  };

  const saveVendorProfile = async (input: {
    vendorId?: string;
    namaPerusahaan: string;
    kodeVendor?: string | null;
    logoUrl?: string | null;
    alamat?: string | null;
    kontakPic?: string | null;
    nomorTelepon?: string | null;
    email?: string | null;
    isActive?: boolean;
  }): Promise<string> => {
    const namaClean = (input.namaPerusahaan || '').trim().slice(0, 256);
    if (!namaClean) {
      throw new Error('Nama perusahaan penyedia tidak boleh kosong.');
    }

    const vendorId = input.vendorId || makeVendorIdFromName(namaClean);
    const existingDoc = vendorDocs.find((v) => v.vendorId === vendorId);
    const actor = makeActorMeta();
    const cleanOpt = (v?: string | null, max = 256) => {
      if (!v) return null;
      const t = v.trim();
      return t ? t.slice(0, max) : null;
    };

    const payload = {
      vendorId,
      namaPerusahaan: namaClean,
      kodeVendor: cleanOpt(input.kodeVendor, 64),
      logoUrl: cleanOpt(input.logoUrl, 1024),
      alamat: cleanOpt(input.alamat, 512),
      kontakPic: cleanOpt(input.kontakPic, 256),
      nomorTelepon: cleanOpt(input.nomorTelepon, 64),
      email: cleanOpt(input.email, 256),
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      updatedByUid: actor.uid,
      updatedByName: actor.name,
      updatedAt: serverTimestamp(),
    };

    try {
      const ref = doc(db, 'tad_vendors', vendorId);
      if (existingDoc) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      void Promise.allSettled([
        writeTadAudit({
          action: 'VENDOR_LOGO',
          entityType: 'tad_vendor',
          entityId: vendorId,
          entityLabel: namaClean,
          changeSummary: `Memperbarui profil & logo perusahaan penyedia TAD: ${namaClean}`,
          afterData: {
            namaPerusahaan: namaClean,
            kodeVendor: payload.kodeVendor,
            hasLogo: Boolean(payload.logoUrl),
          },
        }),
        logActivity({
          action: existingDoc ? 'UPDATE' : 'CREATE',
          entityType: 'tad',
          entityId: vendorId,
          entityName: namaClean,
          description: `Memperbarui master perusahaan & logo TAD: ${namaClean}`,
        }),
      ]);

      return vendorId;
    } catch (err) {
      handleFirestoreError(
        err,
        existingDoc ? OperationType.UPDATE : OperationType.CREATE,
        `tad_vendors/${vendorId}`
      );
      throw err;
    }
  };

  return {
    records,
    vendors,
    auditLogs,
    loading,
    error,
    saveTadEmployee,
    deleteTadEmployee,
    saveVendorProfile,
  };
}
