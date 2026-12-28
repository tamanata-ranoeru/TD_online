import { defaultConfig, type SimConfig } from "./config";
import { touchEnemies, touchFriends, touchTower } from "./contacts";
import { updateEnemies } from "./enemies";
import { updatePlayer } from "./players";
import { createRng } from "./rng";
import type { Player, PlayerInput, World } from "./types";
import { planWave, updateWaves } from "./waves";

export const NO_INPUT: PlayerInput = {
  turn: 0,
  isFireHeld: false,
};

export function createPlayer(
  id: number,
  count: number,
  config: SimConfig,
): Player {
  // 中心を囲んで、外を向いて並ぶ
  const angle = (id / count) * Math.PI * 2 - Math.PI / 2;
  const x =
    config.arena.width / 2 + Math.cos(angle) * config.player.startDistance;
  const y =
    config.arena.height / 2 + Math.sin(angle) * config.player.startDistance;
  return {
    id,
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    walkVx: 0,
    walkVy: 0,
    radius: config.player.radius,
    mode: "walking",
    angle,
    prevAngle: angle,
    turning: 0,
    wasFireHeld: false,
    isHolding: false,
    buffer: 0,
    windup: 0,
    charges: config.explosion.maxCharges,
    gap: 0,
    recharge: 0,
    hitstop: 0,
    grace: 0,
    chain: null,
    helperId: null,
    blame: null,
    stats: {
      enemiesDowned: 0,
      friendsDowned: 0,
      revives: 0,
      downs: 0,
    },
  };
}

export function createWorld(
  seed: number,
  playerCount: number,
  config: SimConfig = defaultConfig(),
): World {
  const rng = createRng(seed);
  return {
    config,
    rng,
    tick: 0,
    outcome: "playing",
    players: Array.from({ length: playerCount }, (_, id) =>
      createPlayer(id, playerCount, config),
    ),
    enemies: [],
    tower: { hp: config.tower.maxHp, isAttacked: false },
    nextWave: planWave({ config, rng }, config.wave.firstTick),
    nextId: 0,
    events: [],
  };
}

/** 1 tick 進める。inputs は players と同じ並び */
export function step(world: World, inputs: readonly PlayerInput[]): void {
  world.events = [];
  if (world.outcome !== "playing") return;
  world.tick += 1;
  for (const body of [...world.players, ...world.enemies]) {
    body.prevX = body.x;
    body.prevY = body.y;
  }
  for (const player of world.players) player.prevAngle = player.angle;

  updateWaves(world);
  for (const player of world.players) {
    updatePlayer(world, player, inputs[player.id] ?? NO_INPUT);
  }
  updateEnemies(world);
  touchFriends(world);
  touchEnemies(world);
  touchTower(world);

  if (world.tower.hp === 0) {
    world.outcome = "lost";
    return;
  }
  // 火がついて飛ばされている人がいれば、まだ終わらない
  if (world.players.every(({ mode }) => mode === "down")) {
    // 最後の 1 人が倒されたところを見せてから終わる
    if (world.players.every(({ hitstop }) => hitstop === 0)) {
      world.outcome = "lost";
    }
  } else if (world.tick >= world.config.match.durationTicks) {
    world.outcome = "won";
  }
}
