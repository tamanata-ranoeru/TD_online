import { describe, expect, it } from "vitest";
import { createBot } from "./bot";
import { worldHash } from "./hash";
import { chooseWeapon } from "./round";
import { testWorld } from "./test-helpers";
import type { World } from "./types";
import { step } from "./world";

/** 全員を自動で動かして n tick 進める。武器の追加も自動で選ぶ */
function runBots(world: World, ticks: number, seed: number): void {
  const bots = world.players.map((p) => createBot(p.id, seed + p.id));
  for (let i = 0; i < ticks; i++) {
    step(
      world,
      bots.map((bot) => bot.sample(world)),
    );
    for (const [id, bot] of bots.entries()) {
      const index = bot.choose(world);
      if (index !== null) chooseWeapon(world, id, index);
    }
  }
}

describe("試合", () => {
  it("同じシードと同じ入力からは、同じ世界になる", () => {
    const a = testWorld(4, () => undefined, 7);
    const b = testWorld(4, () => undefined, 7);
    runBots(a, 2000, 3);
    runBots(b, 2000, 3);
    expect(worldHash(a)).toBe(worldHash(b));
  });

  it("自動で動く 4 人で、優勝が決まるまで進む", () => {
    const world = testWorld(4, () => undefined, 11);
    runBots(world, 40_000, 5);
    expect(world.phase.kind).toBe("matchOver");
  });
});
