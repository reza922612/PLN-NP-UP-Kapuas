import { collection, doc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { Employee, PublicUnitSummary, Unit } from '../types';
import { syncEmployeeDirectory } from './employeeDirectory';
import { isEmployeeActiveInOrg } from '../data/orgUnits';

export const PUBLIC_STATS_DOC_ID = 'up_kapuas';

const PUBLIC_STATS_FP_KEY = 'simap_public_stats_fp_v1';

let cachedEmployeesSource: Employee[] | null = null;
let cachedUnitsSource: Unit[] | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastWrittenFingerprint: string | null = (() => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(PUBLIC_STATS_FP_KEY) : null;
  } catch {
    return null;
  }
})();

export function setPublicStatsEmployeesCache(employees: Employee[]): void {
  cachedEmployeesSource = employees;
}

export function setPublicStatsUnitsCache(units: Unit[]): void {
  cachedUnitsSource = units;
}

export function schedulePublicStatsSync(
  employeesInput?: Employee[],
  unitsInput?: Unit[],
  delayMs = 1500
): void {
  if (employeesInput) cachedEmployeesSource = employeesInput;
  if (unitsInput) cachedUnitsSource = unitsInput;

  if (syncTimer) {
    clearTimeout(syncTimer);
  }
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void syncPublicStats(cachedEmployeesSource || undefined, cachedUnitsSource || undefined);
  }, delayMs);
}

export async function syncPublicStats(
  employeesInput?: Employee[],
  unitsInput?: Unit[]
): Promise<void> {
  try {
    let employees = employeesInput ?? cachedEmployeesSource ?? undefined;
    let units = unitsInput ?? cachedUnitsSource ?? undefined;

    if (!employees) {
      const empSnap = await getDocs(collection(db, 'employees'));
      employees = empSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee));
      cachedEmployeesSource = employees;
    } else {
      cachedEmployeesSource = employees;
    }

    if (!units) {
      const unitSnap = await getDocs(collection(db, 'units'));
      units = unitSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Unit));
      cachedUnitsSource = units;
    } else {
      cachedUnitsSource = units;
    }

    const activeEmployees = employees.filter(isEmployeeActiveInOrg);
    const totalEmployees = activeEmployees.length;
    const organicCount = activeEmployees.filter((e) => e.status === 'Pegawai Organik').length;
    const taskForceCount = activeEmployees.filter((e) => e.status === 'Pegawai Tugas Khusus').length;
    const subcontractCount = activeEmployees.filter((e) => e.status === 'Tenaga Alih Daya').length;

    let totalMachines = 0;
    let totalCapacityKW = 0;
    let totalPeakLoadKW = 0;
    const systemBreakdown: Record<string, { machines: number; capacityKW: number; peakLoadKW: number }> = {};
    const machineTypeBreakdown: Record<string, { machines: number; capacityKW: number }> = {};

    const unitSummaries: PublicUnitSummary[] = units.slice(0, 50).map((unit) => {
      const machines = Array.isArray(unit.mesin) ? unit.mesin : [];
      let cap = 0;
      let peak = 0;
      const systemsSet = new Set<string>();
      const typesSet = new Set<string>();

      machines.forEach((m) => {
        const dmn = Number(m.dayaMampuNominal) || 0;
        const bp = Number(m.bebanPuncak) || 0;
        cap += dmn;
        peak += bp;
        totalMachines += 1;
        totalCapacityKW += dmn;
        totalPeakLoadKW += bp;

        const sys = (m.sistem || 'Lainnya').trim();
        systemsSet.add(sys);
        if (!systemBreakdown[sys]) {
          systemBreakdown[sys] = { machines: 0, capacityKW: 0, peakLoadKW: 0 };
        }
        systemBreakdown[sys].machines += 1;
        systemBreakdown[sys].capacityKW += dmn;
        systemBreakdown[sys].peakLoadKW += bp;

        const jenis = (m.jenisMesin || 'Lainnya').trim();
        typesSet.add(jenis);
        if (!machineTypeBreakdown[jenis]) {
          machineTypeBreakdown[jenis] = { machines: 0, capacityKW: 0 };
        }
        machineTypeBreakdown[jenis].machines += 1;
        machineTypeBreakdown[jenis].capacityKW += dmn;
      });

      const rawAddress = (unit as any).alamatLengkap || unit.alamat || '';

      return {
        id: unit.id || unit.namaUnitLayananPusatListrik,
        name: (unit.namaUnitLayananPusatListrik || 'Unit Layanan').slice(0, 256),
        address: String(rawAddress).slice(0, 512),
        machinesCount: machines.length,
        capacityKW: Math.round(cap * 100) / 100,
        peakLoadKW: Math.round(peak * 100) / 100,
        systems: Array.from(systemsSet),
        machineTypes: Array.from(typesSet),
      };
    });

    const statsPayload = {
      statId: PUBLIC_STATS_DOC_ID,
      totalEmployees,
      organicCount,
      taskForceCount,
      subcontractCount,
      totalUnits: units.length,
      totalMachines,
      totalCapacityKW: Math.round(totalCapacityKW * 100) / 100,
      totalPeakLoadKW: Math.round(totalPeakLoadKW * 100) / 100,
      systemBreakdown,
      machineTypeBreakdown,
      unitSummaries,
    };

    const nextFingerprint = JSON.stringify(statsPayload);
    const writes: Promise<unknown>[] = [];

    if (nextFingerprint !== lastWrittenFingerprint) {
      writes.push(
        setDoc(doc(db, 'public_stats', PUBLIC_STATS_DOC_ID), {
          ...statsPayload,
          updatedAt: serverTimestamp(),
        }).then(() => {
          lastWrittenFingerprint = nextFingerprint;
          try {
            localStorage.setItem(PUBLIC_STATS_FP_KEY, nextFingerprint);
          } catch {
            // ignore storage errors
          }
        })
      );
    }

    writes.push(syncEmployeeDirectory(activeEmployees));
    await Promise.allSettled(writes);
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, `public_stats/${PUBLIC_STATS_DOC_ID}`);
    } catch (wrappedErr) {
      console.warn('Public stats sync skipped:', wrappedErr);
    }
  }
}
