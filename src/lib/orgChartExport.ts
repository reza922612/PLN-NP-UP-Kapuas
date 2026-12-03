import jsPDF from 'jspdf';
import { Employee } from '../types';
import { isStoredFileUrl, resolveStoredFile } from './fileStorage';
import {
  ExpectedStructuralSlot,
  getBidangAccent,
  getRoleTierRank,
  resolveEmployeeBidang,
} from '../data/orgUnits';

export interface ExportOrgTreeNode {
  key: string;
  employee: Employee;
  isVirtual?: boolean;
  isVacantNode?: boolean;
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
  tier: CardTier;
  isVirtual?: boolean;
  isVacant?: boolean;
  subordinateCount?: number;
  isCollapsed?: boolean;
  supervisorName?: string;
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
    tier,
    isVirtual,
    isVacant: explicitVacant,
    subordinateCount = 0,
    isCollapsed = false,
    supervisorName,
  } = cfg;
  const isVacant = Boolean(explicitVacant || employee.id?.startsWith('vacant_'));
  const w = cardWidth ?? CARD_W;

  ctx.save();

  // Soft elevation shadow
  ctx.shadowColor = tier === 'top' ? 'rgba(23, 59, 101, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = tier === 'top' ? 14 : 9;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  drawRoundedRect(ctx, x, y, w, CARD_H, 12);
  ctx.fillStyle = isVacant ? '#FFFBEB' : isVirtual ? '#F8FAFC' : '#FFFFFF';
  ctx.fill();

  // Reset shadow before borders & text
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (isVirtual || isVacant) {
    ctx.setLineDash([4, 3]);
  }
  ctx.strokeStyle = isVacant ? '#F59E0B' : '#DCE6F2';
  ctx.lineWidth = 1;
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
  const accentH = tier === 'staff' ? 2.5 : 4;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, CARD_H, 12);
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(x, y, w, accentH);
  ctx.restore();

  // Avatar box
  const avX = x + 13;
  const avY = y + 15;
  const avSize = 40;
  drawRoundedRect(ctx, avX, avY, avSize, avSize, 10);
  ctx.fillStyle = tier === 'top' ? '#FEF3C7' : '#EAF6FC';
  ctx.fill();

  const photo = employee.photoUrl ? photoMap.get(employee.photoUrl) : undefined;
  if (photo) {
    ctx.save();
    drawRoundedRect(ctx, avX, avY, avSize, avSize, 10);
    ctx.clip();
    drawCoverImage(ctx, photo, avX, avY, avSize, avSize);
    ctx.restore();
  } else {
    ctx.fillStyle = tier === 'top' ? '#D97706' : '#0072BC';
    ctx.font = '800 15px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = employee.fullName?.trim()?.[0]?.toUpperCase() || 'P';
    ctx.fillText(initial, avX + avSize / 2, avY + avSize / 2 + 0.5);
  }

  // Trophy / Star badge on top executive card
  if (tier === 'top') {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(x + w - 15, y + 17, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Text block
  const textX = avX + avSize + 10;
  const textMaxW = w - (textX - x) - (tier === 'top' ? 24 : 12);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Full name
  ctx.fillStyle = '#173B65';
  ctx.font = '800 11.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, employee.fullName, textMaxW), textX, y + 15);

  // Position title
  ctx.fillStyle = tier === 'top' ? '#D97706' : '#0072BC';
  ctx.font = '700 10px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateText(ctx, employee.jabatanLengkap || 'Staf Pelaksana', textMaxW),
    textX,
    y + 31
  );

  // Bidang · Unit
  const bidangLabel = resolveEmployeeBidang(employee);
  const subInfo =
    bidangLabel && bidangLabel !== employee.unitPelaksana
      ? `${bidangLabel} · ${employee.unitPelaksana || ''}`
      : employee.unitPelaksana || '-';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 9.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, subInfo, textMaxW), textX, y + 45);

  // Bottom strip: subordinate count or supervisor label
  const footerLineY = y + CARD_H - 22;
  ctx.strokeStyle = '#F1F5F9';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 12, footerLineY);
  ctx.lineTo(x + w - 12, footerLineY);
  ctx.stroke();

  if (subordinateCount > 0) {
    ctx.fillStyle = '#475569';
    ctx.font = '700 9px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(`${subordinateCount} Bawahan Langsung`, x + 13, footerLineY + 6);

    const statusTag = isCollapsed ? 'Dirangkum' : 'Aktif';
    ctx.font = '700 8.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const tagW = ctx.measureText(statusTag).width + 12;
    const tagX = x + w - 12 - tagW;
    drawRoundedRect(ctx, tagX, footerLineY + 3.5, tagW, 14, 4);
    ctx.fillStyle = isCollapsed ? '#FEF3C7' : '#EAF6FC';
    ctx.fill();
    ctx.fillStyle = isCollapsed ? '#B45309' : '#0072BC';
    ctx.textAlign = 'center';
    ctx.fillText(statusTag, tagX + tagW / 2, footerLineY + 6);
  } else if (supervisorName) {
    ctx.fillStyle = '#0072BC';
    ctx.font = '600 9px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateText(ctx, `Atasan: ${supervisorName}`, w - 26),
      x + 13,
      footerLineY + 6
    );
  } else {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 9px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateText(ctx, employee.nip && employee.nip !== '-' ? `NIP ${employee.nip}` : employee.unitPelaksana, w - 26),
      x + 13,
      footerLineY + 6
    );
  }

  ctx.restore();
};

