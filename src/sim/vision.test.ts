import { describe, expect, it } from "vitest";
import { castRay } from "./geometry";
import { addCollector, place, playerOf, quietWorld } from "./test-helpers";
import type { World } from "./types";
import { canSee, canSeeFromSeat, heartbeatLevel } from "./vision";

/** 横 300〜350 に縦の壁。プレイヤー 0 は (200, 200) で右を見ている */
function walledWorld(): World {
  const world = quietWorld(2, (config) => {
    config.vision = {
      range: 100,
      litRange: 400,
      halfAngle: Math.PI / 4,
      nearRadius: 20,
      seatRadius: 60,
    };
    config.map.layout = Array.from(
      { length: 20 },
      () => `${".".repeat(6)}#${".".repeat(13)}`,
    );
  });
  Object.assign(place(world, 0, 200, 200), { facingX: 1, facingY: 0 });
  playerOf(world, 1).status = { kind: "seated" };
  return world;
}

const lamp = (world: World, x: number, y: number): void => {
  world.map.lamps = [...world.map.lamps, { x, y, radius: 40 }];
};

describe("外の人の視界", () => {
  it("暗い所では、見ている扇形の近くと、すぐ周りだけが見える", () => {
    const world = walledWorld();
    const viewer = playerOf(world, 0);
    expect(canSee(world, viewer, { x: 290, y: 200 })).toBe(true);
    expect(canSee(world, viewer, { x: 200, y: 250 })).toBe(false);
    expect(canSee(world, viewer, { x: 185, y: 200 })).toBe(true);
    viewer.facingX = -1;
    expect(canSee(world, viewer, { x: 90, y: 200 })).toBe(false);
  });

  it("明かりに照らされた所は、遠くからでも見える", () => {
    const world = walledWorld();
    const viewer = playerOf(world, 0);
    viewer.facingX = -1;
    lamp(world, 60, 200);
    expect(canSee(world, viewer, { x: 60, y: 200 })).toBe(true);
  });

  it("壁の向こうは、近くても照らされていても見えない", () => {
    const world = walledWorld();
    const viewer = place(world, 0, 290, 200);
    lamp(world, 370, 200);
    expect(canSee(world, viewer, { x: 360, y: 200 })).toBe(false);
  });
});

describe("司令席の視界", () => {
  it("明かりの下と、外の人の周りと、外の人が見ている所だけが見える", () => {
    const world = walledWorld();
    lamp(world, 700, 700);
    expect(canSeeFromSeat(world, { x: 700, y: 720 })).toBe(true);
    expect(canSeeFromSeat(world, { x: 250, y: 200 })).toBe(true);
    expect(canSeeFromSeat(world, { x: 100, y: 800 })).toBe(false);
    // 仲間の背中側は、近くだけ見える
    expect(canSeeFromSeat(world, { x: 150, y: 200 })).toBe(true);
    expect(canSeeFromSeat(world, { x: 130, y: 200 })).toBe(false);
    playerOf(world, 0).status = { kind: "dead", ticksLeft: 5 };
    expect(canSeeFromSeat(world, { x: 250, y: 200 })).toBe(false);
  });
});

describe("心音", () => {
  it("取り立て屋が近いほど強く、壁越しでも聞こえる", () => {
    const world = walledWorld();
    const viewer = playerOf(world, 0);
    expect(heartbeatLevel(world, viewer)).toBe(0);
    const enemy = addCollector(world, 400, 200);
    const far = heartbeatLevel(world, viewer);
    enemy.x = 360;
    expect(far).toBeGreaterThan(0);
    expect(heartbeatLevel(world, viewer)).toBeGreaterThan(far);
  });
});

describe("壁までの距離", () => {
  it("まっすぐでも斜めでも、最初の壁まで測る", () => {
    const { map } = walledWorld();
    const from = { x: 200, y: 200 };
    expect(castRay(map, from, { x: 1, y: 0 }, 1000)).toBeCloseTo(100);
    const d = Math.SQRT1_2;
    expect(castRay(map, from, { x: d, y: d }, 1000)).toBeCloseTo(141.42);
    expect(castRay(map, from, { x: 0, y: 1 }, 50)).toBe(50);
  });
});
