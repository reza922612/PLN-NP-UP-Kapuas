import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logActivity } from '../lib/activityLogger';
import { useAuth } from '../context/AuthContext';
import {
  CSR_MAX_MEDIA_ITEMS,
  DEFAULT_CSR_SETTINGS,
  createCsrSlug,
} from '../lib/csrHelpers';
import {
  CsrCategory,
  CsrGallerySettings,
  CsrMediaItem,
  CsrProgram,
  CsrPublishStatus,
} from '../types';

export interface CsrProgramInput {
  csrId?: string;
  judul: string;
  kategori: CsrCategory;
  tanggalKegiatan: string;
  lokasi: string;
  ringkasan: string;
  deskripsi: string;
  latarBelakang?: string | null;
  tujuanProgram?: string | null;
  penerimaManfaat?: string | null;
  jumlahPenerimaManfaat?: number | null;
  anggaranTerealisasi?: number | null;
  bentukBantuan?: string | null;
  hasilKegiatan?: string | null;
  mitraPelaksana?: string | null;
  coverImageUrl?: string | null;
  coverAltText?: string | null;
  videoUrl?: string | null;
  videoThumbnailUrl?: string | null;
  mediaItems: CsrMediaItem[];
  consentApproved: boolean;
  status: CsrPublishStatus;
  isFeatured: boolean;
  sortOrder: number;
}

function sortPrograms(items: CsrProgram[]): CsrProgram[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
    if (orderDiff !== 0) return orderDiff;
    return String(b.tanggalKegiatan || '').localeCompare(String(a.tanggalKegiatan || ''));
  });
}

function normalizeSettings(raw: Partial<CsrGallerySettings> | undefined): CsrGallerySettings {
  if (!raw) return DEFAULT_CSR_SETTINGS;
  return {
    settingId: 'config',
    landingLimit: Math.min(12, Math.max(1, Number(raw.landingLimit) || DEFAULT_CSR_SETTINGS.landingLimit)),
    featuredCsrId: raw.featuredCsrId || null,
    showStatistics: raw.showStatistics !== false,
    updatedByUid: raw.updatedByUid,
    updatedByName: raw.updatedByName,
    updatedAt: raw.updatedAt,
  };
}

/**
 * Public hook for Landing Page & dedicated CSR Gallery page.
 * Strictly fetches only published AND consent-approved records (matching Firestore rules).
 */
