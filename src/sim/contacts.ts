import { endFlight } from "./explosion";
import { directionTo, distance, isTouching } from "./geometry";
import { pushPlayer, speedOf } from "./roll";
import type { Player, World } from "./types";

/** 火が消えていない */
export const isUp = (player: Player): boolean => player.mode !== "down";

/** 転がる体で、触れた敵をすべて倒す。1 匹ごとに遅くなる */
function ramEnemies(world: World, player: Player): void {
  const { enemyKeep } = world.config.roll;
  const hit = new Set(
    world.enemies.filter((enemy) => isTouching(player, enemy)),
  );
  if (hit.size === 0) return;
  for (const { x, y } of hit) {
    player.vx *= enemyKeep;
    player.vy *= enemyKeep;
    world.events.push({ kind: "rammed", x, y, playerId: player.id });
    world.events.push({ kind: "enemyDown", x, y, byId: player.id });
  }
  player.stats.enemiesDowned += hit.size;
  world.enemies = world.enemies.filter((enemy) => !hit.has(enemy));
}

function downPlayer(world: World, player: Player): void {
  const byId = player.blame?.id ?? null;
  player.mode = "down";
  player.hitstop = world.config.hitstop.downTicks;
  player.buffer = 0;
  player.isHolding = false;
  player.walkVx = 0;
  player.walkVy = 0;
  player.stats.downs += 1;
  const pusher = byId === null ? undefined : world.players[byId];
  if (pusher !== undefined) pusher.stats.friendsDowned += 1;
  const { x, y } = player;
  world.events.push({ kind: "playerDown", x, y, playerId: player.id, byId });
}

/** 転がっていれば敵を倒し(遅くなって止まれば、火がついた人は誘爆する)、歩いていれば火が消える */
export function touchEnemies(world: World): void {
  const { hurtInset } = world.config.player;
  for (const player of world.players) {
    if (player.hitstop > 0) continue;
    if (player.mode === "rolling" || player.mode === "lit") {
      ramEnemies(world, player);
      if (speedOf(player) < world.config.roll.stopSpeed) {
        endFlight(world, player);
      }
    } else if (
      player.mode === "walking" &&
      player.grace === 0 &&
      // 離したのに爆発する前に倒れる、を作らない
      player.windup === 0
    ) {
      const isCaught = world.enemies.some(
        (enemy) =>
          distance(player, enemy) <= player.radius + enemy.radius - hurtInset,
      );
      if (isCaught) downPlayer(world, player);
    }
  }
}

/** タワーに届いた敵が、少しずつ削る */
export function touchTower(world: World): void {
  const { tower } = world;
  const { x, y, radius, reach, damagePerEnemy } = world.config.tower;
  const attackers = world.enemies.filter(
    (enemy) => distance(enemy, { x, y }) <= radius + enemy.radius + reach,
  ).length;
  tower.isAttacked = attackers > 0;
  tower.hp = Math.max(0, tower.hp - attackers * damagePerEnemy);
  if (tower.hp === 0) world.events.push({ kind: "towerDown", x, y });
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
  const up = world.players.filter(
    (player) => isUp(player) && player.hitstop === 0,
  );
  for (const [index, a] of up.entries()) {
    for (const b of up.slice(index + 1)) {
      if (a.mode === "walking" && b.mode === "walking") continue;
      if (isTouching(a, b)) clash(world, a, b);
    }
  }
}
