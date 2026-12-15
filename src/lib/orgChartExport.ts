import jsPDF from 'jspdf';
import { Employee, OrgStructureNodeItem } from '../types';
import { isStoredFileUrl, resolveStoredFile } from './fileStorage';
import {
  ExpectedStructuralSlot,
  getBidangAccent,
  getRoleTierRank,
  resolveEmployeeBidang,
} from '../data/orgUnits';
import {
  buildUpKapuasHierarchyModel,
  chunkColumnsIntoBalancedRows,
  UpKapuasBidangColumn,
} from '../data/upKapuasLayout';

export interface ExportOrgTreeNode {
  key: string;
  employee: Employee;
  nodeItem?: OrgStructureNodeItem;
  isVirtual?: boolean;
  isVacantNode?: boolean;
  externalSupervisorLabel?: string;
  children: ExportOrgTreeNode[];
}

export interface ExportTierHierarchy {
  managers: Employee[];
  asmans: Employee[];
  tls: Employee[];
  staffs: Employee[];
}

export interface ExportBidangGroup {
  bidang: string;
  employees: Employee[];
}

export type PaperSizeOption = 'auto' | 'a4' | 'a3' | 'a2' | 'custom';
export type OrientationOption = 'auto' | 'landscape' | 'portrait';
export type PdfPageMode = 'single' | 'multi';

export interface ExportPresetOptions {
  paperSize?: PaperSizeOption;
  orientation?: OrientationOption;
  pdfPageMode?: PdfPageMode;
  customWidthMm?: number;
  customHeightMm?: number;
  columnsPerPage?: number;
}

export interface ExportOrgChartOptions {
  format: 'png' | 'pdf' | 'print';
  viewMode: 'tree' | 'tiers' | 'bidang';
  selectedUnit: string;
  selectedBidang?: string;
  selectedJabatan?: string;
  searchTerm: string;
  structuredRoots: ExportOrgTreeNode[];
  unlinkedEmployees: Employee[];
  tierHierarchy: ExportTierHierarchy;
  bidangGroups?: ExportBidangGroup[];
  vacantSlots?: ExpectedStructuralSlot[];
  collapsedNodes: Set<string>;
  resolveSupervisorName: (emp: Employee) => string | undefined;
  totalPersonnel: number;
  linkedCount: number;
  preset?: ExportPresetOptions;
}

export interface RenderedOrgPage {
  pageNumber: number;
  totalPages: number;
  label: string;
  canvas: HTMLCanvasElement;
  dataUrl: string;
  logicalW: number;
  logicalH: number;
  pageWmm: number;
  pageHmm: number;
  pixelW: number;
  pixelH: number;
  effectiveDpi: number;
}

export interface RenderOrgChartResult {
  pages: RenderedOrgPage[];
  resolvedOrientation: 'landscape' | 'portrait';
  resolvedPaperLabel: string;
  isUpKapuasColumnLayout: boolean;
}

type CardTier = 'top' | 'mid' | 'lead' | 'staff';

const SIMAP_LOGO_PATH = '/assets/aistudio/SIMAP_Corporate_Power_Management_Logo_dcb49041.png';

const CARD_W = 248;
const CARD_H = 88;
const H_GAP = 22;
const GRID_ROW_GAP = 16;
const PAGE_PAD_X = 48;
const HEADER_H = 108;
const FOOTER_H = 44;

// UP Kapuas 3-level Column Layout constants
const UPK_MANAGER_W = 296;
const UPK_MANAGER_H = 92;
const UPK_COL_W = 264;
const UPK_STAFF_INDENT = 20;
const UPK_STAFF_W = UPK_COL_W - UPK_STAFF_INDENT;
const UPK_STAFF_H = 82;
const UPK_STAFF_GAP = 12;
const UPK_COL_GAP = 22;
const UPK_MANAGER_STEM_H = 50;
const UPK_ROW_GAP = 42;

const loadImageSafe = (src: string, timeoutMs = 4000, useCors = true): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });

const loadEmployeePhotoMap = async (employees: Employee[]): Promise<Map<string, HTMLImageElement>> => {
  const map = new Map<string, HTMLImageElement>();
  const uniqueUrls = Array.from(
    new Set(employees.map((e) => e.photoUrl).filter((u): u is string => Boolean(u && u.trim())))
  );

  await Promise.all(
    uniqueUrls.map(async (rawUrl) => {
      try {
        if (isStoredFileUrl(rawUrl)) {
          const resolved = await resolveStoredFile(rawUrl);
          const img = await loadImageSafe(resolved.blobUrl, 4000, false);
          if (img) map.set(rawUrl, img);
        } else {
          const img = await loadImageSafe(rawUrl, 3500, true);
          if (img) map.set(rawUrl, img);
        }
      } catch {
        // Fallback smoothly to initial avatar
      }
    })
  );

  return map;
};

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
) => {
  const [tl, tr, br, bl] = typeof r === 'number' ? [r, r, r, r] : r;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
};

const truncateText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string => {
  const safe = (text || '').trim();
  if (!safe) return '';
  if (ctx.measureText(safe).width <= maxWidth) return safe;
  let lo = 0;
  let hi = safe.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${safe.slice(0, mid)}…`).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${safe.slice(0, lo)}…` : '…';
};

const drawCoverImage = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) => {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
};

interface CardDrawConfig {
  employee: Employee;
  x: number;
  y: number;
  cardWidth?: number;
  cardHeight?: number;
  tier: CardTier;
  isVirtual?: boolean;
  isVacant?: boolean;
  subordinateCount?: number;
  isCollapsed?: boolean;
  supervisorName?: string;
  compactStaff?: boolean;
  bidangOverride?: string;
}

