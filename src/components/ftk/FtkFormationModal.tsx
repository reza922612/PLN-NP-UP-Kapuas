import React, { useEffect, useMemo, useState } from 'react';
import { X, Loader2, Users, Calculator, ShieldAlert, FileSpreadsheet, Upload } from 'lucide-react';
import {
  Employee,
  FtkFormationRecord,
  FtkMasterConfig,
  SppdUnitWork,
} from '../../types';
import { FTK_NEW_STO_CATALOG, FTK_SEED_TEMPLATES, FTK_UNITS, FtkStoCatalogItem } from '../../data/ftkConstants';
import { isEmployeeActiveInOrg, resolveEmployeeBidang, resolveEmployeeUnit } from '../../data/orgUnits';
import { computeGapAndStatus, normalizeFtkText } from '../../lib/ftkEngine';
import { cn } from '../../lib/utils';

interface FtkFormationModalProps {
  open: boolean;
  editing: FtkFormationRecord | null;
  prefill?: Partial<FtkFormationRecord> | null;
  defaultUnit?: SppdUnitWork;
  nextNomorUrut: number;
  employees: Employee[];
  masterConfig: FtkMasterConfig;
  onClose: () => void;
  onOpenExcelImport?: () => void;
  onSave: (
    data: Omit<
      FtkFormationRecord,
      'id' | 'formationId' | 'dedupeKey' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'updatedByName' | 'createdAt' | 'updatedAt'
    >,
    existing?: FtkFormationRecord | null
  ) => Promise<void>;
}

const KETERANGAN_PRESETS: string[] = [
  'Terdapat gap kekosongan pegawai',
  'Pegawai Kembali Ke Holding Skema 2B',
  'Nota Dinas ke UP',
  'Nota Dinas ke UL',
];

const parseStoNumberForForm = (stoNo?: string): number | undefined => {
  if (!stoNo) return undefined;
  const parts = stoNo.split('.').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return Number((parts[0] + parts[1] / 10).toFixed(4));
  return Number((parts[0] + parts[1] / 10 + parts[2] / 100).toFixed(4));
};

const PRIMARY_JENJANG_OPTIONS: string[] = [
  'Manajemen Dasar',
  'Generalist 3',
  'Generalist 2',
  'Generalist 1',
];

const PRIMARY_POSITION_GRADE_OPTIONS: string[] = [
  '16',
  '15',
  '14',
  '13',
  '12',
  '11/12',
  '11',
  '09/10',
  '10',
  '8/9/10',
  '9',
  '8',
];

const compareGradeLabels = (a: string, b: string): number => {
  const numA = Number((a.match(/\d+/) || [])[0]);
  const numB = Number((b.match(/\d+/) || [])[0]);
  const hasNumA = !Number.isNaN(numA) && /\d/.test(a);
  const hasNumB = !Number.isNaN(numB) && /\d/.test(b);
  if (hasNumA && hasNumB && numA !== numB) return numA - numB;
  if (hasNumA !== hasNumB) return hasNumA ? 1 : -1;
  return a.localeCompare(b, 'id');
};

