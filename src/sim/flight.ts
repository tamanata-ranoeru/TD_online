import { pushOutOfBase } from "./explosions";
import { landingPoint } from "./terrain";
import type { Flight, World } from "./types";

/** 飛んでいる物の、ある tick の位置。tick は小数でもよい(描画の補間に使う) */
export function flightPosition(
  world: World,
  flight: Flight,
  tick: number,
): { x: number; y: number; z: number; hasLanded: boolean } {
  const t = Math.min(
    1,
    Math.max(0, (tick - flight.startTick) / flight.durationTicks),
  );
  const arc = 4 * world.config.throwing.arcHeight * t * (1 - t);
  return {
    x: flight.fromX + (flight.toX - flight.fromX) * t,
    y: flight.fromY + (flight.toY - flight.fromY) * t,
    z: flight.fromZ * (1 - t) + arc,
    hasLanded: t >= 1,
  };
}

/**
 * 投げる。着地点はマップの中に収める。壁の上なら手前の床、拠点の上なら拠点の縁に落とす
 * (投げた物は壁と拠点を越えて飛ぶが、上には乗らない)
 */
export function createFlight(
  world: World,
  from: { x: number; y: number; z: number },
  direction: { x: number; y: number },
  distance: number,
  throwerId: number,
): Flight {
  const { width, height } = world.terrain;
  const to = landingPoint(world.terrain, from, {
    x: clamp(from.x + direction.x * distance, 0, width - 0.01),
    y: clamp(from.y + direction.y * distance, 0, height - 0.01),
  });
  pushOutOfBase(world, to, 0);
  return {
    fromX: from.x,
    fromY: from.y,
    fromZ: from.z,
    toX: to.x,
    toY: to.y,
    startTick: world.tick,
    durationTicks: world.config.throwing.flightTicks,
    throwerId,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
