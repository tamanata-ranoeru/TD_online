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

/** 投げる。着地点はフィールドの中に収める */
export function createFlight(
  world: World,
  from: { x: number; y: number; z: number },
  direction: { x: number; y: number },
  distance: number,
  throwerId: number,
): Flight {
  const { width, height } = world.config.field;
  return {
    fromX: from.x,
    fromY: from.y,
    fromZ: from.z,
    toX: clamp(from.x + direction.x * distance, 0, width),
    toY: clamp(from.y + direction.y * distance, 0, height),
    startTick: world.tick,
    durationTicks: world.config.throwing.flightTicks,
    throwerId,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
