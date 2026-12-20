import type { SimConfig } from "./config";
import type { Rng } from "./rng";
import type { Circle, Doorway, Point } from "./types";

export type GameMap = {
  tileSize: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  /** マスごとに、壁なら true。横に並べた順 */
  walls: readonly boolean[];
  nest: Circle;
  /** 明かり。巣穴の明かりも含む */
  lamps: readonly Circle[];
  doorways: readonly Doorway[];
  /** 今閉まっている扉のマス。壁と同じように、体も視線も通さない */
  closedTiles: Set<number>;
  /** マスごとの巣穴からの道のり(0〜1)。行けないマスは -1 */
  depths: readonly number[];
};

const NEIGHBORS = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

type Grid = Pick<GameMap, "cols" | "rows" | "walls">;

const isWallTile = (grid: Grid, col: number, row: number): boolean =>
  col < 0 ||
  row < 0 ||
  col >= grid.cols ||
  row >= grid.rows ||
  grid.walls[row * grid.cols + col] === true;

/** マップの外と、閉まっている扉も壁とみなす */
export const isWallAt = (map: GameMap, x: number, y: number): boolean =>
  isWallTile(map, Math.floor(x / map.tileSize), Math.floor(y / map.tileSize)) ||
  map.closedTiles.has(tileAt(map, { x, y }));

export const tileAt = (map: GameMap, at: Point): number =>
  Math.floor(at.y / map.tileSize) * map.cols + Math.floor(at.x / map.tileSize);

export const tileCenter = (
  map: Pick<GameMap, "cols" | "tileSize">,
  tile: number,
): Point => ({
  x: ((tile % map.cols) + 0.5) * map.tileSize,
  y: (Math.floor(tile / map.cols) + 0.5) * map.tileSize,
});

/** 隣の通れるマス。扉は、閉まっていても通れるとみなす */
export function openNeighbors(grid: Grid, tile: number): number[] {
  const col = tile % grid.cols;
  const row = Math.floor(tile / grid.cols);
  return NEIGHBORS.flatMap((n) =>
    isWallTile(grid, col + n.col, row + n.row)
      ? []
      : [(row + n.row) * grid.cols + col + n.col],
  );
}

/** あるマスまでの歩数を、全部のマスについて数える。行けなければ -1 */
export function countSteps(
  grid: Grid,
  to: number,
  blocked?: ReadonlySet<number>,
): number[] {
  const steps = new Array<number>(grid.walls.length).fill(-1);
  steps[to] = 0;
  const queue = [to];
  for (const tile of queue) {
    for (const next of openNeighbors(grid, tile)) {
      if (steps[next] !== -1 || blocked?.has(next) === true) continue;
      steps[next] = (steps[tile] ?? 0) + 1;
      queue.push(next);
    }
  }
  return steps;
}

export function createMap(config: SimConfig, rng: Rng): GameMap {
  const { layout, tileSize, nestRadius } = config.map;
  const cols = layout?.[0]?.length ?? config.map.cols;
  const rows = layout?.length ?? config.map.rows;
  const walls =
    layout === null
      ? carveMaze(config.map, rng)
      : layout.flatMap((line) => Array.from(line, (char) => char === "#"));
  const width = cols * tileSize;
  const height = rows * tileSize;
  const nest = { x: width / 2, y: height / 2, radius: nestRadius };
  const grid = { cols, rows, walls, tileSize };
  const center = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
  const steps = countSteps(grid, center);
  const deepest = Math.max(...steps, 1);
  const lamps = placeLamps(config.lamp, grid, nest, rng);
  return {
    ...grid,
    width,
    height,
    nest,
    lamps: [{ x: nest.x, y: nest.y, radius: config.lamp.nestRadius }, ...lamps],
    doorways: placeDoors(config.door, grid, nest, lamps, rng),
    closedTiles: new Set(),
    depths: steps.map((count) => (count < 0 ? -1 : count / deepest)),
  };
}

