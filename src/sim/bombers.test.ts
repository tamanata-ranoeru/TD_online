import { expect, it } from "vitest";
import { DEBUG_STAGE } from "../data";
import { bomberInput, keepBombers, placeBomber, type Bomber } from "./bombers";
import { defaultConfig } from "./config";
import type { World } from "./types";
import { NO_INPUT, createWorld, step } from "./world";

const INTERVAL = DEBUG_STAGE.intervalTicks;

function debugWorld(): World {
  const config = defaultConfig();
  config.wave.firstTick = Infinity;
  config.match.durationTicks = Infinity;
  config.player.walkSpeed = 0;
  return createWorld(1, 1, config);
}

/** 爆発した tick を、置いた仲間ごとに集める */
function explosions(world: World, bombers: Bomber[], ticks: number): number[] {
  const at: number[] = [];
  for (let i = 0; i < ticks; i++) {
    step(
      world,
      world.players.map(({ id }) => {
        const bomber = bombers.find(({ playerId }) => playerId === id);
        return bomber === undefined ? NO_INPUT : bomberInput(world, bomber);
      }),
    );
    keepBombers(world, bombers);
    for (const event of world.events) {
      if (event.kind === "exploded" && event.playerId > 0) at.push(world.tick);
    }
  }
  return at;
}

it("同じ場所で、同じ間隔で爆発し続け、近くの人だけが飛ばされる", () => {
  const world = debugWorld();
  const bombers: Bomber[] = [];
  placeBomber(world, bombers, { x: 240, y: 60 });
  Object.assign(world.players[0] ?? {}, { x: 260, y: 60 });
  const at = explosions(world, bombers, INTERVAL * 3 + 30);
  expect(at).toHaveLength(3);
  expect((at[1] ?? 0) - (at[0] ?? 0)).toBe(INTERVAL);
  expect((at[2] ?? 0) - (at[1] ?? 0)).toBe(INTERVAL);
  expect(world.players[1]).toMatchObject({ x: 240, y: 60, mode: "walking" });
  expect(world.players[0]?.x).toBeGreaterThan(300);
});

it("爆風を受けても飛ばされず、次の爆発も抜けない", () => {
  const world = debugWorld();
  const bombers: Bomber[] = [];
  placeBomber(world, bombers, { x: 240, y: 60 });
  explosions(world, bombers, INTERVAL / 2);
  // 後から置いた仲間の爆風が、先に置いた仲間に届く
  placeBomber(world, bombers, { x: 260, y: 60 });
  expect(explosions(world, bombers, INTERVAL * 2)).toHaveLength(3);
  expect(world.players[1]).toMatchObject({ x: 240, y: 60 });
});

it("3 人まで増え、その後は、いちばん前に置いた人が移る", () => {
  const world = debugWorld();
  const bombers: Bomber[] = [];
  for (const x of [50, 100, 150, 200])
    placeBomber(world, bombers, { x, y: 60 });
  expect(world.players).toHaveLength(4);
  expect(world.players[1]?.x).toBe(200);
  expect(world.players[2]?.x).toBe(100);
});