const drawEmployeeCard = (
  ctx: CanvasRenderingContext2D,
  cfg: CardDrawConfig,
  photoMap: Map<string, HTMLImageElement>
) => {
  const {
    employee,
    x,
    y,
    cardWidth,
    cardHeight,
    tier,
    isVirtual,
    isVacant: explicitVacant,
    subordinateCount = 0,
    isCollapsed = false,
    supervisorName,
    compactStaff = false,
    bidangOverride,
  } = cfg;
  const isVacant = Boolean(explicitVacant || employee.id?.startsWith('vacant_'));
  const w = cardWidth ?? CARD_W;
  const h = cardHeight ?? CARD_H;

  ctx.save();

  // Soft elevation shadow
  ctx.shadowColor = tier === 'top' ? 'rgba(23, 59, 101, 0.16)' : 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = tier === 'top' ? 14 : 8;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.5;

  drawRoundedRect(ctx, x, y, w, h, 11);
  ctx.fillStyle = isVacant ? '#FFFBEB' : isVirtual ? '#F8FAFC' : '#FFFFFF';
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (isVirtual || isVacant) {
    ctx.setLineDash([4, 3]);
  }
  ctx.strokeStyle = isVacant ? '#F59E0B' : tier === 'top' ? '#B9D7EE' : '#DCE6F2';
  ctx.lineWidth = tier === 'top' ? 1.25 : 1;
  ctx.stroke();
  ctx.setLineDash([]);

  // Top accent bar matching tier
  const accentColor =
    tier === 'top'
      ? '#F9D423'
      : tier === 'mid'
      ? '#0072BC'
      : tier === 'lead'
      ? '#72C8F1'
      : '#CBD5E1';
  const accentH = tier === 'top' ? 5 : tier === 'staff' ? 2.5 : 3.5;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 11);
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(x, y, w, accentH);
  if (tier === 'top') {
    ctx.fillStyle = '#173B65';
    ctx.fillRect(x, y + accentH, w, 2);
  }
  ctx.restore();

  // Left Photo / Avatar Box
  const avSize = compactStaff ? 36 : tier === 'top' ? 44 : 40;
  const avX = x + 12;
  const avY = y + (compactStaff ? 13 : 15);
  drawRoundedRect(ctx, avX, avY, avSize, avSize, 9);
  ctx.fillStyle = isVacant ? '#FEF3C7' : tier === 'top' ? '#FEF3C7' : '#EAF6FC';
  ctx.fill();

  const photo = !isVacant && employee.photoUrl ? photoMap.get(employee.photoUrl) : undefined;
  if (photo) {
    ctx.save();
    drawRoundedRect(ctx, avX, avY, avSize, avSize, 9);
    ctx.clip();
    drawCoverImage(ctx, photo, avX, avY, avSize, avSize);
    ctx.restore();
  } else {
    ctx.fillStyle = isVacant ? '#B45309' : tier === 'top' ? '#D97706' : '#0072BC';
    ctx.font = `800 ${compactStaff ? 13 : 15}px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = isVacant ? '?' : employee.fullName?.trim()?.[0]?.toUpperCase() || 'P';
    ctx.fillText(initial, avX + avSize / 2, avY + avSize / 2 + 0.5);
  }

  // Executive dot indicator
  if (tier === 'top') {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(x + w - 15, y + 18, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right Info Block
  const textX = avX + avSize + 10;
  const textMaxW = w - (textX - x) - (tier === 'top' ? 24 : 11);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const topTextY = y + (compactStaff ? 12 : 14);

  // Full name
  ctx.fillStyle = '#173B65';
  ctx.font = `800 ${tier === 'top' ? 12 : compactStaff ? 11 : 11.5}px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.fillText(truncateText(ctx, employee.fullName, textMaxW), textX, topTextY);

  // Position title
  ctx.fillStyle = isVacant ? '#B45309' : tier === 'top' ? '#D97706' : '#0072BC';
  ctx.font = `700 ${compactStaff ? 9.5 : 10}px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    truncateText(ctx, employee.jabatanLengkap || 'Staf Pelaksana', textMaxW),
    textX,
    topTextY + (compactStaff ? 15 : 16)
  );

  // Bidang · Unit
  const bidangLabel = bidangOverride || resolveEmployeeBidang(employee);
  const subInfo =
    bidangLabel && bidangLabel !== employee.unitPelaksana
      ? `${bidangLabel} · ${employee.unitPelaksana || ''}`
      : employee.unitPelaksana || '-';
  ctx.fillStyle = '#64748B';
  ctx.font = `500 ${compactStaff ? 9 : 9.5}px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.fillText(truncateText(ctx, subInfo, textMaxW), textX, topTextY + (compactStaff ? 28 : 30));

  // Bottom metadata footer inside card
  const footerLineY = y + h - 20;
  ctx.strokeStyle = '#F1F5F9';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 11, footerLineY);
  ctx.lineTo(x + w - 11, footerLineY);
  ctx.stroke();

  if (subordinateCount > 0) {
    ctx.fillStyle = '#475569';
    ctx.font = '700 8.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(`${subordinateCount} Bawahan`, x + 12, footerLineY + 5.5);

    const statusTag = isCollapsed ? 'Dirangkum' : 'Aktif';
    ctx.font = '700 8px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const tagW = ctx.measureText(statusTag).width + 10;
    const tagX = x + w - 11 - tagW;
    drawRoundedRect(ctx, tagX, footerLineY + 3, tagW, 13, 4);
    ctx.fillStyle = isCollapsed ? '#FEF3C7' : '#EAF6FC';
    ctx.fill();
    ctx.fillStyle = isCollapsed ? '#B45309' : '#0072BC';
    ctx.textAlign = 'center';
    ctx.fillText(statusTag, tagX + tagW / 2, footerLineY + 5.5);
  } else if (supervisorName) {
    ctx.fillStyle = '#0072BC';
    ctx.font = '600 8.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateText(ctx, `Atasan: ${supervisorName}`, w - 24),
      x + 12,
      footerLineY + 5.5
    );
  } else {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 8.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateText(
        ctx,
        employee.nip && employee.nip !== '-' ? `NIP ${employee.nip}` : employee.unitPelaksana,
        w - 24
      ),
      x + 12,
      footerLineY + 5.5
    );
  }

  ctx.restore();
};

// ---------------- UP Kapuas 3-Level Column Export Layout ----------------

interface UpKapuasPageSlice {
  label: string;
  managerNode: ExportOrgTreeNode | null;
  extraRootLeaders: ExportOrgTreeNode[];
  columnRows: Array<{
    columns: Array<{
      column: UpKapuasBidangColumn<ExportOrgTreeNode>;
      staffSlice: UpKapuasBidangColumn<ExportOrgTreeNode>['staffEntries'];
      isContinuation: boolean;
    }>;
  }>;
  unlinkedSlice: Employee[];
  vacantSlice: ExpectedStructuralSlot[];
}

const measureUpKapuasColumnHeight = (staffCount: number): number => {
  if (staffCount === 0) return CARD_H;
  return CARD_H + 14 + staffCount * UPK_STAFF_H + Math.max(0, staffCount - 1) * UPK_STAFF_GAP;
};

const drawUpKapuasColumn = (
  ctx: CanvasRenderingContext2D,
  colX: number,
  colTopY: number,
  colData: {
    column: UpKapuasBidangColumn<ExportOrgTreeNode>;
    staffSlice: UpKapuasBidangColumn<ExportOrgTreeNode>['staffEntries'];
    isContinuation: boolean;
  },
  photoMap: Map<string, HTMLImageElement>,
  collapsedNodes: Set<string>
) => {
  const { column, staffSlice, isContinuation } = colData;
  const headNode = column.headNode;
  const headRank = headNode.nodeItem?.tierRank ?? getRoleTierRank(headNode.employee.jabatanLengkap);
  const headTier: CardTier = headRank === 0 ? 'top' : headRank === 2 ? 'lead' : 'mid';
  const headCollapsed = collapsedNodes.has(headNode.key);

  const headDisplayEmp = isContinuation
    ? { ...headNode.employee, fullName: `${headNode.employee.fullName} (Lanjutan)` }
    : headNode.employee;

  // Level 2: Pejabat Bidang Card
  drawEmployeeCard(
    ctx,
    {
      employee: headDisplayEmp,
      x: colX,
      y: colTopY,
      cardWidth: UPK_COL_W,
      cardHeight: CARD_H,
      tier: headTier,
      isVirtual: headNode.isVirtual,
      isVacant: headNode.isVacantNode,
      subordinateCount: column.staffEntries.length,
      isCollapsed: headCollapsed,
      bidangOverride: column.bidangLabel,
    },
    photoMap
  );

  // Level 3: Vertical Staff Stack with Left Spine & Horizontal Elbows
  if (staffSlice.length > 0 && !headCollapsed) {
    const spineX = colX + 10;
    const staffStartX = colX + UPK_STAFF_INDENT;
    const firstStaffY = colTopY + CARD_H + 14;
    const lastStaffMidY =
      firstStaffY +
      (staffSlice.length - 1) * (UPK_STAFF_H + UPK_STAFF_GAP) +
      UPK_STAFF_H / 2;

    ctx.strokeStyle = '#72C8F1';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';

    // Vertical spine dropping from bottom-left of Pejabat Bidang card
    ctx.beginPath();
    ctx.moveTo(spineX, colTopY + CARD_H);
    ctx.lineTo(spineX, lastStaffMidY);
    ctx.stroke();

    staffSlice.forEach((entry, idx) => {
      const sy = firstStaffY + idx * (UPK_STAFF_H + UPK_STAFF_GAP);
      const midY = sy + UPK_STAFF_H / 2;

      // Horizontal elbow connector from spine to staff card left border
      ctx.strokeStyle = '#72C8F1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(spineX, midY);
      ctx.lineTo(staffStartX, midY);
      ctx.stroke();

      const staffRank =
        entry.node.nodeItem?.tierRank ?? getRoleTierRank(entry.node.employee.jabatanLengkap);
      const staffTier: CardTier =
        staffRank === 1 ? 'mid' : staffRank === 2 ? 'lead' : 'staff';

      drawEmployeeCard(
        ctx,
        {
          employee: entry.node.employee,
          x: staffStartX,
          y: sy,
          cardWidth: UPK_STAFF_W,
          cardHeight: UPK_STAFF_H,
          tier: staffTier,
          isVirtual: entry.node.isVirtual,
          isVacant: entry.node.isVacantNode,
          compactStaff: true,
          supervisorName:
            entry.depthInColumn > 0 ? entry.parentDisplayName : undefined,
          bidangOverride:
            entry.node.nodeItem?.bidang ||
            resolveEmployeeBidang(entry.node.employee) ||
            column.bidangLabel,
        },
        photoMap
      );
    });
  }
};

