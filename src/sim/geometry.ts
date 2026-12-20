import type { SimConfig } from "./config";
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

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** 円い体を動かし、障害物から押し出して、マップの中に収める */
export function moveBody(
  body: Point,
  step: Point,
  radius: number,
  map: SimConfig["map"],
  obstacles: readonly Circle[],
): void {
  body.x += step.x;
  body.y += step.y;
  for (const obstacle of obstacles) {
    if (!isTouching(body, radius, obstacle, obstacle.radius)) continue;
    const out = directionTo(obstacle, body);
    const reach = radius + obstacle.radius;
    body.x = obstacle.x + out.x * reach;
    body.y = obstacle.y + out.y * reach;
  }
  body.x = clamp(body.x, radius, map.width - radius);
  body.y = clamp(body.y, radius, map.height - radius);
}

/** 前に障害物があれば、縁に沿う向きへ曲げる。真正面でぶつかって止まらないように */
export function steerAround(
  from: Point,
  direction: Point,
  radius: number,
  obstacles: readonly Circle[],
): Point {
  const margin = 3;
  for (const obstacle of obstacles) {
    if (!isTouching(from, radius + margin, obstacle, obstacle.radius)) continue;
    const inward = directionTo(from, obstacle);
    if (inward.x * direction.x + inward.y * direction.y <= 0) continue;
    const along = { x: -inward.y, y: inward.x };
    const side = along.x * direction.x + along.y * direction.y >= 0 ? 1 : -1;
    return { x: along.x * side, y: along.y * side };
  }
  return direction;
}
