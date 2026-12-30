import type { PlacedTile } from './dominoEngine';

export type SnakeDir = 'right' | 'left' | 'down' | 'up';

export interface SnakeTilePlacement {
  tile: PlacedTile;
  /** Center X coordinate in unscaled snake world space (px) */
  cx: number;
  /** Center Y coordinate in unscaled snake world space (px) */
  cy: number;
  /** Unscaled rendered width (px) */
  w: number;
  /** Unscaled rendered height (px) */
  h: number;
  /** Orientation to pass to DominoTileView */
  orientation: 'horizontal' | 'vertical';
  /** First pip passed to DominoTileView (left if horizontal, top if vertical) */
  firstPip: number;
  /** Second pip passed to DominoTileView (right if horizontal, bottom if vertical) */
  secondPip: number;
  /** Direction the chain is travelling at this tile */
  dir: SnakeDir;
}

export interface OpenEndMarker {
  value: number;
  x: number;
  y: number;
  side: 'left' | 'right';
}

export interface SnakeBoardLayout {
  items: SnakeTilePlacement[];
  /** Uniform CSS scale (0.24..1) to fit the entire chain inside the safe area */
  scale: number;
  /** Horizontal offset (px, unscaled) centering the bounding box on X = 0 */
  offsetX: number;
  /** Vertical offset (px, unscaled) centering the bounding box on Y = 0 */
  offsetY: number;
  /** Exact bounding box width (unscaled px) */
  bboxWidth: number;
  /** Exact bounding box height (unscaled px) */
  bboxHeight: number;
  /** Subtle background zoom-out (1.0..1.12) giving a camera pull-back feel */
  tableBgScale: number;
  /** Exact anchor coordinates for open-end badges inside the same world space */
  leftMarker: OpenEndMarker | null;
  rightMarker: OpenEndMarker | null;
}

/** Exact unscaled dimensions matching DominoTileView size="md" */
export const SNAKE_TILE_LONG = 100;
export const SNAKE_TILE_SHORT = 52;
/** Exact uniform gap between consecutive domino edges (px) */
export const SNAKE_TILE_GAP = 2;

function tileDims(isDouble: boolean, dir: SnakeDir): {
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
} {
  const isHorizontalTravel = dir === 'right' || dir === 'left';
  // Doubles always sit perpendicular to travel direction
  if (isDouble) {
    return isHorizontalTravel
      ? { w: SNAKE_TILE_SHORT, h: SNAKE_TILE_LONG, orientation: 'vertical' }
      : { w: SNAKE_TILE_LONG, h: SNAKE_TILE_SHORT, orientation: 'horizontal' };
  }
  return isHorizontalTravel
    ? { w: SNAKE_TILE_LONG, h: SNAKE_TILE_SHORT, orientation: 'horizontal' }
    : { w: SNAKE_TILE_SHORT, h: SNAKE_TILE_LONG, orientation: 'vertical' };
}

function orientPips(
  innerPip: number,
  outerPip: number,
  dir: SnakeDir
): { firstPip: number; secondPip: number } {
  if (dir === 'right') return { firstPip: innerPip, secondPip: outerPip };
  if (dir === 'left') return { firstPip: outerPip, secondPip: innerPip };
  if (dir === 'down') return { firstPip: innerPip, secondPip: outerPip };
  return { firstPip: outerPip, secondPip: innerPip }; // up
}

interface BranchState {
  prev: SnakeTilePlacement;
  horizDir: 'right' | 'left';
  vertDir: 'down' | 'up';
  rowMinY: number;
  rowMaxY: number;
  pendingRowStart: boolean;
}

/**
 * Places a single branch tile (either left branch going left+up or right branch
 * going right+down), guaranteeing exact 2px edge-to-edge gaps and zero overlap
 * with prior rows (even with perpendicular doubles).
 */