// ---------------- Landscape Tree Layout Engine (Other 4 Units) ----------------

const LANDSCAPE_V_GAP = 54;
const LANDSCAPE_ROOT_GAP = 48;

interface LandscapeTreeLayout {
  node: ExportOrgTreeNode;
  tier: CardTier;
  isCollapsed: boolean;
  width: number;
  height: number;
  children: LandscapeTreeLayout[];
}

const computeTierForDepth = (node: ExportOrgTreeNode, depth: number): CardTier => {
  const rank = node.nodeItem?.tierRank ?? getRoleTierRank(node.employee.jabatanLengkap);
  if (depth === 0 && (rank === 0 || node.children.length > 0)) return 'top';
  if (rank === 1) return 'mid';
  if (rank === 2) return 'lead';
  return 'staff';
};

const measureLandscapeTree = (
  node: ExportOrgTreeNode,
  depth: number,
  collapsedNodes: Set<string>
): LandscapeTreeLayout => {
  const tier = computeTierForDepth(node, depth);
  const isCollapsed = collapsedNodes.has(node.key);
  const visibleChildren = isCollapsed ? [] : node.children;

  if (visibleChildren.length === 0) {
    return {
      node,
      tier,
      isCollapsed,
      width: CARD_W,
      height: CARD_H,
      children: [],
    };
  }

  const measuredChildren = visibleChildren.map((c) =>
    measureLandscapeTree(c, depth + 1, collapsedNodes)
  );
  const childrenTotalW =
    measuredChildren.reduce((sum, c) => sum + c.width, 0) +
    Math.max(0, measuredChildren.length - 1) * H_GAP;
  const maxChildH = measuredChildren.reduce((mx, c) => Math.max(mx, c.height), 0);

  return {
    node,
    tier,
    isCollapsed,
    width: Math.max(CARD_W, childrenTotalW),
    height: CARD_H + LANDSCAPE_V_GAP + maxChildH,
    children: measuredChildren,
  };
};

const drawLandscapeTree = (
  ctx: CanvasRenderingContext2D,
  layout: LandscapeTreeLayout,
  subtreeLeftX: number,
  curY: number,
  photoMap: Map<string, HTMLImageElement>
) => {
  const parentCenterX = subtreeLeftX + layout.width / 2;
  const cardX = parentCenterX - CARD_W / 2;
  const cardY = curY;
  const parentBottomY = cardY + CARD_H;

  const childPlacements: Array<{ child: LandscapeTreeLayout; leftX: number; centerX: number }> = [];
  if (layout.children.length > 0) {
    const childrenTotalW =
      layout.children.reduce((sum, c) => sum + c.width, 0) +
      Math.max(0, layout.children.length - 1) * H_GAP;
    let cursorX = parentCenterX - childrenTotalW / 2;
    const childTopY = parentBottomY + LANDSCAPE_V_GAP;
    const busY = parentBottomY + LANDSCAPE_V_GAP / 2;

    layout.children.forEach((child) => {
      childPlacements.push({
        child,
        leftX: cursorX,
        centerX: cursorX + child.width / 2,
      });
      cursorX += child.width + H_GAP;
    });

    ctx.strokeStyle = '#72C8F1';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(parentCenterX, parentBottomY);
    ctx.lineTo(parentCenterX, busY);
    ctx.stroke();

    if (childPlacements.length > 1) {
      ctx.beginPath();
      ctx.moveTo(childPlacements[0].centerX, busY);
      ctx.lineTo(childPlacements[childPlacements.length - 1].centerX, busY);
      ctx.stroke();
    }

    childPlacements.forEach((item) => {
      ctx.beginPath();
      ctx.moveTo(item.centerX, busY);
      ctx.lineTo(item.centerX, childTopY);
      ctx.stroke();
    });
  }

  drawEmployeeCard(
    ctx,
    {
      employee: layout.node.employee,
      x: cardX,
      y: cardY,
      cardWidth: CARD_W,
      tier: layout.tier,
      isVirtual: layout.node.isVirtual,
      isVacant: layout.node.isVacantNode,
      subordinateCount: layout.node.children.length,
      isCollapsed: layout.isCollapsed,
      bidangOverride: layout.node.nodeItem?.bidang,
    },
    photoMap
  );

  const nextY = parentBottomY + LANDSCAPE_V_GAP;
  childPlacements.forEach((item) => {
    drawLandscapeTree(ctx, item.child, item.leftX, nextY, photoMap);
  });
};

// ---------------- Header & Footer Drawing ----------------

const drawCorporateHeader = (
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  logoImg: HTMLImageElement | null,
  opts: ExportOrgChartOptions,
  printedAt: string,
  pageInfo?: { pageNumber: number; totalPages: number; label: string }
) => {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, HEADER_H);

  ctx.fillStyle = '#0072BC';
  ctx.fillRect(0, HEADER_H - 6, canvasW, 4);
  ctx.fillStyle = '#F9D423';
  ctx.fillRect(0, HEADER_H - 2, canvasW, 2);

  let titleStartX = PAGE_PAD_X;
  if (logoImg) {
    const logoH = 54;
    const logoW = (logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * logoH;
    ctx.drawImage(logoImg, PAGE_PAD_X, (HEADER_H - 6 - logoH) / 2, logoW, logoH);
    titleStartX = PAGE_PAD_X + logoW + 22;

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAGE_PAD_X + logoW + 10, 22);
    ctx.lineTo(PAGE_PAD_X + logoW + 10, HEADER_H - 26);
    ctx.stroke();
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.fillStyle = '#0072BC';
  ctx.font = '800 10.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText('PT PLN NUSANTARA POWER UNIT PEMBANGKITAN KAPUAS', titleStartX, 22);

  const unitHeading =
    opts.selectedUnit === 'ALL' || opts.selectedUnit === 'OVERVIEW'
      ? 'STRUKTUR ORGANISASI'
      : `STRUKTUR ORGANISASI — ${opts.selectedUnit.toUpperCase()}`;

  ctx.fillStyle = '#173B65';
  ctx.font = '900 18.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateText(ctx, unitHeading, Math.max(320, canvasW - titleStartX - 240)),
    titleStartX,
    38
  );

  const unitLabel =
    opts.selectedUnit === 'ALL' || opts.selectedUnit === 'OVERVIEW'
      ? 'Seluruh Unit Kerja UP Kapuas'
      : opts.selectedUnit;
  const modeLabel =
    opts.viewMode === 'tree'
      ? 'Bagan Hierarki'
      : opts.viewMode === 'bidang'
      ? 'Kelompok Bidang'
      : 'Level Jabatan';
  const bidangNote =
    opts.selectedBidang && opts.selectedBidang !== 'ALL' ? `  •  ${opts.selectedBidang}` : '';
  const jabatanNote =
    opts.selectedJabatan && opts.selectedJabatan !== 'ALL' ? `  •  ${opts.selectedJabatan}` : '';
  const searchNote = opts.searchTerm.trim() ? `  •  Cari: "${opts.searchTerm.trim()}"` : '';
  const pageNote =
    pageInfo && pageInfo.totalPages > 1 ? `  •  ${pageInfo.label}` : '';

  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateText(
      ctx,
      `${unitLabel}  •  ${modeLabel}  •  ${opts.totalPersonnel} Personel (${opts.linkedCount} Tersinkron Atasan)${bidangNote}${jabatanNote}${searchNote}${pageNote}`,
      Math.max(320, canvasW - titleStartX - 240)
    ),
    titleStartX,
    66
  );

  if (canvasW >= 780) {
    const badgeText =
      pageInfo && pageInfo.totalPages > 1
        ? `Hal ${pageInfo.pageNumber}/${pageInfo.totalPages} · ${printedAt}`
        : `Dicetak: ${printedAt}`;
    ctx.font = '700 10px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const badgeW = ctx.measureText(badgeText).width + 24;
    const badgeX = canvasW - PAGE_PAD_X - badgeW;
    const badgeY = 36;
    drawRoundedRect(ctx, badgeX, badgeY, badgeW, 30, 8);
    ctx.fillStyle = '#EAF6FC';
    ctx.fill();
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0072BC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 15);
  }
};

