import { advanceWindup, endFlight, startWindup } from "./explosion";
import { lerp } from "./geometry";
import { canExplode, updateRecharge, waitTicks } from "./recharge";
import { advanceRoll, faceFlight } from "./roll";
import type { Player, PlayerInput, World } from "./types";
import { clampToArena, pushOutOfPillars } from "./walls";

function updateAngle(world: World, player: Player, turn: number): void {
  if (turn === 0) {
    player.turning = 0;
    return;
  }
  const { turnSpeed, turnStartRatio, turnRampTicks } = world.config.player;
  // 反対へ切り返したら、また遅い速さから回り始める
  const held = Math.sign(player.turning) === turn ? player.turning : 0;
  const ramp = Math.min(1, Math.abs(held) / turnRampTicks);
  player.angle += turn * turnSpeed * lerp(turnStartRatio, 1, ramp);
  player.turning = held + turn;
}

function updateTimers(world: World, player: Player): void {
  player.grace = Math.max(0, player.grace - 1);
  updateRecharge(world, player);
  if (player.mode === "walking" && player.blame !== null) {
    player.blame.ticks -= 1;
    if (player.blame.ticks <= 0) player.blame = null;
  }
}

/** ボタンを押したら構え、構えたまま離したら true。押している途中で構えが解けたら、押し直すまで構えない */
function updateHold(player: Player, isFireHeld: boolean): boolean {
  if (isFireHeld && !player.wasFireHeld) player.isHolding = true;
  player.wasFireHeld = isFireHeld;
  const isReleased = player.isHolding && !isFireHeld;
  if (isReleased) player.isHolding = false;
  return isReleased;
}

function updateFire(world: World, player: Player, isReleased: boolean): void {
  const { bufferTicks } = world.config.assist;
  if (isReleased) {
    player.buffer = bufferTicks;
    if (waitTicks(player) > bufferTicks) {
      const { x, y } = player;
      world.events.push({ kind: "fizzled", x, y, playerId: player.id });
    }
  }
  if (player.windup > 0) {
    advanceWindup(world, player);
  } else if (player.buffer > 0 && canExplode(player)) {
    startWindup(world, player);
  }
  player.buffer = Math.max(0, player.buffer - 1);
}

/** 転がっていない間は、いつも向いているほうへ進む。構えている間は、それまで進んでいたほうへ滑りながら止まる */
function walk(world: World, player: Player): void {
  const { walkSpeed, walkStartTicks, brakeKeep } = world.config.player;
  if (player.isHolding) {
    player.walkVx *= brakeKeep;
    player.walkVy *= brakeKeep;
  } else {
    const now = Math.hypot(player.walkVx, player.walkVy);
    const speed = Math.min(walkSpeed, now + walkSpeed / walkStartTicks);
    player.walkVx = Math.cos(player.angle) * speed;
    player.walkVy = Math.sin(player.angle) * speed;
  }
  player.x += player.walkVx;
  player.y += player.walkVy;
  clampToArena(world, player);
  pushOutOfPillars(world, player);
}

export function updatePlayer(
  world: World,
  player: Player,
  input: PlayerInput,
): void {
  updateTimers(world, player);
  // 仲間に飛ばされている間、体は飛ぶ方向を向く。回るキーは、道筋を曲げる
  if (player.mode !== "lit") updateAngle(world, player, input.turn);
  const isReleased = updateHold(player, input.isFireHeld);
  // 固まっている間も、向きは選べ、回数は溜まる
  if (player.hitstop > 0) {
    player.hitstop -= 1;
    return;
  }
  switch (player.mode) {
    case "down":
      return;
    case "lit":
      // 飛ばされる前に離していた分は、そのまま爆発する
      if (player.windup > 0) advanceWindup(world, player);
      if (!advanceRoll(world, player, input)) endFlight(world, player);
      else faceFlight(player);
      return;
    case "walking":
    case "rolling":
      updateFire(world, player, isReleased);
  }
  if (player.mode === "walking") walk(world, player);
  else if (!advanceRoll(world, player, input)) endFlight(world, player);
}
