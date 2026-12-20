import { distance, isTouching } from "./geometry";
import type { Point, World } from "./types";

/** 置ける場所が見つからないときに、あきらめるまでの回数 */
const MAX_TRIES = 500;

/** 巣穴からの距離が範囲に入り、岩やほかのお金に重ならない場所を選ぶ */
export function randomSpot(
  world: World,
  minDistance: number,
  maxDistance: number,
): Point | null {
  const { map, money } = world.config;
  for (let i = 0; i < MAX_TRIES; i++) {
    const spot = {
      x: money.spacing + world.rng.next() * (map.width - money.spacing * 2),
      y: money.spacing + world.rng.next() * (map.height - money.spacing * 2),
    };
    const fromNest = distance(spot, map.nest);
    if (fromNest < minDistance || fromNest > maxDistance) continue;
    const isBlocked =
      map.rocks.some((r) => isTouching(spot, money.spacing, r, r.radius)) ||
      world.money.some((m) => isTouching(spot, money.spacing, m, 0)) ||
      world.enemies.some((e) => isTouching(spot, money.spacing, e, 0));
    if (!isBlocked) return spot;
  }
  return null;
}

export function dropMoney(world: World, at: Point, value: number): void {
  if (value <= 0) return;
  world.money.push({ id: world.nextId++, x: at.x, y: at.y, value });
}

/** 夜の始めに、奥ほど高いお金を置く */
export function placeMoney(world: World): void {
  for (const ring of world.config.money.rings) {
    for (let i = 0; i < ring.count; i++) {
      const spot = randomSpot(world, ring.minDistance, ring.maxDistance);
      if (spot !== null) dropMoney(world, spot, ring.value);
    }
  }
}
