import { describe, expect, it } from "vitest";
import { distance } from "./geometry";
import {
  addCollector,
  addFakeMoney,
  place,
  playerOf,
  quietWorld,
  run,
} from "./test-helpers";
import { tileCenter } from "./map";
import { createWorld } from "./world";

describe("取り立て屋", () => {
  it("一番お金を持っている人を追う", () => {
    const world = quietWorld();
    place(world, 0, 100, 300, 10);
    const rich = place(world, 1, 500, 300, 90);
    const enemy = addCollector(world, 300, 300);
    run(world, 5);
    expect(enemy.targetId).toBe(rich.id);
    expect(enemy.x).toBeGreaterThan(300);
  });

  it("相手の持っている額が多いほど速く、上限がある", () => {
    const moved = (carried: number): number => {
      const world = quietWorld(1);
      place(world, 0, 900, 100, carried);
      const enemy = addCollector(world, 100, 100);
      run(world, 1);
      return distance(enemy, { x: 100, y: 100 });
    };
    expect(moved(100)).toBeCloseTo(3);
    expect(moved(200)).toBeCloseTo(4);
    expect(moved(10_000)).toBeCloseTo(6);
  });

  it("相手が持ち帰ると、しばらく止まる", () => {
    const world = quietWorld();
    place(world, 0, 500, 300, 50);
    const enemy = addCollector(world, 500, 200);
    run(world, 1);
    place(world, 0, 500, 500, 50);
    place(world, 1, 100, 100, 20);
    run(world, 1);
    const { x, y } = enemy;
    run(world, 9);
    expect(enemy).toMatchObject({ x, y });
    run(world, 2);
    expect(enemy.targetId).toBe(1);
  });

  it("巣穴には入らない", () => {
    const world = quietWorld(1);
    // 巣穴の向こう側の人を追わせる
    place(world, 0, 500, 900, 500);
    const enemy = addCollector(world, 500, 400);
    for (let i = 0; i < 60; i++) {
      run(world, 1);
      expect(distance(enemy, world.map.nest)).toBeGreaterThan(38);
    }
    // 回り込んで反対側へ出る
    expect(enemy.y).toBeGreaterThan(500);
  });
});

describe("ニセ金袋", () => {
  it("触ると死に、ニセ金袋は消えて、後で別の場所に現れる", () => {
    const world = quietWorld(1, (config) => {
      config.fakeMoney.returnTicks = 5;
    });
    place(world, 0, 200, 200, 40);
    addFakeMoney(world, 200, 200);
    run(world, 1);
    expect(playerOf(world, 0).status.kind).toBe("dead");
    expect(world.enemies).toEqual([]);
    run(world, 5);
    expect(world.enemies.map((e) => e.kind)).toEqual(["fakeMoney"]);
  });
});

describe("本番の迷路", () => {
  it("取り立て屋は道をたどって、持っている人に必ず追いつく", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const world = createWorld(seed, 1, { role: "solo", localIds: [0] });
      world.enemies = [];
      world.arrivals = [];
      const deepest = world.map.depths.indexOf(Math.max(...world.map.depths));
      const spot = tileCenter(world.map, deepest);
      place(world, 0, spot.x, spot.y, 100);
      const { nest } = world.map;
      addCollector(world, nest.x + nest.radius + 15, nest.y);
      let ticks = 0;
      while (playerOf(world, 0).status.kind === "outside" && ticks < 1500) {
        run(world, 1);
        ticks += 1;
      }
      expect(playerOf(world, 0).status.kind).toBe("dead");
    }
  });
});
