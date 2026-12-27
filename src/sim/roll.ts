import { angleBetween, angleTo } from "./geometry";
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
  // 転がされた後は、自分の入力で向きを選び直させない
  player.lateAim = 0;
  player.blame = { id: byId, ticks: world.config.player.blameTicks };
}

export function stopRolling(world: World, player: Player): void {
  player.mode = "walking";
  player.vx = 0;
  player.vy = 0;
  player.lateAim = 0;
  player.grace = Math.max(player.grace, world.config.player.graceTicks);
}

/** 押している方向へ、少しずつ曲がる */
function steer(world: World, player: Player, input: PlayerInput): void {
  if (input.x === 0 && input.y === 0) return;
  const heading = Math.atan2(player.vy, player.vx);
  const turn = angleBetween(heading, angleTo(input));
  const { steerSpeed } = world.config.roll;
  const limited = Math.max(-steerSpeed, Math.min(steerSpeed, turn));
  setVelocity(player, heading + limited, speedOf(player));
}

/** 転がりを 1 tick 進める。止まる速さまで落ちたら false */
export function advanceRoll(
  world: World,
  player: Player,
  input: PlayerInput,
): boolean {
  if (player.lateAim > 0) {
    player.lateAim -= 1;
    setVelocity(player, player.angle, speedOf(player));
  } else if (player.mode === "rolling") {
    steer(world, player, input);
  }
  player.x += player.vx;
  player.y += player.vy;
  const { keepPerTick, stopSpeed } = world.config.roll;
  player.vx *= keepPerTick;
  player.vy *= keepPerTick;
  if (bounceOffWalls(world, player)) {
    player.lateAim = 0;
    world.events.push({ kind: "bounced", x: player.x, y: player.y });
  }
  return speedOf(player) >= stopSpeed;
}
