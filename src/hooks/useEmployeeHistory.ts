import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  ActivityAction,
  Employee,
  EmployeeEducationHistory,
  EmployeeEvaluationHistory,
  EmployeeGradeHistory,
  EmployeeHistoryAuditAction,
  EmployeeHistoryAuditEntityType,
  EmployeeHistoryAuditEntry,
  EmployeePositionHistory,
  EmployeeTrainingHistory,
} from '../types';
import { buildTrainingDedupeKey } from '../lib/employeeHistoryUtils';
import {
  AnalyzedTrainingImportRow,
  DuplicateImportPolicy,
} from '../lib/employeeTrainingImport';

export interface UseEmployeeHistoryOptions {
  enabled?: boolean;
  employeeId?: string;
}

const makeId = (prefix: string): string =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

export function useEmployeeHistory(options: UseEmployeeHistoryOptions = {}) {
  const { enabled = true, employeeId } = options;
  const { user, profile } = useAuth();

  const [educations, setEducations] = useState<EmployeeEducationHistory[]>([]);
  const [trainings, setTrainings] = useState<EmployeeTrainingHistory[]>([]);
  const [evaluations, setEvaluations] = useState<EmployeeEvaluationHistory[]>([]);
  const [positions, setPositions] = useState<EmployeePositionHistory[]>([]);
  const [grades, setGrades] = useState<EmployeeGradeHistory[]>([]);
  const [auditLogs, setAuditLogs] = useState<EmployeeHistoryAuditEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const isAdminOrSuper = profile?.role === 'admin' || profile?.role === 'super_admin';
  const isViewerOrHigher =
    profile?.role === 'viewer' || isAdminOrSuper;
  const isOwnEmployeeProfile =
    profile?.role === 'employee' &&
    Boolean(employeeId) &&
    profile?.employeeId === employeeId;

  const canReadStandardHistory =
    enabled && Boolean(user) && Boolean(profile) && (isViewerOrHigher || isOwnEmployeeProfile);
  const canViewEvaluations =
    enabled && Boolean(user) && Boolean(profile) && (isAdminOrSuper || isOwnEmployeeProfile);

  useEffect(() => {
    if (!canReadStandardHistory) {
      setEducations([]);
      setTrainings([]);
      setEvaluations([]);
      setPositions([]);
      setGrades([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const buildQuery = (colName: string, rowLimit = 2000) =>
      employeeId
        ? query(collection(db, colName), where('employeeId', '==', employeeId), limit(rowLimit))
        : query(collection(db, colName), limit(rowLimit));

    let pendingCount = canViewEvaluations ? 5 : 4;
    const markSettled = () => {
      pendingCount -= 1;
      if (pendingCount <= 0) setLoading(false);
    };

    const unsubEdu = onSnapshot(
      buildQuery('employee_educations'),
      (snap) => {
        setEducations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeEducationHistory, 'id'>) }))
        );
        markSettled();
      },
      (err) => {
        console.error('Error listening employee_educations:', err);
        setError('Gagal memuat riwayat pendidikan.');
        markSettled();
      }
    );

    const unsubTrn = onSnapshot(
      buildQuery('employee_trainings', 4000),
      (snap) => {
        setTrainings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeTrainingHistory, 'id'>) }))
        );
        markSettled();
      },
      (err) => {
        console.error('Error listening employee_trainings:', err);
        setError('Gagal memuat riwayat pelatihan.');
        markSettled();
      }
    );

    const unsubPos = onSnapshot(
      buildQuery('employee_positions'),
      (snap) => {
        setPositions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeePositionHistory, 'id'>) }))
        );
        markSettled();
      },
      (err) => {
        console.error('Error listening employee_positions:', err);
        setError('Gagal memuat riwayat jabatan.');
        markSettled();
      }
    );

    const unsubGrd = onSnapshot(
      buildQuery('employee_grades'),
      (snap) => {
        setGrades(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeGradeHistory, 'id'>) }))
        );
        markSettled();
      },
      (err) => {
        console.error('Error listening employee_grades:', err);
        setError('Gagal memuat riwayat grade.');
        markSettled();
      }
    );

    let unsubEval: (() => void) | undefined;
    if (canViewEvaluations) {
      unsubEval = onSnapshot(
        buildQuery('employee_evaluations'),
        (snap) => {
          setEvaluations(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeEvaluationHistory, 'id'>) }))
          );
          markSettled();
        },
        (err) => {
          console.error('Error listening employee_evaluations:', err);
          setEvaluations([]);
          markSettled();
        }
      );
    } else {
      setEvaluations([]);
    }

    let unsubAudit: (() => void) | undefined;
    if (isViewerOrHigher) {
      unsubAudit = onSnapshot(
        employeeId
          ? query(collection(db, 'employee_history_audit_logs'), where('employeeId', '==', employeeId), limit(150))
          : query(collection(db, 'employee_history_audit_logs'), limit(150)),
        (snap) => {
          setAuditLogs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeHistoryAuditEntry, 'id'>) }))
          );
        },
        () => {
          setAuditLogs([]);
        }
      );
    }

    return () => {
      unsubEdu();
      unsubTrn();
      unsubPos();
      unsubGrd();
      unsubEval?.();
      unsubAudit?.();
    };
  }, [canReadStandardHistory, canViewEvaluations, isViewerOrHigher, employeeId]);

  const writeAudit = useCallback(
    (params: {
      action: EmployeeHistoryAuditAction;
      entityType: EmployeeHistoryAuditEntityType;
      entityId: string;
      employeeId: string;
      nip: string;
      entityLabel: string;
      changeSummary: string;
    }): Promise<void> => {
      if (!user || !profile) return Promise.resolve();
      const actorName = (profile.displayName || user.email || 'Admin SIMAP').slice(0, 256);
      const actorEmail = (profile.email || user.email || 'simap@plnnp.co.id').slice(0, 256);
      const auditId = makeId('ehaudit');

      const tasks: Promise<unknown>[] = [
        setDoc(doc(db, 'employee_history_audit_logs', auditId), {
          auditId,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId.slice(0, 128),
          employeeId: params.employeeId.slice(0, 128),
          nip: params.nip.slice(0, 64),
          entityLabel: params.entityLabel.slice(0, 256),
          changeSummary: params.changeSummary.slice(0, 512),
          actorUid: user.uid,
          actorName,
          actorEmail,
          createdAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Failed to write employee_history_audit_logs:', err);
        }),
      ];

      if (isAdminOrSuper && params.action !== 'CV_EXPORT') {
        const mappedAction: ActivityAction =
          params.action === 'IMPORT'
            ? 'CREATE'
            : (params.action as ActivityAction);
        const logId = makeId('act');
        tasks.push(
          setDoc(doc(db, 'activity_logs', logId), {
            action: mappedAction,
            entityType: 'employee_history',
            entityId: params.entityId.slice(0, 128),
            entityName: params.entityLabel.slice(0, 256),
            description: params.changeSummary.slice(0, 512),
            actorUid: user.uid,
            actorEmail,
            actorName,
            actorRole: profile.role,
            createdAt: serverTimestamp(),
          }).catch((err) => {
            console.warn('Failed to mirror activity_logs:', err);
          })
        );
      }

      void Promise.allSettled(tasks);
      return Promise.resolve();
    },
    [user, profile, isAdminOrSuper]
  );

  const actorFields = useMemo(() => {
    const uid = user?.uid || '';
    const name = (profile?.displayName || user?.email || 'Admin SIMAP').slice(0, 256);
    return { uid, name };
  }, [user?.uid, user?.email, profile?.displayName]);

  // --- 1. Education CRUD ---
  const saveEducation = useCallback(
    async (
      input: Omit<
        EmployeeEducationHistory,
        'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
      >,
      existingRecord?: EmployeeEducationHistory | null
    ) => {
      if (!isAdminOrSuper || !actorFields.uid) {
        throw new Error('Hanya Administrator yang dapat mengelola riwayat pendidikan.');
      }
      const recordId = existingRecord?.recordId || existingRecord?.id || makeId('edu');
      const payload = {
        recordId,
        employeeId: input.employeeId,
        nip: input.nip.trim(),
        namaPegawai: input.namaPegawai.trim(),
        jenjangPendidikan: input.jenjangPendidikan,
        namaInstitusi: input.namaInstitusi.trim(),
        jurusan: input.jurusan?.trim() || null,
        kotaLokasi: input.kotaLokasi?.trim() || null,
        tahunMasuk: String(input.tahunMasuk || '').trim(),
        tahunLulus: input.tahunLulus ? String(input.tahunLulus).trim() : null,
        statusPendidikan: input.statusPendidikan || 'Lulus',
        gelarPendidikan: input.gelarPendidikan?.trim() || null,
        nomorIjazah: input.nomorIjazah?.trim() || null,
        keterangan: input.keterangan?.trim() || null,
        ijazahUrl: input.ijazahUrl || null,
        ijazahName: input.ijazahName || null,
        createdByUid: existingRecord?.createdByUid || actorFields.uid,
        createdByName: existingRecord?.createdByName || actorFields.name,
        updatedByUid: actorFields.uid,
        updatedByName: actorFields.name,
        createdAt: existingRecord?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'employee_educations', recordId), payload);
      await writeAudit({
        action: existingRecord ? 'UPDATE' : 'CREATE',
        entityType: 'education',
        entityId: recordId,
        employeeId: payload.employeeId,
        nip: payload.nip,
        entityLabel: `${payload.namaPegawai} · ${payload.jenjangPendidikan} ${payload.namaInstitusi}`,
        changeSummary: `${existingRecord ? 'Memperbarui' : 'Menambahkan'} riwayat pendidikan ${payload.jenjangPendidikan} di ${payload.namaInstitusi} (${payload.nip}).`,
      });
      return recordId;
    },
    [isAdminOrSuper, actorFields, writeAudit]
  );

  const deleteEducation = useCallback(
    async (record: EmployeeEducationHistory) => {
      if (!isAdminOrSuper) throw new Error('Akses ditolak.');
      const id = record.recordId || record.id || '';
      await deleteDoc(doc(db, 'employee_educations', id));
      await writeAudit({
        action: 'DELETE',
        entityType: 'education',
        entityId: id,
        employeeId: record.employeeId,
        nip: record.nip,
        entityLabel: `${record.namaPegawai} · ${record.jenjangPendidikan} ${record.namaInstitusi}`,
        changeSummary: `Menghapus riwayat pendidikan ${record.jenjangPendidikan} di ${record.namaInstitusi} (${record.nip}).`,
      });
    },
    [isAdminOrSuper, writeAudit]
  );

  // --- 2. Training CRUD & Bulk Import ---
  const saveTraining = useCallback(
    async (
      input: Omit<
        EmployeeTrainingHistory,
        'id' | 'recordId' | 'dedupeKey' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
      >,
      existingRecord?: EmployeeTrainingHistory | null
    ) => {
      if (!isAdminOrSuper || !actorFields.uid) {
        throw new Error('Hanya Administrator yang dapat mengelola riwayat pelatihan.');
      }
      const recordId = existingRecord?.recordId || existingRecord?.id || makeId('trn');
      const dedupeKey = buildTrainingDedupeKey(
        input.nip,
        input.kodeJudul,
        input.namaJudul,
        input.rTglMulai,
        input.tglPenyelesaian
      );
      const payload = {
        recordId,
        employeeId: input.employeeId,
        dedupeKey,
        nip: input.nip.trim(),
        nama: input.nama.trim(),
        updl: input.updl?.trim() || null,
        jnspermintaandiklat: input.jnspermintaandiklat?.trim() || null,
        kodeJudul: input.kodeJudul?.trim() || null,
        namaJudul: input.namaJudul.trim(),
        jnspenyelenggaraandiklat: input.jnspenyelenggaraandiklat?.trim() || null,
        rTglMulai: input.rTglMulai?.trim() || null,
        rTglSelesai: input.rTglSelesai?.trim() || null,
        unitLevel1: input.unitLevel1?.trim() || null,
        kehadiran: input.kehadiran?.trim() || null,
        statusRealisasi: input.statusRealisasi?.trim() || null,
        nilai: input.nilai?.trim() || null,
        gradeNilai: input.gradeNilai?.trim() || null,
        kelulusan: input.kelulusan?.trim() || null,
        kodeSertifikat: input.kodeSertifikat?.trim() || null,
        tglPenyelesaian: input.tglPenyelesaian?.trim() || null,
        email: input.email?.trim() || null,
        personelArea: input.personelArea?.trim() || null,
        attachmentUrl: input.attachmentUrl || null,
        attachmentName: input.attachmentName || null,
        sourceType: existingRecord?.sourceType || input.sourceType || 'manual',
        createdByUid: existingRecord?.createdByUid || actorFields.uid,
        createdByName: existingRecord?.createdByName || actorFields.name,
        updatedByUid: actorFields.uid,
        updatedByName: actorFields.name,
        createdAt: existingRecord?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'employee_trainings', recordId), payload);
      await writeAudit({
        action: existingRecord ? 'UPDATE' : 'CREATE',
        entityType: 'training',
        entityId: recordId,
        employeeId: payload.employeeId,
        nip: payload.nip,
        entityLabel: `${payload.nama} · ${payload.namaJudul}`,
        changeSummary: `${existingRecord ? 'Memperbarui' : 'Menambahkan'} pelatihan "${payload.namaJudul}" (${payload.nip}).`,
      });
      return recordId;
    },
    [isAdminOrSuper, actorFields, writeAudit]
  );

  const deleteTraining = useCallback(
    async (record: EmployeeTrainingHistory) => {
      if (!isAdminOrSuper) throw new Error('Akses ditolak.');
      const id = record.recordId || record.id || '';
      await deleteDoc(doc(db, 'employee_trainings', id));
      await writeAudit({
        action: 'DELETE',
        entityType: 'training',
        entityId: id,
        employeeId: record.employeeId,
        nip: record.nip,
        entityLabel: `${record.nama} · ${record.namaJudul}`,
        changeSummary: `Menghapus pelatihan "${record.namaJudul}" (${record.nip}).`,
      });
    },
    [isAdminOrSuper, writeAudit]
  );

  const bulkImportTrainings = useCallback(
    async (params: {
      validNewRows: AnalyzedTrainingImportRow[];
      duplicateRows: AnalyzedTrainingImportRow[];
      duplicatePolicy: DuplicateImportPolicy;
      fileName: string;
      onProgress?: (done: number, total: number) => void;
    }) => {
      if (!isAdminOrSuper || !actorFields.uid) {
        throw new Error('Hanya Administrator yang dapat melakukan impor data pelatihan.');
      }

      const { validNewRows, duplicateRows, duplicatePolicy, fileName, onProgress } = params;
      const existingMap = new Map<string, EmployeeTrainingHistory>();
      trainings.forEach((t) => existingMap.set(t.recordId || t.id || '', t));

      const toWrite: Array<{
        mode: 'create' | 'update';
        row: AnalyzedTrainingImportRow;
        existing?: EmployeeTrainingHistory;
      }> = [];

      validNewRows.forEach((row) => {
        if (row.matchedEmployee?.id) {
          toWrite.push({ mode: 'create', row });
        }
      });

      let skippedDuplicates = 0;
      if (duplicatePolicy === 'update') {
        duplicateRows.forEach((row) => {
          if (row.existingRecordId && row.matchedEmployee?.id) {
            const existing = existingMap.get(row.existingRecordId);
            if (existing) {
              toWrite.push({ mode: 'update', row, existing });
              return;
            }
          }
          skippedDuplicates += 1;
        });
      } else {
        skippedDuplicates = duplicateRows.length;
      }

      const total = toWrite.length;
      let createdCount = 0;
      let updatedCount = 0;
      const CHUNK_SIZE = 350;

      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = toWrite.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);

        chunk.forEach((item, idx) => {
          const { row, mode, existing } = item;
          const emp = row.matchedEmployee!;
          const recordId =
            mode === 'update' && existing
              ? existing.recordId || existing.id!
              : `trn_${Date.now()}_${i + idx}_${Math.random().toString(36).slice(2, 6)}`;

          const p = row.payload;
          batch.set(doc(db, 'employee_trainings', recordId), {
            recordId,
            employeeId: emp.id!,
            dedupeKey: row.dedupeKey,
            nip: emp.nip,
            nama: p.nama || emp.fullName,
            updl: p.updl || null,
            jnspermintaandiklat: p.jnspermintaandiklat || null,
            kodeJudul: p.kodeJudul || null,
            namaJudul: p.namaJudul,
            jnspenyelenggaraandiklat: p.jnspenyelenggaraandiklat || null,
            rTglMulai: p.rTglMulai || null,
            rTglSelesai: p.rTglSelesai || null,
            unitLevel1: p.unitLevel1 || emp.unitPelaksana || null,
            kehadiran: p.kehadiran || null,
            statusRealisasi: p.statusRealisasi || null,
            nilai: p.nilai || null,
            gradeNilai: p.gradeNilai || null,
            kelulusan: p.kelulusan || null,
            kodeSertifikat: p.kodeSertifikat || null,
            tglPenyelesaian: p.tglPenyelesaian || null,
            email: p.email || emp.emailKorporat || null,
            personelArea: p.personelArea || emp.subUnit || emp.unitPelaksana || null,
            attachmentUrl: existing?.attachmentUrl || null,
            attachmentName: existing?.attachmentName || null,
            sourceType: 'import',
            createdByUid: existing?.createdByUid || actorFields.uid,
            createdByName: existing?.createdByName || actorFields.name,
            updatedByUid: actorFields.uid,
            updatedByName: actorFields.name,
            createdAt: existing?.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (mode === 'create') createdCount += 1;
          else updatedCount += 1;
        });

        await batch.commit();
        onProgress?.(Math.min(total, i + chunk.length), total);
      }

      const firstEmp = toWrite[0]?.row.matchedEmployee;
      await writeAudit({
        action: 'IMPORT',
        entityType: 'training',
        entityId: makeId('import'),
        employeeId: firstEmp?.id || employeeId || 'bulk_import',
        nip: firstEmp?.nip || 'BULK',
        entityLabel: `Impor Pelatihan · ${fileName}`,
        changeSummary: `Impor massal pelatihan (${fileName}): ${createdCount} baru, ${updatedCount} diperbarui, ${skippedDuplicates} duplikat dilewati.`,
      });

      return { createdCount, updatedCount, skippedDuplicates };
    },
    [isAdminOrSuper, actorFields, trainings, employeeId, writeAudit]
  );

  // --- 3. Evaluation CRUD (RBAC Restricted) ---
  const saveEvaluation = useCallback(
    async (
      input: Omit<
        EmployeeEvaluationHistory,
        'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
      >,
      existingRecord?: EmployeeEvaluationHistory | null
    ) => {
      if (!isAdminOrSuper || !actorFields.uid) {
        throw new Error('Hanya Administrator yang dapat mengelola penilaian semester.');
      }
      const recordId = existingRecord?.recordId || existingRecord?.id || makeId('eval');
      const payload = {
        recordId,
        employeeId: input.employeeId,
        nip: input.nip.trim(),
        namaPegawai: input.namaPegawai.trim(),
        unitKerja: input.unitKerja?.trim() || null,
        bidang: input.bidang?.trim() || null,
        tahunPenilaian: Number(input.tahunPenilaian),
        semester: input.semester,
        periodePenilaian: input.periodePenilaian.trim(),
        nilaiPenilaian: Number(input.nilaiPenilaian),
        predikat: input.predikat.trim(),
        gradePenilaian: input.gradePenilaian?.trim() || '-',
        statusPenilaian: input.statusPenilaian || 'Final',
        pejabatPenilai: input.pejabatPenilai?.trim() || null,
        atasanPenilai: input.atasanPenilai?.trim() || null,
        catatan: input.catatan?.trim() || null,
        tanggalPenilaian: input.tanggalPenilaian?.trim() || null,
        dokumenUrl: input.dokumenUrl || null,
        dokumenName: input.dokumenName || null,
        createdByUid: existingRecord?.createdByUid || actorFields.uid,
        createdByName: existingRecord?.createdByName || actorFields.name,
        updatedByUid: actorFields.uid,
        updatedByName: actorFields.name,
        createdAt: existingRecord?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'employee_evaluations', recordId), payload);
      await writeAudit({
        action: existingRecord ? 'UPDATE' : 'CREATE',
        entityType: 'evaluation',
        entityId: recordId,
        employeeId: payload.employeeId,
        nip: payload.nip,
        entityLabel: `${payload.namaPegawai} · ${payload.tahunPenilaian} ${payload.semester}`,
        changeSummary: `${existingRecord ? 'Memperbarui' : 'Menambahkan'} penilaian ${payload.semester} ${payload.tahunPenilaian} (${payload.predikat}) untuk ${payload.nip}.`,
      });
      return recordId;
    },
    [isAdminOrSuper, actorFields, writeAudit]
  );

  const deleteEvaluation = useCallback(
    async (record: EmployeeEvaluationHistory) => {
      if (!isAdminOrSuper) throw new Error('Akses ditolak.');
      const id = record.recordId || record.id || '';
      await deleteDoc(doc(db, 'employee_evaluations', id));
      await writeAudit({
        action: 'DELETE',
        entityType: 'evaluation',
        entityId: id,
        employeeId: record.employeeId,
        nip: record.nip,
        entityLabel: `${record.namaPegawai} · ${record.tahunPenilaian} ${record.semester}`,
        changeSummary: `Menghapus data penilaian ${record.semester} ${record.tahunPenilaian} (${record.nip}).`,
      });
    },
    [isAdminOrSuper, writeAudit]
  );

  // --- 4. Position CRUD ---
  const savePosition = useCallback(
    async (
      input: Omit<
        EmployeePositionHistory,
        'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
      >,
      existingRecord?: EmployeePositionHistory | null
    ) => {
      if (!isAdminOrSuper || !actorFields.uid) {
        throw new Error('Hanya Administrator yang dapat mengelola riwayat jabatan.');
      }
      const recordId = existingRecord?.recordId || existingRecord?.id || makeId('pos');
      const payload = {
        recordId,
        employeeId: input.employeeId,
        nip: input.nip.trim(),
        namaPegawai: input.namaPegawai.trim(),
        jabatan: input.jabatan.trim(),
        unitKerja: input.unitKerja.trim(),
        bidang: input.bidang?.trim() || null,
        subbidang: input.subbidang?.trim() || null,
        lokasiPembangkit: input.lokasiPembangkit?.trim() || null,
        levelJabatan: input.levelJabatan?.trim() || null,
        tanggalMulai: input.tanggalMulai.trim(),
        tanggalSelesai: input.tanggalSelesai?.trim() || null,
        isActivePosition: Boolean(input.isActivePosition ?? !input.tanggalSelesai),
        atasanLangsung: input.atasanLangsung?.trim() || null,
        nomorSk: input.nomorSk?.trim() || null,
        tanggalSk: input.tanggalSk?.trim() || null,
        jenisPerubahan: input.jenisPerubahan,
        keterangan: input.keterangan?.trim() || null,
        dokumenSkUrl: input.dokumenSkUrl || null,
        dokumenSkName: input.dokumenSkName || null,
        createdByUid: existingRecord?.createdByUid || actorFields.uid,
        createdByName: existingRecord?.createdByName || actorFields.name,
        updatedByUid: actorFields.uid,
        updatedByName: actorFields.name,
        createdAt: existingRecord?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'employee_positions', recordId), payload);
      await writeAudit({
        action: existingRecord ? 'UPDATE' : 'CREATE',
        entityType: 'position',
        entityId: recordId,
        employeeId: payload.employeeId,
        nip: payload.nip,
        entityLabel: `${payload.namaPegawai} · ${payload.jabatan}`,
        changeSummary: `${existingRecord ? 'Memperbarui' : 'Menambahkan'} riwayat jabatan "${payload.jabatan}" (${payload.jenisPerubahan}) untuk ${payload.nip}.`,
      });
      return recordId;
    },
    [isAdminOrSuper, actorFields, writeAudit]
  );

  const deletePosition = useCallback(
    async (record: EmployeePositionHistory) => {
      if (!isAdminOrSuper) throw new Error('Akses ditolak.');
      const id = record.recordId || record.id || '';
      await deleteDoc(doc(db, 'employee_positions', id));
      await writeAudit({
        action: 'DELETE',
        entityType: 'position',
        entityId: id,
        employeeId: record.employeeId,
        nip: record.nip,
        entityLabel: `${record.namaPegawai} · ${record.jabatan}`,
        changeSummary: `Menghapus riwayat jabatan "${record.jabatan}" (${record.nip}).`,
      });
    },
    [isAdminOrSuper, writeAudit]
  );

  // --- 5. Grade CRUD ---
  const saveGrade = useCallback(
    async (
      input: Omit<
        EmployeeGradeHistory,
        'id' | 'recordId' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
      >,
      existingRecord?: EmployeeGradeHistory | null
    ) => {
      if (!isAdminOrSuper || !actorFields.uid) {
        throw new Error('Hanya Administrator yang dapat mengelola riwayat grade.');
      }
      const recordId = existingRecord?.recordId || existingRecord?.id || makeId('grd');
      const gradeBaru = (input.gradeBaru || input.grade || '').trim();
      const payload = {
        recordId,
        employeeId: input.employeeId,
        nip: input.nip.trim(),
        namaPegawai: input.namaPegawai.trim(),
        grade: gradeBaru,
        gradeSebelumnya: input.gradeSebelumnya?.trim() || null,
        gradeBaru,
        tanggalEfektif: input.tanggalEfektif.trim(),
        tanggalPerubahan: input.tanggalPerubahan?.trim() || input.tanggalEfektif.trim(),
        jenisPerubahan: input.jenisPerubahan,
        nomorSk: input.nomorSk?.trim() || null,
        keterangan: input.keterangan?.trim() || null,
        isCurrentGrade: Boolean(input.isCurrentGrade),
        dokumenUrl: input.dokumenUrl || null,
        dokumenName: input.dokumenName || null,
        createdByUid: existingRecord?.createdByUid || actorFields.uid,
        createdByName: existingRecord?.createdByName || actorFields.name,
        updatedByUid: actorFields.uid,
        updatedByName: actorFields.name,
        createdAt: existingRecord?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'employee_grades', recordId), payload);
      await writeAudit({
        action: existingRecord ? 'UPDATE' : 'CREATE',
        entityType: 'grade',
        entityId: recordId,
        employeeId: payload.employeeId,
        nip: payload.nip,
        entityLabel: `${payload.namaPegawai} · Grade ${payload.gradeBaru}`,
        changeSummary: `${existingRecord ? 'Memperbarui' : 'Menambahkan'} riwayat grade ${payload.gradeSebelumnya ? `${payload.gradeSebelumnya} → ` : ''}${payload.gradeBaru} (${payload.nip}).`,
      });
      return recordId;
    },
    [isAdminOrSuper, actorFields, writeAudit]
  );

  const deleteGrade = useCallback(
    async (record: EmployeeGradeHistory) => {
      if (!isAdminOrSuper) throw new Error('Akses ditolak.');
      const id = record.recordId || record.id || '';
      await deleteDoc(doc(db, 'employee_grades', id));
      await writeAudit({
        action: 'DELETE',
        entityType: 'grade',
        entityId: id,
        employeeId: record.employeeId,
        nip: record.nip,
        entityLabel: `${record.namaPegawai} · Grade ${record.gradeBaru}`,
        changeSummary: `Menghapus riwayat grade ${record.gradeBaru} (${record.nip}).`,
      });
    },
    [isAdminOrSuper, writeAudit]
  );

  const logCvExport = useCallback(
    async (employee: Employee, formatLabel: string, presetLabel: string) => {
      if (!employee.id) return;
      await writeAudit({
        action: 'CV_EXPORT',
        entityType: 'cv_digital',
        entityId: employee.id,
        employeeId: employee.id,
        nip: employee.nip,
        entityLabel: `CV Digital · ${employee.fullName}`,
        changeSummary: `Mengekspor/mencetak CV Digital (${formatLabel}, template ${presetLabel}) untuk NIP ${employee.nip}.`,
      });
    },
    [writeAudit]
  );

  return {
    educations,
    trainings,
    evaluations,
    positions,
    grades,
    auditLogs,
    loading,
    error,
    isAdminOrSuper,
    canViewEvaluations,
    saveEducation,
    deleteEducation,
    saveTraining,
    deleteTraining,
    bulkImportTrainings,
    saveEvaluation,
    deleteEvaluation,
    savePosition,
    deletePosition,
    saveGrade,
    deleteGrade,
    logCvExport,
  };
}
