import { isLocal } from "./authority";
import { circlesOverlap, enemiesInCircle, enemyRadius } from "./collision";
import { releaseFromHolder, removeEnemy } from "./enemies";
import { isVulnerable, startTelegraph } from "./life";
import { bombBlast } from "./stats";
import { isInside, moveCircle } from "./terrain";
import type { Bomb, Enemy, Knock, World } from "./types";

export type Blast = { x: number; y: number; radius: number; damage: number };

/**
 * 爆発させる。敵にダメージ、巻き込んだ爆弾・樽・爆弾ネズミは誘爆、巻き込んだプレイヤーは自爆の予兆。
 * 範囲の中の敵と味方は吹き飛ぶ。拠点には当たらない(rules.md)。
 * 誘爆は順番待ちの列で処理して、再帰しない
 */
export function explode(world: World, first: Blast): void {
  const queue: Blast[] = [first];
  for (let blast = queue.shift(); blast; blast = queue.shift()) {
    const { x, y, radius, damage } = blast;
    countChain(world);
    world.events.push({ kind: "explosion", x, y, radius });

    for (const enemy of enemiesInCircle(world, x, y, radius)) {
      const chained = damageEnemy(world, enemy, damage);
      if (chained !== null) queue.push(chained);
      else if (world.enemies.includes(enemy) && enemy.carry.kind === "free") {
        knock(world, enemy, blast, enemyRadius(world, enemy));
      }
    }

    for (const bomb of [...world.bombs]) {
      if (
        !circlesOverlap(x, y, radius, bomb.x, bomb.y, bombRadius(world, bomb))
      )
        continue;
      queue.push(detonate(world, bomb));
    }

    // 当たったかは、その機体を操作している人の画面が決める
    const playerRadius = world.config.player.radius;
    for (const player of world.players) {
      if (player.carry.kind !== "free" || player.life.kind === "dead") continue;
      if (!isLocal(world, player.id)) continue;
      if (!circlesOverlap(x, y, radius, player.x, player.y, playerRadius))
        continue;
      if (!isVulnerable(player) && player.life.kind !== "telegraph") continue;
      startTelegraph(world, player);
      knock(world, player, blast, playerRadius);
    }
  }
}

/** 爆発 1 回ごとに連鎖を数える。少しの間に次の爆発が起きたら続く(rules.md の「連鎖」) */
function countChain(world: World): void {
  const { chain } = world;
  chain.count = chain.ticksLeft > 0 ? chain.count + 1 : 1;
  chain.ticksLeft = world.config.chain.windowTicks;
  if (chain.count >= 2)
    world.events.push({ kind: "chain", count: chain.count });
}

/** 連鎖の時間を進める。途切れたら 0 に戻す */
export function updateChain(world: World): void {
  const { chain } = world;
  if (chain.ticksLeft <= 0) return;
  chain.ticksLeft -= 1;
  if (chain.ticksLeft === 0) chain.count = 0;
}

/** 今の連鎖での、お金の倍率 */
export function chainMoneyMultiplier(world: World): number {
  let multiplier = 1;
  for (const step of world.config.chain.moneyMultipliers) {
    if (world.chain.count >= step.count) multiplier = step.multiplier;
  }
  return multiplier;
}

/**
 * 敵の体力を減らす。0 になったら倒す。
 * 倒れて爆発する敵(爆弾ネズミ)なら、その爆発を返す(呼んだ側が explode する)
 */
export function damageEnemy(
  world: World,
  enemy: Enemy,
  damage: number,
): Blast | null {
  if (!world.enemies.includes(enemy)) return null;
  enemy.hp -= damage;
  if (enemy.hp > 0) return null;
  return killEnemy(world, enemy);
}

/** 敵を倒す。その場にお金を落とす(連鎖の倍率をかける)。爆発する敵ならその爆発を返す */
export function killEnemy(world: World, enemy: Enemy): Blast | null {
  if (!world.enemies.includes(enemy)) return null;
  removeEnemy(world, enemy);
  const stats = world.config.enemies[enemy.kind];
  // 種の山に着く前に倒したものだけ。マップの外ではお金を落とさない
  if (isInside(world.terrain, enemy.x, enemy.y)) {
    // お金の番号は、落とした敵の番号(全員の画面で同じになる。docs/NETWORK.md)
    world.coins.push({
      id: enemy.id,
      x: enemy.x,
      y: enemy.y,
      value: stats.money * chainMoneyMultiplier(world),
    });
  }
  world.events.push({
    kind: "enemyKilled",
    id: enemy.id,
    x: enemy.x,
    y: enemy.y,
  });
  if (stats.explosion === null) return null;
  return { x: enemy.x, y: enemy.y, ...stats.explosion };
}

