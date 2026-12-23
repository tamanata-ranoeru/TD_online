import { defaultConfig, type SimConfig } from "./config";
import type { Player, PlayerInput, World } from "./types";
import { NO_INPUT, createWorld, step } from "./world";

/**
 * テスト用の世界。数値は本番の値に頼らず、ここで決める(docs/TESTING.md)。
 * 舞台は 400×400 で、円の中心は (200, 200)
 */
export function testWorld(
  playerCount = 2,
  adjust: (config: SimConfig) => void = () => undefined,
  seed = 1,
): World {
  const config = defaultConfig();
  config.arena = {
    center: { x: 200, y: 200 },
    radius: { small: 20, medium: 50, large: 100 },
    choices: ["small", "medium", "large"],
    startRadius: 150,
    margin: 0,
    width: 400,
    height: 400,
  };
  config.player = { radius: 5, speed: 2, maxHp: 100, friction: 0.5 };
  config.round = {
    positioningTicks: 10,
    revealTicks: 2,
    shrinkStartTicks: 1000,
    shrinkSpeed: 1,
    minRadius: 5,
    combatMaxTicks: 2000,
    resultTicks: 2,
    choiceTicks: 3,
  };
  config.score = {
    winnerPoints: [0, 1, 1, 2, 3],
    loserPenalty: 1,
    winScore: 5,
    maxRounds: 10,
  };
  config.deck = {
    initial: ["sword", "spear", "flamethrower", "shamoji", "shamoji", "spear"],
    candidates: 3,
  };
  adjust(config);
  return createWorld(seed, playerCount, config);
}

/** 動かずに、何も押さない入力 */
export const idle = (player: Player): PlayerInput => ({
  ...NO_INPUT,
  attackCount: player.lastAttackCount,
});

/** 全員が何もしないで n tick 進める */
export function wait(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(world, world.players.map(idle));
}

export function playerOf(world: World, id: number): Player {
  const player = world.players[id];
  if (player === undefined)
    throw new Error(`プレイヤー ${String(id)} がいない`);
  return player;
}

/**
 * 指定した人を戦う人にして、戦闘を始めた状態にする。
 * 位置は中心からのずれ(dx, dy)で渡す
 */
export function startCombat(
  world: World,
  placements: { id: number; dx: number; dy: number }[],
  radius = 100,
): void {
  const { center } = world.config.arena;
  const fighterIds = new Set(placements.map((p) => p.id));
  for (const player of world.players) {
    player.role = fighterIds.has(player.id) ? "fighter" : "bystander";
    player.x = player.prevX = center.x + 1000;
    player.y = player.prevY = center.y;
  }
  for (const { id, dx, dy } of placements) {
    const player = playerOf(world, id);
    player.x = player.prevX = center.x + dx;
    player.y = player.prevY = center.y + dy;
  }
  world.phase = { kind: "combat", elapsed: 0, size: "large", radius };
}
