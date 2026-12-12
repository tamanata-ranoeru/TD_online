import { findPlayer, isLocal, submit } from "./authority";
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
import { forceTelegraph, isVulnerable, startTelegraph } from "./life";
import { bombBlast, landingMultiplier, throwDistance } from "./stats";
import type { GrabTarget, ThrowInfo } from "./sync";
import type { Bomb, Enemy, Flight, HeldRef, Player, World } from "./types";

/** ホストが棚の爆弾に付ける番号の始まり(敵・樽の番号と重ならないように) */
export const RACK_BOMB_ID_START = 10_000_000;

/** 爆弾棚の枠の位置 */
export function rackSlotPosition(
  world: World,
  index: number,
): { x: number; y: number } {
  const offset = world.config.rack.slotOffsets[index] ?? { x: 0, y: 0 };
  return { x: world.base.x + offset.x, y: world.base.y + offset.y };
}

export function findHeld(
  world: World,
  ref: HeldRef,
): Bomb | Enemy | Player | undefined {
  switch (ref.kind) {
    case "bomb":
      return world.bombs.find((bomb) => bomb.id === ref.id);
    case "enemy":
      return world.enemies.find((enemy) => enemy.id === ref.id);
    case "player":
      return findPlayer(world, ref.id);
  }
}

