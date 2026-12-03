import jsPDF from 'jspdf';
import { Employee } from '../types';
import { isStoredFileUrl, resolveStoredFile } from './fileStorage';

export interface ExportOrgTreeNode {
  key: string;
  employee: Employee;
  isVirtual?: boolean;
  children: ExportOrgTreeNode[];
}

export interface ExportTierHierarchy {
  managers: Employee[];
  asmans: Employee[];
  tls: Employee[];
  staffs: Employee[];
}

export interface ExportOrgChartOptions {
  format: 'png' | 'pdf';
  viewMode: 'tree' | 'tiers';
  selectedUnit: string;
  searchTerm: string;
  structuredRoots: ExportOrgTreeNode[];
  unlinkedEmployees: Employee[];
  tierHierarchy: ExportTierHierarchy;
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
const V_GAP = 42;
const GRID_COL_SPINE_GUTTER = 22;
const GRID_ROW_GAP = 16;
const PAGE_PAD_X = 48;
const HEADER_H = 108;
const FOOTER_H = 44;
const MAX_ROW_WIDTH = 2200;

const getRoleTierRank = (jabatan: string): number => {
  const j = (jabatan || '').toLowerCase();
  if (j.includes('manager unit') || j.includes('manajer unit') || j.includes('manager up')) return 0;
  if (j.includes('assistant manager') || j.includes('asman')) return 1;
  if (j.includes('team leader') || j.includes('tl ')) return 2;
  return 3;
};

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
  tier: CardTier;
  isVirtual?: boolean;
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
    tier,
    isVirtual,
    subordinateCount = 0,
    isCollapsed = false,
    supervisorName,
  } = cfg;

  ctx.save();

  // Soft elevation shadow
  ctx.shadowColor = tier === 'top' ? 'rgba(23, 59, 101, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = tier === 'top' ? 14 : 9;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  drawRoundedRect(ctx, x, y, CARD_W, CARD_H, 12);
  ctx.fillStyle = isVirtual ? '#F8FAFC' : '#FFFFFF';
  ctx.fill();

  // Reset shadow before borders & text
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (isVirtual) {
    ctx.setLineDash([4, 3]);
  }
  ctx.strokeStyle = '#DCE6F2';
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
  drawRoundedRect(ctx, x, y, CARD_W, CARD_H, 12);
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(x, y, CARD_W, accentH);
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
    ctx.arc(x + CARD_W - 15, y + 17, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Text block
  const textX = avX + avSize + 10;
  const textMaxW = CARD_W - (textX - x) - (tier === 'top' ? 24 : 12);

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

  // SubUnit / Unit
  ctx.fillStyle = '#64748B';
  ctx.font = '500 9.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateText(ctx, employee.subUnit || employee.unitPelaksana || '-', textMaxW),
    textX,
    y + 45
  );

  // Bottom strip: subordinate count or supervisor label
  const footerLineY = y + CARD_H - 22;
  ctx.strokeStyle = '#F1F5F9';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 12, footerLineY);
  ctx.lineTo(x + CARD_W - 12, footerLineY);
  ctx.stroke();

  if (subordinateCount > 0) {
    ctx.fillStyle = '#475569';
    ctx.font = '700 9px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(`${subordinateCount} Bawahan Langsung`, x + 13, footerLineY + 6);

    const statusTag = isCollapsed ? 'Dirangkum' : 'Aktif';
    ctx.font = '700 8.5px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const tagW = ctx.measureText(statusTag).width + 12;
    const tagX = x + CARD_W - 12 - tagW;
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
      truncateText(ctx, `Atasan: ${supervisorName}`, CARD_W - 26),
      x + 13,
      footerLineY + 6
    );
  } else {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 9px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateText(ctx, employee.nip && employee.nip !== '-' ? `NIP ${employee.nip}` : employee.unitPelaksana, CARD_W - 26),
      x + 13,
      footerLineY + 6
    );
  }

  ctx.restore();
};

// ---------------- Tree Layout Engine ----------------

interface LaidOutTree {
  node: ExportOrgTreeNode;
  tier: CardTier;
  isCollapsed: boolean;
  width: number;
  height: number;
  /** Offset of THIS node's card left relative to its own bounding box left */
  cardX: number;
  cardY: number;
  /** Offset of THIS node's bounding box left relative to its parent's bounding box left */
  boxOffsetX: number;
  layoutMode: 'standard' | 'leaf-grid';
  children: LaidOutTree[];
  /** Relative placements for children (used in leaf-grid mode) */
  gridColumns?: number;
  gridColOffsets?: number[];
  gridColSpines?: number[];
  gridCardPositions?: Array<{ child: ExportOrgTreeNode; x: number; y: number; tier: CardTier }>;
}

