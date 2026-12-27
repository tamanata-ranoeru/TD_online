import { isUp } from "./contacts";
import { canExplode } from "./recharge";
import { angleTo, distance, nearest } from "./geometry";
import type { Player, PlayerInput, Point, World } from "./types";
import { NO_INPUT } from "./world";

/** 人数合わせの自動操作。上手くはなく、人と同じ 8 方向とボタン 1 つだけで動く */
const BOT = {
  /** これだけの tick ごとにしか判断しない。人の反応の遅さの代わり */
  thinkTicks: 9,
  /** 爆風の中にこれだけ集まったら爆発する */
  wantedKills: 4,
  /** これより近い敵がいたら、数が足りなくても爆発する */
  panicDistance: 20,
  /** これより近い敵からは、歩いて離れる */
  dangerDistance: 60,
  /** 転がった先として見る距離 */
  rollDistance: 85,
  /** 転がった先に敵がこれより多いと避ける */
  tooMany: 9,
  /** 用がなければ、中心からこの距離まで戻って止まる */
  restDistance: 70,
};

const DIRECTIONS: readonly Point[] = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].map((y) => ({ x, y })).filter(({ y }) => x !== 0 || y !== 0),
);

const countEnemies = (world: World, at: Point, radius: number): number =>
  world.enemies.filter((enemy) => distance(at, enemy) <= radius).length;

/** 8 方向のうち、target にいちばん近い向き */
function toward(from: Point, target: Point): Point {
  const step = Math.PI / 4;
  const angle =
    Math.round(angleTo({ x: target.x - from.x, y: target.y - from.y }) / step) *
    step;
  return { x: Math.round(Math.cos(angle)), y: Math.round(Math.sin(angle)) };
}

/** 敵がほどよくいて、壁の外でないほうへ転がる。火の消えた仲間がいれば、そちらを優先する */
function chooseRoll(world: World, player: Player, friend: Point | null): Point {
  if (friend !== null) return toward(player, friend);
  const { width, height } = world.config.arena;
  let best: Point = { x: 1, y: 0 };
  let bestScore = -Infinity;
  for (const direction of DIRECTIONS) {
    const length = Math.hypot(direction.x, direction.y);
    const x = player.x + (direction.x / length) * BOT.rollDistance;
    const y = player.y + (direction.y / length) * BOT.rollDistance;
    const crowd = countEnemies(world, { x, y }, world.config.explosion.radius);
    const isOutside = x < 0 || y < 0 || x > width || y > height;
    const score =
      (crowd > BOT.tooMany ? -crowd : crowd) - (isOutside ? BOT.tooMany : 0);
    if (score <= bestScore) continue;
    best = direction;
    bestScore = score;
  }
  return best;
}

function chooseWalk(world: World, player: Player, friend: Point | null): Point {
  const enemy = nearest(player, world.enemies);
  if (enemy !== null && distance(player, enemy) < BOT.dangerDistance) {
    return toward(enemy, player);
  }
  if (friend !== null) return toward(player, friend);
  const { width, height } = world.config.arena;
  const center = { x: width / 2, y: height / 2 };
  return distance(player, center) > BOT.restDistance
    ? toward(player, center)
    : NO_INPUT;
}

export function botInput(world: World, player: Player): PlayerInput {
  if (!isUp(player)) return NO_INPUT;
  const friend = nearest(
    player,
    world.players.filter(({ mode }) => mode === "down"),
  );
  const canThink = (world.tick + player.id * 2) % BOT.thinkTicks === 0;
  const { radius } = world.config.explosion;
  const enemy = nearest(player, world.enemies);
  const isWorthIt =
    countEnemies(world, player, radius) >= BOT.wantedKills ||
    (enemy !== null && distance(player, enemy) < BOT.panicDistance) ||
    (friend !== null && distance(player, friend) < radius);
  if (canThink && canExplode(player) && isWorthIt) {
    const { x, y } = chooseRoll(world, player, friend);
    return { x, y, isFirePressed: true };
  }
  const { x, y } = chooseWalk(world, player, friend);
  return { x, y, isFirePressed: false };
}
