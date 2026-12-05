import { PowerPlantNode } from '../types';

export interface PowerPlantSystemSummary {
  sistem: string;
  count: number;
  dmnKw: number;
  peakLoadKw: number;
  unusedKw: number;
  utilizationPct: number;
}

export interface PowerPlantNetworkSummary {
  totalLocations: number;
  totalSystems: number;
  totalDmnKw: number;
  totalPeakLoadKw: number;
  unusedCapacityKw: number;
  peakUtilizationPct: number;
  systemSummaries: PowerPlantSystemSummary[];
  unitSummaries: {
    unitLayanan: string;
    count: number;
    dmnKw: number;
    peakLoadKw: number;
  }[];
  typeSummaries: {
    jenis: string;
    count: number;
    dmnKw: number;
    peakLoadKw: number;
  }[];
}

export const formatKw = (value: number): string => {
  const clean = Number.isFinite(value) ? Math.round(value) : 0;
  return `${new Intl.NumberFormat('id-ID').format(clean)} KW`;
};

export const formatPercentId = (value: number, fractionDigits = 1): string => {
  const clean = Number.isFinite(value) ? value : 0;
  return `${new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(clean)}%`;
};

export const formatGpsCoords = (lat: number, lng: number, digits = 6): string => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '-';
  return `${lat.toFixed(digits)}, ${lng.toFixed(digits)}`;
};

export const computePlantMetrics = (plant: PowerPlantNode) => {
  const dmn = Math.max(0, Number(plant.dmnKw) || 0);
  const peak = Math.max(0, Number(plant.bebanPuncakKw) || 0);
  const unused = Math.max(0, dmn - peak);
  const utilizationPct = dmn > 0 ? (peak / dmn) * 100 : 0;
  return {
    dmn,
    peak,
    unused,
    utilizationPct,
  };
};

export const computePowerPlantNetworkSummary = (
  plants: PowerPlantNode[]
): PowerPlantNetworkSummary => {
  let totalDmnKw = 0;
  let totalPeakLoadKw = 0;

  const sysMap = new Map<string, { count: number; dmnKw: number; peakLoadKw: number }>();
  const ulMap = new Map<string, { count: number; dmnKw: number; peakLoadKw: number }>();
  const typeMap = new Map<string, { count: number; dmnKw: number; peakLoadKw: number }>();

  plants.forEach((p) => {
    const dmn = Math.max(0, Number(p.dmnKw) || 0);
    const peak = Math.max(0, Number(p.bebanPuncakKw) || 0);
    totalDmnKw += dmn;
    totalPeakLoadKw += peak;

    const sysKey = p.sistemKelistrikan || 'Lainnya';
    const sysCur = sysMap.get(sysKey) || { count: 0, dmnKw: 0, peakLoadKw: 0 };
    sysCur.count += 1;
    sysCur.dmnKw += dmn;
    sysCur.peakLoadKw += peak;
    sysMap.set(sysKey, sysCur);

    const ulKey = p.unitLayanan || 'Lainnya';
    const ulCur = ulMap.get(ulKey) || { count: 0, dmnKw: 0, peakLoadKw: 0 };
    ulCur.count += 1;
    ulCur.dmnKw += dmn;
    ulCur.peakLoadKw += peak;
    ulMap.set(ulKey, ulCur);

    const typeKey = p.jenisPembangkit || 'PLTD';
    const typeCur = typeMap.get(typeKey) || { count: 0, dmnKw: 0, peakLoadKw: 0 };
    typeCur.count += 1;
    typeCur.dmnKw += dmn;
    typeCur.peakLoadKw += peak;
    typeMap.set(typeKey, typeCur);
  });

  const unusedCapacityKw = totalDmnKw - totalPeakLoadKw;
  const peakUtilizationPct = totalDmnKw > 0 ? (totalPeakLoadKw / totalDmnKw) * 100 : 0;

  const systemSummaries: PowerPlantSystemSummary[] = Array.from(sysMap.entries()).map(
    ([sistem, val]) => ({
      sistem,
      count: val.count,
      dmnKw: val.dmnKw,
      peakLoadKw: val.peakLoadKw,
      unusedKw: val.dmnKw - val.peakLoadKw,
      utilizationPct: val.dmnKw > 0 ? (val.peakLoadKw / val.dmnKw) * 100 : 0,
    })
  );

  const unitSummaries = Array.from(ulMap.entries()).map(([unitLayanan, val]) => ({
    unitLayanan,
    ...val,
  }));

  const typeSummaries = Array.from(typeMap.entries()).map(([jenis, val]) => ({
    jenis,
    ...val,
  }));

  return {
    totalLocations: plants.length,
    totalSystems: sysMap.size,
    totalDmnKw,
    totalPeakLoadKw,
    unusedCapacityKw,
    peakUtilizationPct,
    systemSummaries,
    unitSummaries,
    typeSummaries,
  };
};

export const buildGoogleMapsSearchUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;

export const buildGoogleMapsDirectionsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
