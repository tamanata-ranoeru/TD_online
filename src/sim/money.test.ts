import { describe, expect, it } from "vitest";
import { createRng } from "./rng";
import { tileAt } from "./map";
import { totalBanked } from "./players";
import { addCollector, place, playerOf, quietWorld, run } from "./test-helpers";
import type { World } from "./types";
import { createWorld, step } from "./world";

const addMoney = (world: World, x: number, y: number, value: number): void => {
  world.money.push({ id: world.nextId++, x, y, value });
};

describe("お金", () => {
  it("触れると拾う。持ち帰るまでは、持ち帰った額は増えない", () => {
    const world = quietWorld();
    addMoney(world, 100, 100, 30);
    const player = place(world, 0, 100, 100);
    run(world, 1);
    expect(player).toMatchObject({ carried: 30, banked: 0 });
    expect(world.money).toEqual([]);
  });

  it("1 つのお金を拾えるのは 1 人だけ", () => {
    const world = quietWorld();
    addMoney(world, 100, 100, 30);
    const players = [place(world, 0, 100, 100), place(world, 1, 100, 100)];
    run(world, 1);
    expect(players.map((p) => p.carried)).toEqual([30, 0]);
  });

  it("巣穴に入ると、持っている額が持ち帰った額に移る", () => {
    const world = quietWorld();
    const player = place(world, 0, 500, 500, 70);
    run(world, 1);
    expect(player).toMatchObject({ carried: 0, banked: 70 });
    expect(totalBanked(world)).toBe(70);
  });

  it("死ぬと全額をその場に落とし、ほかの人が拾える", () => {
    const world = quietWorld();
    place(world, 0, 100, 100, 80);
    addCollector(world, 100, 100);
    run(world, 1);
    expect(playerOf(world, 0).carried).toBe(0);
    expect(world.money).toMatchObject([{ x: 100, y: 100, value: 80 }]);
    world.enemies = [];
    const other = place(world, 1, 100, 100);
    run(world, 1);
    expect(other.carried).toBe(80);
  });

  it("本番の数値では、奥ほど高いお金が、決めた数だけ通路に落ちている", () => {
    const world = createWorld(3, 1, { role: "solo", localIds: [0] });
    const { rings } = world.config.money;
    expect(world.money).toHaveLength(rings.reduce((n, r) => n + r.count, 0));
    for (const money of world.money) {
      const ring = rings.find((r) => r.value === money.value);
      const depth = world.map.depths[tileAt(world.map, money)] ?? -1;
      expect(depth).toBeGreaterThanOrEqual(ring?.minDepth ?? Infinity);
      expect(depth).toBeLessThanOrEqual(ring?.maxDepth ?? 0);
    }
  });

  it("拾う・持ち帰る・死ぬ・横取りを繰り返しても、お金の合計が変わらない", () => {
    const world = createWorld(9, 4, { role: "solo", localIds: [0, 1, 2, 3] });
    const total = (): number =>
      [
        ...world.money.map((m) => m.value),
        ...world.players.map((p) => p.carried + p.banked),
      ].reduce((a, b) => a + b, 0);
    const before = total();
    const rng = createRng(2);
    const inputs = world.players.map(() => ({ moveX: 0, moveY: 0 }));
    let deaths = 0;
    while (world.phase.kind === "night" && world.phase.ticksLeft > 1) {
      for (const input of inputs) {
        if (rng.next() > 0.03) continue;
        input.moveX = rng.next() * 2 - 1;
        input.moveY = rng.next() * 2 - 1;
      }
      // 席に座ったままにならないよう、外へ出す
      for (const p of world.players) {
        if (p.status.kind === "seated") p.status = { kind: "outside" };
      }
      step(world, inputs);
      deaths += world.events.filter((e) => e.kind === "died").length;
      expect(total()).toBe(before);
    }
    expect(deaths).toBeGreaterThan(0);
  });
});