const drawCorporateFooter = (
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  pageInfo?: { pageNumber: number; totalPages: number }
) => {
  const y = canvasH - FOOTER_H;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, y, canvasW, FOOTER_H);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(canvasW, y);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '600 10px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(
    'SIMAP — Sistem Informasi Manajemen Administrasi Pegawai • PT PLN Nusantara Power UP Kapuas',
    PAGE_PAD_X,
    y + FOOTER_H / 2
  );

  if (canvasW >= 680) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    const rightText =
      pageInfo && pageInfo.totalPages > 1
        ? `Dokumen Bagan Organisasi Resmi · Halaman ${pageInfo.pageNumber} dari ${pageInfo.totalPages}`
        : 'Dokumen Bagan Organisasi Resmi';
    ctx.fillText(rightText, canvasW - PAGE_PAD_X, y + FOOTER_H / 2);
  }
};

// ---------------- Paper Resolution & Scale Helpers ----------------

const PAPER_DIMS_MM: Record<'a4' | 'a3' | 'a2', { short: number; long: number; label: string }> = {
  a4: { short: 210, long: 297, label: 'A4' },
  a3: { short: 297, long: 420, label: 'A3' },
  a2: { short: 420, long: 594, label: 'A2' },
};

const resolvePaperDimensionsMm = (
  logicalW: number,
  logicalH: number,
  preset: ExportPresetOptions,
  forceLandscapeDefault: boolean
): { pageWmm: number; pageHmm: number; orientation: 'landscape' | 'portrait'; paperLabel: string } => {
  const requestedOrientation = preset.orientation || 'auto';
  const orientation: 'landscape' | 'portrait' =
    requestedOrientation === 'auto'
      ? forceLandscapeDefault || logicalW >= logicalH * 0.92
        ? 'landscape'
        : 'portrait'
      : requestedOrientation;

  const sizeOpt = preset.paperSize || 'auto';

  if (sizeOpt === 'custom') {
    const rawW = Math.max(120, Math.min(1600, Number(preset.customWidthMm) || 420));
    const rawH = Math.max(120, Math.min(1600, Number(preset.customHeightMm) || 297));
    const pageWmm = orientation === 'landscape' ? Math.max(rawW, rawH) : Math.min(rawW, rawH);
    const pageHmm = orientation === 'landscape' ? Math.min(rawW, rawH) : Math.max(rawW, rawH);
    return {
      pageWmm,
      pageHmm,
      orientation,
      paperLabel: `Custom (${pageWmm}×${pageHmm} mm)`,
    };
  }

  if (sizeOpt === 'a4' || sizeOpt === 'a3' || sizeOpt === 'a2') {
    const spec = PAPER_DIMS_MM[sizeOpt];
    const pageWmm = orientation === 'landscape' ? spec.long : spec.short;
    const pageHmm = orientation === 'landscape' ? spec.short : spec.long;
    return {
      pageWmm,
      pageHmm,
      orientation,
      paperLabel: `${spec.label} ${orientation === 'landscape' ? 'Landscape' : 'Portrait'}`,
    };
  }

  // 'auto': Choose optimal paper size automatically based on logical chart dimensions
  const ratio = logicalW / Math.max(1, logicalH);
  if (orientation === 'landscape') {
    const baseW = logicalW > 1800 ? 594 : 420; // A2 for very wide, A3 for normal
    const computedH = Math.max(210, Math.round(baseW / Math.max(0.65, Math.min(2.6, ratio))));
    return {
      pageWmm: baseW,
      pageHmm: computedH,
      orientation: 'landscape',
      paperLabel: `Auto (${baseW}×${computedH} mm)`,
    };
  }

  const baseW = logicalW > 1400 ? 420 : 297;
  const computedH = Math.max(297, Math.round(baseW / Math.max(0.45, Math.min(1.4, ratio))));
  return {
    pageWmm: baseW,
    pageHmm: computedH,
    orientation: 'portrait',
    paperLabel: `Auto (${baseW}×${computedH} mm)`,
  };
};

const computeSafeCanvasScale = (
  logicalW: number,
  logicalH: number,
  format: 'png' | 'pdf' | 'print'
): number => {
  // Aim for crisp 300 DPI print equivalent (~3.0x CSS px) for PNG and sharp PDF/Print, safely inside browser canvas limits
  const desiredScale = format === 'png' ? 3.125 : format === 'print' ? 2.6 : 2.5;
  return Math.max(
    1,
    Math.min(
      desiredScale,
      8800 / Math.max(1, logicalW),
      8800 / Math.max(1, logicalH),
      Math.sqrt(56_000_000 / Math.max(1, logicalW * logicalH))
    )
  );
};

// ---------------- Main Preview & Render Pipeline ----------------

const collectAllEmployeesFromTree = (nodes: ExportOrgTreeNode[]): Employee[] => {
  const result: Employee[] = [];
  const walk = (n: ExportOrgTreeNode) => {
    result.push(n.employee);
    n.children.forEach(walk);
  };
  nodes.forEach(walk);
  return result;
};

