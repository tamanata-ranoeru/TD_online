import { describe, expect, it } from "vitest";
import { worldHash } from "./hash";
import { place, playerOf, quietWorld, run } from "./test-helpers";
import type { World } from "./types";
import { createWorld, setRemotePosition, step } from "./world";

const solo = (): World => quietWorld(1);

describe("移動", () => {
  it("斜めに動いても、まっすぐのときと同じ速さになる", () => {
    const world = solo();
    const player = playerOf(world, 0);
    step(world, [{ moveX: 1, moveY: 1 }]);
    const moved = Math.hypot(player.x - player.prevX, player.y - player.prevY);
    expect(moved).toBeCloseTo(world.config.player.speed);
  });

  it("マップの外へ出ない", () => {
    const world = solo();
    for (let i = 0; i < 200; i++) step(world, [{ moveX: 1, moveY: 0 }]);
    expect(playerOf(world, 0).x).toBeCloseTo(995, 1);
  });

  it("壁を通り抜けず、斜めに押すと壁に沿って滑る", () => {
    const world = quietWorld(1, (config) => {
      const open = ".".repeat(20);
      const walled = `${".".repeat(12)}#${".".repeat(7)}`;
      config.map.layout = Array.from({ length: 20 }, (_, row) =>
        row >= 8 && row <= 14 ? walled : open,
      );
    });
    const player = playerOf(world, 0);
    for (let i = 0; i < 30; i++) step(world, [{ moveX: 1, moveY: 1 }]);
    expect(player.x).toBeCloseTo(595, 1);
    expect(player.y).toBeGreaterThan(600);
  });

  it("向きを渡すと、進む方向と別の向きを向ける(カメラを見たままの後ずさり)", () => {
    const world = solo();
    step(world, [{ moveX: 0, moveY: 1, facing: { x: 0, y: -1 } }]);
    expect(playerOf(world, 0)).toMatchObject({
      y: 505,
      facingY: -1,
      headingY: 1,
    });
  });

  it("体の向きを渡すと、止まったままでも後ずさりでも、その向きになる", () => {
    const world = solo();
    const heading = { x: 1, y: 0 };
    step(world, [{ moveX: 0, moveY: 0, heading }]);
    expect(playerOf(world, 0)).toMatchObject({ x: 500, headingX: 1 });
    step(world, [{ moveX: -1, moveY: 0, heading }]);
    expect(playerOf(world, 0)).toMatchObject({ x: 495, headingX: 1 });
  });
});

describe("ほかの画面のプレイヤー", () => {
  it("届いた位置は次の tick で反映し、補間のために前の位置を残す", () => {
    const world = createWorld(1, 2, { role: "client", localIds: [0] });
    const other = playerOf(world, 1);
    const before = other.x;
    setRemotePosition(world, 1, { x: 30, y: 40, facingX: 1, facingY: 0 });
    step(world, []);
    expect(other).toMatchObject({ x: 30, y: 40, prevX: before });
    // 次が届かなければ、その場で止まる
    step(world, []);
    expect(other).toMatchObject({ x: 30, prevX: 30 });
  });

  it("自分の位置は、届いたもので上書きしない", () => {
    const world = solo();
    const before = playerOf(world, 0).x;
    setRemotePosition(world, 0, { x: 30, y: 40, facingX: 1, facingY: 0 });
    step(world, []);
    expect(playerOf(world, 0).x).toBe(before);
  });
});

describe("夜明け", () => {
  it("巣穴の外の人のお金を没収してから、勝ち負けを決める", () => {
    const world = quietWorld(2, (config) => {
      config.night = { durationTicks: 5, target: 100 };
    });
    place(world, 0, 100, 100, 60);
    playerOf(world, 1).banked = 50;
    run(world, 5);
    expect(world.phase.kind).toBe("lost");
    expect(playerOf(world, 0)).toMatchObject({ carried: 0, banked: 0 });
    expect(world.events).toContainEqual({
      kind: "forfeited",
      playerId: 0,
      value: 60,
    });
  });

  it("持ち帰った額の合計が目標に届けば勝ち。目標に届いても夜明けまで続く", () => {
    const world = quietWorld(2, (config) => {
      config.night = { durationTicks: 5, target: 100 };
    });
    playerOf(world, 0).banked = 40;
    playerOf(world, 1).banked = 60;
    run(world, 4);
    expect(world.phase.kind).toBe("night");
    run(world, 1);
    expect(world.phase.kind).toBe("won");
  });
});

describe("再現", () => {
  it("本番の数値で、同じシード・同じ操作なら同じ結果になる", () => {
    const play = (seed: number): number => {
      const world = createWorld(seed, 3, { role: "solo", localIds: [0, 1, 2] });
      for (let i = 0; i < 2000; i++) {
        step(
          world,
          [0, 1, 2].map((id) => ({
            moveX: Math.sin(i / 50 + id * 2),
            moveY: Math.cos(i / 70 + id),
          })),
        );
      }
      return worldHash(world);
    };
    expect(play(5)).toBe(play(5));
    expect(play(5)).not.toBe(play(6));
  });
});