const FtkFormationModal: React.FC<FtkFormationModalProps> = ({
  open,
  editing,
  prefill = null,
  defaultUnit = 'UP Kapuas',
  nextNomorUrut,
  employees,
  masterConfig,
  onClose,
  onOpenExcelImport,
  onSave,
}) => {
  const [nomorUrut, setNomorUrut] = useState(nextNomorUrut);
  const [unitKerja, setUnitKerja] = useState<SppdUnitWork>(defaultUnit);
  const [bidang, setBidang] = useState('');
  const [subBidang, setSubBidang] = useState('');
  const [namaJabatan, setNamaJabatan] = useState('');
  const [jenjangJabatan, setJenjangJabatan] = useState('Manajemen Dasar');
  const [positionGrade, setPositionGrade] = useState('');
  const [ftkIdeal, setFtkIdeal] = useState<number>(1);
  const [useManualEksisting, setUseManualEksisting] = useState(false);
  const [manualEksisting, setManualEksisting] = useState<number>(0);
  const [manualAdjustmentNote, setManualAdjustmentNote] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [customBidangMode, setCustomBidangMode] = useState(false);
  const [customSubBidangMode, setCustomSubBidangMode] = useState(false);
  const [customJabatanMode, setCustomJabatanMode] = useState(false);
  const [customJenjangMode, setCustomJenjangMode] = useState(false);
  const [customGradeMode, setCustomGradeMode] = useState(false);

  const unitStoCatalog = useMemo(
    () => FTK_NEW_STO_CATALOG.filter((item) => item.unitKerja === unitKerja),
    [unitKerja]
  );

  const jabatanOptions = useMemo(() => {
    interface JabatanEntry {
      value: string;
      unitCount: number;
      totalActiveCount: number;
      sampleBidang?: string;
      sampleSubBidang?: string;
      sampleJenjang?: string;
      sampleGrade?: string;
      sampleIdeal?: number;
      stoNo?: string;
    }

    const stoByNorm = new Map<string, FtkStoCatalogItem>();
    const stoByNormalized = new Map<string, FtkStoCatalogItem>();
    unitStoCatalog.forEach((item) => {
      const key = item.namaJabatan.trim().toLowerCase();
      if (!stoByNorm.has(key)) stoByNorm.set(key, item);
      const norm = normalizeFtkText(item.namaJabatan);
      if (norm && !stoByNormalized.has(norm)) stoByNormalized.set(norm, item);
    });

    const byNorm = new Map<string, JabatanEntry>();

    employees.forEach((emp) => {
      const raw = (emp.jabatanLengkap || '').trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      const active = isEmployeeActiveInOrg(emp);
      const inSelectedUnit = resolveEmployeeUnit(emp) === unitKerja;

      const resolvedBidang = (emp.bidang || '').trim() || resolveEmployeeBidang(emp);
      const cleanBidang =
        resolvedBidang && resolvedBidang !== 'Penempatan Umum' ? resolvedBidang : undefined;
      const cleanSub =
        emp.subUnit?.trim() && emp.subUnit.trim() !== '-' ? emp.subUnit.trim() : undefined;
      const cleanGrade =
        emp.positionGrade?.trim() && emp.positionGrade.trim() !== '-'
          ? emp.positionGrade.trim()
          : undefined;

      const stoMatch = stoByNorm.get(key) || stoByNormalized.get(normalizeFtkText(raw));
      const existing = byNorm.get(key);
      if (!existing) {
        byNorm.set(key, {
          value: raw,
          unitCount: active && inSelectedUnit ? 1 : 0,
          totalActiveCount: active ? 1 : 0,
          sampleBidang: cleanBidang || stoMatch?.bidang,
          sampleSubBidang: cleanSub || stoMatch?.subBidang,
          sampleJenjang: stoMatch?.jenjangJabatan,
          sampleGrade: cleanGrade || stoMatch?.positionGrade,
          sampleIdeal: stoMatch?.ftkIdeal,
          stoNo: stoMatch?.stoNo,
        });
      } else {
        if (active) existing.totalActiveCount += 1;
        if (active && inSelectedUnit) existing.unitCount += 1;
        if (!existing.sampleBidang && inSelectedUnit && cleanBidang) {
          existing.sampleBidang = cleanBidang;
        }
        if (!existing.sampleSubBidang && inSelectedUnit && cleanSub) {
          existing.sampleSubBidang = cleanSub;
        }
        if (!existing.sampleGrade && cleanGrade) {
          existing.sampleGrade = cleanGrade;
        }
      }
    });

    const allEmployeeEntries = Array.from(byNorm.values());
    const currentUnitEntries = allEmployeeEntries
      .filter((e) => e.unitCount > 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));
    const otherEmployeeEntries = allEmployeeEntries
      .filter((e) => e.unitCount === 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));

    const employeeValueNorms = new Set(allEmployeeEntries.map((e) => e.value.toLowerCase()));

    const stoUnitEntries: JabatanEntry[] = [];
    const stoSeenNorms = new Set<string>();
    unitStoCatalog.forEach((item) => {
      const key = item.namaJabatan.trim().toLowerCase();
      if (employeeValueNorms.has(key) || stoSeenNorms.has(key)) return;
      stoSeenNorms.add(key);
      stoUnitEntries.push({
        value: item.namaJabatan,
        unitCount: 0,
        totalActiveCount: 0,
        sampleBidang: item.bidang,
        sampleSubBidang: item.subBidang,
        sampleJenjang: item.jenjangJabatan,
        sampleGrade: item.positionGrade,
        sampleIdeal: item.ftkIdeal,
        stoNo: item.stoNo,
      });
    });

    const excludedNorms = new Set<string>([...employeeValueNorms, ...stoSeenNorms]);
    const templateEntries = Array.from(
      new Set<string>(
        (masterConfig.jabatanTemplates || [])
          .map((t) => String(t || '').trim())
          .filter((t) => Boolean(t) && !excludedNorms.has(t.toLowerCase()))
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));

    const allSelectableValues = new Set<string>([
      ...currentUnitEntries.map((e) => e.value),
      ...stoUnitEntries.map((e) => e.value),
      ...otherEmployeeEntries.map((e) => e.value),
      ...templateEntries,
    ]);

    const byValue = new Map<string, JabatanEntry>();
    stoUnitEntries.forEach((e) => byValue.set(e.value, e));
    allEmployeeEntries.forEach((e) => byValue.set(e.value, e));

    return {
      byValue,
      currentUnitEntries,
      stoUnitEntries,
      otherEmployeeEntries,
      templateEntries,
      totalUniqueEmployeeJabatan: allEmployeeEntries.length,
      allSelectableValues,
    };
  }, [employees, unitKerja, unitStoCatalog, masterConfig.jabatanTemplates]);

  const bidangOptions = useMemo(() => {
    interface BidangEntry {
      value: string;
      unitCount: number;
      totalActiveCount: number;
    }

    const byNorm = new Map<string, BidangEntry>();

    employees.forEach((emp) => {
      const explicitBidang = (emp.bidang || '').trim();
      const inferred = resolveEmployeeBidang(emp);
      const raw = explicitBidang || (inferred !== 'Penempatan Umum' ? inferred : '');
      if (!raw || raw === '-') return;

      const key = raw.toLowerCase();
      const active = isEmployeeActiveInOrg(emp);
      const inSelectedUnit = resolveEmployeeUnit(emp) === unitKerja;

      const existing = byNorm.get(key);
      if (!existing) {
        byNorm.set(key, {
          value: raw,
          unitCount: active && inSelectedUnit ? 1 : 0,
          totalActiveCount: active ? 1 : 0,
        });
      } else {
        if (active) existing.totalActiveCount += 1;
        if (active && inSelectedUnit) existing.unitCount += 1;
      }
    });

    const allEmployeeEntries = Array.from(byNorm.values());
    const currentUnitEntries = allEmployeeEntries
      .filter((e) => e.unitCount > 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));
    const otherEmployeeEntries = allEmployeeEntries
      .filter((e) => e.unitCount === 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));

    const employeeNorms = new Set(allEmployeeEntries.map((e) => e.value.toLowerCase()));
    const stoUnitEntries = Array.from(
      new Set<string>(
        unitStoCatalog
          .map((item) => item.bidang.trim())
          .filter((b) => Boolean(b) && !employeeNorms.has(b.toLowerCase()))
      )
    );
    const stoNorms = new Set(stoUnitEntries.map((b) => b.toLowerCase()));

    const templateEntries = Array.from(
      new Set<string>(
        (masterConfig.bidangOptions || [])
          .map((b) => String(b || '').trim())
          .filter(
            (b) =>
              Boolean(b) &&
              !employeeNorms.has(b.toLowerCase()) &&
              !stoNorms.has(b.toLowerCase())
          )
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));

    const allSelectableValues = new Set<string>([
      ...currentUnitEntries.map((e) => e.value),
      ...stoUnitEntries,
      ...otherEmployeeEntries.map((e) => e.value),
      ...templateEntries,
    ]);

    return {
      currentUnitEntries,
      stoUnitEntries,
      otherEmployeeEntries,
      templateEntries,
      totalUniqueEmployeeBidang: allEmployeeEntries.length,
      allSelectableValues,
    };
  }, [employees, unitKerja, unitStoCatalog, masterConfig.bidangOptions]);

  const subBidangOptions = useMemo(() => {
    interface SubBidangEntry {
      value: string;
      unitCount: number;
      totalActiveCount: number;
    }

    const byNorm = new Map<string, SubBidangEntry>();

    employees.forEach((emp) => {
      const raw = (emp.subUnit || '').trim();
      if (!raw || raw === '-') return;
      const key = raw.toLowerCase();
      const active = isEmployeeActiveInOrg(emp);
      const inSelectedUnit = resolveEmployeeUnit(emp) === unitKerja;

      const existing = byNorm.get(key);
      if (!existing) {
        byNorm.set(key, {
          value: raw,
          unitCount: active && inSelectedUnit ? 1 : 0,
          totalActiveCount: active ? 1 : 0,
        });
      } else {
        if (active) existing.totalActiveCount += 1;
        if (active && inSelectedUnit) existing.unitCount += 1;
      }
    });

    const allEmployeeEntries = Array.from(byNorm.values());
    const currentUnitEntries = allEmployeeEntries
      .filter((e) => e.unitCount > 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));
    const otherEmployeeEntries = allEmployeeEntries
      .filter((e) => e.unitCount === 0)
      .sort((a, b) => a.value.localeCompare(b.value, 'id'));

    const employeeNorms = new Set(allEmployeeEntries.map((e) => e.value.toLowerCase()));
    const stoUnitEntries = Array.from(
      new Set<string>(
        unitStoCatalog
          .map((item) => item.subBidang.trim())
          .filter((s) => Boolean(s) && s !== '-' && !employeeNorms.has(s.toLowerCase()))
      )
    );
    const stoNorms = new Set(stoUnitEntries.map((s) => s.toLowerCase()));

    const templateEntries = Array.from(
      new Set<string>(
        [
          ...FTK_NEW_STO_CATALOG.map((t) => t.subBidang.trim()),
          ...FTK_SEED_TEMPLATES.map((t) => (t.subBidang || '').trim()),
        ].filter(
          (s) =>
            Boolean(s) &&
            s !== '-' &&
            !employeeNorms.has(s.toLowerCase()) &&
            !stoNorms.has(s.toLowerCase())
        )
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));

    const allSelectableValues = new Set<string>([
      ...currentUnitEntries.map((e) => e.value),
      ...stoUnitEntries,
      ...otherEmployeeEntries.map((e) => e.value),
      ...templateEntries,
    ]);

    return {
      currentUnitEntries,
      stoUnitEntries,
      otherEmployeeEntries,
      templateEntries,
      totalUniqueEmployeeSubBidang: allEmployeeEntries.length,
      allSelectableValues,
    };
  }, [employees, unitKerja, unitStoCatalog]);

  const jenjangOptions = useMemo(() => {
    const seenNorms = new Set<string>();
    const primaryEntries: string[] = [];

    PRIMARY_JENJANG_OPTIONS.forEach((opt) => {
      const norm = opt.toLowerCase();
      if (!seenNorms.has(norm)) {
        seenNorms.add(norm);
        primaryEntries.push(opt);
      }
    });

    const employeeEntries: string[] = [];
    employees.forEach((emp) => {
      const raw = String((emp as unknown as Record<string, unknown>).jenjangJabatan || '').trim();
      if (!raw || raw === '-') return;
      const norm = raw.toLowerCase();
      if (!seenNorms.has(norm)) {
        seenNorms.add(norm);
        employeeEntries.push(raw);
      }
    });
    employeeEntries.sort((a, b) => a.localeCompare(b, 'id'));

    const otherEntries: string[] = [];
    (masterConfig.jenjangOptions || []).forEach((j) => {
      const raw = String(j || '').trim();
      if (!raw || raw === '-') return;
      const norm = raw.toLowerCase();
      if (!seenNorms.has(norm)) {
        seenNorms.add(norm);
        otherEntries.push(raw);
      }
    });

    const allSelectableValues = new Set<string>([
      ...primaryEntries,
      ...employeeEntries,
      ...otherEntries,
    ]);

    return {
      primaryEntries,
      employeeEntries,
      otherEntries,
      allSelectableValues,
    };
  }, [employees, masterConfig.jenjangOptions]);

  const gradeOptions = useMemo(() => {
    interface GradeEntry {
      value: string;
      totalActiveCount: number;
    }

    const byNorm = new Map<string, GradeEntry>();
    employees.forEach((emp) => {
      const raw = (emp.positionGrade || '').trim();
      if (!raw || raw === '-') return;
      const norm = raw.toLowerCase();
      const active = isEmployeeActiveInOrg(emp);
      const existing = byNorm.get(norm);
      if (!existing) {
        byNorm.set(norm, {
          value: raw,
          totalActiveCount: active ? 1 : 0,
        });
      } else if (active) {
        existing.totalActiveCount += 1;
      }
    });

    const employeeEntries = Array.from(byNorm.values()).sort((a, b) =>
      compareGradeLabels(a.value, b.value)
    );
    const seenNorms = new Set(employeeEntries.map((e) => e.value.toLowerCase()));

    const standardNumericEntries: string[] = [];
    PRIMARY_POSITION_GRADE_OPTIONS.forEach((g) => {
      const norm = g.toLowerCase();
      if (!seenNorms.has(norm)) {
        seenNorms.add(norm);
        standardNumericEntries.push(g);
      }
    });

    const otherEntries: string[] = [];
    (masterConfig.gradeOptions || []).forEach((g) => {
      const raw = String(g || '').trim();
      if (!raw || raw === '-') return;
      const norm = raw.toLowerCase();
      if (!seenNorms.has(norm)) {
        seenNorms.add(norm);
        otherEntries.push(raw);
      }
    });

    const allSelectableValues = new Set<string>([
      ...employeeEntries.map((e) => e.value),
      ...standardNumericEntries,
      ...otherEntries,
    ]);

    return {
      employeeEntries,
      standardNumericEntries,
      otherEntries,
      totalUniqueEmployeeGrades: employeeEntries.length,
      allSelectableValues,
    };
  }, [employees, masterConfig.gradeOptions]);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      const editSub = editing.subBidang === '-' ? '' : editing.subBidang || '';
      const editGrade = editing.positionGrade === '-' ? '' : editing.positionGrade || '';
      setNomorUrut(editing.nomorUrut || 1);
      setUnitKerja(editing.unitKerja);
      setBidang(editing.bidang);
      setCustomBidangMode(
        Boolean(editing.bidang && !bidangOptions.allSelectableValues.has(editing.bidang))
      );
      setSubBidang(editSub);
      setCustomSubBidangMode(
        Boolean(editSub && !subBidangOptions.allSelectableValues.has(editSub))
      );
      setNamaJabatan(editing.namaJabatan);
      setCustomJabatanMode(
        Boolean(
          editing.namaJabatan &&
            !jabatanOptions.allSelectableValues.has(editing.namaJabatan)
        )
      );
      setJenjangJabatan(editing.jenjangJabatan);
      setCustomJenjangMode(
        Boolean(
          editing.jenjangJabatan &&
            !jenjangOptions.allSelectableValues.has(editing.jenjangJabatan)
        )
      );
      setPositionGrade(editGrade);
      setCustomGradeMode(
        Boolean(editGrade && !gradeOptions.allSelectableValues.has(editGrade))
      );
      setFtkIdeal(editing.ftkIdeal ?? 0);
      setUseManualEksisting(Boolean(editing.useManualEksisting));
      setManualEksisting(editing.manualEksisting ?? 0);
      setManualAdjustmentNote(editing.manualAdjustmentNote || '');
      setKeterangan(editing.keterangan || '');
    } else {
      const initialBidang = prefill?.bidang || '';
      const initialSub =
        prefill?.subBidang && prefill.subBidang !== '-' ? prefill.subBidang : '';
      const initialJabatan = prefill?.namaJabatan || '';
      const initialJenjang = prefill?.jenjangJabatan || 'Manajemen Dasar';
      const initialGrade =
        prefill?.positionGrade && prefill.positionGrade !== '-' ? prefill.positionGrade : '';

      setNomorUrut(prefill?.nomorUrut || nextNomorUrut);
      setUnitKerja(prefill?.unitKerja || defaultUnit);
      setBidang(initialBidang);
      setCustomBidangMode(
        Boolean(initialBidang && !bidangOptions.allSelectableValues.has(initialBidang))
      );
      setSubBidang(initialSub);
      setCustomSubBidangMode(
        Boolean(initialSub && !subBidangOptions.allSelectableValues.has(initialSub))
      );
      setNamaJabatan(initialJabatan);
      setCustomJabatanMode(
        Boolean(initialJabatan && !jabatanOptions.allSelectableValues.has(initialJabatan))
      );
      setJenjangJabatan(initialJenjang);
      setCustomJenjangMode(
        Boolean(initialJenjang && !jenjangOptions.allSelectableValues.has(initialJenjang))
      );
      setPositionGrade(initialGrade);
      setCustomGradeMode(
        Boolean(initialGrade && !gradeOptions.allSelectableValues.has(initialGrade))
      );
      setFtkIdeal(prefill?.ftkIdeal ?? 1);
      setUseManualEksisting(false);
      setManualEksisting(0);
      setManualAdjustmentNote('');
      setKeterangan(prefill?.keterangan || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, prefill, defaultUnit, nextNomorUrut, masterConfig]);

  const handleSelectBidang = (selectedValue: string) => {
    if (selectedValue === '__CUSTOM__') {
      setCustomBidangMode(true);
      setBidang('');
      return;
    }
    setCustomBidangMode(false);
    setBidang(selectedValue);
  };

  const handleSelectSubBidang = (selectedValue: string) => {
    if (selectedValue === '__CUSTOM__') {
      setCustomSubBidangMode(true);
      setSubBidang('');
      return;
    }
    setCustomSubBidangMode(false);
    setSubBidang(selectedValue);
  };

  const handleSelectJabatan = (selectedValue: string) => {
    if (selectedValue === '__CUSTOM__') {
      setCustomJabatanMode(true);
      setNamaJabatan('');
      return;
    }
    setCustomJabatanMode(false);
    setNamaJabatan(selectedValue);

    if (!editing) {
      const meta = jabatanOptions.byValue.get(selectedValue);
      if (meta?.sampleBidang) {
        setBidang(meta.sampleBidang);
        setCustomBidangMode(!bidangOptions.allSelectableValues.has(meta.sampleBidang));
      }
      if (meta?.sampleSubBidang) {
        setSubBidang(meta.sampleSubBidang);
        setCustomSubBidangMode(!subBidangOptions.allSelectableValues.has(meta.sampleSubBidang));
      }
      if (meta?.sampleJenjang) {
        setJenjangJabatan(meta.sampleJenjang);
        setCustomJenjangMode(!jenjangOptions.allSelectableValues.has(meta.sampleJenjang));
      }
      if (meta?.sampleGrade) {
        setPositionGrade(meta.sampleGrade);
        setCustomGradeMode(!gradeOptions.allSelectableValues.has(meta.sampleGrade));
      }
      if (typeof meta?.sampleIdeal === 'number') {
        setFtkIdeal(meta.sampleIdeal);
      }
      const parsedSto = parseStoNumberForForm(meta?.stoNo);
      if (parsedSto !== undefined) {
        setNomorUrut(parsedSto);
      }
    }
  };

  const handleSelectJenjang = (selectedValue: string) => {
    if (selectedValue === '__CUSTOM__') {
      setCustomJenjangMode(true);
      setJenjangJabatan('');
      return;
    }
    setCustomJenjangMode(false);
    setJenjangJabatan(selectedValue);
  };

  const handleSelectGrade = (selectedValue: string) => {
    if (selectedValue === '__CUSTOM__') {
      setCustomGradeMode(true);
      setPositionGrade('');
      return;
    }
    setCustomGradeMode(false);
    setPositionGrade(selectedValue);
  };

  const liveSimapMatches = useMemo(() => {
    const jNorm = normalizeFtkText(namaJabatan);
    if (!jNorm) return [];
    return employees.filter((emp) => {
      if (!isEmployeeActiveInOrg(emp)) return false;
      if (resolveEmployeeUnit(emp) !== unitKerja) return false;
      const empJab = normalizeFtkText(emp.jabatanLengkap);
      return (
        empJab === jNorm ||
        (jNorm.length >= 5 && empJab.includes(jNorm)) ||
        (empJab.length >= 5 && jNorm.includes(empJab))
      );
    });
  }, [employees, unitKerja, namaJabatan]);

  const previewEksisting = useManualEksisting ? manualEksisting : liveSimapMatches.length;
  const previewCalc = computeGapAndStatus(ftkIdeal, previewEksisting);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaJabatan.trim()) {
      setError('Nama Formasi Jabatan wajib diisi.');
      return;
    }
    if (!bidang.trim()) {
      setError('Bidang wajib diisi.');
      return;
    }
    if (!jenjangJabatan.trim()) {
      setError('Jenjang Jabatan wajib dipilih.');
      return;
    }
    if (ftkIdeal < 0) {
      setError('FTK Ideal tidak boleh bernilai negatif.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          nomorUrut,
          unitKerja,
          bidang: bidang.trim(),
          subBidang: subBidang.trim() || '-',
          namaJabatan: namaJabatan.trim(),
          jenjangJabatan: jenjangJabatan.trim() || 'Manajemen Dasar',
          positionGrade: positionGrade.trim() || '-',
          ftkIdeal: Math.max(0, Math.round(ftkIdeal)),
          useManualEksisting,
          manualEksisting: useManualEksisting ? Math.max(0, Math.round(manualEksisting)) : 0,
          manualAdjustmentNote: useManualEksisting ? manualAdjustmentNote.trim() || null : null,
          keterangan: keterangan.trim() || null,
          isActive: true,
        },
        editing
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan formasi FTK Ideal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full overflow-hidden my-6">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
          <div>
            <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
              {editing ? 'Edit Formasi FTK Ideal' : 'Tambah Formasi FTK Ideal'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Perhitungan GAP & persentase pemenuhan dihitung otomatis dari Data Pegawai SIMAP.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!editing && onOpenExcelImport && (
              <button
                type="button"
                onClick={onOpenExcelImport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/25 border border-[#0072BC]/30 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#d8eefb] transition-colors"
              >
                <FileSpreadsheet size={14} />
                Upload Excel
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {!editing && onOpenExcelImport && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F4F9FD] dark:bg-[#11223B]/70 border border-[#72C8F1]/40">
              <div className="flex items-center gap-2.5">
                <Upload size={16} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                  Ingin input banyak formasi sekaligus dari file Excel/CSV NEW STO?
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenExcelImport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0072BC] hover:bg-[#173B65] text-white text-[11px] font-bold transition-colors"
              >
                <FileSpreadsheet size={13} />
                Upload Excel FTK
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                No (STO)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={nomorUrut}
                onChange={(e) => setNomorUrut(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Unit Kerja *
              </label>
              <select
                value={unitKerja}
                onChange={(e) => setUnitKerja(e.target.value as SppdUnitWork)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              >
                {FTK_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Bidang *
                </label>
                {customBidangMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomBidangMode(false);
                      if (!bidangOptions.allSelectableValues.has(bidang)) {
                        setBidang('');
                      }
                    }}
                    className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                  >
                    Dropdown
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                    {bidangOptions.totalUniqueEmployeeBidang} dari Data Pegawai
                  </span>
                )}
              </div>

              {!customBidangMode ? (
                <select
                  value={bidang}
                  onChange={(e) => handleSelectBidang(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                >
                  <option value="">-- Pilih Bidang dari Data Pegawai --</option>

                  {bidangOptions.currentUnitEntries.length > 0 && (
                    <optgroup label={`Bidang Data Pegawai — ${unitKerja}`}>
                      {bidangOptions.currentUnitEntries.map((item) => (
                        <option key={`bidang-unit-${item.value}`} value={item.value}>
                          {item.value} ({item.unitCount} pegawai)
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {bidangOptions.stoUnitEntries.length > 0 && (
                    <optgroup label={`Bidang NEW STO — ${unitKerja}`}>
                      {bidangOptions.stoUnitEntries.map((b) => (
                        <option key={`bidang-sto-${b}`} value={b}>
                          {b}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {bidangOptions.otherEmployeeEntries.length > 0 && (
                    <optgroup label="Bidang Data Pegawai — Unit Lainnya">
                      {bidangOptions.otherEmployeeEntries.map((item) => (
                        <option key={`bidang-other-${item.value}`} value={item.value}>
                          {item.value}
                          {item.totalActiveCount > 0 ? ` (${item.totalActiveCount} pegawai)` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {bidangOptions.templateEntries.length > 0 && (
                    <optgroup label="Referensi Standar FTK">
                      {bidangOptions.templateEntries.map((b) => (
                        <option key={`bidang-tmpl-${b}`} value={b}>
                          {b}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  <option value="__CUSTOM__">+ Ketik Manual Bidang Baru...</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={bidang}
                  onChange={(e) => setBidang(e.target.value)}
                  placeholder="Contoh: Bidang Operasi"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Subbidang
                </label>
                {customSubBidangMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomSubBidangMode(false);
                      if (!subBidangOptions.allSelectableValues.has(subBidang)) {
                        setSubBidang('');
                      }
                    }}
                    className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                  >
                    Dropdown
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                    {subBidangOptions.totalUniqueEmployeeSubBidang} dari Data Pegawai
                  </span>
                )}
              </div>

              {!customSubBidangMode ? (
                <select
                  value={subBidang}
                  onChange={(e) => handleSelectSubBidang(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                >
                  <option value="">-- Pilih Subbidang dari Data Pegawai --</option>

                  {subBidangOptions.currentUnitEntries.length > 0 && (
                    <optgroup label={`Subbidang Data Pegawai — ${unitKerja}`}>
                      {subBidangOptions.currentUnitEntries.map((item) => (
                        <option key={`sub-unit-${item.value}`} value={item.value}>
                          {item.value} ({item.unitCount} pegawai)
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {subBidangOptions.stoUnitEntries.length > 0 && (
                    <optgroup label={`Subbidang NEW STO — ${unitKerja}`}>
                      {subBidangOptions.stoUnitEntries.map((s) => (
                        <option key={`sub-sto-${s}`} value={s}>
                          {s}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {subBidangOptions.otherEmployeeEntries.length > 0 && (
                    <optgroup label="Subbidang Data Pegawai — Unit Lainnya">
                      {subBidangOptions.otherEmployeeEntries.map((item) => (
                        <option key={`sub-other-${item.value}`} value={item.value}>
                          {item.value}
                          {item.totalActiveCount > 0 ? ` (${item.totalActiveCount} pegawai)` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {subBidangOptions.templateEntries.length > 0 && (
                    <optgroup label="Referensi Standar FTK">
                      {subBidangOptions.templateEntries.map((s) => (
                        <option key={`sub-tmpl-${s}`} value={s}>
                          {s}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  <option value="__CUSTOM__">+ Ketik Manual Subbidang Baru...</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={subBidang}
                  onChange={(e) => setSubBidang(e.target.value)}
                  placeholder="Contoh: Rendal Operasi dan Niaga"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Formasi Jabatan *
              </label>
              {customJabatanMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setCustomJabatanMode(false);
                    if (!jabatanOptions.allSelectableValues.has(namaJabatan)) {
                      setNamaJabatan('');
                    }
                  }}
                  className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                >
                  Pilih dari Dropdown Data Pegawai
                </button>
              ) : (
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                  {jabatanOptions.totalUniqueEmployeeJabatan} jabatan dari Data Pegawai
                </span>
              )}
            </div>

            {!customJabatanMode ? (
              <select
                value={namaJabatan}
                onChange={(e) => handleSelectJabatan(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              >
                <option value="">-- Pilih Jabatan dari Data Pegawai --</option>

                {jabatanOptions.currentUnitEntries.length > 0 && (
                  <optgroup label={`Jabatan Data Pegawai — ${unitKerja}`}>
                    {jabatanOptions.currentUnitEntries.map((item) => (
                      <option key={`unit-${item.value}`} value={item.value}>
                        {item.value} ({item.unitCount} pegawai)
                      </option>
                    ))}
                  </optgroup>
                )}

                {jabatanOptions.stoUnitEntries.length > 0 && (
                  <optgroup label={`Standar Formasi NEW STO — ${unitKerja}`}>
                    {jabatanOptions.stoUnitEntries.map((item) => (
                      <option key={`sto-${item.stoNo}-${item.value}`} value={item.value}>
                        {item.stoNo ? `${item.stoNo}. ` : ''}
                        {item.value}
                        {item.sampleGrade ? ` · Grade ${item.sampleGrade}` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}

                {jabatanOptions.otherEmployeeEntries.length > 0 && (
                  <optgroup label="Jabatan Data Pegawai — Unit Lainnya">
                    {jabatanOptions.otherEmployeeEntries.map((item) => (
                      <option key={`other-${item.value}`} value={item.value}>
                        {item.value}
                        {item.totalActiveCount > 0 ? ` (${item.totalActiveCount} pegawai)` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}

                {jabatanOptions.templateEntries.length > 0 && (
                  <optgroup label="Referensi Standar FTK">
                    {jabatanOptions.templateEntries.map((tmpl) => (
                      <option key={`tmpl-${tmpl}`} value={tmpl}>
                        {tmpl}
                      </option>
                    ))}
                  </optgroup>
                )}

                <option value="__CUSTOM__">+ Ketik Manual Jabatan Baru...</option>
              </select>
            ) : (
              <input
                type="text"
                value={namaJabatan}
                onChange={(e) => setNamaJabatan(e.target.value)}
                placeholder="Ketik nama jabatan baru sesuai standar / SIMAP"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Jenjang Jabatan *
                </label>
                {customJenjangMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomJenjangMode(false);
                      if (!jenjangOptions.allSelectableValues.has(jenjangJabatan)) {
                        setJenjangJabatan('Manajemen Dasar');
                      }
                    }}
                    className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                  >
                    Dropdown
                  </button>
                )}
              </div>

              {!customJenjangMode ? (
                <select
                  value={jenjangJabatan}
                  onChange={(e) => handleSelectJenjang(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                >
                  <option value="">-- Pilih Jenjang Jabatan --</option>

                  <optgroup label="Jenjang Jabatan Standar">
                    {jenjangOptions.primaryEntries.map((j) => (
                      <option key={`jenjang-primary-${j}`} value={j}>
                        {j}
                      </option>
                    ))}
                  </optgroup>

                  {jenjangOptions.employeeEntries.length > 0 && (
                    <optgroup label="Jenjang Data Pegawai">
                      {jenjangOptions.employeeEntries.map((j) => (
                        <option key={`jenjang-emp-${j}`} value={j}>
                          {j}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {jenjangOptions.otherEntries.length > 0 && (
                    <optgroup label="Referensi Jenjang Lainnya">
                      {jenjangOptions.otherEntries.map((j) => (
                        <option key={`jenjang-other-${j}`} value={j}>
                          {j}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  <option value="__CUSTOM__">+ Ketik Manual Jenjang Baru...</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={jenjangJabatan}
                  onChange={(e) => setJenjangJabatan(e.target.value)}
                  placeholder="Contoh: Generalist 1"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Position Grade
                </label>
                {customGradeMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomGradeMode(false);
                      if (!gradeOptions.allSelectableValues.has(positionGrade)) {
                        setPositionGrade('');
                      }
                    }}
                    className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                  >
                    Dropdown
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                    Data Pegawai
                  </span>
                )}
              </div>

              {!customGradeMode ? (
                <select
                  value={positionGrade}
                  onChange={(e) => handleSelectGrade(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                >
                  <option value="">-- Pilih Position Grade --</option>

                  {gradeOptions.employeeEntries.length > 0 && (
                    <optgroup label="Position Grade — Data Pegawai">
                      {gradeOptions.employeeEntries.map((item) => (
                        <option key={`grade-emp-${item.value}`} value={item.value}>
                          {item.value}
                          {item.totalActiveCount > 0 ? ` (${item.totalActiveCount} pegawai)` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {gradeOptions.standardNumericEntries.length > 0 && (
                    <optgroup label="Standar Position Grade NEW STO">
                      {gradeOptions.standardNumericEntries.map((g) => (
                        <option key={`grade-std-${g}`} value={g}>
                          {g}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {gradeOptions.otherEntries.length > 0 && (
                    <optgroup label="Referensi Grade Lainnya">
                      {gradeOptions.otherEntries.map((g) => (
                        <option key={`grade-other-${g}`} value={g}>
                          {g}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  <option value="__CUSTOM__">+ Ketik Manual Grade Baru...</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={positionGrade}
                  onChange={(e) => setPositionGrade(e.target.value)}
                  placeholder="Contoh: 12 atau BOD-4"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                FTK Ideal (Orang) *
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={ftkIdeal}
                onChange={(e) => setFtkIdeal(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums outline-none focus:border-[#0072BC]"
              />
            </div>
          </div>

          {/* Live SIMAP Integration + Optional Manual Override */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B]/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users size={15} className="text-[#0072BC] dark:text-[#72C8F1]" />
                <span className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                  FTK Pegawai Eksisting &amp; Nama Pegawai (SIMAP)
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold tabular-nums">
                FTK Pegawai Eksisting: {liveSimapMatches.length} Orang
              </span>
            </div>

            {liveSimapMatches.length > 0 && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-200/80 dark:border-slate-800">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Nama Pegawai Terpetakan
                </p>
                <p className="text-[11px] font-semibold text-[#173B65] dark:text-slate-200">
                  {liveSimapMatches.slice(0, 8).map((e) => e.fullName).join(', ')}
                  {liveSimapMatches.length > 8 ? ` (+${liveSimapMatches.length - 8} lainnya)` : ''}
                </p>
              </div>
            )}

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={useManualEksisting}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setUseManualEksisting(checked);
                  if (checked && manualEksisting === 0 && liveSimapMatches.length > 0) {
                    setManualEksisting(liveSimapMatches.length);
                  }
                }}
                className="mt-0.5 rounded border-slate-300 text-[#0072BC] focus:ring-[#0072BC]"
              />
              <span className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                <strong className="text-[#173B65] dark:text-slate-100">Penyesuaian Manual Kajian FTK</strong> — aktifkan hanya bila jumlah eksisting kajian berbeda dari data aktual SIMAP (akan ditandai badge <em>Kajian Manual</em>).
              </span>
            </label>

            {useManualEksisting && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 mb-1">
                    Eksisting Kajian Manual
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={manualEksisting}
                    onChange={(e) => setManualEksisting(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-amber-300 dark:border-amber-700 text-xs font-extrabold text-amber-800 dark:text-amber-200 tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 mb-1">
                    Alasan / Referensi Penyesuaian Kajian
                  </label>
                  <input
                    type="text"
                    value={manualAdjustmentNote}
                    onChange={(e) => setManualAdjustmentNote(e.target.value)}
                    placeholder="Contoh: Termasuk pegawai tugas belajar / data kajian SK terbaru"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#091426] border border-amber-300 dark:border-amber-700 text-xs font-medium text-[#173B65] dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Live Automatic GAP Preview */}
          <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-white dark:bg-[#091426]">
            <div className="flex items-center gap-2">
              <Calculator size={16} className="text-[#0072BC] shrink-0" />
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">GAP Otomatis</p>
                <p
                  className={cn(
                    'text-sm font-extrabold tabular-nums',
                    previewCalc.gap > 0
                      ? 'text-red-600 dark:text-red-400'
                      : previewCalc.gap === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  )}
                >
                  {previewCalc.gap > 0 ? `Kurang ${previewCalc.gap}` : previewCalc.gap === 0 ? '0 (Pas)' : `Lebih ${Math.abs(previewCalc.gap)}`}
                </p>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">% Pemenuhan</p>
              <p className="text-sm font-extrabold text-[#173B65] dark:text-white tabular-nums">
                {previewCalc.fulfillmentPct}%
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Status Kebutuhan</p>
              <p className="text-xs font-bold text-[#173B65] dark:text-slate-200 mt-0.5">
                {previewCalc.statusKebutuhan}
              </p>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Keterangan
              </label>
              <span className="text-[10px] text-slate-400">Klik preset atau ketik catatan khusus</span>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {KETERANGAN_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setKeterangan((prev) => {
                      const trimmed = prev.trim();
                      if (!trimmed) return preset;
                      if (trimmed.toLowerCase().includes(preset.toLowerCase())) return prev;
                      return `${trimmed}; ${preset}`;
                    })
                  }
                  className="px-2 py-1 rounded-lg bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-[#0072BC] hover:text-[#0072BC]"
                >
                  + {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Contoh: Terdapat gap kekosongan pegawai / (2B) April 27 / Nota Dinas ke UP..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:border-[#0072BC]"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <ShieldAlert size={13} />
              Perubahan tercatat otomatis di Audit Trail
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                {editing ? 'Simpan Perubahan' : 'Simpan Formasi'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FtkFormationModal;
