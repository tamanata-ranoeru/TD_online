import { isUp } from "./contacts";
import { directionTo, distance, lerp, nearest } from "./geometry";
import type { Enemy, World } from "./types";
import { pushOutOfPillars } from "./walls";

/** 試合がどこまで進んだか。0 から 1 */
export const progress = (world: World): number =>
  Math.min(1, world.tick / world.config.match.durationTicks);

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

/** いちばん近い、火のついている人へ向かう。弾かれている間は滑る */
export function updateEnemies(world: World): void {
  const { keepPerTick } = world.config.knock;
  const targets = world.players.filter(isUp);
  for (const enemy of world.enemies) {
    if (enemy.knocked > 0) {
      enemy.knocked -= 1;
      enemy.x += enemy.vx;
      enemy.y += enemy.vy;
      enemy.vx *= keepPerTick;
      enemy.vy *= keepPerTick;
      continue;
    }
    const target = nearest(enemy, targets);
    if (target === null) continue;
    const { speedStart, speedEnd } = world.config.enemies[enemy.type];
    const speed = lerp(speedStart, speedEnd, progress(world));
    const toward = directionTo(enemy, target, { x: 1, y: 0 });
    enemy.x += toward.x * speed;
    enemy.y += toward.y * speed;
  }
  for (const [index, a] of world.enemies.entries()) {
    for (const b of world.enemies.slice(index + 1)) separate(a, b);
  }
  for (const enemy of world.enemies) pushOutOfPillars(world, enemy);
}
