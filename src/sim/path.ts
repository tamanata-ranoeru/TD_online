import { directionTo } from "./geometry";
import {
  countSteps,
  openNeighbors,
  tileAt,
  tileCenter,
  type GameMap,
} from "./map";
import type { Point } from "./types";

/** 地形は夜の間変わらないので、行き先と通らないマスごとの歩数を覚えておく */
const remembered = new WeakMap<GameMap, Map<string, number[]>>();

const NOTHING: ReadonlySet<number> = new Set();

function stepsTo(
  map: GameMap,
  to: number,
  blocked: ReadonlySet<number>,
): number[] {
  let byTarget = remembered.get(map);
  if (byTarget === undefined) {
    byTarget = new Map();
    remembered.set(map, byTarget);
  }
  const key = [to, ...[...blocked].sort((a, b) => a - b)].join(":");
  let steps = byTarget.get(key);
  if (steps === undefined) {
    steps = countSteps(map, to, blocked);
    byTarget.set(key, steps);
  }
  return steps;
}

/** from から to へ歩くときに、これから通るマス(近い順に count 個まで) */
export function tilesAhead(
  map: GameMap,
  from: Point,
  to: Point,
  count: number,
  blocked: ReadonlySet<number> = NOTHING,
): number[] {
  const steps = stepsTo(map, tileAt(map, to), blocked);
  const tiles: number[] = [];
  let here = tileAt(map, from);
  while (tiles.length < count) {
    const left = steps[here] ?? -1;
    const next = openNeighbors(map, here).find((t) => steps[t] === left - 1);
    if (left <= 0 || next === undefined) break;
    tiles.push(next);
    here = next;
  }
  return tiles;
}

/** 壁をよけて to へ向かうときに、今進む向き(長さ 1)。blocked のマスは通らない */
export function pathDirection(
  map: GameMap,
  from: Point,
  to: Point,
  blocked: ReadonlySet<number> = NOTHING,
): Point {
  const [next] = tilesAhead(map, from, to, 1, blocked);
  return directionTo(from, next === undefined ? to : tileCenter(map, next));
}
