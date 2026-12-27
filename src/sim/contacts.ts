import { rekindle } from "./explosion";
import { directionTo, distance, isTouching } from "./geometry";
import { pushPlayer, speedOf, stopRolling } from "./roll";
import type { Enemy, Player, World } from "./types";

/** 火がついていて、自分で動ける */
export const isUp = (player: Player): boolean =>
  player.mode === "walking" || player.mode === "rolling";

function knockEnemy(world: World, player: Player, enemy: Enemy): void {
  const { speedRatio, minSpeed, ticks } = world.config.knock;
  const { enemyKeep } = world.config.roll;
  const out = directionTo(player, enemy, { x: 1, y: 0 });
  const speed = Math.max(minSpeed, speedOf(player) * speedRatio);
  enemy.vx = out.x * speed;
  enemy.vy = out.y * speed;
  enemy.knocked = ticks;
  player.vx *= enemyKeep;
  player.vy *= enemyKeep;
  player.lateAim = 0;
  const { x, y } = enemy;
  world.events.push({ kind: "knocked", x, y, playerId: player.id });
}

function downPlayer(world: World, player: Player): void {
  const byId = player.blame?.id ?? null;
  player.mode = "down";
  player.buffer = 0;
  player.chain = 0;
  player.stats.downs += 1;
  const pusher = byId === null ? undefined : world.players[byId];
  if (pusher !== undefined) pusher.stats.friendsDowned += 1;
  const { x, y } = player;
  world.events.push({ kind: "playerDown", x, y, playerId: player.id, byId });
}

/** 転がっていれば敵を弾き、歩いていれば火が消える */
export function touchEnemies(world: World): void {
  const { hurtInset } = world.config.player;
  for (const player of world.players) {
    if (player.mode === "rolling") {
      for (const enemy of world.enemies) {
        if (enemy.knocked > 0 || !isTouching(player, enemy)) continue;
        knockEnemy(world, player, enemy);
      }
      if (speedOf(player) < world.config.roll.stopSpeed) {
        stopRolling(world, player);
      }
    } else if (player.mode === "walking" && player.grace === 0) {
      const isCaught = world.enemies.some(
        (enemy) =>
          enemy.knocked === 0 &&
          distance(player, enemy) <= player.radius + enemy.radius - hurtInset,
      );
      if (isCaught) downPlayer(world, player);
    }
  }
}

/** ビリヤードの玉のように、ぶつかった向きの速さを渡し合う */
function clash(world: World, a: Player, b: Player): void {
  const out = directionTo(a, b, { x: 1, y: 0 });
  const speedA = a.vx * out.x + a.vy * out.y;
  const speedB = b.vx * out.x + b.vy * out.y;
  // 離れていくところなら、もうぶつかった後
  if (speedA <= speedB) return;

  const { friendGive, friendKeep, friendMinSpeed } = world.config.roll;
  const change = (body: Player, from: number, to: number): void => {
    body.vx += (to - from) * out.x;
    body.vy += (to - from) * out.y;
  };
  change(a, speedA, speedA * friendKeep + speedB * friendGive);
  change(b, speedB, speedB * friendKeep + speedA * friendGive);

  const wasWalking = [a, b].filter(({ mode }) => mode === "walking");
  pushPlayer(world, a, b.id);
  pushPlayer(world, b, a.id);
  for (const body of wasWalking) {
    const sign = body === b ? 1 : -1;
    const speed = Math.max(friendMinSpeed, speedOf(body));
    body.vx = out.x * sign * speed;
    body.vy = out.y * sign * speed;
  }
  const { x, y } = b;
  world.events.push({ kind: "clashed", x, y });
}

export function touchFriends(world: World): void {
  const up = world.players.filter(isUp);
  for (const [index, a] of up.entries()) {
    for (const b of up.slice(index + 1)) {
      if (a.mode === "walking" && b.mode === "walking") continue;
      if (isTouching(a, b)) clash(world, a, b);
    }
  }
}

/** 火がつき直した仲間は、敵か味方に当たると爆発する */
export function touchLitPlayers(world: World): void {
  const { fuseTicks } = world.config.rekindle;
  for (const player of world.players) {
    if (player.mode !== "lit" || player.litTicks < fuseTicks) continue;
    const others = [...world.players.filter(isUp), ...world.enemies];
    if (others.some((other) => isTouching(player, other))) {
      rekindle(world, player);
    }
  }
}
