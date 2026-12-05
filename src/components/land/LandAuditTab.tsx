import React, { useMemo, useState } from 'react';
import { History, Search, ChevronDown, ChevronUp } from 'lucide-react';
import { LandAuditLogEntry } from '../../types';
import { EmptyState, SectionCard } from '../common/DashboardUI';

interface LandAuditTabProps {
  auditLogs: LandAuditLogEntry[];
}

const LandAuditTab: React.FC<LandAuditTabProps> = ({ auditLogs }) => {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        log.entityLabel.toLowerCase().includes(q) ||
        log.changeSummary.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, actionFilter]);

  return (
    <SectionCard
      title={`Audit Trail Data Pertanahan (${filtered.length})`}
      subtitle="Catatan permanen (immutable) seluruh aktivitas tambah, ubah, hapus, import, distrik, dan restore backup"
      icon={History}
    >
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor sertifikat, distrik, keterangan perubahan, atau nama petugas..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FBFD] dark:bg-[#091426] text-xs"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091426] text-xs font-semibold"
        >
          <option value="ALL">Semua Aksi</option>
          <option value="CREATE">CREATE</option>
          <option value="UPDATE">UPDATE</option>
          <option value="DELETE">DELETE</option>
          <option value="IMPORT">IMPORT</option>
          <option value="DISTRICT">DISTRICT</option>
          <option value="BACKUP_RESTORE">BACKUP_RESTORE</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title="Belum Ada Catatan Audit"
          description="Aktivitas pengelolaan data pertanahan akan tercatat otomatis di sini."
        />
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((log) => {
            const id = log.auditId || log.id || '';
            const isExpanded = expandedId === id;
            const dt = log.createdAt?.toDate
              ? log.createdAt.toDate()
              : log.createdAt?.seconds
              ? new Date(log.createdAt.seconds * 1000)
              : null;
            const hasDiff = Boolean(log.beforeDataJson || log.afterDataJson);

            return (
              <div key={id} className="py-3 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-extrabold shrink-0">
                      {log.action}
                    </span>
                    <span className="font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                      {log.entityLabel}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      — {log.changeSummary}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-[11px] text-slate-400">
                    <span>
                      {log.actorName} · {dt ? dt.toLocaleString('id-ID') : 'Baru'}
                    </span>
                    {hasDiff && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : id)}
                        className="inline-flex items-center gap-1 font-bold text-[#0072BC] dark:text-[#72C8F1]"
                      >
                        {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        <span>Snapshot</span>
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && hasDiff && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#091426] border border-slate-200 dark:border-slate-800 text-[11px] font-mono">
                    {log.beforeDataJson && (
                      <div>
                        <p className="font-sans font-bold text-slate-400 mb-1">Sebelum:</p>
                        <pre className="whitespace-pre-wrap break-all text-slate-600 dark:text-slate-300">
                          {log.beforeDataJson}
                        </pre>
                      </div>
                    )}
                    {log.afterDataJson && (
                      <div>
                        <p className="font-sans font-bold text-slate-400 mb-1">Sesudah:</p>
                        <pre className="whitespace-pre-wrap break-all text-emerald-700 dark:text-emerald-300">
                          {log.afterDataJson}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};

export default LandAuditTab;
