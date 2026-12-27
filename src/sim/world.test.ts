import { describe, expect, it } from "vitest";
import { botInput } from "./bot";
import { defaultConfig } from "./config";
import { worldHash } from "./hash";
import type { Enemy, World } from "./types";
import { NO_INPUT, createWorld, step } from "./world";

/** 群れが出ず、誰も歩かず回らない世界。数値はテストの中で決める */
function stillWorld(playerCount: number): World {
  const config = defaultConfig();
  config.arena = { width: 400, height: 400, wall: 0 };
  Object.assign(config.player, {
    radius: 5,
    speed: 0,
    turnSpeed: 0,
    reviveDistance: 12,
    graceTicks: 5,
  });
  Object.assign(config.bomb, { radius: 3, speed: 4, cooldownTicks: 10 });
  config.blast = {
    radius: 30,
    launchDistance: 60,
    flightTicks: 10,
    landingReach: 0,
  };
  Object.assign(config.enemy, {
    radius: 5,
    speedStart: 0,
    speedEnd: 0,
    fleeSpeed: 0,
  });
  config.wave.firstTick = 1e9;
  config.match.durationTicks = 1000;
  const world = createWorld(1, playerCount, config);
  // 互いに影響しない所へ離しておく
  for (const player of world.players) {
    Object.assign(player, { x: 20 + player.id * 120, y: 380, angle: 0 });
  }
  return world;
}

function addEnemy(world: World, x: number, y: number): Enemy {
  const enemy: Enemy = {
    kind: "enemy",
    id: world.nextId++,
    x,
    y,
    prevX: x,
    prevY: y,
    radius: 5,
    flight: null,
    isDown: false,
    isFleeing: false,
  };
  world.enemies.push(enemy);
  return enemy;
}

function run(world: World, ticks: number): World["events"] {
  const events: World["events"] = [];
  for (let i = 0; i < ticks; i++) {
    step(world, []);
    events.push(...world.events);
  }
  return events;
}

function player(world: World, id: number): World["players"][number] {
  const found = world.players[id];
  if (found === undefined) throw new Error(`プレイヤー ${String(id)} がいない`);
  return found;
}

/** (x, y) で、右向きに転がる爆弾をその場で爆発させる */
function placeBomb(world: World, x: number, y: number, ownerId = 0): void {
  world.bombs.push({
    id: world.nextId++,
    x: x - 4,
    y,
    prevX: x - 4,
    prevY: y,
    vx: 4,
    vy: 0,
    ownerId,
    hasLeftOwner: true,
  });
}

describe("操作", () => {
  it("止まっている間は回り続け、ボタンを押している間だけ、回らずに進む", () => {
    const world = stillWorld(1);
    Object.assign(world.config.player, { speed: 2, turnSpeed: 0.1 });
    const me = player(world, 0);
    step(world, [{ isMoving: true, isFirePressed: false }]);
    expect(me.x).toBe(22);
    expect(me.angle).toBe(0);
    step(world, [NO_INPUT]);
    expect(me.x).toBe(22);
    expect(me.angle).toBeCloseTo(0.1);
  });

  it("爆弾は、待ち時間が終わるまで次を転がせない", () => {
    const world = stillWorld(1);
    const fire = [{ isMoving: false, isFirePressed: true }];
    for (let i = 0; i < 10; i++) step(world, fire);
    expect(world.bombs).toHaveLength(1);
    step(world, fire);
    expect(world.bombs).toHaveLength(2);
  });
});

describe("爆弾", () => {
  it("転がした瞬間は、本人に当たらない", () => {
    const world = stillWorld(1);
    step(world, [{ isMoving: false, isFirePressed: true }]);
    const events = run(world, 5);
    expect(events).toHaveLength(0);
    expect(world.bombs).toHaveLength(1);
  });

  it("壁で跳ね返り、戻ってきたら本人にも当たる", () => {
    const world = stillWorld(1);
    Object.assign(player(world, 0), { x: 340, y: 200 });
    step(world, [{ isMoving: false, isFirePressed: true }]);
    const kinds = run(world, 40).map((event) => event.kind);
    expect(kinds).toEqual(["bounced", "exploded"]);
    expect(player(world, 0).isDown).toBe(false);
  });
});

