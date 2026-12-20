import {
  directionTo,
  distance,
  isTouching,
  moveBody,
  steerAround,
} from "./geometry";
import { randomSpot } from "./money";
import { isExposed, killPlayer } from "./players";
import type { Collector, Enemy, Player, Point, World } from "./types";

/** 夜の始めに、これから現れる敵を決める */
export function scheduleEnemies(world: World): void {
  const { collector, fakeMoney } = world.config;
  world.arrivals.push({
    kind: "collector",
    ticksLeft: collector.firstAppearTicks,
  });
  for (let i = 0; i < fakeMoney.count; i++) arrive(world, "fakeMoney");
}

function arrive(world: World, kind: Enemy["kind"]): void {
  const at = kind === "collector" ? randomEdge(world) : fakeMoneySpot(world);
  if (at === null) return;
  const body = { id: world.nextId++, ...at, prevX: at.x, prevY: at.y };
  world.enemies.push(
    kind === "collector"
      ? {
          ...body,
          kind,
          targetId: null,
          restLeft: 0,
          wanderTo: randomEdge(world),
        }
      : { ...body, kind },
  );
}

function fakeMoneySpot(world: World): Point | null {
  const { minDistance, maxDistance } = world.config.fakeMoney;
  return randomSpot(world, minDistance, maxDistance);
}

/** マップの端のどこか */
function randomEdge(world: World): Point {
  const { width, height } = world.config.map;
  const { radius } = world.config.collector;
  const along = world.rng.next();
  switch (world.rng.nextInt(0, 4)) {
    case 0:
      return { x: along * width, y: radius };
    case 1:
      return { x: along * width, y: height - radius };
    case 2:
      return { x: radius, y: along * height };
    default:
      return { x: width - radius, y: along * height };
  }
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
  // 巣穴の前に居座らないよう、誰も追わない間は端へ歩く
  if (distance(enemy, enemy.wanderTo) < collector.radius * 2) {
    enemy.wanderTo = randomEdge(world);
  }
  walk(world, enemy, enemy.wanderTo, collector.wanderSpeed);
}

function walk(world: World, enemy: Collector, to: Point, speed: number): void {
  const { map, collector } = world.config;
  // 巣穴には入れない
  const obstacles = [...map.rocks, map.nest];
  const direction = steerAround(
    enemy,
    directionTo(enemy, to),
    collector.radius,
    obstacles,
  );
  const step = Math.min(speed, distance(enemy, to));
  moveBody(
    enemy,
    { x: direction.x * step, y: direction.y * step },
    collector.radius,
    map,
    obstacles,
  );
}
