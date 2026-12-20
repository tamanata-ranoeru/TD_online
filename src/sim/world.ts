import { defaultConfig, type SimConfig } from "./config";
import { scheduleEnemies, updateEnemies } from "./enemies";
import { placeMoney } from "./money";
import {
  bankMoney,
  isInNest,
  isLocal,
  movePlayer,
  pickMoney,
  respawnPlayers,
  totalBanked,
} from "./players";
import { createRng } from "./rng";
import { updateSeat } from "./seat";
import type { Player, PlayerInput, PlayerPosition, Role, World } from "./types";

export type WorldOptions = {
  role: Role;
  /** この画面で操作するプレイヤーの番号 */
  localIds: number[];
  config?: SimConfig;
};

export const NO_INPUT: PlayerInput = { moveX: 0, moveY: 0 };

/** 始まるときの、プレイヤーどうしの間隔(半径の何倍か) */
const START_SPACING = 3;

export function createWorld(
  seed: number,
  playerCount: number,
  options: WorldOptions,
): World {
  const config = options.config ?? defaultConfig();
  const world: World = {
    config,
    role: options.role,
    localIds: options.localIds,
    rng: createRng(seed),
    tick: 0,
    phase: { kind: "night", ticksLeft: config.night.durationTicks },
    players: Array.from({ length: playerCount }, (_, id) =>
      createPlayer(config, id, playerCount),
    ),
    remotePositions: new Map(),
    money: [],
    enemies: [],
    arrivals: [],
    shells: [],
    shellCooldown: 0,
    marks: [],
    nextId: 1,
    nextDeathOrder: 0,
    events: [],
  };
  placeMoney(world);
  scheduleEnemies(world);
  return world;
}

/** 巣穴の中に、横に並べて置く */
function createPlayer(
  config: SimConfig,
  id: number,
  playerCount: number,
): Player {
  const spacing = config.player.radius * START_SPACING;
  const x = config.map.nest.x + (id - (playerCount - 1) / 2) * spacing;
  const y = config.map.nest.y;
  return {
    id,
    x,
    y,
    prevX: x,
    prevY: y,
    facingX: 0,
    facingY: -1,
    prevFacingX: 0,
    prevFacingY: -1,
    status: { kind: "outside" },
    carried: 0,
    banked: 0,
  };
}

/** ほかの画面のプレイヤーの位置。本人が決めたものなので、確かめずに受け入れる */
export function setRemotePosition(
  world: World,
  playerId: number,
  position: PlayerPosition,
): void {
  if (isLocal(world, playerId)) return;
  world.remotePositions.set(playerId, position);
}

/** 世界を 1 tick 進める。inputs はプレイヤーの番号順 */
export function step(world: World, inputs: readonly PlayerInput[]): void {
  world.events = [];
  rememberPrevious(world);
  if (world.phase.kind !== "night") return;
  world.tick += 1;
  for (const player of world.players) {
    if (isLocal(world, player.id)) {
      movePlayer(world, player, inputs[player.id] ?? NO_INPUT);
    } else {
      // 前の位置を覚えてから動かす。届いた瞬間に動かすと、描画の補間が効かない
      Object.assign(player, world.remotePositions.get(player.id));
    }
  }
  world.remotePositions.clear();
  // ここから先はホストが決めること。参加者への配り方は試作の段階 2 で作る
  if (world.role === "client") return;

  respawnPlayers(world);
  pickMoney(world);
  bankMoney(world);
  updateEnemies(world);
  updateSeat(world);
  world.phase.ticksLeft -= 1;
  if (world.phase.ticksLeft <= 0) endNight(world);
}

function rememberPrevious(world: World): void {
  for (const body of [...world.players, ...world.enemies]) {
    body.prevX = body.x;
    body.prevY = body.y;
  }
  for (const player of world.players) {
    player.prevFacingX = player.facingX;
    player.prevFacingY = player.facingY;
  }
}

/** 夜明け。巣穴の外の人のお金を没収してから、目標額に届いたかを決める */
function endNight(world: World): void {
  for (const player of world.players) {
    if (player.carried === 0 || isInNest(world, player)) continue;
    const value = player.carried;
    player.carried = 0;
    world.events.push({ kind: "forfeited", playerId: player.id, value });
  }
  const isWon = totalBanked(world) >= world.config.night.target;
  world.phase = { kind: isWon ? "won" : "lost" };
}
