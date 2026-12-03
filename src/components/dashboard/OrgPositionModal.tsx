import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  GitFork,
  Layers,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  Employee,
  OrgPositionCategoryItem,
  OrgPositionStatus,
  OrgStructureNodeItem,
  SppdUnitWork,
} from '../../types';
import {
  getDescendantNodeIds,
  getSafeStoredPhotoUrl,
  isEmployeeActiveInOrg,
  resolveEmployeeBidang,
  resolveEmployeeUnit,
} from '../../data/orgUnits';
import { getBidangOptionsByUnit } from '../../data/mutationConstants';
import { cn } from '../../lib/utils';
import { StoredImage } from '../common/StoredFileUI';

interface OrgPositionModalProps {
  open: boolean;
  unitId: SppdUnitWork;
  editingNode: OrgStructureNodeItem | null;
  defaultParentNodeId?: string | null;
  categories: OrgPositionCategoryItem[];
  existingNodes: OrgStructureNodeItem[];
  allEmployees: Employee[];
  onClose: () => void;
  onSave: (node: OrgStructureNodeItem) => void;
}

const OrgPositionModal: React.FC<OrgPositionModalProps> = ({
  open,
  unitId,
  editingNode,
  defaultParentNodeId = null,
  categories,
  existingNodes,
  allEmployees,
  onClose,
  onSave,
}) => {
  const [status, setStatus] = useState<OrgPositionStatus>('Terisi');
  const [employeeId, setEmployeeId] = useState<string>('');
  const [empSearch, setEmpSearch] = useState('');
  const [showAllUnitEmployees, setShowAllUnitEmployees] = useState(false);
  const [allowDuplicateEmployee, setAllowDuplicateEmployee] = useState(false);

  const [positionTitle, setPositionTitle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [nip, setNip] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const [refJabatanResmi, setRefJabatanResmi] = useState<string | null>(null);
  const [refBidangResmi, setRefBidangResmi] = useState<string | null>(null);
  const [refUnitResmi, setRefUnitResmi] = useState<string | null>(null);

  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id || 'cat-staff-pelaksana');
  const [bidang, setBidang] = useState('');
  const [parentNodeId, setParentNodeId] = useState<string>('');
  const [externalCoordinatorLabel, setExternalCoordinatorLabel] = useState('');
  const [sortOrder, setSortOrder] = useState<number>(10);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const activeSimapEmployees = useMemo(
    () => allEmployees.filter(isEmployeeActiveInOrg),
    [allEmployees]
  );

  const selectedEmployee = useMemo(
    () => activeSimapEmployees.find((e) => e.id === employeeId),
    [activeSimapEmployees, employeeId]
  );

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setEmpSearch('');

    if (editingNode) {
      setStatus(editingNode.status);
      setEmployeeId(editingNode.employeeId || '');
      setAllowDuplicateEmployee(Boolean(editingNode.allowDuplicateEmployee));
      setPositionTitle(editingNode.positionTitle);
      setDisplayName(editingNode.displayName);
      setNip(editingNode.nip || '');
      setPhotoUrl(editingNode.photoUrl || null);
      setRefJabatanResmi(editingNode.refJabatanResmi || null);
      setRefBidangResmi(editingNode.refBidangResmi || null);
      setRefUnitResmi(editingNode.refUnitResmi || null);
      setCategoryId(editingNode.categoryId || categories[0]?.id || 'cat-staff-pelaksana');
      setBidang(editingNode.bidang || '');
      setParentNodeId(editingNode.parentNodeId || '');
      setExternalCoordinatorLabel(editingNode.externalCoordinatorLabel || '');
      setSortOrder(editingNode.sortOrder || 10);
      setNotes(editingNode.notes || '');
      setShowAllUnitEmployees(false);
    } else {
      const defaultCat =
        categories.find((c) => c.tierRank === 3) || categories[categories.length - 1] || categories[0];
      const maxOrder = existingNodes.reduce((mx, n) => Math.max(mx, n.sortOrder || 0), 0);
      setStatus('Terisi');
      setEmployeeId('');
      setAllowDuplicateEmployee(false);
      setPositionTitle('');
      setDisplayName('');
      setNip('');
      setPhotoUrl(null);
      setRefJabatanResmi(null);
      setRefBidangResmi(null);
      setRefUnitResmi(null);
      setCategoryId(defaultCat?.id || 'cat-staff-pelaksana');
      setBidang(getBidangOptionsByUnit(unitId)[0] || 'Penempatan Umum');
      setParentNodeId(defaultParentNodeId || '');
      setExternalCoordinatorLabel('');
      setSortOrder(maxOrder + 10);
      setNotes('');
      setShowAllUnitEmployees(false);
    }
  }, [open, editingNode, defaultParentNodeId, categories, existingNodes, unitId]);

  const bidangSuggestions = useMemo(() => {
    const set = new Set<string>(getBidangOptionsByUnit(unitId));
    existingNodes.forEach((n) => {
      if (n.bidang?.trim()) set.add(n.bidang.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [unitId, existingNodes]);

  // Candidate employees matching search & unit filter
  const filteredSimapEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return activeSimapEmployees
      .filter((emp) => {
        if (!showAllUnitEmployees && !q && resolveEmployeeUnit(emp) !== unitId) {
          return false;
        }
        if (!q) return true;
        return (
          emp.fullName.toLowerCase().includes(q) ||
          (emp.nip || '').toLowerCase().includes(q) ||
          (emp.jabatanLengkap || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aInUnit = resolveEmployeeUnit(a) === unitId ? 0 : 1;
        const bInUnit = resolveEmployeeUnit(b) === unitId ? 0 : 1;
        if (aInUnit !== bInUnit) return aInUnit - bInUnit;
        return a.fullName.localeCompare(b.fullName);
      })
      .slice(0, 40);
  }, [activeSimapEmployees, empSearch, showAllUnitEmployees, unitId]);

  // Duplicate check inside current unit nodes (excluding self)
  const duplicateEmployeeNode = useMemo(() => {
    if (!employeeId || status === 'Kosong') return null;
    return (
      existingNodes.find(
        (n) =>
          n.nodeId !== editingNode?.nodeId &&
          n.employeeId === employeeId &&
          n.status !== 'Kosong'
      ) || null
    );
  }, [employeeId, status, existingNodes, editingNode]);

  // Valid supervisor options (exclude self & descendants to prevent cycles)
  const validParentOptions = useMemo(() => {
    const forbidden = new Set<string>();
    if (editingNode) {
      forbidden.add(editingNode.nodeId);
      getDescendantNodeIds(existingNodes, editingNode.nodeId).forEach((id) => forbidden.add(id));
    }
    return existingNodes
      .filter((n) => !forbidden.has(n.nodeId))
      .sort((a, b) => a.tierRank - b.tierRank || a.sortOrder - b.sortOrder);
  }, [existingNodes, editingNode]);

  const handlePickEmployee = (emp: Employee) => {
    setEmployeeId(emp.id || '');
    setDisplayName(emp.fullName);
    setNip(emp.nip || '');
    setPhotoUrl(getSafeStoredPhotoUrl(emp.photoUrl));
    setRefJabatanResmi(emp.jabatanLengkap || null);
    setRefBidangResmi(resolveEmployeeBidang(emp));
    setRefUnitResmi(emp.unitPelaksana || unitId);

    if (!positionTitle.trim()) {
      setPositionTitle(emp.jabatanLengkap || 'Staf Pelaksana');
    }
    if (!bidang.trim() || bidang === 'Penempatan Umum') {
      setBidang(resolveEmployeeBidang(emp));
    }
    setFormError(null);
  };

  const handleClearLinkedEmployee = () => {
    setEmployeeId('');
    setNip('');
    setPhotoUrl(null);
    setRefJabatanResmi(null);
    setRefBidangResmi(null);
    setRefUnitResmi(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!positionTitle.trim()) {
      setFormError('Nama posisi / jabatan wajib diisi.');
      return;
    }

    if (status === 'Terisi' && !displayName.trim()) {
      setFormError('Nama pegawai yang menempati posisi wajib diisi atau pilih dari Data Pegawai.');
      return;
    }

    if (duplicateEmployeeNode && !allowDuplicateEmployee) {
      setFormError(
        `Pegawai ini sudah terdaftar pada posisi "${duplicateEmployeeNode.positionTitle}" di bagan unit ini. Aktifkan opsi penempatan ganda jika memang diperlukan.`
      );
      return;
    }

    const pickedCat =
      categories.find((c) => c.id === categoryId) || categories[0];

    const finalDisplayName =
      status === 'Kosong'
        ? displayName.trim() || 'Posisi Kosong'
        : displayName.trim();

    const node: OrgStructureNodeItem = {
      nodeId:
        editingNode?.nodeId ||
        `pos_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      unitId,
      positionTitle: positionTitle.trim(),
      categoryId: pickedCat?.id || 'cat-staff-pelaksana',
      categoryLabel: pickedCat?.label || 'Staff / Pegawai Pelaksana',
      tierRank: pickedCat?.tierRank ?? 3,
      bidang: bidang.trim() || 'Penempatan Umum',
      status,
      employeeId: status === 'Kosong' ? null : employeeId || null,
      displayName: finalDisplayName,
      nip: status === 'Kosong' ? null : nip.trim() || null,
      photoUrl: status === 'Kosong' ? null : photoUrl || getSafeStoredPhotoUrl(selectedEmployee?.photoUrl),
      refJabatanResmi: status === 'Kosong' ? null : refJabatanResmi,
      refBidangResmi: status === 'Kosong' ? null : refBidangResmi,
      refUnitResmi: status === 'Kosong' ? null : refUnitResmi,
      parentNodeId: parentNodeId || null,
      externalCoordinatorLabel: parentNodeId ? null : externalCoordinatorLabel.trim() || null,
      sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 10,
      allowDuplicateEmployee: Boolean(allowDuplicateEmployee),
      notes: notes.trim() || null,
    };

    onSave(node);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-[#F8FBFD] dark:bg-[#11223B]/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center shrink-0">
              <UserPlus size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                {editingNode ? 'Edit Posisi Pejabat / Staff' : 'Tambah Posisi Baru ke Bagan'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Unit Kerja: {unitId} · Tidak mengubah jabatan resmi pada Data Pegawai
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Status Posisi */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Status Posisi pada Bagan
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['Terisi', 'Kosong', 'Nonaktif'] as OrgPositionStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatus(st);
                    if (st === 'Kosong' && !displayName.trim()) {
                      setDisplayName('Posisi Kosong');
                    }
                  }}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-xs font-bold transition-all',
                    status === st
                      ? st === 'Terisi'
                        ? 'bg-[#0072BC] border-[#0072BC] text-white'
                        : st === 'Kosong'
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-slate-700 border-slate-700 text-white'
                      : 'bg-[#F4F8FB] dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  {st === 'Terisi'
                    ? 'Terisi'
                    : st === 'Kosong'
                    ? 'Kosong (Lowong)'
                    : 'Nonaktif (Sembunyi)'}
                </button>
              ))}
            </div>
          </div>

          {/* Integrasi Data Pegawai SIMAP */}
          {status !== 'Kosong' && (
            <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  <span className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                    Pilih Pegawai dari Database SIMAP (Opsional)
                  </span>
                </div>
                {employeeId && (
                  <button
                    type="button"
                    onClick={handleClearLinkedEmployee}
                    className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline"
                  >
                    Lepas Tautan Pegawai
                  </button>
                )}
              </div>

              {selectedEmployee || employeeId ? (
                <div className="p-3 rounded-xl bg-white dark:bg-[#0E1A2E] border border-[#72C8F1]/60 dark:border-[#0072BC]/60 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0">
                    {selectedEmployee?.photoUrl || photoUrl ? (
                      <StoredImage
                        src={selectedEmployee?.photoUrl || photoUrl || ''}
                        alt={displayName}
                        className="w-full h-full object-cover"
                        fallback={displayName?.[0]?.toUpperCase() || 'P'}
                      />
                    ) : (
                      displayName?.[0]?.toUpperCase() || 'P'
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                        {selectedEmployee?.fullName || displayName}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      NIP {selectedEmployee?.nip || nip || '-'} · Jabatan Resmi: {refJabatanResmi || selectedEmployee?.jabatanLengkap || '-'}
                    </p>
                    <p className="text-[10px] text-[#0072BC] dark:text-[#72C8F1] truncate">
                      Referensi Resmi: {refBidangResmi || '-'} · {refUnitResmi || unitId}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={empSearch}
                      onChange={(e) => setEmpSearch(e.target.value)}
                      placeholder="Cari nama pegawai atau NIP untuk auto-isi..."
                      className="w-full pl-9 pr-3 py-2 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllUnitEmployees((p) => !p)}
                    className={cn(
                      'px-3 py-2 rounded-xl border text-[11px] font-bold transition-colors whitespace-nowrap shrink-0',
                      showAllUnitEmployees
                        ? 'bg-[#0072BC] border-[#0072BC] text-white'
                        : 'bg-white dark:bg-[#0E1A2E] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {showAllUnitEmployees ? 'Semua Unit Aktif' : `Khusus ${unitId}`}
                  </button>
                </div>

                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#0E1A2E] divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSimapEmployees.length > 0 ? (
                    filteredSimapEmployees.map((emp) => {
                      const empUnit = resolveEmployeeUnit(emp);
                      const isSelected = emp.id === employeeId;
                      return (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => handlePickEmployee(emp)}
                          className={cn(
                            'w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20 transition-colors',
                            isSelected && 'bg-[#EAF6FC] dark:bg-[#0072BC]/25'
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate">
                              {emp.fullName}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              NIP {emp.nip} · {emp.jabatanLengkap}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1] shrink-0">
                            {empUnit === unitId ? 'Unit Ini' : empUnit}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="p-3 text-center text-[11px] text-slate-400">
                      Tidak ada pegawai cocok. Anda tetap dapat mengisi nama secara manual di bawah.
                    </p>
                  )}
                </div>
              </div>

              {duplicateEmployeeNode && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/70 space-y-2">
                  <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle size={13} className="shrink-0" />
                    Pegawai sudah ditempatkan pada posisi "{duplicateEmployeeNode.positionTitle}" di unit ini.
                  </p>
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-amber-900 dark:text-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowDuplicateEmployee}
                      onChange={(e) => setAllowDuplicateEmployee(e.target.checked)}
                      className="rounded border-amber-400 text-[#0072BC] focus:ring-[#0072BC]"
                    />
                    Izinkan penempatan ganda pada bagan ini (kebutuhan khusus / Plt.)
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Field Posisi & Tampilan Bagan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200 flex items-center gap-1.5">
                <Briefcase size={13} className="text-[#0072BC]" />
                Nama Posisi / Jabatan Tampilan *
              </label>
              <input
                type="text"
                required
                value={positionTitle}
                onChange={(e) => setPositionTitle(e.target.value)}
                placeholder="Contoh: Assistant Manager Operasi"
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                {status === 'Kosong' ? 'Label Posisi Kosong' : 'Nama Pejabat / Staff Tampilan *'}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={status === 'Kosong' ? 'Posisi Kosong' : 'Nama lengkap yang ditampilkan...'}
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                NIP (Otomatis / Opsional)
              </label>
              <input
                type="text"
                value={nip}
                disabled={status === 'Kosong'}
                onChange={(e) => setNip(e.target.value)}
                placeholder="Nomor Induk Pegawai"
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC] disabled:opacity-50"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200 flex items-center gap-1.5">
                <Layers size={13} className="text-[#0072BC]" />
                Kategori Jabatan
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id} className="dark:bg-slate-900">
                    {cat.label} (Level {cat.tierRank + 1})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                Bidang / Bagian
              </label>
              <input
                type="text"
                list="org-bidang-suggestions"
                value={bidang}
                onChange={(e) => setBidang(e.target.value)}
                placeholder="Contoh: Bidang Operasi"
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
              <datalist id="org-bidang-suggestions">
                {bidangSuggestions.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200 flex items-center gap-1.5">
                <GitFork size={13} className="text-[#0072BC]" />
                Atasan Langsung dalam Bagan
              </label>
              <select
                value={parentNodeId}
                onChange={(e) => setParentNodeId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                <option value="" className="dark:bg-slate-900">
                  Pimpinan Puncak / Root Unit
                </option>
                {validParentOptions.map((n) => (
                  <option key={n.nodeId} value={n.nodeId} className="dark:bg-slate-900">
                    {n.displayName} — {n.positionTitle}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                Urutan Tampilan
              </label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            {!parentNodeId && (
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-bold text-[#173B65] dark:text-slate-200 flex items-center gap-1.5">
                  <UserCheck size={13} className="text-[#0072BC]" />
                  Garis Koordinasi Lintas Unit / Eksternal (Opsional)
                </label>
                <input
                  type="text"
                  value={externalCoordinatorLabel}
                  onChange={(e) => setExternalCoordinatorLabel(e.target.value)}
                  placeholder="Contoh: Manager UP Kapuas atau Kantor Induk"
                  className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>
            )}

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                Catatan Penempatan / Keterangan (Opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Plt. Pejabat, Tugas Tambahan, atau Keterangan Struktur"
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors"
            >
              {editingNode ? 'Terapkan ke Draf Bagan' : 'Tambahkan ke Draf Bagan'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default OrgPositionModal;
