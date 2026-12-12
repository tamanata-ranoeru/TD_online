import type { EnemyKind } from "../data";
import { defaultConfig, type SimConfig } from "./config";
import { spawnEnemy } from "./enemies";
import type { Enemy, PlayerInput, World } from "./types";
import { createWorld, step } from "./world";

/** テスト用の数値。本番の data の値には頼らない(docs/TESTING.md) */
export function testConfig(): SimConfig {
  const base = defaultConfig();
  return {
    ...base,
    field: { width: 400, height: 300 },
    player: {
      radius: 5,
      speed: 4,
      grabRange: 16,
      carryHeight: 8,
      throwDistance: 100,
      windupTicks: 3,
      telegraphTicks: 10,
      selfDestructRadius: 20,
      selfDestructDamage: 3,
      respawnTicks: 60,
      invincibleTicks: 40,
    },
    throwing: {
      flightTicks: 10,
      arcHeight: 30,
      enemyLandingDamage: 2,
      enemyLandingRadius: 15,
      playerLandingDamage: 2,
      playerLandingRadius: 15,
    },
    bomb: { radius: 4, fuseTicks: 20, explosionRadius: 30, explosionDamage: 4 },
    rack: {
      slots: 2,
      refillTicks: 20,
      slotOffsets: [
        { x: -10, y: 20 },
        { x: 10, y: 20 },
      ],
    },
    enemies: {
      small: {
        hp: 2,
        speed: 1,
        radius: 5,
        money: 1,
        baseDamage: 1,
        canBeGrabbed: true,
      },
      big: {
        hp: 10,
        speed: 0.5,
        radius: 9,
        money: 5,
        baseDamage: 5,
        canBeGrabbed: false,
      },
    },
    hpMultiplierByPlayers: [1, 1],
    groupIntervalMultiplierByPlayers: [1, 1],
    // 敵が自動では出てこないウェーブ。敵はテストの中で置く
    waves: [quietWave(1000), quietWave(1000)],
    base: { hp: 10, radius: 10 },
    shop: {
      durationTicks: 50,
      candidates: 3,
      rerollCost: 2,
      minRespawnRatio: 0.3,
    },
  };
}

export function quietWave(durationTicks: number): SimConfig["waves"][number] {
  return {
    durationTicks,
    sides: ["top"],
    groupIntervalTicks: durationTicks,
    smallPerGroup: 0,
    bigPerGroup: 0,
    groupSpread: 0,
    quietTicksAtEnd: 0,
  };
}

export function testWorld(config: SimConfig = testConfig()): World {
  return createWorld(config, 1, 1);
}

export function player0(world: World): World["players"][number] {
  const player = world.players[0];
  if (player === undefined) throw new Error("プレイヤーがいない");
  return player;
}

export function placeEnemy(
  world: World,
  kind: EnemyKind,
  x: number,
  y: number,
): Enemy {
  spawnEnemy(world, { tick: 0, kind, x, y });
  const enemy = world.enemies.at(-1);
  if (enemy === undefined) throw new Error("敵を置けなかった");
  return enemy;
}

export const idle: PlayerInput = { moveX: 0, moveY: 0, isButtonDown: false };
export const press: PlayerInput = { moveX: 0, moveY: 0, isButtonDown: true };

/** 同じ操作で n tick 進める */
export function run(world: World, ticks: number, input = idle): void {
  for (let i = 0; i < ticks; i++) step(world, [input]);
}
