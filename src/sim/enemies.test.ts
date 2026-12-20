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
import { canSee } from "./vision";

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
      return enemy.x - 100;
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
      expect(distance(enemy, world.config.map.nest)).toBeGreaterThan(38);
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

describe("視界", () => {
  it("向いている扇形と、すぐ周りと、巣穴だけが見える", () => {
    const world = quietWorld(1, (config) => {
      config.vision = { range: 100, halfAngle: Math.PI / 4, nearRadius: 20 };
    });
    const viewer = place(world, 0, 200, 200);
    Object.assign(viewer, { facingX: 1, facingY: 0 });
    expect(canSee(world, viewer, { x: 290, y: 200 })).toBe(true);
    expect(canSee(world, viewer, { x: 310, y: 200 })).toBe(false);
    expect(canSee(world, viewer, { x: 200, y: 250 })).toBe(false);
    expect(canSee(world, viewer, { x: 150, y: 200 })).toBe(false);
    expect(canSee(world, viewer, { x: 185, y: 200 })).toBe(true);
    expect(canSee(world, viewer, { x: 500, y: 500 })).toBe(true);
  });
});
