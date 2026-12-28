import { spendCharge } from "./recharge";
import { directionTo, distance } from "./geometry";
import { faceFlight, pushPlayer, setVelocity, stopRolling } from "./roll";
import type { Player, World } from "./types";

/** 爆風の中の敵を倒し、倒した数を返す */
function killEnemies(world: World, source: Player, radius: number): number {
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

/** 飛ばされている仲間に火をつける。止まった瞬間に誘爆する */
function ignite(world: World, friend: Player, source: Player): void {
  if (friend.mode === "down") friend.helperId = source.id;
  friend.mode = "lit";
  friend.chain = source.chain;
  const { x, y } = friend;
  world.events.push({
    kind: "lit",
    x,
    y,
    playerId: friend.id,
    byId: source.id,
  });
}

/** 爆風の中の味方を、中心から遠ざかる方向へ飛ばし、火をつける */
function pushFriends(world: World, source: Player, radius: number): void {
  const { startSpeed } = world.config.roll;
  // ぴったり重なっていたら、爆発した人と反対へ
  const behind = { x: -Math.cos(source.angle), y: -Math.sin(source.angle) };
  for (const friend of world.players) {
    if (friend === source || friend.hitstop > 0) continue;
    if (distance(source, friend) > radius + friend.radius) continue;
    const out = directionTo(source, friend, behind);
    // 同じ連鎖で誘爆した人は、転がるだけ。連鎖が必ず終わるように。倒れた人は、いつでも起こせる
    const canIgnite = friend.mode === "down" || friend.chain !== source.chain;
    if (canIgnite) ignite(world, friend, source);
    // 飛ばされた後にボタンを離しても、爆発しない
    friend.isHolding = false;
    pushPlayer(world, friend, source.id);
    friend.vx = out.x * startSpeed;
    friend.vy = out.y * startSpeed;
    faceFlight(friend);
    friend.hitstop = world.config.hitstop.blastTicks;
  }
}

/** その場で爆発し、向いているほうへ転がり出す */
function explode(world: World, player: Player, radius: number): void {
  const kills = killEnemies(world, player, radius);
  const { x, y, stats } = player;
  world.events.push({
    kind: "exploded",
    x,
    y,
    playerId: player.id,
    kills,
    radius,
  });
  pushFriends(world, player, radius);

  stats.enemiesDowned += kills;
  player.helperId = null;
  player.windup = 0;
  player.mode = "rolling";
  setVelocity(player, player.angle, world.config.roll.startSpeed);
}

/** 自分のボタンでの爆発。新しい連鎖が始まる */
function explodeByButton(world: World, player: Player): void {
  player.chain = world.nextId++;
  // 自分で選んで飛んだので、仲間のせいではなくなる。誘爆では、せいにしたまま
  player.blame = null;
  explode(world, player, world.config.explosion.radius);
}

/** 爆発の前兆を始める。回数はここで使い、前兆が終わると必ず爆発する */
export function startWindup(world: World, player: Player): void {
  spendCharge(world, player);
  player.buffer = 0;
  player.windup = world.config.explosion.windupTicks;
  if (player.windup === 0) explodeByButton(world, player);
}

export function advanceWindup(world: World, player: Player): void {
  player.windup -= 1;
  if (player.windup === 0) explodeByButton(world, player);
}

/** 火が消えていた人が爆発したら、起き上がったと数える */
function countRevive(world: World, player: Player): void {
  const { x, y, helperId } = player;
  if (helperId === null) return;
  const helper = world.players[helperId];
  if (helper !== undefined) helper.stats.revives += 1;
  world.events.push({
    kind: "revived",
    x,
    y,
    playerId: player.id,
    byId: helperId,
  });
}

/** 飛ばされ終わった仲間が誘爆し、飛んできた方向へそのまま転がる。爆発の回数は使わない */
function explodeInChain(world: World, player: Player): void {
  countRevive(world, player);
  // 止まる直前に味方とぶつかって、方向が変わっていることがある
  faceFlight(player);
  player.gap = world.config.explosion.gapTicks;
  explode(world, player, world.config.explosion.chainRadius);
}

/** 転がりが終わった。火がついていれば誘爆し、いなければ歩き出す */
export function endFlight(world: World, player: Player): void {
  if (player.mode === "lit") explodeInChain(world, player);
  else stopRolling(world, player);
}
