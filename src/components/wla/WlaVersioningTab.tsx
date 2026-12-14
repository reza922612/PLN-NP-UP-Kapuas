import React, { useMemo, useState } from 'react';
import {
  GitCommit,
  Plus,
  CopyPlus,
  Lock,
  CheckCircle2,
  GitCompare,
  History,
  Save,
  Loader2,
  X,
  Send,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  Employee,
  FtkFormationRecord,
  TadEmployee,
  WlaActivity,
  WlaAuditLogEntry,
  WlaStudy,
  WlaStudyStatus,
  WlaWorkTimeParams,
} from '../../types';
import { WLA_STUDY_STATUS_META } from '../../data/wlaConstants';
import { compareWlaStudies } from '../../lib/wlaEngine';
import { SectionCard } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface WlaVersioningTabProps {
  studies: WlaStudy[];
  activeStudy: WlaStudy | null;
  allActivities: WlaActivity[];
  allParams: WlaWorkTimeParams[];
  employees: Employee[];
  tadEmployees?: TadEmployee[];
  ftkFormations: FtkFormationRecord[];
  auditLogs: WlaAuditLogEntry[];
  canManage: boolean;
  isSuperAdmin: boolean;
  onSelectStudy: (studyId: string) => void;
  onCreateStudy: (input: {
    title: string;
    tahunKajian: number;
    picPenyusun: string;
    reviewer?: string | null;
    tanggalKajian: string;
    catatanPerubahan?: string | null;
    unitScopeLabel?: string;
  }) => Promise<string>;
  onCloneStudy: (
    sourceStudy: WlaStudy,
    options?: {
      title?: string;
      tahunKajian?: number;
      catatanPerubahan?: string;
      picPenyusun?: string;
    }
  ) => Promise<string>;
  onUpdateStudyStatus: (
    study: WlaStudy,
    patch: {
      title?: string;
      status?: WlaStudyStatus;
      picPenyusun?: string;
      reviewer?: string | null;
      tanggalKajian?: string;
      catatanPerubahan?: string | null;
      catatanValidasi?: string | null;
    }
  ) => Promise<void>;
}

const fmt = (n: number, dec = 0) =>
  n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });

interface PendingStatusTransition {
  study: WlaStudy;
  targetStatus: WlaStudyStatus;
  title: string;
  description: string;
  confirmLabel: string;
}

