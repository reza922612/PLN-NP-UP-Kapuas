import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEmployees } from '../../hooks/useEmployees';
import { useAuth } from '../../context/AuthContext';
import { useOrgStructures } from '../../hooks/useOrgStructures';
import {
  Users,
  User,
  ShieldCheck,
  Building2,
  Trophy,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Mail,
  Phone,
  ExternalLink,
  X,
  GitFork,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  UserCheck,
  ArrowUpRight,
  FileImage,
  FileText,
  Loader2,
  AlertCircle,
  Printer,
  Maximize2,
  Minimize2,
  Scan,
  LayoutGrid,
  Briefcase,
  UserPlus,
  Move,
  Edit3,
  Save,
  History,
  RefreshCw,
  Eye,
  EyeOff,
  Trash2,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Plus,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Employee,
  OrgPositionCategoryItem,
  OrgStructureConfig,
  OrgStructureMode,
  OrgStructureNodeItem,
  OrgStructureRevision,
  SppdUnitWork,
} from '../../types';
import { cn } from '../../lib/utils';
import { PageHeader, EmptyState, CardGridSkeleton, ConfirmDialog } from '../common/DashboardUI';
import { StoredImage } from '../common/StoredFileUI';
import { ExportOrgTreeNode } from '../../lib/orgChartExport';
import {
  DEFAULT_ORG_POSITION_CATEGORIES,
  ORG_UNITS,
  ExpectedStructuralSlot,
  buildDefaultNodesFromEmployees,
  findUnitLeader,
  findVacantSlotsForUnit,
  getBidangAccent,
  getRoleTierLabel,
  getRoleTierRank,
  getSafeStoredPhotoUrl,
  inferCategoryFromJabatan,
  isEmployeeActiveInOrg,
  isExecutiveTitle,
  resolveEmployeeBidang,
  resolveEmployeeUnit,
  wouldNodeCreateCycle,
} from '../../data/orgUnits';
import { getBidangOptionsByUnit } from '../../data/mutationConstants';
import {
  buildUpKapuasHierarchyModel,
  chunkColumnsIntoBalancedRows,
} from '../../data/upKapuasLayout';
import OrgOverviewSection, { UnitOverviewSummary } from './OrgOverviewSection';
import OrgPositionModal from './OrgPositionModal';
import OrgCategoryManagerModal from './OrgCategoryManagerModal';
import OrgRevisionHistoryModal from './OrgRevisionHistoryModal';
import OrgExportPreviewModal from './OrgExportPreviewModal';

interface OrgStructureProps {
  onSelectEmployee?: (emp: Employee) => void;
}

type OrgNavTab = 'OVERVIEW' | SppdUnitWork;
type OrgViewMode = 'tree' | 'bidang' | 'tiers';

interface OrgTreeNode {
  key: string;
  employee: Employee;
  nodeItem?: OrgStructureNodeItem;
  isVirtual?: boolean;
  isVacantNode?: boolean;
  externalSupervisorLabel?: string;
  children: OrgTreeNode[];
  matchesFilter: boolean;
}

const countSubtreeDescendants = (node: OrgTreeNode): number => {
  let total = node.children.length;
  for (const child of node.children) {
    total += countSubtreeDescendants(child);
  }
  return total;
};

const nodeItemToEmployee = (
  node: OrgStructureNodeItem,
  byId: Map<string, Employee>
): Employee => {
  const linked = node.employeeId ? byId.get(node.employeeId) : undefined;
  if (linked && node.status !== 'Kosong') {
    return {
      ...linked,
      id: node.nodeId,
      fullName: node.displayName || linked.fullName,
      jabatanLengkap: node.positionTitle || linked.jabatanLengkap,
      bidang: node.bidang || resolveEmployeeBidang(linked),
      nip: node.nip || linked.nip,
      unitPelaksana: node.unitId || linked.unitPelaksana,
      photoUrl: linked.photoUrl || node.photoUrl || undefined,
    };
  }

  return {
    id: node.nodeId,
    fullName: node.status === 'Kosong' ? node.displayName || 'Posisi Kosong' : node.displayName,
    nip: node.nip || '-',
    unitPelaksana: node.unitId,
    subUnit: '',
    bidang: node.bidang || 'Penempatan Umum',
    jabatanLengkap: node.positionTitle || 'Staf Pelaksana',
    personGrade: '-',
    positionGrade: '-',
    tanggalMasuk: '',
    tanggalCalonPegawai: '',
    emailKorporat: linked?.emailKorporat || '',
    alamatLengkap: linked?.alamatLengkap || '',
    tanggalLahir: '',
    tanggalMulaiJabatan: '',
    tanggalPengangkatan: '',
    tanggalPensiunNormal: '',
    jenisKelamin: linked?.jenisKelamin || 'Laki-laki',
    agama: '',
    noTelepon: linked?.noTelepon || '',
    noNPWP: '',
    noKTP: '',
    noBPJSKesehatan: '',
    noBPJSKetenagakerjaan: '',
    pendidikanTerakhir: '',
    status: linked?.status || 'Pegawai Organik',
    perusahaan: 'PT PLN Nusantara Power',
    photoUrl: node.photoUrl || undefined,
    createdAt: null,
    updatedAt: null,
  };
};

const buildEffectiveNodesForUnit = (
  unitId: SppdUnitWork,
  config: OrgStructureConfig | undefined,
  allActiveEmployees: Employee[],
  unitEmployees: Employee[]
): {
  mode: OrgStructureMode;
  categories: OrgPositionCategoryItem[];
  nodes: OrgStructureNodeItem[];
  excludedEmployeeIds: string[];
} => {
  const categories =
    config?.categories && config.categories.length > 0
      ? config.categories
      : DEFAULT_ORG_POSITION_CATEGORIES;
  const mode: OrgStructureMode = config?.mode || 'employee_data';
  const excludedIds = new Set(config?.excludedEmployeeIds || []);

  if (!config) {
    return {
      mode: 'employee_data',
      categories,
      nodes: buildDefaultNodesFromEmployees(unitId, allActiveEmployees, unitEmployees, categories),
      excludedEmployeeIds: [],
    };
  }

  if (mode === 'custom_structure') {
    return {
      mode,
      categories,
      nodes: [...(config.nodes || [])].sort(
        (a, b) => a.tierRank - b.tierRank || a.sortOrder - b.sortOrder
      ),
      excludedEmployeeIds: config.excludedEmployeeIds || [],
    };
  }

  // Mode Data Pegawai: start from active unit employees (excluding hidden), merge saved overrides by employeeId, plus any manual/vacant nodes
  const visibleUnitEmps = unitEmployees.filter((e) => !e.id || !excludedIds.has(e.id));
  const baseEmployeeNodes = buildDefaultNodesFromEmployees(
    unitId,
    allActiveEmployees,
    visibleUnitEmps,
    categories
  );

  const savedByNodeId = new Map<string, OrgStructureNodeItem>();
  const savedByEmpId = new Map<string, OrgStructureNodeItem>();
  const extraManualNodes: OrgStructureNodeItem[] = [];

  (config.nodes || []).forEach((n) => {
    savedByNodeId.set(n.nodeId, n);
    if (n.employeeId && !n.allowDuplicateEmployee) {
      savedByEmpId.set(n.employeeId, n);
    } else if (!n.employeeId || n.allowDuplicateEmployee) {
      extraManualNodes.push(n);
    }
  });

  const mergedEmployeeNodes = baseEmployeeNodes.map((baseNode) => {
    const saved =
      savedByNodeId.get(baseNode.nodeId) ||
      (baseNode.employeeId ? savedByEmpId.get(baseNode.employeeId) : undefined);
    if (!saved) return baseNode;

    return {
      ...baseNode,
      ...saved,
      nodeId: saved.nodeId || baseNode.nodeId,
      unitId,
      nip: saved.nip || baseNode.nip,
      photoUrl: baseNode.photoUrl || saved.photoUrl || null,
      refJabatanResmi: baseNode.refJabatanResmi,
      refBidangResmi: baseNode.refBidangResmi,
      refUnitResmi: baseNode.refUnitResmi,
    };
  });

  // Preserve manual/vacant nodes whose nodeId wasn't already merged
  const mergedIdSet = new Set(mergedEmployeeNodes.map((n) => n.nodeId));
  const additional = extraManualNodes.filter((n) => !mergedIdSet.has(n.nodeId));

  const combined = [...mergedEmployeeNodes, ...additional].sort(
    (a, b) => a.tierRank - b.tierRank || a.sortOrder - b.sortOrder
  );

  return {
    mode: 'employee_data',
    categories,
    nodes: combined,
    excludedEmployeeIds: config.excludedEmployeeIds || [],
  };
};

