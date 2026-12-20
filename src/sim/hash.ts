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
    [p.x, p.y, p.facingX, p.facingY, p.carried, p.banked].forEach(mix);
    mix(["outside", "seated", "dead"].indexOf(p.status.kind));
  }
  for (const m of world.money) [m.id, m.x, m.y, m.value].forEach(mix);
  for (const e of world.enemies) [e.id, e.x, e.y].forEach(mix);
  for (const s of world.shells) [s.id, s.x, s.y, s.ticksLeft].forEach(mix);
  for (const tile of world.map.closedTiles) mix(tile);
  return hash >>> 0;
}