const WlaVersioningTab: React.FC<WlaVersioningTabProps> = ({
  studies,
  activeStudy,
  allActivities,
  allParams,
  employees,
  tadEmployees = [],
  ftkFormations,
  auditLogs,
  canManage,
  isSuperAdmin,
  onSelectStudy,
  onCreateStudy,
  onCloneStudy,
  onUpdateStudyStatus,
}) => {
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newYear, setNewYear] = useState(2026);
  const [newPic, setNewPic] = useState('Tim SDM & Manajemen UP Kapuas');
  const [newReviewer, setNewReviewer] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [creating, setCreating] = useState(false);

  const [cloneSource, setCloneSource] = useState<WlaStudy | null>(null);
  const [cloneTitle, setCloneTitle] = useState('');
  const [cloneNotes, setCloneNotes] = useState('');
  const [cloning, setCloning] = useState(false);

  const [pendingTransition, setPendingTransition] = useState<PendingStatusTransition | null>(null);
  const [transitionNote, setTransitionNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [compareStudyIdA, setCompareStudyIdA] = useState<string>(studies[1]?.studyId || studies[0]?.studyId || '');
  const [compareStudyIdB, setCompareStudyIdB] = useState<string>(studies[0]?.studyId || '');

  const [auditSearch, setAuditSearch] = useState('');

  const studyA = studies.find((s) => s.studyId === compareStudyIdA) || studies[0] || null;
  const studyB = studies.find((s) => s.studyId === compareStudyIdB) || studies[0] || null;

  const comparison = useMemo(() => {
    if (!studyA || !studyB || studyA.studyId === studyB.studyId) return null;
    return compareWlaStudies({
      studyA,
      activitiesA: allActivities.filter((a) => a.studyId === studyA.studyId),
      paramsA: allParams.find((p) => p.studyId === studyA.studyId) || null,
      studyB,
      activitiesB: allActivities.filter((a) => a.studyId === studyB.studyId),
      paramsB: allParams.find((p) => p.studyId === studyB.studyId) || null,
      employees,
      tadEmployees,
      ftkFormations,
    });
  }, [studyA, studyB, allActivities, allParams, employees, tadEmployees, ftkFormations]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs
      .filter((log) => {
        if (!q) return true;
        return (
          log.entityLabel.toLowerCase().includes(q) ||
          log.changeSummary.toLowerCase().includes(q) ||
          log.actorName.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [auditLogs, auditSearch]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const id = await onCreateStudy({
        title: newTitle.trim(),
        tahunKajian: newYear,
        picPenyusun: newPic.trim() || 'Tim SDM UP Kapuas',
        reviewer: newReviewer.trim() || null,
        tanggalKajian: new Date().toISOString().slice(0, 10),
        catatanPerubahan: newNotes.trim() || null,
      });
      if (id) onSelectStudy(id);
      setNewModalOpen(false);
      setNewTitle('');
      setNewNotes('');
    } finally {
      setCreating(false);
    }
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneSource) return;
    setCloning(true);
    try {
      const id = await onCloneStudy(cloneSource, {
        title: cloneTitle.trim() || undefined,
        catatanPerubahan: cloneNotes.trim() || undefined,
      });
      if (id) onSelectStudy(id);
      setCloneSource(null);
    } finally {
      setCloning(false);
    }
  };

  const openStatusTransition = (
    study: WlaStudy,
    targetStatus: WlaStudyStatus,
    title: string,
    description: string,
    confirmLabel: string
  ) => {
    setTransitionNote(study.catatanValidasi || '');
    setPendingTransition({ study, targetStatus, title, description, confirmLabel });
  };

  const handleConfirmTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTransition) return;
    setUpdatingStatus(true);
    try {
      await onUpdateStudyStatus(pendingTransition.study, {
        status: pendingTransition.targetStatus,
        catatanValidasi: transitionNote.trim() || null,
      });
      setPendingTransition(null);
      setTransitionNote('');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Study Registry & 5-Stage Lifecycle */}
      <SectionCard
        title="Daftar Versi & Siklus Validasi Kajian WLA"
        subtitle="Alur persetujuan kajian (Draft → Dalam Validasi → Disetujui → Final / Revisi) dan pembandingan versi"
        icon={GitCommit}
        action={
          canManage && (
            <button
              type="button"
              onClick={() => {
                setNewTitle(`Kajian WLA UP Kapuas ${newYear}`);
                setNewModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              <Plus size={14} />
              Buat Kajian Baru
            </button>
          )
        }
      >
        <div className="space-y-3">
          {studies.map((st) => {
            const isActive = activeStudy?.studyId === st.studyId;
            const actCount = allActivities.filter((a) => a.studyId === st.studyId).length;
            const lockedForActor = st.status === 'Final' && !isSuperAdmin;
            const meta = WLA_STUDY_STATUS_META[st.status] || WLA_STUDY_STATUS_META.Draft;
            const isDraftOrRevisi = st.status === 'Draft' || st.status === 'Revisi';
            const isInValidation = st.status === 'Dalam Validasi' || st.status === 'Review';
            const isApproved = st.status === 'Disetujui';

            return (
              <div
                key={st.studyId}
                className={cn(
                  'p-4 rounded-xl border transition-all flex flex-col xl:flex-row xl:items-center justify-between gap-4',
                  isActive
                    ? 'bg-[#EAF6FC]/60 dark:bg-[#0072BC]/15 border-[#0072BC]'
                    : 'bg-[#F8FBFD] dark:bg-[#091426] border-slate-200 dark:border-slate-800'
                )}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#173B65] text-white text-[10px] font-extrabold tabular-nums">
                      {st.tahunKajian} · {st.versiKajian}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold',
                        meta.colorClass
                      )}
                    >
                      {st.status === 'Final' && <Lock size={10} />}
                      {meta.label}
                    </span>
                    {isActive && (
                      <span className="text-[10px] font-extrabold text-[#0072BC] dark:text-[#72C8F1] uppercase">
                        Sedang Aktif
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                    {st.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    PIC: <strong>{st.picPenyusun}</strong> · Tanggal: {st.tanggalKajian} ·{' '}
                    <span className="tabular-nums">{actCount} aktivitas tercatat</span>
                    {st.approvedByName && (
                      <>
                        {' '}
                        · Disetujui oleh: <strong>{st.approvedByName}</strong>
                      </>
                    )}
                  </p>
                  {st.catatanPerubahan && (
                    <p className="text-[11px] text-slate-500 italic">{st.catatanPerubahan}</p>
                  )}
                  {st.catatanValidasi && (
                    <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1] font-semibold">
                      Catatan Validasi: {st.catatanValidasi}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => onSelectStudy(st.studyId)}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] whitespace-nowrap"
                    >
                      Buka Kajian
                    </button>
                  )}

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setCloneSource(st);
                        setCloneTitle(`${st.title.replace(/\s*\(v\d+\.\d+\)$/i, '')} (Revisi)`);
                        setCloneNotes(`Revisi lanjutan dari ${st.versiKajian}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-[#173B65] dark:text-slate-200 whitespace-nowrap"
                    >
                      <CopyPlus size={13} />
                      Buat Revisi Baru
                    </button>
                  )}

                  {canManage && !lockedForActor && isDraftOrRevisi && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() =>
                        openStatusTransition(
                          st,
                          'Dalam Validasi',
                          'Ajukan Validasi Kajian WLA',
                          `Ajukan kajian "${st.title}" (${st.versiKajian}) ke tahap Dalam Validasi untuk ditinjau pejabat berwenang.`,
                          'Ajukan Validasi'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold whitespace-nowrap"
                    >
                      <Send size={12} />
                      Ajukan Validasi
                    </button>
                  )}

                  {canManage && !lockedForActor && isInValidation && (
                    <>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() =>
                          openStatusTransition(
                            st,
                            'Disetujui',
                            'Setujui Kajian WLA',
                            `Tandai kajian "${st.title}" (${st.versiKajian}) sebagai Disetujui sebelum dikunci Final.`,
                            'Setujui Kajian'
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold whitespace-nowrap"
                      >
                        <ShieldCheck size={12} />
                        Setujui Kajian
                      </button>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() =>
                          openStatusTransition(
                            st,
                            'Revisi',
                            'Kembalikan Kajian untuk Revisi',
                            `Kembalikan kajian "${st.title}" (${st.versiKajian}) ke status Revisi dan tuliskan catatan perbaikan.`,
                            'Minta Revisi'
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                      >
                        <RotateCcw size={12} />
                        Minta Revisi
                      </button>
                    </>
                  )}

                  {canManage && !lockedForActor && (isApproved || isInValidation || isDraftOrRevisi) && st.status !== 'Final' && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() =>
                        openStatusTransition(
                          st,
                          'Final',
                          'Finalisasi & Kunci Kajian WLA?',
                          `Kajian "${st.title}" (${st.versiKajian}) akan dikunci sebagai dokumen resmi Final. Perubahan lanjutan hanya dapat dilakukan dengan membuat versi revisi baru.`,
                          'Ya, Finalisasi'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                    >
                      <Lock size={12} />
                      Finalisasi
                    </button>
                  )}

                  {isSuperAdmin && st.status === 'Final' && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() =>
                        openStatusTransition(
                          st,
                          'Revisi',
                          'Buka Kunci Kajian Final (Super Admin)',
                          `Kajian "${st.title}" (${st.versiKajian}) akan dibuka kembali ke status Revisi.`,
                          'Buka Kunci ke Revisi'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      Buka Kunci / Revisi
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Side-by-Side Comparison */}
      {studies.length >= 2 && (
        <SectionCard
          title="Perbandingan Antar Versi Kajian WLA"
          subtitle="Bandingkan perubahan workhour, kebutuhan personel, dan aktivitas antar 2 versi kajian"
          icon={GitCompare}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Kajian Pembanding Awal (Versi A)
                </label>
                <select
                  value={compareStudyIdA}
                  onChange={(e) => setCompareStudyIdA(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                >
                  {studies.map((s) => (
                    <option key={s.studyId} value={s.studyId}>
                      {s.tahunKajian} · {s.versiKajian} — {s.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Kajian Pembanding Akhir (Versi B)
                </label>
                <select
                  value={compareStudyIdB}
                  onChange={(e) => setCompareStudyIdB(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                >
                  {studies.map((s) => (
                    <option key={s.studyId} value={s.studyId}>
                      {s.tahunKajian} · {s.versiKajian} — {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!comparison ? (
              <p className="text-xs text-slate-500">
                Pilih 2 versi kajian yang berbeda untuk menampilkan perbandingan selisih.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                  <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Delta Total Workhour
                    </p>
                    <p className="text-lg font-extrabold text-[#173B65] dark:text-white mt-0.5">
                      {comparison.deltaWorkhourJam > 0 ? '+' : ''}
                      {fmt(comparison.deltaWorkhourJam, 1)} Jam
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {fmt(comparison.totalWorkhourJamA, 0)} → {fmt(comparison.totalWorkhourJamB, 0)} Jam
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Delta Kebutuhan WLA
                    </p>
                    <p className="text-lg font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-0.5">
                      {comparison.deltaKebutuhanWla > 0 ? '+' : ''}
                      {comparison.deltaKebutuhanWla} Orang
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {comparison.kebutuhanWlaA} → {comparison.kebutuhanWlaB} Orang
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F8FBFD] dark:bg-[#091426] border border-slate-200 dark:border-slate-800">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Aktivitas Berubah
                    </p>
                    <p className="text-lg font-extrabold text-[#173B65] dark:text-white mt-0.5">
                      {comparison.activityChanges.length} Item
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Efektif: {fmt(comparison.effectiveJamA, 0)} → {fmt(comparison.effectiveJamB, 0)} jam
                    </p>
                  </div>
                </div>

                {comparison.activityChanges.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase text-slate-500">
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Unit / Jabatan</th>
                          <th className="py-2.5 px-3">Aktivitas</th>
                          <th className="py-2.5 px-3 text-right">Jam Versi A</th>
                          <th className="py-2.5 px-3 text-right">Jam Versi B</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {comparison.activityChanges.slice(0, 25).map((chg) => (
                          <tr key={chg.key}>
                            <td className="py-2 px-3 font-extrabold">
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded text-[10px]',
                                  chg.changeType === 'Ditambahkan'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : chg.changeType === 'Dihapus'
                                    ? 'bg-red-50 text-red-700'
                                    : 'bg-amber-50 text-amber-700'
                                )}
                              >
                                {chg.changeType}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-semibold text-[#173B65] dark:text-slate-100">
                              {chg.namaJabatan} · {chg.unitKerja}
                            </td>
                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                              {chg.namaAktivitas}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">{fmt(chg.jamA, 1)}</td>
                            <td className="py-2 px-3 text-right tabular-nums font-bold">
                              {fmt(chg.jamB, 1)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* Audit Trail */}
      <SectionCard
        title="Riwayat Audit & Perubahan Data WLA"
        subtitle="Jejak lengkap perubahan aktivitas, parameter SIMULASI, status kajian, impor Excel, dan sinkronisasi FTK Ideal"
        icon={History}
        action={
          <input
            type="text"
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            placeholder="Filter audit log..."
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
          />
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase text-slate-500">
                <th className="py-2.5 px-4">Aksi</th>
                <th className="py-2.5 px-4">Objek</th>
                <th className="py-2.5 px-4">Ringkasan Perubahan</th>
                <th className="py-2.5 px-4">Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
              {filteredAuditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    Belum ada riwayat audit WLA tercatat.
                  </td>
                </tr>
              ) : (
                filteredAuditLogs.map((log) => (
                  <tr key={log.auditId} className="hover:bg-[#F8FBFD] dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-extrabold text-[#0072BC] dark:text-[#72C8F1] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-[#173B65] dark:text-slate-100">
                      {log.entityLabel}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {log.changeSummary}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {log.actorName}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Create Study Modal */}
      {newModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                Buat Dokumen Kajian WLA Baru
              </h3>
              <button type="button" onClick={() => setNewModalOpen(false)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Judul Kajian *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Tahun Kajian
                  </label>
                  <input
                    type="number"
                    min={2024}
                    max={2040}
                    value={newYear}
                    onChange={(e) => setNewYear(Number(e.target.value) || 2026)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    PIC Penyusun
                  </label>
                  <input
                    type="text"
                    value={newPic}
                    onChange={(e) => setNewPic(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Reviewer / Penyetuju (Opsional)
                </label>
                <input
                  type="text"
                  value={newReviewer}
                  onChange={(e) => setNewReviewer(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Catatan Kajian
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold disabled:opacity-50"
              >
                {creating ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Buat Kajian
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Clone Study Modal */}
      {cloneSource && (
        <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCloneSubmit}
            className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                Buat Versi Revisi Baru dari {cloneSource.versiKajian}
              </h3>
              <button type="button" onClick={() => setCloneSource(null)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Seluruh aktivitas pekerjaan, parameter SIMULASI, dan analisis risiko akan disalin ke versi Draft baru tanpa mengubah kajian sumber.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Judul Revisi
                </label>
                <input
                  type="text"
                  required
                  value={cloneTitle}
                  onChange={(e) => setCloneTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Catatan Perubahan Revisi
                </label>
                <textarea
                  rows={2}
                  value={cloneNotes}
                  onChange={(e) => setCloneNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCloneSource(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={cloning}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold disabled:opacity-50"
              >
                {cloning ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                Salin ke Versi Baru
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Status Transition Modal with Catatan Validasi */}
      {pendingTransition && (
        <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmTransition}
            className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                {pendingTransition.title}
              </h3>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => setPendingTransition(null)}
              >
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingTransition.description}
            </p>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Catatan Validasi / Persetujuan (Opsional)
              </label>
              <textarea
                rows={3}
                value={transitionNote}
                onChange={(e) => setTransitionNote(e.target.value)}
                placeholder="Tuliskan catatan pemeriksaan, dasar persetujuan, atau poin revisi..."
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => setPendingTransition(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={updatingStatus}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
              >
                {updatingStatus ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={13} />
                )}
                {pendingTransition.confirmLabel}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default WlaVersioningTab;