// ---------------- Landscape Tree Layout Engine ----------------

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
  const rank = getRoleTierRank(node.employee.jabatanLengkap);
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

    // Vertical stem down from parent bottom center to horizontal bus
    ctx.beginPath();
    ctx.moveTo(parentCenterX, parentBottomY);
    ctx.lineTo(parentCenterX, busY);
    ctx.stroke();

    // Horizontal crossbar across first and last child centers
    if (childPlacements.length > 1) {
      ctx.beginPath();
      ctx.moveTo(childPlacements[0].centerX, busY);
      ctx.lineTo(childPlacements[childPlacements.length - 1].centerX, busY);
      ctx.stroke();
    }

    // Vertical drop lines from horizontal bus into each child card top center
    childPlacements.forEach((item) => {
      ctx.beginPath();
      ctx.moveTo(item.centerX, busY);
      ctx.lineTo(item.centerX, childTopY);
      ctx.stroke();
    });
  }

  // Draw current node card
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
    },
    photoMap
  );

  // Recurse horizontally across children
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
  printedAt: string
) => {
  // Clean white header band
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, HEADER_H);

  // Dual corporate bottom bar (#0072BC + #F9D423)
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

    // Vertical separator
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
  ctx.fillText(truncateText(ctx, unitHeading, Math.max(360, canvasW - titleStartX - 230)), titleStartX, 38);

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
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateText(
      ctx,
      `${unitLabel}  •  ${modeLabel}  •  ${opts.totalPersonnel} Personel (${opts.linkedCount} Tersinkron Atasan)${bidangNote}${jabatanNote}${searchNote}`,
      Math.max(360, canvasW - titleStartX - 230)
    ),
    titleStartX,
    66
  );

  // Right metadata badge
  if (canvasW >= 820) {
    const badgeText = `Dicetak: ${printedAt}`;
    ctx.font = '700 10.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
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
  canvasH: number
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

  if (canvasW >= 700) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('Dokumen Bagan Organisasi Resmi', canvasW - PAGE_PAD_X, y + FOOTER_H / 2);
  }
};

// ---------------- Main Export Function ----------------

