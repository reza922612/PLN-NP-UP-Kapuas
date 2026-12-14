import React, { useEffect, useMemo, useState } from 'react';
import {
  Gauge,
  LayoutDashboard,
  GitBranch,
  Table2,
  Sliders,
  Users,
  ShieldAlert,
  GitCommit,
  FileBarChart2,
  Upload,
  Plus,
  Layers,
  Lock,
} from 'lucide-react';
import {
  Employee,
  SppdUnitWork,
  WlaActivity,
  WlaRiskItem,
} from '../../types';
import { WLA_UNITS, WLA_UNIT_SHORT_LABELS } from '../../data/wlaConstants';
import { useWla } from '../../hooks/useWla';
import { WlaUnitScope, evaluateWlaWorkspace } from '../../lib/wlaEngine';
import { downloadWlaMasterWorkbook } from '../../lib/wlaExport';
import { PageHeader, TableSkeleton } from '../common/DashboardUI';
import WlaDashboardTab from './WlaDashboardTab';
import WlaUnitStructureTab from './WlaUnitStructureTab';
import WlaMasterTab from './WlaMasterTab';
import WlaWorkTimeSimTab from './WlaWorkTimeSimTab';
import WlaHeadcountComparisonTab from './WlaHeadcountComparisonTab';
import WlaRiskTab from './WlaRiskTab';
import WlaVersioningTab from './WlaVersioningTab';
import WlaReportTab from './WlaReportTab';
import WlaActivityModal from './WlaActivityModal';
import WlaRiskModal from './WlaRiskModal';
import WlaExcelImportModal from './WlaExcelImportModal';
import { cn } from '../../lib/utils';

interface WlaModuleProps {
  employees: Employee[];
}

type WlaSubTab =
  | 'dashboard'
  | 'structure'
  | 'master'
  | 'simulasi'
  | 'comparison'
  | 'risk'
  | 'versioning'
  | 'reports';

const SUB_TABS: {
  id: WlaSubTab;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard WLA', icon: LayoutDashboard },
  { id: 'structure', label: 'Struktur Unit & Bidang', icon: GitBranch },
  { id: 'master', label: 'Master Data Aktivitas', icon: Table2 },
  { id: 'simulasi', label: 'Simulasi Waktu Kerja', icon: Sliders },
  { id: 'comparison', label: 'Kebutuhan SDM & FTK', icon: Users },
  { id: 'risk', label: 'Analisis Risiko', icon: ShieldAlert },
  { id: 'versioning', label: 'Kajian & Versi', icon: GitCommit },
  { id: 'reports', label: 'Laporan WLA', icon: FileBarChart2 },
];

