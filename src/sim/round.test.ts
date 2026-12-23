import { describe, expect, it } from "vitest";
import { distance } from "./geometry";
import { chooseWeapon, circleRadius } from "./round";
import { idle, playerOf, startCombat, testWorld, wait } from "./test-helpers";
import type { PlayerInput, World } from "./types";
import { step } from "./world";

/** 位置取りの時間切れまで進める。その前に全員を置き直す */
function endPositioning(
  world: World,
  offsets: { dx: number; dy: number }[],
): void {
  const { center } = world.config.arena;
  offsets.forEach(({ dx, dy }, id) => {
    const player = playerOf(world, id);
    player.x = player.prevX = center.x + dx;
    player.y = player.prevY = center.y + dy;
  });
  const phase = world.phase;
  if (phase.kind !== "positioning") throw new Error("位置取りではない");
  wait(world, phase.ticksLeft);
}

describe("ラウンドの始まり", () => {
  it("全員に武器が配られ、体力が満タンで、位置取りから始まる", () => {
    const world = testWorld(3);
    expect(world.round).toBe(1);
    expect(world.phase.kind).toBe("positioning");
    for (const player of world.players) {
      expect(world.config.deck.initial).toContain(player.weapon);
      expect(player.hp).toBe(world.config.player.maxHp);
    }
  });
});

describe("円の発表", () => {
  it("小の円の中にいた人は、どの円が選ばれても戦う", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const world = testWorld(2, () => undefined, seed);
      endPositioning(world, [
        { dx: 0, dy: 0 },
        { dx: 300, dy: 0 },
      ]);
      expect(playerOf(world, 0).role).toBe("fighter");
      expect(playerOf(world, 1).role).toBe("bystander");
    }
  });

  it("選ばれた円の中にいた人だけが戦う", () => {
    const world = testWorld(2);
    endPositioning(world, [
      { dx: 40, dy: 0 },
      { dx: 0, dy: 0 },
    ]);
    const phase = world.phase;
    if (phase.kind !== "reveal") throw new Error("発表ではない");
    const isInside = 40 <= circleRadius(world, phase.size);
    expect(playerOf(world, 0).role).toBe(isInside ? "fighter" : "bystander");
  });

  it("選ばれうる円の中からだけ選ばれる", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const world = testWorld(
        2,
        (config) => {
          config.arena.choices = ["large"];
        },
        seed,
      );
      endPositioning(world, [
        { dx: 90, dy: 0 },
        { dx: 0, dy: 0 },
      ]);
      expect(world.phase).toMatchObject({ kind: "reveal", size: "large" });
      expect(playerOf(world, 0).role).toBe("fighter");
    }
  });

  it("円の中が 1 人だけなら、その人の不戦勝になり、得点表どおりに点が入る", () => {
    const world = testWorld(2);
    endPositioning(world, [
      { dx: 0, dy: 0 },
      { dx: 300, dy: 0 },
    ]);
    wait(world, world.config.round.revealTicks);
    expect(world.phase).toMatchObject({ kind: "result", winnerId: 0 });
    expect(playerOf(world, 0).score).toBe(1);
    expect(playerOf(world, 1).score).toBe(0);
  });

  it("円の中に誰もいなければ、勝者なしで点は動かない", () => {
    const world = testWorld(2);
    endPositioning(world, [
      { dx: 300, dy: 0 },
      { dx: -300, dy: 0 },
    ]);
    wait(world, world.config.round.revealTicks);
    expect(world.phase).toMatchObject({ kind: "result", winnerId: null });
    expect(world.players.map((p) => p.score)).toEqual([0, 0]);
  });
});