const computeTierForDepth = (node: ExportOrgTreeNode, depth: number): CardTier => {
  const rank = getRoleTierRank(node.employee.jabatanLengkap);
  if (depth === 0 && (rank === 0 || node.children.length > 0)) return 'top';
  if (rank === 1) return 'mid';
  if (rank === 2) return 'lead';
  return 'staff';
};

const measureTree = (
  node: ExportOrgTreeNode,
  depth: number,
  collapsedNodes: Set<string>
): LaidOutTree => {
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
      cardX: 0,
      cardY: 0,
      boxOffsetX: 0,
      layoutMode: 'standard',
      children: [],
    };
  }

  const allChildrenAreLeaves = visibleChildren.every(
    (c) => c.children.length === 0 || collapsedNodes.has(c.key)
  );

  // Use clean multi-column vertical-bus grid when a node has > 6 direct leaf children
  if (allChildrenAreLeaves && visibleChildren.length > 6) {
    const n = visibleChildren.length;
    const cols = n <= 8 ? 2 : n <= 15 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    const colWidth = GRID_COL_SPINE_GUTTER + CARD_W;
    const gridTotalW = cols * colWidth + (cols - 1) * H_GAP;
    const totalW = Math.max(CARD_W, gridTotalW);
    const gridLeft = (totalW - gridTotalW) / 2;

    const gridColOffsets: number[] = [];
    const gridColSpines: number[] = [];
    for (let c = 0; c < cols; c++) {
      const colStart = gridLeft + c * (colWidth + H_GAP);
      gridColSpines.push(colStart + 6);
      gridColOffsets.push(colStart + GRID_COL_SPINE_GUTTER);
    }

    const startY = CARD_H + V_GAP;
    const gridCardPositions: Array<{ child: ExportOrgTreeNode; x: number; y: number; tier: CardTier }> = [];
    visibleChildren.forEach((child, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      gridCardPositions.push({
        child,
        x: gridColOffsets[col],
        y: startY + row * (CARD_H + GRID_ROW_GAP),
        tier: computeTierForDepth(child, depth + 1),
      });
    });

    const totalH = startY + rows * CARD_H + Math.max(0, rows - 1) * GRID_ROW_GAP;

    return {
      node,
      tier,
      isCollapsed,
      width: totalW,
      height: totalH,
      cardX: (totalW - CARD_W) / 2,
      cardY: 0,
      boxOffsetX: 0,
      layoutMode: 'leaf-grid',
      children: [],
      gridColumns: cols,
      gridColOffsets,
      gridColSpines,
      gridCardPositions,
    };
  }

  // Standard hierarchical tree layout
  const measuredChildren = visibleChildren.map((c) => measureTree(c, depth + 1, collapsedNodes));
  const childrenSpanW =
    measuredChildren.reduce((sum, c) => sum + c.width, 0) +
    Math.max(0, measuredChildren.length - 1) * H_GAP;

  const totalW = Math.max(CARD_W, childrenSpanW);
  const childrenStartOffset = (totalW - childrenSpanW) / 2;

  // Position child bounding boxes horizontally inside this node's bounding box
  let cursorX = childrenStartOffset;
  let maxChildH = 0;
  measuredChildren.forEach((c) => {
    c.boxOffsetX = cursorX;
    cursorX += c.width + H_GAP;
    if (c.height > maxChildH) maxChildH = c.height;
  });

  // Center parent over first & last child card centers
  const firstChild = measuredChildren[0];
  const lastChild = measuredChildren[measuredChildren.length - 1];
  const firstCenter = firstChild.boxOffsetX + firstChild.cardX + CARD_W / 2;
  const lastCenter = lastChild.boxOffsetX + lastChild.cardX + CARD_W / 2;
  const desiredParentCenter = (firstCenter + lastCenter) / 2;
  const clampedParentX = Math.max(0, Math.min(totalW - CARD_W, desiredParentCenter - CARD_W / 2));

  return {
    node,
    tier,
    isCollapsed,
    width: totalW,
    height: CARD_H + V_GAP + maxChildH,
    cardX: clampedParentX,
    cardY: 0,
    boxOffsetX: 0,
    layoutMode: 'standard',
    children: measuredChildren,
  };
};

