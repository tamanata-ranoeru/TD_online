import type { UpgradeKind } from "../data";
import type { Player, World } from "./types";

/** 強化を反映した数値 */

function level(world: World, playerId: number | null, kind: UpgradeKind) {
  if (playerId === null) return 0;
  return world.players.find((p) => p.id === playerId)?.levels[kind] ?? 0;
}

function multiplier(
  world: World,
  playerId: number | null,
  kind: UpgradeKind,
): number {
  return 1 + world.config.upgrades[kind].amount * level(world, playerId, kind);
}

export function moveSpeed(world: World, player: Player): number {
  return world.config.player.speed * multiplier(world, player.id, "moveSpeed");
}

export function throwDistance(world: World, player: Player): number {
  return (
    world.config.player.throwDistance *
    multiplier(world, player.id, "throwDistance")
  );
}

export function landingMultiplier(
  world: World,
  throwerId: number | null,
): number {
  return multiplier(world, throwerId, "landingImpact");
}

export function bombBlast(
  world: World,
  ownerId: number | null,
): { radius: number; damage: number } {
  const m = multiplier(world, ownerId, "bombPower");
  return {
    radius: world.config.bomb.explosionRadius * m,
    damage: world.config.bomb.explosionDamage * m,
  };
}

export function selfDestructBlast(
  world: World,
  player: Player,
): { radius: number; damage: number } {
  const m = multiplier(world, player.id, "selfDestructPower");
  return {
    radius: world.config.player.selfDestructRadius * m,
    damage: world.config.player.selfDestructDamage * m,
  };
}

export function respawnTicks(world: World, player: Player): number {
  const { amount } = world.config.upgrades.respawnTime;
  const ratio = Math.max(
    world.config.shop.minRespawnRatio,
    1 - amount * player.levels.respawnTime,
  );
  return Math.round(world.config.player.respawnTicks * ratio);
}

export function upgradeCost(
  world: World,
  player: Player,
  kind: UpgradeKind,
): number {
  const def = world.config.upgrades[kind];
  return def.cost + def.costStep * player.levels[kind];
}
