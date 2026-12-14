import React, { useEffect, useMemo, useState } from 'react';
import {
  Gauge,
  LayoutDashboard,
  GitBranch,
  Table2,
  Sliders,
  Users,
  ShieldAlert,
  BookOpen,
  GitCommit,
  FileBarChart2,
  Upload,
  Plus,
  Layers,
  Lock,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  Employee,
  SppdUnitWork,
  WlaActivity,
  WlaHeadcountMode,
  WlaRiskItem,
} from '../../types';
import {
  WLA_ACTIVITY_CATEGORIES,
  WLA_PLANT_LOCATIONS,
  WLA_STUDY_STATUS_META,
  WLA_UNIT_LAYANAN_LIST,
  WLA_UNIT_SHORT_LABELS,
  getPlantsForWlaUnit,
} from '../../data/wlaConstants';
import { useWla } from '../../hooks/useWla';
import { useTad } from '../../hooks/useTad';
import {
  WlaUnitScope,
  evaluateWlaWorkspace,
  matchesWlaUnitScope,
} from '../../lib/wlaEngine';
import { downloadWlaMasterWorkbook } from '../../lib/wlaExport';
import { PageHeader, TableSkeleton } from '../common/DashboardUI';
import WlaDashboardTab from './WlaDashboardTab';
import WlaUnitStructureTab from './WlaUnitStructureTab';
import WlaMasterTab from './WlaMasterTab';
import WlaWorkTimeSimTab from './WlaWorkTimeSimTab';
import WlaHeadcountComparisonTab from './WlaHeadcountComparisonTab';
import WlaRiskTab from './WlaRiskTab';
import WlaKajianTab from './WlaKajianTab';
import WlaVersioningTab from './WlaVersioningTab';
import WlaReportTab from './WlaReportTab';
import WlaActivityModal from './WlaActivityModal';
import WlaRiskModal from './WlaRiskModal';
import WlaExcelImportModal from './WlaExcelImportModal';
import { cn } from '../../lib/utils';

interface WlaModuleProps {
  employees: Employee[];
}

export type WlaSubTab =
  | 'dashboard'
  | 'structure'
  | 'master'
  | 'simulasi'
  | 'comparison'
  | 'risk'
  | 'kajian'
  | 'versioning'
  | 'reports';

const SUB_TABS: {
  id: WlaSubTab;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard WLA', icon: LayoutDashboard },
  { id: 'structure', label: 'Struktur Unit & Bidang', icon: GitBranch },
  { id: 'master', label: 'Rekap Aktivitas', icon: Table2 },
  { id: 'simulasi', label: 'Simulasi Waktu Kerja', icon: Sliders },
  { id: 'comparison', label: 'Kebutuhan SDM & FTK', icon: Users },
  { id: 'risk', label: 'Analisis Risiko', icon: ShieldAlert },
  { id: 'kajian', label: 'Kajian & Rekomendasi SDM', icon: BookOpen },
  { id: 'versioning', label: 'Versi & Audit', icon: GitCommit },
  { id: 'reports', label: 'Laporan & Ekspor', icon: FileBarChart2 },
];

const HEADCOUNT_MODE_OPTIONS: { id: WlaHeadcountMode; label: string }[] = [
  { id: 'gabungan', label: 'PLN + TAD' },
  { id: 'pln', label: 'Pegawai PLN' },
  { id: 'tad', label: 'TAD Saja' },
];

