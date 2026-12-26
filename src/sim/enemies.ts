import { isStanding } from "./body";
import { directionTo, distance, lerp, nearest } from "./geometry";
import type { Enemy, World } from "./types";

/** 試合がどこまで進んだか。0 から 1 */
export const progress = (world: World): number =>
  Math.min(1, world.tick / world.config.match.durationTicks);

const isLone = (world: World, enemy: Enemy): boolean => {
  const { neighborDistance, loneNeighbors } = world.config.enemy;
  let count = 0;
  for (const other of world.enemies) {
    if (other === enemy || distance(enemy, other) > neighborDistance) continue;
    count += 1;
    if (count >= loneNeighbors) return false;
  }
  return true;
};

/** 重なった敵どうしを、半分ずつ押し離す */
function separate(a: Enemy, b: Enemy): void {
  const overlap = a.radius + b.radius - distance(a, b);
  if (overlap <= 0) return;
  const out = directionTo(b, a, { x: 1, y: 0 });
  a.x += (out.x * overlap) / 2;
  a.y += (out.y * overlap) / 2;
  b.x -= (out.x * overlap) / 2;
  b.y -= (out.y * overlap) / 2;
}

/** 逃げきったか。画面の外で消えて、次の群れに加わる */
const hasEscaped = (world: World, enemy: Enemy): boolean => {
  const { width, height } = world.config.arena;
  const { exitDistance } = world.config.enemy;
  return (
    enemy.isFleeing &&
    (enemy.x < -exitDistance ||
      enemy.y < -exitDistance ||
      enemy.x > width + exitDistance ||
      enemy.y > height + exitDistance)
  );
};

/** 群れは、いちばん近い立っている人へ向かう。はぐれた敵は逃げる */
export function updateEnemies(world: World): void {
  const { speedStart, speedEnd, fleeSpeed } = world.config.enemy;
  const speed = lerp(speedStart, speedEnd, progress(world));
  const targets = world.players.filter((player) => !player.isDown);
  const walkers = world.enemies.filter(isStanding);

  for (const enemy of walkers) {
    enemy.isFleeing = isLone(world, enemy);
    const target = nearest(enemy, targets);
    if (target === null) continue;
    const toward = directionTo(enemy, target, { x: 1, y: 0 });
    const step = enemy.isFleeing ? -fleeSpeed : speed;
    enemy.x += toward.x * step;
    enemy.y += toward.y * step;
  }
  for (const [index, a] of walkers.entries()) {
    for (const b of walkers.slice(index + 1)) separate(a, b);
  }

  const staying = world.enemies.filter((enemy) => !hasEscaped(world, enemy));
  world.returningEnemies += world.enemies.length - staying.length;
  world.enemies = staying;
}