const drawLaidOutTree = (
  ctx: CanvasRenderingContext2D,
  layout: LaidOutTree,
  boxLeftX: number,
  boxTopY: number,
  photoMap: Map<string, HTMLImageElement>
) => {
  const absCardX = boxLeftX + layout.cardX;
  const absCardY = boxTopY + layout.cardY;

  const parentCenterX = absCardX + CARD_W / 2;
  const parentBottomY = absCardY + CARD_H;

  // Draw connector lines behind cards
  ctx.strokeStyle = '#72C8F1';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (layout.layoutMode === 'leaf-grid' && layout.gridCardPositions && layout.gridColSpines) {
    const bridgeY = parentBottomY + V_GAP / 2;
    const cols = layout.gridColumns || 1;

    // Vertical stem down from parent
    ctx.beginPath();
    ctx.moveTo(parentCenterX, parentBottomY);
    ctx.lineTo(parentCenterX, bridgeY);
    ctx.stroke();

    const minSpineX = boxLeftX + layout.gridColSpines[0];
    const maxSpineX = boxLeftX + layout.gridColSpines[cols - 1];
    const horizontalMin = Math.min(parentCenterX, minSpineX);
    const horizontalMax = Math.max(parentCenterX, maxSpineX);

    if (horizontalMax > horizontalMin) {
      ctx.beginPath();
      ctx.moveTo(horizontalMin, bridgeY);
      ctx.lineTo(horizontalMax, bridgeY);
      ctx.stroke();
    }

    // Per-column vertical spine & horizontal ticks into each card
    for (let c = 0; c < cols; c++) {
      const colItems = layout.gridCardPositions.filter((_, idx) => idx % cols === c);
      if (colItems.length === 0) continue;
      const spineX = boxLeftX + layout.gridColSpines[c];
      const lastItem = colItems[colItems.length - 1];
      const lastMidY = boxTopY + lastItem.y + CARD_H / 2;

      ctx.beginPath();
      ctx.moveTo(spineX, bridgeY);
      ctx.lineTo(spineX, lastMidY);
      ctx.stroke();

      colItems.forEach((item) => {
        const cardLeftX = boxLeftX + item.x;
        const midY = boxTopY + item.y + CARD_H / 2;
        ctx.beginPath();
        ctx.moveTo(spineX, midY);
        ctx.lineTo(cardLeftX, midY);
        ctx.stroke();
      });
    }

    // Draw parent card + grid child cards
    drawEmployeeCard(
      ctx,
      {
        employee: layout.node.employee,
        x: absCardX,
        y: absCardY,
        tier: layout.tier,
        isVirtual: layout.node.isVirtual,
        subordinateCount: layout.node.children.length,
        isCollapsed: layout.isCollapsed,
      },
      photoMap
    );

    layout.gridCardPositions.forEach((item) => {
      drawEmployeeCard(
        ctx,
        {
          employee: item.child.employee,
          x: boxLeftX + item.x,
          y: boxTopY + item.y,
          tier: item.tier,
          isVirtual: item.child.isVirtual,
          subordinateCount: item.child.children.length,
          isCollapsed: item.child.children.length > 0,
        },
        photoMap
      );
    });
    return;
  }

  if (layout.children.length > 0) {
    const midY = parentBottomY + V_GAP / 2;
    const childTopY = parentBottomY + V_GAP;

    // Stem down from parent
    ctx.beginPath();
    ctx.moveTo(parentCenterX, parentBottomY);
    ctx.lineTo(parentCenterX, midY);
    ctx.stroke();

    const childCenters = layout.children.map(
      (c) => boxLeftX + c.boxOffsetX + c.cardX + CARD_W / 2
    );
    const minX = Math.min(parentCenterX, ...childCenters);
    const maxX = Math.max(parentCenterX, ...childCenters);

    if (maxX > minX) {
      ctx.beginPath();
      ctx.moveTo(minX, midY);
      ctx.lineTo(maxX, midY);
      ctx.stroke();
    }

    childCenters.forEach((cx) => {
      ctx.beginPath();
      ctx.moveTo(cx, midY);
      ctx.lineTo(cx, childTopY);
      ctx.stroke();
    });
  }

  // Draw current card
  drawEmployeeCard(
    ctx,
    {
      employee: layout.node.employee,
      x: absCardX,
      y: absCardY,
      tier: layout.tier,
      isVirtual: layout.node.isVirtual,
      subordinateCount: layout.node.children.length,
      isCollapsed: layout.isCollapsed,
    },
    photoMap
  );

  // Recurse into children
  layout.children.forEach((child) => {
    drawLaidOutTree(ctx, child, boxLeftX + child.boxOffsetX, boxTopY + CARD_H + V_GAP, photoMap);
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

  ctx.fillStyle = '#173B65';
  ctx.font = '900 20px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText('STRUKTUR ORGANISASI', titleStartX, 38);

  const unitLabel = opts.selectedUnit === 'ALL' ? 'Semua Unit Pelaksana' : opts.selectedUnit;
  const modeLabel = opts.viewMode === 'tree' ? 'Bagan Atasan Langsung' : 'Level Jabatan';
  const searchNote = opts.searchTerm.trim() ? `  •  Filter: "${opts.searchTerm.trim()}"` : '';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "Inter", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${unitLabel}  •  Mode: ${modeLabel}  •  ${opts.totalPersonnel} Personel (${opts.linkedCount} Tersinkron Atasan)${searchNote}`,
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
  let logicalBodyW = 1040;
  let logicalBodyH = 400;

  interface RootRow {
    items: LaidOutTree[];
    width: number;
    height: number;
  }

  const rootRows: RootRow[] = [];
  const ROOT_H_GAP = 48;
  const ROOT_V_GAP = 56;
  let treeAreaH = 0;

  // Unlinked grid layout metrics (Tree mode)
  const unlinkedCols = 4;
  const unlinkedRows = Math.ceil(opts.unlinkedEmployees.length / unlinkedCols);
  const unlinkedGridW = unlinkedCols * CARD_W + (unlinkedCols - 1) * H_GAP;
  const unlinkedSectionH =
    opts.unlinkedEmployees.length > 0
      ? 64 + unlinkedRows * CARD_H + Math.max(0, unlinkedRows - 1) * GRID_ROW_GAP + 28
      : 0;

  // Tiers mode layout metrics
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
    const measuredRoots = opts.structuredRoots.map((root) =>
      measureTree(root, 0, opts.collapsedNodes)
    );

    let currentRow: RootRow = { items: [], width: 0, height: 0 };
    measuredRoots.forEach((m) => {
      const nextWidth =
        currentRow.items.length === 0 ? m.width : currentRow.width + ROOT_H_GAP + m.width;
      if (currentRow.items.length > 0 && nextWidth > MAX_ROW_WIDTH) {
        rootRows.push(currentRow);
        currentRow = { items: [m], width: m.width, height: m.height };
      } else {
        currentRow.items.push(m);
        currentRow.width = nextWidth;
        currentRow.height = Math.max(currentRow.height, m.height);
      }
    });
    if (currentRow.items.length > 0) rootRows.push(currentRow);

    const maxRootRowW = rootRows.reduce((mx, r) => Math.max(mx, r.width), 0);
    treeAreaH =
      rootRows.reduce((sum, r) => sum + r.height, 0) +
      Math.max(0, rootRows.length - 1) * ROOT_V_GAP;

    logicalBodyW = Math.max(
      1040,
      maxRootRowW,
      opts.unlinkedEmployees.length > 0 ? unlinkedGridW : 0
    );
    logicalBodyH =
      treeAreaH +
      (treeAreaH > 0 && unlinkedSectionH > 0 ? 44 : 0) +
      unlinkedSectionH;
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
    rootRows.forEach((row) => {
      let rowCursorX = (logicalW - row.width) / 2;
      row.items.forEach((rootLayout) => {
        drawLaidOutTree(ctx, rootLayout, rowCursorX, curY, photoMap);
        rowCursorX += rootLayout.width + ROOT_H_GAP;
      });
      curY += row.height + ROOT_V_GAP;
    });

    if (opts.unlinkedEmployees.length > 0) {
      if (rootRows.length > 0) {
        curY += 16;
      }
      const boxW = Math.max(unlinkedGridW + 48, 860);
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
        `Pegawai Belum Terhubung ke Atasan (${opts.unlinkedEmployees.length})`,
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

  // 3. Trigger File Download
  const dateSlug = new Date().toISOString().slice(0, 10);
  const unitSlug = (opts.selectedUnit === 'ALL' ? 'Semua-Unit' : opts.selectedUnit)
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const baseName = `Struktur-Organisasi-UP-Kapuas-${unitSlug || 'All'}-${dateSlug}`;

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

  // PDF Export: A3-proportioned page preserving exact aspect ratio so chart fills cleanly without distortion
  const isLandscape = logicalW >= logicalH;
  const maxLongEdgeMm = 420; // A3 long edge
  const minShortEdgeMm = 210;
  let pageW: number;
  let pageH: number;

  if (isLandscape) {
    pageW = maxLongEdgeMm;
    pageH = Math.max(minShortEdgeMm, Math.round((logicalH / logicalW) * pageW));
  } else {
    pageH = maxLongEdgeMm;
    pageW = Math.max(minShortEdgeMm, Math.round((logicalW / logicalH) * pageH));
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
  const drawY = (pageH - drawH) / 2;

  const imgDataUrl = canvas.toDataURL('image/png');
  doc.addImage(imgDataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
  doc.save(`${baseName}.pdf`);
};
