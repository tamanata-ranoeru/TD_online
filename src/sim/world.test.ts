import { describe, expect, it } from "vitest";
import { MAP, PLAYER } from "../data";
import { worldHash } from "./hash";
import type { Player, World } from "./types";
import { createWorld, setRemotePosition, step } from "./world";

const solo = (): World => createWorld(1, 1, { role: "solo", localIds: [0] });

function playerOf(world: World, id: number): Player {
  const player = world.players[id];
  if (player === undefined) throw new Error("プレイヤーがいない");
  return player;
}

describe("移動", () => {
  it("斜めに動いても、まっすぐのときと同じ速さになる", () => {
    const world = solo();
    const player = playerOf(world, 0);
    step(world, [{ moveX: 1, moveY: 1 }]);
    const moved = Math.hypot(player.x - player.prevX, player.y - player.prevY);
    expect(moved).toBeCloseTo(PLAYER.speed);
  });

  it("マップの外へ出ない", () => {
    const world = solo();
    const ticks = Math.ceil(MAP.width / PLAYER.speed);
    for (let i = 0; i < ticks; i++) step(world, [{ moveX: 1, moveY: 0 }]);
    expect(playerOf(world, 0).x).toBe(MAP.width - PLAYER.radius);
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

describe("再現", () => {
  it("同じシード・同じ操作なら同じ結果になる", () => {
    const run = (): number => {
      const world = solo();
      for (let i = 0; i < 200; i++) {
        step(world, [{ moveX: Math.sin(i), moveY: Math.cos(i / 7) }]);
      }
      return worldHash(world);
    };
    expect(run()).toBe(run());
  });
});