function placeBranchTile(
  state: BranchState,
  tile: PlacedTile,
  innerPip: number,
  outerPip: number,
  halfLimit: number
): SnakeTilePlacement {
  const prev = state.prev;
  const prevX0 = prev.cx - prev.w / 2;
  const prevX1 = prev.cx + prev.w / 2;
  const prevY0 = prev.cy - prev.h / 2;
  const prevY1 = prev.cy + prev.h / 2;

  // Step 2 after a 90° vertical turn: reverse horizontal direction cleanly past the corner tile
  if (state.pendingRowStart) {
    const nextHoriz: 'right' | 'left' = state.horizDir === 'right' ? 'left' : 'right';
    const dims = tileDims(tile.isDouble, nextHoriz);
    const { firstPip, secondPip } = orientPips(innerPip, outerPip, nextHoriz);

    // Align the new horizontal row strictly beyond the corner's vertical edge
    // so NO perpendicular double on the row above can ever collide with this row.
    const cx =
      nextHoriz === 'left'
        ? prevX1 - dims.w / 2
        : prevX0 + dims.w / 2;
    const cy =
      state.vertDir === 'down'
        ? prevY1 + SNAKE_TILE_GAP + dims.h / 2
        : prevY0 - SNAKE_TILE_GAP - dims.h / 2;

    const placed: SnakeTilePlacement = {
      tile,
      cx,
      cy,
      w: dims.w,
      h: dims.h,
      orientation: dims.orientation,
      firstPip,
      secondPip,
      dir: nextHoriz,
    };

    state.prev = placed;
    state.horizDir = nextHoriz;
    state.pendingRowStart = false;
    state.rowMinY = cy - dims.h / 2;
    state.rowMaxY = cy + dims.h / 2;
    return placed;
  }

  // Normal horizontal extension: check if this tile would breach the 15% side margin
  const hDims = tileDims(tile.isDouble, state.horizDir);
  const projectedX1 = prevX1 + SNAKE_TILE_GAP + hDims.w;
  const projectedX0 = prevX0 - SNAKE_TILE_GAP - hDims.w;
  const wouldExceedLimit =
    state.horizDir === 'right'
      ? projectedX1 > halfLimit
      : projectedX0 < -halfLimit;

  if (wouldExceedLimit) {
    // 90° vertical turn tile flush on the outer edge of the current row
    const vDims = tileDims(tile.isDouble, state.vertDir);
    const { firstPip, secondPip } = orientPips(innerPip, outerPip, state.vertDir);

    const cx =
      state.horizDir === 'right'
        ? prevX1 - vDims.w / 2
        : prevX0 + vDims.w / 2;

    // Anchor strictly clear of the ENTIRE current row's vertical extent when
    // turning a double (wide tile) so it can never clip a neighboring double.
    const anchorY1 = vDims.w > SNAKE_TILE_SHORT ? Math.max(prevY1, state.rowMaxY) : prevY1;
    const anchorY0 = vDims.w > SNAKE_TILE_SHORT ? Math.min(prevY0, state.rowMinY) : prevY0;
    const cy =
      state.vertDir === 'down'
        ? anchorY1 + SNAKE_TILE_GAP + vDims.h / 2
        : anchorY0 - SNAKE_TILE_GAP - vDims.h / 2;

    const placed: SnakeTilePlacement = {
      tile,
      cx,
      cy,
      w: vDims.w,
      h: vDims.h,
      orientation: vDims.orientation,
      firstPip,
      secondPip,
      dir: state.vertDir,
    };

    state.prev = placed;
    state.pendingRowStart = true;
    state.rowMinY = Math.min(state.rowMinY, cy - vDims.h / 2);
    state.rowMaxY = Math.max(state.rowMaxY, cy + vDims.h / 2);
    return placed;
  }

  // Standard straight horizontal placement along the current track
  const { firstPip, secondPip } = orientPips(innerPip, outerPip, state.horizDir);
  const cx =
    state.horizDir === 'right'
      ? prevX1 + SNAKE_TILE_GAP + hDims.w / 2
      : prevX0 - SNAKE_TILE_GAP - hDims.w / 2;
  const cy = (state.rowMinY + state.rowMaxY) / 2;

  const placed: SnakeTilePlacement = {
    tile,
    cx,
    cy,
    w: hDims.w,
    h: hDims.h,
    orientation: hDims.orientation,
    firstPip,
    secondPip,
    dir: state.horizDir,
  };

  state.prev = placed;
  state.rowMinY = Math.min(state.rowMinY, cy - hDims.h / 2);
  state.rowMaxY = Math.max(state.rowMaxY, cy + hDims.h / 2);
  return placed;
}

function markerForPlacement(
  placement: SnakeTilePlacement,
  value: number,
  side: 'left' | 'right'
): OpenEndMarker {
  const offset = 16;
  switch (placement.dir) {
    case 'right':
      return { value, x: placement.cx + placement.w / 2 + offset, y: placement.cy, side };
    case 'left':
      return { value, x: placement.cx - placement.w / 2 - offset, y: placement.cy, side };
    case 'down':
      return { value, x: placement.cx, y: placement.cy + placement.h / 2 + offset, side };
    case 'up':
      return { value, x: placement.cx, y: placement.cy - placement.h / 2 - offset, side };
  }
}

/**
 * Computes the complete 2D snake / zig-zag domino layout strictly within a
 * playable safe area, preserving exact 2px gaps, perpendicular doubles, matching
 * pip orientation, and smooth bounding-box camera auto-scaling.
 */
