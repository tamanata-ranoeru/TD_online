import { explode, rekindle } from "./explosion";
import { angleTo } from "./geometry";
import { advanceRoll, stopRolling } from "./roll";
import type { Player, PlayerInput, World } from "./types";
import { clampToArena, pushOutOfPillars } from "./walls";

/** 斜めのうち片方だけを離した形か。右上から右、など */
const isPartOfDiagonal = (angle: number, input: PlayerInput): boolean => {
  const x = Math.round(Math.cos(angle));
  const y = Math.round(Math.sin(angle));
  if (x === 0 || y === 0) return false;
  return (input.x === x && input.y === 0) || (input.x === 0 && input.y === y);
};

function updateAngle(world: World, player: Player, input: PlayerInput): void {
  if (input.x === 0 && input.y === 0) {
    player.diagonalHold = 0;
    return;
  }
  if (isPartOfDiagonal(player.angle, input)) {
    player.diagonalHold += 1;
    if (player.diagonalHold <= world.config.assist.diagonalHoldTicks) return;
  }
  player.diagonalHold = 0;
  player.angle = angleTo(input);
}

function updateTimers(world: World, player: Player): void {
  player.grace = Math.max(0, player.grace - 1);
  if (player.recharge > 0) {
    player.recharge -= 1;
    if (player.recharge === 0 && player.mode !== "down") {
      const { x, y } = player;
      world.events.push({ kind: "ready", x, y, playerId: player.id });
    }
  }
  if (player.mode === "walking" && player.blame !== null) {
    player.blame.ticks -= 1;
    if (player.blame.ticks <= 0) player.blame = null;
  }
}

function updateFire(world: World, player: Player, input: PlayerInput): void {
  const { bufferTicks } = world.config.assist;
  if (input.isFirePressed) {
    player.buffer = bufferTicks;
    if (player.recharge > bufferTicks) {
      const { x, y } = player;
      world.events.push({ kind: "fizzled", x, y, playerId: player.id });
    }
  }
  if (player.buffer > 0 && player.recharge === 0) explode(world, player);
  player.buffer = Math.max(0, player.buffer - 1);
}

function walk(world: World, player: Player, input: PlayerInput): void {
  const length = Math.hypot(input.x, input.y);
  if (length === 0) return;
  const { walkSpeed } = world.config.player;
  player.x += (input.x / length) * walkSpeed;
  player.y += (input.y / length) * walkSpeed;
  clampToArena(world, player);
  pushOutOfPillars(world, player);
}

export function updatePlayer(
  world: World,
  player: Player,
  input: PlayerInput,
): void {
  updateTimers(world, player);
  // 火が消えている間も向きは選べる。起き上がった瞬間に、押しているほうへ転がれるように
  updateAngle(world, player, input);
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
