import { describe, expect, it } from "vitest";
import { botInput } from "./bot";
import { defaultConfig } from "./config";
import { worldHash } from "./hash";
import type { Enemy, PlayerInput, World } from "./types";
import { NO_INPUT, createWorld, step } from "./world";

const FIRE: PlayerInput = { x: 0, y: 0, isFirePressed: true };
const RIGHT: PlayerInput = { x: 1, y: 0, isFirePressed: false };
const UP: PlayerInput = { x: 0, y: -1, isFirePressed: false };
const UP_RIGHT: PlayerInput = { x: 1, y: -1, isFirePressed: false };

/** 群れが出ず、敵が歩かず、柱のない世界。数値はテストの中で決める */
function stillWorld(playerCount: number): World {
  const config = defaultConfig();
  config.arena = { width: 400, height: 400, wall: 0, pillars: [] };
  Object.assign(config.player, {
    radius: 5,
    walkSpeed: 1,
    hurtInset: 0,
    graceTicks: 3,
    blameTicks: 20,
  });
  config.assist = { bufferTicks: 4, diagonalHoldTicks: 3, lateAimTicks: 3 };
  config.explosion = {
    radius: 30,
    rechargeMode: "single",
    hitRechargeTicks: 10,
    missRechargeTicks: 40,
    stock: { max: 3, rechargeTicks: 50, gapTicks: 5 },
  };
  config.roll = {
    startSpeed: 4,
    stopSpeed: 1,
    keepPerTick: 0.95,
    steerSpeed: 0.02,
    wallKeep: 1,
    enemyKeep: 0.5,
    friendGive: 1,
    friendKeep: 0,
    friendMinSpeed: 2,
  };
  config.rekindle.fuseTicks = 3;
  config.knock = { speedRatio: 1, minSpeed: 3, keepPerTick: 0.9, ticks: 10 };
  Object.assign(config.enemies.walker, {
    radius: 5,
    speedStart: 0,
    speedEnd: 0,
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
    id: world.nextId++,
    type: "walker",
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    radius: 5,
    knocked: 0,
  };
  world.enemies.push(enemy);
  return enemy;
}

/** 全員に同じ入力を ticks 回渡し、起きたことを集める */
function run(
  world: World,
  ticks: number,
  inputs: readonly PlayerInput[] = [],
): World["events"] {
  const events: World["events"] = [];
  for (let i = 0; i < ticks; i++) {
    step(world, inputs);
    events.push(...world.events);
  }
  return events;
}

const kindsOf = (events: World["events"]): string[] =>
  events.map(({ kind }) => kind);

function player(world: World, id: number): World["players"][number] {
  const found = world.players[id];
  if (found === undefined) throw new Error(`プレイヤー ${String(id)} がいない`);
  return found;
}

function put(world: World, id: number, x: number, y: number, angle = 0): void {
  Object.assign(player(world, id), { x, y, angle });
}

describe("歩く", () => {
  it("押した方向へすぐ進み、離すと止まる。斜めも同じ速さ", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    put(world, 0, 200, 200);
    step(world, [UP_RIGHT]);
    expect(Math.hypot(me.x - 200, me.y - 200)).toBeCloseTo(1);
    const { x, y } = me;
    step(world, [NO_INPUT]);
    expect(me).toMatchObject({ x, y });
  });

  it("斜めから片方のキーを先に離しても、少しの間は向きが変わらない", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    step(world, [UP_RIGHT]);
    run(world, 3, [RIGHT]);
    expect(me.angle).toBeCloseTo(-Math.PI / 4);
    step(world, [RIGHT]);
    expect(me.angle).toBeCloseTo(0);
  });
});

