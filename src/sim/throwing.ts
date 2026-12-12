import { circlesOverlap, distanceSquared, enemiesInCircle } from "./collision";
import {
  bombRadius,
  damageEnemy,
  detonate,
  explode,
  killEnemy,
  type Blast,
} from "./explosions";
import { createFlight, flightPosition } from "./flight";
import { isVulnerable, startTelegraph } from "./life";
import { bombBlast, landingMultiplier, throwDistance } from "./stats";
import type { Bomb, Enemy, Flight, HeldRef, Player, World } from "./types";

/** 爆弾棚の枠の位置 */
export function rackSlotPosition(
  world: World,
  index: number,
): { x: number; y: number } {
  const offset = world.config.rack.slotOffsets[index] ?? { x: 0, y: 0 };
  return { x: world.base.x + offset.x, y: world.base.y + offset.y };
}

export function findHeld(world: World, ref: HeldRef): Bomb | Enemy | undefined {
  return ref.kind === "bomb"
    ? world.bombs.find((bomb) => bomb.id === ref.id)
    : world.enemies.find((enemy) => enemy.id === ref.id);
}

type Target =
  | { kind: "bomb"; bomb: Bomb }
  | { kind: "enemy"; enemy: Enemy }
  | { kind: "rack"; index: number };

/** つかめる物を、位置つきで並べる */
function grabTargets(world: World): { target: Target; x: number; y: number }[] {
  const list: { target: Target; x: number; y: number }[] = [];
  for (const bomb of world.bombs) {
    if (bomb.carry.kind === "free") {
      list.push({ target: { kind: "bomb", bomb }, x: bomb.x, y: bomb.y });
    }
  }
  for (const enemy of world.enemies) {
    if (
      world.config.enemies[enemy.kind].canBeGrabbed &&
      enemy.carry.kind === "free"
    ) {
      list.push({ target: { kind: "enemy", enemy }, x: enemy.x, y: enemy.y });
    }
  }
  world.rack.forEach((slot, index) => {
    if (slot.isFilled) {
      list.push({
        target: { kind: "rack", index },
        ...rackSlotPosition(world, index),
      });
    }
  });
  return list;
}

/** つかめる距離の中で、いちばん近い物をつかむ */
export function tryGrab(world: World, player: Player): void {
  const range = world.config.player.grabRange;
  let target: Target | null = null;
  let bestDistance = range * range;
  for (const candidate of grabTargets(world)) {
    const d = distanceSquared(player.x, player.y, candidate.x, candidate.y);
    if (d <= bestDistance) {
      target = candidate.target;
      bestDistance = d;
    }
  }
  if (target === null) return;
  const holding = { kind: "held", holderId: player.id } as const;
  switch (target.kind) {
    case "bomb":
      target.bomb.carry = holding;
      player.held = { kind: "bomb", id: target.bomb.id };
      return;
    case "enemy": {
      const { enemy } = target;
      enemy.carry = holding;
      enemy.vx = 0;
      enemy.vy = 0;
      // 爆弾ネズミは、つかむと導火線に火がつく(一度ついたら消えない)
      const fuse = world.config.enemies[enemy.kind].grabFuseTicks;
      if (fuse !== null) enemy.fuseLeft ??= fuse;
      player.held = { kind: "enemy", id: enemy.id };
      return;
    }
    case "rack": {
      const slot = world.rack[target.index];
      if (slot === undefined) return;
      slot.isFilled = false;
      slot.refillLeft = world.config.rack.refillTicks;
      const bomb: Bomb = {
        id: world.nextId++,
        kind: "bomb",
        x: player.x,
        y: player.y,
        z: world.config.player.carryHeight,
        prevX: player.x,
        prevY: player.y,
        prevZ: world.config.player.carryHeight,
        carry: holding,
        fuseLeft: null,
        ownerId: null,
      };
      world.bombs.push(bomb);
      player.held = { kind: "bomb", id: bomb.id };
      return;
    }
  }
}

/** 今投げたら、どう飛ぶか */
function flightFor(world: World, player: Player): Flight {
  return createFlight(
    world,
    { x: player.x, y: player.y, z: world.config.player.carryHeight },
    { x: player.facingX, y: player.facingY },
    throwDistance(world, player),
    player.id,
  );
}

/** 持っている物を、向いている方向へ投げる */
export function throwHeld(world: World, player: Player): void {
  if (player.held === null) return;
  const body = findHeld(world, player.held);
  player.held = null;
  if (body === undefined) return;
  body.carry = { kind: "flying", flight: flightFor(world, player) };
  if ("ownerId" in body) body.ownerId = player.id;
}

export type ThrowPreview = {
  /** 今投げたときの飛び方 */
  flight: Flight;
  /** 着地したときに巻き込む範囲(爆発する物なら爆発の範囲、敵なら着地の衝撃の範囲) */
  impactRadius: number;
  /** 着地点か、その後で爆発する物か */
  isExplosive: boolean;
};

