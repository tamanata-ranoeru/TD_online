import type { Circle, Point } from "./types";

/** 体どうしの当たり判定はすべてここを通す(docs/ARCHITECTURE.md) */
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

/** 2 つの向き(長さ 1)の間の角度 */
export function angleBetween(a: Point, b: Point): number {
  return Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y)));
}

/**
 * 攻撃の判定はすべてここを通す(docs/ARCHITECTURE.md)。
 * origin から向き direction(長さ 1)へ、半径 reach・片側の角度 halfAngle の扇形に、
 * 円い体 target が少しでもかかるか。広めに当たるよう、体の大きさの分だけ角度を足す
 */
export function isInSector(
  origin: Point,
  direction: Point,
  reach: number,
  halfAngle: number,
  target: Circle,
): boolean {
  const far = distance(origin, target);
  if (far > reach + target.radius) return false;
  if (far <= target.radius) return true;
  const allowance = Math.asin(Math.min(1, target.radius / far));
  const toTarget = directionTo(origin, target);
  return angleBetween(direction, toTarget) <= halfAngle + allowance;
}

/** 2 つの円い体が重なっていたら、半分ずつ押し離す */
export function separate(a: Point, b: Point, radius: number): void {
  const far = distance(a, b);
  const overlap = radius * 2 - far;
  if (overlap <= 0) return;
  // ぴったり同じ場所なら、横に離す
  const out = far === 0 ? { x: 1, y: 0 } : directionTo(b, a);
  a.x += (out.x * overlap) / 2;
  a.y += (out.y * overlap) / 2;
  b.x -= (out.x * overlap) / 2;
  b.y -= (out.y * overlap) / 2;
}