const OrgStructure: React.FC<OrgStructureProps> = ({ onSelectEmployee }) => {
  const { employees, loading: empLoading } = useEmployees();
  const { user, profile } = useAuth();
  const {
    configByUnit,
    getRevisionsForUnit,
    loading: orgLoading,
    saveUnitOrgStructure,
    rollbackUnitOrgStructure,
  } = useOrgStructures();

  const loading = empLoading || orgLoading;
  const canManage = profile?.role === 'admin' || profile?.role === 'super_admin';

  // Primary unit navigation: Overview + 5 separated units
  const [selectedTab, setSelectedTab] = useState<OrgNavTab>('OVERVIEW');
  const [viewMode, setViewMode] = useState<OrgViewMode>('tree');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBidang, setSelectedBidang] = useState('ALL');
  const [selectedJabatan, setSelectedJabatan] = useState('ALL');
  const [showVacantSlots, setShowVacantSlots] = useState(true);
  const [showAllStaff, setShowAllStaff] = useState(false);
  const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(() => new Set());

  // Interactive viewport states (Zoom, Drag/Pan, Fullscreen)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const treeContentRef = useRef<HTMLDivElement | null>(null);
  const panOriginRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  // Admin Edit Mode & Draft Staging States
  const [isEditMode, setIsEditMode] = useState(false);
  const [draftMode, setDraftMode] = useState<OrgStructureMode>('employee_data');
  const [draftCategories, setDraftCategories] = useState<OrgPositionCategoryItem[]>(
    DEFAULT_ORG_POSITION_CATEGORIES
  );
  const [draftNodes, setDraftNodes] = useState<OrgStructureNodeItem[]>([]);
  const [draftExcludedEmployeeIds, setDraftExcludedEmployeeIds] = useState<string[]>([]);
  const [showInactiveInEdit, setShowInactiveInEdit] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [editNotice, setEditNotice] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(
    null
  );

  // Drag & Drop State in Edit Mode
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Modals & Confirmations
  const [positionModalOpen, setPositionModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<OrgStructureNodeItem | null>(null);
  const [defaultParentForNew, setDefaultParentForNew] = useState<string | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  const [pendingDeleteNode, setPendingDeleteNode] = useState<OrgStructureNodeItem | null>(null);
  const [confirmCancelEditOpen, setConfirmCancelEditOpen] = useState(false);
  const [pendingTabSwitch, setPendingTabSwitch] = useState<OrgNavTab | null>(null);
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [changeSummaryInput, setChangeSummaryInput] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);

  // Quick Detail Modal & Export State
  const [inspectedNode, setInspectedNode] = useState<{
    employee: Employee;
    nodeItem?: OrgStructureNodeItem;
  } | null>(null);
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);
  const [exportPreviewFocus, setExportPreviewFocus] = useState<'png' | 'pdf' | 'print'>('pdf');

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Active employees only (Mutasi Keluar excluded from active org charts while preserving history)
  const activeEmployees = useMemo(
    () => employees.filter(isEmployeeActiveInOrg),
    [employees]
  );

  const { byId, byNameLower } = useMemo(() => {
    const idMap = new Map<string, Employee>();
    const nameMap = new Map<string, Employee>();
    activeEmployees.forEach((emp) => {
      if (emp.id) idMap.set(emp.id, emp);
      if (emp.fullName) nameMap.set(emp.fullName.trim().toLowerCase(), emp);
    });
    return { byId: idMap, byNameLower: nameMap };
  }, [activeEmployees]);

  const resolveSupervisor = useMemo(() => {
    return (emp: Employee): Employee | undefined => {
      if (emp.atasanId && emp.atasanId !== emp.id && byId.has(emp.atasanId)) {
        return byId.get(emp.atasanId);
      }
      if (emp.atasanNama) {
        const matched = byNameLower.get(emp.atasanNama.trim().toLowerCase());
        if (matched && matched.id !== emp.id) {
          return matched;
        }
      }
      return undefined;
    };
  }, [byId, byNameLower]);

  // Group active employees strictly into the 5 canonical units
  const employeesByUnit = useMemo(() => {
    const map = new Map<SppdUnitWork, Employee[]>();
    ORG_UNITS.forEach((u) => map.set(u.id, []));
    activeEmployees.forEach((emp) => {
      const unitId = resolveEmployeeUnit(emp);
      map.get(unitId)?.push(emp);
    });
    return map;
  }, [activeEmployees]);

  // Effective structure per unit (combining Firestore config with live employees)
  const effectiveUnitStructures = useMemo(() => {
    const map = new Map<
      SppdUnitWork,
      {
        mode: OrgStructureMode;
        categories: OrgPositionCategoryItem[];
        nodes: OrgStructureNodeItem[];
        excludedEmployeeIds: string[];
        hasCustomConfig: boolean;
      }
    >();
    ORG_UNITS.forEach((meta) => {
      const unitEmps = employeesByUnit.get(meta.id) || [];
      const saved = configByUnit.get(meta.id);
      const eff = buildEffectiveNodesForUnit(meta.id, saved, activeEmployees, unitEmps);
      map.set(meta.id, {
        ...eff,
        hasCustomConfig: Boolean(saved),
      });
    });
    return map;
  }, [employeesByUnit, configByUnit, activeEmployees]);

  // Overview summary across all 5 units (reflects saved unit configs)
  const unitSummaries: UnitOverviewSummary[] = useMemo(() => {
    return ORG_UNITS.map((meta) => {
      const unitEmps = employeesByUnit.get(meta.id) || [];
      const eff = effectiveUnitStructures.get(meta.id);
      const saved = configByUnit.get(meta.id);

      const visibleNodes = (eff?.nodes || []).filter((n) => n.status !== 'Nonaktif');
      const filledNodes = visibleNodes.filter((n) => n.status === 'Terisi');
      const vacantNodes = visibleNodes.filter((n) => n.status === 'Kosong');

      const displayEmployees = filledNodes.map((n) => nodeItemToEmployee(n, byId));

      const sortedLeaderNode = [...filledNodes].sort(
        (a, b) => a.tierRank - b.tierRank || a.sortOrder - b.sortOrder
      )[0];
      const leader = saved
        ? sortedLeaderNode
          ? nodeItemToEmployee(sortedLeaderNode, byId)
          : undefined
        : findUnitLeader(meta.id, unitEmps);

      const linkedCount = saved
        ? visibleNodes.filter((n) => Boolean(n.parentNodeId) || Boolean(n.externalCoordinatorLabel)).length
        : unitEmps.filter((e) => Boolean(resolveSupervisor(e)) || Boolean(e.atasanNama?.trim())).length;

      const vacantSlots: ExpectedStructuralSlot[] = saved
        ? vacantNodes.map((vn) => ({
            id: vn.nodeId,
            title: vn.positionTitle,
            bidang: vn.bidang,
            tier: vn.tierRank === 0 ? 'top' : vn.tierRank === 1 ? 'mid' : 'lead',
            matchKeywords: [],
          }))
        : findVacantSlotsForUnit(meta.id, unitEmps);

      const bidangMap = new Map<string, number>();
      filledNodes.forEach((n) => {
        const b = n.bidang || 'Penempatan Umum';
        bidangMap.set(b, (bidangMap.get(b) || 0) + 1);
      });
      const bidangCounts = Array.from(bidangMap.entries())
        .map(([bidang, count]) => ({ bidang, count }))
        .sort((a, b) => b.count - a.count || a.bidang.localeCompare(b.bidang));

      return {
        meta,
        employees: saved ? displayEmployees : unitEmps,
        leader,
        linkedCount,
        vacantSlots,
        bidangCounts,
      };
    });
  }, [employeesByUnit, effectiveUnitStructures, configByUnit, byId, resolveSupervisor]);

  const totalActivePersonnel = useMemo(
    () => unitSummaries.reduce((sum, u) => sum + u.employees.length, 0),
    [unitSummaries]
  );

  const totalActiveLinked = useMemo(
    () => unitSummaries.reduce((sum, u) => sum + u.linkedCount, 0),
    [unitSummaries]
  );

  const totalVacantCount = useMemo(
    () => unitSummaries.reduce((sum, u) => sum + u.vacantSlots.length, 0),
    [unitSummaries]
  );

  const activeUnitMeta = useMemo(
    () => (selectedTab === 'OVERVIEW' ? null : ORG_UNITS.find((u) => u.id === selectedTab) || null),
    [selectedTab]
  );

  const activeUnitSavedConfig = useMemo(
    () => (selectedTab === 'OVERVIEW' ? undefined : configByUnit.get(selectedTab)),
    [selectedTab, configByUnit]
  );

  const activeUnitRevisions = useMemo(
    () => (selectedTab === 'OVERVIEW' ? [] : getRevisionsForUnit(selectedTab)),
    [selectedTab, getRevisionsForUnit]
  );

  // Active working structure for selected unit (Edit Draft OR Saved/Auto Effective)
  const workingStructure = useMemo(() => {
    if (selectedTab === 'OVERVIEW') {
      return {
        mode: 'employee_data' as OrgStructureMode,
        categories: DEFAULT_ORG_POSITION_CATEGORIES,
        nodes: [] as OrgStructureNodeItem[],
        excludedEmployeeIds: [] as string[],
        hasCustomConfig: false,
      };
    }
    if (isEditMode) {
      return {
        mode: draftMode,
        categories: draftCategories,
        nodes: draftNodes,
        excludedEmployeeIds: draftExcludedEmployeeIds,
        hasCustomConfig: true,
      };
    }
    return (
      effectiveUnitStructures.get(selectedTab) || {
        mode: 'employee_data' as OrgStructureMode,
        categories: DEFAULT_ORG_POSITION_CATEGORIES,
        nodes: [],
        excludedEmployeeIds: [],
        hasCustomConfig: false,
      }
    );
  }, [
    selectedTab,
    isEditMode,
    draftMode,
    draftCategories,
    draftNodes,
    draftExcludedEmployeeIds,
    effectiveUnitStructures,
  ]);

  // Visible nodes respecting Edit Mode & Nonaktif status
  const displayableNodes = useMemo(() => {
    return workingStructure.nodes.filter((n) => {
      if (n.status === 'Nonaktif') {
        return isEditMode && showInactiveInEdit;
      }
      if (n.status === 'Kosong' && !isEditMode && !showVacantSlots) {
        return false;
      }
      return true;
    });
  }, [workingStructure.nodes, isEditMode, showInactiveInEdit, showVacantSlots]);

  const workingNodeById = useMemo(() => {
    const map = new Map<string, OrgStructureNodeItem>();
    workingStructure.nodes.forEach((n) => map.set(n.nodeId, n));
    return map;
  }, [workingStructure.nodes]);

  const bidangOptions = useMemo(() => {
    const set = new Set<string>();
    if (selectedTab !== 'OVERVIEW') {
      getBidangOptionsByUnit(selectedTab).forEach((b) => set.add(b));
    }
    displayableNodes.forEach((n) => {
      if (n.bidang?.trim()) set.add(n.bidang.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [selectedTab, displayableNodes]);

  const jabatanOptions = useMemo(() => {
    const set = new Set<string>();
    displayableNodes.forEach((n) => {
      if (n.positionTitle?.trim()) set.add(n.positionTitle.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [displayableNodes]);

  const nodeMatchesFilter = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (n: OrgStructureNodeItem) => {
      const matchBidang = selectedBidang === 'ALL' || n.bidang === selectedBidang;
      let matchJabatan = true;
      if (selectedJabatan === 'TIER:0') matchJabatan = n.tierRank === 0;
      else if (selectedJabatan === 'TIER:1') matchJabatan = n.tierRank === 1;
      else if (selectedJabatan === 'TIER:2') matchJabatan = n.tierRank === 2;
      else if (selectedJabatan === 'TIER:3') matchJabatan = n.tierRank === 3;
      else if (selectedJabatan !== 'ALL') matchJabatan = n.positionTitle.trim() === selectedJabatan;

      const parentLabel = n.parentNodeId ? workingNodeById.get(n.parentNodeId)?.displayName || '' : '';
      const matchSearch =
        !q ||
        n.displayName.toLowerCase().includes(q) ||
        (n.nip || '').toLowerCase().includes(q) ||
        n.positionTitle.toLowerCase().includes(q) ||
        n.bidang.toLowerCase().includes(q) ||
        n.categoryLabel.toLowerCase().includes(q) ||
        parentLabel.toLowerCase().includes(q);

      return matchBidang && matchJabatan && matchSearch;
    };
  }, [searchTerm, selectedBidang, selectedJabatan, workingNodeById]);

  const filteredNodes = useMemo(
    () => displayableNodes.filter(nodeMatchesFilter),
    [displayableNodes, nodeMatchesFilter]
  );

  // Auto-detected vacant structural slots when unit has NOT saved a custom_structure yet
  const unitAutoVacantSlots: ExpectedStructuralSlot[] = useMemo(() => {
    if (selectedTab === 'OVERVIEW' || !showVacantSlots) return [];
    if (workingStructure.mode === 'custom_structure') return [];
    const unitEmps = employeesByUnit.get(selectedTab) || [];
    const rawVacant = findVacantSlotsForUnit(selectedTab, unitEmps);
    const q = searchTerm.trim().toLowerCase();
    return rawVacant.filter((slot) => {
      const matchBidang =
        selectedBidang === 'ALL' ||
        slot.bidang.toLowerCase().includes(selectedBidang.toLowerCase()) ||
        selectedBidang.toLowerCase().includes(slot.bidang.toLowerCase());
      const matchJabatan =
        selectedJabatan === 'ALL' ||
        (selectedJabatan === 'TIER:0' && slot.tier === 'top') ||
        (selectedJabatan === 'TIER:1' && slot.tier === 'mid') ||
        (selectedJabatan === 'TIER:2' && slot.tier === 'lead');
      const matchSearch =
        !q || slot.title.toLowerCase().includes(q) || slot.bidang.toLowerCase().includes(q);
      return matchBidang && matchJabatan && matchSearch;
    });
  }, [
    selectedTab,
    showVacantSlots,
    workingStructure.mode,
    employeesByUnit,
    searchTerm,
    selectedBidang,
    selectedJabatan,
  ]);

  // Build hierarchical tree from working nodes
  const treeModel = useMemo(() => {
    const nodesMap = new Map<string, OrgTreeNode>();
    const parentOfKey = new Map<string, string | null>();
    const visibleKeySet = new Set(displayableNodes.map((n) => n.nodeId));
    const hasFilter =
      selectedBidang !== 'ALL' || selectedJabatan !== 'ALL' || searchTerm.trim().length > 0;

    displayableNodes.forEach((nodeItem) => {
      const emp = nodeItemToEmployee(nodeItem, byId);
      nodesMap.set(nodeItem.nodeId, {
        key: nodeItem.nodeId,
        employee: emp,
        nodeItem,
        isVacantNode: nodeItem.status === 'Kosong',
        externalSupervisorLabel: nodeItem.externalCoordinatorLabel || undefined,
        children: [],
        matchesFilter: nodeMatchesFilter(nodeItem),
      });
      parentOfKey.set(nodeItem.nodeId, null);
    });

    displayableNodes.forEach((nodeItem) => {
      const node = nodesMap.get(nodeItem.nodeId);
      if (!node) return;
      if (nodeItem.parentNodeId && visibleKeySet.has(nodeItem.parentNodeId)) {
        parentOfKey.set(nodeItem.nodeId, nodeItem.parentNodeId);
      } else if (!activeUnitSavedConfig && !isEditMode) {
        // Backward-compatible fallback for virtual external supervisor labels when unconfigured
        const linkedEmp = nodeItem.employeeId ? byId.get(nodeItem.employeeId) : undefined;
        if (linkedEmp && linkedEmp.atasanNama && !resolveSupervisor(linkedEmp)) {
          const isRootLeader =
            getRoleTierRank(linkedEmp.jabatanLengkap) === 0 ||
            isExecutiveTitle(linkedEmp.jabatanLengkap);
          if (!isRootLeader) {
            const virtualKey = `virtual:${linkedEmp.atasanNama.trim().toLowerCase()}`;
            if (!nodesMap.has(virtualKey)) {
              nodesMap.set(virtualKey, {
                key: virtualKey,
                isVirtual: true,
                matchesFilter: false,
                children: [],
                employee: {
                  ...empPlaceholder(
                    virtualKey,
                    linkedEmp.atasanNama.trim(),
                    linkedEmp.atasanJabatan?.trim() || 'Atasan Langsung',
                    resolveEmployeeBidang(linkedEmp),
                    selectedTab === 'OVERVIEW' ? 'UP Kapuas' : selectedTab
                  ),
                },
              });
              parentOfKey.set(virtualKey, null);
            }
            parentOfKey.set(nodeItem.nodeId, virtualKey);
          }
        }
      }
    });

    const wouldCreateCycleKey = (childKey: string, targetParentKey: string): boolean => {
      let cur: string | null | undefined = targetParentKey;
      const visited = new Set<string>([childKey]);
      while (cur) {
        if (visited.has(cur)) return true;
        visited.add(cur);
        cur = parentOfKey.get(cur);
      }
      return false;
    };

    nodesMap.forEach((node, key) => {
      const pKey = parentOfKey.get(key);
      if (pKey && nodesMap.has(pKey) && !wouldCreateCycleKey(key, pKey)) {
        nodesMap.get(pKey)!.children.push(node);
      } else {
        parentOfKey.set(key, null);
      }
    });

    const sortTree = (node: OrgTreeNode) => {
      node.children.sort((a, b) => {
        const orderA = a.nodeItem?.sortOrder ?? 9999;
        const orderB = b.nodeItem?.sortOrder ?? 9999;
        if (orderA !== orderB) return orderA - orderB;
        const rankA = a.nodeItem?.tierRank ?? getRoleTierRank(a.employee.jabatanLengkap);
        const rankB = b.nodeItem?.tierRank ?? getRoleTierRank(b.employee.jabatanLengkap);
        if (rankA !== rankB) return rankA - rankB;
        return a.employee.fullName.localeCompare(b.employee.fullName);
      });
      node.children.forEach(sortTree);
    };

    const allRoots: OrgTreeNode[] = [];
    nodesMap.forEach((node, key) => {
      if (parentOfKey.get(key) === null) {
        sortTree(node);
        allRoots.push(node);
      }
    });

    const pruneNode = (node: OrgTreeNode): OrgTreeNode | null => {
      const prunedChildren = node.children
        .map(pruneNode)
        .filter((c): c is OrgTreeNode => c !== null);

      if (!hasFilter || node.matchesFilter || prunedChildren.length > 0) {
        return {
          ...node,
          children: prunedChildren,
        };
      }
      return null;
    };

    const visibleRoots = allRoots
      .map(pruneNode)
      .filter((r): r is OrgTreeNode => r !== null)
      .sort((a, b) => {
        const rankA = a.nodeItem?.tierRank ?? getRoleTierRank(a.employee.jabatanLengkap);
        const rankB = b.nodeItem?.tierRank ?? getRoleTierRank(b.employee.jabatanLengkap);
        if (isEditMode || activeUnitSavedConfig) {
          if (rankA !== rankB) return rankA - rankB;
          const orderA = a.nodeItem?.sortOrder ?? 9999;
          const orderB = b.nodeItem?.sortOrder ?? 9999;
          if (orderA !== orderB) return orderA - orderB;
        }
        const subDiff = countSubtreeDescendants(b) - countSubtreeDescendants(a);
        if (subDiff !== 0) return subDiff;
        return a.employee.fullName.localeCompare(b.employee.fullName);
      });

    const anyReportingLinksConfigured = displayableNodes.some(
      (n) => Boolean(n.parentNodeId) || Boolean(n.externalCoordinatorLabel)
    );

    const structuredRoots: OrgTreeNode[] = [];
    const unlinkedNodes: OrgStructureNodeItem[] = [];

    visibleRoots.forEach((root) => {
      const hasSubordinates = root.children.length > 0;
      const tierRank = root.nodeItem?.tierRank ?? 3;
      const isTopOrStructural =
        tierRank <= 1 ||
        root.isVacantNode ||
        isExecutiveTitle(root.employee.jabatanLengkap) ||
        isEditMode;

      if (hasSubordinates || isTopOrStructural || !anyReportingLinksConfigured) {
        structuredRoots.push(root);
      } else if (!root.isVirtual && root.nodeItem) {
        unlinkedNodes.push(root.nodeItem);
      }
    });

    unlinkedNodes.sort((a, b) => {
      const bDiff = a.bidang.localeCompare(b.bidang);
      if (bDiff !== 0) return bDiff;
      return a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName);
    });

    const parentKeysWithChildren: string[] = [];
    const collectExpandableKeys = (node: OrgTreeNode) => {
      if (node.children.length > 0) {
        parentKeysWithChildren.push(node.key);
        node.children.forEach(collectExpandableKeys);
      }
    };
    structuredRoots.forEach(collectExpandableKeys);

    const linkedEmployeeCount = displayableNodes.filter(
      (n) => Boolean(n.parentNodeId) || Boolean(n.externalCoordinatorLabel)
    ).length;

    return {
      structuredRoots,
      unlinkedNodes,
      unlinkedEmployees: unlinkedNodes.map((n) => nodeItemToEmployee(n, byId)),
      parentKeysWithChildren,
      linkedEmployeeCount,
    };
  }, [
    displayableNodes,
    byId,
    nodeMatchesFilter,
    activeUnitSavedConfig,
    isEditMode,
    resolveSupervisor,
    selectedTab,
    selectedBidang,
    selectedJabatan,
    searchTerm,
  ]);

  // Flat level-based hierarchy view
  const tierHierarchyNodes = useMemo(() => {
    const sorted = [...filteredNodes].sort(
      (a, b) => a.tierRank - b.tierRank || a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName)
    );
    return {
      managers: sorted.filter((n) => n.tierRank === 0),
      asmans: sorted.filter((n) => n.tierRank === 1),
      tls: sorted.filter((n) => n.tierRank === 2),
      staffs: sorted.filter((n) => n.tierRank === 3),
    };
  }, [filteredNodes]);

  // Grouped by Bidang view
  const bidangGroupNodes = useMemo(() => {
    const groups = new Map<string, OrgStructureNodeItem[]>();
    filteredNodes.forEach((node) => {
      const bidang = node.bidang || 'Penempatan Umum';
      if (!groups.has(bidang)) groups.set(bidang, []);
      groups.get(bidang)!.push(node);
    });
    return Array.from(groups.entries())
      .map(([bidang, list]) => ({
        bidang,
        nodes: [...list].sort(
          (a, b) => a.tierRank - b.tierRank || a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName)
        ),
      }))
      .sort((a, b) => {
        const minRankA = Math.min(...a.nodes.map((n) => n.tierRank));
        const minRankB = Math.min(...b.nodes.map((n) => n.tierRank));
        if (minRankA !== minRankB) return minRankA - minRankB;
        return a.bidang.localeCompare(b.bidang);
      });
  }, [filteredNodes]);

  // Helper to enter Edit Mode for current unit
  const enterEditMode = () => {
    if (!canManage || selectedTab === 'OVERVIEW') return;
    const current = effectiveUnitStructures.get(selectedTab);
    if (!current) return;
    setDraftMode(current.mode);
    setDraftCategories(current.categories.map((c) => ({ ...c })));
    setDraftNodes(current.nodes.map((n) => ({ ...n })));
    setDraftExcludedEmployeeIds([...current.excludedEmployeeIds]);
    setIsDirty(false);
    setEditNotice(null);
    setIsEditMode(true);
    setCollapsedNodes(new Set());
  };

  const exitEditModeDiscard = () => {
    setIsEditMode(false);
    setIsDirty(false);
    setEditNotice(null);
    setConfirmCancelEditOpen(false);
    setDraggingNodeId(null);
    setDragOverTarget(null);
    if (pendingTabSwitch) {
      const target = pendingTabSwitch;
      setPendingTabSwitch(null);
      performTabSwitch(target);
    }
  };

  const performTabSwitch = (tab: OrgNavTab) => {
    setSelectedTab(tab);
    setSelectedBidang('ALL');
    setSelectedJabatan('ALL');
    setSearchTerm('');
    setShowAllStaff(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setEditNotice(null);
  };

  const handleSelectTab = (tab: OrgNavTab) => {
    if (isEditMode && isDirty) {
      setPendingTabSwitch(tab);
      setConfirmCancelEditOpen(true);
      return;
    }
    if (isEditMode) {
      setIsEditMode(false);
      setIsDirty(false);
    }
    performTabSwitch(tab);
  };

  // Switch between Mode Data Pegawai vs Mode Pengaturan Struktur inside Edit Mode
  const handleSwitchDraftMode = (nextMode: OrgStructureMode) => {
    if (nextMode === draftMode || selectedTab === 'OVERVIEW') return;
    const unitEmps = employeesByUnit.get(selectedTab) || [];

    if (nextMode === 'custom_structure') {
      // If no vacant nodes exist yet and no saved custom config existed, offer vacant slots automatically
      const hasAnyVacant = draftNodes.some((n) => n.status === 'Kosong');
      if (!hasAnyVacant && !activeUnitSavedConfig) {
        const seeded = buildDefaultNodesFromEmployees(
          selectedTab,
          activeEmployees,
          unitEmps,
          draftCategories,
          { includeVacantSlots: true }
        );
        setDraftNodes(seeded);
      }
      setDraftMode('custom_structure');
      setIsDirty(true);
      setEditNotice({
        type: 'info',
        text: 'Mode Pengaturan Struktur aktif. Anda dapat menambah posisi kosong, menyusun ulang hierarki secara bebas, atau memindahkan posisi dengan Drag & Drop.',
      });
    } else {
      setDraftMode('employee_data');
      setIsDirty(true);
      setEditNotice({
        type: 'info',
        text: 'Mode Data Pegawai aktif. Bagan tetap tersinkron otomatis dengan database Data Pegawai SIMAP sambil mempertahankan penyesuaian posisi Anda.',
      });
    }
  };

  // Sync Data Pegawai into Draft Nodes without mutating official Employee records
  const handleSyncFromEmployeeDatabase = () => {
    if (selectedTab === 'OVERVIEW') return;
    const unitEmps = employeesByUnit.get(selectedTab) || [];
    const excludedSet = new Set(draftExcludedEmployeeIds);

    let updatedCount = 0;
    let addedCount = 0;
    const existingEmpIds = new Set<string>();

    const nextNodes = draftNodes.map((node) => {
      if (!node.employeeId) return node;
      existingEmpIds.add(node.employeeId);
      const liveEmp = byId.get(node.employeeId);
      if (!liveEmp) return node;

      updatedCount += 1;
      const officialBidang = resolveEmployeeBidang(liveEmp);
      const safePhoto = getSafeStoredPhotoUrl(liveEmp.photoUrl);

      if (draftMode === 'employee_data') {
        return {
          ...node,
          displayName: liveEmp.fullName,
          positionTitle: liveEmp.jabatanLengkap || node.positionTitle,
          bidang: officialBidang,
          nip: liveEmp.nip || null,
          photoUrl: safePhoto,
          refJabatanResmi: liveEmp.jabatanLengkap || null,
          refBidangResmi: officialBidang,
          refUnitResmi: liveEmp.unitPelaksana || selectedTab,
        };
      }

      // In custom_structure mode, preserve custom display title & position layout, only refresh reference & photo/NIP
      return {
        ...node,
        nip: liveEmp.nip || node.nip,
        photoUrl: safePhoto || node.photoUrl,
        refJabatanResmi: liveEmp.jabatanLengkap || null,
        refBidangResmi: officialBidang,
        refUnitResmi: liveEmp.unitPelaksana || selectedTab,
      };
    });

    // Append active unit employees that are not yet on the chart and not explicitly excluded
    let maxOrder = nextNodes.reduce((mx, n) => Math.max(mx, n.sortOrder || 0), 0);
    unitEmps.forEach((emp) => {
      if (!emp.id || existingEmpIds.has(emp.id) || excludedSet.has(emp.id)) return;
      addedCount += 1;
      maxOrder += 10;
      const cat = inferCategoryFromJabatan(emp.jabatanLengkap, draftCategories);
      const sup = resolveSupervisor(emp);
      const supNode = sup?.id
        ? nextNodes.find((n) => n.employeeId === sup.id)
        : undefined;

      nextNodes.push({
        nodeId: `emp_${emp.id}`,
        unitId: selectedTab,
        positionTitle: emp.jabatanLengkap || 'Staf Pelaksana',
        categoryId: cat.id,
        categoryLabel: cat.label,
        tierRank: cat.tierRank,
        bidang: resolveEmployeeBidang(emp),
        status: 'Terisi',
        employeeId: emp.id,
        displayName: emp.fullName,
        nip: emp.nip || null,
        photoUrl: getSafeStoredPhotoUrl(emp.photoUrl),
        refJabatanResmi: emp.jabatanLengkap || null,
        refBidangResmi: resolveEmployeeBidang(emp),
        refUnitResmi: emp.unitPelaksana || selectedTab,
        parentNodeId: supNode?.nodeId || null,
        externalCoordinatorLabel:
          !supNode && sup ? `${sup.fullName} (${resolveEmployeeUnit(sup)})` : null,
        sortOrder: maxOrder,
        allowDuplicateEmployee: false,
        notes: null,
      });
    });

    setDraftNodes(nextNodes);
    setIsDirty(true);
    setEditNotice({
      type: 'success',
      text: `Sinkronisasi Data Pegawai selesai (${updatedCount} posisi diperbarui referensinya, ${addedCount} pegawai baru ditambahkan ke draf). Klik Simpan Perubahan untuk menerapkan.`,
    });
  };

  // Upsert a position from OrgPositionModal into draftNodes
  const handleSavePositionModal = (savedNode: OrgStructureNodeItem) => {
    setDraftNodes((prev) => {
      const exists = prev.some((n) => n.nodeId === savedNode.nodeId);
      const updated = exists
        ? prev.map((n) => (n.nodeId === savedNode.nodeId ? savedNode : n))
        : [...prev, savedNode];
      // Ensure no cycle
      if (savedNode.parentNodeId && wouldNodeCreateCycle(updated, savedNode.nodeId, savedNode.parentNodeId)) {
        return updated.map((n) =>
          n.nodeId === savedNode.nodeId ? { ...n, parentNodeId: null } : n
        );
      }
      return updated;
    });

    if (savedNode.employeeId) {
      setDraftExcludedEmployeeIds((prev) => prev.filter((id) => id !== savedNode.employeeId));
    }

    setPositionModalOpen(false);
    setEditingNode(null);
    setDefaultParentForNew(null);
    setIsDirty(true);
    setEditNotice({
      type: 'info',
      text: `Posisi "${savedNode.positionTitle}" diperbarui di draf bagan. Jangan lupa klik Simpan Perubahan.`,
    });
  };

  // Remove node from chart (re-parents direct children to deleted node's parent, NEVER deletes official Employee!)
  const handleConfirmDeleteNode = () => {
    if (!pendingDeleteNode) return;
    const target = pendingDeleteNode;
    const fallbackParentId = target.parentNodeId || null;

    setDraftNodes((prev) =>
      prev
        .filter((n) => n.nodeId !== target.nodeId)
        .map((n) =>
          n.parentNodeId === target.nodeId
            ? { ...n, parentNodeId: fallbackParentId }
            : n
        )
    );

    if (target.employeeId && !target.allowDuplicateEmployee) {
      setDraftExcludedEmployeeIds((prev) =>
        prev.includes(target.employeeId!) ? prev : [...prev, target.employeeId!]
      );
    }

    setPendingDeleteNode(null);
    setIsDirty(true);
    setEditNotice({
      type: 'info',
      text: `"${target.displayName}" dihapus dari tampilan bagan (data resmi di Data Pegawai SIMAP tetap aman).`,
    });
  };

  const handleToggleNodeInactive = (node: OrgStructureNodeItem) => {
    const nextStatus = node.status === 'Nonaktif' ? 'Terisi' : 'Nonaktif';
    const resolvedStatus =
      nextStatus === 'Terisi' && !node.employeeId && node.displayName === 'Posisi Kosong'
        ? 'Kosong'
        : nextStatus;

    setDraftNodes((prev) =>
      prev.map((n) => (n.nodeId === node.nodeId ? { ...n, status: resolvedStatus } : n))
    );
    setIsDirty(true);
  };

  const handleMoveNodeOrder = (node: OrgStructureNodeItem, direction: 'up' | 'down') => {
    const siblings = draftNodes
      .filter((n) => (n.parentNodeId || null) === (node.parentNodeId || null))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.tierRank - b.tierRank);

    const idx = siblings.findIndex((n) => n.nodeId === node.nodeId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;

    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const newOrderById = new Map<string, number>();
    reordered.forEach((s, i) => newOrderById.set(s.nodeId, (i + 1) * 10));

    setDraftNodes((prev) =>
      prev.map((n) =>
        newOrderById.has(n.nodeId) ? { ...n, sortOrder: newOrderById.get(n.nodeId)! } : n
      )
    );
    setIsDirty(true);
  };

  // Drag & Drop handlers inside Edit Mode
  const handleCardDragStart = (e: React.DragEvent, nodeId: string) => {
    if (!isEditMode) return;
    e.stopPropagation();
    setDraggingNodeId(nodeId);
    e.dataTransfer.setData('text/plain', nodeId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleCardDragEnd = () => {
    setDraggingNodeId(null);
    setDragOverTarget(null);
  };

  const handleDropOnCard = (e: React.DragEvent, targetNodeId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggingNodeId || e.dataTransfer.getData('text/plain');
    setDraggingNodeId(null);
    setDragOverTarget(null);

    if (!isEditMode || !sourceId || sourceId === targetNodeId) return;
    if (wouldNodeCreateCycle(draftNodes, sourceId, targetNodeId)) {
      setEditNotice({
        type: 'error',
        text: 'Pemindahan dibatalkan: tidak dapat menempatkan atasan di bawah bawahannya sendiri (siklus hierarki).',
      });
      return;
    }

    const sourceNode = draftNodes.find((n) => n.nodeId === sourceId);
    const targetNode = draftNodes.find((n) => n.nodeId === targetNodeId);
    if (!sourceNode || !targetNode) return;

    setDraftNodes((prev) =>
      prev.map((n) =>
        n.nodeId === sourceId
          ? { ...n, parentNodeId: targetNodeId, externalCoordinatorLabel: null }
          : n
      )
    );
    setIsDirty(true);
    setEditNotice({
      type: 'success',
      text: `"${sourceNode.displayName}" sekarang terhubung langsung di bawah "${targetNode.displayName}".`,
    });
  };

  const handleDropOnRootZone = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggingNodeId || e.dataTransfer.getData('text/plain');
    setDraggingNodeId(null);
    setDragOverTarget(null);

    if (!isEditMode || !sourceId) return;
    const sourceNode = draftNodes.find((n) => n.nodeId === sourceId);
    if (!sourceNode) return;

    setDraftNodes((prev) =>
      prev.map((n) => (n.nodeId === sourceId ? { ...n, parentNodeId: null } : n))
    );
    setIsDirty(true);
    setEditNotice({
      type: 'success',
      text: `"${sourceNode.displayName}" dipindahkan ke posisi Pimpinan / Root Unit.`,
    });
  };

  const handleDropOnBidangGroup = (e: React.DragEvent, targetBidang: string) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggingNodeId || e.dataTransfer.getData('text/plain');
    setDraggingNodeId(null);
    setDragOverTarget(null);
    if (!isEditMode || !sourceId) return;

    const sourceNode = draftNodes.find((n) => n.nodeId === sourceId);
    if (!sourceNode || sourceNode.bidang === targetBidang) return;

    setDraftNodes((prev) =>
      prev.map((n) => (n.nodeId === sourceId ? { ...n, bidang: targetBidang } : n))
    );
    setIsDirty(true);
    setEditNotice({
      type: 'success',
      text: `"${sourceNode.displayName}" dipindahkan ke ${targetBidang}.`,
    });
  };

  const handleSaveCategoriesModal = (nextCategories: OrgPositionCategoryItem[]) => {
    const catMap = new Map(nextCategories.map((c) => [c.id, c]));
    setDraftCategories(nextCategories);
    setDraftNodes((prev) =>
      prev.map((n) => {
        const matched = catMap.get(n.categoryId);
        return matched
          ? { ...n, categoryLabel: matched.label, tierRank: matched.tierRank }
          : n;
      })
    );
    setIsDirty(true);
    setEditNotice({
      type: 'info',
      text: 'Daftar kategori posisi diperbarui pada draf. Klik Simpan Perubahan untuk menyimpan permanen.',
    });
  };

  // Persist Draft to Firestore
  const openSaveDialog = () => {
    if (selectedTab === 'OVERVIEW') return;
    const modeLabel =
      draftMode === 'custom_structure' ? 'Mode Pengaturan Manual' : 'Mode Data Pegawai';
    setChangeSummaryInput(`Pembaruan struktur ${selectedTab} (${modeLabel})`);
    setSaveConfirmOpen(true);
  };

  const handleConfirmSaveStructure = async () => {
    if (selectedTab === 'OVERVIEW' || !user) return;
    setSavingDraft(true);
    try {
      const res = await saveUnitOrgStructure({
        unitId: selectedTab,
        mode: draftMode,
        categories: draftCategories,
        nodes: draftNodes,
        excludedEmployeeIds: draftExcludedEmployeeIds,
        actionType: activeUnitSavedConfig ? 'UPDATE' : 'CREATE',
        changeSummary:
          changeSummaryInput.trim() || `Pembaruan struktur organisasi ${selectedTab}`,
        actor: {
          uid: user.uid,
          name: profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Admin',
          email: profile?.email || user.email || 'admin@plnnusantarapower.co.id',
        },
      });
      setSaveConfirmOpen(false);
      setIsDirty(false);
      setIsEditMode(false);
      setEditNotice({
        type: 'success',
        text: `Struktur Organisasi ${selectedTab} berhasil disimpan (Revisi v${res.version}).`,
      });
    } catch (err) {
      setEditNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan perubahan Struktur Organisasi.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleRollbackRevision = async (revision: OrgStructureRevision) => {
    if (!user) return;
    await rollbackUnitOrgStructure(revision, {
      uid: user.uid,
      name: profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Admin',
      email: profile?.email || user.email || 'admin@plnnusantarapower.co.id',
    });
    if (isEditMode) {
      setIsEditMode(false);
      setIsDirty(false);
    }
    setEditNotice({
      type: 'success',
      text: `Struktur ${revision.unitId} berhasil dipulihkan ke Revisi v${revision.version}.`,
    });
  };

  const toggleNodeCollapse = (key: string) => {
    setCollapsedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAllBranches = () => setCollapsedNodes(new Set());
  const collapseAllBranches = () => setCollapsedNodes(new Set(treeModel.parentKeysWithChildren));

  const handleFitToScreen = () => {
    const viewport = viewportRef.current;
    const content = treeContentRef.current;
    if (!viewport || !content) {
      setZoom(0.85);
      setPan({ x: 0, y: 0 });
      return;
    }
    const naturalW = Math.max(1, content.scrollWidth);
    const naturalH = Math.max(1, content.scrollHeight);
    const availW = Math.max(300, viewport.clientWidth - 48);
    const availH = Math.max(300, viewport.clientHeight - 48);
    const fitScale = Math.min(availW / naturalW, availH / naturalH, 1);
    setZoom(Number(Math.max(0.45, Math.min(1.25, fitScale)).toFixed(2)));
    setPan({ x: 0, y: 0 });
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Drag / Pan handlers on the tree viewport
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[draggable="true"], button, a, input, select')) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    panOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panOriginRef.current) return;
    const dx = e.clientX - panOriginRef.current.startX;
    const dy = e.clientY - panOriginRef.current.startY;
    setPan({
      x: panOriginRef.current.origX + dx,
      y: panOriginRef.current.origY + dy,
    });
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    setIsPanning(false);
    panOriginRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // Convert OrgTreeNode tree cleanly into ExportOrgTreeNode (filtering out Nonaktif)
  const convertToExportTree = useCallback((node: OrgTreeNode): ExportOrgTreeNode => {
    return {
      key: node.key,
      employee: node.employee,
      nodeItem: node.nodeItem,
      isVirtual: node.isVirtual,
      isVacantNode: node.isVacantNode,
      externalSupervisorLabel: node.externalSupervisorLabel,
      children: node.children
        .filter((c) => c.nodeItem?.status !== 'Nonaktif')
        .map(convertToExportTree),
    };
  }, []);

  const exportBaseOptions = useMemo(() => {
    const activeNodesForExport = filteredNodes.filter((n) => n.status !== 'Nonaktif');
    const exportTreeRoots = treeModel.structuredRoots
      .filter((r) => r.nodeItem?.status !== 'Nonaktif')
      .map(convertToExportTree);
    const exportUnlinked = treeModel.unlinkedNodes
      .filter((n) => n.status !== 'Nonaktif')
      .map((n) => nodeItemToEmployee(n, byId));

    const mapTierList = (list: OrgStructureNodeItem[]) =>
      list.filter((n) => n.status !== 'Nonaktif').map((n) => nodeItemToEmployee(n, byId));

    return {
      viewMode,
      selectedUnit: selectedTab === 'OVERVIEW' ? 'ALL' : selectedTab,
      selectedBidang,
      selectedJabatan,
      searchTerm,
      structuredRoots: exportTreeRoots,
      unlinkedEmployees: exportUnlinked,
      tierHierarchy: {
        managers: mapTierList(tierHierarchyNodes.managers),
        asmans: mapTierList(tierHierarchyNodes.asmans),
        tls: mapTierList(tierHierarchyNodes.tls),
        staffs: mapTierList(tierHierarchyNodes.staffs),
      },
      bidangGroups: bidangGroupNodes.map((g) => ({
        bidang: g.bidang,
        employees: mapTierList(g.nodes),
      })),
      vacantSlots: unitAutoVacantSlots,
      collapsedNodes,
      resolveSupervisorName: (emp: Employee) => {
        const n = workingNodeById.get(emp.id || '');
        if (n?.parentNodeId) return workingNodeById.get(n.parentNodeId)?.displayName;
        if (n?.externalCoordinatorLabel) return n.externalCoordinatorLabel;
        return resolveSupervisor(emp)?.fullName || emp.atasanNama || undefined;
      },
      totalPersonnel: activeNodesForExport.length,
      linkedCount: treeModel.linkedEmployeeCount,
    };
  }, [
    filteredNodes,
    treeModel,
    convertToExportTree,
    byId,
    viewMode,
    selectedTab,
    selectedBidang,
    selectedJabatan,
    searchTerm,
    tierHierarchyNodes,
    bidangGroupNodes,
    unitAutoVacantSlots,
    collapsedNodes,
    workingNodeById,
    resolveSupervisor,
  ]);

  const openExportPreview = (focusAction: 'png' | 'pdf' | 'print') => {
    const activeNodesForExport = filteredNodes.filter((n) => n.status !== 'Nonaktif');
    if (activeNodesForExport.length === 0 && unitAutoVacantSlots.length === 0) return;
    setExportPreviewFocus(focusAction);
    setExportPreviewOpen(true);
  };

  const NodeCard: React.FC<{
    employee: Employee;
    nodeItem?: OrgStructureNodeItem;
    tier: 'top' | 'mid' | 'lead' | 'staff';
    isVirtual?: boolean;
    externalSupervisorLabel?: string;
    subordinateCount?: number;
    isExpanded?: boolean;
    onToggleExpand?: () => void;
    highlightMatch?: boolean;
    showSupervisorLine?: boolean;
    align?: 'center' | 'start';
    wide?: boolean;
    compactStaff?: boolean;
  }> = ({
    employee,
    nodeItem,
    tier,
    isVirtual,
    externalSupervisorLabel,
    subordinateCount = 0,
    isExpanded = true,
    onToggleExpand,
    highlightMatch,
    showSupervisorLine,
    align = 'center',
    wide = false,
    compactStaff = false,
  }) => {
    const isVacant = nodeItem?.status === 'Kosong';
    const isInactive = nodeItem?.status === 'Nonaktif';
    const parentNode = nodeItem?.parentNodeId
      ? workingNodeById.get(nodeItem.parentNodeId)
      : undefined;
    const supLabel =
      parentNode?.displayName ||
      nodeItem?.externalCoordinatorLabel ||
      (!isVirtual ? resolveSupervisor(employee)?.fullName || employee.atasanNama : undefined);

    const bidangName = nodeItem?.bidang || resolveEmployeeBidang(employee);
    const bidangAccent = getBidangAccent(bidangName);
    const isDragTarget = isEditMode && nodeItem && dragOverTarget === nodeItem.nodeId;
    const isDraggingSelf = isEditMode && nodeItem && draggingNodeId === nodeItem.nodeId;

    return (
      <div className={cn('flex flex-col', align === 'start' ? 'items-start w-full' : 'items-center')}>
        <div
          draggable={Boolean(isEditMode && nodeItem && !isVirtual)}
          onDragStart={(e) => nodeItem && handleCardDragStart(e, nodeItem.nodeId)}
          onDragEnd={handleCardDragEnd}
          onDragOver={(e) => {
            if (!isEditMode || !nodeItem || isVirtual || draggingNodeId === nodeItem.nodeId) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dragOverTarget !== nodeItem.nodeId) setDragOverTarget(nodeItem.nodeId);
          }}
          onDragLeave={() => {
            if (nodeItem && dragOverTarget === nodeItem.nodeId) setDragOverTarget(null);
          }}
          onDrop={(e) => nodeItem && handleDropOnCard(e, nodeItem.nodeId)}
          className={cn(
            'corporate-card relative transition-all text-left border-t-[3px]',
            compactStaff
              ? 'w-full p-2.5'
              : wide
              ? 'w-[280px] sm:w-[332px] p-3.5'
              : 'w-[258px] sm:w-[276px] p-3.5',
            !isVirtual && 'hover:border-[#0072BC] dark:hover:border-[#72C8F1] hover:-translate-y-0.5',
            tier === 'top' && 'border-t-[#F9D423] shadow-md',
            tier === 'mid' && 'border-t-[#0072BC]',
            tier === 'lead' && 'border-t-[#72C8F1]',
            tier === 'staff' && 'border-t-slate-300 dark:border-t-slate-700',
            isVirtual && 'bg-slate-50/90 dark:bg-slate-800/70 border-dashed',
            isVacant && 'border-dashed border-amber-400 dark:border-amber-600/80 bg-amber-50/55 dark:bg-amber-950/15',
            isInactive && 'opacity-60 border-dashed bg-slate-100/80 dark:bg-slate-900/60',
            highlightMatch && searchTerm.trim() && 'ring-2 ring-[#0072BC]/60 dark:ring-[#72C8F1]/60',
            isDragTarget && 'ring-2 ring-[#0072BC] bg-[#EAF6FC]/70 dark:bg-[#0072BC]/25 scale-[1.01]',
            isDraggingSelf && 'opacity-45 scale-95'
          )}
        >
          {/* Edit Mode Top Header Strip */}
          {isEditMode && nodeItem && !isVirtual && (
            <div className="mb-2 pb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <GripVertical size={13} className="text-slate-400 cursor-grab shrink-0" />
                <span className="text-[10px] font-bold text-slate-400 truncate">
                  {nodeItem.categoryLabel}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {isVacant && (
                  <span className="text-[9px] font-extrabold uppercase text-amber-700 dark:text-[#F9D423]">
                    Kosong
                  </span>
                )}
                {isInactive && (
                  <span className="text-[9px] font-extrabold uppercase text-slate-500">
                    Nonaktif
                  </span>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={isVirtual}
            onClick={() => !isVirtual && setInspectedNode({ employee, nodeItem })}
            className="w-full text-left flex items-center gap-3 disabled:cursor-default"
          >
            <div
              className={cn(
                'rounded-xl flex items-center justify-center overflow-hidden shrink-0 font-extrabold text-sm',
                compactStaff ? 'w-10 h-10' : 'w-11 h-11',
                isVacant
                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-[#F9D423]'
                  : tier === 'top'
                  ? 'bg-amber-50 dark:bg-[#F9D423]/15 text-amber-600 dark:text-[#F9D423]'
                  : bidangAccent.softBgClass + ' ' + bidangAccent.textClass
              )}
            >
              {isVacant ? (
                <UserPlus size={compactStaff ? 16 : 18} />
              ) : employee.photoUrl ? (
                <StoredImage
                  src={employee.photoUrl}
                  alt={employee.fullName}
                  className="w-full h-full object-cover"
                  fallback={employee.fullName?.[0]?.toUpperCase() || <User size={18} />}
                />
              ) : (
                employee.fullName?.[0]?.toUpperCase() || <User size={18} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {isVacant && !isEditMode && (
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-[#F9D423]">
                    Jabatan Kosong ·
                  </span>
                )}
              </div>
              <h4 className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate pr-4">
                {employee.fullName}
              </h4>
              <p
                className={cn(
                  'text-[11px] font-bold truncate mt-0.5',
                  isVacant
                    ? 'text-amber-700 dark:text-[#F9D423]'
                    : tier === 'top'
                    ? 'text-amber-600 dark:text-[#F9D423]'
                    : 'text-[#0072BC] dark:text-[#72C8F1]'
                )}
              >
                {employee.jabatanLengkap || 'Staf Pelaksana'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                {bidangName} · {employee.unitPelaksana}
              </p>
            </div>
          </button>

          {tier === 'top' && !isEditMode && (
            <Trophy
              size={14}
              className="absolute top-3 right-3 text-amber-500 dark:text-[#F9D423] pointer-events-none"
            />
          )}

          {externalSupervisorLabel && (
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 text-[10px] text-[#0072BC] dark:text-[#72C8F1] font-medium">
              <ArrowUpRight size={11} className="shrink-0" />
              <span className="truncate">Koordinasi: {externalSupervisorLabel}</span>
            </div>
          )}

          {showSupervisorLine && supLabel && !externalSupervisorLabel && (
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
              <UserCheck size={11} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
              <span className="truncate">Atasan: {supLabel}</span>
            </div>
          )}

          {subordinateCount > 0 && onToggleExpand && (
            <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                {subordinateCount} Bawahan Langsung
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand();
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold hover:bg-[#0072BC] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {isExpanded ? 'Tutup' : 'Buka'}
                {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              </button>
            </div>
          )}

          {/* Edit Mode Card Action Controls */}
          {isEditMode && nodeItem && !isVirtual && (
            <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingNode(nodeItem);
                    setDefaultParentForNew(null);
                    setPositionModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[10px] font-bold hover:bg-[#0072BC] hover:text-white transition-colors"
                  title="Edit Pejabat / Jabatan / Atasan"
                >
                  <Edit3 size={11} />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingNode(null);
                    setDefaultParentForNew(nodeItem.nodeId);
                    setPositionModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold hover:bg-[#0072BC] hover:text-white transition-colors"
                  title="Tambah Bawahan di bawah posisi ini"
                >
                  <Plus size={11} />
                  Bawahan
                </button>
              </div>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveNodeOrder(nodeItem, 'up');
                  }}
                  className="p-1 rounded text-slate-400 hover:text-[#0072BC] hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Geser Urutan Naik"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveNodeOrder(nodeItem, 'down');
                  }}
                  className="p-1 rounded text-slate-400 hover:text-[#0072BC] hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Geser Urutan Turun"
                >
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleNodeInactive(nodeItem);
                  }}
                  className="p-1 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  title={isInactive ? 'Aktifkan kembali di bagan' : 'Nonaktifkan / Sembunyikan posisi'}
                >
                  {isInactive ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDeleteNode(nodeItem);
                  }}
                  className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  title="Hapus posisi dari bagan"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderTreeBranch = (node: OrgTreeNode, depth: number = 0): React.ReactNode => {
    const rank = node.nodeItem?.tierRank ?? getRoleTierRank(node.employee.jabatanLengkap);
    const tier: 'top' | 'mid' | 'lead' | 'staff' =
      depth === 0 && (rank === 0 || node.children.length > 0)
        ? 'top'
        : rank === 1
        ? 'mid'
        : rank === 2
        ? 'lead'
        : 'staff';

    const hasChildren = node.children.length > 0;
    const isExpanded = !collapsedNodes.has(node.key);

    return (
      <div key={node.key} className="flex flex-col items-center shrink-0">
        <NodeCard
          employee={node.employee}
          nodeItem={node.nodeItem}
          tier={tier}
          isVirtual={node.isVirtual}
          externalSupervisorLabel={node.externalSupervisorLabel}
          subordinateCount={node.children.length}
          isExpanded={isExpanded}
          onToggleExpand={hasChildren ? () => toggleNodeCollapse(node.key) : undefined}
          highlightMatch={node.matchesFilter}
          align="center"
        />

        {hasChildren && isExpanded && (
          <div className="flex flex-col items-center">
            {/* Vertical stem down from parent */}
            <div className="w-px h-7 bg-[#72C8F1]/80 dark:bg-[#0072BC]/70" />

            {/* Horizontal sibling row */}
            <div className="flex items-start justify-center">
              {node.children.map((child, idx) => {
                const isOnly = node.children.length === 1;
                const isFirst = idx === 0;
                const isLast = idx === node.children.length - 1;

                return (
                  <div key={child.key} className="relative flex flex-col items-center px-3 pt-6">
                    {/* Horizontal crossbar connecting siblings */}
                    {!isOnly && (
                      <div
                        className="absolute top-0 h-px bg-[#72C8F1]/80 dark:bg-[#0072BC]/70"
                        style={{
                          left: isFirst ? '50%' : 0,
                          right: isLast ? '50%' : 0,
                        }}
                      />
                    )}
                    {/* Vertical drop into child card */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-6 bg-[#72C8F1]/80 dark:bg-[#0072BC]/70" />
                    {renderTreeBranch(child, depth + 1)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Dedicated 3-Level Column Hierarchy Renderer specifically for UP Kapuas
  const renderUpKapuasHierarchy = (): React.ReactNode => {
    const model = buildUpKapuasHierarchyModel(treeModel.structuredRoots, collapsedNodes);
    const columnRows = chunkColumnsIntoBalancedRows(model.bidangColumns, 6);
    const managerExpanded = model.managerNode ? !collapsedNodes.has(model.managerNode.key) : true;

    return (
      <div className="flex flex-col items-center w-max min-w-full">
        {/* Extra Root Leaders if present */}
        {model.extraRootLeaders.length > 0 && (
          <div className="flex flex-wrap justify-center gap-5 mb-6">
            {model.extraRootLeaders.map((leader) => (
              <NodeCard
                key={leader.key}
                employee={leader.employee}
                nodeItem={leader.nodeItem}
                tier="top"
                isVirtual={leader.isVirtual}
                externalSupervisorLabel={leader.externalSupervisorLabel}
                highlightMatch={leader.matchesFilter}
                align="center"
              />
            ))}
          </div>
        )}

        {/* Level 1: Manager UP Kapuas (Top Center) */}
        {model.managerNode && (
          <div className="flex flex-col items-center">
            <NodeCard
              employee={model.managerNode.employee}
              nodeItem={model.managerNode.nodeItem}
              tier="top"
              wide
              isVirtual={model.managerNode.isVirtual}
              externalSupervisorLabel={model.managerNode.externalSupervisorLabel}
              subordinateCount={model.managerNode.children.length}
              isExpanded={managerExpanded}
              onToggleExpand={
                model.managerNode.children.length > 0
                  ? () => toggleNodeCollapse(model.managerNode!.key)
                  : undefined
              }
              highlightMatch={model.managerNode.matchesFilter}
              align="center"
            />
            {columnRows.length > 0 && (
              <div className="w-0.5 h-7 bg-[#72C8F1]/85 dark:bg-[#0072BC]/80" />
            )}
          </div>
        )}

        {/* Level 2 (Horizontal Balanced Rows of Pejabat Bidang) + Level 3 (Vertical Staff Columns) */}
        <div className="flex flex-col items-center gap-9 w-full">
          {columnRows.map((rowCols, rowIdx) => (
            <div key={`upk-row-${rowIdx}`} className="flex items-start justify-center">
              {rowCols.map((col, colIdx) => {
                const isOnly = rowCols.length === 1;
                const isFirst = colIdx === 0;
                const isLast = colIdx === rowCols.length - 1;
                const headRank =
                  col.headNode.nodeItem?.tierRank ??
                  getRoleTierRank(col.headNode.employee.jabatanLengkap);
                const headTier: 'top' | 'mid' | 'lead' | 'staff' =
                  headRank === 0 ? 'top' : headRank === 2 ? 'lead' : 'mid';
                const totalStaffInCol = col.staffEntries.length;
                const hasColumnStaff = col.headNode.children.length > 0 || totalStaffInCol > 0;
                const colExpanded = !collapsedNodes.has(col.headNode.key);

                return (
                  <div
                    key={col.headNode.key}
                    className={cn(
                      'relative flex flex-col items-center px-2.5 shrink-0',
                      (rowIdx === 0 && model.managerNode) || rowIdx > 0 ? 'pt-6' : 'pt-0'
                    )}
                  >
                    {/* Horizontal Crossbar Bus across Pejabat Bidang Columns */}
                    {((rowIdx === 0 && model.managerNode) || rowIdx > 0) && !isOnly && (
                      <div
                        className={cn(
                          'absolute top-0 h-px',
                          rowIdx === 0
                            ? 'bg-[#72C8F1]/85 dark:bg-[#0072BC]/80'
                            : 'border-t border-dashed border-[#72C8F1]/70 dark:border-[#0072BC]/60'
                        )}
                        style={{
                          left: isFirst ? '50%' : 0,
                          right: isLast ? '50%' : 0,
                        }}
                      />
                    )}
                    {/* Vertical Drop Connector into Pejabat Bidang Card */}
                    {((rowIdx === 0 && model.managerNode) || rowIdx > 0) && (
                      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-6 bg-[#72C8F1]/85 dark:bg-[#0072BC]/80" />
                    )}

                    {/* Pejabat Bidang Column Container */}
                    <div className="flex flex-col items-start w-[262px] sm:w-[276px]">
                      <NodeCard
                        employee={col.headNode.employee}
                        nodeItem={col.headNode.nodeItem}
                        tier={headTier}
                        isVirtual={col.headNode.isVirtual}
                        externalSupervisorLabel={col.headNode.externalSupervisorLabel}
                        subordinateCount={totalStaffInCol}
                        isExpanded={colExpanded}
                        onToggleExpand={
                          hasColumnStaff ? () => toggleNodeCollapse(col.headNode.key) : undefined
                        }
                        highlightMatch={col.headNode.matchesFilter}
                        align="start"
                      />

                      {/* Level 3: Vertical Staff Stack with Left Spine & Horizontal Elbows */}
                      {colExpanded && totalStaffInCol > 0 && (
                        <div className="relative pl-5 pt-3 flex flex-col gap-2.5 w-full">
                          {/* Vertical spine running along left edge */}
                          <div className="absolute left-2.5 top-0 bottom-10 w-px bg-[#72C8F1]/85 dark:bg-[#0072BC]/75" />

                          {col.staffEntries.map((entry) => {
                            const staffRank =
                              entry.node.nodeItem?.tierRank ??
                              getRoleTierRank(entry.node.employee.jabatanLengkap);
                            const staffTier: 'top' | 'mid' | 'lead' | 'staff' =
                              staffRank === 1 ? 'mid' : staffRank === 2 ? 'lead' : 'staff';

                            return (
                              <div key={entry.node.key} className="relative w-full">
                                {/* Horizontal elbow from spine into staff card */}
                                <div className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-2.5 h-px bg-[#72C8F1]/85 dark:bg-[#0072BC]/75" />
                                <NodeCard
                                  employee={entry.node.employee}
                                  nodeItem={entry.node.nodeItem}
                                  tier={staffTier}
                                  compactStaff
                                  isVirtual={entry.node.isVirtual}
                                  externalSupervisorLabel={entry.node.externalSupervisorLabel}
                                  showSupervisorLine={entry.depthInColumn > 0}
                                  highlightMatch={entry.node.matchesFilter}
                                  align="start"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Struktur Organisasi SIMAP"
          subtitle="Menyusun hierarki jabatan dan pemisahan bagan per unit kerja..."
          icon={ShieldCheck}
        />
        <CardGridSkeleton count={6} />
      </div>
    );
  }

  const staffEmployeesForTier = tierHierarchyNodes.staffs;
  const displayedStaffNodes = showAllStaff
    ? staffEmployeesForTier
    : staffEmployeesForTier.slice(0, 12);

  const renderUnitChartCanvas = () => (
    <div className="space-y-6">
      {/* Interactive Tree Controls Toolbar */}
      <div className="corporate-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
          <Move size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
          <span>
            {isEditMode
              ? 'Drag & Drop kartu ke atas kartu atasan lain untuk mengubah garis komando, atau seret ke zona Pimpinan Unit.'
              : 'Seret area kanvas untuk menggeser bagan · Klik kartu pegawai untuk detail profil'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {treeModel.parentKeysWithChildren.length > 0 && (
            <>
              <button
                type="button"
                onClick={expandAllBranches}
                className="px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#0072BC] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Buka Semua Cabang
              </button>
              <button
                type="button"
                onClick={collapseAllBranches}
                className="px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:border-[#0072BC] transition-colors whitespace-nowrap shrink-0"
              >
                Ringkas Cabang
              </button>
            </>
          )}

          {/* Zoom + Fit to Screen Controls */}
          <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
              className="p-1 text-slate-500 hover:text-[#0072BC] dark:text-slate-300"
              title="Perkecil Bagan"
            >
              <ZoomOut size={14} />
            </button>
            <span className="text-[11px] font-bold font-mono tabular-nums text-[#173B65] dark:text-slate-200 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              className="p-1 text-slate-500 hover:text-[#0072BC] dark:text-slate-300"
              title="Perbesar Bagan"
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              onClick={handleFitToScreen}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20 transition-colors whitespace-nowrap shrink-0"
              title="Sesuaikan Ukuran ke Layar"
            >
              <Scan size={12} />
              Fit
            </button>
            {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
              <button
                type="button"
                onClick={handleResetView}
                className="p-1 text-slate-400 hover:text-[#0072BC]"
                title="Reset Posisi & Zoom 100%"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200 text-xs font-bold hover:border-[#0072BC] hover:text-[#0072BC] transition-colors whitespace-nowrap shrink-0"
            title={isFullscreen ? 'Keluar dari Mode Fullscreen (Esc)' : 'Tampilkan Bagan Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {isFullscreen ? 'Tutup Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {/* Drop Zone to Promote Node to Root Level in Edit Mode */}
      {isEditMode && draggingNodeId && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dragOverTarget !== '__ROOT__') setDragOverTarget('__ROOT__');
          }}
          onDragLeave={() => {
            if (dragOverTarget === '__ROOT__') setDragOverTarget(null);
          }}
          onDrop={handleDropOnRootZone}
          className={cn(
            'p-4 rounded-2xl border-2 border-dashed text-center text-xs font-extrabold transition-all',
            dragOverTarget === '__ROOT__'
              ? 'border-[#0072BC] bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] scale-[1.01]'
              : 'border-amber-400 dark:border-amber-600 bg-amber-50/70 dark:bg-amber-950/20 text-amber-800 dark:text-[#F9D423]'
          )}
        >
          Lepas kartu di sini untuk menempatkan posisi sebagai Pimpinan Puncak / Root Unit (tanpa atasan internal)
        </div>
      )}

      {/* Interactive Landscape Org Tree Viewport with Drag/Pan */}
      {treeModel.structuredRoots.length > 0 ? (
        <div
          ref={viewportRef}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          className={cn(
            'corporate-card p-5 sm:p-8 overflow-auto bg-[#F8FBFD] dark:bg-[#0B172A]/60 select-none',
            isFullscreen ? 'min-h-[calc(100vh-220px)] flex-1' : 'min-h-[420px] max-h-[78vh]',
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          )}
        >
          <div
            ref={treeContentRef}
            className="w-max min-w-full flex flex-wrap justify-center items-start gap-12 transition-transform duration-100"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: 'top center',
            }}
          >
            {selectedTab === 'UP Kapuas'
              ? renderUpKapuasHierarchy()
              : treeModel.structuredRoots.map((root) => renderTreeBranch(root, 0))}
          </div>
        </div>
      ) : (
        <div className="corporate-card">
          <EmptyState
            icon={GitFork}
            title="Belum Ada Hirarki Atasan Terhubung di Unit Ini"
            description="Gunakan tombol Edit Struktur Organisasi untuk menambahkan posisi pejabat/staff atau menghubungkan atasan langsung secara visual."
          />
        </div>
      )}

      {/* Auto Vacant Structural Slots Marker (Mode Data Pegawai) */}
      {unitAutoVacantSlots.length > 0 && (
        <div className="corporate-card p-5 sm:p-6 space-y-4 border-dashed border-amber-300 dark:border-amber-700/70 bg-amber-50/40 dark:bg-amber-950/15">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-amber-800 dark:text-[#F9D423]">
                Penanda Jabatan Struktural Belum Terisi ({unitAutoVacantSlots.length})
              </h3>
              <p className="text-xs text-amber-700/90 dark:text-amber-300/80 mt-0.5">
                Posisi struktural standar pada {selectedTab} yang saat ini belum memiliki pejabat aktif di Data Pegawai SIMAP
              </p>
            </div>
            {isEditMode && (
              <button
                type="button"
                onClick={() => handleSwitchDraftMode('custom_structure')}
                className="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors whitespace-nowrap shrink-0"
              >
                Masukkan ke Bagan (Mode Pengaturan)
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {unitAutoVacantSlots.map((slot) => (
              <div
                key={slot.id}
                className="p-3.5 rounded-xl bg-white dark:bg-[#0E1A2E] border border-dashed border-amber-300 dark:border-amber-700/80 flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-[#F9D423]/15 text-amber-600 dark:text-[#F9D423] flex items-center justify-center shrink-0">
                  <UserPlus size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#F9D423]">
                    Jabatan Kosong
                  </p>
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 mt-0.5">
                    {slot.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {slot.bidang} · {selectedTab}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Employees Placed in Unit Without Supervisor Link */}
      {treeModel.unlinkedNodes.length > 0 && (
        <div className="corporate-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                Personel Penempatan Bidang / Belum Terhubung Atasan ({treeModel.unlinkedNodes.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pegawai aktif pada unit ini yang belum memiliki jabatan struktural atau relasi Atasan Langsung, dikelompokkan sesuai penempatan bidang kerjanya
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {treeModel.unlinkedNodes.map((nodeItem) => {
              const emp = nodeItemToEmployee(nodeItem, byId);
              const bidang = nodeItem.bidang;
              const accent = getBidangAccent(bidang);
              return (
                <button
                  key={nodeItem.nodeId}
                  type="button"
                  onClick={() => setInspectedNode({ employee: emp, nodeItem })}
                  className="text-left p-3 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 hover:border-[#0072BC] transition-colors flex items-center gap-3 border-t-2"
                  style={{ borderTopColor: accent.barHex }}
                >
                  <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden border border-slate-200 dark:border-slate-700">
                    {emp.photoUrl ? (
                      <StoredImage
                        src={emp.photoUrl}
                        alt={emp.fullName}
                        className="w-full h-full object-cover"
                        fallback={emp.fullName?.[0]?.toUpperCase() || 'P'}
                      />
                    ) : (
                      emp.fullName?.[0]?.toUpperCase() || 'P'
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#173B65] dark:text-slate-100 truncate">
                      {emp.fullName}
                    </p>
                    <p className="text-[11px] text-[#0072BC] dark:text-[#72C8F1] font-semibold truncate">
                      {emp.jabatanLengkap || 'Staf Pelaksana'}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {bidang}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  const pageTitle = activeUnitMeta
    ? `Struktur Organisasi — ${activeUnitMeta.id}`
    : 'Struktur Organisasi SIMAP UP Kapuas';

  const pageSubtitle = activeUnitMeta
    ? `${activeUnitMeta.subtitle} · ${
        workingStructure.mode === 'custom_structure'
          ? 'Mode Pengaturan Struktur Manual'
          : 'Tersinkron dengan Data Pegawai aktif'
      }`
    : 'Pemisahan bagan struktur organisasi per unit kerja PT PLN Nusantara Power UP Kapuas';

  const activeExportCount = filteredNodes.filter((n) => n.status !== 'Nonaktif').length;
  const headerBadge =
    selectedTab === 'OVERVIEW'
      ? `${totalActivePersonnel} Personel Aktif · 5 Unit Kerja`
      : `${activeExportCount} Posisi Aktif · ${treeModel.linkedEmployeeCount} Terhubung Atasan`;

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title={pageTitle}
        subtitle={pageSubtitle}
        icon={ShieldCheck}
        badge={headerBadge}
        actions={
          <>
            {canManage && selectedTab !== 'OVERVIEW' && !isEditMode && (
              <>
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 text-xs font-bold hover:border-[#0072BC] hover:text-[#0072BC] transition-colors whitespace-nowrap shrink-0 shadow-xs"
                >
                  <History size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  Riwayat ({activeUnitRevisions.length})
                </button>
                <button
                  type="button"
                  onClick={enterEditMode}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F9D423] text-[#173B65] text-xs font-extrabold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 shadow-xs"
                >
                  <Edit3 size={14} />
                  Edit Struktur Organisasi
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => openExportPreview('print')}
              disabled={activeExportCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 text-xs font-bold hover:border-[#0072BC] hover:text-[#0072BC] dark:hover:border-[#72C8F1] dark:hover:text-[#72C8F1] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 shadow-xs"
              title="Pratinjau & Cetak Bagan Struktur Organisasi"
            >
              <Printer size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              Cetak
            </button>
            <button
              type="button"
              onClick={() => openExportPreview('png')}
              disabled={activeExportCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 text-xs font-bold hover:border-[#0072BC] hover:text-[#0072BC] dark:hover:border-[#72C8F1] dark:hover:text-[#72C8F1] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 shadow-xs"
              title="Pratinjau & Unduh Gambar PNG 300 DPI"
            >
              <FileImage size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              PNG
            </button>
            <button
              type="button"
              onClick={() => openExportPreview('pdf')}
              disabled={activeExportCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 shadow-xs"
              title="Pratinjau & Unduh Dokumen PDF (Single / Multi Page)"
            >
              <FileText size={14} />
              Preview &amp; PDF
            </button>
          </>
        }
      />

      {editNotice && (
        <div
          className={cn(
            'p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-semibold',
            editNotice.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
              : editNotice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300'
              : 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 border-[#72C8F1]/60 dark:border-[#0072BC]/50 text-[#173B65] dark:text-[#72C8F1]'
          )}
        >
          <div className="flex items-center gap-2">
            {editNotice.type === 'error' ? (
              <AlertCircle size={15} className="shrink-0" />
            ) : (
              <CheckCircle2 size={15} className="shrink-0" />
            )}
            <span>{editNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setEditNotice(null)}
            className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Unit Category Navigation Bar (Overview + 5 Dedicated Units) */}
      <div className="corporate-card p-2.5 sm:p-3 space-y-2.5">
        {/* Mobile Dropdown Selector */}
        <div className="flex md:hidden items-center gap-2 px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
          <Building2 size={15} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
          <select
            value={selectedTab}
            onChange={(e) => handleSelectTab(e.target.value as OrgNavTab)}
            className="w-full bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none"
          >
            <option value="OVERVIEW" className="dark:bg-slate-900">
              Overview Struktur Organisasi ({totalActivePersonnel} Personel)
            </option>
            {unitSummaries.map((u) => (
              <option key={u.meta.id} value={u.meta.id} className="dark:bg-slate-900">
                {u.meta.id} ({u.employees.length} Personel)
              </option>
            ))}
          </select>
        </div>

        {/* Desktop & Tablet Interactive Tab Strip */}
        <div className="hidden md:flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => handleSelectTab('OVERVIEW')}
            className={cn(
              'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0',
              selectedTab === 'OVERVIEW'
                ? 'bg-[#0072BC] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-[#F4F8FB] dark:hover:bg-slate-800 hover:text-[#173B65] dark:hover:text-white'
            )}
          >
            <LayoutGrid size={14} />
            <span>Overview Struktur Organisasi</span>
            <span
              className={cn(
                'text-[11px] font-mono tabular-nums',
                selectedTab === 'OVERVIEW' ? 'text-white/85' : 'text-slate-400'
              )}
            >
              ({totalActivePersonnel})
            </span>
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1 shrink-0" />

          {unitSummaries.map(({ meta, employees: unitEmps }) => {
            const isActive = selectedTab === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => handleSelectTab(meta.id)}
                className={cn(
                  'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0',
                  isActive
                    ? 'bg-[#173B65] dark:bg-[#0072BC] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[#F4F8FB] dark:hover:bg-slate-800 hover:text-[#173B65] dark:hover:text-white'
                )}
              >
                <Building2 size={13} className={isActive ? 'text-[#F9D423]' : 'text-[#0072BC] dark:text-[#72C8F1]'} />
                <span>{meta.shortName}</span>
                <span
                  className={cn(
                    'text-[11px] font-mono tabular-nums',
                    isActive ? 'text-[#F9D423]' : 'text-slate-400'
                  )}
                >
                  ({unitEmps.length})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Admin Edit Mode Workspace Banner & Controls */}
      {isEditMode && selectedTab !== 'OVERVIEW' && (
        <div className="corporate-card p-4 sm:p-5 border-2 border-[#0072BC] bg-gradient-to-r from-[#EAF6FC]/90 via-white to-amber-50/70 dark:from-[#0072BC]/20 dark:via-[#0E1A2E] dark:to-amber-950/20 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-[#0072BC] text-white text-[10px] font-extrabold uppercase tracking-wider">
                  Mode Edit Aktif
                </span>
                <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                  Pengelolaan Pejabat &amp; Staff — {selectedTab}
                </h3>
                {isDirty && (
                  <span className="text-[11px] font-bold text-amber-700 dark:text-[#F9D423]">
                    • Perubahan belum disimpan
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Tambah/edit posisi, atur hierarki dengan Drag &amp; Drop, atau sinkronkan dengan Data Pegawai tanpa mengubah jabatan resmi.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isDirty) {
                    setPendingTabSwitch(null);
                    setConfirmCancelEditOpen(true);
                  } else {
                    exitEditModeDiscard();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:border-red-400 hover:text-red-600 transition-colors whitespace-nowrap shrink-0"
              >
                <X size={14} />
                {isDirty ? 'Batal / Reset' : 'Keluar Mode Edit'}
              </button>
              <button
                type="button"
                disabled={savingDraft}
                onClick={openSaveDialog}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-extrabold hover:bg-[#173B65] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 shadow-sm"
              >
                <Save size={14} />
                Simpan Perubahan
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
            {/* Dual Method Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Metode Struktur:
              </span>
              <div className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleSwitchDraftMode('employee_data')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap',
                    draftMode === 'employee_data'
                      ? 'bg-[#0072BC] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#173B65]'
                  )}
                >
                  A. Mode Data Pegawai
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchDraftMode('custom_structure')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap',
                    draftMode === 'custom_structure'
                      ? 'bg-[#173B65] dark:bg-[#0072BC] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#173B65]'
                  )}
                >
                  B. Mode Pengaturan Struktur
                </button>
              </div>
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingNode(null);
                  setDefaultParentForNew(null);
                  setPositionModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F9D423] text-[#173B65] text-xs font-extrabold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus size={13} />
                + Tambah Pejabat / Staff
              </button>

              <button
                type="button"
                onClick={() => setCategoryModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200 text-xs font-bold hover:border-[#0072BC] transition-colors whitespace-nowrap shrink-0"
              >
                <Sliders size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
                Kategori Posisi ({draftCategories.length})
              </button>

              <button
                type="button"
                onClick={handleSyncFromEmployeeDatabase}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw size={13} />
                Sinkronkan Data Pegawai
              </button>

              <button
                type="button"
                onClick={() => setShowInactiveInEdit((v) => !v)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0',
                  showInactiveInEdit
                    ? 'bg-slate-800 border-slate-800 text-white'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                )}
              >
                {showInactiveInEdit ? <Eye size={13} /> : <EyeOff size={13} />}
                Nonaktif ({draftNodes.filter((n) => n.status === 'Nonaktif').length})
              </button>

              <button
                type="button"
                onClick={() => setHistoryModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-200 text-xs font-bold hover:border-[#0072BC] transition-colors whitespace-nowrap shrink-0"
              >
                <History size={13} className="text-[#0072BC] dark:text-[#72C8F1]" />
                Riwayat &amp; Rollback
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content Area: Overview vs Dedicated Unit Org Chart */}
      {selectedTab === 'OVERVIEW' ? (
        <OrgOverviewSection
          totalActive={totalActivePersonnel}
          totalLinked={totalActiveLinked}
          totalVacant={totalVacantCount}
          unitSummaries={unitSummaries}
          onSelectUnit={(unit) => handleSelectTab(unit)}
          onInspectEmployee={(emp) => setInspectedNode({ employee: emp })}
        />
      ) : (
        <div className="space-y-6">
          {/* Unit Summary Strip & Filters */}
          <div className="corporate-card p-4 space-y-3.5">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              {/* Search + Bidang + Jabatan Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 flex-1">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari nama pegawai, NIP, jabatan, bidang..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                </div>

                <div className="flex items-center gap-2 px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
                  <Layers size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                  <select
                    value={selectedBidang}
                    onChange={(e) => setSelectedBidang(e.target.value)}
                    className="w-full bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none truncate"
                  >
                    <option value="ALL" className="dark:bg-slate-900">
                      Semua Bidang ({displayableNodes.length})
                    </option>
                    {bidangOptions.map((b) => (
                      <option key={b} value={b} className="dark:bg-slate-900">
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 px-3 py-2 bg-[#F4F8FB] dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
                  <Briefcase size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                  <select
                    value={selectedJabatan}
                    onChange={(e) => setSelectedJabatan(e.target.value)}
                    className="w-full bg-transparent text-xs font-bold text-[#173B65] dark:text-slate-200 outline-none truncate"
                  >
                    <option value="ALL" className="dark:bg-slate-900">
                      Semua Jabatan &amp; Level
                    </option>
                    <optgroup label="Kelompok Level Jabatan" className="dark:bg-slate-900">
                      <option value="TIER:0">Level 1 · Manajer Unit</option>
                      <option value="TIER:1">Level 2 · Assistant Manager</option>
                      <option value="TIER:2">Level 3 · Team Leader</option>
                      <option value="TIER:3">Level 4 · Fungsional &amp; Staf</option>
                    </optgroup>
                    {jabatanOptions.length > 0 && (
                      <optgroup label="Jabatan Spesifik Unit" className="dark:bg-slate-900">
                        {jabatanOptions.map((j) => (
                          <option key={j} value={j}>
                            {j}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {/* View Mode Switcher + Vacant Toggle */}
              <div className="flex flex-wrap items-center gap-2 justify-between xl:justify-end">
                <button
                  type="button"
                  onClick={() => setShowVacantSlots((v) => !v)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0',
                    showVacantSlots
                      ? 'bg-amber-50 dark:bg-[#F9D423]/15 border-amber-300 dark:border-[#F9D423]/40 text-amber-800 dark:text-[#F9D423]'
                      : 'bg-[#F4F8FB] dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                  )}
                >
                  <UserPlus size={13} />
                  <span>Jabatan Kosong</span>
                </button>

                <div className="flex items-center gap-1 p-1 bg-[#F4F8FB] dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setViewMode('tree')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0',
                      viewMode === 'tree'
                        ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-[#173B65] dark:hover:text-slate-200'
                    )}
                  >
                    <GitFork size={13} />
                    Bagan Hierarki
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('bidang')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0',
                      viewMode === 'bidang'
                        ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-[#173B65] dark:hover:text-slate-200'
                    )}
                  >
                    <LayoutGrid size={13} />
                    Kelompok Bidang
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('tiers')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0',
                      viewMode === 'tiers'
                        ? 'bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-[#173B65] dark:hover:text-slate-200'
                    )}
                  >
                    <Layers size={13} />
                    Level Jabatan
                  </button>
                </div>
              </div>
            </div>

            {/* Active Filter Reset Strip */}
            {(searchTerm.trim() || selectedBidang !== 'ALL' || selectedJabatan !== 'ALL') && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  Menampilkan <strong className="text-[#173B65] dark:text-slate-100">{filteredNodes.length}</strong> dari{' '}
                  <strong className="text-[#173B65] dark:text-slate-100">{displayableNodes.length}</strong> posisi pada {selectedTab}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedBidang('ALL');
                    setSelectedJabatan('ALL');
                  }}
                  className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                >
                  Reset Filter
                </button>
              </div>
            )}
          </div>

          {/* Chart Body */}
          {filteredNodes.length === 0 && unitAutoVacantSlots.length === 0 ? (
            <div className="corporate-card">
              <EmptyState
                icon={ShieldCheck}
                title={`Belum Ada Posisi pada Filter ${selectedTab}`}
                description="Sesuaikan kata kunci pencarian atau filter, atau gunakan Edit Struktur Organisasi untuk menambahkan posisi pada unit ini."
              />
            </div>
          ) : viewMode === 'tree' ? (
            isFullscreen ? (
              <div className="fixed inset-0 z-50 bg-[#F4F8FB] dark:bg-[#071120] p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      Mode Layar Penuh · PT PLN Nusantara Power UP Kapuas
                    </p>
                    <h3 className="text-lg font-extrabold text-[#173B65] dark:text-slate-100">
                      Struktur Organisasi — {selectedTab} ({activeExportCount} Posisi Aktif)
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openExportPreview('print')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
                    >
                      <Printer size={14} className="text-[#0072BC]" />
                      Cetak
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsFullscreen(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors"
                    >
                      <Minimize2 size={14} />
                      Keluar Fullscreen
                    </button>
                  </div>
                </div>
                {renderUnitChartCanvas()}
              </div>
            ) : (
              renderUnitChartCanvas()
            )
          ) : viewMode === 'bidang' ? (
            <div className="space-y-6">
              {bidangGroupNodes.map((group) => {
                const accent = getBidangAccent(group.bidang);
                const isBidangDropOver = isEditMode && dragOverTarget === `bidang:${group.bidang}`;
                return (
                  <div
                    key={group.bidang}
                    onDragOver={(e) => {
                      if (!isEditMode || !draggingNodeId) return;
                      e.preventDefault();
                      setDragOverTarget(`bidang:${group.bidang}`);
                    }}
                    onDragLeave={() => {
                      if (dragOverTarget === `bidang:${group.bidang}`) setDragOverTarget(null);
                    }}
                    onDrop={(e) => handleDropOnBidangGroup(e, group.bidang)}
                    className={cn(
                      'corporate-card p-5 sm:p-6 space-y-4 border-t-[3px] transition-all',
                      isBidangDropOver && 'ring-2 ring-[#0072BC] bg-[#EAF6FC]/50 dark:bg-[#0072BC]/15'
                    )}
                    style={{ borderTopColor: accent.barHex }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <p className={cn('text-[11px] font-bold uppercase tracking-wider', accent.textClass)}>
                          {accent.label} · {selectedTab}
                        </p>
                        <h3 className="text-base font-extrabold text-[#173B65] dark:text-slate-100 mt-0.5">
                          {group.bidang}
                        </h3>
                      </div>
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        {group.nodes.length} Posisi
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {group.nodes.map((nodeItem) => {
                        const emp = nodeItemToEmployee(nodeItem, byId);
                        const tier: 'top' | 'mid' | 'lead' | 'staff' =
                          nodeItem.tierRank === 0
                            ? 'top'
                            : nodeItem.tierRank === 1
                            ? 'mid'
                            : nodeItem.tierRank === 2
                            ? 'lead'
                            : 'staff';
                        return (
                          <NodeCard
                            key={nodeItem.nodeId}
                            employee={emp}
                            nodeItem={nodeItem}
                            tier={tier}
                            showSupervisorLine
                            align="start"
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-8 pt-2">
              {/* Level 1: Manajer Unit */}
              <div className="flex flex-col items-center space-y-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#F9D423]">
                  Level 1 · Manajerial Unit ({tierHierarchyNodes.managers.length})
                </span>
                <div className="flex flex-wrap justify-center gap-5 w-full">
                  {tierHierarchyNodes.managers.length > 0 ? (
                    tierHierarchyNodes.managers.map((n) => (
                      <NodeCard
                        key={n.nodeId}
                        employee={nodeItemToEmployee(n, byId)}
                        nodeItem={n}
                        tier="top"
                        showSupervisorLine
                      />
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">
                      Tidak ada jabatan Manajer Unit pada filter ini.
                    </p>
                  )}
                </div>
              </div>

              <div className="w-px h-8 bg-[#72C8F1]/60 mx-auto" />

              {/* Level 2: Assistant Manager */}
              <div className="flex flex-col items-center space-y-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                  Level 2 · Assistant Manager / Pejabat Bidang ({tierHierarchyNodes.asmans.length})
                </span>
                <div className="flex flex-wrap justify-center gap-4 w-full">
                  {tierHierarchyNodes.asmans.length > 0 ? (
                    tierHierarchyNodes.asmans.map((n) => (
                      <NodeCard
                        key={n.nodeId}
                        employee={nodeItemToEmployee(n, byId)}
                        nodeItem={n}
                        tier="mid"
                        showSupervisorLine
                      />
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">
                      Tidak ada Assistant Manager pada filter ini.
                    </p>
                  )}
                </div>
              </div>

              <div className="w-px h-8 bg-[#72C8F1]/60 mx-auto" />

              {/* Level 3: Team Leaders */}
              <div className="flex flex-col items-center space-y-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#173B65] dark:text-slate-200">
                  Level 3 · Team Leader ({tierHierarchyNodes.tls.length})
                </span>
                <div className="flex flex-wrap justify-center gap-4 w-full">
                  {tierHierarchyNodes.tls.length > 0 ? (
                    tierHierarchyNodes.tls.map((n) => (
                      <NodeCard
                        key={n.nodeId}
                        employee={nodeItemToEmployee(n, byId)}
                        nodeItem={n}
                        tier="lead"
                        showSupervisorLine
                      />
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">
                      Tidak ada Team Leader pada filter ini.
                    </p>
                  )}
                </div>
              </div>

              <div className="w-px h-8 bg-[#72C8F1]/60 mx-auto" />

              {/* Level 4: Fungsional & Staff Pelaksana */}
              <div className="corporate-card p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                      Pejabat Fungsional, Staf &amp; Pelaksana ({staffEmployeesForTier.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Klik kartu untuk meninjau detail posisi atau profil pegawai
                    </p>
                  </div>
                  {staffEmployeesForTier.length > 12 && (
                    <button
                      type="button"
                      onClick={() => setShowAllStaff((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] rounded-xl text-xs font-bold hover:bg-[#0072BC] hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Users size={14} />
                      {showAllStaff
                        ? 'Tampilkan Lebih Sedikit'
                        : `Tampilkan Semua (${staffEmployeesForTier.length})`}
                      {showAllStaff ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {displayedStaffNodes.map((n) => (
                    <NodeCard
                      key={n.nodeId}
                      employee={nodeItemToEmployee(n, byId)}
                      nodeItem={n}
                      tier="staff"
                      showSupervisorLine
                      align="start"
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Profile / Position Detail Modal */}
      <AnimatePresence>
        {inspectedNode && (
          <div
            className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setInspectedNode(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="corporate-card max-w-md w-full p-6 space-y-5 relative max-h-[90vh] overflow-y-auto"
            >
              <button
                type="button"
                onClick={() => setInspectedNode(null)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center font-extrabold text-xl overflow-hidden shrink-0">
                  {inspectedNode.nodeItem?.status === 'Kosong' ? (
                    <UserPlus size={26} className="text-amber-600 dark:text-[#F9D423]" />
                  ) : inspectedNode.employee.photoUrl ? (
                    <StoredImage
                      src={inspectedNode.employee.photoUrl}
                      alt={inspectedNode.employee.fullName}
                      className="w-full h-full object-cover"
                      fallback={inspectedNode.employee.fullName?.[0]?.toUpperCase() || 'P'}
                    />
                  ) : (
                    inspectedNode.employee.fullName?.[0]?.toUpperCase() || 'P'
                  )}
                </div>
                <div className="min-w-0 pr-6">
                  <h4 className="text-base font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                    {inspectedNode.employee.fullName}
                  </h4>
                  <p className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1]">
                    {inspectedNode.employee.jabatanLengkap}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                    NIP {inspectedNode.employee.nip} · {inspectedNode.nodeItem?.status || inspectedNode.employee.status}
                  </p>
                </div>
              </div>

              {inspectedNode.nodeItem?.refJabatanResmi &&
                inspectedNode.nodeItem.refJabatanResmi !== inspectedNode.employee.jabatanLengkap && (
                  <div className="p-3 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 text-[11px] space-y-0.5">
                    <p className="font-bold text-[#173B65] dark:text-[#72C8F1]">
                      Referensi Data Pegawai Resmi SIMAP:
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">
                      {inspectedNode.nodeItem.refJabatanResmi} · {inspectedNode.nodeItem.refBidangResmi} ({inspectedNode.nodeItem.refUnitResmi})
                    </p>
                  </div>
                )}

              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                  <Building2 size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                  <span>
                    {inspectedNode.employee.unitPelaksana} ·{' '}
                    {inspectedNode.nodeItem?.bidang || resolveEmployeeBidang(inspectedNode.employee)}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                  <Mail size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                  <span className="truncate">{inspectedNode.employee.emailKorporat || '-'}</span>
                </div>
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                  <Phone size={14} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                  <span className="font-mono tabular-nums">
                    {inspectedNode.employee.noTelepon || '-'}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-2 pt-2">
                {canManage && isEditMode && inspectedNode.nodeItem && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetNode = inspectedNode.nodeItem!;
                      setInspectedNode(null);
                      setEditingNode(targetNode);
                      setDefaultParentForNew(null);
                      setPositionModalOpen(true);
                    }}
                    className="w-full py-2.5 bg-[#F9D423] text-[#173B65] rounded-xl text-xs font-extrabold hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
                  >
                    <Edit3 size={14} />
                    Edit Posisi Ini di Draf Bagan
                  </button>
                )}

                {onSelectEmployee &&
                  (inspectedNode.nodeItem?.employeeId
                    ? byId.get(inspectedNode.nodeItem.employeeId)
                    : byId.get(inspectedNode.employee.id || '')) && (
                    <button
                      type="button"
                      onClick={() => {
                        const realEmp = inspectedNode.nodeItem?.employeeId
                          ? byId.get(inspectedNode.nodeItem.employeeId)
                          : byId.get(inspectedNode.employee.id || '');
                        if (!realEmp) return;
                        setInspectedNode(null);
                        onSelectEmployee(realEmp);
                      }}
                      className="w-full py-2.5 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65] transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink size={14} />
                      Buka Profil Lengkap Pegawai
                    </button>
                  )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modals for Admin Edit Workflow */}
      {selectedTab !== 'OVERVIEW' && (
        <>
          <OrgPositionModal
            open={positionModalOpen}
            unitId={selectedTab}
            editingNode={editingNode}
            defaultParentNodeId={defaultParentForNew}
            categories={draftCategories}
            existingNodes={draftNodes}
            allEmployees={activeEmployees}
            onClose={() => {
              setPositionModalOpen(false);
              setEditingNode(null);
              setDefaultParentForNew(null);
            }}
            onSave={handleSavePositionModal}
          />

          <OrgCategoryManagerModal
            open={categoryModalOpen}
            unitId={selectedTab}
            categories={draftCategories}
            nodes={draftNodes}
            onClose={() => setCategoryModalOpen(false)}
            onSaveCategories={handleSaveCategoriesModal}
          />

          <OrgRevisionHistoryModal
            open={historyModalOpen}
            unitId={selectedTab}
            revisions={activeUnitRevisions}
            canManage={canManage}
            onClose={() => setHistoryModalOpen(false)}
            onRollback={handleRollbackRevision}
          />
        </>
      )}

      {/* Confirm Delete Node from Chart */}
      <ConfirmDialog
        open={Boolean(pendingDeleteNode)}
        title="Hapus Posisi dari Bagan Organisasi?"
        confirmLabel="Ya, Hapus dari Bagan"
        description={
          pendingDeleteNode
            ? `Posisi "${pendingDeleteNode.positionTitle}" (${pendingDeleteNode.displayName}) akan dihapus dari tampilan bagan ${selectedTab}. Data resmi pegawai pada modul Data Pegawai SIMAP TIDAK akan terhapus.`
            : ''
        }
        onConfirm={handleConfirmDeleteNode}
        onCancel={() => setPendingDeleteNode(null)}
      />

      {/* Confirm Cancel / Discard Draft Changes */}
      <ConfirmDialog
        open={confirmCancelEditOpen}
        title="Batalkan Perubahan Draf?"
        confirmLabel="Ya, Batalkan Perubahan"
        description="Anda memiliki perubahan draf struktur organisasi yang belum disimpan. Jika dibatalkan, seluruh perubahan yang belum disimpan akan dikembalikan seperti semula."
        onConfirm={exitEditModeDiscard}
        onCancel={() => {
          setConfirmCancelEditOpen(false);
          setPendingTabSwitch(null);
        }}
      />

      {/* Confirm Save Changes Modal with Summary Note */}
      {saveConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !savingDraft && setSaveConfirmOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] flex items-center justify-center shrink-0">
                <Save size={19} />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                  Simpan Perubahan Struktur Organisasi?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Perubahan pada bagan <strong>{selectedTab}</strong> akan disimpan dan dicatat ke dalam riwayat revisi. Data jabatan resmi pegawai tetap tidak berubah.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[#173B65] dark:text-slate-200">
                Catatan Ringkas Perubahan (Riwayat Revisi)
              </label>
              <input
                type="text"
                value={changeSummaryInput}
                onChange={(e) => setChangeSummaryInput(e.target.value)}
                placeholder="Misal: Pembaruan posisi Asman Operasi dan staff pelaksana"
                className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingDraft}
                onClick={() => setSaveConfirmOpen(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={savingDraft}
                onClick={handleConfirmSaveStructure}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65] disabled:opacity-50 transition-colors"
              >
                {savingDraft && <Loader2 size={14} className="animate-spin" />}
                Ya, Simpan Sekarang
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Live Export & Print Preview Studio Modal */}
      <OrgExportPreviewModal
        open={exportPreviewOpen}
        initialFocusAction={exportPreviewFocus}
        baseOptions={exportBaseOptions}
        onClose={() => setExportPreviewOpen(false)}
      />
    </div>
  );
};

function empPlaceholder(
  id: string,
  fullName: string,
  jabatanLengkap: string,
  bidang: string,
  unitPelaksana: string
): Employee {
  return {
    id,
    fullName,
    nip: '-',
    unitPelaksana,
    subUnit: '',
    bidang,
    jabatanLengkap,
    personGrade: '-',
    positionGrade: '-',
    tanggalMasuk: '',
    tanggalCalonPegawai: '',
    emailKorporat: '',
    alamatLengkap: '',
    tanggalLahir: '',
    tanggalMulaiJabatan: '',
    tanggalPengangkatan: '',
    tanggalPensiunNormal: '',
    jenisKelamin: 'Laki-laki',
    agama: '',
    noTelepon: '',
    noNPWP: '',
    noKTP: '',
    noBPJSKesehatan: '',
    noBPJSKetenagakerjaan: '',
    pendidikanTerakhir: '',
    status: 'Pegawai Organik',
    perusahaan: 'PT PLN Nusantara Power',
    createdAt: null,
    updatedAt: null,
  };
}

export default OrgStructure;