describe("爆発と転がり", () => {
  it("爆風の中の敵だけが死に、自分は押した方向へ転がる", () => {
    const world = stillWorld(1);
    put(world, 0, 200, 200);
    addEnemy(world, 180, 200);
    addEnemy(world, 100, 200);
    step(world, [{ ...UP, isFirePressed: true }]);
    const me = player(world, 0);
    expect(world.enemies).toHaveLength(1);
    expect(me.mode).toBe("rolling");
    expect(me.x).toBeCloseTo(200);
    expect(me.y).toBeCloseTo(196);
  });

  it("方向を押していなければ、向いているほうへ転がる", () => {
    const world = stillWorld(1);
    put(world, 0, 200, 200, Math.PI);
    step(world, [FIRE]);
    expect(player(world, 0).x).toBeCloseTo(196);
  });

  it("爆発の直後に方向を押しても、そちらへ転がり直す", () => {
    const world = stillWorld(1);
    put(world, 0, 200, 200);
    step(world, [FIRE]);
    step(world, [UP]);
    const me = player(world, 0);
    expect(me.vx).toBeCloseTo(0);
    expect(me.vy).toBeLessThan(-3);
  });

  it("味方は死なず、爆発の中心から遠ざかる方向へ転がる", () => {
    const world = stillWorld(2);
    put(world, 0, 200, 200);
    put(world, 1, 180, 200);
    step(world, [FIRE]);
    run(world, 3);
    expect(player(world, 1).mode).toBe("rolling");
    expect(player(world, 1).x).toBeLessThan(175);
  });

  it("壁と柱で跳ね返る", () => {
    const world = stillWorld(1);
    world.config.arena.pillars = [{ x: 250, y: 200, radius: 10 }];
    put(world, 0, 225, 200);
    expect(kindsOf(run(world, 5, [FIRE]))).toContain("bounced");
    expect(player(world, 0).vx).toBeLessThan(0);

    const other = stillWorld(1);
    put(other, 0, 390, 200);
    run(other, 5, [FIRE]);
    expect(player(other, 0).vx).toBeLessThan(0);
  });

  it("敵に当たると弾いて遅くなり、倒しも倒れもしない", () => {
    const world = stillWorld(1);
    put(world, 0, 200, 200);
    const enemy = addEnemy(world, 240, 200);
    step(world, [FIRE]);
    const events = run(world, 14);
    expect(kindsOf(events)).toEqual(["knocked"]);
    expect(enemy.x).toBeGreaterThan(245);
    expect(player(world, 0).mode).not.toBe("down");
    expect(player(world, 0).vx).toBeLessThan(2);
  });

  it("味方にぶつかると、相手が転がり、自分は遅くなる", () => {
    const world = stillWorld(2);
    put(world, 0, 200, 200);
    put(world, 1, 240, 200);
    step(world, [FIRE]);
    expect(kindsOf(run(world, 14))).toContain("clashed");
    expect(player(world, 1).x).toBeGreaterThan(245);
    expect(player(world, 1).x).toBeGreaterThan(player(world, 0).x + 10);
  });
});

describe("次の爆発までの時間", () => {
  it("敵を倒せば短く、倒せなければ長い", () => {
    const world = stillWorld(2);
    addEnemy(world, player(world, 1).x, 355);
    step(world, [FIRE, FIRE]);
    expect(player(world, 0).recharge).toBe(40);
    expect(player(world, 1).recharge).toBe(10);
  });

  it("準備ができる少し前に押した分は、できた瞬間に出る", () => {
    const world = stillWorld(1);
    step(world, [FIRE]);
    run(world, 36);
    step(world, [FIRE]);
    expect(kindsOf(run(world, 3))).toContain("exploded");
  });

  it("早すぎれば出ない", () => {
    const world = stillWorld(1);
    step(world, [FIRE]);
    run(world, 20);
    expect(kindsOf(run(world, 1, [FIRE]))).toEqual(["fizzled"]);
    expect(kindsOf(run(world, 25))).not.toContain("exploded");
  });
});

describe("爆発を何回分かためる方式", () => {
  const stockWorld = (): World => {
    const world = stillWorld(1);
    world.config.explosion.rechargeMode = "stock";
    player(world, 0).charges = 3;
    return world;
  };
  const countExplosions = (events: World["events"]): number =>
    kindsOf(events).filter((kind) => kind === "exploded").length;

  it("3 回まで続けて爆発でき、時間で 1 回ずつ戻る", () => {
    const world = stockWorld();
    expect(countExplosions(run(world, 45, [FIRE]))).toBe(3);
    expect(player(world, 0).charges).toBe(0);
    run(world, 10);
    expect(player(world, 0).charges).toBe(1);
    run(world, 150);
    expect(player(world, 0).charges).toBe(3);
  });

  it("敵を倒した爆発は、減らない", () => {
    const world = stockWorld();
    addEnemy(world, 20, 360);
    step(world, [FIRE]);
    expect(world.enemies).toHaveLength(0);
    expect(player(world, 0).charges).toBe(3);
  });
});

