import { isUp } from "./contacts";
import { canExplode } from "./recharge";
import { angleBetween, angleTo, distance, nearest } from "./geometry";
import type { Player, PlayerInput, Point, World } from "./types";
import { NO_INPUT } from "./world";

/** 人数合わせの自動操作。上手くはなく、人と同じ 3 つのキーだけで動く */
const BOT = {
  /** これだけの tick ごとにしか判断しない。人の反応の遅さの代わり */
  thinkTicks: 9,
  /** 爆風の中にこれだけ集まったら爆発する */
  wantedKills: 4,
  /** これより近い敵がいたら、数が足りなくても爆発する */
  panicDistance: 20,
  /** これより近い敵がいたら、離れるほうを向く */
  dangerDistance: 60,
  /** 転がった先として見る距離 */
  rollDistance: 85,
  /** 転がった先に敵がこれより多いと避ける */
  tooMany: 9,
  /** 向きのずれがこれより小さければ、回らない */
  aimTolerance: 0.12,
  /** 向きのずれがこれより小さければ、爆発する */
  goTolerance: 0.5,
  /** 遠くまで回らないといけない向きを避ける強さ。敵の数に換算する */
  turnCost: 1.5,
  /** 用がなければ、中心からこの距離まで戻って止まる */
  restDistance: 70,
};

/** 転がる先の候補の数 */
const DIRECTION_COUNT = 8;

const countEnemies = (world: World, at: Point, radius: number): number =>
  world.enemies.filter((enemy) => distance(at, enemy) <= radius).length;

const toward = (from: Point, target: Point): number =>
  angleTo({ x: target.x - from.x, y: target.y - from.y });

/** 敵がほどよくいて、壁の外でないほうへ転がる。急ぐ行き先があれば、そちらを優先する */
function chooseRoll(
  world: World,
  player: Player,
  urgent: Point | null,
): number {
  if (urgent !== null) return toward(player, urgent);
  const { width, height } = world.config.arena;
  let best = player.angle;
  let bestScore = -Infinity;
  for (let i = 0; i < DIRECTION_COUNT; i++) {
    const angle = (i / DIRECTION_COUNT) * Math.PI * 2;
    const x = player.x + Math.cos(angle) * BOT.rollDistance;
    const y = player.y + Math.sin(angle) * BOT.rollDistance;
    const crowd = countEnemies(world, { x, y }, world.config.explosion.radius);
    const isOutside = x < 0 || y < 0 || x > width || y > height;
    const score =
      (crowd > BOT.tooMany ? -crowd : crowd) -
      (isOutside ? BOT.tooMany : 0) -
      Math.abs(angleBetween(player.angle, angle)) * BOT.turnCost;
    if (score <= bestScore) continue;
    best = angle;
    bestScore = score;
  }
  return best;
}

/** 歩いて行きたい向き。なければ null */
function chooseWalk(
  world: World,
  player: Player,
  urgent: Point | null,
): number | null {
  const enemy = nearest(player, world.enemies);
  if (enemy !== null && distance(player, enemy) < BOT.dangerDistance) {
    return toward(enemy, player);
  }
  if (urgent !== null) return toward(player, urgent);
  const { width, height } = world.config.arena;
  const center = { x: width / 2, y: height / 2 };
  return distance(player, center) > BOT.restDistance
    ? toward(player, center)
    : null;
}

export function botInput(world: World, player: Player): PlayerInput {
  // 前兆の間は、狙った向きを保つ
  if (!isUp(player) || player.windup > 0) return NO_INPUT;
  const friend = nearest(
    player,
    world.players.filter(({ mode }) => mode === "down"),
  );
  const canThink = (world.tick + player.id * 2) % BOT.thinkTicks === 0;
  const { radius } = world.config.explosion;
  const enemy = nearest(player, world.enemies);
  const isPanicking =
    enemy !== null && distance(player, enemy) < BOT.panicDistance;
  const { tower } = world.config;
  const { isAttacked } = world.tower;
  const isAtTower = distance(player, tower) < radius;
  // 倒れた仲間がいなければ、削られているタワーへ戻る
  const urgent = friend ?? (isAttacked && !isAtTower ? tower : null);
  // タワーのそばでは、少なくても倒す
  const wantedKills = isAttacked && isAtTower ? 1 : BOT.wantedKills;
  const isWorthIt =
    countEnemies(world, player, radius) >= wantedKills || urgent !== null;

  const wantsRoll = canExplode(player) && (isWorthIt || isPanicking);
  const goal = wantsRoll
    ? chooseRoll(world, player, urgent)
    : chooseWalk(world, player, urgent);
  if (goal === null) return NO_INPUT;
  const off = angleBetween(player.angle, goal);
  const isAimed = Math.abs(off) < BOT.goTolerance;
  return {
    turn: Math.abs(off) < BOT.aimTolerance ? 0 : Math.sign(off),
    // 追い詰められたら、狙いきれなくても爆発する
    // 考える tick は続かないので、次の tick に必ず離し、そこで爆発する
    isFireHeld: wantsRoll && canThink && (isAimed || isPanicking),
  };
}
