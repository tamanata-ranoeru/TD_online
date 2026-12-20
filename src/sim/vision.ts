import { distance, isTouching } from "./geometry";
import type { Player, Point, World } from "./types";

/** 外の人から見えるか。向いている扇形の中か、すぐ周り。明かりのある巣穴の中はいつも見える */
export function canSee(world: World, viewer: Player, at: Point): boolean {
  const { vision, map } = world.config;
  if (isTouching(at, 0, map.nest, map.nest.radius)) return true;
  const far = distance(viewer, at);
  if (far <= vision.nearRadius) return true;
  if (far > vision.range) return false;
  const ahead =
    (at.x - viewer.x) * viewer.facingX + (at.y - viewer.y) * viewer.facingY;
  return ahead >= far * Math.cos(vision.halfAngle);
}
