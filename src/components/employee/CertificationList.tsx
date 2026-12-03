import React, { useMemo, useState } from 'react';
import {
  Award,
  Search,
  Calendar,
  User,
  Building2,
  FileText,
  CheckCircle2,
  XCircle,
  Clock,
  LayoutGrid,
  Table as TableIcon,
  Filter,
  BellRing,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Plus,
  X,
  Upload,
  Loader2,
  AlertCircle,
  Trash2,
  Edit3,
} from 'lucide-react';
import { useEmployees } from '../../hooks/useEmployees';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { format, parseISO } from 'date-fns';
import {
  PageHeader,
  MetricCard,
  EmptyState,
  TableSkeleton,
  CardGridSkeleton,
  ConfirmDialog,
} from '../common/DashboardUI';
import {
  CertificationStatusType,
  EvaluatedCertification,
  evaluateCertificationStatus,
  extractEvaluatedCertifications,
} from '../../lib/certificationStatus';
import { StoredFileLink } from '../common/StoredFileUI';
import {
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
  formatFileSize,
  uploadFileSmart,
} from '../../lib/fileStorage';
import { ATK_UNIT_OPTIONS } from '../../data/atkConstants';
import { Certification } from '../../types';

const CertificationList: React.FC = () => {
  const { employees, loading, updateEmployee } = useEmployees();
  const { profile } = useAuth();
  const canManage = profile?.role === 'admin' || profile?.role === 'super_admin';

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'warning' | 'expired'>('all');
  const [filterCertType, setFilterCertType] = useState('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [reminderExpanded, setReminderExpanded] = useState(true);

  // Input / Edit Data Sertifikasi Modal State
  const [isInputModalOpen, setIsInputModalOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<EvaluatedCertification | null>(null);
  const [holderSearch, setHolderSearch] = useState('');
  const [formNamaSertifikasi, setFormNamaSertifikasi] = useState('');
  const [formEmployeeId, setFormEmployeeId] = useState('');
  const [formUnit, setFormUnit] = useState('');
  const [formPelaksanaan, setFormPelaksanaan] = useState('');
  const [formMasaBerlaku, setFormMasaBerlaku] = useState('');
  const [formFile, setFormFile] = useState<File | null>(null);
  const [existingCertUrl, setExistingCertUrl] = useState<string | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastSuccess, setToastSuccess] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<EvaluatedCertification | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const sortedEmployees = useMemo(
    () =>
      [...employees]
        .filter((emp) => Boolean(emp.id))
        .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || '')),
    [employees]
  );

  const filteredHolderEmployees = useMemo(() => {
    const q = holderSearch.trim().toLowerCase();
    if (!q) return sortedEmployees;
    return sortedEmployees.filter(
      (emp) =>
        (emp.fullName || '').toLowerCase().includes(q) ||
        (emp.nip || '').toLowerCase().includes(q) ||
        (emp.unitPelaksana || '').toLowerCase().includes(q)
    );
  }, [sortedEmployees, holderSearch]);

  const unitOptions = useMemo(() => {
    const set = new Set<string>(ATK_UNIT_OPTIONS);
    employees.forEach((emp) => {
      if (emp.unitPelaksana?.trim()) {
        set.add(emp.unitPelaksana.trim());
      }
    });
    return Array.from(set);
  }, [employees]);

  const selectedHolder = useMemo(
    () => sortedEmployees.find((emp) => emp.id === formEmployeeId),
    [sortedEmployees, formEmployeeId]
  );

  const autoStatusPreview = useMemo(() => {
    if (!formMasaBerlaku) return null;
    return evaluateCertificationStatus(formMasaBerlaku);
  }, [formMasaBerlaku]);

  const resetInputForm = () => {
    setEditingCert(null);
    setHolderSearch('');
    setFormNamaSertifikasi('');
    setFormEmployeeId('');
    setFormUnit('');
    setFormPelaksanaan('');
    setFormMasaBerlaku('');
    setFormFile(null);
    setExistingCertUrl(null);
    setRemoveExistingFile(false);
    setUploadProgressPct(null);
    setFormError(null);
  };

  const openInputModal = () => {
    resetInputForm();
    setIsInputModalOpen(true);
  };

  const openEditModal = (cert: EvaluatedCertification) => {
    resetInputForm();
    setEditingCert(cert);
    setFormNamaSertifikasi(cert.namaSertifikasi || '');
    setFormEmployeeId(cert.employeeId || '');
    setFormUnit(cert.unit || '');
    setFormPelaksanaan(cert.tanggalPelaksanaan || '');
    setFormMasaBerlaku(cert.masaBerlaku || '');
    setExistingCertUrl(cert.certificateUrl || null);
    setRemoveExistingFile(false);
    setIsInputModalOpen(true);
  };

  const handleSelectHolder = (empId: string) => {
    setFormEmployeeId(empId);
    const emp = sortedEmployees.find((e) => e.id === empId);
    if (emp?.unitPelaksana) {
      setFormUnit(emp.unitPelaksana);
    } else {
      setFormUnit('');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    if (!picked) {
      setFormFile(null);
      return;
    }
    if (picked.size > MAX_UPLOAD_SIZE_BYTES) {
      setFormError(
        `Ukuran berkas (${formatFileSize(picked.size)}) melebihi batas maksimal ${MAX_UPLOAD_SIZE_MB} MB.`
      );
      e.target.value = '';
      return;
    }
    setFormError(null);
    setFormFile(picked);
  };

  const isMatchingCertItem = (
    c: Certification,
    idx: number,
    target: EvaluatedCertification
  ): boolean => {
    if (target.rawCertId) {
      return c.id === target.rawCertId;
    }
    return (
      idx === target.certIndex &&
      c.namaSertifikasi === target.namaSertifikasi &&
      c.masaBerlaku === target.masaBerlaku
    );
  };

  const handleSaveCertification = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nama = formNamaSertifikasi.trim();
    if (!nama) {
      setFormError('Nama Sertifikasi wajib diisi.');
      return;
    }
    if (!selectedHolder || !selectedHolder.id) {
      setFormError('Pemegang Sertifikat wajib dipilih dari Data Pegawai.');
      return;
    }
    const unitValue = formUnit.trim() || selectedHolder.unitPelaksana || '';
    if (!unitValue) {
      setFormError('Unit wajib dipilih.');
      return;
    }
    if (!formPelaksanaan) {
      setFormError('Tanggal Pelaksanaan wajib diisi.');
      return;
    }
    if (!formMasaBerlaku) {
      setFormError('Tanggal Masa Berlaku wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      let certificateUrl: string | null = removeExistingFile ? null : existingCertUrl || null;
      if (formFile) {
        setUploadProgressPct(0);
        certificateUrl = await uploadFileSmart({
          file: formFile,
          fileName: formFile.name,
          storagePath: `employees/${selectedHolder.id}/certifications/${Date.now()}_${formFile.name}`,
          category: 'certification_cert',
          label: nama,
          onProgress: (pct) => setUploadProgressPct(pct),
        });
      }

      const sanitizeCertList = (list?: Certification[]): Certification[] =>
        Array.isArray(list)
          ? list.map((c) => ({
              ...c,
              certificateUrl: c.certificateUrl || null,
            }))
          : [];

      if (editingCert) {
        const updatedCert: Certification = {
          id:
            editingCert.rawCertId ||
            `cert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          employeeId: selectedHolder.id,
          namaSertifikasi: nama,
          unit: unitValue,
          tanggalPelaksanaan: formPelaksanaan,
          masaBerlaku: formMasaBerlaku,
          certificateUrl,
        };

        if (editingCert.employeeId === selectedHolder.id) {
          const existingCerts = sanitizeCertList(selectedHolder.certifications);
          let matched = false;
          const nextCerts = existingCerts.map((c, idx) => {
            if (!matched && isMatchingCertItem(c, idx, editingCert)) {
              matched = true;
              return updatedCert;
            }
            return c;
          });
          if (!matched) {
            nextCerts.push(updatedCert);
          }
          await updateEmployee(selectedHolder.id, {
            certifications: nextCerts,
          });
        } else {
          const oldHolder = employees.find((emp) => emp.id === editingCert.employeeId);
          if (oldHolder?.id) {
            const oldCerts = sanitizeCertList(oldHolder.certifications).filter(
              (c, idx) => !isMatchingCertItem(c, idx, editingCert)
            );
            await updateEmployee(oldHolder.id, {
              certifications: oldCerts,
            });
          }
          const newHolderCerts = sanitizeCertList(selectedHolder.certifications);
          await updateEmployee(selectedHolder.id, {
            certifications: [...newHolderCerts, updatedCert],
          });
        }

        setIsInputModalOpen(false);
        resetInputForm();
        setToastSuccess(
          `Sertifikasi "${nama}" untuk ${selectedHolder.fullName} berhasil diperbarui.`
        );
        setTimeout(() => setToastSuccess(null), 5000);
      } else {
        const existingCerts = sanitizeCertList(selectedHolder.certifications);
        const newCert: Certification = {
          id: `cert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          employeeId: selectedHolder.id,
          namaSertifikasi: nama,
          unit: unitValue,
          tanggalPelaksanaan: formPelaksanaan,
          masaBerlaku: formMasaBerlaku,
          certificateUrl,
        };

        await updateEmployee(selectedHolder.id, {
          certifications: [...existingCerts, newCert],
        });

        setIsInputModalOpen(false);
        resetInputForm();
        setToastSuccess(
          `Sertifikasi "${nama}" untuk ${selectedHolder.fullName} berhasil disimpan.`
        );
        setTimeout(() => setToastSuccess(null), 5000);
      }
    } catch (err) {
      console.error('Error saving certification:', err);
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data sertifikasi. Pastikan koneksi stabil dan Anda memiliki akses Admin.'
      );
    } finally {
      setIsSubmitting(false);
      setUploadProgressPct(null);
    }
  };

  const handleDeleteCertification = async () => {
    if (!deleteTarget) return;
    const holder = employees.find((emp) => emp.id === deleteTarget.employeeId);
    if (!holder?.id) {
      setDeleteTarget(null);
      return;
    }

    setIsDeleting(true);
    setToastError(null);
    try {
      const existingCerts = Array.isArray(holder.certifications)
        ? holder.certifications.map((c) => ({
            ...c,
            certificateUrl: c.certificateUrl || null,
          }))
        : [];

      let removed = false;
      const nextCerts = existingCerts.filter((c, idx) => {
        if (!removed && isMatchingCertItem(c, idx, deleteTarget)) {
          removed = true;
          return false;
        }
        return true;
      });

      await updateEmployee(holder.id, {
        certifications: nextCerts,
      });

      setToastSuccess(
        `Sertifikasi "${deleteTarget.namaSertifikasi}" milik ${deleteTarget.employeeName} berhasil dihapus.`
      );
      setTimeout(() => setToastSuccess(null), 5000);
      setDeleteTarget(null);
    } catch (err) {
      console.error('Error deleting certification:', err);
      setToastError(
        err instanceof Error
          ? err.message
          : 'Gagal menghapus data sertifikasi. Pastikan Anda memiliki akses Admin.'
      );
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const allCertifications = useMemo(
    () => extractEvaluatedCertifications(employees),
    [employees]
  );

  const certTypes = useMemo(() => {
    const set = new Set<string>();
    allCertifications.forEach((c) => c.namaSertifikasi && set.add(c.namaSertifikasi));
    return Array.from(set).sort();
  }, [allCertifications]);

  const expiringWithin30Days = useMemo(
    () => allCertifications.filter((c) => c.statusType === 'warning'),
    [allCertifications]
  );

  const summary = useMemo(() => {
    return {
      total: allCertifications.length,
      active: allCertifications.filter((c) => c.statusType === 'active').length,
      warning: expiringWithin30Days.length,
      expired: allCertifications.filter((c) => c.statusType === 'expired').length,
    };
  }, [allCertifications, expiringWithin30Days.length]);

  const filteredCerts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allCertifications.filter((cert) => {
      const matchesSearch =
        !q ||
        cert.namaSertifikasi.toLowerCase().includes(q) ||
        cert.employeeName.toLowerCase().includes(q) ||
        cert.employeeNip.toLowerCase().includes(q) ||
        cert.unit.toLowerCase().includes(q);
      const matchesStatus = filterStatus === 'all' || cert.statusType === filterStatus;
      const matchesType = filterCertType === 'ALL' || cert.namaSertifikasi === filterCertType;
      return matchesSearch && matchesStatus && matchesType;
    });
  }, [allCertifications, searchTerm, filterStatus, filterCertType]);

  const formatCountdownText = (daysLeft: number | null) => {
    if (daysLeft === null) return '';
    if (daysLeft === 0) return 'Berakhir Hari Ini';
    return `${daysLeft} hari lagi`;
  };

  const renderStatusIndicator = (
    statusType: CertificationStatusType,
    daysLeft: number | null
  ) => {
    if (statusType === 'warning') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-600 text-white text-[11px] font-bold shadow-xs">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
          <BellRing size={12} className="shrink-0" />
          <span>
            {daysLeft === 0
              ? 'Hari Ini Kedaluwarsa'
              : `≤ 30 Hari · H-${daysLeft ?? 0}`}
          </span>
        </span>
      );
    }

    if (statusType === 'expired') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-300/80 dark:border-rose-800/80 text-[11px] font-bold">
          <XCircle size={13} className="shrink-0" />
          Kedaluwarsa{daysLeft !== null ? ` (Lewat ${Math.abs(daysLeft)}h)` : ''}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
        <CheckCircle2 size={13} className="shrink-0" />
        Aktif
      </span>
    );
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Data Sertifikasi Kompetensi"
        subtitle="Pemantauan masa berlaku dan pengingat otomatis sertifikat keahlian pegawai PLN Nusantara Power UP Kapuas"
        icon={Award}
        badge={`${filteredCerts.length} Sertifikat`}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {summary.warning > 0 && (
              <button
                type="button"
                onClick={() =>
                  setFilterStatus((prev) => (prev === 'warning' ? 'all' : 'warning'))
                }
                className={cn(
                  'inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all shadow-xs',
                  filterStatus === 'warning'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-950'
                )}
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={cn(
                      'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
                      filterStatus === 'warning' ? 'bg-white' : 'bg-red-500'
                    )}
                  />
                  <span
                    className={cn(
                      'relative inline-flex rounded-full h-2 w-2',
                      filterStatus === 'warning' ? 'bg-white' : 'bg-red-600'
                    )}
                  />
                </span>
                <BellRing size={14} />
                <span>{summary.warning} Pengingat ≤ 30 Hari</span>
              </button>
            )}

            <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors',
                  viewMode === 'table'
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#173B65]'
                )}
              >
                <TableIcon size={14} />
                Tabel
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors',
                  viewMode === 'grid'
                    ? 'bg-[#0072BC] text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#173B65]'
                )}
              >
                <LayoutGrid size={14} />
                Kartu
              </button>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={openInputModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#005E9D] text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Plus size={15} />
                Input Data Sertifikasi
              </button>
            )}
          </div>
        }
      />

      {toastSuccess && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold shadow-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{toastSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastSuccess(null)}
            className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
            aria-label="Tutup notifikasi"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {toastError && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold shadow-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={16} className="text-red-600 dark:text-red-400 shrink-0" />
            <span>{toastError}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastError(null)}
            className="p-1 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/60"
            aria-label="Tutup pesan error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Automatic 30-Day Expiry Reminder Notification Banner */}
      {!loading && expiringWithin30Days.length > 0 && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/70 bg-gradient-to-r from-red-50 via-red-50/60 to-white dark:from-red-950/50 dark:via-red-950/30 dark:to-[#0E1A2E] shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-sm relative">
                <BellRing size={19} />
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-800 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-white dark:border-[#0E1A2E]">
                  {expiringWithin30Days.length}
                </span>
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    <AlertTriangle size={11} />
                    Pengingat Otomatis
                  </span>
                  <h3 className="text-sm font-extrabold text-red-900 dark:text-red-200">
                    {expiringWithin30Days.length} Sertifikat Akan Kedaluwarsa dalam 30 Hari ke Depan
                  </h3>
                </div>
                <p className="text-xs text-red-700/90 dark:text-red-300/85 leading-relaxed">
                  Segera jadwalkan perpanjangan atau resertifikasi sebelum masa berlaku habis untuk menjaga kepatuhan kompetensi pegawai.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setFilterStatus((prev) => (prev === 'warning' ? 'all' : 'warning'))
                }
                className={cn(
                  'px-3.5 py-2 rounded-xl text-xs font-bold transition-colors',
                  filterStatus === 'warning'
                    ? 'bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700 hover:bg-red-50'
                    : 'bg-red-600 text-white hover:bg-red-700 shadow-xs'
                )}
              >
                {filterStatus === 'warning'
                  ? 'Tampilkan Semua Sertifikat'
                  : 'Filter Sertifikat ≤ 30 Hari'}
              </button>
              <button
                type="button"
                onClick={() => setReminderExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-red-200 dark:border-red-800/80 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-white transition-colors"
                aria-expanded={reminderExpanded}
              >
                <span>{reminderExpanded ? 'Ringkas' : 'Lihat Daftar'}</span>
                {reminderExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          {reminderExpanded && (
            <div className="px-4 sm:px-5 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 border-t border-red-200/70 dark:border-red-900/40 bg-white/60 dark:bg-[#0B172A]/40">
              {expiringWithin30Days.slice(0, 4).map((cert) => (
                <button
                  key={cert.id}
                  type="button"
                  onClick={() => {
                    setFilterStatus('warning');
                    setSearchTerm(cert.employeeName);
                  }}
                  className="text-left p-3 rounded-xl bg-white dark:bg-[#0E1A2E] border border-red-200/90 dark:border-red-900/70 hover:border-red-500 transition-all group"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-[10px] font-extrabold">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                      {cert.daysLeft === 0 ? 'Hari Ini' : `H-${cert.daysLeft}`}
                    </span>
                    <span className="text-[10px] font-semibold text-red-600 dark:text-red-400 tabular-nums">
                      {cert.masaBerlaku ? format(parseISO(cert.masaBerlaku), 'dd MMM yyyy') : '-'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-red-600 transition-colors">
                    {cert.namaSertifikasi}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {cert.employeeName} · {cert.unit}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Sertifikasi"
          value={summary.total}
          subtitle="Seluruh sertifikat tercatat"
          icon={Award}
          accent="blue"
          onClick={() => setFilterStatus('all')}
        />
        <MetricCard
          title="Sertifikat Aktif"
          value={summary.active}
          subtitle="Masa berlaku > 30 hari"
          icon={CheckCircle2}
          accent="emerald"
          onClick={() => setFilterStatus('active')}
        />
        <MetricCard
          title="Akan Kedaluwarsa"
          value={summary.warning}
          subtitle="Pengingat aktif ≤ 30 hari"
          trend={summary.warning > 0 ? 'Alert Merah' : undefined}
          icon={BellRing}
          accent={summary.warning > 0 ? 'red' : 'yellow'}
          onClick={() => setFilterStatus('warning')}
        />
        <MetricCard
          title="Sudah Kedaluwarsa"
          value={summary.expired}
          subtitle="Melewati masa berlaku"
          icon={XCircle}
          accent="red"
          onClick={() => setFilterStatus('expired')}
        />
      </div>

      <div className="corporate-card overflow-hidden">
        {/* Search & Filter Toolbar */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800/80 bg-[#F8FBFD] dark:bg-[#11223B]/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari sertifikasi, nama pegawai, NIP..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#0E1A2E] rounded-xl border border-slate-200 dark:border-slate-700">
              <Filter size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <select
                value={filterCertType}
                onChange={(e) => setFilterCertType(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none max-w-[200px]"
              >
                <option value="ALL" className="dark:bg-slate-900">Semua Jenis Sertifikasi</option>
                {certTypes.map((type) => (
                  <option key={type} value={type} className="dark:bg-slate-900">
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap bg-white dark:bg-[#0E1A2E] p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            {[
              { id: 'all', label: 'Semua', count: null },
              { id: 'active', label: 'Aktif', count: null },
              { id: 'warning', label: 'Akan Kedaluwarsa (≤30h)', count: summary.warning },
              { id: 'expired', label: 'Kedaluwarsa', count: summary.expired > 0 ? summary.expired : null },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setFilterStatus(st.id as 'all' | 'active' | 'warning' | 'expired')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                  filterStatus === st.id
                    ? st.id === 'warning'
                      ? 'bg-red-600 text-white'
                      : 'bg-[#0072BC] text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#173B65] dark:hover:text-slate-200'
                )}
              >
                <span>{st.label}</span>
                {st.count !== null && st.count > 0 && (
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none',
                      filterStatus === st.id
                        ? 'bg-white/25 text-white'
                        : st.id === 'warning'
                        ? 'bg-red-600 text-white'
                        : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                    )}
                  >
                    {st.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          viewMode === 'table' ? (
            <TableSkeleton rows={6} cols={canManage ? 8 : 7} />
          ) : (
            <div className="p-6">
              <CardGridSkeleton count={6} />
            </div>
          )
        ) : filteredCerts.length === 0 ? (
          <EmptyState
            icon={Award}
            title="Tidak ada data sertifikasi ditemukan"
            description="Coba ubah filter status masa berlaku atau kata kunci pencarian nama pegawai/sertifikasi."
          />
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] border-b border-slate-100 dark:border-slate-800">
                <tr className="text-[11px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                  <th className="px-5 py-3.5">Nama Sertifikasi</th>
                  <th className="px-5 py-3.5">Pemegang Sertifikat</th>
                  <th className="px-5 py-3.5">Unit</th>
                  <th className="px-5 py-3.5">Pelaksanaan</th>
                  <th className="px-5 py-3.5">Masa Berlaku</th>
                  <th className="px-5 py-3.5">Status &amp; Pengingat</th>
                  <th className="px-5 py-3.5 text-right">Berkas</th>
                  {canManage && <th className="px-5 py-3.5 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredCerts.map((cert) => {
                  const isExpiringSoon = cert.statusType === 'warning';
                  const isExpired = cert.statusType === 'expired';
                  return (
                    <tr
                      key={cert.id}
                      className={cn(
                        'transition-colors',
                        isExpiringSoon
                          ? 'bg-red-50/60 dark:bg-red-950/25 hover:bg-red-50 dark:hover:bg-red-950/40 border-l-4 border-l-red-500'
                          : isExpired
                          ? 'bg-rose-50/30 dark:bg-rose-950/10 hover:bg-rose-50/60 dark:hover:bg-rose-950/25 border-l-4 border-l-rose-400/70'
                          : 'hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10'
                      )}
                    >
                      <td className="px-5 py-3.5 font-bold text-[#173B65] dark:text-slate-100">
                        <div className="flex items-center gap-2">
                          {isExpiringSoon && (
                            <span
                              className="w-2 h-2 rounded-full bg-red-600 shrink-0"
                              title="Akan kedaluwarsa dalam 30 hari ke depan"
                            />
                          )}
                          <span>{cert.namaSertifikasi}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#173B65] dark:text-slate-200">{cert.employeeName}</p>
                        <p className="text-[11px] font-mono text-slate-400">{cert.employeeNip}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 font-medium">
                        {cert.unit}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400 tabular-nums">
                        {cert.tanggalPelaksanaan ? format(parseISO(cert.tanggalPelaksanaan), 'dd MMM yyyy') : '-'}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums">
                        <p
                          className={cn(
                            'font-bold',
                            isExpiringSoon
                              ? 'text-red-600 dark:text-red-400'
                              : isExpired
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-[#173B65] dark:text-slate-200'
                          )}
                        >
                          {cert.masaBerlaku ? format(parseISO(cert.masaBerlaku), 'dd MMM yyyy') : '-'}
                        </p>
                        {isExpiringSoon && cert.daysLeft !== null && (
                          <p className="text-[10px] font-bold text-red-500 dark:text-red-400 mt-0.5">
                            {formatCountdownText(cert.daysLeft)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        {renderStatusIndicator(cert.statusType, cert.daysLeft)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {cert.certificateUrl ? (
                          <StoredFileLink
                            url={cert.certificateUrl}
                            fileName={cert.namaSertifikasi}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] font-bold text-[11px] hover:bg-[#0072BC] hover:text-white transition-colors"
                          >
                            <FileText size={13} />
                            Lihat
                          </StoredFileLink>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600">-</span>
                        )}
                      </td>
                      {canManage && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(cert)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#0072BC] hover:text-white font-bold text-[11px] transition-colors"
                              title={`Edit sertifikasi ${cert.namaSertifikasi}`}
                              aria-label={`Edit sertifikasi ${cert.namaSertifikasi}`}
                            >
                              <Edit3 size={13} />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(cert)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white font-bold text-[11px] transition-colors"
                              title={`Hapus sertifikasi ${cert.namaSertifikasi}`}
                              aria-label={`Hapus sertifikasi ${cert.namaSertifikasi}`}
                            >
                              <Trash2 size={13} />
                              Hapus
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCerts.map((cert) => {
              const isExpiringSoon = cert.statusType === 'warning';
              const isExpired = cert.statusType === 'expired';
              return (
                <div
                  key={cert.id}
                  className={cn(
                    'p-5 rounded-2xl border space-y-4 transition-colors relative overflow-hidden',
                    isExpiringSoon
                      ? 'bg-red-50/60 dark:bg-red-950/25 border-red-300 dark:border-red-800/80 hover:border-red-500'
                      : isExpired
                      ? 'bg-rose-50/35 dark:bg-rose-950/15 border-rose-200 dark:border-rose-900/60 hover:border-rose-400'
                      : 'bg-[#F8FBFD] dark:bg-[#0B172A] border-slate-200/80 dark:border-slate-800 hover:border-[#0072BC]/50'
                  )}
                >
                  {isExpiringSoon && (
                    <div className="absolute top-0 inset-x-0 h-1 bg-red-500" />
                  )}

                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={cn(
                        'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                        isExpiringSoon
                          ? 'bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400'
                          : isExpired
                          ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-400'
                          : 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]'
                      )}
                    >
                      {isExpiringSoon ? <BellRing size={19} /> : <Award size={20} />}
                    </div>
                    {renderStatusIndicator(cert.statusType, cert.daysLeft)}
                  </div>

                  <div>
                    <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100 line-clamp-1">
                      {cert.namaSertifikasi}
                    </h4>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-1">
                      <User size={12} />
                      {cert.employeeName} · {cert.employeeNip}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Pelaksanaan</p>
                      <p className="font-semibold text-[#173B65] dark:text-slate-200 flex items-center gap-1 mt-0.5 tabular-nums">
                        <Calendar size={11} className="text-slate-400" />
                        {cert.tanggalPelaksanaan ? format(parseISO(cert.tanggalPelaksanaan), 'dd MMM yyyy') : '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Berlaku s/d</p>
                      <p
                        className={cn(
                          'font-bold flex items-center gap-1 mt-0.5 tabular-nums',
                          isExpiringSoon
                            ? 'text-red-600 dark:text-red-400'
                            : isExpired
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-[#173B65] dark:text-slate-200'
                        )}
                      >
                        <Clock
                          size={11}
                          className={cn(isExpiringSoon ? 'text-red-500' : 'text-slate-400')}
                        />
                        {cert.masaBerlaku ? format(parseISO(cert.masaBerlaku), 'dd MMM yyyy') : '-'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                      <Building2 size={12} />
                      {cert.unit}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {cert.certificateUrl && (
                        <StoredFileLink
                          url={cert.certificateUrl}
                          fileName={cert.namaSertifikasi}
                          className="p-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#0072BC] hover:text-white transition-colors"
                          title="Buka Sertifikat"
                        >
                          <FileText size={14} />
                        </StoredFileLink>
                      )}
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(cert)}
                            className="p-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#0072BC] hover:text-white transition-colors"
                            title="Edit Sertifikasi"
                            aria-label={`Edit sertifikasi ${cert.namaSertifikasi}`}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cert)}
                            className="p-2 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-colors"
                            title="Hapus Sertifikasi"
                            aria-label={`Hapus sertifikasi ${cert.namaSertifikasi}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Input Data Sertifikasi */}
      {isInputModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            if (!isSubmitting) setIsInputModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Corporate PLN Accent */}
            <div className="bg-gradient-to-r from-[#173B65] to-[#0072BC] border-b-4 border-[#F9D423] px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-[#F9D423] shrink-0">
                  <Award size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">
                    {editingCert
                      ? 'Edit Data Sertifikasi Kompetensi'
                      : 'Input Data Sertifikasi Kompetensi'}
                  </h3>
                  <p className="text-xs text-sky-100/90 truncate">
                    {editingCert
                      ? 'Perbarui data sertifikat, masa berlaku, atau berkas lampiran pegawai'
                      : 'Tambahkan sertifikat keahlian pegawai dengan pemantauan masa berlaku otomatis'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsInputModalOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors disabled:opacity-50"
                aria-label="Tutup modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCertification} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* 1. Nama Sertifikasi */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Nama Sertifikasi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formNamaSertifikasi}
                  onChange={(e) => setFormNamaSertifikasi(e.target.value)}
                  placeholder="Contoh: Sertifikat Kompetensi K3 Listrik / Ahli K3 Umum"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-[#173B65] dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-[#0072BC] focus:bg-white dark:focus:bg-[#0E1A2E] outline-none"
                />
              </div>

              {/* 2. Pemegang Sertifikat & 3. Unit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Pemegang Sertifikat <span className="text-red-500">*</span>
                  </label>
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={holderSearch}
                        onChange={(e) => setHolderSearch(e.target.value)}
                        placeholder="Filter nama atau NIP pegawai..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-[#0072BC] outline-none"
                      />
                    </div>
                    <select
                      required
                      value={formEmployeeId}
                      onChange={(e) => handleSelectHolder(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] focus:bg-white dark:focus:bg-[#0E1A2E] outline-none"
                    >
                      <option value="" className="dark:bg-slate-900">
                        -- Pilih Pemegang Sertifikat ({filteredHolderEmployees.length}) --
                      </option>
                      {filteredHolderEmployees.map((emp) => (
                        <option key={emp.id} value={emp.id} className="dark:bg-slate-900">
                          {emp.fullName} — {emp.nip}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Unit <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] focus:bg-white dark:focus:bg-[#0E1A2E] outline-none"
                  >
                    <option value="" className="dark:bg-slate-900">
                      -- Otomatis terisi saat pilih pegawai --
                    </option>
                    {unitOptions.map((u) => (
                      <option key={u} value={u} className="dark:bg-slate-900">
                        {u}
                      </option>
                    ))}
                  </select>
                  {selectedHolder && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Unit pegawai terdaftar: <span className="font-bold text-[#0072BC] dark:text-[#72C8F1]">{selectedHolder.unitPelaksana}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* 4. Pelaksanaan & 5. Masa Berlaku */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Pelaksanaan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formPelaksanaan}
                    onChange={(e) => setFormPelaksanaan(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] focus:bg-white dark:focus:bg-[#0E1A2E] outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Masa Berlaku <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formMasaBerlaku}
                    onChange={(e) => setFormMasaBerlaku(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] focus:bg-white dark:focus:bg-[#0E1A2E] outline-none"
                  />
                  {formPelaksanaan && formMasaBerlaku && formMasaBerlaku < formPelaksanaan && (
                    <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      Catatan: Tanggal Masa Berlaku lebih awal dari tanggal Pelaksanaan.
                    </p>
                  )}
                </div>
              </div>

              {/* 6. Status & Pengingat (Auto) */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Status &amp; Pengingat (Auto)
                </label>
                <div
                  className={cn(
                    'p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5',
                    !autoStatusPreview
                      ? 'bg-[#F8FBFD] dark:bg-[#0B172A] border-slate-200 dark:border-slate-800'
                      : autoStatusPreview.statusType === 'warning'
                      ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800'
                      : autoStatusPreview.statusType === 'expired'
                      ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                      : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  )}
                >
                  {autoStatusPreview ? (
                    <>
                      <div className="flex items-center gap-2.5">
                        {renderStatusIndicator(
                          autoStatusPreview.statusType,
                          autoStatusPreview.daysLeft
                        )}
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {autoStatusPreview.statusType === 'active' &&
                            autoStatusPreview.daysLeft !== null &&
                            `Sisa ${autoStatusPreview.daysLeft} hari — Pengingat otomatis aktif saat H-30`}
                          {autoStatusPreview.statusType === 'warning' &&
                            'Pengingat otomatis ≤ 30 hari AKTIF'}
                          {autoStatusPreview.statusType === 'expired' &&
                            'Melewati masa berlaku — memerlukan resertifikasi'}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {format(parseISO(formMasaBerlaku), 'dd MMM yyyy')}
                      </span>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                      <Clock size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                      <span>
                        Status dan pengingat otomatis akan dihitung setelah tanggal Masa Berlaku diisi.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 7. Upload Berkas */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Upload Berkas (PDF / Gambar Sertifikat)
                </label>
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-[#F8FBFD] dark:bg-[#0B172A] p-4">
                  {formFile ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center shrink-0">
                          <FileText size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate">
                            {formFile.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatFileSize(formFile.size)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setFormFile(null)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-50"
                        title="Hapus berkas terpilih"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ) : existingCertUrl && !removeExistingFile ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <CheckCircle2 size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                            Berkas sertifikat sudah tersimpan
                          </p>
                          <StoredFileLink
                            url={existingCertUrl}
                            fileName={formNamaSertifikasi || 'Sertifikat'}
                            className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                          >
                            Lihat berkas saat ini
                          </StoredFileLink>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] cursor-pointer hover:bg-[#EAF6FC] transition-colors">
                          Ganti Berkas
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            onChange={handleFileChange}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => setRemoveExistingFile(true)}
                          className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-50"
                          title="Hapus berkas tersimpan"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex flex-col sm:flex-row items-center justify-between gap-3 cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center shrink-0">
                          <Upload size={16} />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                            Pilih berkas sertifikat (PDF, JPG, PNG)
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Ukuran maksimal {MAX_UPLOAD_SIZE_MB} MB (opsional)
                          </p>
                        </div>
                      </div>
                      <span className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] shrink-0">
                        Pilih Berkas
                      </span>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  )}

                  {uploadProgressPct !== null && (
                    <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                        <span>Mengunggah berkas sertifikat...</span>
                        <span>{uploadProgressPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-[#0072BC] transition-all duration-200"
                          style={{ width: `${uploadProgressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsInputModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#005E9D] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} />
                      {editingCert ? 'Simpan Perubahan' : 'Simpan Sertifikasi'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Sertifikasi */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data Sertifikasi?"
        description={
          deleteTarget ? (
            <span>
              Anda akan menghapus sertifikasi{' '}
              <strong className="text-[#173B65] dark:text-slate-100">
                {deleteTarget.namaSertifikasi}
              </strong>{' '}
              milik{' '}
              <strong className="text-[#173B65] dark:text-slate-100">
                {deleteTarget.employeeName}
              </strong>
              . Tindakan ini tidak dapat dibatalkan.
            </span>
          ) : null
        }
        confirmLabel="Ya, Hapus Sertifikasi"
        cancelLabel="Batal"
        variant="danger"
        loading={isDeleting}
        onConfirm={handleDeleteCertification}
        onCancel={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};

export default CertificationList;