export function usePublicCsrGallery() {
  const [programs, setPrograms] = useState<CsrProgram[]>([]);
  const [settings, setSettings] = useState<CsrGallerySettings>(DEFAULT_CSR_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [progSnap, cfgSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'csr_programs'),
            where('status', '==', 'published'),
            where('consentApproved', '==', true),
            limit(60)
          )
        ),
        getDoc(doc(db, 'csr_settings', 'config')).catch(() => null),
      ]);

      const fetched = progSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CsrProgram, 'id'>),
      }));
      setPrograms(sortPrograms(fetched));
      if (cfgSnap && cfgSnap.exists()) {
        setSettings(normalizeSettings(cfgSnap.data() as Partial<CsrGallerySettings>));
      } else {
        setSettings(DEFAULT_CSR_SETTINGS);
      }
    } catch (err) {
      console.warn('[CSR Gallery] Failed to load public CSR programs:', err);
      setError('Dokumentasi CSR belum dapat dimuat saat ini.');
      setPrograms([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { programs, settings, loading, error, refresh };
}

/**
 * Admin/Viewer hook for managing CSR Gallery programs and settings inside SIMAP Portal.
 */
export function useAdminCsrGallery(enabled: boolean) {
  const { user, profile } = useAuth();
  const [programs, setPrograms] = useState<CsrProgram[]>([]);
  const [settings, setSettings] = useState<CsrGallerySettings>(DEFAULT_CSR_SETTINGS);
  const [loading, setLoading] = useState(enabled);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [progSnap, cfgSnap] = await Promise.all([
        getDocs(query(collection(db, 'csr_programs'), limit(120))),
        getDoc(doc(db, 'csr_settings', 'config')).catch(() => null),
      ]);

      const fetched = progSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CsrProgram, 'id'>),
      }));
      setPrograms(sortPrograms(fetched));
      if (cfgSnap && cfgSnap.exists()) {
        setSettings(normalizeSettings(cfgSnap.data() as Partial<CsrGallerySettings>));
      } else {
        setSettings(DEFAULT_CSR_SETTINGS);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'csr_programs');
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveProgram = useCallback(
    async (input: CsrProgramInput, existingProgram?: CsrProgram | null) => {
      if (!user || !profile) {
        throw new Error('Autentikasi diperlukan untuk menyimpan program CSR.');
      }

      const csrId =
        existingProgram?.csrId ||
        input.csrId ||
        `csr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const isUpdate = Boolean(existingProgram?.csrId);
      const parsedYear = Number(String(input.tanggalKegiatan || '').slice(0, 4));
      const tahun =
        Number.isFinite(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
          ? parsedYear
          : new Date().getFullYear();

      const sanitizedMedia = (input.mediaItems || [])
        .slice(0, CSR_MAX_MEDIA_ITEMS)
        .map((m, idx) => ({
          id: m.id || `m_${idx}_${Date.now()}`,
          type: m.type,
          url: String(m.url || '').slice(0, 1024),
          fileName: m.fileName ? String(m.fileName).slice(0, 256) : null,
          thumbnailUrl: m.thumbnailUrl ? String(m.thumbnailUrl).slice(0, 1024) : null,
          altText: String(m.altText || input.judul || 'Dokumentasi CSR UP Kapuas').slice(0, 300),
          caption: m.caption ? String(m.caption).slice(0, 400) : null,
          order: idx,
          isCover: Boolean(m.isCover),
          durationLabel: m.durationLabel ? String(m.durationLabel).slice(0, 32) : null,
        }));

      const coverItem =
        sanitizedMedia.find((m) => m.type === 'image' && m.isCover) ||
        sanitizedMedia.find((m) => m.type === 'image');

      const resolvedStatus: CsrPublishStatus =
        input.status === 'published' && !input.consentApproved ? 'draft' : input.status;

      const payload: Record<string, any> = {
        csrId,
        slug: existingProgram?.slug || createCsrSlug(input.judul, csrId),
        judul: input.judul.trim().slice(0, 240),
        kategori: input.kategori,
        tanggalKegiatan: input.tanggalKegiatan.trim().slice(0, 32),
        tahun,
        lokasi: input.lokasi.trim().slice(0, 200),
        ringkasan: input.ringkasan.trim().slice(0, 500),
        deskripsi: input.deskripsi.trim().slice(0, 6000),
        latarBelakang: input.latarBelakang?.trim() ? input.latarBelakang.trim().slice(0, 3000) : null,
        tujuanProgram: input.tujuanProgram?.trim() ? input.tujuanProgram.trim().slice(0, 3000) : null,
        penerimaManfaat: input.penerimaManfaat?.trim() ? input.penerimaManfaat.trim().slice(0, 500) : null,
        jumlahPenerimaManfaat:
          typeof input.jumlahPenerimaManfaat === 'number' && input.jumlahPenerimaManfaat >= 0
            ? Math.round(input.jumlahPenerimaManfaat)
            : null,
        anggaranTerealisasi:
          typeof input.anggaranTerealisasi === 'number' && input.anggaranTerealisasi >= 0
            ? Math.round(input.anggaranTerealisasi)
            : null,
        bentukBantuan: input.bentukBantuan?.trim() ? input.bentukBantuan.trim().slice(0, 1000) : null,
        hasilKegiatan: input.hasilKegiatan?.trim() ? input.hasilKegiatan.trim().slice(0, 3000) : null,
        mitraPelaksana: input.mitraPelaksana?.trim() ? input.mitraPelaksana.trim().slice(0, 500) : null,
        coverImageUrl: (input.coverImageUrl || coverItem?.url || null)?.slice?.(0, 1024) ?? null,
        coverAltText: (input.coverAltText || coverItem?.altText || input.judul).slice(0, 300),
        videoUrl: input.videoUrl?.trim() ? input.videoUrl.trim().slice(0, 1024) : null,
        videoThumbnailUrl: input.videoThumbnailUrl?.trim()
          ? input.videoThumbnailUrl.trim().slice(0, 1024)
          : null,
        mediaItems: sanitizedMedia,
        consentApproved: Boolean(input.consentApproved),
        status: resolvedStatus,
        isFeatured: Boolean(input.isFeatured),
        sortOrder: Number.isFinite(input.sortOrder) ? Math.round(input.sortOrder) : 0,
        createdByUid: isUpdate ? existingProgram!.createdByUid : user.uid,
        createdByName: isUpdate
          ? existingProgram!.createdByName || profile.displayName || user.email || 'Admin SIMAP'
          : (profile.displayName || user.email || 'Admin SIMAP').slice(0, 256),
        createdAt: isUpdate && existingProgram?.createdAt ? existingProgram.createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'csr_programs', csrId), payload);
        await logActivity({
          action: isUpdate ? 'UPDATE' : 'CREATE',
          entityType: 'csr_gallery',
          entityId: csrId,
          entityName: payload.judul,
          description: `${isUpdate ? 'Memperbarui' : 'Menambahkan'} program CSR (${payload.kategori}, Status: ${payload.status}, Media: ${sanitizedMedia.length} item)`,
        });
        await refresh();
        return csrId;
      } catch (err) {
        handleFirestoreError(
          err,
          isUpdate ? OperationType.UPDATE : OperationType.CREATE,
          `csr_programs/${csrId}`
        );
        throw err;
      }
    },
    [user, profile, refresh]
  );

  const deleteProgram = useCallback(
    async (program: CsrProgram) => {
      try {
        await deleteDoc(doc(db, 'csr_programs', program.csrId));
        await logActivity({
          action: 'DELETE',
          entityType: 'csr_gallery',
          entityId: program.csrId,
          entityName: program.judul,
          description: `Menghapus dokumentasi CSR kategori ${program.kategori}`,
        });
        setPrograms((prev) => prev.filter((p) => p.csrId !== program.csrId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `csr_programs/${program.csrId}`);
        throw err;
      }
    },
    []
  );

  const saveSettings = useCallback(
    async (next: Pick<CsrGallerySettings, 'landingLimit' | 'featuredCsrId' | 'showStatistics'>) => {
      if (!user || !profile) {
        throw new Error('Autentikasi diperlukan.');
      }
      const payload = {
        settingId: 'config' as const,
        landingLimit: Math.min(12, Math.max(1, Math.round(Number(next.landingLimit) || 6))),
        featuredCsrId: next.featuredCsrId || null,
        showStatistics: Boolean(next.showStatistics),
        updatedByUid: user.uid,
        updatedByName: (profile.displayName || user.email || 'Admin SIMAP').slice(0, 256),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'csr_settings', 'config'), payload);
        await logActivity({
          action: 'UPDATE',
          entityType: 'csr_gallery',
          entityId: 'config',
          entityName: 'Pengaturan CSR Gallery',
          description: `Memperbarui tampilan CSR Gallery (Landing Limit: ${payload.landingLimit}, Statistik: ${payload.showStatistics ? 'Tampil' : 'Sembunyi'})`,
        });
        setSettings((prev) => ({ ...prev, ...payload }));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'csr_settings/config');
        throw err;
      }
    },
    [user, profile]
  );

  return {
    programs,
    settings,
    loading,
    refresh,
    saveProgram,
    deleteProgram,
    saveSettings,
  };
}