const collectAllEmployeesFromTree = (nodes: ExportOrgTreeNode[]): Employee[] => {
  const result: Employee[] = [];
  const walk = (n: ExportOrgTreeNode) => {
    result.push(n.employee);
    n.children.forEach(walk);
  };
  nodes.forEach(walk);
  return result;
};

export const exportOrgChart = async (opts: ExportOrgChartOptions): Promise<void> => {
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

  // 1. Measure logical dimensions depending on viewMode
  let logicalBodyW = 1080;
  let logicalBodyH = 400;

  let measuredRoots: LandscapeTreeLayout[] = [];
  let totalRootsWidth = 0;
  let treeAreaH = 0;

  // Unlinked grid layout metrics (Tree mode — up to 4 columns for Landscape proportions)
  const unlinkedCols = Math.min(4, Math.max(1, opts.unlinkedEmployees.length));
  const unlinkedRows = Math.ceil(opts.unlinkedEmployees.length / unlinkedCols);
  const unlinkedGridW = unlinkedCols * CARD_W + Math.max(0, unlinkedCols - 1) * H_GAP;
  const unlinkedSectionH =
    opts.unlinkedEmployees.length > 0
      ? 64 + unlinkedRows * CARD_H + Math.max(0, unlinkedRows - 1) * GRID_ROW_GAP + 28
      : 0;

  // Vacant slots layout metrics (Tree mode — up to 4 columns)
  const vacantSlots = opts.vacantSlots || [];
  const vacantCols = Math.min(4, Math.max(1, vacantSlots.length));
  const vacantRows = Math.ceil(vacantSlots.length / vacantCols);
  const vacantGridW = vacantCols * CARD_W + Math.max(0, vacantCols - 1) * H_GAP;
  const VACANT_CARD_H = 66;
  const vacantSectionH =
    vacantSlots.length > 0
      ? 58 + vacantRows * VACANT_CARD_H + Math.max(0, vacantRows - 1) * 14 + 24
      : 0;

  // Tiers / Bidang mode layout metrics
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

  // Choose high-DPI scale safely within browser canvas pixel budgets
  const scale = Math.max(
    1,
    Math.min(
      2.25,
      7600 / logicalW,
      7600 / logicalH,
      Math.sqrt(36_000_000 / Math.max(1, logicalW * logicalH))
    )
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(logicalH * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Peramban gagal menginisialisasi kanvas gambar.');
  }

  ctx.scale(scale, scale);

  // Subtle corporate background
  ctx.fillStyle = '#F8FBFD';
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Faint dot grid texture
  ctx.fillStyle = '#E2EDF6';
  for (let gx = 24; gx < logicalW; gx += 32) {
    for (let gy = HEADER_H + 20; gy < logicalH - FOOTER_H; gy += 32) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  drawCorporateHeader(ctx, logicalW, logoImg, opts, printedAt);

  // 2. Render Body
  let curY = HEADER_H + 36;

  if (opts.viewMode === 'tree') {
    let rootCursorX = (logicalW - totalRootsWidth) / 2;
    measuredRoots.forEach((rootLayout) => {
      drawLandscapeTree(ctx, rootLayout, rootCursorX, curY, photoMap);
      rootCursorX += rootLayout.width + LANDSCAPE_ROOT_GAP;
    });
    curY += treeAreaH;

    if (opts.unlinkedEmployees.length > 0) {
      if (measuredRoots.length > 0) {
        curY += 32;
      }
      const boxW = Math.max(unlinkedGridW + 48, Math.min(logicalBodyW, 1080));
      const boxX = (logicalW - boxW) / 2;
      const boxH = unlinkedSectionH;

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
        `Personel Penempatan Bidang / Belum Terhubung Atasan (${opts.unlinkedEmployees.length})`,
        boxX + 24,
        curY + 20
      );

      const gridLeft = boxX + (boxW - unlinkedGridW) / 2;
      const gridTop = curY + 54;
      opts.unlinkedEmployees.forEach((emp, idx) => {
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
      curY += boxH;
    }

    if (vacantSlots.length > 0) {
      if (measuredRoots.length > 0 || opts.unlinkedEmployees.length > 0) {
        curY += 24;
      }
      const boxW = Math.max(vacantGridW + 48, Math.min(logicalBodyW, 1080));
      const boxX = (logicalW - boxW) / 2;
      const boxH = vacantSectionH;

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
        `Penanda Jabatan Struktural Belum Terisi (${vacantSlots.length})`,
        boxX + 24,
        curY + 18
      );

      const gridLeft = boxX + (boxW - vacantGridW) / 2;
      const gridTop = curY + 48;
      vacantSlots.forEach((slot, idx) => {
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
    }
  } else {
    tierSections.forEach((sec, secIdx) => {
      if (secIdx > 0) {
        // Vertical stem connecting previous tier section
        ctx.strokeStyle = '#72C8F1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(logicalW / 2, curY - TIER_SECTION_GAP + 8);
        ctx.lineTo(logicalW / 2, curY - 8);
        ctx.stroke();
      }

      // Section label pill
      ctx.font = '800 11px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      const labelW = ctx.measureText(sec.label.toUpperCase()).width + 28;
      const labelX = (logicalW - labelW) / 2;
      drawRoundedRect(ctx, labelX, curY, labelW, 24, 999);
      ctx.fillStyle = '#FFFFFF';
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

  // 3. Trigger File Download or Print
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
    const imgDataUrl = canvas.toDataURL('image/png');
    const isPortrait = opts.viewMode !== 'tree' && logicalH > logicalW;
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

      doc.open();
      doc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Cetak Struktur Organisasi - ${printUnitLabel}</title>
    <style>
      @page { size: ${isPortrait ? 'A4 portrait' : 'A4 landscape'}; margin: 8mm; }
      html, body { margin: 0; padding: 0; background: #fff; text-align: center; }
      img { max-width: 100%; height: auto; display: block; margin: 0 auto; }
    </style>
  </head>
  <body>
    <img src="${imgDataUrl}" alt="Struktur Organisasi ${printUnitLabel}" />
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
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error('Gagal membuat file gambar PNG.'));
      }, 'image/png');
    });

    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = `${baseName}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    return;
  }

  // PDF Export: Landscape A3-proportioned wide sheet for horizontal Bagan Atasan & wide charts
  const isLandscape = opts.viewMode === 'tree' ? true : logicalW >= logicalH;
  const maxLongEdgeMm = 420; // A3 long edge
  const minShortEdgeMm = 210;
  let pageW: number;
  let pageH: number;

  if (isLandscape) {
    pageW = maxLongEdgeMm;
    pageH = Math.max(minShortEdgeMm, Math.round((logicalH / logicalW) * pageW));
  } else {
    pageW = minShortEdgeMm; // A4 Portrait width (210mm) preserves readable card scale on tall trees
    pageH = Math.max(297, Math.round((logicalH / logicalW) * pageW));
  }

  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [pageW, pageH],
    compress: true,
  });

  doc.setProperties({
    title: 'Struktur Organisasi PT PLN Nusantara Power UP Kapuas',
    subject: `Struktur Organisasi - ${opts.selectedUnit === 'ALL' ? 'Semua Unit' : opts.selectedUnit}`,
    creator: 'SIMAP UP Kapuas',
  });

  const marginMm = 8;
  const availW = pageW - marginMm * 2;
  const availH = pageH - marginMm * 2;
  const fitScale = Math.min(availW / logicalW, availH / logicalH);
  const drawW = logicalW * fitScale;
  const drawH = logicalH * fitScale;
  const drawX = (pageW - drawW) / 2;
  const drawY = !isLandscape && drawH < availH * 0.85 ? marginMm : (pageH - drawH) / 2;

  const imgDataUrl = canvas.toDataURL('image/png');
  doc.addImage(imgDataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
  doc.save(`${baseName}.pdf`);
};
