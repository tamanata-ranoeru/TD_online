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
  mix(world.base.hp);
  for (const p of world.players) [p.x, p.y, p.money].forEach(mix);
  for (const e of world.enemies) {
    [e.id, e.x, e.y, e.hp, e.fuseLeft ?? -1].forEach(mix);
  }
  for (const b of world.bombs) [b.id, b.x, b.y, b.fuseLeft ?? -1].forEach(mix);
  for (const c of world.coins) [c.id, c.value].forEach(mix);
  return hash >>> 0;
}