/** 穴掘りで迷路を作り、壁をいくつか壊して回り道を作る。真ん中は広場にする */
function carveMaze(map: SimConfig["map"], rng: Rng): boolean[] {
  const { cols, rows, loopRate, clearing } = map;
  const walls = new Array<boolean>(cols * rows).fill(true);
  const middle = { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
  const at = (col: number, row: number): number => row * cols + col;
  const isInside = (col: number, row: number): boolean =>
    col > 0 && row > 0 && col < cols - 1 && row < rows - 1;

  const stack = [middle];
  walls[at(middle.col, middle.row)] = false;
  for (let here = stack.at(-1); here !== undefined; here = stack.at(-1)) {
    const { col, row } = here;
    const choices = NEIGHBORS.filter(
      (n) =>
        isInside(col + n.col * 2, row + n.row * 2) &&
        walls[at(col + n.col * 2, row + n.row * 2)] === true,
    );
    const way =
      choices[choices.length < 2 ? 0 : rng.nextInt(0, choices.length)];
    if (way === undefined) {
      stack.pop();
      continue;
    }
    walls[at(col + way.col, row + way.row)] = false;
    walls[at(col + way.col * 2, row + way.row * 2)] = false;
    stack.push({ col: col + way.col * 2, row: row + way.row * 2 });
  }

  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      const isClearing =
        Math.abs(col - middle.col) <= clearing &&
        Math.abs(row - middle.row) <= clearing;
      // 通路と通路の間の壁だけを壊す。柱を壊すと広場になる
      const isBetween = col % 2 !== row % 2;
      if (isClearing || (isBetween && rng.next() < loopRate)) {
        walls[at(col, row)] = false;
      }
    }
  }
  return walls;
}

/** 分かれ道に、間隔を空けて明かりを置く */
function placeLamps(
  lamp: SimConfig["lamp"],
  grid: Grid & { tileSize: number },
  nest: Point,
  rng: Rng,
): Circle[] {
  const lamps: Circle[] = [];
  const junctions = grid.walls.flatMap((isWall, tile) =>
    !isWall && openNeighbors(grid, tile).length >= 3 ? [tile] : [],
  );
  while (lamps.length < lamp.count && junctions.length > 0) {
    const [tile] = junctions.splice(rng.nextInt(0, junctions.length), 1);
    if (tile === undefined) break;
    const spot = tileCenter(grid, tile);
    const isFar = [nest, ...lamps].every(
      (other) => Math.hypot(other.x - spot.x, other.y - spot.y) >= lamp.spacing,
    );
    if (isFar) lamps.push({ ...spot, radius: lamp.radius });
  }
  return lamps;
}

/** 両側が壁の、まっすぐな通路に、間隔を空けて扉を置く */
function placeDoors(
  door: SimConfig["door"],
  grid: Grid & { tileSize: number },
  nest: Circle,
  lamps: readonly Point[],
  rng: Rng,
): Doorway[] {
  const doorways: Doorway[] = [];
  const corridors = grid.walls.flatMap((isWall, tile) => {
    if (isWall) return [];
    const [a, b, ...rest] = openNeighbors(grid, tile);
    if (a === undefined || b === undefined || rest.length > 0) return [];
    const isStraight = a + b === tile * 2;
    return isStraight ? [{ tile, isEastWest: Math.abs(a - b) === 2 }] : [];
  });
  while (doorways.length < door.count && corridors.length > 0) {
    const [found] = corridors.splice(rng.nextInt(0, corridors.length), 1);
    if (found === undefined) break;
    const spot = tileCenter(grid, found.tile);
    const far = (other: Point): number =>
      Math.hypot(other.x - spot.x, other.y - spot.y);
    const isFree =
      far(nest) > nest.radius + grid.tileSize &&
      lamps.every((lamp) => far(lamp) > 1) &&
      doorways.every((other) => far(other) >= door.spacing);
    if (isFree) doorways.push({ ...found, ...spot });
  }
  return doorways;
}
