import { defaultConfig, type SimConfig } from "./config";
import { canAct, updateAttack, resolveHits } from "./combat";
import { separate } from "./geometry";
import { createRng } from "./rng";
import {
  afterResult,
  beginCombat,
  chooseCircle,
  chooseWeapon,
  keepFightersInside,
  startRound,
  updateCombat,
} from "./round";
import type { Player, PlayerInput, World } from "./types";

export const NO_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  isAttackHeld: false,
  attackCount: 0,
};

export function createWorld(
  seed: number,
  playerCount: number,
  config: SimConfig = defaultConfig(),
): World {
  const world: World = {
    config,
    rng: createRng(seed),
    tick: 0,
    round: 0,
    deck: [...config.deck.initial],
    players: Array.from({ length: playerCount }, (_, id) => createPlayer(id)),
    phase: { kind: "positioning", ticksLeft: 0 },
    events: [],
  };
  startRound(world);
  return world;
}

function createPlayer(id: number): Player {
  return {
    id,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    facingX: 0,
    facingY: 1,
    weapon: "shamoji",
    hp: 0,
    role: "undecided",
    out: null,
    score: 0,
    lastAttackCount: 0,
    attack: null,
    cooldown: 0,
  };
}

/** 入力で歩き、押された勢いで流され、舞台の端で止まる */
function movePlayer(world: World, player: Player, input: PlayerInput): void {
  const { speed, friction } = world.config.player;
  const length = Math.hypot(input.moveX, input.moveY);
  const scale = length > 1 ? 1 / length : 1;
  const moveX = input.moveX * scale;
  const moveY = input.moveY * scale;
  if (length > 0) {
    player.facingX = input.moveX / length;
    player.facingY = input.moveY / length;
  }
  player.x += moveX * speed + player.vx;
  player.y += moveY * speed + player.vy;
  player.vx *= friction;
  player.vy *= friction;
  const { margin, width, height } = world.config.arena;
  player.x = Math.min(width - margin, Math.max(margin, player.x));
  player.y = Math.min(height - margin, Math.max(margin, player.y));
}

/** 1 tick 進める。inputs の添字はプレイヤーの番号 */
export function step(world: World, inputs: readonly PlayerInput[]): void {
  world.tick++;
  world.events = [];
  for (const player of world.players) {
    player.prevX = player.x;
    player.prevY = player.y;
  }
  const phase = world.phase;
  switch (phase.kind) {
    case "positioning":
    case "combat":
      act(world, inputs);
      if (phase.kind === "positioning") {
        if (--phase.ticksLeft <= 0) chooseCircle(world);
      } else {
        updateCombat(world);
      }
      return;
    case "reveal":
      if (--phase.ticksLeft <= 0) beginCombat(world, phase.size);
      return;
    case "result":
      if (--phase.ticksLeft <= 0) afterResult(world, phase.winnerId);
      return;
    case "choice":
      if (--phase.ticksLeft <= 0) chooseWeapon(world, phase.winnerId, 0);
      return;
    case "matchOver":
      return;
  }
}

/** 動ける人を動かし、攻撃を出し、当たりを決め、重なった体を押し離す */
function act(world: World, inputs: readonly PlayerInput[]): void {
  const active = world.players.filter((player) => canAct(world, player));
  for (const player of active) {
    const input = inputs[player.id] ?? NO_INPUT;
    movePlayer(world, player, input);
    updateAttack(world, player, input);
  }
  resolveHits(world);
  const { radius } = world.config.player;
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a !== undefined && b !== undefined) separate(a, b, radius);
    }
  }
  keepFightersInside(world);
}
