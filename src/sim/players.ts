import { isLocal, submit } from "./authority";
import { circlesOverlap, distanceSquared, enemyRadius } from "./collision";
import { explode, pushOutOfBase } from "./explosions";
import { clamp } from "./flight";
import { isVulnerable, startTelegraph } from "./life";
import { moveSpeed, respawnTicks, selfDestructBlast } from "./stats";
import { moveCircle } from "./terrain";
import { dropHeld, throwHeld, tryGrab } from "./throwing";
import type { Player, PlayerInput, World } from "./types";

/** 復活する場所の候補。拠点の縁の、斜め 4 か所(四辺の爆弾棚の間) */
const RESPAWN_DIRECTIONS = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
];

/**
 * 復活する場所。拠点の縁のうち、いちばん近い敵がいちばん遠い所(rules.md: 近くに敵のいない場所)。
 * 同じ所に重ならないよう、人ごとに少しずらす
 */
export function respawnPoint(
  world: World,
  player: Player,
): { x: number; y: number } {
  const distance =
    (world.config.base.radius + world.config.player.radius * 3) / Math.SQRT2;
  let best = { x: world.base.x, y: world.base.y - distance };
  let bestSafety = -1;
  for (const dir of RESPAWN_DIRECTIONS) {
    const x = world.base.x + dir.x * distance;
    const y = world.base.y + dir.y * distance;
    let safety = Infinity;
    for (const enemy of world.enemies) {
      safety = Math.min(safety, distanceSquared(x, y, enemy.x, enemy.y));
    }
    if (safety > bestSafety) {
      best = { x, y };
      bestSafety = safety;
    }
  }
  const spread = world.config.player.radius * 2.5;
  const offset = (player.id - (world.players.length - 1) / 2) * spread;
  return { x: best.x + offset, y: best.y };
}

/**
 * ボタン: 押すとつかむ、押している間は持つ、離すと振りかぶって投げる(rules.md)。
 * 予兆の間も投げられるが、動けない。振りかぶっている間も止まる
 */
export function applyInput(
  world: World,
  player: Player,
  input: PlayerInput,
): void {
  if (!isLocal(world, player.id)) return;
  const isPressed = input.isButtonDown && !player.wasButtonDown;
  const isReleased = !input.isButtonDown && player.wasButtonDown;
  player.wasButtonDown = input.isButtonDown;
  if (player.life.kind === "dead") return;
  if (player.carry.kind === "held") {
    if (isPressed) mashToEscape(world, player);
    return;
  }
  if (player.carry.kind !== "free") return;

  // つかむ返事を待っている間に離したら、つかめたときにすぐ投げる
  if (isReleased && player.isGrabPending) player.throwWhenGrabbed = true;

  if (player.windupLeft > 0) {
    player.windupLeft -= 1;
    if (player.windupLeft === 0) throwHeld(world, player);
  } else if (isReleased && player.held !== null) {
    startWindup(world, player);
  }

  if (isPressed && player.life.kind === "alive" && player.held === null) {
    tryGrab(world, player);
  }

  if (player.life.kind === "alive" && player.windupLeft === 0) {
    move(world, player, input);
  }
}

/** つかまれている。抜け出せない時間が過ぎてから、決まった回数だけ連打すると抜け出す */
function mashToEscape(world: World, player: Player): void {
  if (player.escapeLockLeft > 0) return;
  player.escapePresses += 1;
  if (player.escapePresses < world.config.player.escapePresses) return;
  player.escapePresses = 0;
  submit(world, { kind: "escape", playerId: player.id });
}

function startWindup(world: World, player: Player): void {
  player.windupLeft = world.config.player.windupTicks;
  if (player.windupLeft <= 0) throwHeld(world, player);
}