const WlaModule: React.FC<WlaModuleProps> = ({ employees }) => {
  const {
    studies,
    workTimeParamsList,
    activities,
    risks,
    auditLogs,
    ftkFormations,
    loading,
    canManage,
    isSuperAdmin,
    seedDefaultStudy,
    createStudy,
    cloneStudyAsNewVersion,
    updateStudyMetadataAndStatus,
    saveWorkTimeParams,
    saveActivity,
    duplicateActivity,
    deleteActivity,
    saveRiskItem,
    deleteRiskItem,
    executeWlaWorkbookImport,
    syncApprovedRecommendationsToFtk,
  } = useWla(true);

  const [activeSubTab, setActiveSubTab] = useState<WlaSubTab>('dashboard');
  const [selectedStudyId, setSelectedStudyId] = useState<string>('');
  const [unitScope, setUnitScope] = useState<WlaUnitScope>('ALL');
  const [bidangFilter, setBidangFilter] = useState('ALL');
  const [jabatanFilter, setJabatanFilter] = useState('ALL');
  const [gradeFilter, setGradeFilter] = useState('ALL');

  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<WlaActivity | null>(null);

  const [riskModalOpen, setRiskModalOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<WlaRiskItem | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);

  useEffect(() => {
    if (studies.length === 0) {
      setSelectedStudyId('');
      return;
    }
    if (!selectedStudyId || !studies.some((s) => s.studyId === selectedStudyId)) {
      setSelectedStudyId(studies[0].studyId);
    }
  }, [studies, selectedStudyId]);

  const activeStudy = useMemo(
    () => studies.find((s) => s.studyId === selectedStudyId) || studies[0] || null,
    [studies, selectedStudyId]
  );

  const activeStudyId = activeStudy?.studyId || '';
  const isLocked = !!activeStudy && activeStudy.status === 'Final' && !isSuperAdmin;

  const activeWorkTimeParams = useMemo(
    () => workTimeParamsList.find((p) => p.studyId === activeStudyId) || null,
    [workTimeParamsList, activeStudyId]
  );

  const studyActivities = useMemo(
    () => activities.filter((a) => a.studyId === activeStudyId),
    [activities, activeStudyId]
  );

  const studyRisks = useMemo(
    () => risks.filter((r) => r.studyId === activeStudyId),
    [risks, activeStudyId]
  );

  const allBidangs = useMemo(
    () =>
      Array.from(
        new Set(
          studyActivities
            .filter((a) => unitScope === 'ALL' || a.unitKerja === unitScope)
            .map((a) => a.bidang)
            .filter(Boolean)
        )
      ).sort(),
    [studyActivities, unitScope]
  );

  const allJabatans = useMemo(
    () =>
      Array.from(
        new Set(
          studyActivities
            .filter((a) => unitScope === 'ALL' || a.unitKerja === unitScope)
            .map((a) => a.namaJabatan)
            .filter(Boolean)
        )
      ).sort(),
    [studyActivities, unitScope]
  );

  const allGrades = useMemo(
    () =>
      Array.from(
        new Set(
          studyActivities
            .map((a) => a.positionGrade)
            .filter((g) => g && g !== '-')
        )
      ).sort(),
    [studyActivities]
  );

  const evaluation = useMemo(
    () =>
      evaluateWlaWorkspace({
        activities: studyActivities,
        workTimeParams: activeWorkTimeParams,
        risks: studyRisks,
        employees,
        ftkFormations,
        unitScope,
        bidangFilter,
        jabatanFilter,
        gradeFilter,
      }),
    [
      studyActivities,
      activeWorkTimeParams,
      studyRisks,
      employees,
      ftkFormations,
      unitScope,
      bidangFilter,
      jabatanFilter,
      gradeFilter,
    ]
  );

  const nextActNo = useMemo(
    () => studyActivities.reduce((m, a) => Math.max(m, a.nomorUrut || 0), 0) + 1,
    [studyActivities]
  );
  const nextRiskNo = useMemo(
    () => studyRisks.reduce((m, r) => Math.max(m, r.nomorUrut || 0), 0) + 1,
    [studyRisks]
  );

  const defaultUnitForModal: SppdUnitWork =
    unitScope === 'ALL' ? 'UP Kapuas' : unitScope;

  const handleSeedStudy = async () => {
    const newId = await seedDefaultStudy();
    if (newId) setSelectedStudyId(newId);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Work Load Analysis – Analisis Beban Kerja dan Kebutuhan Tenaga Kerja"
        subtitle="Perhitungan beban kerja aktivitas, simulasi waktu kerja efektif, kebutuhan personel WLA, analisis risiko & keselarasan FTK Ideal"
        icon={Gauge}
        badge={activeStudy ? `${activeStudy.tahunKajian} · ${activeStudy.versiKajian}` : 'WLA SIMAP'}
        actions={
          canManage && (!activeStudy || !isLocked) ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
              >
                <Upload size={14} />
                Impor Excel WLA
              </button>
              {activeStudy && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingActivity(null);
                    setActivityModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <Plus size={14} />
                  Tambah Aktivitas
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Unit Scope & Active Kajian/Version Control Bar */}
      <div className="corporate-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setUnitScope('ALL');
              setBidangFilter('ALL');
              setJabatanFilter('ALL');
            }}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-bold transition-all',
              unitScope === 'ALL'
                ? 'bg-[#173B65] text-white shadow-xs'
                : 'bg-[#F4F8FB] dark:bg-[#091426] text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
            )}
          >
            UP Kapuas Keseluruhan
          </button>
          {WLA_UNITS.map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => {
                setUnitScope(unit);
                setBidangFilter('ALL');
                setJabatanFilter('ALL');
              }}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all',
                unitScope === unit
                  ? 'bg-[#0072BC] text-white shadow-xs'
                  : 'bg-[#F4F8FB] dark:bg-[#091426] text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
              )}
            >
              {WLA_UNIT_SHORT_LABELS[unit]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Layers size={15} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Kajian:
          </span>
          <select
            value={activeStudyId}
            onChange={(e) => setSelectedStudyId(e.target.value)}
            disabled={studies.length === 0}
            className="px-3 py-1.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 max-w-[260px]"
          >
            {studies.length === 0 ? (
              <option value="">Belum ada kajian</option>
            ) : (
              studies.map((st) => (
                <option key={st.studyId} value={st.studyId}>
                  {st.tahunKajian} · {st.versiKajian} ({st.status}) — {st.title}
                </option>
              ))
            )}
          </select>
          {activeStudy && (
            <span
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-extrabold',
                activeStudy.status === 'Final'
                  ? 'bg-emerald-600 text-white'
                  : activeStudy.status === 'Review'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              )}
            >
              {activeStudy.status === 'Final' && <Lock size={10} />}
              {activeStudy.status}
            </span>
          )}
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border',
                active
                  ? 'bg-[#0072BC] text-white border-[#0072BC] shadow-sm'
                  : 'bg-white dark:bg-[#0E1A2E] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/40'
              )}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="corporate-card">
          <TableSkeleton rows={7} cols={6} />
        </div>
      ) : (
        <>
          {activeSubTab === 'dashboard' && (
            <WlaDashboardTab
              evaluation={evaluation}
              allBidangs={allBidangs}
              allJabatans={allJabatans}
              allGrades={allGrades}
              bidangFilter={bidangFilter}
              jabatanFilter={jabatanFilter}
              gradeFilter={gradeFilter}
              onChangeBidangFilter={setBidangFilter}
              onChangeJabatanFilter={setJabatanFilter}
              onChangeGradeFilter={setGradeFilter}
              canManage={canManage}
              hasAnyStudy={studies.length > 0}
              onSeedDefaultStudy={handleSeedStudy}
              onOpenImport={() => setImportModalOpen(true)}
              onNavigateTab={(t) => setActiveSubTab(t)}
            />
          )}

          {activeSubTab === 'structure' && (
            <WlaUnitStructureTab
              evaluation={evaluation}
              unitScope={unitScope}
              onSelectUnitScope={(sc) => setUnitScope(sc)}
              onDrillDown={(unit, bidang) => {
                setUnitScope(unit);
                setBidangFilter(bidang || 'ALL');
                setJabatanFilter('ALL');
                setActiveSubTab('master');
              }}
            />
          )}

          {activeSubTab === 'master' && (
            <WlaMasterTab
              evaluation={evaluation}
              allBidangs={allBidangs}
              allJabatans={allJabatans}
              allGrades={allGrades}
              bidangFilter={bidangFilter}
              jabatanFilter={jabatanFilter}
              gradeFilter={gradeFilter}
              onChangeBidangFilter={setBidangFilter}
              onChangeJabatanFilter={setJabatanFilter}
              onChangeGradeFilter={setGradeFilter}
              canManage={canManage}
              isLocked={isLocked}
              onAddActivity={() => {
                setEditingActivity(null);
                setActivityModalOpen(true);
              }}
              onEditActivity={(act) => {
                setEditingActivity(act);
                setActivityModalOpen(true);
              }}
              onDuplicateActivity={async (act) => {
                if (!activeStudyId) return;
                await duplicateActivity(activeStudyId, act);
              }}
              onDeleteActivity={deleteActivity}
              onOpenImport={() => setImportModalOpen(true)}
              onDownloadMasterExcel={() =>
                downloadWlaMasterWorkbook({
                  evaluation,
                  study: activeStudy,
                  workTimeParams: activeWorkTimeParams,
                })
              }
            />
          )}

          {activeSubTab === 'simulasi' &&
            (activeStudy ? (
              <WlaWorkTimeSimTab
                studyId={activeStudy.studyId}
                tahunKajian={activeStudy.tahunKajian}
                currentParams={activeWorkTimeParams}
                evaluation={evaluation}
                canManage={canManage}
                isLocked={isLocked}
                onSaveParams={saveWorkTimeParams}
              />
            ) : (
              <div className="corporate-card p-10 text-center space-y-3">
                <p className="text-sm font-extrabold text-[#173B65] dark:text-white">
                  Belum Ada Kajian WLA Aktif
                </p>
                <p className="text-xs text-slate-500">
                  Muat kajian standar UP Kapuas dari Dashboard WLA atau buat kajian baru di tab Kajian &amp; Versi untuk mengatur Simulasi Waktu Kerja.
                </p>
              </div>
            ))}

          {activeSubTab === 'comparison' && (
            <WlaHeadcountComparisonTab
              studyId={activeStudyId}
              evaluation={evaluation}
              canManage={canManage}
              onSyncToFtk={syncApprovedRecommendationsToFtk}
            />
          )}

          {activeSubTab === 'risk' && (
            <WlaRiskTab
              evaluation={evaluation}
              canManage={canManage}
              isLocked={isLocked}
              onAddRisk={() => {
                setEditingRisk(null);
                setRiskModalOpen(true);
              }}
              onEditRisk={(rk) => {
                setEditingRisk(rk);
                setRiskModalOpen(true);
              }}
              onDeleteRisk={deleteRiskItem}
              onOpenImport={() => setImportModalOpen(true)}
            />
          )}

          {activeSubTab === 'versioning' && (
            <WlaVersioningTab
              studies={studies}
              activeStudy={activeStudy}
              allActivities={activities}
              allParams={workTimeParamsList}
              employees={employees}
              ftkFormations={ftkFormations}
              auditLogs={auditLogs}
              canManage={canManage}
              isSuperAdmin={isSuperAdmin}
              onSelectStudy={setSelectedStudyId}
              onCreateStudy={createStudy}
              onCloneStudy={cloneStudyAsNewVersion}
              onUpdateStudyStatus={updateStudyMetadataAndStatus}
            />
          )}

          {activeSubTab === 'reports' && (
            <WlaReportTab
              evaluation={evaluation}
              study={activeStudy}
              workTimeParams={activeWorkTimeParams}
            />
          )}
        </>
      )}

      {/* Modals */}
      {activeStudy && (
        <>
          <WlaActivityModal
            open={activityModalOpen}
            editing={editingActivity}
            defaultUnit={defaultUnitForModal}
            nextNomorUrut={nextActNo}
            employees={employees}
            onOpenExcelImport={() => {
              setActivityModalOpen(false);
              setImportModalOpen(true);
            }}
            onClose={() => setActivityModalOpen(false)}
            onSave={async (input, existing) => {
              await saveActivity(activeStudy.studyId, input, existing);
            }}
          />

          <WlaRiskModal
            open={riskModalOpen}
            editing={editingRisk}
            defaultUnit={defaultUnitForModal}
            nextNomorUrut={nextRiskNo}
            knownPositions={allJabatans}
            onClose={() => setRiskModalOpen(false)}
            onSave={async (input, existing) => {
              await saveRiskItem(activeStudy.studyId, input, existing);
            }}
          />
        </>
      )}

      {canManage && (
        <WlaExcelImportModal
          open={importModalOpen}
          studyId={activeStudy?.studyId || ''}
          hasActiveStudy={Boolean(activeStudy)}
          studyTitle={
            activeStudy
              ? `${activeStudy.title} (${activeStudy.versiKajian})`
              : 'Buat Kajian WLA Baru dari File Excel'
          }
          existingActivities={studyActivities}
          onClose={() => setImportModalOpen(false)}
          onCommitImport={executeWlaWorkbookImport}
          onImportSuccess={(newStudyId) => setSelectedStudyId(newStudyId)}
        />
      )}
    </div>
  );
};

export default WlaModule;