const WlaModule: React.FC<WlaModuleProps> = ({ employees }) => {
  const {
    studies,
    workTimeParamsList,
    activities,
    risks,
    recommendations,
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
    saveActivitiesBatch,
    duplicateActivity,
    deleteActivity,
    saveRiskItem,
    deleteRiskItem,
    saveRecommendation,
    executeWlaWorkbookImport,
    syncApprovedRecommendationsToFtk,
    resetStudyToZero,
  } = useWla(true);

  const { records: tadEmployees } = useTad(true);

  const [activeSubTab, setActiveSubTab] = useState<WlaSubTab>('dashboard');
  const [selectedStudyId, setSelectedStudyId] = useState<string>('');
  const [unitScope, setUnitScope] = useState<WlaUnitScope>('ALL');
  const [headcountMode, setHeadcountMode] = useState<WlaHeadcountMode>('gabungan');
  const [bidangFilter, setBidangFilter] = useState('ALL');
  const [jabatanFilter, setJabatanFilter] = useState('ALL');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [lokasiFilter, setLokasiFilter] = useState('ALL');
  const [kategoriFilter, setKategoriFilter] = useState('ALL');

  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<WlaActivity | null>(null);

  const [riskModalOpen, setRiskModalOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<WlaRiskItem | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetTargetScope, setResetTargetScope] = useState<'ALL' | 'CURRENT_UNIT'>('ALL');
  const [resetting, setResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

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

  const studyRecommendations = useMemo(
    () => recommendations.filter((r) => r.studyId === activeStudyId),
    [recommendations, activeStudyId]
  );

  const allBidangs = useMemo(
    () =>
      Array.from(
        new Set(
          studyActivities
            .filter((a) => matchesWlaUnitScope(a.unitKerja, unitScope))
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
            .filter((a) => matchesWlaUnitScope(a.unitKerja, unitScope))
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
            .filter((a) => matchesWlaUnitScope(a.unitKerja, unitScope))
            .map((a) => a.positionGrade)
            .filter((g) => g && g !== '-')
        )
      ).sort(),
    [studyActivities, unitScope]
  );

  const allLokasis = useMemo(() => {
    const fromActivities = studyActivities
      .filter((a) => matchesWlaUnitScope(a.unitKerja, unitScope))
      .map((a) => a.lokasiPembangkit)
      .filter((x): x is string => Boolean(x && x.trim()));
    const fromConstants = getPlantsForWlaUnit(unitScope);
    return Array.from(new Set([...fromConstants, ...fromActivities]));
  }, [studyActivities, unitScope]);

  const allKategoris = useMemo(() => {
    const fromActivities = studyActivities
      .filter((a) => matchesWlaUnitScope(a.unitKerja, unitScope))
      .map((a) => a.kategoriAktivitas)
      .filter((x): x is string => Boolean(x && x.trim()));
    return Array.from(new Set([...WLA_ACTIVITY_CATEGORIES, ...fromActivities]));
  }, [studyActivities, unitScope]);

  const evaluation = useMemo(
    () =>
      evaluateWlaWorkspace({
        activities: studyActivities,
        workTimeParams: activeWorkTimeParams,
        risks: studyRisks,
        employees,
        tadEmployees,
        ftkFormations,
        persistedRecommendations: studyRecommendations,
        unitScope,
        headcountMode,
        bidangFilter,
        jabatanFilter,
        gradeFilter,
        lokasiFilter,
        kategoriFilter,
      }),
    [
      studyActivities,
      activeWorkTimeParams,
      studyRisks,
      employees,
      tadEmployees,
      ftkFormations,
      studyRecommendations,
      unitScope,
      headcountMode,
      bidangFilter,
      jabatanFilter,
      gradeFilter,
      lokasiFilter,
      kategoriFilter,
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
    unitScope === 'ALL' || unitScope === 'KANTOR_UP' ? 'UP Kapuas' : unitScope;

  const handleSeedStudy = async () => {
    const newId = await seedDefaultStudy();
    if (newId) setSelectedStudyId(newId);
  };

  const handleScopeSelect = (nextScope: WlaUnitScope) => {
    setUnitScope(nextScope);
    setBidangFilter('ALL');
    setJabatanFilter('ALL');
    setLokasiFilter('ALL');
  };

  const hasStudyItems =
    studyActivities.length > 0 || studyRisks.length > 0 || studyRecommendations.length > 0;

  const openResetDialog = () => {
    setResetTargetScope(unitScope === 'ALL' ? 'ALL' : 'CURRENT_UNIT');
    setResetDialogOpen(true);
  };

  const resetScopeCounts = useMemo(() => {
    const scope = resetTargetScope === 'CURRENT_UNIT' ? unitScope : 'ALL';
    const match = (u: SppdUnitWork) => {
      if (scope === 'ALL') return true;
      if (scope === 'KANTOR_UP') return u === 'UP Kapuas';
      return u === scope;
    };
    return {
      activities: studyActivities.filter((a) => match(a.unitKerja)).length,
      risks: studyRisks.filter((r) => match(r.unitKerja)).length,
      recommendations: studyRecommendations.filter((rec) => match(rec.unitKerja)).length,
    };
  }, [resetTargetScope, unitScope, studyActivities, studyRisks, studyRecommendations]);

  const handleConfirmReset = async () => {
    if (!activeStudyId) return;
    setResetting(true);
    try {
      const targetUnit = resetTargetScope === 'CURRENT_UNIT' ? unitScope : 'ALL';
      const result = await resetStudyToZero(activeStudyId, { unitKerja: targetUnit });
      setBidangFilter('ALL');
      setJabatanFilter('ALL');
      setGradeFilter('ALL');
      setLokasiFilter('ALL');
      setKategoriFilter('ALL');
      setResetDialogOpen(false);
      setResetNotice(
        `Data WLA berhasil direset ke 0 (${result.deletedActivities} aktivitas, ${result.deletedRisks} risiko, ${result.deletedRecommendations} rekomendasi dihapus).`
      );
    } finally {
      setResetting(false);
    }
  };

  const statusMeta = activeStudy ? WLA_STUDY_STATUS_META[activeStudy.status] : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Work Load Analysis – Analisis Beban Kerja dan Kebutuhan Tenaga Kerja"
        subtitle="Integrasi beban kerja, simulasi waktu kerja efektif, pembanding Pegawai PLN & TAD, analisis risiko, serta Kajian Kebutuhan SDM UP Kapuas"
        icon={Gauge}
        badge={activeStudy ? `${activeStudy.tahunKajian} · ${activeStudy.versiKajian}` : 'WLA SIMAP'}
        actions={
          canManage && (!activeStudy || !isLocked) ? (
            <div className="flex flex-wrap items-center gap-2">
              {activeStudy && hasStudyItems && (
                <button
                  type="button"
                  onClick={openResetDialog}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw size={14} />
                  Reset ke 0
                </button>
              )}
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus size={14} />
                  Tambah Aktivitas
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {resetNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{resetNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setResetNotice('')}
            className="text-[11px] font-bold px-2 py-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Unit Scope, Headcount Mode & Active Kajian/Version Control Bar */}
      <div className="corporate-card p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleScopeSelect('ALL')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0',
                unitScope === 'ALL'
                  ? 'bg-[#173B65] text-white shadow-xs'
                  : 'bg-[#F4F8FB] dark:bg-[#091426] text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
              )}
            >
              Konsolidasi UP Kapuas
            </button>
            <button
              type="button"
              onClick={() => handleScopeSelect('KANTOR_UP')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0',
                unitScope === 'KANTOR_UP'
                  ? 'bg-[#0072BC] text-white shadow-xs'
                  : 'bg-[#F4F8FB] dark:bg-[#091426] text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
              )}
            >
              Kantor UP Kapuas
            </button>
            {WLA_UNIT_LAYANAN_LIST.map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => handleScopeSelect(unit)}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0',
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
            {activeStudy && statusMeta && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap shrink-0',
                  statusMeta.colorClass
                )}
              >
                {activeStudy.status === 'Final' && <Lock size={10} />}
                {statusMeta.label}
              </span>
            )}
          </div>
        </div>

        {/* Mode Pembanding Existing (PLN + TAD / PLN / TAD) & Plant Summary */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pembanding Existing:
            </span>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-[11px] font-bold">
              {HEADCOUNT_MODE_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setHeadcountMode(m.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0',
                    headcountMode === m.id
                      ? 'bg-[#0072BC] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              PLN Aktif: <strong className="text-[#173B65] dark:text-white">{evaluation.kpis.totalExistingPln}</strong>
            </span>
            <span>·</span>
            <span>
              TAD Aktif: <strong className="text-[#0072BC] dark:text-[#72C8F1]">{evaluation.kpis.totalExistingTad}</strong>
            </span>
            {unitScope !== 'ALL' && unitScope !== 'KANTOR_UP' && WLA_PLANT_LOCATIONS[unitScope] && (
              <>
                <span>·</span>
                <span>Pembangkit: {WLA_PLANT_LOCATIONS[unitScope].join(', ')}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Org validation alert if Bidang outside Data Pegawai SIMAP */}
      {evaluation.orgWarnings.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <div className="space-y-1">
            <p className="font-extrabold">
              Peringatan Kesesuaian Struktur Organisasi Data Pegawai SIMAP ({evaluation.orgWarnings.length} Bidang)
            </p>
            <ul className="list-disc pl-4 text-[11px] space-y-0.5">
              {evaluation.orgWarnings.slice(0, 4).map((w, idx) => (
                <li key={idx}>
                  {w.message} ({w.activityCount} aktivitas)
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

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
                'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all border',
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
              allLokasis={allLokasis}
              allKategoris={allKategoris}
              bidangFilter={bidangFilter}
              jabatanFilter={jabatanFilter}
              gradeFilter={gradeFilter}
              lokasiFilter={lokasiFilter}
              kategoriFilter={kategoriFilter}
              onChangeBidangFilter={setBidangFilter}
              onChangeJabatanFilter={setJabatanFilter}
              onChangeGradeFilter={setGradeFilter}
              onChangeLokasiFilter={setLokasiFilter}
              onChangeKategoriFilter={setKategoriFilter}
              canManage={canManage}
              hasAnyStudy={studies.length > 0}
              totalStudyActivities={studyActivities.length}
              onSeedDefaultStudy={handleSeedStudy}
              onOpenImport={() => setImportModalOpen(true)}
              onAddActivity={
                activeStudy && !isLocked
                  ? () => {
                      setEditingActivity(null);
                      setActivityModalOpen(true);
                    }
                  : undefined
              }
              onNavigateTab={(t) => setActiveSubTab(t)}
            />
          )}

          {activeSubTab === 'structure' && (
            <WlaUnitStructureTab
              evaluation={evaluation}
              unitScope={unitScope}
              onSelectUnitScope={(sc) => handleScopeSelect(sc)}
              onDrillDown={(unit, bidang) => {
                setUnitScope(unit);
                setBidangFilter(bidang || 'ALL');
                setJabatanFilter('ALL');
                setLokasiFilter('ALL');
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
              allLokasis={allLokasis}
              allKategoris={allKategoris}
              bidangFilter={bidangFilter}
              jabatanFilter={jabatanFilter}
              gradeFilter={gradeFilter}
              lokasiFilter={lokasiFilter}
              kategoriFilter={kategoriFilter}
              onChangeBidangFilter={setBidangFilter}
              onChangeJabatanFilter={setJabatanFilter}
              onChangeGradeFilter={setGradeFilter}
              onChangeLokasiFilter={setLokasiFilter}
              onChangeKategoriFilter={setKategoriFilter}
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
              onResetToZero={openResetDialog}
              hasStudyItems={hasStudyItems}
              onDownloadMasterExcel={() =>
                downloadWlaMasterWorkbook({
                  evaluation,
                  study: activeStudy,
                  workTimeParams: activeWorkTimeParams,
                  recommendations: studyRecommendations,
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
                  Muat kajian standar UP Kapuas dari Dashboard WLA atau buat kajian baru di tab Versi &amp; Audit untuk mengatur Simulasi Waktu Kerja.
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

          {activeSubTab === 'kajian' && (
            <WlaKajianTab
              study={activeStudy}
              workTimeParams={activeWorkTimeParams}
              evaluation={evaluation}
              recommendations={studyRecommendations}
              canManage={canManage}
              isLocked={isLocked}
              onSaveRecommendation={saveRecommendation}
            />
          )}

          {activeSubTab === 'versioning' && (
            <WlaVersioningTab
              studies={studies}
              activeStudy={activeStudy}
              allActivities={activities}
              allParams={workTimeParamsList}
              employees={employees}
              tadEmployees={tadEmployees}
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
              recommendations={studyRecommendations}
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
            tadEmployees={tadEmployees}
            onOpenExcelImport={() => {
              setActivityModalOpen(false);
              setImportModalOpen(true);
            }}
            onClose={() => setActivityModalOpen(false)}
            onSave={async (input, existing) => {
              await saveActivity(activeStudy.studyId, input, existing);
            }}
            onSaveBatch={async (inputs) => {
              await saveActivitiesBatch(activeStudy.studyId, inputs);
            }}
          />

          <WlaRiskModal
            open={riskModalOpen}
            editing={editingRisk}
            defaultUnit={defaultUnitForModal}
            nextNomorUrut={nextRiskNo}
            knownPositions={allJabatans}
            jabatanEvaluations={evaluation.jabatanEvaluations}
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
          defaultScopeUnit={defaultUnitForModal}
          onClose={() => setImportModalOpen(false)}
          onCommitImport={executeWlaWorkbookImport}
          onImportSuccess={(newStudyId) => setSelectedStudyId(newStudyId)}
        />
      )}

      {resetDialogOpen && activeStudy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-300 flex items-center justify-center shrink-0">
                <RotateCcw size={18} />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                  Reset Data WLA ke 0
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeStudy.title} ({activeStudy.versiKajian})
                </p>
              </div>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Tindakan ini akan mengosongkan aktivitas pekerjaan, analisis risiko, dan usulan
                rekomendasi SDM sehingga total aktivitas, workhour, dan kebutuhan personel WLA kembali{' '}
                <strong>0</strong>. Parameter waktu kerja efektif dan riwayat kajian tetap tersimpan.
              </p>

              {unitScope !== 'ALL' && (
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Pilih Cakupan Reset
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setResetTargetScope('CURRENT_UNIT')}
                      className={cn(
                        'p-3 rounded-xl border text-left transition-all',
                        resetTargetScope === 'CURRENT_UNIT'
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      )}
                    >
                      <p className="font-extrabold">
                        Unit Terpilih (
                        {unitScope === 'KANTOR_UP'
                          ? 'Kantor UP Kapuas'
                          : WLA_UNIT_SHORT_LABELS[unitScope] || unitScope}
                        )
                      </p>
                      <p className="text-[10.5px] opacity-80 mt-0.5">
                        Reset unit aktif saat ini saja ke 0
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResetTargetScope('ALL')}
                      className={cn(
                        'p-3 rounded-xl border text-left transition-all',
                        resetTargetScope === 'ALL'
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      )}
                    >
                      <p className="font-extrabold">Seluruh Kajian (Semua Unit)</p>
                      <p className="text-[10.5px] opacity-80 mt-0.5">
                        Kosongkan semua unit UP Kapuas ke 0
                      </p>
                    </button>
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200/80 dark:border-red-900/60 space-y-1 tabular-nums">
                <p className="text-[11px] font-extrabold text-red-800 dark:text-red-200">
                  Ringkasan data yang akan dikosongkan ke 0:
                </p>
                <p className="text-[11px] text-red-700 dark:text-red-300">
                  • <strong>{resetScopeCounts.activities}</strong> aktivitas rekap WLA
                  <br />• <strong>{resetScopeCounts.risks}</strong> item analisis risiko beban kerja
                  <br />• <strong>{resetScopeCounts.recommendations}</strong> catatan rekomendasi SDM
                </p>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#091426] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetDialogOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  resetting ||
                  (resetScopeCounts.activities === 0 &&
                    resetScopeCounts.risks === 0 &&
                    resetScopeCounts.recommendations === 0)
                }
                onClick={handleConfirmReset}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {resetting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Mereset ke 0...
                  </>
                ) : (
                  <>
                    <RotateCcw size={14} />
                    Ya, Reset ke 0
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WlaModule;
