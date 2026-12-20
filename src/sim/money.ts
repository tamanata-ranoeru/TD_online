import { isTouching } from "./geometry";
import { tileCenter } from "./map";
import type { Point, World } from "./types";

/** 置ける場所が見つからないときに、あきらめるまでの回数 */
const MAX_TRIES = 50;

/** 深さ(巣穴からの道のり)が範囲に入るマスの中で、ほかの物に重ならない場所を選ぶ */
export function randomSpot(
  world: World,
  minDepth: number,
  maxDepth: number,
): Point | null {
  const { map, config, rng } = world;
  const tiles = map.depths.flatMap((depth, tile) =>
    depth >= minDepth && depth <= maxDepth ? [tile] : [],
  );
  if (tiles.length === 0) return null;
  const { spacing } = config.money;
  // マスの縁に寄りすぎて壁に埋まらないように
  const spread = map.tileSize * 0.6;
  for (let i = 0; i < MAX_TRIES; i++) {
    const center = tileCenter(map, tiles[rng.nextInt(0, tiles.length)] ?? 0);
    const spot = {
      x: center.x + (rng.next() - 0.5) * spread,
      y: center.y + (rng.next() - 0.5) * spread,
    };
    const isTaken = [...world.money, ...world.enemies].some((thing) =>
      isTouching(spot, spacing, thing, 0),
    );
    if (!isTaken) return spot;
  }
  return null;
}

export function dropMoney(world: World, at: Point, value: number): void {
  if (value <= 0) return;
  world.money.push({ id: world.nextId++, x: at.x, y: at.y, value });
}

/** 夜の始めに、奥ほど多く高いお金を置く */
export function placeMoney(world: World): void {
  for (const ring of world.config.money.rings) {
    for (let i = 0; i < ring.count; i++) {
      const spot = randomSpot(world, ring.minDepth, ring.maxDepth);
      if (spot !== null) dropMoney(world, spot, ring.value);
    }
  }
}