function move(world: World, player: Player, input: PlayerInput): void {
  const length = Math.hypot(input.moveX, input.moveY);
  if (length === 0) return;
  const scale = Math.min(1, length) / length;
  const dx = input.moveX * scale;
  const dy = input.moveY * scale;
  const speed = moveSpeed(world, player);
  const radius = world.config.player.radius;
  moveCircle(world.terrain, player, dx * speed, dy * speed, radius);
  pushOutOfBase(world, player, radius);
  const { width, height } = world.terrain;
  player.x = clamp(player.x, radius, width - radius);
  player.y = clamp(player.y, radius, height - radius);
  player.facingX = input.moveX / length;
  player.facingY = input.moveY / length;
}

/** 予兆・復活待ち・無敵・抜け出せない時間を進める */
export function updateLives(world: World): void {
  for (const player of world.players) {
    if (player.invincibleLeft > 0) player.invincibleLeft -= 1;
    if (player.carry.kind === "held" && player.escapeLockLeft > 0) {
      player.escapeLockLeft -= 1;
    }
    const { life } = player;
    if (life.kind === "telegraph") {
      life.ticksLeft -= 1;
      if (life.ticksLeft <= 0) selfDestruct(world, player);
    } else if (life.kind === "dead") {
      life.ticksLeft -= 1;
      if (life.ticksLeft <= 0) respawn(world, player);
    }
  }
}

function selfDestruct(world: World, player: Player): void {
  dropHeld(world, player);
  releaseFromHolderOf(world, player);
  player.windupLeft = 0;
  player.isGrabPending = false;
  player.throwWhenGrabbed = false;
  player.life = { kind: "dead", ticksLeft: respawnTicks(world, player) };
  explode(world, {
    x: player.x,
    y: player.y,
    ...selfDestructBlast(world, player),
  });
}

export function respawn(world: World, player: Player): void {
  const at = respawnPoint(world, player);
  Object.assign(player, {
    x: at.x,
    y: at.y,
    prevX: at.x,
    prevY: at.y,
    vx: 0,
    vy: 0,
  });
  player.life = { kind: "alive" };
  player.invincibleLeft = world.config.player.invincibleTicks;
}

/** つかまれたまま自爆したら、つかんでいた人の手は空になる。飛んでいたら止まる */
function releaseFromHolderOf(world: World, player: Player): void {
  if (player.carry.kind === "held") {
    const holderId = player.carry.holderId;
    const holder = world.players.find((p) => p.id === holderId);
    if (holder?.held?.kind === "player" && holder.held.id === player.id) {
      holder.held = null;
    }
  }
  player.carry = { kind: "free" };
  player.z = 0;
}

/** 敵にぶつかったら自爆の予兆。つかまれている敵・飛んでいる敵はここでは見ない */
export function hitPlayersWithEnemies(world: World): void {
  const r = world.config.player.radius;
  for (const player of world.players) {
    if (!isVulnerable(player) || player.carry.kind !== "free") continue;
    if (!isLocal(world, player.id)) continue;
    const isTouching = world.enemies.some(
      (enemy) =>
        enemy.carry.kind === "free" &&
        circlesOverlap(
          player.x,
          player.y,
          r,
          enemy.x,
          enemy.y,
          enemyRadius(world, enemy),
        ),
    );
    if (isTouching) startTelegraph(world, player);
  }
}

/**
 * 触れたお金を拾う。拾ったかは本人の画面が決める(docs/ARCHITECTURE.md の「お金」)。
 * 所持金はホストが足す。参加者は返事を待たずに、自分の画面では先に足しておく
 */
export function pickCoins(world: World): void {
  const reach = world.config.player.radius + world.config.coinPickupRadius;
  for (const player of world.players) {
    if (player.life.kind === "dead" || !isLocal(world, player.id)) continue;
    if (player.carry.kind !== "free") continue;
    for (const coin of [...world.coins]) {
      if (!circlesOverlap(player.x, player.y, reach, coin.x, coin.y, 0))
        continue;
      world.coins.splice(world.coins.indexOf(coin), 1);
      if (world.role === "client") player.money += coin.value;
      submit(world, {
        kind: "coin",
        playerId: player.id,
        coinId: coin.id,
        value: coin.value,
      });
      world.events.push({
        kind: "coinPicked",
        playerId: player.id,
        value: coin.value,
      });
    }
  }
}
