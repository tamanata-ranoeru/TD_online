import { describe, expect, it } from "vitest";
import { createWorld, runCommand, step, totalBanked } from "../sim";
import { createBot } from "./bot";

describe("自動で動くマーモット", () => {
  it("本番の数値で夜明けまで動かすと、お金を持ち帰り、司令は扉を閉める", () => {
    const ids = [0, 1, 2];
    const world = createWorld(4, 3, {
      role: "solo",
      localIds: ids,
      commanderId: 0,
    });
    const bots = ids.map((id) => createBot(id, id + 1));
    let closings = 0;
    while (world.phase.kind === "night") {
      for (const [id, bot] of bots.entries()) {
        const command = bot.command(world);
        if (command === null) continue;
        expect(id).toBe(0);
        if (runCommand(world, id, command)) closings += 1;
      }
      step(
        world,
        bots.map((bot) => bot.sample(world)),
      );
    }
    expect(totalBanked(world)).toBeGreaterThan(0);
    expect(closings).toBeGreaterThan(0);
  });
});