describe("火が消える、つき直す", () => {
  it("歩いているときに敵に触れると、火が消えて動けない", () => {
    const world = stillWorld(2);
    const me = player(world, 0);
    addEnemy(world, me.x + 8, me.y);
    step(world, []);
    expect(me.mode).toBe("down");
    const { x } = me;
    run(world, 5, [{ ...RIGHT, isFirePressed: true }]);
    expect(me.x).toBe(x);
  });

  it("止まった直後は、触れられても倒れない", () => {
    const world = stillWorld(2);
    const me = player(world, 0);
    me.grace = 4;
    addEnemy(world, me.x + 8, me.y);
    run(world, 3);
    expect(me.mode).toBe("walking");
    step(world, []);
    expect(me.mode).toBe("down");
  });

  it("仲間の爆風で遠ざかるほうへ転がり、止まったところで爆発して起き上がる", () => {
    const world = stillWorld(2);
    put(world, 0, 200, 200);
    put(world, 1, 220, 200);
    player(world, 1).mode = "down";
    step(world, [{ x: -1, y: 0, isFirePressed: true }]);
    expect(player(world, 1).mode).toBe("lit");
    const events = run(world, 40);
    expect(kindsOf(events)).toEqual(
      expect.arrayContaining(["revived", "exploded"]),
    );
    expect(player(world, 1).x).toBeGreaterThan(260);
    expect(player(world, 1).mode).not.toBe("down");
    expect(player(world, 0).stats.revives).toBe(1);
  });

  it("転がった先で敵に当たると、そこで爆発して敵を倒す", () => {
    const world = stillWorld(2);
    put(world, 0, 200, 200);
    put(world, 1, 220, 200);
    player(world, 1).mode = "down";
    addEnemy(world, 255, 200);
    step(world, [{ x: -1, y: 0, isFirePressed: true }]);
    run(world, 12);
    expect(world.enemies).toHaveLength(0);
    expect(player(world, 1).stats.enemiesDowned).toBe(1);
  });

  it("転がった先で別の仲間に当たると、爆発でその人も転がす", () => {
    const world = stillWorld(3);
    put(world, 0, 200, 200);
    put(world, 1, 220, 200);
    put(world, 2, 260, 200);
    player(world, 1).mode = "down";
    step(world, [{ x: -1, y: 0, isFirePressed: true }]);
    run(world, 14);
    expect(player(world, 2).mode).toBe("rolling");
    expect(player(world, 2).x).toBeGreaterThan(262);
  });

  it("触るだけでは起きない", () => {
    const world = stillWorld(2);
    player(world, 1).mode = "down";
    put(world, 0, player(world, 1).x, player(world, 1).y);
    run(world, 10);
    expect(player(world, 1).mode).toBe("down");
  });

  it("仲間に転がされてすぐ倒れたら、その仲間のせいになる", () => {
    const world = stillWorld(2);
    put(world, 0, 200, 200);
    put(world, 1, 220, 200);
    step(world, [{ x: -1, y: 0, isFirePressed: true }]);
    while (player(world, 1).mode === "rolling") step(world, []);
    run(world, 3);
    addEnemy(world, player(world, 1).x, 200);
    const events = run(world, 2);
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "playerDown", playerId: 1, byId: 0 }),
    );
    expect(player(world, 0).stats.friendsDowned).toBe(1);
  });
});

describe("勝ち負け", () => {
  it("全員の火が消えたら負け", () => {
    const world = stillWorld(2);
    for (const each of world.players) each.mode = "down";
    step(world, []);
    expect(world.outcome).toBe("lost");
  });

  it("火がつき直して転がっている人がいれば、まだ負けない", () => {
    const world = stillWorld(2);
    player(world, 0).mode = "down";
    Object.assign(player(world, 1), { mode: "lit", vx: 3 });
    step(world, []);
    expect(world.outcome).toBe("playing");
  });

  it("時間まで 1 人でも火がついていれば勝ち", () => {
    const world = stillWorld(2);
    player(world, 0).mode = "down";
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
