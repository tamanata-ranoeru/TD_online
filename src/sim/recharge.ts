import type { Player, World } from "./types";

export const canExplode = (player: Player): boolean =>
  player.charges > 0 && player.gap === 0;

/** 次に爆発できるまでの時間 */
export const waitTicks = (player: Player): number =>
  player.charges > 0 ? player.gap : player.recharge;

/** 爆発 1 回分を使う */
export function spendCharge(world: World, player: Player): void {
  const { gapTicks, rechargeTicks } = world.config.explosion;
  player.gap = gapTicks;
  // 火がつき直したときの爆発は、残りがなくても出る
  player.charges = Math.max(0, player.charges - 1);
  // 溜まりかけの分は、爆発しても失わない
  if (player.recharge === 0) player.recharge = rechargeTicks;
}

export function updateRecharge(world: World, player: Player): void {
  player.gap = Math.max(0, player.gap - 1);
  if (player.recharge === 0) return;
  player.recharge -= 1;
  if (player.recharge > 0) return;
  const { maxCharges, rechargeTicks } = world.config.explosion;
  player.charges = Math.min(maxCharges, player.charges + 1);
  if (player.charges < maxCharges) player.recharge = rechargeTicks;
  if (player.mode === "down") return;
  const { x, y } = player;
  world.events.push({ kind: "ready", x, y, playerId: player.id });
}
