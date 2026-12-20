import { describe, expect, it } from "vitest";
import { isInNest } from "./players";
import { runCommand } from "./seat";
import {
  addCollector,
  place,
  playerOf,
  quietWorld,
  run,
  seatedIds,
} from "./test-helpers";

const fire = { kind: "fire", x: 200, y: 200 } as const;

describe("司令席", () => {
  it("巣穴の中にいて、席が空いているときだけ座れる", () => {
    const world = quietWorld();
    place(world, 0, 100, 100);
    expect(runCommand(world, 0, { kind: "sit" })).toBe(false);
    expect(runCommand(world, 1, { kind: "sit" })).toBe(true);
    place(world, 0, 500, 500);
    expect(runCommand(world, 0, { kind: "sit" })).toBe(false);
    expect(seatedIds(world)).toEqual([1]);
    expect(runCommand(world, 1, { kind: "leave" })).toBe(true);
    expect(runCommand(world, 0, { kind: "sit" })).toBe(true);
  });

  it("復活を待つ間は、座っている人はそのまま砲撃できる", () => {
    const world = quietWorld();
    runCommand(world, 1, { kind: "sit" });
    place(world, 0, 100, 100);
    addCollector(world, 100, 100);
    run(world, 10);
    expect(playerOf(world, 0).status.kind).toBe("dead");
    expect(seatedIds(world)).toEqual([1]);
    expect(runCommand(world, 1, fire)).toBe(true);
  });

  it("待ち時間が終わると、死んだ人が席に座り、座っていた人は巣穴の外へ出る", () => {
    const world = quietWorld();
    runCommand(world, 1, { kind: "sit" });
    place(world, 0, 100, 100);
    addCollector(world, 100, 100);
    run(world, 11);
    expect(seatedIds(world)).toEqual([0]);
    expect(playerOf(world, 1).status.kind).toBe("outside");
    expect(isInNest(world, playerOf(world, 1))).toBe(false);
  });

  it("同時に死んだら死んだ順に復活し、後の人が席に残る", () => {
    const world = quietWorld(3);
    for (const id of [0, 1]) place(world, id, 100, 100);
    addCollector(world, 100, 100);
    run(world, 11);
    expect(seatedIds(world)).toEqual([1]);
    expect(playerOf(world, 0).status.kind).toBe("outside");
  });
});

describe("砲撃", () => {
  it("席にいない人は撃てない。撃った後はしばらく撃てない", () => {
    const world = quietWorld();
    expect(runCommand(world, 0, fire)).toBe(false);
    runCommand(world, 0, { kind: "sit" });
    expect(runCommand(world, 0, fire)).toBe(true);
    run(world, 19);
    expect(runCommand(world, 0, fire)).toBe(false);
    run(world, 1);
    expect(runCommand(world, 0, fire)).toBe(true);
  });

  it("巣穴の中には撃てない", () => {
    const world = quietWorld();
    runCommand(world, 0, { kind: "sit" });
    expect(runCommand(world, 0, { kind: "fire", x: 500, y: 500 })).toBe(false);
  });

  it("決まった時間の後に着弾し、味方は死に、敵は追い払われて後で戻る", () => {
    const world = quietWorld();
    runCommand(world, 0, { kind: "sit" });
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
    const world = quietWorld();
    runCommand(world, 0, { kind: "sit" });
    place(world, 1, 525, 500);
    runCommand(world, 0, { kind: "fire", x: 535, y: 500 });
    run(world, 5);
    expect(playerOf(world, 1).status.kind).toBe("outside");
  });
});