/** つかめる物を、位置つきで並べる(つかむ人自身は除く) */
function grabCandidates(
  world: World,
  self: Player,
): { target: GrabTarget; x: number; y: number }[] {
  const list: { target: GrabTarget; x: number; y: number }[] = [];
  for (const bomb of world.bombs) {
    if (bomb.carry.kind === "free") {
      list.push({
        target: { kind: "bomb", id: bomb.id },
        x: bomb.x,
        y: bomb.y,
      });
    }
  }
  for (const enemy of world.enemies) {
    if (
      world.config.enemies[enemy.kind].canBeGrabbed &&
      enemy.carry.kind === "free"
    ) {
      list.push({
        target: { kind: "enemy", id: enemy.id },
        x: enemy.x,
        y: enemy.y,
      });
    }
  }
  for (const other of world.players) {
    if (other === self || other.carry.kind !== "free") continue;
    if (other.life.kind === "dead") continue;
    list.push({
      target: { kind: "player", id: other.id },
      x: other.x,
      y: other.y,
    });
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

/** つかめる距離の中で、いちばん近い物 */
function chooseGrabTarget(world: World, player: Player): GrabTarget | null {
  const range = world.config.player.grabRange;
  let target: GrabTarget | null = null;
  let bestDistance = range * range;
  for (const candidate of grabCandidates(world, player)) {
    const d = distanceSquared(player.x, player.y, candidate.x, candidate.y);
    if (d <= bestDistance) {
      target = candidate.target;
      bestDistance = d;
    }
  }
  return target;
}

/**
 * ボタンを押した。いちばん近い物をつかみたいと出す。
 * 1 人用とホストはその場でつかみ、参加者はホストの返事を待つ(docs/ARCHITECTURE.md の「つかむ」)
 */
export function tryGrab(world: World, player: Player): void {
  if (player.isGrabPending) return;
  const target = chooseGrabTarget(world, player);
  if (target === null) return;
  if (world.role === "client") player.isGrabPending = true;
  submit(world, { kind: "grab", playerId: player.id, target });
}

/**
 * ホストが確かめる: つかむ人が自由で手が空いているか、対象がまだ自由か(先着順)。
 * 距離は確かめない(本人の画面を信じる)
 */
export function canGrab(
  world: World,
  holderId: number,
  target: GrabTarget,
): boolean {
  const holder = findPlayer(world, holderId);
  if (holder?.held !== null) return false;
  if (holder.carry.kind !== "free" || holder.life.kind === "dead") return false;
  if (target.kind === "rack")
    return world.rack[target.index]?.isFilled === true;
  if (target.kind === "player" && target.id === holderId) return false;
  const body = findHeld(world, target);
  if (body?.carry.kind !== "free") return false;
  if ("life" in body && body.life.kind === "dead") return false;
  return true;
}

/**
 * つかむ。棚から取るときは新しい爆弾を作る(番号はホストが付け、参加者は届いた番号を使う)。
 * つかんだ物を返す。つかめなかったら null
 */
export function applyGrab(
  world: World,
  holderId: number,
  target: GrabTarget,
  rackBombId?: number,
): { holderId: number; item: HeldRef; rackIndex: number | null } | null {
  const holder = findPlayer(world, holderId);
  if (holder === undefined) return null;
  const holding = { kind: "held", holderId } as const;
  let item: HeldRef;
  let rackIndex: number | null = null;
  if (target.kind === "rack") {
    const slot = world.rack[target.index];
    if (slot === undefined) return null;
    slot.isFilled = false;
    slot.refillLeft = world.config.rack.refillTicks;
    const z = world.config.player.carryHeight;
    const bomb: Bomb = {
      id: rackBombId ?? world.nextId++,
      kind: "bomb",
      x: holder.x,
      y: holder.y,
      z,
      prevX: holder.x,
      prevY: holder.y,
      prevZ: z,
      carry: holding,
      fuseLeft: null,
      ownerId: null,
    };
    world.bombs.push(bomb);
    item = { kind: "bomb", id: bomb.id };
    rackIndex = target.index;
  } else {
    const body = findHeld(world, target);
    if (body === undefined) return null;
    item = target;
    body.carry = holding;
    if ("hp" in body) {
      body.vx = 0;
      body.vy = 0;
      // 爆弾ネズミは、つかむと導火線に火がつく(一度ついたら消えない)
      const fuse = world.config.enemies[body.kind].grabFuseTicks;
      if (fuse !== null) body.fuseLeft ??= fuse;
    }
    if ("life" in body) {
      // つかまれた味方は動けない。しばらくは抜け出せない(rules.md)
      body.vx = 0;
      body.vy = 0;
      body.windupLeft = 0;
      body.escapeLockLeft = world.config.player.escapeLockTicks;
      body.escapePresses = 0;
    }
  }
  holder.held = item;
  holder.isGrabPending = false;
  // 返事を待っている間にボタンを離していたら、すぐ投げる
  if (holder.throwWhenGrabbed) {
    holder.throwWhenGrabbed = false;
    if (isLocal(world, holder.id)) {
      holder.windupLeft = Math.max(1, world.config.player.windupTicks);
    }
  }
  return { holderId, item, rackIndex };
}

/** 今投げたら、どう飛ぶか */
function throwInfoFor(world: World, player: Player, item: HeldRef): ThrowInfo {
  return {
    playerId: player.id,
    item,
    fromX: player.x,
    fromY: player.y,
    dirX: player.facingX,
    dirY: player.facingY,
    distance: throwDistance(world, player),
  };
}

function flightOf(world: World, info: ThrowInfo): Flight {
  return createFlight(
    world,
    { x: info.fromX, y: info.fromY, z: world.config.player.carryHeight },
    { x: info.dirX, y: info.dirY },
    info.distance,
    info.playerId,
  );
}

/** 振りかぶりが終わった。自分の画面ですぐ投げ、投げたことを出す */
export function throwHeld(world: World, player: Player): void {
  if (player.held === null) return;
  const info = throwInfoFor(world, player, player.held);
  applyThrow(world, info);
  submit(world, { kind: "throw", ...info });
}

/** 投げる。飛び方は、受け取った時点から自分の画面で計算する */
export function applyThrow(world: World, info: ThrowInfo): void {
  const holder = findPlayer(world, info.playerId);
  if (
    holder?.held?.kind === info.item.kind &&
    holder.held.id === info.item.id
  ) {
    holder.held = null;
  }
  const body = findHeld(world, info.item);
  if (body === undefined) return;
  body.carry = { kind: "flying", flight: flightOf(world, info) };
  if ("ownerId" in body) body.ownerId = info.playerId;
}

/** つかまれている味方を放す(抜け出した)。放せたら true */
export function applyEscape(world: World, playerId: number): boolean {
  const player = findPlayer(world, playerId);
  if (player?.carry.kind !== "held") return false;
  const holder = findPlayer(world, player.carry.holderId);
  if (holder?.held?.kind === "player" && holder.held.id === playerId) {
    holder.held = null;
  }
  player.carry = { kind: "free" };
  player.z = 0;
  player.escapePresses = 0;
  return true;
}

export type ThrowPreview = {
  /** 今投げたときの飛び方 */
  flight: Flight;
  /** 着地したときに巻き込む範囲(爆発する物なら爆発の範囲、それ以外は着地の衝撃の範囲) */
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
  const flight = flightOf(world, throwInfoFor(world, player, player.held));
  if ("ownerId" in body) {
    const radius =
      body.kind === "barrel"
        ? world.config.barrel.explosionRadius
        : bombBlast(world, player.id).radius;
    return { flight, impactRadius: radius, isExplosive: true };
  }
  if ("life" in body) {
    return {
      flight,
      impactRadius: world.config.throwing.playerLandingRadius,
      isExplosive: body.life.kind === "telegraph",
    };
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

/** 持っている物を、持っている人の頭の上に動かす。味方が持っている物も一緒に動く */
export function attachHeld(world: World): void {
  // つかまれた味方が持っている物もあるので、2 回付けて持ち主の位置に追いつかせる
  for (let pass = 0; pass < 2; pass++) {
    for (const player of world.players) {
      if (player.held === null) continue;
      const body = findHeld(world, player.held);
      if (body === undefined) {
        player.held = null;
        continue;
      }
      body.x = player.x;
      body.y = player.y;
      body.z = player.z + world.config.player.carryHeight;
    }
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

  for (const player of world.players) {
    if (player.carry.kind !== "flying") continue;
    const { flight } = player.carry;
    const at = flightPosition(world, flight, world.tick);
    Object.assign(player, { x: at.x, y: at.y, z: at.z });
    if (!at.hasLanded) continue;
    player.carry = { kind: "free" };
    player.z = 0;
    landPlayer(world, player, flight.throwerId);
  }
}

/** 着地の衝撃。周りの敵にダメージ。倒れた爆弾ネズミは爆発する */
function landingImpact(
  world: World,
  at: { x: number; y: number },
  radius: number,
  damage: number,
  self: Enemy | null,
): void {
  world.events.push({ kind: "landing", x: at.x, y: at.y, radius });
  const blasts: Blast[] = [];
  const hit = (target: Enemy) => {
    const blast = damageEnemy(world, target, damage);
    if (blast !== null) blasts.push(blast);
  };
  for (const other of enemiesInCircle(world, at.x, at.y, radius)) {
    if (other !== self) hit(other);
  }
  if (self !== null) hit(self);
  for (const blast of blasts) explode(world, blast);
}

/** 投げられた敵の着地。自分と周りの敵にダメージ */
function landEnemy(world: World, enemy: Enemy, throwerId: number): void {
  const { enemyLandingDamage, enemyLandingRadius } = world.config.throwing;
  const damage = enemyLandingDamage * landingMultiplier(world, throwerId);
  landingImpact(world, enemy, enemyLandingRadius, damage, enemy);
}

/**
 * 投げられた味方の着地。周りの敵にダメージ(着地の衝撃)。
 * 残った敵にぶつかっていれば、次の当たりの判定ですぐ自爆する(rules.md)
 */
function landPlayer(world: World, player: Player, throwerId: number): void {
  const { playerLandingDamage, playerLandingRadius } = world.config.throwing;
  const damage = playerLandingDamage * landingMultiplier(world, throwerId);
  landingImpact(world, player, playerLandingRadius, damage, null);
}

/**
 * 飛んでいる物が味方に当たったら(rules.md)。投げた本人には当たらない。
 * 爆弾・味方は当たった人の位置で止まり、その人と同時に爆発する。敵はそのまま飛ぶ。
 * 当たったかどうかは、当たった人の画面が決める
 */
export function hitPlayersWithFlyingObjects(world: World): void {
  const playerRadius = world.config.player.radius;
  const touches = (
    player: Player,
    body: { x: number; y: number },
    r: number,
  ): boolean =>
    circlesOverlap(player.x, player.y, playerRadius, body.x, body.y, r);

  for (const player of world.players) {
    if (!isVulnerable(player) || !isLocal(world, player.id)) continue;
    if (player.carry.kind !== "free") continue;

    for (const bomb of world.bombs) {
      if (bomb.carry.kind !== "flying") continue;
      if (bomb.carry.flight.throwerId === player.id) continue;
      if (!touches(player, bomb, bombRadius(world, bomb))) continue;
      bomb.carry = { kind: "free" };
      Object.assign(bomb, { x: player.x, y: player.y, z: 0 });
      bomb.fuseLeft = world.config.player.telegraphTicks;
      startTelegraph(world, player, { kind: "bomb", id: bomb.id });
      break;
    }
    if (!isVulnerable(player)) continue;

    for (const flyer of world.players) {
      if (flyer === player || flyer.carry.kind !== "flying") continue;
      if (flyer.carry.flight.throwerId === player.id) continue;
      if (!touches(player, flyer, playerRadius)) continue;
      flyer.carry = { kind: "free" };
      Object.assign(flyer, { x: player.x, y: player.y, z: 0 });
      forceTelegraph(world, flyer);
      startTelegraph(world, player, { kind: "player", id: flyer.id });
      break;
    }
    if (!isVulnerable(player)) continue;

    for (const enemy of world.enemies) {
      if (enemy.carry.kind !== "flying") continue;
      if (enemy.carry.flight.throwerId === player.id) continue;
      const r = world.config.enemies[enemy.kind].radius;
      if (touches(player, enemy, r)) {
        startTelegraph(world, player);
        break;
      }
    }
  }
}