/** 持っている物を今投げたら、どこに落ちてどこまで巻き込むか。何も持っていなければ null */
export function throwPreview(
  world: World,
  player: Player,
): ThrowPreview | null {
  if (player.held === null || player.life.kind === "dead") return null;
  const body = findHeld(world, player.held);
  if (body === undefined) return null;
  const flight = flightFor(world, player);
  if ("ownerId" in body) {
    const radius =
      body.kind === "barrel"
        ? world.config.barrel.explosionRadius
        : bombBlast(world, player.id).radius;
    return { flight, impactRadius: radius, isExplosive: true };
  }
  const { explosion } = world.config.enemies[body.kind];
  return explosion === null
    ? {
        flight,
        impactRadius: world.config.throwing.enemyLandingRadius,
        isExplosive: false,
      }
    : { flight, impactRadius: explosion.radius, isExplosive: true };
}

/** 持っている人が自爆したときなど。その場に落とす */
export function dropHeld(world: World, player: Player): void {
  if (player.held === null) return;
  const body = findHeld(world, player.held);
  player.held = null;
  if (body === undefined) return;
  body.carry = { kind: "free" };
  body.z = 0;
  // 落ちたのも着地として、時限爆弾はカウントを始める
  if ("ownerId" in body && body.kind === "bomb" && body.fuseLeft === null) {
    body.fuseLeft = world.config.bomb.fuseTicks;
  }
}

/** 持っている物を、持っている人の頭の上に動かす */
export function attachHeld(world: World): void {
  for (const player of world.players) {
    if (player.held === null) continue;
    const body = findHeld(world, player.held);
    if (body === undefined) {
      player.held = null;
      continue;
    }
    body.x = player.x;
    body.y = player.y;
    body.z = world.config.player.carryHeight;
  }
}

/** 飛んでいる物を進め、着地したものを処理する */
export function updateFlights(world: World): void {
  for (const bomb of [...world.bombs]) {
    if (bomb.carry.kind !== "flying") continue;
    const at = flightPosition(world, bomb.carry.flight, world.tick);
    Object.assign(bomb, { x: at.x, y: at.y, z: at.z });
    if (!at.hasLanded) continue;
    bomb.carry = { kind: "free" };
    bomb.z = 0;
    // 樽は着地で爆発する。時限爆弾は着地してからカウントを始める
    if (bomb.kind === "barrel") explode(world, detonate(world, bomb));
    else bomb.fuseLeft ??= world.config.bomb.fuseTicks;
  }

  for (const enemy of [...world.enemies]) {
    if (enemy.carry.kind !== "flying") continue;
    const { flight } = enemy.carry;
    const at = flightPosition(world, flight, world.tick);
    Object.assign(enemy, { x: at.x, y: at.y, z: at.z });
    if (!at.hasLanded) continue;
    enemy.carry = { kind: "free" };
    enemy.z = 0;
    if (world.config.enemies[enemy.kind].explosion !== null) {
      // 爆弾ネズミは着地で爆発する
      const blast = killEnemy(world, enemy);
      if (blast !== null) explode(world, blast);
    } else {
      landEnemy(world, enemy, flight.throwerId);
    }
  }
}

/** 投げられた敵の着地。自分と周りの敵にダメージ */
function landEnemy(world: World, enemy: Enemy, throwerId: number): void {
  const { enemyLandingDamage, enemyLandingRadius } = world.config.throwing;
  const damage = enemyLandingDamage * landingMultiplier(world, throwerId);
  world.events.push({
    kind: "landing",
    x: enemy.x,
    y: enemy.y,
    radius: enemyLandingRadius,
  });
  const blasts: Blast[] = [];
  const hit = (target: Enemy) => {
    const blast = damageEnemy(world, target, damage);
    if (blast !== null) blasts.push(blast);
  };
  for (const other of enemiesInCircle(
    world,
    enemy.x,
    enemy.y,
    enemyLandingRadius,
  )) {
    if (other !== enemy) hit(other);
  }
  hit(enemy);
  // 着地の衝撃で倒れた爆弾ネズミが爆発する
  for (const blast of blasts) explode(world, blast);
}

/**
 * 飛んでいる物が味方に当たったら(rules.md)。投げた本人には当たらない。
 * 爆弾は当たった人の位置で止まり、その人と同時に爆発する。敵はそのまま飛ぶ
 */
export function hitPlayersWithFlyingObjects(world: World): void {
  const playerRadius = world.config.player.radius;
  for (const player of world.players) {
    if (!isVulnerable(player)) continue;
    for (const bomb of world.bombs) {
      if (bomb.carry.kind !== "flying") continue;
      if (bomb.carry.flight.throwerId === player.id) continue;
      const r = bombRadius(world, bomb);
      if (!circlesOverlap(player.x, player.y, playerRadius, bomb.x, bomb.y, r))
        continue;
      startTelegraph(world, player);
      bomb.carry = { kind: "free" };
      Object.assign(bomb, { x: player.x, y: player.y, z: 0 });
      bomb.fuseLeft = world.config.player.telegraphTicks;
      break;
    }
    if (!isVulnerable(player)) continue;
    for (const enemy of world.enemies) {
      if (enemy.carry.kind !== "flying") continue;
      if (enemy.carry.flight.throwerId === player.id) continue;
      const r = world.config.enemies[enemy.kind].radius;
      if (
        circlesOverlap(player.x, player.y, playerRadius, enemy.x, enemy.y, r)
      ) {
        startTelegraph(world, player);
        break;
      }
    }
  }
}
