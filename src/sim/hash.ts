import type { World } from "./types";

/**
 * 世界を 1 つの数にまとめる。同じ入力から同じ結果になるかのテストで比べる
 * (docs/TESTING.md の「再現のテスト」)
 */
export function worldHash(world: World): number {
  let hash = 2166136261;
  const mix = (value: number): void => {
    hash ^= Math.round(value * 1000) | 0;
    hash = Math.imul(hash, 16777619);
  };
  mix(world.tick);
  for (const p of world.players) {
    [p.id, p.x, p.y, p.facingX, p.facingY].forEach(mix);
  }
  return hash >>> 0;
}