describe("戦闘の決着と得点", () => {
  it("3 人の戦闘で最後に残った人は +2、負けた人は各 -1、逃げた人は 0", () => {
    const world = testWorld(4);
    startCombat(world, [
      { id: 0, dx: 0, dy: 0 },
      { id: 1, dx: 50, dy: 0 },
      { id: 2, dx: -50, dy: 0 },
    ]);
    playerOf(world, 1).hp = 0;
    playerOf(world, 2).hp = 0;
    wait(world, 1);
    expect(world.phase).toMatchObject({ kind: "result", winnerId: 0 });
    expect(world.players.map((p) => p.score)).toEqual([2, -1, -1, 0]);
  });

  it("戦闘中は円の縁のフェンスで止まり、外へは出られない(負けにもならない)", () => {
    const world = testWorld(3);
    startCombat(
      world,
      [
        { id: 0, dx: 0, dy: 0 },
        { id: 1, dx: 30, dy: 0 },
        { id: 2, dx: -30, dy: 0 },
      ],
      40,
    );
    const runner = playerOf(world, 1);
    runner.vx = 50;
    const inputs = (): PlayerInput[] =>
      world.players.map((p) =>
        p.id === 1 ? { ...idle(p), moveX: 1 } : idle(p),
      );
    for (let i = 0; i < 30; i++) step(world, inputs());
    const { center } = world.config.arena;
    const limit = 40 - world.config.player.radius;
    expect(distance(runner, center)).toBeCloseTo(limit);
    expect(runner.out).toBeNull();
    expect(world.phase.kind).toBe("combat");
  });

  it("縮んだフェンスは、戦う人を内側へ押す", () => {
    const world = testWorld(2, (config) => {
      config.round.shrinkStartTicks = 0;
      config.round.shrinkSpeed = 10;
      config.round.minRadius = 30;
    });
    startCombat(world, [
      { id: 0, dx: -80, dy: 0 },
      { id: 1, dx: 80, dy: 0 },
    ]);
    wait(world, 20);
    const { center } = world.config.arena;
    const limit = 30 - world.config.player.radius;
    for (const player of world.players) {
      expect(distance(player, center)).toBeLessThanOrEqual(limit + 1e-9);
      expect(player.out).toBeNull();
    }
  });

  it("円は決まった時間を過ぎると縮み、最小より小さくならない", () => {
    const world = testWorld(2, (config) => {
      config.round.shrinkStartTicks = 2;
      config.round.shrinkSpeed = 10;
      config.round.minRadius = 30;
    });
    startCombat(world, [
      { id: 0, dx: 0, dy: 0 },
      { id: 1, dx: 10, dy: 0 },
    ]);
    wait(world, 20);
    const phase = world.phase;
    if (phase.kind !== "combat") throw new Error("戦闘ではない");
    expect(phase.radius).toBe(30);
  });
});

describe("武器の追加と優勝", () => {
  it("勝者が選んだ武器が山札に加わり、次のラウンドへ進む", () => {
    const world = testWorld(2);
    startCombat(world, [{ id: 0, dx: 0, dy: 0 }]);
    wait(world, 1 + world.config.round.resultTicks);
    const phase = world.phase;
    if (phase.kind !== "choice") throw new Error("選ぶ番ではない");
    const before = world.deck.length;
    const picked = phase.candidates[1];
    chooseWeapon(world, 1, 1);
    expect(world.deck).toHaveLength(before);
    chooseWeapon(world, 0, 1);
    expect(world.deck).toHaveLength(before + 1);
    expect(world.deck.at(-1)).toBe(picked);
    expect(world.round).toBe(2);
    expect(world.phase.kind).toBe("positioning");
  });

  it("選ばずに時間が過ぎたら、1 つ目の候補が加わる", () => {
    const world = testWorld(2);
    startCombat(world, [{ id: 0, dx: 0, dy: 0 }]);
    wait(world, 1 + world.config.round.resultTicks);
    const phase = world.phase;
    if (phase.kind !== "choice") throw new Error("選ぶ番ではない");
    const first = phase.candidates[0];
    wait(world, world.config.round.choiceTicks);
    expect(world.deck.at(-1)).toBe(first);
  });

  it("優勝の点数に届いた人が出たら、試合が終わる", () => {
    const world = testWorld(2);
    playerOf(world, 0).score = world.config.score.winScore - 1;
    startCombat(world, [{ id: 0, dx: 0, dy: 0 }]);
    wait(world, 1 + world.config.round.resultTicks);
    chooseWeapon(world, 0, 0);
    expect(world.phase).toMatchObject({ kind: "matchOver", championIds: [0] });
  });
});
