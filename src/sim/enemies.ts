import { hitDoorAt } from "./doors";
import {
  distance,
  isTouching,
  moveBody,
  pushOut,
  steerAround,
} from "./geometry";
import { tileAt } from "./map";
import { randomSpot } from "./money";
import { pathDirection } from "./path";
import { isExposed, killPlayer } from "./players";
import type { Collector, Enemy, Player, Point, World } from "./types";

/** 夜の始めに、これから現れる敵を決める */
export function scheduleEnemies(world: World): void {
  const { collector, fakeMoney } = world.config;
  for (const ticksLeft of collector.appearTicks) {
    world.arrivals.push({ kind: "collector", ticksLeft });
  }
  for (let i = 0; i < fakeMoney.count; i++) arrive(world, "fakeMoney");
}

/** 取り立て屋が現れ、誰も追わないときに歩き回る深さ。巣穴の前には居座らない */
const WANDER_DEPTH = 0.6;

const wanderSpot = (world: World): Point | null =>
  randomSpot(world, WANDER_DEPTH, 1);

function arrive(world: World, kind: Enemy["kind"]): void {
  const { minDepth, maxDepth } = world.config.fakeMoney;
  const at =
    kind === "collector"
      ? wanderSpot(world)
      : randomSpot(world, minDepth, maxDepth);
  if (at === null) return;
  const body = { id: world.nextId++, ...at, prevX: at.x, prevY: at.y };
  world.enemies.push(
    kind === "collector"
      ? { ...body, kind, targetId: null, restLeft: 0, wanderTo: at }
      : { ...body, kind },
  );
}

/** いなくなり、しばらくすると別の場所に現れる */
function removeEnemy(world: World, enemy: Enemy): void {
  world.enemies = world.enemies.filter((e) => e !== enemy);
  world.arrivals.push({
    kind: enemy.kind,
    ticksLeft: world.config[enemy.kind].returnTicks,
  });
}

export function repelEnemy(world: World, enemy: Enemy): void {
  removeEnemy(world, enemy);
  const { x, y } = enemy;
  world.events.push({ kind: "repelled", enemy: enemy.kind, x, y });
}

export function updateEnemies(world: World): void {
  for (const arrival of world.arrivals) arrival.ticksLeft -= 1;
  const due = world.arrivals.filter((a) => a.ticksLeft <= 0);
  world.arrivals = world.arrivals.filter((a) => a.ticksLeft > 0);
  for (const { kind } of due) arrive(world, kind);

  for (const enemy of [...world.enemies]) {
    if (enemy.kind === "collector") moveCollector(world, enemy);
    for (const player of world.players) {
      if (!isExposed(world, player)) continue;
      const { radius } = world.config[enemy.kind];
      if (!isTouching(enemy, radius, player, world.config.player.radius)) {
        continue;
      }
      killPlayer(world, player, { kind: enemy.kind });
      if (enemy.kind === "fakeMoney") {
        removeEnemy(world, enemy);
        break;
      }
    }
  }
}

/** 外にいて、一番お金を持っている人。誰も持っていなければ undefined */
function richestPlayer(world: World): Player | undefined {
  let richest: Player | undefined;
  for (const player of world.players) {
    if (player.carried === 0 || !isExposed(world, player)) continue;
    if (richest === undefined || player.carried > richest.carried) {
      richest = player;
    }
  }
  return richest;
}

function moveCollector(world: World, enemy: Collector): void {
  const { collector } = world.config;
  const lost = world.players.find((p) => p.id === enemy.targetId);
  if (lost?.carried === 0) {
    // 追っていた相手が持ち帰ったか、死んだ
    enemy.targetId = null;
    enemy.restLeft = collector.restTicks;
  }
  if (enemy.restLeft > 0) {
    enemy.restLeft -= 1;
    return;
  }
  const target = richestPlayer(world);
  enemy.targetId = target?.id ?? null;
  if (target !== undefined) {
    const speed = Math.min(
      collector.maxChaseSpeed,
      collector.chaseSpeed + target.carried * collector.chaseSpeedPerMoney,
    );
    walk(world, enemy, target, speed);
    return;
  }
  if (distance(enemy, enemy.wanderTo) < collector.radius * 2) {
    enemy.wanderTo = wanderSpot(world) ?? enemy.wanderTo;
  }
  walk(world, enemy, enemy.wanderTo, collector.wanderSpeed);
}

/** 扉を叩ける、体の縁からの距離 */
const DOOR_REACH = 3;

function walk(world: World, enemy: Collector, to: Point, speed: number): void {
  const { map } = world;
  const { radius } = world.config.collector;
  // 巣穴には入れない
  const direction = steerAround(
    enemy,
    pathDirection(map, enemy, to, new Set([tileAt(map, map.nest)])),
    radius,
    map.nest,
  );
  const step = Math.min(speed, distance(enemy, to));
  // 閉まった扉は回り道せず、叩いて破る
  const reach = radius + DOOR_REACH;
  const front = {
    x: enemy.x + direction.x * reach,
    y: enemy.y + direction.y * reach,
  };
  if (hitDoorAt(world, front)) return;
  moveBody(
    enemy,
    { x: direction.x * step, y: direction.y * step },
    radius,
    map,
  );
  pushOut(enemy, radius, map.nest);
}
