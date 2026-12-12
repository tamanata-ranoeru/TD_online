import type { Side } from "../data";

/**
 * 地形(rules.md の「地形」)。マス目で壁か床かを持つ。動きはマス目に縛られない。
 * 敵は「道順の地図」(拠点からの距離をマスごとに数えた表)に沿って進む
 * (docs/ARCHITECTURE.md の「敵の動き」)
 */
export type Terrain = {
  tileSize: number;
  cols: number;
  rows: number;
  /** マップの大きさ(ドット) */
  width: number;
  height: number;
  /** マスごとに、壁なら 1 */
  walls: Uint8Array;
  /** マスごとに、拠点へ向かうとき次に進むマスの番号。拠点に着いているか、たどり着けないなら -1 */
  next: Int32Array;
  /** 火薬樽を置く位置(マスの中心) */
  barrels: { x: number; y: number }[];
  /** マップの端の床のマス(敵の入口)。辺ごと */
  entries: Record<Side, { x: number; y: number }[]>;
};

/** 斜めに進むときの手間。まっすぐを 10 として数える */
const STRAIGHT_COST = 10;
const DIAGONAL_COST = 14;

const NEIGHBORS = [
  { dc: 1, dr: 0 },
  { dc: -1, dr: 0 },
  { dc: 0, dr: 1 },
  { dc: 0, dr: -1 },
  { dc: 1, dr: 1 },
  { dc: 1, dr: -1 },
  { dc: -1, dr: 1 },
  { dc: -1, dr: -1 },
];

/** 地形を読み込み、道順の地図を作る。ステージを始めるときに 1 回だけ */
export function createTerrain(
  stage: { tileSize: number; layout: readonly string[] },
  baseRadius: number,
): Terrain {
  const { tileSize, layout } = stage;
  const rows = layout.length;
  const cols = Math.max(...layout.map((row) => row.length));
  const walls = new Uint8Array(cols * rows);
  const barrels: { x: number; y: number }[] = [];
  layout.forEach((row, r) => {
    for (let c = 0; c < cols; c++) {
      const char = row.charAt(c);
      if (char === "#") walls[r * cols + c] = 1;
      if (char === "b") {
        barrels.push({ x: (c + 0.5) * tileSize, y: (r + 0.5) * tileSize });
      }
    }
  });
  const terrain: Terrain = {
    tileSize,
    cols,
    rows,
    width: cols * tileSize,
    height: rows * tileSize,
    walls,
    next: new Int32Array(cols * rows).fill(-1),
    barrels,
    entries: { top: [], bottom: [], left: [], right: [] },
  };
  buildFlowField(terrain, baseRadius);
  collectEntries(terrain);
  return terrain;
}

function isWallCell(terrain: Terrain, c: number, r: number): boolean {
  if (c < 0 || r < 0 || c >= terrain.cols || r >= terrain.rows) return true;
  return terrain.walls[r * terrain.cols + c] === 1;
}

/** 斜めに進めるのは、角をはさむ 2 つのマスがどちらも床のときだけ(壁の角を削らない) */
function canStep(
  terrain: Terrain,
  c: number,
  r: number,
  dc: number,
  dr: number,
): boolean {
  if (isWallCell(terrain, c + dc, r + dr)) return false;
  if (dc !== 0 && dr !== 0) {
    return !isWallCell(terrain, c + dc, r) && !isWallCell(terrain, c, r + dr);
  }
  return true;
}

/** 拠点のマスから、全部の床のマスへの距離を数え、次に進むマスを決める(ダイクストラ法) */
function buildFlowField(terrain: Terrain, baseRadius: number): void {
  const { cols, rows, tileSize } = terrain;
  const count = cols * rows;
  const cost = new Float64Array(count).fill(Infinity);
  const done = new Uint8Array(count);
  const baseX = terrain.width / 2;
  const baseY = terrain.height / 2;
  const reach = baseRadius + tileSize / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (isWallCell(terrain, c, r)) continue;
      const dx = (c + 0.5) * tileSize - baseX;
      const dy = (r + 0.5) * tileSize - baseY;
      if (dx * dx + dy * dy <= reach * reach) cost[r * cols + c] = 0;
    }
  }
  // マスの数は多くても数千なので、いちばん近いマスを毎回探す素直な方法で足りる
  for (;;) {
    let best = -1;
    for (let i = 0; i < count; i++) {
      if (done[i] === 1 || cost[i] === Infinity) continue;
      if (best === -1 || (cost[i] ?? Infinity) < (cost[best] ?? Infinity)) {
        best = i;
      }
    }
    if (best === -1) break;
    done[best] = 1;
    const c = best % cols;
    const r = Math.floor(best / cols);
    for (const { dc, dr } of NEIGHBORS) {
      if (!canStep(terrain, c, r, dc, dr)) continue;
      const neighbor = (r + dr) * cols + (c + dc);
      const step = dc !== 0 && dr !== 0 ? DIAGONAL_COST : STRAIGHT_COST;
      const total = (cost[best] ?? Infinity) + step;
      if (total < (cost[neighbor] ?? Infinity)) {
        cost[neighbor] = total;
        // 隣から見ると、このマスへ進めば拠点に近づく
        terrain.next[neighbor] = best;
      }
    }
  }
}