const drawUnlinkedAndVacantBlocks = (
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalBodyW: number,
  startY: number,
  unlinkedList: Employee[],
  vacantList: ExpectedStructuralSlot[],
  opts: ExportOrgChartOptions,
  photoMap: Map<string, HTMLImageElement>
): number => {
  let curY = startY;

  if (unlinkedList.length > 0) {
    const unlinkedCols = Math.min(4, Math.max(1, unlinkedList.length));
    const unlinkedRows = Math.ceil(unlinkedList.length / unlinkedCols);
    const unlinkedGridW = unlinkedCols * CARD_W + Math.max(0, unlinkedCols - 1) * H_GAP;
    const boxH = 64 + unlinkedRows * CARD_H + Math.max(0, unlinkedRows - 1) * GRID_ROW_GAP + 28;
    const boxW = Math.max(unlinkedGridW + 48, Math.min(logicalBodyW, 1080));
    const boxX = (logicalW - boxW) / 2;

    drawRoundedRect(ctx, boxX, curY, boxW, boxH, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#DCE6F2';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#173B65';
    ctx.font = '800 13px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `Personel Penempatan Bidang / Belum Terhubung Atasan (${unlinkedList.length})`,
      boxX + 24,
      curY + 20
    );

    const gridLeft = boxX + (boxW - unlinkedGridW) / 2;
    const gridTop = curY + 54;
    unlinkedList.forEach((emp, idx) => {
      const col = idx % unlinkedCols;
      const row = Math.floor(idx / unlinkedCols);
      const cx = gridLeft + col * (CARD_W + H_GAP);
      const cy = gridTop + row * (CARD_H + GRID_ROW_GAP);
      drawEmployeeCard(
        ctx,
        {
          employee: emp,
          x: cx,
          y: cy,
          tier: 'staff',
          supervisorName: opts.resolveSupervisorName(emp),
        },
        photoMap
      );
    });
    curY += boxH + 24;
  }

  if (vacantList.length > 0) {
    const vacantCols = Math.min(4, Math.max(1, vacantList.length));
    const vacantRows = Math.ceil(vacantList.length / vacantCols);
    const vacantGridW = vacantCols * CARD_W + Math.max(0, vacantCols - 1) * H_GAP;
    const VACANT_CARD_H = 66;
    const boxH = 58 + vacantRows * VACANT_CARD_H + Math.max(0, vacantRows - 1) * 14 + 24;
    const boxW = Math.max(vacantGridW + 48, Math.min(logicalBodyW, 1080));
    const boxX = (logicalW - boxW) / 2;

    drawRoundedRect(ctx, boxX, curY, boxW, boxH, 14);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#B45309';
    ctx.font = '800 12.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `Penanda Jabatan Struktural Belum Terisi (${vacantList.length})`,
      boxX + 24,
      curY + 18
    );

    const gridLeft = boxX + (boxW - vacantGridW) / 2;
    const gridTop = curY + 48;
    vacantList.forEach((slot, idx) => {
      const col = idx % vacantCols;
      const row = Math.floor(idx / vacantCols);
      const cx = gridLeft + col * (CARD_W + H_GAP);
      const cy = gridTop + row * (VACANT_CARD_H + 14);

      drawRoundedRect(ctx, cx, cy, CARD_W, VACANT_CARD_H, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#B45309';
      ctx.font = '800 9px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText('JABATAN KOSONG / BELUM TERISI', cx + 12, cy + 11);

      ctx.fillStyle = '#173B65';
      ctx.font = '800 11px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(ctx, slot.title, CARD_W - 24), cx + 12, cy + 26);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 9.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(ctx, slot.bidang, CARD_W - 24), cx + 12, cy + 43);
    });
    curY += boxH;
  }

  return curY;
};

