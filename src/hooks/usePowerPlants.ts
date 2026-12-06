import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logActivity } from '../lib/activityLogger';
import { INITIAL_POWER_PLANTS } from '../data/powerPlantNetwork';
import { PowerPlantNode } from '../types';

export interface PowerPlantInput {
  plantId?: string;
  namaPembangkit: string;
  unitLayanan: string;
  sistemKelistrikan: string;
  jenisPembangkit: string;
  dmnKw: number;
  bebanPuncakKw: number;
  alamat: string;
  latitude: number;
  longitude: number;
  showOnLanding: boolean;
  sortOrder?: number;
}

const slugifyPlantId = (name: string): string => {
  const base = (name || 'plant')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return base || `plant_${Date.now()}`;
};

const sortPlants = (list: PowerPlantNode[]): PowerPlantNode[] =>
  [...list].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
    if (orderDiff !== 0) return orderDiff;
    return a.namaPembangkit.localeCompare(b.namaPembangkit);
  });

export const usePowerPlants = (mode: 'public' | 'admin' = 'public', enabled = true) => {
  const [plants, setPlants] = useState<PowerPlantNode[]>(() =>
    mode === 'public' ? INITIAL_POWER_PLANTS.filter((p) => p.showOnLanding) : []
  );
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);
  const [isSeededInDb, setIsSeededInDb] = useState<boolean>(false);
  const [usingFallbackData, setUsingFallbackData] = useState<boolean>(mode === 'public');

  const fetchPublicPlants = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      let seededFlag = false;
      try {
        const cfgSnap = await getDoc(doc(db, 'public_settings', 'power_plant_map_config'));
        seededFlag = cfgSnap.exists() && cfgSnap.data()?.seeded === true;
      } catch {
        seededFlag = false;
      }

      const q = query(
        collection(db, 'power_plants'),
        where('showOnLanding', '==', true),
        limit(50)
      );
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PowerPlantNode, 'id'>),
      })) as PowerPlantNode[];

      if (docs.length > 0 || seededFlag) {
        setPlants(sortPlants(docs));
        setIsSeededInDb(true);
        setUsingFallbackData(false);
      } else {
        setPlants(INITIAL_POWER_PLANTS.filter((p) => p.showOnLanding));
        setIsSeededInDb(false);
        setUsingFallbackData(true);
      }
    } catch (err: any) {
      console.warn('Public power_plants read fallback:', err?.message || err);
      setPlants(INITIAL_POWER_PLANTS.filter((p) => p.showOnLanding));
      setUsingFallbackData(true);
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    if (mode === 'public') {
      void fetchPublicPlants();
      return;
    }

    if (!auth.currentUser) {
      setPlants([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    getDoc(doc(db, 'public_settings', 'power_plant_map_config'))
      .then((snap) => {
        setIsSeededInDb(snap.exists() && snap.data()?.seeded === true);
      })
      .catch(() => {
        // ignore config check errors
      });

    const q = query(collection(db, 'power_plants'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PowerPlantNode, 'id'>),
        })) as PowerPlantNode[];
        setPlants(sortPlants(docs));
        if (docs.length > 0) {
          setIsSeededInDb(true);
        }
        setUsingFallbackData(false);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'power_plants');
        } catch {
          // surfaced via error state
        }
      }
    );

    return () => unsubscribe();
  }, [mode, enabled, fetchPublicPlants]);

  const getActorMeta = async () => {
    const u = auth.currentUser;
    if (!u) throw new Error('Sesi login admin diperlukan untuk mengubah data pembangkit.');
    let actorName = u.displayName || u.email?.split('@')[0] || 'Administrator';
    try {
      const userSnap = await getDoc(doc(db, 'users', u.uid));
      if (userSnap.exists() && userSnap.data()?.displayName) {
        actorName = String(userSnap.data().displayName);
      }
    } catch {
      // fallback to auth display name
    }
    return { uid: u.uid, name: actorName.slice(0, 256) };
  };

  const markSeededConfig = async (actorUid: string) => {
    await setDoc(doc(db, 'public_settings', 'power_plant_map_config'), {
      settingId: 'power_plant_map_config',
      seeded: true,
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
    setIsSeededInDb(true);
  };

  const seedInitialPlants = async () => {
    try {
      const actor = await getActorMeta();
      const batch = writeBatch(db);
      const existingIds = new Set(plants.map((p) => p.plantId || p.id));

      let addedCount = 0;
      INITIAL_POWER_PLANTS.forEach((plant) => {
        if (!existingIds.has(plant.plantId)) {
          addedCount += 1;
          const ref = doc(db, 'power_plants', plant.plantId);
          batch.set(ref, {
            plantId: plant.plantId,
            namaPembangkit: plant.namaPembangkit,
            unitLayanan: plant.unitLayanan,
            sistemKelistrikan: plant.sistemKelistrikan,
            jenisPembangkit: plant.jenisPembangkit,
            dmnKw: plant.dmnKw,
            bebanPuncakKw: plant.bebanPuncakKw,
            alamat: plant.alamat,
            latitude: plant.latitude,
            longitude: plant.longitude,
            showOnLanding: plant.showOnLanding,
            sortOrder: plant.sortOrder ?? 99,
            updatedByUid: actor.uid,
            updatedByName: actor.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });

      batch.set(doc(db, 'public_settings', 'power_plant_map_config'), {
        settingId: 'power_plant_map_config',
        seeded: true,
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setIsSeededInDb(true);

      await logActivity({
        action: 'CREATE',
        entityType: 'power_plant',
        entityId: 'up_kapuas_initial_8',
        entityName: 'Sinkronisasi Data Awal Peta Pembangkit',
        description: `Menyinkronkan ${addedCount > 0 ? addedCount : 8} lokasi pembangkit UP Kapuas ke database peta Landing Page`,
      });
      return addedCount;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'power_plants');
    }
  };

  const savePlant = async (input: PowerPlantInput, existing?: PowerPlantNode | null) => {
    try {
      const actor = await getActorMeta();
      const targetId =
        existing?.plantId ||
        existing?.id ||
        input.plantId ||
        `${slugifyPlantId(input.namaPembangkit)}_${Date.now().toString(36).slice(-4)}`;

      const docRef = doc(db, 'power_plants', targetId);
      const isEdit = Boolean(existing?.id || existing?.plantId);

      const basePayload = {
        plantId: targetId,
        namaPembangkit: input.namaPembangkit.trim().slice(0, 200),
        unitLayanan: input.unitLayanan.trim().slice(0, 200),
        sistemKelistrikan: input.sistemKelistrikan.trim().slice(0, 128),
        jenisPembangkit: input.jenisPembangkit.trim().slice(0, 32),
        dmnKw: Math.max(0, Number(input.dmnKw) || 0),
        bebanPuncakKw: Math.max(0, Number(input.bebanPuncakKw) || 0),
        alamat: input.alamat.trim().slice(0, 512),
        latitude: Number(input.latitude),
        longitude: Number(input.longitude),
        showOnLanding: Boolean(input.showOnLanding),
        sortOrder: Number.isFinite(Number(input.sortOrder))
          ? Number(input.sortOrder)
          : existing?.sortOrder ?? plants.length + 1,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        updatedAt: serverTimestamp(),
      };

      if (isEdit && existing?.createdAt) {
        await updateDoc(docRef, {
          ...basePayload,
          createdAt: existing.createdAt,
        });
      } else {
        await setDoc(docRef, {
          ...basePayload,
          createdAt: serverTimestamp(),
        });
      }

      if (!isSeededInDb) {
        await markSeededConfig(actor.uid);
      }

      await logActivity({
        action: isEdit ? 'UPDATE' : 'CREATE',
        entityType: 'power_plant',
        entityId: targetId,
        entityName: basePayload.namaPembangkit,
        description: isEdit
          ? `Memperbarui lokasi peta pembangkit ${basePayload.namaPembangkit} (${basePayload.sistemKelistrikan}, DMN ${basePayload.dmnKw.toLocaleString('id-ID')} KW, Tampil Landing: ${basePayload.showOnLanding ? 'Ya' : 'Tidak'})`
          : `Menambahkan lokasi peta pembangkit ${basePayload.namaPembangkit} (${basePayload.sistemKelistrikan}, DMN ${basePayload.dmnKw.toLocaleString('id-ID')} KW)`,
      });

      return targetId;
    } catch (err) {
      handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, 'power_plants');
    }
  };

  const togglePlantVisibility = async (plant: PowerPlantNode) => {
    const id = plant.plantId || plant.id;
    if (!id) return;
    try {
      const actor = await getActorMeta();
      const nextVisible = !plant.showOnLanding;
      await updateDoc(doc(db, 'power_plants', id), {
        showOnLanding: nextVisible,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        action: 'UPDATE',
        entityType: 'power_plant',
        entityId: id,
        entityName: plant.namaPembangkit,
        description: `${nextVisible ? 'Menampilkan' : 'Menyembunyikan'} ${plant.namaPembangkit} pada Peta Landing Page SIMAP`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `power_plants/${id}`);
    }
  };

  const deletePlant = async (plant: PowerPlantNode) => {
    const id = plant.plantId || plant.id;
    if (!id) return;
    try {
      await deleteDoc(doc(db, 'power_plants', id));
      await logActivity({
        action: 'DELETE',
        entityType: 'power_plant',
        entityId: id,
        entityName: plant.namaPembangkit,
        description: `Menghapus lokasi pembangkit ${plant.namaPembangkit} (${plant.unitLayanan}) dari data peta`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `power_plants/${id}`);
    }
  };

  return {
    plants,
    loading,
    error,
    isSeededInDb,
    usingFallbackData,
    refreshPublicPlants: fetchPublicPlants,
    seedInitialPlants,
    savePlant,
    togglePlantVisibility,
    deletePlant,
  };
};
