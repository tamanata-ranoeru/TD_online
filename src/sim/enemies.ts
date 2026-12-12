import { enemyRadius } from "./collision";
import type { Enemy, HeldRef, Spawn, World } from "./types";

export function spawnEnemy(world: World, spawn: Spawn): void {
  if (world.enemies.length >= world.config.maxEnemies) return;
  const stats = world.config.enemies[spawn.kind];
  world.enemies.push({
    id: world.nextId++,
    kind: spawn.kind,
    x: spawn.x,
    y: spawn.y,
    z: 0,
    prevX: spawn.x,
    prevY: spawn.y,
    prevZ: 0,
    hp: stats.hp * world.enemyHpMultiplier,
    carry: { kind: "free" },
  });
}

/** 予定の tick が来た敵を出す */
export function spawnDueEnemies(world: World): void {
  while (world.spawns.length > 0) {
    const next = world.spawns[0];
    if (next === undefined || next.tick > world.waveTick) return;
    world.spawns.shift();
    spawnEnemy(world, next);
  }
}

/** 持っている人がいたら、手を空にする */
export function releaseFromHolder(world: World, ref: HeldRef): void {
  for (const player of world.players) {
    if (player.held?.kind === ref.kind && player.held.id === ref.id) {
      player.held = null;
    }
  }
}

export function removeEnemy(world: World, enemy: Enemy): void {
  const index = world.enemies.indexOf(enemy);
  if (index === -1) return;
  world.enemies.splice(index, 1);
  releaseFromHolder(world, { kind: "enemy", id: enemy.id });
}

/** 敵の体力を減らす。0 になったら消して、その場にお金を落とす */
export function damageEnemy(world: World, enemy: Enemy, damage: number): void {
  if (!world.enemies.includes(enemy)) return;
  enemy.hp -= damage;
  if (enemy.hp > 0) return;
  removeEnemy(world, enemy);
  world.coins.push({
    id: world.nextId++,
    x: enemy.x,
    y: enemy.y,
    value: world.config.enemies[enemy.kind].money,
  });
  world.events.push({ kind: "enemyKilled", x: enemy.x, y: enemy.y });
}

/** 自由な敵を拠点へ進める。拠点に着いたら拠点の体力を減らして消える */
export function moveEnemies(world: World): void {
  const { base } = world;
  for (const enemy of [...world.enemies]) {
    if (enemy.carry.kind !== "free") continue;
    const stats = world.config.enemies[enemy.kind];
    const dx = base.x - enemy.x;
    const dy = base.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= world.config.base.radius + enemyRadius(world, enemy)) {
      base.hp = Math.max(0, base.hp - stats.baseDamage);
      world.events.push({ kind: "baseHit", damage: stats.baseDamage });
      removeEnemy(world, enemy);
      continue;
    }
    const step = Math.min(stats.speed, distance);
    enemy.x += (dx / distance) * step;
    enemy.y += (dy / distance) * step;
  }
}
