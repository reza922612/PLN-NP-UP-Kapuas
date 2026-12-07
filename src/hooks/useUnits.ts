import { useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDoc,
  Timestamp,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logActivity } from '../lib/activityLogger';
import { schedulePublicStatsSync, setPublicStatsUnitsCache } from '../lib/publicStats';
import { Unit } from '../types';

export const useUnits = (shouldFetch: boolean = true) => {
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(shouldFetch);
  const [unitStats, setUnitStats] = useState({
    totalUnits: 0,
    totalMachines: 0,
    totalCapacity: 0,
    systemBreakdown: {} as Record<string, number>,
    typeBreakdown: {} as Record<string, number>,
  });

  useEffect(() => {
    if (!shouldFetch || !auth.currentUser) {
      setUnits([]);
      setUnitStats({
        totalUnits: 0,
        totalMachines: 0,
        totalCapacity: 0,
        systemBreakdown: {},
        typeBreakdown: {},
      });
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(collection(db, 'units'));

    const unsubscribeSnap = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Unit[];
      setUnits(docs);
      setPublicStatsUnitsCache(docs);
      
      // Calculate Stats
      const stats = {
        totalUnits: docs.length,
        totalMachines: 0,
        totalCapacity: 0,
        systemBreakdown: {} as Record<string, number>,
        typeBreakdown: {} as Record<string, number>,
      };

      docs.forEach(unit => {
        if (unit.mesin && Array.isArray(unit.mesin)) {
          stats.totalMachines += unit.mesin.length;
          unit.mesin.forEach(m => {
            stats.totalCapacity += (Number(m.dayaMampuNominal) || 0);
            
            // System breakdown
            const s = m.sistem || 'Tidak Diketahui';
            stats.systemBreakdown[s] = (stats.systemBreakdown[s] || 0) + 1;

            // Type breakdown
            const t = m.jenisMesin || 'Tidak Diketahui';
            stats.typeBreakdown[t] = (stats.typeBreakdown[t] || 0) + 1;
          });
        }
      });

      setUnitStats(stats);
      setLoading(false);
    }, (error) => {
      if (error.message.includes('permissions')) {
        console.warn('Waiting for unit read permissions...');
      } else {
        console.error('Firestore Error in useUnits:', error);
      }
      setLoading(false);
    });

    return () => unsubscribeSnap();
  }, [shouldFetch]);

  const createUnit = async (unitData: Omit<Unit, 'id' | 'createdAt'>) => {
    try {
      const docRef = await addDoc(collection(db, 'units'), {
        ...unitData,
        createdAt: serverTimestamp(),
      });
      const machineCount = Array.isArray(unitData.mesin) ? unitData.mesin.length : 0;
      schedulePublicStatsSync();
      void logActivity({
        action: 'CREATE',
        entityType: 'unit',
        entityId: docRef.id,
        entityName: unitData.namaUnitLayananPusatListrik,
        description: `Menambahkan unit pembangkit ${unitData.namaUnitLayananPusatListrik} (${machineCount} mesin)`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'units');
    }
  };

  const updateUnit = async (id: string, unitData: Partial<Unit>) => {
    try {
      const docRef = doc(db, 'units', id);
      let unitName = unitData.namaUnitLayananPusatListrik || units.find((u) => u.id === id)?.namaUnitLayananPusatListrik;
      if (!unitName) {
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          unitName = (snap.data() as Unit).namaUnitLayananPusatListrik;
        }
      }
      await updateDoc(docRef, unitData);
      schedulePublicStatsSync();
      const label = unitName || id;
      const machineCount = Array.isArray(unitData.mesin) ? unitData.mesin.length : undefined;
      void logActivity({
        action: 'UPDATE',
        entityType: 'unit',
        entityId: id,
        entityName: label,
        description: machineCount !== undefined
          ? `Memperbarui data unit ${label} (${machineCount} mesin)`
          : `Memperbarui data unit ${label}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `units/${id}`);
    }
  };

  const deleteUnit = async (id: string) => {
    try {
      const docRef = doc(db, 'units', id);
      let label = units.find((u) => u.id === id)?.namaUnitLayananPusatListrik || id;
      if (label === id) {
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          label = (snap.data() as Unit).namaUnitLayananPusatListrik || id;
        }
      }
      await deleteDoc(docRef);
      schedulePublicStatsSync();
      void logActivity({
        action: 'DELETE',
        entityType: 'unit',
        entityId: id,
        entityName: label,
        description: `Menghapus unit pembangkit ${label} dari sistem`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `units/${id}`);
    }
  };

  return { units, loading, unitStats, createUnit, updateUnit, deleteUnit };
};
