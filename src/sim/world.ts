import type { UpgradeKind } from "../data";
import type { SimConfig } from "./config";
import { moveEnemies, spawnDueEnemies } from "./enemies";
import {
  refillRack,
  tickFuses,
  updateChain,
  updateKnockback,
} from "./explosions";
import {
  applyInput,
  hitPlayersWithEnemies,
  pickCoins,
  respawnPoint,
  updateLives,
} from "./players";
import { createRng } from "./rng";
import { createTerrain } from "./terrain";
import { RACK_BOMB_ID_START } from "./throwing";
import { broadcast, isAuthority } from "./authority";
import {
  attachHeld,
  hitPlayersWithFlyingObjects,
  updateFlights,
} from "./throwing";
import type { Body, Player, PlayerInput, Role, World } from "./types";
import { endWave, startWave, updateShop } from "./waves";

export type WorldOptions = {
  role: Role;
  /** この画面で操作する機体の番号 */
  localIds: number[];
};

/**
 * 試合を作り、最初のウェーブを始める。
 * 何も渡さなければ 1 人用(全員をこの画面で操作する)
 */
export function createWorld(
  config: SimConfig,
  seed: number,
  playerCount: number,
  options?: WorldOptions,
): World {
  const byPlayers = (table: readonly number[]): number =>
    table[Math.min(playerCount, table.length - 1)] ?? 1;
  const terrain = createTerrain(config.stage, config.base.radius);
  const world: World = {
    config,
    role: options?.role ?? "solo",
    localIds:
      options?.localIds ?? Array.from({ length: playerCount }, (_, id) => id),
    outbox: [],
    seed,
    rng: createRng(seed),
    tick: 0,
    phase: { kind: "wave", index: 0, ticksLeft: 0 },
    waveTick: 0,
    spawns: [],
    terrain,
    chain: { count: 0, ticksLeft: 0 },
    enemyHpMultiplier: byPlayers(config.hpMultiplierByPlayers),
    groupIntervalMultiplier: byPlayers(config.groupIntervalMultiplierByPlayers),
    base: {
      x: terrain.width / 2,
      y: terrain.height / 2,
      hp: config.base.hp,
    },
    rack: Array.from({ length: config.rack.slots }, () => ({
      isFilled: true,
      refillLeft: 0,
    })),
    players: [],
    enemies: [],
    bombs: [],
    coins: [],
    nextId: RACK_BOMB_ID_START,
    events: [],
  };
  for (let id = 0; id < playerCount; id++) {
    world.players.push(createPlayer(id));
  }
  for (const player of world.players) {
    const at = respawnPoint(world, player);
    Object.assign(player, { x: at.x, y: at.y, prevX: at.x, prevY: at.y });
  }
  startWave(world, 0);
  return world;
}

function createPlayer(id: number): Player {
  const levels: Record<UpgradeKind, number> = {
    moveSpeed: 0,
    throwDistance: 0,
    landingImpact: 0,
    bombPower: 0,
    selfDestructPower: 0,
    respawnTime: 0,
    baseRepair: 0,
  };
  return {
    id,
    x: 0,
    y: 0,
    z: 0,
    prevX: 0,
    prevY: 0,
    prevZ: 0,
    vx: 0,
    vy: 0,
    facingX: 0,
    facingY: -1,
    wasButtonDown: false,
    carry: { kind: "free" },
    life: { kind: "alive" },
    windupLeft: 0,
    invincibleLeft: 0,
    held: null,
    isGrabPending: false,
    throwWhenGrabbed: false,
    escapeLockLeft: 0,
    escapePresses: 0,
    money: 0,
    levels,
    candidates: [],
    isReady: false,
  };
}

function rememberPrevious(body: Body): void {
  body.prevX = body.x;
  body.prevY = body.y;
  body.prevZ = body.z;
}

/**
 * 世界を 1 tick 進める。inputs はプレイヤーの番号順。
 * 起きたことは world.events に入る(次の step で消える)
 */
export function step(world: World, inputs: readonly PlayerInput[]): void {
  world.events = [];
  // 試合が止まっている間(強化の時間・勝ち負けの後)も前の位置をそろえる。
  // そろえないと、描画の補間が最後の 1 tick 分を行ったり来たりして、ガクガク見える
  [...world.players, ...world.enemies, ...world.bombs].forEach(
    rememberPrevious,
  );
  const { phase } = world;
  if (phase.kind === "won" || phase.kind === "lost") return;
  world.tick += 1;
  if (phase.kind === "shop") {
    updateShop(world);
    return;
  }

  world.waveTick += 1;
  const hpBefore = world.base.hp;
  spawnDueEnemies(world);

  world.players.forEach((player, index) => {
    applyInput(world, player, inputs[index] ?? NO_INPUT);
  });
  updateFlights(world);
  attachHeld(world);
  updateKnockback(world);
  moveEnemies(world);
  updateChain(world);
  tickFuses(world);
  refillRack(world);
  updateLives(world);
  hitPlayersWithEnemies(world);
  hitPlayersWithFlyingObjects(world);
  pickCoins(world);

  // ここから先はホストが決めること。参加者は届いたもので進める
  phase.ticksLeft = Math.max(0, phase.ticksLeft - 1);
  if (!isAuthority(world)) return;
  shareHostDecisions(world, hpBefore);
  if (world.base.hp <= 0) {
    world.phase = { kind: "lost" };
    broadcast(world, { kind: "result", isWon: false });
    return;
  }
  if (phase.ticksLeft <= 0) endWave(world, phase.index);
}

/** ホストの画面で倒れた敵(ずれを直すため)と、拠点の体力を配る */
function shareHostDecisions(world: World, hpBefore: number): void {
  const killed = world.events.flatMap((e) =>
    e.kind === "enemyKilled" ? [e.id] : [],
  );
  if (killed.length > 0) broadcast(world, { kind: "killed", ids: killed });
  if (world.base.hp !== hpBefore) {
    broadcast(world, { kind: "baseHp", hp: world.base.hp });
  }
}

export const NO_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  isButtonDown: false,
};
