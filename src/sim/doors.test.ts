import { describe, expect, it } from "vitest";
import { defaultConfig } from "./config";
import { createMap } from "./map";
import { createRng } from "./rng";
import { runCommand } from "./seat";
import { addCollector, place, quietWorld, run } from "./test-helpers";
import type { Door, World } from "./types";
import { canSee } from "./vision";
import { step } from "./world";

/** 2 段目が東西の一本道で、扉が 3 つある。0 番が司令 */
function corridorWorld(): World {
  return quietWorld(
    2,
    (config) => {
      const wall = "#".repeat(20);
      const open = ".".repeat(20);
      config.map.layout = Array.from({ length: 20 }, (_, row) =>
        row === 1 || row > 3 ? open : wall,
      );
      config.map.layout = config.map.layout.map((line, row) =>
        row === 2 || row === 3 ? `.${"#".repeat(19)}` : line,
      );
      config.door = {
        ...config.door,
        count: 3,
        spacing: 150,
        closedTicks: 50,
        strengthTicks: 10,
        repairTicks: 20,
      };
    },
    0,
  );
}

const doorOf = (world: World, index: number): Door => {
  const door = world.doors[index];
  if (door === undefined) throw new Error("扉がない");
  return door;
};
const toggle = (world: World, door: Door): boolean =>
  runCommand(world, 0, { kind: "door", tile: door.tile });
const kinds = (world: World): string[] => world.doors.map((d) => d.state.kind);

describe("扉", () => {
  it("本番の迷路では、巣穴と明かりを避けて、まっすぐな通路に置かれる", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const map = createMap(defaultConfig(), createRng(seed));
      expect(map.doorways.length).toBeGreaterThanOrEqual(15);
      for (const { tile, isEastWest } of map.doorways) {
        const side = isEastWest ? map.cols : 1;
        const ahead = isEastWest ? 1 : map.cols;
        expect([map.walls[tile - side], map.walls[tile + side]]).toEqual([
          true,
          true,
        ]);
        expect([map.walls[tile - ahead], map.walls[tile + ahead]]).toEqual([
          false,
          false,
        ]);
      }
    }
  });

  it("閉まっている間は、体も視線も通さない。開けられるのは司令だけ", () => {
    const world = corridorWorld();
    const door = doorOf(world, 0);
    const player = place(world, 1, door.x - 40, door.y);
    const beyond = { x: door.x + 40, y: door.y };
    Object.assign(player, { facingX: 1, facingY: 0 });
    expect(canSee(world, player, beyond)).toBe(true);
    expect(runCommand(world, 1, { kind: "door", tile: door.tile })).toBe(false);
    expect(toggle(world, door)).toBe(true);
    expect(canSee(world, player, beyond)).toBe(false);
    const push = { moveX: 1, moveY: 0 };
    for (let i = 0; i < 20; i++) step(world, [{ moveX: 0, moveY: 0 }, push]);
    expect(player.x).toBeCloseTo(door.x - 30, 1);
    expect(toggle(world, door)).toBe(true);
    for (let i = 0; i < 20; i++) step(world, [{ moveX: 0, moveY: 0 }, push]);
    expect(player.x).toBeGreaterThan(door.x);
  });

  it("人がいるマスは閉められない", () => {
    const world = corridorWorld();
    const door = doorOf(world, 0);
    place(world, 1, door.x + 27, door.y);
    expect(toggle(world, door)).toBe(false);
    place(world, 1, door.x + 31, door.y);
    expect(toggle(world, door)).toBe(true);
  });

  it("3 枚目を閉めると最初の 1 枚が開き、閉めた扉は時間がたつと開く", () => {
    const world = corridorWorld();
    expect(world.doors).toHaveLength(3);
    for (const door of world.doors) toggle(world, door);
    expect(kinds(world)).toEqual(["open", "closed", "closed"]);
    run(world, 50);
    expect(kinds(world)).toEqual(["open", "open", "open"]);
    expect(world.map.closedTiles.size).toBe(0);
  });

  it("取り立て屋は扉を叩いて破り、破られた扉はしばらく閉められない", () => {
    const world = corridorWorld();
    const door = doorOf(world, 0);
    place(world, 1, door.x + 60, door.y, 100);
    const enemy = addCollector(world, door.x - 35, door.y);
    toggle(world, door);
    run(world, 9);
    expect(enemy.x).toBeLessThan(door.x - 25);
    expect(door.state.kind).toBe("closed");
    run(world, 2);
    expect(door.state.kind).toBe("broken");
    expect(toggle(world, door)).toBe(false);
    run(world, 5);
    expect(enemy.x).toBeGreaterThan(door.x - 30);
  });
});
