import { getRoleTierRank, isExecutiveTitle } from './orgUnits';
import { Employee, OrgStructureNodeItem } from '../types';

export interface GenericOrgTreeNode {
  key: string;
  employee: Employee;
  nodeItem?: OrgStructureNodeItem;
  isVirtual?: boolean;
  isVacantNode?: boolean;
  externalSupervisorLabel?: string;
  children: GenericOrgTreeNode[];
  matchesFilter?: boolean;
}

export interface UpKapuasStaffEntry<T extends GenericOrgTreeNode = GenericOrgTreeNode> {
  node: T;
  depthInColumn: number;
  parentDisplayName?: string;
}

export interface UpKapuasBidangColumn<T extends GenericOrgTreeNode = GenericOrgTreeNode> {
  headNode: T;
  bidangLabel: string;
  staffEntries: UpKapuasStaffEntry<T>[];
  isDirectSubordinateOfManager: boolean;
}

export interface UpKapuasHierarchyModel<T extends GenericOrgTreeNode = GenericOrgTreeNode> {
  managerNode: T | null;
  extraRootLeaders: T[];
  bidangColumns: UpKapuasBidangColumn<T>[];
}

const getNodeTier = (node: GenericOrgTreeNode): number => {
  if (typeof node.nodeItem?.tierRank === 'number') return node.nodeItem.tierRank;
  return getRoleTierRank(node.employee.jabatanLengkap);
};

const flattenColumnDescendants = <T extends GenericOrgTreeNode>(
  children: T[],
  collapsedNodes: Set<string>,
  parentNode: T,
  depth: number,
  out: UpKapuasStaffEntry<T>[]
) => {
  for (const child of children) {
    out.push({
      node: child,
      depthInColumn: depth,
      parentDisplayName: parentNode.employee.fullName,
    });
    if (child.children.length > 0 && !collapsedNodes.has(child.key)) {
      flattenColumnDescendants(
        child.children as T[],
        collapsedNodes,
        child,
        depth + 1,
        out
      );
    }
  }
};

/**
 * Organizes UP Kapuas into the 3-level structured hierarchy:
 * Level 1: Manager UP Kapuas (top center)
 * Level 2: Assistant Manager / Pejabat Bidang (horizontal columns below Manager)
 * Level 3: Staff / Pegawai Pelaksana (stacked vertically inside each Pejabat Bidang column)
 */
export function buildUpKapuasHierarchyModel<T extends GenericOrgTreeNode>(
  structuredRoots: T[],
  collapsedNodes: Set<string>
): UpKapuasHierarchyModel<T> {
  if (structuredRoots.length === 0) {
    return {
      managerNode: null,
      extraRootLeaders: [],
      bidangColumns: [],
    };
  }

  // Pick primary Manager UP Kapuas root (tier 0, or executive/largest subtree root)
  const managerCandidate =
    structuredRoots.find((r) => getNodeTier(r) === 0) ||
    structuredRoots.find(
      (r) => isExecutiveTitle(r.employee.jabatanLengkap) && r.children.length > 0
    ) ||
    structuredRoots[0];

  const managerIsTrueTop =
    getNodeTier(managerCandidate) === 0 ||
    isExecutiveTitle(managerCandidate.employee.jabatanLengkap) ||
    managerCandidate.children.length > 0;

  if (!managerIsTrueTop) {
    // No top manager root present; treat roots as standalone bidang columns
    const columns: UpKapuasBidangColumn<T>[] = structuredRoots.map((root) => {
      const staffEntries: UpKapuasStaffEntry<T>[] = [];
      if (!collapsedNodes.has(root.key)) {
        flattenColumnDescendants(
          root.children as T[],
          collapsedNodes,
          root,
          0,
          staffEntries
        );
      }
      return {
        headNode: root,
        bidangLabel: root.nodeItem?.bidang || root.employee.bidang || 'Bidang Umum',
        staffEntries,
        isDirectSubordinateOfManager: false,
      };
    });

    return {
      managerNode: null,
      extraRootLeaders: [],
      bidangColumns: columns,
    };
  }

  const bidangColumns: UpKapuasBidangColumn<T>[] = [];
  const extraRootLeaders: T[] = [];

  // 1. Direct children of Manager UP Kapuas become primary Pejabat Bidang columns
  if (!collapsedNodes.has(managerCandidate.key)) {
    for (const child of managerCandidate.children as T[]) {
      const staffEntries: UpKapuasStaffEntry<T>[] = [];
      if (!collapsedNodes.has(child.key)) {
        flattenColumnDescendants(
          child.children as T[],
          collapsedNodes,
          child,
          0,
          staffEntries
        );
      }
      bidangColumns.push({
        headNode: child,
        bidangLabel: child.nodeItem?.bidang || child.employee.bidang || 'Bidang Umum',
        staffEntries,
        isDirectSubordinateOfManager: true,
      });
    }
  }

  // 2. Any secondary roots (e.g., unlinked Assistant Managers, Team Leaders, or Vacant Pejabat Bidang)
  for (const root of structuredRoots) {
    if (root.key === managerCandidate.key) continue;
    const rank = getNodeTier(root);
    if (rank === 0 && !root.isVacantNode) {
      extraRootLeaders.push(root);
    } else {
      const staffEntries: UpKapuasStaffEntry<T>[] = [];
      if (!collapsedNodes.has(root.key)) {
        flattenColumnDescendants(
          root.children as T[],
          collapsedNodes,
          root,
          0,
          staffEntries
        );
      }
      bidangColumns.push({
        headNode: root,
        bidangLabel: root.nodeItem?.bidang || root.employee.bidang || 'Bidang Umum',
        staffEntries,
        isDirectSubordinateOfManager: false,
      });
    }
  }

  return {
    managerNode: managerCandidate,
    extraRootLeaders,
    bidangColumns,
  };
}

/**
 * Splits columns into balanced horizontal rows capped at maxColsPerRow
 * so the hierarchy never expands excessively wide horizontally.
 */
export function chunkColumnsIntoBalancedRows<T>(
  columns: T[],
  maxColsPerRow: number = 6
): T[][] {
  if (columns.length === 0) return [];
  if (columns.length <= maxColsPerRow) return [columns];
  const rowCount = Math.ceil(columns.length / maxColsPerRow);
  const perRow = Math.ceil(columns.length / rowCount);
  const rows: T[][] = [];
  for (let i = 0; i < columns.length; i += perRow) {
    rows.push(columns.slice(i, i + perRow));
  }
  return rows;
}
