import { describe, expect, it } from "vitest";
import { placeEnemy, press, testConfig } from "./test-helpers";
import type { Player, PlayerInput, World } from "./types";
import { createWorld, NO_INPUT, step } from "./world";

/** 2 人とも、この画面で操作する(1 台で 2 人遊ぶのと同じ) */
function twoPlayers(): { world: World; a: Player; b: Player } {
  const world = createWorld(testConfig(), 1, 2);
  const [a, b] = world.players;
  if (a === undefined || b === undefined) throw new Error("2 人いない");
  Object.assign(a, {
    x: 60,
    y: 60,
    prevX: 60,
    prevY: 60,
    facingX: 1,
    facingY: 0,
  });
  Object.assign(b, { x: 72, y: 60, prevX: 72, prevY: 60 });
  return { world, a, b };
}

function runBoth(
  world: World,
  ticks: number,
  a: PlayerInput,
  b: PlayerInput = NO_INPUT,
): void {
  for (let i = 0; i < ticks; i++) step(world, [a, b]);
}

describe("味方をつかむ・投げる", () => {
  it("近くの味方をつかむと、つかまれた味方は動けず、持っている人についていく", () => {
    const { world, a, b } = twoPlayers();
    runBoth(world, 1, press);
    expect(a.held).toEqual({ kind: "player", id: b.id });
    expect(b.carry.kind).toBe("held");
    runBoth(
      world,
      5,
      { moveX: 0, moveY: 1, isButtonDown: true },
      {
        moveX: 1,
        moveY: 0,
        isButtonDown: false,
      },
    );
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it("つかまれてしばらくは連打しても抜け出せず、その後は連打で抜け出せる", () => {
    const { world, a, b } = twoPlayers();
    runBoth(world, 1, press);
    // 抜け出せない時間(20 tick)の間の連打は数えない
    for (let i = 0; i < 6; i++) {
      runBoth(world, 1, press, press);
      runBoth(world, 1, press, NO_INPUT);
    }
    expect(b.carry.kind).toBe("held");
    runBoth(world, 10, press);
    for (let i = 0; i < 3; i++) {
      runBoth(world, 1, press, press);
      runBoth(world, 1, press, NO_INPUT);
    }
    expect(b.carry.kind).toBe("free");
    expect(a.held).toBeNull();
  });

  it("投げた味方は飛んでいって着地し、着地の衝撃で周りの敵にダメージを与える", () => {
    const { world, a, b } = twoPlayers();
    runBoth(world, 1, press);
    placeEnemy(world, "small", 165, 60);
    runBoth(world, 4, NO_INPUT);
    expect(b.carry.kind).toBe("flying");
    expect(a.held).toBeNull();
    runBoth(world, 10, NO_INPUT);
    expect(b.carry.kind).toBe("free");
    expect(b.x).toBeCloseTo(160);
    expect(world.enemies).toHaveLength(0);
  });

  it("予兆が出ている味方を投げると、投げた先で爆発する(人間爆弾)", () => {
    const { world, a, b } = twoPlayers();
    runBoth(world, 1, press);
    b.life = { kind: "telegraph", ticksLeft: 12 };
    const explosions: { x: number }[] = [];
    for (let i = 0; i < 13; i++) {
      runBoth(world, 1, NO_INPUT);
      for (const e of world.events)
        if (e.kind === "explosion") explosions.push(e);
    }
    const [explosion] = explosions;
    expect(b.life.kind).toBe("dead");
    expect(explosion).toBeDefined();
    expect(explosion?.x ?? 0).toBeGreaterThan(a.x + 50);
  });

  it("飛んできた味方に当たったら、2 人ともその場で止まって自爆の予兆に入る", () => {
    const world = createWorld(testConfig(), 1, 3);
    const [a, b, c] = world.players;
    if (a === undefined || b === undefined || c === undefined) return;
    Object.assign(a, { x: 60, y: 60, facingX: 1, facingY: 0 });
    Object.assign(b, { x: 72, y: 60 });
    // 投げる先の途中に立っている味方
    Object.assign(c, { x: 120, y: 60 });
    const tick = (input: PlayerInput) => {
      step(world, [input, NO_INPUT, NO_INPUT]);
    };
    tick(press);
    for (let i = 0; i < 12 && c.life.kind === "alive"; i++) tick(NO_INPUT);
    expect(c.life.kind).toBe("telegraph");
    expect(b.life.kind).toBe("telegraph");
    expect(b.carry.kind).toBe("free");
    expect(b.x).toBeCloseTo(c.x);
  });
});
