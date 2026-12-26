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
  for (const body of [...world.players, ...world.enemies]) {
    [body.x, body.y, body.isDown ? 1 : 0].forEach(mix);
  }
  for (const bomb of world.bombs) [bomb.x, bomb.y].forEach(mix);
  return hash >>> 0;
}
