import { DEBUG_STAGE, MAX_PLAYERS } from "../data";
import type { PlayerInput, Point, World } from "./types";
import { createPlayer } from "./world";

/** 試す画面に置いた、同じ場所で爆発し続ける仲間 */
export type Bomber = Point & { playerId: number; placedTick: number };

/** at に置く。色が足りる人数まで増やし、その後はいちばん前に置いた人を移す */
export function placeBomber(world: World, bombers: Bomber[], at: Point): void {
  const place = { x: at.x, y: at.y, placedTick: world.tick };
  const oldest =
    world.players.length < MAX_PLAYERS ? undefined : bombers.shift();
  const playerId = oldest?.playerId ?? world.players.length;
  if (oldest === undefined) {
    world.players.push(createPlayer(playerId, MAX_PLAYERS, world.config));
  }
  bombers.push({ ...place, playerId });
  keepBombers(world, bombers);
}

/** 次に爆発のボタンを離すまでの時間 */
export const bomberWait = (world: World, { placedTick }: Bomber): number =>
  DEBUG_STAGE.intervalTicks -
  ((world.tick - placedTick) % DEBUG_STAGE.intervalTicks);

/** ふだんは構えて待ち、時間が来たら離す */
export const bomberInput = (world: World, bomber: Bomber): PlayerInput => ({
  turn: 0,
  isFireHeld: bomberWait(world, bomber) !== DEBUG_STAGE.intervalTicks,
});

/** step の後に呼ぶ。爆発しても、飛ばされても、ぶつかられても、元の場所で構え直す */
export function keepBombers(world: World, bombers: readonly Bomber[]): void {
  for (const { playerId, x, y } of bombers) {
    const player = world.players[playerId];
    if (player === undefined) continue;
    Object.assign(player, {
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      walkVx: 0,
      walkVy: 0,
      mode: "walking",
      hitstop: 0,
      charges: world.config.explosion.maxCharges,
      recharge: 0,
      isHolding: player.wasFireHeld,
    });
  }
}