export const renderOrgChartPages = async (
  opts: ExportOrgChartOptions
): Promise<RenderOrgChartResult> => {
  const preset: ExportPresetOptions = {
    paperSize: 'auto',
    orientation: 'auto',
    pdfPageMode: 'single',
    ...(opts.preset || {}),
  };

  const isUpKapuasColumnLayout =
    opts.viewMode === 'tree' &&
    opts.selectedUnit !== 'ALL' &&
    opts.selectedUnit !== 'OVERVIEW';

  const allEmployees: Employee[] =
    opts.viewMode === 'tree'
      ? [...collectAllEmployeesFromTree(opts.structuredRoots), ...opts.unlinkedEmployees]
      : opts.viewMode === 'bidang'
      ? (opts.bidangGroups || []).flatMap((g) => g.employees)
      : [
          ...opts.tierHierarchy.managers,
          ...opts.tierHierarchy.asmans,
          ...opts.tierHierarchy.tls,
          ...opts.tierHierarchy.staffs,
        ];

  const [logoImg, photoMap] = await Promise.all([
    loadImageSafe(SIMAP_LOGO_PATH, 3000, false),
    loadEmployeePhotoMap(allEmployees),
  ]);

  const printedAt = new Date().toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const renderedPages: RenderedOrgPage[] = [];
  let resolvedOrientation: 'landscape' | 'portrait' = 'landscape';
  let resolvedPaperLabel = 'Auto';

  if (isUpKapuasColumnLayout) {
    const model = buildUpKapuasHierarchyModel(opts.structuredRoots, opts.collapsedNodes);
    const isMultiPage =
      (opts.format === 'pdf' || opts.format === 'print') && preset.pdfPageMode === 'multi';
    const vacantSlots = opts.vacantSlots || [];

    const pageSlices: UpKapuasPageSlice[] = [];

    if (!isMultiPage) {
      const balancedRows = chunkColumnsIntoBalancedRows(model.bidangColumns, 6);
      pageSlices.push({
        label: `Bagan Lengkap ${opts.selectedUnit}`,
        managerNode: model.managerNode,
        extraRootLeaders: model.extraRootLeaders,
        columnRows: balancedRows.map((rowCols) => ({
          columns: rowCols.map((c) => ({
            column: c,
            staffSlice: c.staffEntries,
            isContinuation: false,
          })),
        })),
        unlinkedSlice: opts.unlinkedEmployees,
        vacantSlice: vacantSlots,
      });
    } else {
      // Multi-page: split bidangColumns cleanly into groups so cards remain large & never clipped
      const colsPerPage =
        preset.columnsPerPage ||
        (preset.orientation === 'portrait' || preset.paperSize === 'a4' ? 2 : 3);
      const maxStaffRowsPerPage = preset.orientation === 'portrait' ? 9 : 6;

      if (model.bidangColumns.length === 0 && (model.managerNode || model.extraRootLeaders.length > 0)) {
        pageSlices.push({
          label: `Pimpinan Unit ${opts.selectedUnit}`,
          managerNode: model.managerNode,
          extraRootLeaders: model.extraRootLeaders,
          columnRows: [],
          unlinkedSlice: [],
          vacantSlice: [],
        });
      } else {
        for (let i = 0; i < model.bidangColumns.length; i += colsPerPage) {
          const groupCols = model.bidangColumns.slice(i, i + colsPerPage);
          const maxStaffInGroup = Math.max(
            0,
            ...groupCols.map((c) => c.staffEntries.length)
          );
          const subPageCount = Math.max(1, Math.ceil(maxStaffInGroup / maxStaffRowsPerPage));
          const groupTitle = groupCols.map((c) => c.bidangLabel).join(', ');

          for (let sp = 0; sp < subPageCount; sp++) {
            const startIdx = sp * maxStaffRowsPerPage;
            const endIdx = startIdx + maxStaffRowsPerPage;
            pageSlices.push({
              label:
                subPageCount > 1
                  ? `Kelompok Bidang (${groupTitle}) — Bagian ${sp + 1}/${subPageCount}`
                  : `Kelompok Bidang: ${groupTitle}`,
              managerNode: model.managerNode,
              extraRootLeaders: i === 0 && sp === 0 ? model.extraRootLeaders : [],
              columnRows: [
                {
                  columns: groupCols.map((c) => ({
                    column: c,
                    staffSlice: c.staffEntries.slice(startIdx, endIdx),
                    isContinuation: sp > 0 && c.staffEntries.slice(startIdx, endIdx).length > 0,
                  })),
                },
              ],
              unlinkedSlice: [],
              vacantSlice: [],
            });
          }
        }
      }

      // Dedicated trailing page(s) for unlinked employees / vacant slots in multi-page mode
      if (opts.unlinkedEmployees.length > 0 || vacantSlots.length > 0) {
        const chunkSize = 12;
        const totalUnlinkedChunks = Math.max(1, Math.ceil(opts.unlinkedEmployees.length / chunkSize));
        for (let u = 0; u < totalUnlinkedChunks; u++) {
          const uSlice = opts.unlinkedEmployees.slice(u * chunkSize, (u + 1) * chunkSize);
          pageSlices.push({
            label:
              totalUnlinkedChunks > 1
                ? `Personel Bidang & Jabatan Kosong (${u + 1}/${totalUnlinkedChunks})`
                : 'Personel Bidang & Jabatan Kosong',
            managerNode: null,
            extraRootLeaders: [],
            columnRows: [],
            unlinkedSlice: uSlice,
            vacantSlice: u === totalUnlinkedChunks - 1 ? vacantSlots : [],
          });
        }
      }
    }

    const totalPages = pageSlices.length;

    pageSlices.forEach((slice, sliceIdx) => {
      const pageNumber = sliceIdx + 1;
      const maxColsInSlice = slice.columnRows.reduce(
        (mx, r) => Math.max(mx, r.columns.length),
        0
      );
      const maxRowWidth = slice.columnRows.reduce((mx, r) => {
        const w =
          r.columns.length * UPK_COL_W + Math.max(0, r.columns.length - 1) * UPK_COL_GAP;
        return Math.max(mx, w);
      }, 0);

      const unlinkedCols = Math.min(4, Math.max(1, slice.unlinkedSlice.length));
      const unlinkedRows = Math.ceil(slice.unlinkedSlice.length / unlinkedCols);
      const unlinkedGridW = unlinkedCols * CARD_W + Math.max(0, unlinkedCols - 1) * H_GAP;
      const unlinkedH =
        slice.unlinkedSlice.length > 0
          ? 64 + unlinkedRows * CARD_H + Math.max(0, unlinkedRows - 1) * GRID_ROW_GAP + 28
          : 0;

      const vacantCols = Math.min(4, Math.max(1, slice.vacantSlice.length));
      const vacantRows = Math.ceil(slice.vacantSlice.length / vacantCols);
      const vacantGridW = vacantCols * CARD_W + Math.max(0, vacantCols - 1) * H_GAP;
      const vacantH =
        slice.vacantSlice.length > 0
          ? 58 + vacantRows * 66 + Math.max(0, vacantRows - 1) * 14 + 24
          : 0;

      const rowHeights = slice.columnRows.map((r) =>
        r.columns.reduce(
          (mx, colItem) => Math.max(mx, measureUpKapuasColumnHeight(colItem.staffSlice.length)),
          CARD_H
        )
      );

      const columnsTotalH =
        rowHeights.reduce((sum, h) => sum + h, 0) +
        Math.max(0, rowHeights.length - 1) * UPK_ROW_GAP;

      const hasManager = Boolean(slice.managerNode);
      const hasExtraLeaders = slice.extraRootLeaders.length > 0;
      const managerBlockH = hasManager
        ? UPK_MANAGER_H + (slice.columnRows.length > 0 ? UPK_MANAGER_STEM_H : 0)
        : 0;
      const extraLeadersH = hasExtraLeaders ? CARD_H + 30 : 0;

      const treeBlockH = managerBlockH + extraLeadersH + columnsTotalH;
      const logicalBodyW = Math.max(
        1040,
        maxRowWidth,
        slice.unlinkedSlice.length > 0 ? unlinkedGridW + 48 : 0,
        slice.vacantSlice.length > 0 ? vacantGridW + 48 : 0
      );
      const logicalBodyH =
        treeBlockH +
        (treeBlockH > 0 && unlinkedH > 0 ? 32 : 0) +
        unlinkedH +
        (vacantH > 0 && (treeBlockH > 0 || unlinkedH > 0) ? 24 : 0) +
        vacantH;

      const logicalW = logicalBodyW + PAGE_PAD_X * 2;
      const logicalH = HEADER_H + 34 + Math.max(240, logicalBodyH) + 34 + FOOTER_H;

      const scale = computeSafeCanvasScale(logicalW, logicalH, opts.format);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(logicalW * scale);
      canvas.height = Math.round(logicalH * scale);

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Peramban gagal menginisialisasi kanvas gambar.');

      ctx.scale(scale, scale);

      // Clean crisp white background (optimal for PNG 300 DPI, PDF & Print)
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, logicalW, logicalH);

      drawCorporateHeader(ctx, logicalW, logoImg, opts, printedAt, {
        pageNumber,
        totalPages,
        label: slice.label,
      });

      let curY = HEADER_H + 34;

      // Extra non-primary leaders if any
      if (hasExtraLeaders) {
        const totalExtraW =
          slice.extraRootLeaders.length * CARD_W +
          Math.max(0, slice.extraRootLeaders.length - 1) * H_GAP;
        let exX = (logicalW - totalExtraW) / 2;
        slice.extraRootLeaders.forEach((leader) => {
          drawEmployeeCard(
            ctx,
            {
              employee: leader.employee,
              x: exX,
              y: curY,
              tier: 'top',
              isVirtual: leader.isVirtual,
              isVacant: leader.isVacantNode,
              bidangOverride: leader.nodeItem?.bidang,
            },
            photoMap
          );
          exX += CARD_W + H_GAP;
        });
        curY += CARD_H + 30;
      }

      // Level 1: Manager UP Kapuas (Centered Top)
      const managerCenterX = logicalW / 2;
      let managerBottomY = curY;
      if (slice.managerNode) {
        drawEmployeeCard(
          ctx,
          {
            employee: slice.managerNode.employee,
            x: managerCenterX - UPK_MANAGER_W / 2,
            y: curY,
            cardWidth: UPK_MANAGER_W,
            cardHeight: UPK_MANAGER_H,
            tier: 'top',
            isVirtual: slice.managerNode.isVirtual,
            isVacant: slice.managerNode.isVacantNode,
            subordinateCount: slice.managerNode.children.length,
            isCollapsed: opts.collapsedNodes.has(slice.managerNode.key),
            bidangOverride:
              slice.managerNode.nodeItem?.bidang ||
              (opts.selectedUnit === 'UP Kapuas'
                ? 'Manajemen UP Kapuas'
                : `Manajemen ${opts.selectedUnit}`),
          },
          photoMap
        );
        managerBottomY = curY + UPK_MANAGER_H;
        curY = managerBottomY + (slice.columnRows.length > 0 ? UPK_MANAGER_STEM_H : 0);
      }

      // Level 2 & 3: Horizontal Pejabat Bidang Columns + Vertical Staff Stacks
      slice.columnRows.forEach((rowObj, rowIdx) => {
        const cols = rowObj.columns;
        const rowW = cols.length * UPK_COL_W + Math.max(0, cols.length - 1) * UPK_COL_GAP;
        const rowStartX = (logicalW - rowW) / 2;
        const rowTopY = curY;

        const colCenters = cols.map((_, cIdx) => rowStartX + cIdx * (UPK_COL_W + UPK_COL_GAP) + UPK_COL_W / 2);

        // Connector from Manager UP Kapuas down to horizontal bus across first row of Pejabat Bidang
        if (slice.managerNode && rowIdx === 0 && colCenters.length > 0) {
          const busY = managerBottomY + UPK_MANAGER_STEM_H / 2;
          ctx.strokeStyle = '#72C8F1';
          ctx.lineWidth = 1.8;
          ctx.lineCap = 'round';

          ctx.beginPath();
          ctx.moveTo(managerCenterX, managerBottomY);
          ctx.lineTo(managerCenterX, busY);
          ctx.stroke();

          if (colCenters.length > 1) {
            ctx.beginPath();
            ctx.moveTo(Math.min(managerCenterX, colCenters[0]), busY);
            ctx.lineTo(Math.max(managerCenterX, colCenters[colCenters.length - 1]), busY);
            ctx.stroke();
          }

          colCenters.forEach((cx) => {
            ctx.beginPath();
            ctx.moveTo(cx, busY);
            ctx.lineTo(cx, rowTopY);
            ctx.stroke();
          });
        } else if (rowIdx > 0 && colCenters.length > 0) {
          // Subtle continuation bus for balanced second row when >6 bidang columns
          const busY = rowTopY - UPK_ROW_GAP / 2;
          ctx.strokeStyle = '#BAE6FD';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          if (colCenters.length > 1) {
            ctx.beginPath();
            ctx.moveTo(colCenters[0], busY);
            ctx.lineTo(colCenters[colCenters.length - 1], busY);
            ctx.stroke();
          }
          colCenters.forEach((cx) => {
            ctx.beginPath();
            ctx.moveTo(cx, busY);
            ctx.lineTo(cx, rowTopY);
            ctx.stroke();
          });
          ctx.setLineDash([]);
        }

        cols.forEach((colItem, cIdx) => {
          const colX = rowStartX + cIdx * (UPK_COL_W + UPK_COL_GAP);
          drawUpKapuasColumn(ctx, colX, rowTopY, colItem, photoMap, opts.collapsedNodes);
        });

        curY += rowHeights[rowIdx] + (rowIdx < slice.columnRows.length - 1 ? UPK_ROW_GAP : 0);
      });

      if (slice.unlinkedSlice.length > 0 || slice.vacantSlice.length > 0) {
        if (treeBlockH > 0) curY += 32;
        drawUnlinkedAndVacantBlocks(
          ctx,
          logicalW,
          logicalBodyW,
          curY,
          slice.unlinkedSlice,
          slice.vacantSlice,
          opts,
          photoMap
        );
      }

      drawCorporateFooter(ctx, logicalW, logicalH, { pageNumber, totalPages });

      const paperInfo = resolvePaperDimensionsMm(
        logicalW,
        logicalH,
        preset,
        maxColsInSlice >= 2
      );
      resolvedOrientation = paperInfo.orientation;
      resolvedPaperLabel = paperInfo.paperLabel;

      const approxInchesW = paperInfo.pageWmm / 25.4;
      const effectiveDpi = Math.round(canvas.width / Math.max(1, approxInchesW));

      renderedPages.push({
        pageNumber,
        totalPages,
        label: slice.label,
        canvas,
        dataUrl: canvas.toDataURL('image/png'),
        logicalW,
        logicalH,
        pageWmm: paperInfo.pageWmm,
        pageHmm: paperInfo.pageHmm,
        pixelW: canvas.width,
        pixelH: canvas.height,
        effectiveDpi,
      });
    });

    return {
      pages: renderedPages,
      resolvedOrientation,
      resolvedPaperLabel,
      isUpKapuasColumnLayout: true,
    };
  }

  // ---------------- Standard Layout for Other 4 Units / Bidang / Tiers Views ----------------
  let logicalBodyW = 1080;
  let logicalBodyH = 400;

  let measuredRoots: LandscapeTreeLayout[] = [];
  let totalRootsWidth = 0;
  let treeAreaH = 0;

  const vacantSlots = opts.vacantSlots || [];

  const unlinkedCols = Math.min(4, Math.max(1, opts.unlinkedEmployees.length));
  const unlinkedRows = Math.ceil(opts.unlinkedEmployees.length / unlinkedCols);
  const unlinkedGridW = unlinkedCols * CARD_W + Math.max(0, unlinkedCols - 1) * H_GAP;
  const unlinkedSectionH =
    opts.unlinkedEmployees.length > 0
      ? 64 + unlinkedRows * CARD_H + Math.max(0, unlinkedRows - 1) * GRID_ROW_GAP + 28
      : 0;

  const vacantCols = Math.min(4, Math.max(1, vacantSlots.length));
  const vacantRows = Math.ceil(vacantSlots.length / vacantCols);
  const vacantGridW = vacantCols * CARD_W + Math.max(0, vacantCols - 1) * H_GAP;
  const VACANT_CARD_H = 66;
  const vacantSectionH =
    vacantSlots.length > 0
      ? 58 + vacantRows * VACANT_CARD_H + Math.max(0, vacantRows - 1) * 14 + 24
      : 0;

  interface TierSection {
    label: string;
    tier: CardTier;
    accentHex: string;
    employees: Employee[];
    rows: number;
    cols: number;
  }
  const tierSections: TierSection[] = [];
  const TIER_COLS = 4;
  const TIER_SECTION_GAP = 40;

  if (opts.viewMode === 'tree') {
    measuredRoots = opts.structuredRoots.map((root) =>
      measureLandscapeTree(root, 0, opts.collapsedNodes)
    );

    totalRootsWidth =
      measuredRoots.reduce((sum, r) => sum + r.width, 0) +
      Math.max(0, measuredRoots.length - 1) * LANDSCAPE_ROOT_GAP;
    treeAreaH = measuredRoots.reduce((mx, r) => Math.max(mx, r.height), 0);

    logicalBodyW = Math.max(
      1080,
      totalRootsWidth,
      opts.unlinkedEmployees.length > 0 ? unlinkedGridW + 48 : 0,
      vacantSlots.length > 0 ? vacantGridW + 48 : 0
    );
    logicalBodyH =
      treeAreaH +
      (treeAreaH > 0 && unlinkedSectionH > 0 ? 36 : 0) +
      unlinkedSectionH +
      (vacantSectionH > 0 && (treeAreaH > 0 || unlinkedSectionH > 0) ? 28 : 0) +
      vacantSectionH;
  } else if (opts.viewMode === 'bidang') {
    (opts.bidangGroups || [])
      .filter((g) => g.employees.length > 0)
      .forEach((g) => {
        const accent = getBidangAccent(g.bidang);
        const cols = Math.min(TIER_COLS, g.employees.length);
        const rows = Math.ceil(g.employees.length / TIER_COLS);
        tierSections.push({
          label: `${g.bidang} (${g.employees.length} Personel)`,
          tier: 'mid',
          accentHex: accent.barHex,
          employees: g.employees,
          cols,
          rows,
        });
      });

    const maxCols = tierSections.reduce((mx, s) => Math.max(mx, Math.min(TIER_COLS, s.employees.length)), 1);
    const neededGridW = maxCols * CARD_W + Math.max(0, maxCols - 1) * H_GAP;
    logicalBodyW = Math.max(1080, neededGridW);

    logicalBodyH = tierSections.reduce((sum, s, idx) => {
      const secH = 34 + s.rows * CARD_H + Math.max(0, s.rows - 1) * GRID_ROW_GAP;
      return sum + secH + (idx > 0 ? TIER_SECTION_GAP : 0);
    }, 0);
  } else {
    const rawTiers: Array<{ label: string; tier: CardTier; accentHex: string; list: Employee[] }> = [
      {
        label: `Level 1 · Manajerial Unit (${opts.tierHierarchy.managers.length})`,
        tier: 'top',
        accentHex: '#B45309',
        list: opts.tierHierarchy.managers,
      },
      {
        label: `Level 2 · Assistant Manager (${opts.tierHierarchy.asmans.length})`,
        tier: 'mid',
        accentHex: '#0072BC',
        list: opts.tierHierarchy.asmans,
      },
      {
        label: `Level 3 · Team Leader (${opts.tierHierarchy.tls.length})`,
        tier: 'lead',
        accentHex: '#173B65',
        list: opts.tierHierarchy.tls,
      },
      {
        label: `Level 4 · Staf & Pelaksana Operasional (${opts.tierHierarchy.staffs.length})`,
        tier: 'staff',
        accentHex: '#475569',
        list: opts.tierHierarchy.staffs,
      },
    ];

    rawTiers
      .filter((t) => t.list.length > 0)
      .forEach((t) => {
        const cols = Math.min(TIER_COLS, t.list.length);
        const rows = Math.ceil(t.list.length / TIER_COLS);
        tierSections.push({
          label: t.label,
          tier: t.tier,
          accentHex: t.accentHex,
          employees: t.list,
          cols,
          rows,
        });
      });

    const maxCols = tierSections.reduce((mx, s) => Math.max(mx, Math.min(TIER_COLS, s.employees.length)), 1);
    const neededGridW = maxCols * CARD_W + Math.max(0, maxCols - 1) * H_GAP;
    logicalBodyW = Math.max(1080, neededGridW);

    logicalBodyH = tierSections.reduce((sum, s, idx) => {
      const secH = 30 + s.rows * CARD_H + Math.max(0, s.rows - 1) * GRID_ROW_GAP;
      return sum + secH + (idx > 0 ? TIER_SECTION_GAP : 0);
    }, 0);
  }

  const logicalW = logicalBodyW + PAGE_PAD_X * 2;
  const logicalH = HEADER_H + 36 + Math.max(220, logicalBodyH) + 36 + FOOTER_H;

  const scale = computeSafeCanvasScale(logicalW, logicalH, opts.format);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(logicalH * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Peramban gagal menginisialisasi kanvas gambar.');
  }

  ctx.scale(scale, scale);

  // Clean crisp white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, logicalW, logicalH);

  drawCorporateHeader(ctx, logicalW, logoImg, opts, printedAt);

  let curY = HEADER_H + 36;

  if (opts.viewMode === 'tree') {
    let rootCursorX = (logicalW - totalRootsWidth) / 2;
    measuredRoots.forEach((rootLayout) => {
      drawLandscapeTree(ctx, rootLayout, rootCursorX, curY, photoMap);
      rootCursorX += rootLayout.width + LANDSCAPE_ROOT_GAP;
    });
    curY += treeAreaH;

    if (opts.unlinkedEmployees.length > 0 || vacantSlots.length > 0) {
      if (measuredRoots.length > 0) curY += 32;
      drawUnlinkedAndVacantBlocks(
        ctx,
        logicalW,
        logicalBodyW,
        curY,
        opts.unlinkedEmployees,
        vacantSlots,
        opts,
        photoMap
      );
    }
  } else {
    tierSections.forEach((sec, secIdx) => {
      if (secIdx > 0) {
        ctx.strokeStyle = '#72C8F1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(logicalW / 2, curY - TIER_SECTION_GAP + 8);
        ctx.lineTo(logicalW / 2, curY - 8);
        ctx.stroke();
      }

      ctx.font = '800 11px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      const labelW = ctx.measureText(sec.label.toUpperCase()).width + 28;
      const labelX = (logicalW - labelW) / 2;
      drawRoundedRect(ctx, labelX, curY, labelW, 24, 6);
      ctx.fillStyle = '#F8FBFD';
      ctx.fill();
      ctx.strokeStyle = '#DCE6F2';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = sec.accentHex;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sec.label.toUpperCase(), logicalW / 2, curY + 12.5);

      const cardsTop = curY + 34;
      for (let r = 0; r < sec.rows; r++) {
        const rowSlice = sec.employees.slice(r * TIER_COLS, (r + 1) * TIER_COLS);
        const rowW = rowSlice.length * CARD_W + Math.max(0, rowSlice.length - 1) * H_GAP;
        const rowStartX = (logicalW - rowW) / 2;
        const ry = cardsTop + r * (CARD_H + GRID_ROW_GAP);

        rowSlice.forEach((emp, c) => {
          drawEmployeeCard(
            ctx,
            {
              employee: emp,
              x: rowStartX + c * (CARD_W + H_GAP),
              y: ry,
              tier: sec.tier,
              supervisorName: opts.resolveSupervisorName(emp),
            },
            photoMap
          );
        });
      }

      curY += 34 + sec.rows * CARD_H + Math.max(0, sec.rows - 1) * GRID_ROW_GAP + TIER_SECTION_GAP;
    });
  }

  drawCorporateFooter(ctx, logicalW, logicalH);

  const paperInfo = resolvePaperDimensionsMm(
    logicalW,
    logicalH,
    preset,
    opts.viewMode === 'tree'
  );

  const approxInchesW = paperInfo.pageWmm / 25.4;
  const effectiveDpi = Math.round(canvas.width / Math.max(1, approxInchesW));

  return {
    pages: [
      {
        pageNumber: 1,
        totalPages: 1,
        label: 'Bagan Lengkap',
        canvas,
        dataUrl: canvas.toDataURL('image/png'),
        logicalW,
        logicalH,
        pageWmm: paperInfo.pageWmm,
        pageHmm: paperInfo.pageHmm,
        pixelW: canvas.width,
        pixelH: canvas.height,
        effectiveDpi,
      },
    ],
    resolvedOrientation: paperInfo.orientation,
    resolvedPaperLabel: paperInfo.paperLabel,
    isUpKapuasColumnLayout: false,
  };
};

