import { angleBetween, clamp } from "./geometry";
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

/** 体を、飛んでいる方向へ向ける。何周も回って見えないよう、近いほうへ回す */
export function faceFlight(player: Player): void {
  if (speedOf(player) === 0) return;
  const heading = Math.atan2(player.vy, player.vx);
  player.angle += angleBetween(player.angle, heading);
}

/** 仲間に転がされる。爆風でも、体当たりでも同じ。火がついていれば、ついたまま */
export function pushPlayer(world: World, player: Player, byId: number): void {
  if (player.mode !== "lit") player.mode = "rolling";
  player.blame = { id: byId, ticks: world.config.player.blameTicks };
}

export function stopRolling(world: World, player: Player): void {
  player.mode = "walking";
  // 残った勢いから歩きやブレーキへつなぐ
  player.walkVx = player.vx;
  player.walkVy = player.vy;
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

/** 飛ばされてから止まるまでの進み具合(0〜1)。ぶつかって遅くなると、その分進む */
export function flightProgress(world: World, player: Player): number {
  const { startSpeed, stopSpeed } = world.config.roll;
  const left =
    Math.log(speedOf(player) / stopSpeed) / Math.log(startSpeed / stopSpeed);
  return clamp(1 - left, 0, 1);
}

/** 転がりを 1 tick 進める。止まる速さまで落ちたら false */
export function advanceRoll(
  world: World,
  player: Player,
  input: PlayerInput,
): boolean {
  steer(world, player, input);
  player.x += player.vx;
  player.y += player.vy;
  const { keepPerTick, brakeKeep, stopSpeed } = world.config.roll;
  // 仲間に飛ばされている間は、ブレーキが効かない。飛ばした人の狙いどおりに飛ぶ
  const isBraking = player.isHolding && player.mode === "rolling";
  const keep = isBraking ? keepPerTick * brakeKeep : keepPerTick;
  player.vx *= keep;
  player.vy *= keep;
  if (bounceOffWalls(world, player)) {
    world.events.push({ kind: "bounced", x: player.x, y: player.y });
  }
  return speedOf(player) >= stopSpeed;
}
