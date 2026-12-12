import { isLocal, submit } from "./authority";
import type { HeldRef, Player, World } from "./types";

/** 当たったら自爆するか。予兆が出ている間・復活待ち・無敵の間は当たらない */
export function isVulnerable(player: Player): boolean {
  return player.life.kind === "alive" && player.invincibleLeft === 0;
}

/**
 * 当たった。一拍(予兆)おいて自爆する(rules.md)。
 * 当たったかどうかは、その機体を操作している人の画面が決める(docs/ARCHITECTURE.md)。
 * 他の人の機体はここでは当たらず、届いた「当たった」で予兆を始める。
 * stop は、当たって止まった物(飛んできた爆弾・味方)
 */
export function startTelegraph(
  world: World,
  player: Player,
  stop: HeldRef | null = null,
): void {
  if (!isVulnerable(player) || !isLocal(world, player.id)) return;
  beginTelegraph(world, player);
  submit(world, {
    kind: "hit",
    playerId: player.id,
    x: player.x,
    y: player.y,
    stop,
  });
}

/** 他の人の画面で決まった当たりや、ぶつかってきた味方の予兆。無敵でも始める */
export function forceTelegraph(world: World, player: Player): void {
  if (player.life.kind !== "alive") return;
  beginTelegraph(world, player);
}

function beginTelegraph(world: World, player: Player): void {
  player.life = {
    kind: "telegraph",
    ticksLeft: world.config.player.telegraphTicks,
  };
  world.events.push({ kind: "telegraphStarted", playerId: player.id });
}
