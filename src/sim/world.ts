import {
  advanceFlights,
  clampToArena,
  downPlayer,
  isStanding,
  resolveLandings,
} from "./body";
import { rollBomb, updateBombs } from "./bombs";
import { defaultConfig, type SimConfig } from "./config";
import { updateEnemies } from "./enemies";
import { distance, isTouching } from "./geometry";
import { createRng } from "./rng";
import type { Player, PlayerInput, World } from "./types";
import { planWave, updateWaves } from "./waves";

export const NO_INPUT: PlayerInput = { isMoving: false, isFirePressed: false };

function createPlayer(id: number, count: number, config: SimConfig): Player {
  // 中心を囲んで、外を向いて並ぶ
  const angle = (id / count) * Math.PI * 2 - Math.PI / 2;
  const x =
    config.arena.width / 2 + Math.cos(angle) * config.player.startDistance;
  const y =
    config.arena.height / 2 + Math.sin(angle) * config.player.startDistance;
  return {
    kind: "player",
    id,
    x,
    y,
    prevX: x,
    prevY: y,
    radius: config.player.radius,
    flight: null,
    isDown: false,
    angle,
    cooldown: 0,
    grace: 0,
    stats: { enemiesDowned: 0, friendsDowned: 0, revives: 0, downs: 0 },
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
    bombs: [],
    nextWave: planWave({ config, rng }, config.wave.firstTick),
    returningEnemies: 0,
    nextId: 0,
    events: [],
  };
}

/** 止まっている間は右へ回り続け、ボタンを押している間は向いているほうへ進む */
function updatePlayer(world: World, player: Player, input: PlayerInput): void {
  player.cooldown = Math.max(0, player.cooldown - 1);
  player.grace = Math.max(0, player.grace - 1);
  if (!isStanding(player)) return;
  const { speed, turnSpeed } = world.config.player;
  if (input.isMoving) {
    player.x += Math.cos(player.angle) * speed;
    player.y += Math.sin(player.angle) * speed;
  } else {
    player.angle += turnSpeed;
  }
  clampToArena(world, player, player.radius);
  if (input.isFirePressed && player.cooldown === 0) rollBomb(world, player);
}

function touchEnemies(world: World): void {
  const walkers = world.enemies.filter(isStanding);
  for (const player of world.players) {
    if (!isStanding(player)) continue;
    if (walkers.some((enemy) => isTouching(player, enemy))) {
      downPlayer(world, player, { kind: "enemy" });
    }
  }
}

function reviveFriends(world: World): void {
  const { reviveDistance, graceTicks } = world.config.player;
  const helpers = world.players.filter(isStanding);
  for (const player of world.players) {
    if (!player.isDown || player.flight !== null) continue;
    const helper = helpers.find(
      (other) => distance(other, player) <= reviveDistance,
    );
    if (helper === undefined) continue;
    player.isDown = false;
    player.grace = graceTicks;
    helper.stats.revives += 1;
    world.events.push({
      kind: "revived",
      x: player.x,
      y: player.y,
      playerId: player.id,
      byId: helper.id,
    });
  }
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

  updateWaves(world);
  const landed = advanceFlights([...world.players, ...world.enemies]);
  resolveLandings(world, landed);
  world.enemies = world.enemies.filter((enemy) => !enemy.isDown);
  for (const player of world.players) {
    updatePlayer(world, player, inputs[player.id] ?? NO_INPUT);
  }
  updateEnemies(world);
  // 助けに来た人が同じ tick に倒れても、蘇生は間に合ったことにする
  reviveFriends(world);
  touchEnemies(world);
  updateBombs(world);

  if (world.players.every((player) => player.isDown)) world.outcome = "lost";
  else if (world.tick >= world.config.match.durationTicks)
    world.outcome = "won";
}
