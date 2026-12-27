import { directionTo, distance } from "./geometry";
import { pushPlayer, setVelocity } from "./roll";
import type { Player, World } from "./types";

/** 爆風の中の敵を倒し、倒した数を返す */
function killEnemies(world: World, source: Player): number {
  const { radius } = world.config.explosion;
  const caught = new Set(
    world.enemies.filter(
      (enemy) => distance(source, enemy) <= radius + enemy.radius,
    ),
  );
  for (const { x, y } of caught) {
    world.events.push({ kind: "enemyDown", x, y, byId: source.id });
  }
  if (caught.size > 0) {
    world.enemies = world.enemies.filter((enemy) => !caught.has(enemy));
  }
  return caught.size;
}

/** 爆風の中の味方を、中心から遠ざかる方向へ転がす。火が消えていれば、火をつける */
function pushFriends(world: World, source: Player): void {
  const { radius } = world.config.explosion;
  const { startSpeed } = world.config.roll;
  // ぴったり重なっていたら、爆発した人と反対へ
  const behind = { x: -Math.cos(source.angle), y: -Math.sin(source.angle) };
  for (const friend of world.players) {
    if (friend === source) continue;
    if (distance(source, friend) > radius + friend.radius) continue;
    const wasOut = friend.mode === "down" || friend.mode === "lit";
    const out = directionTo(source, friend, behind);
    pushPlayer(world, friend, source.id);
    friend.vx = out.x * startSpeed;
    friend.vy = out.y * startSpeed;
    if (!wasOut) continue;
    friend.mode = "lit";
    friend.litTicks = 0;
    const { x, y } = friend;
    world.events.push({
      kind: "lit",
      x,
      y,
      playerId: friend.id,
      byId: source.id,
    });
  }
}

/** その場で爆発し、向いているほうへ転がり出す */
export function explode(world: World, player: Player): void {
  const { hitRechargeTicks, missRechargeTicks } = world.config.explosion;
  const kills = killEnemies(world, player);
  const { x, y, stats } = player;
  world.events.push({ kind: "exploded", x, y, playerId: player.id, kills });
  pushFriends(world, player);

  stats.enemiesDowned += kills;
  player.chain = kills > 0 ? player.chain + 1 : 0;
  stats.bestChain = Math.max(stats.bestChain, player.chain);
  player.rechargeTotal = kills > 0 ? hitRechargeTicks : missRechargeTicks;
  player.recharge = player.rechargeTotal;
  player.buffer = 0;
  player.blame = null;
  player.mode = "rolling";
  player.lateAim = world.config.assist.lateAimTicks;
  setVelocity(player, player.angle, world.config.roll.startSpeed);
}

/** 火がつき直した仲間が、爆発して起き上がる */
export function rekindle(world: World, player: Player): void {
  const byId = player.blame?.id ?? player.id;
  const helper = world.players[byId];
  if (helper !== undefined) helper.stats.revives += 1;
  const { x, y } = player;
  world.events.push({ kind: "revived", x, y, playerId: player.id, byId });
  explode(world, player);
}
