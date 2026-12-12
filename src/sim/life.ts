import type { Player, World } from "./types";

/** 当たったら自爆するか。予兆が出ている間・復活待ち・無敵の間は当たらない */
export function isVulnerable(player: Player): boolean {
  return player.life.kind === "alive" && player.invincibleLeft === 0;
}

/** 当たった。一拍(予兆)おいて自爆する(rules.md) */
export function startTelegraph(world: World, player: Player): void {
  if (!isVulnerable(player)) return;
  player.life = {
    kind: "telegraph",
    ticksLeft: world.config.player.telegraphTicks,
  };
  world.events.push({ kind: "telegraphStarted", playerId: player.id });
}
