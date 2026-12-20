import { directionTo } from "./geometry";
import {
  countSteps,
  openNeighbors,
  tileAt,
  tileCenter,
  type GameMap,
} from "./map";
import type { Point } from "./types";

/** 地形は夜の間変わらないので、行き先ごとの歩数を覚えておく */
const remembered = new WeakMap<GameMap, Map<string, number[]>>();

function stepsTo(map: GameMap, to: number, avoidsNest: boolean): number[] {
  let byTarget = remembered.get(map);
  if (byTarget === undefined) {
    byTarget = new Map();
    remembered.set(map, byTarget);
  }
  const key = `${String(to)}:${String(avoidsNest)}`;
  let steps = byTarget.get(key);
  if (steps === undefined) {
    const blocked = new Set(avoidsNest ? [tileAt(map, map.nest)] : []);
    steps = countSteps(map, to, blocked);
    byTarget.set(key, steps);
  }
  return steps;
}

/** 壁をよけて to へ向かうときに、今進む向き(長さ 1) */
export function pathDirection(
  map: GameMap,
  from: Point,
  to: Point,
  avoidsNest = false,
): Point {
  const here = tileAt(map, from);
  const steps = stepsTo(map, tileAt(map, to), avoidsNest);
  const left = steps[here] ?? -1;
  if (left <= 0) return directionTo(from, to);
  const next = openNeighbors(map, here).find((t) => steps[t] === left - 1);
  if (next === undefined) return directionTo(from, to);
  return directionTo(from, tileCenter(map, next));
}