// ---------------- Export Trigger Function (PNG / PDF / Print) ----------------

export const exportOrgChart = async (
  opts: ExportOrgChartOptions,
  preRendered?: RenderOrgChartResult
): Promise<void> => {
  const rendered = preRendered || (await renderOrgChartPages(opts));
  const pages = rendered.pages;
  if (pages.length === 0) return;

  const dateSlug = new Date().toISOString().slice(0, 10);
  const printUnitLabel = (
    opts.selectedUnit === 'ALL' || opts.selectedUnit === 'OVERVIEW'
      ? 'Seluruh Unit Kerja UP Kapuas'
      : opts.selectedUnit
  ).replace(/[<>&"']/g, '');
  const unitSlug = (opts.selectedUnit === 'ALL' ? 'Semua-Unit' : opts.selectedUnit)
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const baseName = `Struktur-Organisasi-${unitSlug || 'UP-Kapuas'}-${dateSlug}`;

  if (opts.format === 'print') {
    const first = pages[0];
    const cssPageSize =
      opts.preset?.paperSize === 'a4' ||
      opts.preset?.paperSize === 'a3' ||
      opts.preset?.paperSize === 'a2'
        ? `${opts.preset.paperSize.toUpperCase()} ${rendered.resolvedOrientation}`
        : `${first.pageWmm}mm ${first.pageHmm}mm`;

    await new Promise<void>((resolve) => {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        document.body.removeChild(iframe);
        resolve();
        return;
      }

      const pagesHtml = pages
        .map(
          (p) =>
            `<div class="print-page"><img src="${p.dataUrl}" alt="Struktur Organisasi ${printUnitLabel} - Halaman ${p.pageNumber}" /></div>`
        )
        .join('');

      doc.open();
      doc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Cetak Struktur Organisasi - ${printUnitLabel}</title>
    <style>
      @page { size: ${cssPageSize}; margin: 8mm; }
      html, body { margin: 0; padding: 0; background: #ffffff; }
      .print-page {
        width: 100%;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        page-break-after: always;
        break-after: page;
      }
      .print-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      img {
        max-width: 100%;
        max-height: calc(100vh - 4mm);
        width: auto;
        height: auto;
        object-fit: contain;
        display: block;
      }
    </style>
  </head>
  <body>
    ${pagesHtml}
  </body>
</html>`);
      doc.close();

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          resolve();
        }, 400);
      };

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          cleanup();
        }
      };

      setTimeout(cleanup, 4000);
    });
    return;
  }

  if (opts.format === 'png') {
    const targetPage = pages[0];
    const blob = await new Promise<Blob>((resolve, reject) => {
      targetPage.canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error('Gagal membuat file gambar PNG.'));
      }, 'image/png');
    });

    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = `${baseName}-300DPI.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    return;
  }

  // PDF Export (Single Page or Multi-Page with clean margin & aspect fit)
  const first = pages[0];
  const doc = new jsPDF({
    orientation: first.pageWmm >= first.pageHmm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [first.pageWmm, first.pageHmm],
    compress: true,
  });

  doc.setProperties({
    title: 'Struktur Organisasi PT PLN Nusantara Power UP Kapuas',
    subject: `Struktur Organisasi - ${opts.selectedUnit === 'ALL' ? 'Semua Unit' : opts.selectedUnit}`,
    creator: 'SIMAP UP Kapuas',
  });

  pages.forEach((p, idx) => {
    const orient = p.pageWmm >= p.pageHmm ? 'landscape' : 'portrait';
    if (idx > 0) {
      doc.addPage([p.pageWmm, p.pageHmm], orient);
    }

    const marginMm = 8;
    const availW = p.pageWmm - marginMm * 2;
    const availH = p.pageHmm - marginMm * 2;
    const fitScale = Math.min(availW / p.logicalW, availH / p.logicalH);
    const drawW = p.logicalW * fitScale;
    const drawH = p.logicalH * fitScale;
    const drawX = (p.pageWmm - drawW) / 2;
    const drawY = drawH < availH * 0.9 ? marginMm : (p.pageHmm - drawH) / 2;

    doc.addImage(p.dataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
  });

  doc.save(`${baseName}.pdf`);
};