/** 爆心から外向きに吹き飛ばす。爆心に近いほど速い */
function knock(
  world: World,
  body: { x: number; y: number } & Knock,
  blast: Blast,
  bodyRadius: number,
): void {
  const { speed } = world.config.knockback;
  const dx = body.x - blast.x;
  const dy = body.y - blast.y;
  const distance = Math.hypot(dx, dy);
  const reach = blast.radius + bodyRadius;
  const power = speed * Math.max(0, 1 - distance / reach);
  if (power <= 0) return;
  // 爆心にぴったり重なっていたら、上へ飛ばす
  const nx = distance > 0 ? dx / distance : 0;
  const ny = distance > 0 ? dy / distance : -1;
  body.vx += nx * power;
  body.vy += ny * power;
}

/** 吹き飛んでいる敵と味方を進める。壁と拠点で止まる */
export function updateKnockback(world: World): void {
  const { friction, stopSpeed } = world.config.knockback;
  const move = (body: { x: number; y: number } & Knock, radius: number) => {
    if (body.vx === 0 && body.vy === 0) return;
    if (Math.hypot(body.vx, body.vy) < stopSpeed) {
      body.vx = 0;
      body.vy = 0;
      return;
    }
    const { blockedX, blockedY } = moveCircle(
      world.terrain,
      body,
      body.vx,
      body.vy,
      radius,
    );
    pushOutOfBase(world, body, radius);
    body.vx = blockedX ? 0 : body.vx * friction;
    body.vy = blockedY ? 0 : body.vy * friction;
  };
  for (const enemy of world.enemies) {
    if (enemy.carry.kind === "free") move(enemy, enemyRadius(world, enemy));
  }
  for (const player of world.players) {
    if (player.carry.kind !== "free" || player.life.kind === "dead") continue;
    // 他の人の機体の位置は、その人の画面から届く
    if (!isLocal(world, player.id)) continue;
    const radius = world.config.player.radius;
    move(player, radius);
    // プレイヤーはマップの外へは飛ばない
    player.x = Math.min(
      world.terrain.width - radius,
      Math.max(radius, player.x),
    );
    player.y = Math.min(
      world.terrain.height - radius,
      Math.max(radius, player.y),
    );
  }
}

/** 拠点の上には乗れない。重なっていたら縁まで押し出す */
export function pushOutOfBase(
  world: World,
  body: { x: number; y: number },
  radius: number,
): void {
  const { base } = world;
  const dx = body.x - base.x;
  const dy = body.y - base.y;
  const distance = Math.hypot(dx, dy);
  const reach = world.config.base.radius + radius;
  if (distance >= reach) return;
  const nx = distance > 0 ? dx / distance : 0;
  const ny = distance > 0 ? dy / distance : -1;
  body.x = base.x + nx * reach;
  body.y = base.y + ny * reach;
}

export function bombRadius(world: World, bomb: Bomb): number {
  return bomb.kind === "barrel"
    ? world.config.barrel.radius
    : world.config.bomb.radius;
}

/** 爆弾・樽を消して、その爆発を返す */
export function detonate(world: World, bomb: Bomb): Blast {
  removeBomb(world, bomb);
  if (bomb.kind === "barrel") {
    const { explosionRadius, explosionDamage } = world.config.barrel;
    return {
      x: bomb.x,
      y: bomb.y,
      radius: explosionRadius,
      damage: explosionDamage,
    };
  }
  return { x: bomb.x, y: bomb.y, ...bombBlast(world, bomb.ownerId) };
}

export function removeBomb(world: World, bomb: Bomb): void {
  const index = world.bombs.indexOf(bomb);
  if (index === -1) return;
  world.bombs.splice(index, 1);
  releaseFromHolder(world, { kind: "bomb", id: bomb.id });
}

/** 爆弾と爆弾ネズミの導火線を進め、時間が来たものを爆発させる */
export function tickFuses(world: World): void {
  for (const bomb of [...world.bombs]) {
    if (bomb.fuseLeft === null || !world.bombs.includes(bomb)) continue;
    bomb.fuseLeft -= 1;
    if (bomb.fuseLeft <= 0) explode(world, detonate(world, bomb));
  }
  for (const enemy of [...world.enemies]) {
    if (enemy.fuseLeft === null || !world.enemies.includes(enemy)) continue;
    enemy.fuseLeft -= 1;
    if (enemy.fuseLeft > 0) continue;
    const blast = killEnemy(world, enemy);
    if (blast !== null) explode(world, blast);
  }
}

/** 爆弾棚の空いた枠を補充する */
export function refillRack(world: World): void {
  for (const slot of world.rack) {
    if (slot.isFilled) continue;
    slot.refillLeft -= 1;
    if (slot.refillLeft <= 0) slot.isFilled = true;
  }
}
