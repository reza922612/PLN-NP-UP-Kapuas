import React, { useState } from 'react';
import { History, RotateCcw, ShieldCheck, User, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { OrgStructureRevision, SppdUnitWork } from '../../types';
import { ConfirmDialog } from '../common/DashboardUI';
import { cn } from '../../lib/utils';

interface OrgRevisionHistoryModalProps {
  open: boolean;
  unitId: SppdUnitWork;
  revisions: OrgStructureRevision[];
  canManage: boolean;
  onClose: () => void;
  onRollback: (revision: OrgStructureRevision) => Promise<void>;
}

const formatTimestamp = (ts: any): string => {
  if (!ts) return 'Baru saja';
  try {
    const date = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
    return date.toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return '-';
  }
};

const ACTION_LABELS: Record<OrgStructureRevision['actionType'], { label: string; cls: string }> = {
  CREATE: {
    label: 'Inisialisasi',
    cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
  },
  UPDATE: {
    label: 'Pembaruan',
    cls: 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1]',
  },
  SYNC: {
    label: 'Sinkronisasi',
    cls: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300',
  },
  ROLLBACK: {
    label: 'Rollback',
    cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300',
  },
};

const OrgRevisionHistoryModal: React.FC<OrgRevisionHistoryModalProps> = ({
  open,
  unitId,
  revisions,
  canManage,
  onClose,
  onRollback,
}) => {
  const [confirmTarget, setConfirmTarget] = useState<OrgStructureRevision | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  if (!open) return null;

  const handleConfirmRollback = async () => {
    if (!confirmTarget) return;
    setRollingBack(true);
    try {
      await onRollback(confirmTarget);
      setConfirmTarget(null);
      onClose();
    } finally {
      setRollingBack(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-[#F8FBFD] dark:bg-[#11223B]/70">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center">
                <History size={18} />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                  Riwayat Perubahan &amp; Rollback Struktur — {unitId}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Log revisi tersimpan otomatis setiap kali Admin menyimpan pembaruan bagan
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

          <div className="p-6 overflow-y-auto flex-1 space-y-3">
            {revisions.length > 0 ? (
              revisions.map((rev, idx) => {
                const badge = ACTION_LABELS[rev.actionType] || ACTION_LABELS.UPDATE;
                const activeCount = rev.snapshot.nodes.filter((n) => n.status !== 'Nonaktif').length;
                const vacantCount = rev.snapshot.nodes.filter((n) => n.status === 'Kosong').length;
                return (
                  <div
                    key={rev.revisionId}
                    className={cn(
                      'p-4 rounded-xl border transition-colors space-y-2.5',
                      idx === 0
                        ? 'bg-[#F8FBFD] dark:bg-[#11223B]/60 border-[#72C8F1]/60 dark:border-[#0072BC]/60'
                        : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold font-mono text-[#173B65] dark:text-slate-100 tabular-nums">
                          v{rev.version}
                        </span>
                        <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold', badge.cls)}>
                          {badge.label}
                        </span>
                        {idx === 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck size={12} />
                            Versi Aktif
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatTimestamp(rev.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-[#173B65] dark:text-slate-200 leading-relaxed">
                      {rev.changeSummary}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <User size={12} className="text-[#0072BC] dark:text-[#72C8F1]" />
                          <strong className="text-[#173B65] dark:text-slate-200">{rev.actorName}</strong>
                        </span>
                        <span className="tabular-nums">
                          {rev.snapshot.mode === 'custom_structure' ? 'Mode Pengaturan Manual' : 'Mode Data Pegawai'} ·{' '}
                          {activeCount} posisi ({vacantCount} kosong)
                        </span>
                      </div>

                      {canManage && idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(rev)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 text-[11px] font-bold hover:bg-amber-100 transition-colors"
                        >
                          <RotateCcw size={12} />
                          Pulihkan Versi Ini
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center space-y-2">
                <History size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Belum ada riwayat perubahan tersimpan untuk {unitId}.
                </p>
                <p className="text-[11px] text-slate-400">
                  Bagan saat ini masih menggunakan konfigurasi otomatis bawaan Data Pegawai SIMAP.
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title="Konfirmasi Rollback Struktur Organisasi"
        variant="info"
        loading={rollingBack}
        confirmLabel="Ya, Pulihkan Versi Ini"
        description={
          confirmTarget
            ? `Pulihkan Struktur Organisasi ${unitId} ke Revisi v${confirmTarget.version} (${confirmTarget.changeSummary})? Versi baru akan dicatat pada riwayat perubahan.`
            : ''
        }
        onConfirm={handleConfirmRollback}
        onCancel={() => !rollingBack && setConfirmTarget(null)}
      />
    </>
  );
};

export default OrgRevisionHistoryModal;