function collectEntries(terrain: Terrain): void {
  const { cols, rows, tileSize } = terrain;
  const center = (c: number, r: number) => ({
    x: (c + 0.5) * tileSize,
    y: (r + 0.5) * tileSize,
  });
  for (let c = 0; c < cols; c++) {
    if (!isWallCell(terrain, c, 0)) terrain.entries.top.push(center(c, 0));
    if (!isWallCell(terrain, c, rows - 1)) {
      terrain.entries.bottom.push(center(c, rows - 1));
    }
  }
  for (let r = 0; r < rows; r++) {
    if (!isWallCell(terrain, 0, r)) terrain.entries.left.push(center(0, r));
    if (!isWallCell(terrain, cols - 1, r)) {
      terrain.entries.right.push(center(cols - 1, r));
    }
  }
}

export function isInside(terrain: Terrain, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < terrain.width && y < terrain.height;
}

/** その点が壁の中か。マップの外は壁ではない(敵はマップの外から歩いてくる) */
export function isWallAt(terrain: Terrain, x: number, y: number): boolean {
  if (!isInside(terrain, x, y)) return false;
  const c = Math.floor(x / terrain.tileSize);
  const r = Math.floor(y / terrain.tileSize);
  return isWallCell(terrain, c, r);
}

/** 円が壁のマスに触れているか */
export function circleHitsWall(
  terrain: Terrain,
  x: number,
  y: number,
  radius: number,
): boolean {
  const size = terrain.tileSize;
  const c0 = Math.floor((x - radius) / size);
  const c1 = Math.floor((x + radius) / size);
  const r0 = Math.floor((y - radius) / size);
  const r1 = Math.floor((y + radius) / size);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (c < 0 || r < 0 || c >= terrain.cols || r >= terrain.rows) continue;
      if (terrain.walls[r * terrain.cols + c] !== 1) continue;
      const nearestX = Math.max(c * size, Math.min(x, (c + 1) * size));
      const nearestY = Math.max(r * size, Math.min(y, (r + 1) * size));
      const dx = x - nearestX;
      const dy = y - nearestY;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
  }
  return false;
}

/** 一度に動かす量の上限。これより大きな動きは刻んで、壁を突き抜けないようにする */
const MAX_SUBSTEP = 2;

/**
 * 円を動かす。壁に当たる向きの動きは止める(壁に沿って滑る)。
 * 実際に動けたかを返す(x・y それぞれ)
 */
export function moveCircle(
  terrain: Terrain,
  body: { x: number; y: number },
  dx: number,
  dy: number,
  radius: number,
): { blockedX: boolean; blockedY: boolean } {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / MAX_SUBSTEP));
  let blockedX = false;
  let blockedY = false;
  for (let i = 0; i < steps; i++) {
    if (!blockedX) {
      const nx = body.x + dx / steps;
      if (circleHitsWall(terrain, nx, body.y, radius)) blockedX = true;
      else body.x = nx;
    }
    if (!blockedY) {
      const ny = body.y + dy / steps;
      if (circleHitsWall(terrain, body.x, ny, radius)) blockedY = true;
      else body.y = ny;
    }
  }
  return { blockedX, blockedY };
}

/**
 * 敵が次に向かう点。マップの外なら近い入口、拠点のマスなら拠点の中心、
 * それ以外は道順の地図で次のマスの中心
 */
export function walkTarget(
  terrain: Terrain,
  x: number,
  y: number,
  base: { x: number; y: number },
): { x: number; y: number } {
  if (!isInside(terrain, x, y)) return nearestEntry(terrain, x, y) ?? base;
  const c = Math.floor(x / terrain.tileSize);
  const r = Math.floor(y / terrain.tileSize);
  const next = terrain.next[r * terrain.cols + c] ?? -1;
  if (next === -1) return base;
  return {
    x: ((next % terrain.cols) + 0.5) * terrain.tileSize,
    y: (Math.floor(next / terrain.cols) + 0.5) * terrain.tileSize,
  };
}

function nearestEntry(
  terrain: Terrain,
  x: number,
  y: number,
): { x: number; y: number } | undefined {
  let best: { x: number; y: number } | undefined;
  let bestDistance = Infinity;
  for (const side of ["top", "bottom", "left", "right"] as const) {
    for (const entry of terrain.entries[side]) {
      const d = (entry.x - x) ** 2 + (entry.y - y) ** 2;
      if (d < bestDistance) {
        best = entry;
        bestDistance = d;
      }
    }
  }
  return best;
}

/**
 * 投げた物の着地点が壁の上なら、投げた位置へ向かって戻り、手前の床に落とす
 * (rules.md: 壁の上に着地しそうなときは、手前の床に落ちる)
 */
export function landingPoint(
  terrain: Terrain,
  from: { x: number; y: number },
  to: { x: number; y: number },
): { x: number; y: number } {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(distance / MAX_SUBSTEP));
  for (let i = 0; i <= steps; i++) {
    const t = 1 - i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    if (!isWallAt(terrain, x, y)) return { x, y };
  }
  return { x: from.x, y: from.y };
}
