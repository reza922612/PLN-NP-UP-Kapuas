import React, { useEffect, useMemo, useState } from 'react';
import {
  Target,
  LayoutDashboard,
  Building2,
  Table2,
  CalendarRange,
  FileBarChart2,
  ShieldCheck,
  Upload,
  Plus,
  Layers,
} from 'lucide-react';
import {
  Employee,
  FtkFormationRecord,
  FtkWorkforcePlanItem,
  FtkWorkforceScenario,
} from '../../types';
import { FTK_UNITS, FTK_UNIT_SHORT_LABELS } from '../../data/ftkConstants';
import { useFtkPlanning } from '../../hooks/useFtkPlanning';
import {
  EvaluatedFtkFormation,
  FtkUnitScope,
  evaluateFtkWorkspace,
} from '../../lib/ftkEngine';
import { PageHeader, TableSkeleton } from '../common/DashboardUI';
import FtkDashboardTab from './FtkDashboardTab';
import FtkUnitTab from './FtkUnitTab';
import FtkMasterTab from './FtkMasterTab';
import FtkPlanningTab from './FtkPlanningTab';
import FtkAnalysisReportTab from './FtkAnalysisReportTab';
import FtkAdminSettingsTab from './FtkAdminSettingsTab';
import FtkFormationModal from './FtkFormationModal';
import FtkExcelImportModal from './FtkExcelImportModal';
import FtkPlanModal from './FtkPlanModal';
import FtkScenarioModal from './FtkScenarioModal';
import { cn } from '../../lib/utils';

interface FtkIdealModuleProps {
  employees: Employee[];
}

type FtkSubTab = 'dashboard' | 'units' | 'master' | 'planning' | 'analysis' | 'settings';

const SUB_TABS: { id: FtkSubTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'dashboard', label: 'Dashboard FTK', icon: LayoutDashboard },
  { id: 'units', label: 'Per Unit (5 Unit)', icon: Building2 },
  { id: 'master', label: 'Master FTK Ideal', icon: Table2 },
  { id: 'planning', label: 'Workforce Planning 2026–2027', icon: CalendarRange },
  { id: 'analysis', label: 'Analisis & Laporan', icon: FileBarChart2 },
  { id: 'settings', label: 'Referensi & Audit', icon: ShieldCheck },
];