export function computeSnakeBoardLayout(
  board: PlacedTile[],
  safeWidth: number,
  safeHeight: number
): SnakeBoardLayout {
  const count = board.length;
  const tableBgScale = Number((1.12 - Math.min(0.12, count * 0.005)).toFixed(3));

  if (count === 0) {
    return {
      items: [],
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      bboxWidth: 0,
      bboxHeight: 0,
      tableBgScale,
      leftMarker: null,
      rightMarker: null,
    };
  }

  // Respect at least 15% safety margin on BOTH left and right edges (35% each half from center)
  // Ensure a sensible minimum virtual table width so phones turn smoothly before zooming out
  const virtualTableW = Math.max(540, safeWidth);
  const halfLimit = Math.floor(virtualTableW * 0.35);

  const initIdxRaw = board.findIndex((t) => t.end === 'initial');
  const initIdx = initIdxRaw >= 0 ? initIdxRaw : Math.floor(count / 2);
  const initTile = board[initIdx];

  const initDims = tileDims(initTile.isDouble, 'right');
  const initPlacement: SnakeTilePlacement = {
    tile: initTile,
    cx: 0,
    cy: 0,
    w: initDims.w,
    h: initDims.h,
    orientation: initDims.orientation,
    firstPip: initTile.leftPip,
    secondPip: initTile.rightPip,
    dir: 'right',
  };

  // Both branches share Row 0's horizontal baseline cleanly separated across X = 0
  const row0Half = SNAKE_TILE_LONG / 2;

  const leftState: BranchState = {
    prev: { ...initPlacement, dir: 'left' },
    horizDir: 'left',
    vertDir: 'up',
    rowMinY: -row0Half,
    rowMaxY: row0Half,
    pendingRowStart: false,
  };

  const rightState: BranchState = {
    prev: { ...initPlacement, dir: 'right' },
    horizDir: 'right',
    vertDir: 'down',
    rowMinY: -row0Half,
    rowMaxY: row0Half,
    pendingRowStart: false,
  };

  // Outward order from the starting anchor tile
  const leftOutward = board.slice(0, initIdx).reverse();
  const rightOutward = board.slice(initIdx + 1);

  const leftPlacements: SnakeTilePlacement[] = [];
  for (const tile of leftOutward) {
    // On left-side board entries, tile.rightPip connects inward and tile.leftPip extends outward
    leftPlacements.push(
      placeBranchTile(leftState, tile, tile.rightPip, tile.leftPip, halfLimit)
    );
  }

  const rightPlacements: SnakeTilePlacement[] = [];
  for (const tile of rightOutward) {
    // On right-side board entries, tile.leftPip connects inward and tile.rightPip extends outward
    rightPlacements.push(
      placeBranchTile(rightState, tile, tile.leftPip, tile.rightPip, halfLimit)
    );
  }

  const items: SnakeTilePlacement[] = [
    ...leftPlacements.slice().reverse(),
    initPlacement,
    ...rightPlacements,
  ];

  // Open-end markers placed cleanly outside the outermost tiles
  const outermostLeft =
    leftPlacements.length > 0 ? leftPlacements[leftPlacements.length - 1] : initPlacement;
  const outermostRight =
    rightPlacements.length > 0 ? rightPlacements[rightPlacements.length - 1] : initPlacement;

  const leftMarker = markerForPlacement(
    leftPlacements.length > 0 ? outermostLeft : { ...initPlacement, dir: 'left' },
    board[0].leftPip,
    'left'
  );
  const rightMarker = markerForPlacement(
    rightPlacements.length > 0 ? outermostRight : { ...initPlacement, dir: 'right' },
    board[board.length - 1].rightPip,
    'right'
  );

  // Exact bounding box across ALL tiles and endpoint markers
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of items) {
    minX = Math.min(minX, p.cx - p.w / 2);
    maxX = Math.max(maxX, p.cx + p.w / 2);
    minY = Math.min(minY, p.cy - p.h / 2);
    maxY = Math.max(maxY, p.cy + p.h / 2);
  }

  // Account for tiny endpoint marker chips (26px diameter)
  const mPad = 14;
  minX = Math.min(minX, leftMarker.x - mPad, rightMarker.x - mPad);
  maxX = Math.max(maxX, leftMarker.x + mPad, rightMarker.x + mPad);
  minY = Math.min(minY, leftMarker.y - mPad, rightMarker.y - mPad);
  maxY = Math.max(maxY, leftMarker.y + mPad, rightMarker.y + mPad);

  const bboxWidth = Math.max(1, maxX - minX);
  const bboxHeight = Math.max(1, maxY - minY);
  const offsetX = -(minX + maxX) / 2;
  const offsetY = -(minY + maxY) / 2;

  // Dynamic auto-scaling camera zoom strictly fitting inside the playable safe area
  const padX = 20;
  const padY = 20;
  const availW = Math.max(160, safeWidth - padX);
  const availH = Math.max(120, safeHeight - padY);
  const fitScale = Math.min(1, availW / bboxWidth, availH / bboxHeight);
  const scale = Number(Math.max(0.24, fitScale).toFixed(3));

  return {
    items,
    scale,
    offsetX: Number(offsetX.toFixed(1)),
    offsetY: Number(offsetY.toFixed(1)),
    bboxWidth: Number(bboxWidth.toFixed(1)),
    bboxHeight: Number(bboxHeight.toFixed(1)),
    tableBgScale,
    leftMarker,
    rightMarker,
  };
}
