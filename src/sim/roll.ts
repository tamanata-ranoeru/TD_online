import type { Player, PlayerInput, World } from "./types";
import { bounceOffWalls } from "./walls";

export const speedOf = (player: Player): number =>
  Math.hypot(player.vx, player.vy);

export function setVelocity(
  player: Player,
  angle: number,
  speed: number,
): void {
  player.vx = Math.cos(angle) * speed;
  player.vy = Math.sin(angle) * speed;
}

/** 仲間に転がされる。爆風でも、体当たりでも同じ */
export function pushPlayer(world: World, player: Player, byId: number): void {
  player.mode = "rolling";
  player.blame = { id: byId, ticks: world.config.player.blameTicks };
}

export function stopRolling(world: World, player: Player): void {
  player.mode = "walking";
  player.vx = 0;
  player.vy = 0;
  player.grace = Math.max(player.grace, world.config.player.graceTicks);
}

/** 回るキーを押している間、転がる道筋も少しずつ曲がる */
function steer(world: World, player: Player, input: PlayerInput): void {
  if (input.turn === 0) return;
  const heading = Math.atan2(player.vy, player.vx);
  const { steerSpeed } = world.config.roll;
  setVelocity(player, heading + input.turn * steerSpeed, speedOf(player));
}

/** 転がりを 1 tick 進める。止まる速さまで落ちたら false */
export function advanceRoll(
  world: World,
  player: Player,
  input: PlayerInput,
): boolean {
  if (player.mode === "rolling") steer(world, player, input);
  player.x += player.vx;
  player.y += player.vy;
  const { keepPerTick, stopSpeed } = world.config.roll;
  player.vx *= keepPerTick;
  player.vy *= keepPerTick;
  if (bounceOffWalls(world, player)) {
    world.events.push({ kind: "bounced", x: player.x, y: player.y });
  }
  return speedOf(player) >= stopSpeed;
}
