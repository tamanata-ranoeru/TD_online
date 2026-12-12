import { circlesOverlap, enemyRadius } from "./collision";
import { explode } from "./explosions";
import { clamp } from "./flight";
import { isVulnerable, startTelegraph } from "./life";
import { moveSpeed, respawnTicks, selfDestructBlast } from "./stats";
import { dropHeld, throwHeld, tryGrab } from "./throwing";
import type { Player, PlayerInput, World } from "./types";

/** 復活する場所。拠点の上 */
export function respawnPoint(
  world: World,
  player: Player,
): { x: number; y: number } {
  const spread = world.config.player.radius * 3;
  const offset = (player.id - (world.players.length - 1) / 2) * spread;
  return {
    x: world.base.x + offset,
    y: world.base.y - world.config.base.radius - world.config.player.radius * 2,
  };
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
  const isPressed = input.isButtonDown && !player.wasButtonDown;
  const isReleased = !input.isButtonDown && player.wasButtonDown;
  player.wasButtonDown = input.isButtonDown;
  if (player.life.kind === "dead" || player.carry.kind !== "free") return;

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
  const { width, height } = world.config.field;
  player.x = clamp(player.x + dx * speed, 0, width);
  player.y = clamp(player.y + dy * speed, 0, height);
  player.facingX = input.moveX / length;
  player.facingY = input.moveY / length;
}

/** 予兆・復活待ち・無敵の時間を進める */
export function updateLives(world: World): void {
  for (const player of world.players) {
    if (player.invincibleLeft > 0) player.invincibleLeft -= 1;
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
  player.windupLeft = 0;
  player.life = { kind: "dead", ticksLeft: respawnTicks(world, player) };
  explode(world, {
    x: player.x,
    y: player.y,
    ...selfDestructBlast(world, player),
  });
}

export function respawn(world: World, player: Player): void {
  const at = respawnPoint(world, player);
  Object.assign(player, { x: at.x, y: at.y, prevX: at.x, prevY: at.y });
  player.life = { kind: "alive" };
  player.invincibleLeft = world.config.player.invincibleTicks;
}

/** 敵にぶつかったら自爆の予兆。つかまれている敵・飛んでいる敵はここでは見ない */
export function hitPlayersWithEnemies(world: World): void {
  const r = world.config.player.radius;
  for (const player of world.players) {
    if (!isVulnerable(player) || player.carry.kind !== "free") continue;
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

/** 触れたお金を拾う */
export function pickCoins(world: World): void {
  const reach = world.config.player.radius + world.config.coinPickupRadius;
  for (const player of world.players) {
    if (player.life.kind === "dead") continue;
    for (const coin of [...world.coins]) {
      if (!circlesOverlap(player.x, player.y, reach, coin.x, coin.y, 0))
        continue;
      world.coins.splice(world.coins.indexOf(coin), 1);
      player.money += coin.value;
      world.events.push({
        kind: "coinPicked",
        playerId: player.id,
        value: coin.value,
      });
    }
  }
}
