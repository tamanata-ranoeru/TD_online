import type { SimConfig } from "./config";
import type { Player, World } from "./types";

export const maxCharges = ({ explosion }: SimConfig): number =>
  explosion.rechargeMode === "stock" ? explosion.stock.max : 1;

export const canExplode = (player: Player): boolean =>
  player.charges > 0 && player.gap === 0;

/** 次に爆発できるまでの時間 */
export const waitTicks = (player: Player): number =>
  player.charges > 0 ? player.gap : player.recharge;

function startRecharge(player: Player, ticks: number): void {
  player.recharge = ticks;
  player.rechargeTotal = ticks;
}

/** 爆発 1 回分を使う */
export function spendCharge(world: World, player: Player, kills: number): void {
  const { rechargeMode, hitRechargeTicks, missRechargeTicks, stock } =
    world.config.explosion;
  if (rechargeMode === "single") {
    player.charges = 0;
    startRecharge(player, kills > 0 ? hitRechargeTicks : missRechargeTicks);
    return;
  }
  player.gap = stock.gapTicks;
  // 火がつき直したときの爆発は、残りがなくても出る
  if (kills === 0) player.charges = Math.max(0, player.charges - 1);
  // 溜まりかけの分は、爆発しても失わない
  if (player.charges < stock.max && player.recharge === 0) {
    startRecharge(player, stock.rechargeTicks);
  }
}

export function updateRecharge(world: World, player: Player): void {
  player.gap = Math.max(0, player.gap - 1);
  if (player.recharge === 0) return;
  player.recharge -= 1;
  if (player.recharge > 0) return;
  const max = maxCharges(world.config);
  player.charges = Math.min(max, player.charges + 1);
  if (player.charges < max) {
    startRecharge(player, world.config.explosion.stock.rechargeTicks);
  }
  if (player.mode === "down") return;
  const { x, y } = player;
  world.events.push({ kind: "ready", x, y, playerId: player.id });
}
