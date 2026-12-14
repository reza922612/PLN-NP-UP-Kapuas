import React, { useState } from 'react';
import {
  UserCheck,
  LayoutDashboard,
  Users,
  Building2,
  History,
  Plus,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTad } from '../../hooks/useTad';
import { Employee, TadEmployee } from '../../types';
import { PageHeader, TableSkeleton } from '../common/DashboardUI';
import { cn } from '../../lib/utils';
import { TadDashboardTab } from './TadDashboardTab';
import { TadListTab } from './TadListTab';
import { TadVendorMasterTab } from './TadVendorMasterTab';
import { TadDetailView } from './TadDetailView';
import { TadFormModal } from './TadFormModal';
import { TadAuditTab } from './TadAuditTab';

type TadSubTab = 'dashboard' | 'list' | 'vendors' | 'audit';

interface TadModuleProps {
  employees?: Employee[];
}

export const TadModule: React.FC<TadModuleProps> = ({ employees = [] }) => {
  const { user, profile } = useAuth();
  const isDashboardUser = !!user && !!profile && profile.role !== 'employee';
  const canEdit = profile?.role === 'admin' || profile?.role === 'super_admin';

  const {
    records,
    vendors,
    auditLogs,
    loading,
    error,
    saveTadEmployee,
    deleteTadEmployee,
    saveVendorProfile,
  } = useTad(isDashboardUser);

  const [subTab, setSubTab] = useState<TadSubTab>('dashboard');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [formModalState, setFormModalState] = useState<{
    open: boolean;
    editing: TadEmployee | null;
  }>({ open: false, editing: null });

  const activeDetailRecord = selectedRecordId
    ? records.find((r) => (r.tadId || r.id) === selectedRecordId) || null
    : null;

  if (activeDetailRecord) {
    return (
      <>
        <TadDetailView
          record={activeDetailRecord}
          vendors={vendors}
          canEdit={canEdit}
          onBack={() => setSelectedRecordId(null)}
          onEdit={() =>
            setFormModalState({ open: true, editing: activeDetailRecord })
          }
        />
        <TadFormModal
          open={formModalState.open}
          initialData={formModalState.editing}
          vendors={vendors}
          employees={employees}
          onSave={saveTadEmployee}
          onClose={() => setFormModalState({ open: false, editing: null })}
        />
      </>
    );
  }

  const tabs: { id: TadSubTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard TAD', icon: LayoutDashboard },
    { id: 'list', label: 'Daftar Data TAD', icon: Users, badge: records.length },
    { id: 'vendors', label: 'Master Perusahaan & Logo', icon: Building2, badge: vendors.length },
    { id: 'audit', label: 'Riwayat Audit', icon: History, badge: auditLogs.length },
  ];

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="Data Tenaga Alih Daya (TAD)"
        subtitle="Pengelolaan personel Tenaga Alih Daya, penempatan unit & pembangkit, perusahaan penyedia, serta riwayat sertifikasi UP Kapuas"
        icon={UserCheck}
        badge={`${records.length} Personel TAD`}
        actions={
          canEdit ? (
            <button
              type="button"
              onClick={() => setFormModalState({ open: true, editing: null })}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Plus size={15} />
              Input Data TAD
            </button>
          ) : undefined
        }
      />

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 shadow-xs">
        {tabs.map((tab) => {
          const isActive = subTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all',
                isActive
                  ? 'bg-[#0072BC] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]/70 dark:hover:bg-slate-800'
              )}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums leading-none',
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-[#0072BC] dark:text-[#72C8F1]'
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/50 flex items-center gap-2.5 text-xs font-bold text-red-600 dark:text-red-300">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="corporate-card">
          <TableSkeleton rows={6} cols={5} />
        </div>
      ) : (
        <>
          {subTab === 'dashboard' && (
            <TadDashboardTab
              records={records}
              vendors={vendors}
              canEdit={canEdit}
              onCreateNew={() => setFormModalState({ open: true, editing: null })}
              onViewDetail={(rec) => setSelectedRecordId(rec.tadId || rec.id || null)}
              onOpenList={() => setSubTab('list')}
            />
          )}

          {subTab === 'list' && (
            <TadListTab
              records={records}
              vendors={vendors}
              canEdit={canEdit}
              onCreateNew={() => setFormModalState({ open: true, editing: null })}
              onViewDetail={(rec) => setSelectedRecordId(rec.tadId || rec.id || null)}
              onEdit={(rec) => setFormModalState({ open: true, editing: rec })}
              onDelete={deleteTadEmployee}
            />
          )}

          {subTab === 'vendors' && (
            <TadVendorMasterTab
              vendors={vendors}
              records={records}
              canEdit={canEdit}
              onSaveVendor={saveVendorProfile}
            />
          )}

          {subTab === 'audit' && <TadAuditTab logs={auditLogs} />}
        </>
      )}

      <TadFormModal
        open={formModalState.open}
        initialData={formModalState.editing}
        vendors={vendors}
        employees={employees}
        onSave={saveTadEmployee}
        onClose={() => setFormModalState({ open: false, editing: null })}
      />
    </div>
  );
};

export default TadModule;
