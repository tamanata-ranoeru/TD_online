import { describe, expect, it } from "vitest";
import { earnedBy, isInNest } from "./players";
import { runCommand } from "./seat";
import { addCollector, place, playerOf, quietWorld, run } from "./test-helpers";
import type { World } from "./types";

const fire = { kind: "fire", x: 200, y: 200 } as const;
/** 0 番が司令 */
const commanded = (): World => quietWorld(2, undefined, 0);

describe("司令", () => {
  it("夜の間ずっと席にいて、動けず、敵にも当たらない", () => {
    const world = commanded();
    addCollector(world, 500, 440);
    run(world, 50);
    expect(playerOf(world, 0).status.kind).toBe("seated");
  });

  it("仲間が持ち帰った額の 2 割が稼ぎになり、仲間の分は減らない", () => {
    const world = commanded();
    playerOf(world, 1).banked = 105;
    expect(earnedBy(world, playerOf(world, 0))).toBe(21);
    expect(earnedBy(world, playerOf(world, 1))).toBe(105);
  });

  it("死んだ人は、待ち時間の後に巣穴で復活し、席は動かない", () => {
    const world = commanded();
    const player = place(world, 1, 100, 100);
    addCollector(world, 100, 100);
    run(world, 10);
    expect(player.status.kind).toBe("dead");
    run(world, 1);
    expect(player.status.kind).toBe("outside");
    expect(isInNest(world, player)).toBe(true);
    expect(playerOf(world, 0).status.kind).toBe("seated");
  });
});

describe("砲撃", () => {
  it("席にいない人は撃てない。撃った後はしばらく撃てない", () => {
    const world = commanded();
    expect(runCommand(world, 1, fire)).toBe(false);
    expect(runCommand(world, 0, fire)).toBe(true);
    run(world, 19);
    expect(runCommand(world, 0, fire)).toBe(false);
    run(world, 1);
    expect(runCommand(world, 0, fire)).toBe(true);
  });

  it("巣穴の中には撃てない", () => {
    const world = commanded();
    expect(runCommand(world, 0, { kind: "fire", x: 500, y: 500 })).toBe(false);
  });

  it("決まった時間の後に着弾し、味方は死に、敵は追い払われて後で戻る", () => {
    const world = commanded();
    place(world, 1, 200, 220);
    const enemy = addCollector(world, 180, 180);
    enemy.restLeft = 100;
    runCommand(world, 0, fire);
    run(world, 4);
    expect(playerOf(world, 1).status.kind).toBe("outside");
    run(world, 1);
    expect(world.events).toContainEqual(
      expect.objectContaining({
        kind: "died",
        playerId: 1,
        cause: { kind: "shell", shooterId: 0 },
      }),
    );
    expect(world.enemies).toEqual([]);
    run(world, 30);
    expect(world.enemies).toHaveLength(1);
  });

  it("巣穴の中にいる人には、近くに着弾しても当たらない", () => {
    const world = commanded();
    place(world, 1, 525, 500);
    runCommand(world, 0, { kind: "fire", x: 535, y: 500 });
    run(world, 5);
    expect(playerOf(world, 1).status.kind).toBe("outside");
  });
});