describe("爆風", () => {
  it("敵も味方も、同じ距離だけ吹き飛び、爆風では倒れない", () => {
    const world = stillWorld(2);
    const friend = player(world, 1);
    Object.assign(friend, { x: 193, y: 200 });
    const enemy = addEnemy(world, 207, 200);
    placeBomb(world, 200, 200);
    run(world, 11);
    expect(friend.x).toBeCloseTo(133);
    expect(enemy.x).toBeCloseTo(267);
    expect(friend.isDown).toBe(false);
    expect(world.enemies).toHaveLength(1);
  });

  it("飛んだ先に敵がいると、両方倒れる", () => {
    const world = stillWorld(1);
    addEnemy(world, 210, 200);
    addEnemy(world, 270, 200);
    placeBomb(world, 200, 200);
    run(world, 12);
    expect(world.enemies).toHaveLength(0);
    expect(player(world, 0).stats.enemiesDowned).toBe(2);
  });

  it("飛んだ先に味方がいると、両方倒れる", () => {
    const world = stillWorld(3);
    Object.assign(player(world, 1), { x: 210, y: 200 });
    Object.assign(player(world, 2), { x: 270, y: 200 });
    placeBomb(world, 200, 200);
    run(world, 12);
    expect(player(world, 1).isDown).toBe(true);
    expect(player(world, 2).isDown).toBe(true);
    expect(player(world, 0).stats.friendsDowned).toBe(2);
  });

  it("飛んでいる間は、敵の上を越えられる", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    Object.assign(me, { x: 210, y: 200 });
    addEnemy(world, 245, 200);
    placeBomb(world, 200, 200);
    run(world, 12);
    expect(me.x).toBeCloseTo(270);
    expect(me.isDown).toBe(false);
  });

  it("倒れている味方も飛ぶ", () => {
    const world = stillWorld(2);
    const friend = player(world, 1);
    Object.assign(friend, { x: 220, y: 200, isDown: true });
    addEnemy(world, 205, 200);
    placeBomb(world, 200, 200);
    run(world, 11);
    expect(friend.x).toBeCloseTo(280);
  });
});

describe("倒れる、復活する", () => {
  it("歩いている敵に触れると倒れ、仲間が触れると復活する", () => {
    const world = stillWorld(2);
    const me = player(world, 0);
    addEnemy(world, me.x + 8, me.y);
    step(world, []);
    expect(me.isDown).toBe(true);
    world.enemies = [];
    Object.assign(player(world, 1), { x: me.x + 11, y: me.y });
    step(world, []);
    expect(me.isDown).toBe(false);
    expect(player(world, 1).stats.revives).toBe(1);
  });

  it("復活した直後は、敵に触れても倒れない", () => {
    const world = stillWorld(2);
    const me = player(world, 0);
    me.isDown = true;
    addEnemy(world, me.x - 9, me.y);
    Object.assign(player(world, 1), { x: me.x + 11, y: me.y });
    step(world, []);
    expect(me.isDown).toBe(false);
    run(world, 5);
    expect(me.isDown).toBe(true);
  });
});

describe("はぐれた敵", () => {
  it("1 匹だけになると逃げ、画面の外で消えて、次の群れに加わる", () => {
    const world = stillWorld(1);
    world.config.enemy.fleeSpeed = 5;
    addEnemy(world, 200, 100);
    run(world, 60);
    expect(world.enemies).toHaveLength(0);
    expect(world.returningEnemies).toBe(1);
  });

  it("まわりに仲間がいれば逃げない", () => {
    const world = stillWorld(1);
    for (const x of [190, 202, 214]) addEnemy(world, x, 100);
    step(world, []);
    expect(world.enemies.some((enemy) => enemy.isFleeing)).toBe(false);
  });
});

describe("勝ち負け", () => {
  it("全員が倒れたら負け", () => {
    const world = stillWorld(2);
    for (const each of world.players) each.isDown = true;
    step(world, []);
    expect(world.outcome).toBe("lost");
  });

  it("時間まで 1 人でも立っていれば勝ち", () => {
    const world = stillWorld(2);
    player(world, 0).isDown = true;
    run(world, 1000);
    expect(world.outcome).toBe("won");
  });
});

it("同じシードと同じ入力なら、同じ世界になる", () => {
  const play = (): number => {
    const world = createWorld(42, 4);
    for (let i = 0; i < 3000; i++) {
      step(
        world,
        world.players.map((each) => botInput(world, each)),
      );
    }
    return worldHash(world);
  };
  expect(play()).toBe(play());
});
