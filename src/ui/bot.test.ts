import { describe, expect, it } from "vitest";
import { createWorld, runCommand, step, totalBanked } from "../sim";
import { createBot } from "./bot";

describe("自動で動くマーモット", () => {
  it("本番の数値で夜明けまで動かすと、お金を持ち帰り、席に居座らない", () => {
    const ids = [0, 1, 2];
    const world = createWorld(4, 3, { role: "solo", localIds: ids });
    const bots = ids.map((id) => createBot(id, id + 1));
    while (world.phase.kind === "night") {
      for (const [id, bot] of bots.entries()) {
        const command = bot.command(world);
        if (command !== null) runCommand(world, id, command);
      }
      expect(world.players.some((p) => p.status.kind === "seated")).toBe(false);
      step(
        world,
        bots.map((bot) => bot.sample(world)),
      );
    }
    expect(totalBanked(world)).toBeGreaterThan(0);
  });
});
