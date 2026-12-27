import { explode, rekindle } from "./explosion";
import { lerp } from "./geometry";
import { canExplode, updateRecharge, waitTicks } from "./recharge";
import { advanceRoll, stopRolling } from "./roll";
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

function updateFire(world: World, player: Player, input: PlayerInput): void {
  const { bufferTicks } = world.config.assist;
  if (input.isFirePressed) {
    player.buffer = bufferTicks;
    if (waitTicks(player) > bufferTicks) {
      const { x, y } = player;
      world.events.push({ kind: "fizzled", x, y, playerId: player.id });
    }
  }
  if (player.buffer > 0 && canExplode(player)) explode(world, player);
  player.buffer = Math.max(0, player.buffer - 1);
}

function walk(world: World, player: Player, input: PlayerInput): void {
  const { canWalk, walkSpeed } = world.config.player;
  if (!canWalk || !input.isForward) return;
  player.x += Math.cos(player.angle) * walkSpeed;
  player.y += Math.sin(player.angle) * walkSpeed;
  clampToArena(world, player);
  pushOutOfPillars(world, player);
}

export function updatePlayer(
  world: World,
  player: Player,
  input: PlayerInput,
): void {
  updateTimers(world, player);
  // 火が消えている間も向きは選べる。起き上がった瞬間に、狙ったほうへ転がれるように
  updateAngle(world, player, input.turn);
  switch (player.mode) {
    case "down":
      return;
    case "lit":
      player.litTicks += 1;
      if (!advanceRoll(world, player, input)) rekindle(world, player);
      return;
    case "walking":
    case "rolling":
      updateFire(world, player, input);
  }
  if (player.mode === "walking") walk(world, player, input);
  else if (!advanceRoll(world, player, input)) stopRolling(world, player);
}
