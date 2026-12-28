import { clamp, directionTo, distance } from "./geometry";
import type { Body, Player, Point, World } from "./types";

/** 壁の内側に収める */
export function clampToArena(world: World, body: Body): void {
  const { width, height, wall } = world.config.arena;
  const min = wall + body.radius;
  body.x = clamp(body.x, min, width - min);
  body.y = clamp(body.y, min, height - min);
}

/** 通れない丸いもの。柱と、守るタワー */
const obstaclesOf = (world: World): (Point & { radius: number })[] => [
  ...world.config.arena.pillars,
  world.config.tower,
];

/** 柱やタワーにめり込んだ分を押し出す */
export function pushOutOfPillars(world: World, body: Body): void {
  for (const pillar of obstaclesOf(world)) {
    const overlap = pillar.radius + body.radius - distance(pillar, body);
    if (overlap <= 0) continue;
    const out = directionTo(pillar, body, { x: 1, y: 0 });
    body.x += out.x * overlap;
    body.y += out.y * overlap;
  }
}

/** 壁・柱・タワーで跳ね返す。跳ね返ったら true */
export function bounceOffWalls(world: World, body: Player): boolean {
  const { width, height, wall } = world.config.arena;
  const { wallKeep } = world.config.roll;
  const min = wall + body.radius;
  let hasBounced = false;
  if ((body.x < min && body.vx < 0) || (body.x > width - min && body.vx > 0)) {
    body.vx = -body.vx;
    hasBounced = true;
  }
  if ((body.y < min && body.vy < 0) || (body.y > height - min && body.vy > 0)) {
    body.vy = -body.vy;
    hasBounced = true;
  }
  for (const pillar of obstaclesOf(world)) {
    if (distance(pillar, body) >= pillar.radius + body.radius) continue;
    const out = directionTo(pillar, body, { x: 1, y: 0 });
    const inward = body.vx * out.x + body.vy * out.y;
    if (inward >= 0) continue;
    body.vx -= 2 * inward * out.x;
    body.vy -= 2 * inward * out.y;
    hasBounced = true;
  }
  clampToArena(world, body);
  pushOutOfPillars(world, body);
  if (hasBounced) {
    body.vx *= wallKeep;
    body.vy *= wallKeep;
  }
  return hasBounced;
}
