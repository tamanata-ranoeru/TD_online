import { defaultConfig, type SimConfig } from "./config";
import type { Collector, Player, World } from "./types";
import { createWorld, step } from "./world";

/** 壁・お金・敵のない静かな世界。テストに要るものだけを足して使う */
export function quietWorld(
  playerCount = 2,
  adjust: (config: SimConfig) => void = () => undefined,
): World {
  const config = defaultConfig();
  // 1000×1000 の広場。巣穴は真ん中の (500, 500)
  config.map = {
    ...config.map,
    tileSize: 50,
    nestRadius: 30,
    layout: Array.from({ length: 20 }, () => ".".repeat(20)),
  };
  config.lamp = { ...config.lamp, count: 0, nestRadius: 60 };
  config.player = { radius: 5, speed: 5, respawnTicks: 10 };
  config.night = { durationTicks: 1000, target: 100 };
  config.money = { ...config.money, rings: [] };
  config.shell = { radius: 30, flightTicks: 5, cooldownTicks: 20 };
  config.fakeMoney = { ...config.fakeMoney, count: 0 };
  config.collector = {
    ...config.collector,
    radius: 9,
    chaseSpeed: 2,
    chaseSpeedPerMoney: 0.01,
    maxChaseSpeed: 6,
    restTicks: 10,
    appearTicks: [],
    returnTicks: 30,
  };
  adjust(config);
  const localIds = Array.from({ length: playerCount }, (_, id) => id);
  return createWorld(1, playerCount, { role: "solo", localIds, config });
}

export function playerOf(world: World, id: number): Player {
  const player = world.players[id];
  if (player === undefined) throw new Error("プレイヤーがいない");
  return player;
}

export function place(
  world: World,
  id: number,
  x: number,
  y: number,
  carried = 0,
): Player {
  return Object.assign(playerOf(world, id), { x, y, carried });
}

export function addCollector(world: World, x: number, y: number): Collector {
  const collector: Collector = {
    kind: "collector",
    id: world.nextId++,
    x,
    y,
    prevX: x,
    prevY: y,
    targetId: null,
    restLeft: 0,
    wanderTo: { x: 900, y: 900 },
  };
  world.enemies.push(collector);
  return collector;
}

export function addFakeMoney(world: World, x: number, y: number): void {
  const id = world.nextId++;
  world.enemies.push({ kind: "fakeMoney", id, x, y, prevX: x, prevY: y });
}

export function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(world, []);
}

export const seatedIds = (world: World): number[] =>
  world.players.filter((p) => p.status.kind === "seated").map((p) => p.id);
