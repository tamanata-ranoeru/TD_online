import { isWallAt, type GameMap } from "./map";
import type { Circle, Point } from "./types";

/** 当たり判定はすべてここを通す(docs/ARCHITECTURE.md) */
export function isTouching(
  a: Point,
  aRadius: number,
  b: Point,
  bRadius: number,
): boolean {
  return distance(a, b) <= aRadius + bRadius;
}

export const distance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** from から to への向き(長さ 1)。同じ場所なら動かない */
export function directionTo(from: Point, to: Point): Point {
  const length = distance(from, to);
  return length === 0
    ? { x: 0, y: 0 }
    : { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/** 壁にぴったり付いたときに、めり込んだと数えないための隙間 */
const SKIN = 0.001;

/** 壁に沿って滑らせながら動かす。壁との当たりは、円ではなく四角とみなす */
export function moveBody(
  body: Point,
  step: Point,
  radius: number,
  map: GameMap,
): void {
  const { tileSize } = map;
  const hits = (x: number, y: number): boolean =>
    isWallAt(map, x - radius, y - radius) ||
    isWallAt(map, x + radius, y - radius) ||
    isWallAt(map, x - radius, y + radius) ||
    isWallAt(map, x + radius, y + radius);
  /** 進む側にある壁の手前まで */
  const stopAt = (value: number, delta: number): number => {
    const edge = (value + Math.sign(delta) * radius) / tileSize;
    return delta > 0
      ? Math.floor(edge) * tileSize - radius - SKIN
      : Math.ceil(edge) * tileSize + radius + SKIN;
  };
  const x = body.x + step.x;
  body.x = hits(x, body.y) ? stopAt(x, step.x) : x;
  const y = body.y + step.y;
  body.y = hits(body.x, y) ? stopAt(y, step.y) : y;
}

/** 円い障害物に重なっていたら、外へ押し出す */
export function pushOut(body: Point, radius: number, obstacle: Circle): void {
  if (!isTouching(body, radius, obstacle, obstacle.radius)) return;
  const out = directionTo(obstacle, body);
  const reach = radius + obstacle.radius;
  body.x = obstacle.x + out.x * reach;
  body.y = obstacle.y + out.y * reach;
}

/** 前に円い障害物があれば、縁に沿う向きへ曲げる。真正面でぶつかって止まらないように */
export function steerAround(
  from: Point,
  direction: Point,
  radius: number,
  obstacle: Circle,
): Point {
  const margin = 3;
  if (!isTouching(from, radius + margin, obstacle, obstacle.radius)) {
    return direction;
  }
  const inward = directionTo(from, obstacle);
  if (inward.x * direction.x + inward.y * direction.y <= 0) return direction;
  const along = { x: -inward.y, y: inward.x };
  const side = along.x * direction.x + along.y * direction.y >= 0 ? 1 : -1;
  return { x: along.x * side, y: along.y * side };
}

/** from から向き(長さ 1)へ進んで、壁に当たるまでの距離。なければ maxDistance */
export function castRay(
  map: GameMap,
  from: Point,
  direction: Point,
  maxDistance: number,
): number {
  const { tileSize } = map;
  let col = Math.floor(from.x / tileSize);
  let row = Math.floor(from.y / tileSize);
  const stepX = direction.x > 0 ? 1 : -1;
  const stepY = direction.y > 0 ? 1 : -1;
  const perCol = Math.abs(tileSize / direction.x);
  const perRow = Math.abs(tileSize / direction.y);
  const toEdge = (value: number, index: number, step: number): number =>
    step > 0 ? index + 1 - value / tileSize : value / tileSize - index;
  let nextCol = perCol * toEdge(from.x, col, stepX);
  let nextRow = perRow * toEdge(from.y, row, stepY);
  // 軸に平行なときの 0 × ∞ を避ける
  if (Number.isNaN(nextCol)) nextCol = Infinity;
  if (Number.isNaN(nextRow)) nextRow = Infinity;
  for (;;) {
    const travelled = Math.min(nextCol, nextRow);
    if (travelled >= maxDistance) return maxDistance;
    if (nextCol < nextRow) {
      col += stepX;
      nextCol += perCol;
    } else {
      row += stepY;
      nextRow += perRow;
    }
    if (isWallAt(map, (col + 0.5) * tileSize, (row + 0.5) * tileSize)) {
      return travelled;
    }
  }
}

/** 間に壁がないか */
export function hasLineOfSight(map: GameMap, from: Point, to: Point): boolean {
  const far = distance(from, to);
  return far === 0 || castRay(map, from, directionTo(from, to), far) >= far;
}
