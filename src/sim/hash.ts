import type { World } from "./types";

/** 世界を 1 つの数にまとめる。同じ入力から同じ結果になるかのテストで比べる */
export function worldHash(world: World): number {
  let hash = 2166136261;
  const mix = (value: number): void => {
    hash ^= Math.round(value * 1000) | 0;
    hash = Math.imul(hash, 16777619);
  };
  mix(world.tick);
  mix(["playing", "won", "lost"].indexOf(world.outcome));
  mix(world.tower.hp);
  for (const player of world.players) {
    const mode = ["walking", "rolling", "down", "lit"].indexOf(player.mode);
    const { x, y, recharge, charges, windup } = player;
    [
      x,
      y,
      recharge,
      charges,
      windup,
      player.hitstop,
      Number(player.isHolding),
      player.chain ?? -1,
      mode,
    ].forEach(mix);
  }
  for (const enemy of world.enemies) [enemy.x, enemy.y].forEach(mix);
  return hash >>> 0;
}
