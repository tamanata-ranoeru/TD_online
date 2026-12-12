import { isAuthority } from "./authority";
import { enemyRadius } from "./collision";
import { moveCircle, walkTarget } from "./terrain";
import type { Enemy, HeldRef, Spawn, World } from "./types";

export function spawnEnemy(world: World, spawn: Spawn): void {
  if (world.enemies.length >= world.config.maxEnemies) return;
  const stats = world.config.enemies[spawn.kind];
  world.enemies.push({
    id: spawn.id,
    kind: spawn.kind,
    x: spawn.x,
    y: spawn.y,
    z: 0,
    prevX: spawn.x,
    prevY: spawn.y,
    prevZ: 0,
    hp: stats.hp * world.enemyHpMultiplier,
    carry: { kind: "free" },
    fuseLeft: null,
    vx: 0,
    vy: 0,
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

/**
 * 自由な敵を、道順の地図に沿って拠点へ進める。吹き飛んでいる間は歩かない。
 * 拠点に着いたら拠点の体力を減らして消える(種を盗んで帰る)
 */
export function moveEnemies(world: World): void {
  const { base } = world;
  for (const enemy of [...world.enemies]) {
    if (enemy.carry.kind !== "free") continue;
    if (enemy.vx !== 0 || enemy.vy !== 0) continue;
    const stats = world.config.enemies[enemy.kind];
    const toBase = Math.hypot(base.x - enemy.x, base.y - enemy.y);
    if (toBase <= world.config.base.radius + enemyRadius(world, enemy)) {
      // 拠点の体力はホストだけが減らす。参加者の画面では消えるだけ(docs/ARCHITECTURE.md)
      if (isAuthority(world)) {
        base.hp = Math.max(0, base.hp - stats.baseDamage);
      }
      world.events.push({ kind: "baseHit", damage: stats.baseDamage });
      removeEnemy(world, enemy);
      continue;
    }
    const target = walkTarget(world.terrain, enemy.x, enemy.y, base);
    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    if (distance === 0) continue;
    const step = Math.min(stats.speed, distance);
    // 道順の地図どおりなら壁には当たらない。投げられた先などで道がないときのため、壁で止める
    moveCircle(
      world.terrain,
      enemy,
      (dx / distance) * step,
      (dy / distance) * step,
      enemyRadius(world, enemy),
    );
  }
}
