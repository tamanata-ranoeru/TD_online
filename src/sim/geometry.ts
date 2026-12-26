import type { Body, Point } from "./types";

export const distance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** 体どうしの当たり判定はすべてここを通す */
export const isTouching = (a: Body, b: Body): boolean =>
  distance(a, b) <= a.radius + b.radius;

/** from から to への向き(長さ 1)。同じ場所なら fallback */
export function directionTo(from: Point, to: Point, fallback: Point): Point {
  const length = distance(from, to);
  return length === 0
    ? fallback
    : { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/** いちばん近いもの。候補がなければ null */
export function nearest<T extends Point>(
  from: Point,
  candidates: readonly T[],
): T | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const far = distance(from, candidate);
    if (far < bestDistance) {
      best = candidate;
      bestDistance = far;
    }
  }
  return best;
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;