const FtkIdealModule: React.FC<FtkIdealModuleProps> = ({ employees }) => {
  const {
    formations,
    scenarios,
    plans,
    masterConfig,
    auditLogs,
    loading,
    canManage,
    saveFormation,
    deleteFormation,
    seedDefaultFormations,
    saveScenario,
    deleteScenario,
    saveWorkforcePlan,
    deleteWorkforcePlan,
    saveMasterConfig,
    executeWorkbookImport,
  } = useFtkPlanning(true);

  const [activeSubTab, setActiveSubTab] = useState<FtkSubTab>('dashboard');
  const [unitScope, setUnitScope] = useState<FtkUnitScope>('ALL');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('');

  // Modal states
  const [formationModalOpen, setFormationModalOpen] = useState(false);
  const [editingFormation, setEditingFormation] = useState<FtkFormationRecord | null>(null);
  const [prefillFormation, setPrefillFormation] = useState<Partial<FtkFormationRecord> | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<FtkWorkforcePlanItem | null>(null);
  const [defaultPlanFormation, setDefaultPlanFormation] = useState<EvaluatedFtkFormation | null>(null);

  const [scenarioModalOpen, setScenarioModalOpen] = useState(false);
  const [editingScenario, setEditingScenario] = useState<FtkWorkforceScenario | null>(null);

  useEffect(() => {
    if (scenarios.length === 0) return;
    if (!selectedScenarioId || !scenarios.some((s) => s.scenarioId === selectedScenarioId)) {
      const baseline = scenarios.find((s) => s.isBaseline) || scenarios[0];
      setSelectedScenarioId(baseline.scenarioId);
    }
  }, [scenarios, selectedScenarioId]);

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.scenarioId === selectedScenarioId) || scenarios[0],
    [scenarios, selectedScenarioId]
  );

  const evaluation = useMemo(
    () =>
      evaluateFtkWorkspace({
        formations,
        employees,
        plans,
        scenarios,
        unitScope,
        selectedScenarioId: activeScenario?.scenarioId || '',
      }),
    [formations, employees, plans, scenarios, unitScope, activeScenario]
  );

  const nextNomorUrut = useMemo(
    () => formations.reduce((max, f) => Math.max(max, f.nomorUrut || 0), 0) + 1,
    [formations]
  );

  const handleOpenAddFormation = (prefill?: Partial<FtkFormationRecord>) => {
    setEditingFormation(null);
    setPrefillFormation(prefill || null);
    setFormationModalOpen(true);
  };

  const handleOpenEditFormation = (formation: FtkFormationRecord) => {
    setPrefillFormation(null);
    setEditingFormation(formation);
    setFormationModalOpen(true);
  };

  const handleQuickCreatePlan = (ev: EvaluatedFtkFormation) => {
    setEditingPlan(null);
    setDefaultPlanFormation(ev);
    setPlanModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="FTK Ideal Pegawai – Workforce Planning & Gap Analysis"
        subtitle="Perencanaan Formasi Tenaga Kerja Ideal UP Kapuas & 4 Unit Layanan terintegrasi langsung dengan Data Pegawai SIMAP"
        icon={Target}
        badge="2026–2027"
        actions={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
              >
                <Upload size={14} />
                Impor Excel FTK
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddFormation()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-xs transition-colors"
              >
                <Plus size={14} />
                Tambah Formasi
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Unit Scope & Active Scenario Control Bar */}
      <div className="corporate-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Unit Selector Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setUnitScope('ALL')}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-bold transition-all',
              unitScope === 'ALL'
                ? 'bg-[#173B65] text-white shadow-xs'
                : 'bg-[#F4F8FB] dark:bg-[#091426] text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
            )}
          >
            UP Kapuas Keseluruhan
          </button>
          {FTK_UNITS.map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => setUnitScope(unit)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all',
                unitScope === unit
                  ? 'bg-[#0072BC] text-white shadow-xs'
                  : 'bg-[#F4F8FB] dark:bg-[#091426] text-slate-600 dark:text-slate-300 hover:bg-[#EAF6FC]'
              )}
            >
              {FTK_UNIT_SHORT_LABELS[unit]}
            </button>
          ))}
        </div>

        {/* Scenario Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          <Layers size={15} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Skenario:
          </span>
          <select
            value={activeScenario?.scenarioId || ''}
            onChange={(e) => setSelectedScenarioId(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
          >
            {scenarios.map((sc) => (
              <option key={sc.scenarioId} value={sc.scenarioId}>
                {sc.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sub-Module Navigation Tabs */}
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

      {/* Active Workspace View */}
      {loading ? (
        <div className="corporate-card">
          <TableSkeleton rows={7} cols={6} />
        </div>
      ) : (
        <>
          {activeSubTab === 'dashboard' && (
            <FtkDashboardTab
              evaluation={evaluation}
              canManage={canManage}
              onOpenImport={() => setImportModalOpen(true)}
              onSeedTemplates={async () => {
                await seedDefaultFormations();
              }}
              onNavigateMaster={() => setActiveSubTab('master')}
            />
          )}

          {activeSubTab === 'units' && (
            <FtkUnitTab
              evaluation={evaluation}
              unitScope={unitScope}
              onSelectUnitScope={(scope) => setUnitScope(scope)}
            />
          )}

          {activeSubTab === 'master' && (
            <FtkMasterTab
              evaluation={evaluation}
              canManage={canManage}
              onAddFormation={handleOpenAddFormation}
              onEditFormation={handleOpenEditFormation}
              onDeleteFormation={deleteFormation}
              onOpenImport={() => setImportModalOpen(true)}
              onSeedTemplates={async () => {
                await seedDefaultFormations();
              }}
              onQuickCreatePlan={handleQuickCreatePlan}
            />
          )}

          {activeSubTab === 'planning' && (
            <FtkPlanningTab
              evaluation={evaluation}
              scenarios={scenarios}
              selectedScenarioId={activeScenario?.scenarioId || ''}
              onSelectScenario={setSelectedScenarioId}
              canManage={canManage}
              onAddScenario={() => {
                setEditingScenario(null);
                setScenarioModalOpen(true);
              }}
              onEditScenario={(sc) => {
                setEditingScenario(sc);
                setScenarioModalOpen(true);
              }}
              onDeleteScenario={deleteScenario}
              onAddPlan={() => {
                setEditingPlan(null);
                setDefaultPlanFormation(null);
                setPlanModalOpen(true);
              }}
              onEditPlan={(plan) => {
                setDefaultPlanFormation(null);
                setEditingPlan(plan);
                setPlanModalOpen(true);
              }}
              onDeletePlan={deleteWorkforcePlan}
            />
          )}

          {activeSubTab === 'analysis' && (
            <FtkAnalysisReportTab
              evaluation={evaluation}
              scenarioName={activeScenario?.name || 'Skenario Baseline 2026–2027'}
            />
          )}

          {activeSubTab === 'settings' && (
            <FtkAdminSettingsTab
              masterConfig={masterConfig}
              auditLogs={auditLogs}
              canManage={canManage}
              onSaveMasterConfig={saveMasterConfig}
            />
          )}
        </>
      )}

      {/* Modals */}
      <FtkFormationModal
        open={formationModalOpen}
        editing={editingFormation}
        prefill={prefillFormation}
        defaultUnit={unitScope === 'ALL' ? 'UP Kapuas' : unitScope}
        nextNomorUrut={nextNomorUrut}
        employees={employees}
        masterConfig={masterConfig}
        onClose={() => {
          setFormationModalOpen(false);
          setEditingFormation(null);
          setPrefillFormation(null);
        }}
        onOpenExcelImport={() => {
          setFormationModalOpen(false);
          setEditingFormation(null);
          setPrefillFormation(null);
          setImportModalOpen(true);
        }}
        onSave={saveFormation}
      />

      <FtkExcelImportModal
        open={importModalOpen}
        existingFormations={formations}
        scenarios={scenarios}
        selectedScenarioId={activeScenario?.scenarioId || ''}
        onClose={() => setImportModalOpen(false)}
        onCommitImport={executeWorkbookImport}
      />

      <FtkPlanModal
        open={planModalOpen}
        editing={editingPlan}
        scenarioId={activeScenario?.scenarioId || ''}
        evaluatedFormations={evaluation.evaluatedFormations}
        employees={employees}
        masterConfig={masterConfig}
        defaultFormation={defaultPlanFormation}
        onClose={() => {
          setPlanModalOpen(false);
          setEditingPlan(null);
          setDefaultPlanFormation(null);
        }}
        onSave={saveWorkforcePlan}
      />

      <FtkScenarioModal
        open={scenarioModalOpen}
        editing={editingScenario}
        onClose={() => {
          setScenarioModalOpen(false);
          setEditingScenario(null);
        }}
        onSave={async (data, existing) => {
          const id = await saveScenario(data, existing);
          if (id) setSelectedScenarioId(id);
        }}
      />
    </div>
  );
};

export default FtkIdealModule;
