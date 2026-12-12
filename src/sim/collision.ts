import type { Enemy, World } from "./types";

/**
 * 当たり判定はすべてここを通す。重くなったら、この中だけを空間ハッシュに差し替える
 * (docs/ARCHITECTURE.md の「数が多くても重くしない工夫」)
 */
export function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const reach = ar + br;
  return dx * dx + dy * dy <= reach * reach;
}

export function distanceSquared(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function enemyRadius(world: World, enemy: Enemy): number {
  return world.config.enemies[enemy.kind].radius;
}

/** 円に触れている敵。呼んだ後に敵が消えても大丈夫なよう、新しい配列で返す */
export function enemiesInCircle(
  world: World,
  x: number,
  y: number,
  radius: number,
): Enemy[] {
  return world.enemies.filter((enemy) =>
    circlesOverlap(x, y, radius, enemy.x, enemy.y, enemyRadius(world, enemy)),
  );
}
