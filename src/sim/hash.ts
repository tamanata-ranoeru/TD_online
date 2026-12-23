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
  mix(world.round);
  mix(world.deck.length);
  mix(
    [
      "positioning",
      "reveal",
      "combat",
      "result",
      "choice",
      "matchOver",
    ].indexOf(world.phase.kind),
  );
  for (const p of world.players) {
    [p.x, p.y, p.vx, p.vy, p.facingX, p.facingY, p.hp, p.score].forEach(mix);
    mix(["undecided", "fighter", "bystander"].indexOf(p.role));
  }
  return hash >>> 0;
}
