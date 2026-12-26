import { isStanding, launch } from "./body";
import { distance } from "./geometry";
import type { Bomb, Player, World } from "./types";

export function rollBomb(world: World, owner: Player): void {
  const { speed, cooldownTicks } = world.config.bomb;
  owner.cooldown = cooldownTicks;
  world.bombs.push({
    id: world.nextId++,
    x: owner.x,
    y: owner.y,
    prevX: owner.x,
    prevY: owner.y,
    vx: Math.cos(owner.angle) * speed,
    vy: Math.sin(owner.angle) * speed,
    ownerId: owner.id,
    hasLeftOwner: false,
  });
}

/** 壁では爆発せず、跳ね返る */
function bounce(world: World, bomb: Bomb): void {
  const { width, height, wall } = world.config.arena;
  const min = wall + world.config.bomb.radius;
  const maxX = width - min;
  const maxY = height - min;
  const { x, y } = bomb;
  if (x < min || x > maxX) {
    bomb.x = x < min ? min * 2 - x : maxX * 2 - x;
    bomb.vx = -bomb.vx;
  }
  if (y < min || y > maxY) {
    bomb.y = y < min ? min * 2 - y : maxY * 2 - y;
    bomb.vy = -bomb.vy;
  }
  if (bomb.x !== x || bomb.y !== y) {
    world.events.push({ kind: "bounced", x: bomb.x, y: bomb.y });
  }
}

function hitsSomeone(world: World, bomb: Bomb): boolean {
  const { radius } = world.config.bomb;
  const owner = world.players[bomb.ownerId];
  if (
    !bomb.hasLeftOwner &&
    (owner === undefined || distance(bomb, owner) > radius + owner.radius)
  ) {
    bomb.hasLeftOwner = true;
  }
  return [...world.players, ...world.enemies].some(
    (body) =>
      isStanding(body) &&
      distance(bomb, body) <= radius + body.radius &&
      (body !== owner || bomb.hasLeftOwner),
  );
}

/** 敵も味方も、倒れている味方も、飛んでいるものも、同じように吹き飛ばす */
function explode(world: World, bomb: Bomb): void {
  world.events.push({
    kind: "exploded",
    x: bomb.x,
    y: bomb.y,
    ownerId: bomb.ownerId,
  });
  const { speed } = world.config.bomb;
  const heading = { x: bomb.vx / speed, y: bomb.vy / speed };
  for (const body of [...world.players, ...world.enemies]) {
    if (distance(bomb, body) > world.config.blast.radius + body.radius)
      continue;
    launch(world, body, bomb, heading, bomb.ownerId);
  }
}

export function updateBombs(world: World): void {
  const exploded = new Set<Bomb>();
  for (const bomb of world.bombs) {
    bomb.prevX = bomb.x;
    bomb.prevY = bomb.y;
    bomb.x += bomb.vx;
    bomb.y += bomb.vy;
    bounce(world, bomb);
    if (!hitsSomeone(world, bomb)) continue;
    explode(world, bomb);
    exploded.add(bomb);
  }
  if (exploded.size > 0) {
    world.bombs = world.bombs.filter((bomb) => !exploded.has(bomb));
  }
}
