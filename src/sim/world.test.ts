import { describe, expect, it } from "vitest";
import { botInput } from "./bot";
import { defaultConfig } from "./config";
import { worldHash } from "./hash";
import type { Enemy, PlayerInput, World } from "./types";
import { NO_INPUT, createWorld, step } from "./world";

const FIRE: PlayerInput = { turn: 0, isForward: false, isFirePressed: true };
const FORWARD: PlayerInput = { turn: 0, isForward: true, isFirePressed: false };
const TURN_LEFT: PlayerInput = {
  turn: -1,
  isForward: false,
  isFirePressed: false,
};
const TURN_RIGHT: PlayerInput = { ...TURN_LEFT, turn: 1 };

/** 群れが出ず、敵が歩かず、柱のない世界。数値はテストの中で決める */
function stillWorld(playerCount: number): World {
  const config = defaultConfig();
  config.arena = { width: 400, height: 400, wall: 0, pillars: [] };
  Object.assign(config.player, {
    radius: 5,
    canWalk: true,
    walkSpeed: 1,
    turnSpeed: 0.1,
    turnStartRatio: 0.5,
    turnRampTicks: 2,
    hurtInset: 0,
    graceTicks: 3,
    blameTicks: 20,
  });
  config.assist = { bufferTicks: 4 };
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

describe("回る、進む", () => {
  it("前を押している間だけ、向いているほうへ進む", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    put(world, 0, 200, 200, Math.PI / 2);
    step(world, [FORWARD]);
    expect(me.x).toBeCloseTo(200);
    expect(me.y).toBeCloseTo(201);
    step(world, [NO_INPUT]);
    expect(me.y).toBeCloseTo(201);
  });

  it("歩けない設定なら、前を押しても動かない", () => {
    const world = stillWorld(1);
    world.config.player.canWalk = false;
    const { x } = player(world, 0);
    run(world, 5, [FORWARD]);
    expect(player(world, 0).x).toBe(x);
  });

  it("押している間だけ回り、離すとすぐ止まる", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    step(world, [TURN_LEFT]);
    expect(me.angle).toBeLessThan(0);
    const { angle } = me;
    run(world, 5);
    expect(me.angle).toBe(angle);
  });

  it("押し始めは遅く、押し続けると速く回る。切り返すと、また遅くなる", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    step(world, [TURN_RIGHT]);
    expect(me.angle).toBeCloseTo(0.05);
    run(world, 2, [TURN_RIGHT]);
    const { angle } = me;
    step(world, [TURN_RIGHT]);
    expect(me.angle - angle).toBeCloseTo(0.1);
    step(world, [TURN_LEFT]);
    expect(me.angle - angle).toBeCloseTo(0.05);
  });

  it("転がっている間に回ると、道筋も曲がる", () => {
    const world = stillWorld(1);
    put(world, 0, 200, 200);
    step(world, [FIRE]);
    run(world, 5, [TURN_RIGHT]);
    expect(player(world, 0).vy).toBeGreaterThan(0);
  });
});

describe("爆発と転がり", () => {
  it("爆風の中の敵だけが死に、自分は向いているほうへ転がる", () => {
    const world = stillWorld(1);
    put(world, 0, 200, 200, -Math.PI / 2);
    addEnemy(world, 180, 200);
    addEnemy(world, 100, 200);
    step(world, [FIRE]);
    const me = player(world, 0);
    expect(world.enemies).toHaveLength(1);
    expect(me.mode).toBe("rolling");
    expect(me.x).toBeCloseTo(200);
    expect(me.y).toBeCloseTo(196);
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
    run(world, 5, [{ ...FORWARD, isFirePressed: true }]);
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
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    player(world, 1).mode = "down";
    step(world, [FIRE]);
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
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    player(world, 1).mode = "down";
    addEnemy(world, 255, 200);
    step(world, [FIRE]);
    run(world, 12);
    expect(world.enemies).toHaveLength(0);
    expect(player(world, 1).stats.enemiesDowned).toBe(1);
  });

  it("転がった先で別の仲間に当たると、爆発でその人も転がす", () => {
    const world = stillWorld(3);
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    put(world, 2, 260, 200);
    player(world, 1).mode = "down";
    step(world, [FIRE]);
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
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    step(world, [FIRE]);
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
