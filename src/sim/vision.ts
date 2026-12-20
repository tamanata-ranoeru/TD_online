import { distance, hasLineOfSight } from "./geometry";
import type { Player, Point, World } from "./types";

/** 明かりに照らされているか */
export const isLit = (world: World, at: Point): boolean =>
  world.map.lamps.some(
    (lamp) =>
      distance(lamp, at) <= lamp.radius && hasLineOfSight(world.map, lamp, at),
  );

/**
 * 外の人から見えるか。すぐ周りか、見ている扇形の中。壁の向こうは見えない。
 * 暗い所は近くまで、明かりに照らされた所は遠くまで見える
 */
export function canSee(world: World, viewer: Player, at: Point): boolean {
  const { vision } = world.config;
  const far = distance(viewer, at);
  if (far > vision.litRange) return false;
  if (far > vision.nearRadius) {
    const ahead =
      (at.x - viewer.x) * viewer.facingX + (at.y - viewer.y) * viewer.facingY;
    if (ahead < far * Math.cos(vision.halfAngle)) return false;
  }
  if (!hasLineOfSight(world.map, viewer, at)) return false;
  return far <= vision.range || isLit(world, at);
}

/** 司令席から見えるか。明かりに照らされた所と、外の人の周りと、外の人が見ている所だけ */
export const canSeeFromSeat = (world: World, at: Point): boolean =>
  isLit(world, at) ||
  world.players.some(
    (player) =>
      player.status.kind === "outside" &&
      (distance(player, at) <= world.config.vision.seatRadius ||
        canSee(world, player, at)),
  );

/** 心音の強さ(0〜1)。取り立て屋が近いほど強い。方向は教えない */
export function heartbeatLevel(world: World, viewer: Player): number {
  if (viewer.status.kind !== "outside") return 0;
  const { heartbeatRange } = world.config.collector;
  let level = 0;
  for (const enemy of world.enemies) {
    if (enemy.kind !== "collector") continue;
    level = Math.max(level, 1 - distance(enemy, viewer) / heartbeatRange);
  }
  return level;
}
