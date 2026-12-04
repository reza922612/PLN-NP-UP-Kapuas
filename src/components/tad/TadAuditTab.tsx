import React, { useMemo, useState } from 'react';
import { History, Search, PlusCircle, PencilLine, Trash2, Image } from 'lucide-react';
import { format } from 'date-fns';
import { TadAuditLogEntry } from '../../types';
import { SectionCard, EmptyState } from '../common/DashboardUI';

interface TadAuditTabProps {
  logs: TadAuditLogEntry[];
}

function parseTs(ts: any): Date | null {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') return ts.toDate();
  if (ts.seconds) return new Date(ts.seconds * 1000);
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const TadAuditTab: React.FC<TadAuditTabProps> = ({ logs }) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.entityLabel.toLowerCase().includes(q) ||
        l.changeSummary.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q)
    );
  }, [logs, query]);

  const getBadge = (action: TadAuditLogEntry['action']) => {
    switch (action) {
      case 'CREATE':
        return {
          label: 'Tambah TAD',
          icon: PlusCircle,
          cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
        };
      case 'UPDATE':
        return {
          label: 'Edit TAD',
          icon: PencilLine,
          cls: 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1]',
        };
      case 'DELETE':
        return {
          label: 'Hapus TAD',
          icon: Trash2,
          cls: 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300',
        };
      case 'VENDOR_LOGO':
        return {
          label: 'Master Vendor & Logo',
          icon: Image,
          cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
        };
    }
  };

  return (
    <SectionCard
      title="Riwayat Audit Modul Data Tenaga Alih Daya (TAD)"
      subtitle="Rekam jejak immutable atas seluruh penambahan, pembaruan, penghapusan TAD, dan perubahan logo perusahaan"
      icon={History}
      action={
        <div className="relative w-64 max-w-full">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari log aktivitas TAD..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none"
          />
        </div>
      }
    >
      {filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title="Belum Ada Riwayat Audit TAD"
          description="Seluruh aktivitas pengelolaan data Tenaga Alih Daya dan vendor akan tercatat di sini secara otomatis."
        />
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((log) => {
            const meta = getBadge(log.action);
            const dt = parseTs(log.createdAt);
            const Icon = meta.icon;
            return (
              <div
                key={log.auditId || log.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-bold shrink-0 ${meta.cls}`}
                  >
                    <Icon size={13} />
                    <span>{meta.label}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                      {log.entityLabel}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {log.changeSummary}
                    </p>
                  </div>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-[11px] font-bold text-[#173B65] dark:text-slate-200">
                    {log.actorName}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {dt ? format(dt, 'dd/MM/yyyy HH:mm') : 'Baru saja'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
