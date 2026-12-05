import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  LayoutDashboard,
  Clock3,
  FileSpreadsheet,
  Building2,
  History,
  Plus,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLandRecords } from '../../hooks/useLandRecords';
import {
  computeLandDashboardStats,
  evaluateLandRecords,
  getTodayIsoLocal,
} from '../../lib/landUtils';
import { LandRecord } from '../../types';
import { CardGridSkeleton, PageHeader, TableSkeleton } from '../common/DashboardUI';
import LandDashboardTab from './LandDashboardTab';
import LandRecordsTab from './LandRecordsTab';
import LandMonitoringTab, { MonitoringBucket } from './LandMonitoringTab';
import LandDistrictMasterTab from './LandDistrictMasterTab';
import LandReportsTab from './LandReportsTab';
import LandAuditTab from './LandAuditTab';
import LandFormModal from './LandFormModal';
import LandDetailView from './LandDetailView';
import LandImportModal from './LandImportModal';
import { cn } from '../../lib/utils';

type LandSubTab =
  | 'dashboard'
  | 'records'
  | 'monitoring'
  | 'reports'
  | 'districts'
  | 'audit';

const LandModule: React.FC = () => {
  const { user, profile } = useAuth();
  const canManage =
    profile?.role === 'admin' || profile?.role === 'super_admin';
  const currentUserName =
    profile?.displayName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Administrator';

  const {
    records,
    districts,
    auditLogs,
    loading,
    error,
    saveLandDistrict,
    toggleDistrictActive,
    saveLandRecord,
    deleteLandRecord,
    commitLandBulkImport,
    restoreLandJsonBackup,
  } = useLandRecords(true);

  const [subTab, setSubTab] = useState<LandSubTab>('dashboard');
  const [recordsStatusInit, setRecordsStatusInit] = useState<string>('ALL');
  const [monitoringBucketInit, setMonitoringBucketInit] =
    useState<MonitoringBucket>('all');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [editingRecord, setEditingRecord] = useState<LandRecord | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // Auto-refresh ticker every minute so status updates seamlessly when date crosses midnight
  const [todayKey, setTodayKey] = useState(() => getTodayIsoLocal());
  useEffect(() => {
    const timer = setInterval(() => {
      const next = getTodayIsoLocal();
      setTodayKey((prev) => (prev !== next ? next : prev));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const referenceDate = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }, [todayKey]);

  const evaluatedRecords = useMemo(
    () => evaluateLandRecords(records, referenceDate),
    [records, referenceDate]
  );

  const stats = useMemo(
    () => computeLandDashboardStats(records, districts, referenceDate),
    [records, districts, referenceDate]
  );

  const selectedRecord = useMemo(
    () =>
      selectedRecordId
        ? records.find((r) => (r.landId || r.id) === selectedRecordId) || null
        : null,
    [records, selectedRecordId]
  );

  const alertBadgeCount = stats.expiredCount + stats.akanBerakhir180Count;

  const openAddModal = () => {
    setEditingRecord(null);
    setShowFormModal(true);
  };

  const openEditModal = (rec: LandRecord) => {
    setEditingRecord(rec);
    setShowFormModal(true);
  };

  const openDetail = (rec: LandRecord) => {
    setSelectedRecordId(rec.landId || rec.id || null);
  };

  const tabs: {
    id: LandSubTab;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard Pertanahan', icon: LayoutDashboard },
    { id: 'records', label: 'Data Pertanahan', icon: MapPin },
    {
      id: 'monitoring',
      label: 'Monitoring Masa Berlaku',
      icon: Clock3,
      badge: alertBadgeCount > 0 ? alertBadgeCount : undefined,
    },
    { id: 'reports', label: 'Laporan & Backup', icon: FileSpreadsheet },
    { id: 'districts', label: 'Master Distrik', icon: Building2 },
    { id: 'audit', label: 'Audit Trail', icon: History },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="DATA PERTANAHAN UP KAPUAS"
        subtitle="Sistem pengarsipan, monitoring legalitas, masa berlaku sertifikat, import massal, dan pelaporan pertanahan PT PLN Nusantara Power UP Kapuas"
        icon={MapPin}
        badge="SIMAP PERTANAHAN"
        actions={
          canManage && !selectedRecord ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 hover:border-[#0072BC] transition-colors"
              >
                <Upload size={15} className="text-[#0072BC] dark:text-[#72C8F1]" />
                <span>Import Excel / CSV</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Plus size={15} />
                <span>Input Data Pertanahan</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2.5">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Sub-Navigation Bar (hidden when inside Detail View) */}
      {!selectedRecord && (
        <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#0E1A2E] p-2 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          {tabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'records') setRecordsStatusInit('ALL');
                  if (t.id === 'monitoring') setMonitoringBucketInit('all');
                  setSubTab(t.id);
                }}
                className={cn(
                  'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all',
                  active
                    ? 'bg-[#0072BC] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]/70 dark:hover:bg-slate-800'
                )}
              >
                <t.icon size={15} />
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none',
                      active
                        ? 'bg-white/25 text-white'
                        : stats.expiredCount > 0
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-500 text-white'
                    )}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Body Content */}
      {loading ? (
        subTab === 'dashboard' ? (
          <CardGridSkeleton count={6} />
        ) : (
          <div className="corporate-card">
            <TableSkeleton rows={6} cols={6} />
          </div>
        )
      ) : selectedRecord ? (
        <LandDetailView
          record={selectedRecord}
          auditLogs={auditLogs}
          canManage={canManage}
          onBack={() => setSelectedRecordId(null)}
          onEdit={(rec) => openEditModal(rec)}
        />
      ) : subTab === 'dashboard' ? (
        <LandDashboardTab
          stats={stats}
          evaluatedRecords={evaluatedRecords}
          onOpenMonitoring={(bucket = 'all') => {
            setMonitoringBucketInit(bucket);
            setSubTab('monitoring');
          }}
          onSelectRecord={openDetail}
          onOpenRecordsWithStatus={(status) => {
            setRecordsStatusInit(status);
            setSubTab('records');
          }}
        />
      ) : subTab === 'records' ? (
        <LandRecordsTab
          key={recordsStatusInit}
          evaluatedRecords={evaluatedRecords}
          districts={districts}
          canManage={canManage}
          initialStatusFilter={recordsStatusInit}
          onAdd={openAddModal}
          onImport={() => setShowImportModal(true)}
          onView={openDetail}
          onEdit={openEditModal}
          onDelete={deleteLandRecord}
        />
      ) : subTab === 'monitoring' ? (
        <LandMonitoringTab
          key={monitoringBucketInit}
          evaluatedRecords={evaluatedRecords}
          districts={districts}
          canManage={canManage}
          initialBucket={monitoringBucketInit}
          onView={openDetail}
          onEdit={openEditModal}
        />
      ) : subTab === 'reports' ? (
        <LandReportsTab
          records={records}
          districts={districts}
          auditLogs={auditLogs}
          canManage={canManage}
          onRestoreBackup={restoreLandJsonBackup}
        />
      ) : subTab === 'districts' ? (
        <LandDistrictMasterTab
          districts={districts}
          records={records}
          canManage={canManage}
          onSaveDistrict={saveLandDistrict}
          onToggleActive={toggleDistrictActive}
        />
      ) : (
        <LandAuditTab auditLogs={auditLogs} />
      )}

      {/* Modals */}
      <LandFormModal
        open={showFormModal}
        initialRecord={editingRecord}
        districts={districts}
        currentUserName={currentUserName}
        onClose={() => {
          setShowFormModal(false);
          setEditingRecord(null);
        }}
        onSave={saveLandRecord}
      />

      <LandImportModal
        open={showImportModal}
        existingRecords={records}
        onClose={() => setShowImportModal(false)}
        onCommitImport={commitLandBulkImport}
      />
    </div>
  );
};

export default LandModule;
