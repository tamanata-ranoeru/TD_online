import { describe, expect, it } from "vitest";
import { botInput } from "./bot";
import { defaultConfig } from "./config";
import { worldHash } from "./hash";
import type { Enemy, PlayerInput, World } from "./types";
import { createWorld, step as stepWorld } from "./world";

type TestInput = PlayerInput & { isReleased?: boolean };

/** 前の tick まで押していたボタンを離す。爆発する */
const FIRE: TestInput = { turn: 0, isFireHeld: false, isReleased: true };
const HOLD: PlayerInput = { turn: 0, isFireHeld: true };
const TURN_LEFT: PlayerInput = {
  turn: -1,
  isFireHeld: false,
};
const TURN_RIGHT: PlayerInput = { ...TURN_LEFT, turn: 1 };

function step(world: World, inputs: readonly TestInput[]): void {
  for (const [id, { isReleased = false }] of inputs.entries()) {
    if (isReleased) {
      Object.assign(player(world, id), { isHolding: true, wasFireHeld: true });
    }
  }
  stepWorld(world, inputs);
}

/** 群れが出ず、敵も人も歩かず、柱もタワーも届かない世界。数値はテストの中で決める */
function stillWorld(playerCount: number): World {
  const config = defaultConfig();
  config.arena = { width: 400, height: 400, wall: 0, pillars: [] };
  Object.assign(config.player, {
    radius: 5,
    walkSpeed: 0,
    walkStartTicks: 1,
    brakeKeep: 0,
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
    chainRadius: 30,
    windupTicks: 0,
    maxCharges: 3,
    rechargeTicks: 50,
    gapTicks: 5,
  };
  config.hitstop = { blastTicks: 0, downTicks: 0 };
  config.roll = {
    startSpeed: 4,
    stopSpeed: 1,
    keepPerTick: 0.95,
    brakeKeep: 1,
    steerSpeed: 0.02,
    wallKeep: 1,
    enemyKeep: 0.5,
    friendGive: 1,
    friendKeep: 0,
    friendMinSpeed: 2,
  };
  Object.assign(config.enemies.walker, {
    radius: 5,
    speedStart: 0,
    speedEnd: 0,
  });
  Object.assign(config.tower, {
    x: -1000,
    y: -1000,
    radius: 10,
    maxHp: 10,
    damagePerEnemy: 1,
    reach: 1,
    lureDistance: 50,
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
    radius: 5,
  };
  world.enemies.push(enemy);
  return enemy;
}

/** 全員に同じ入力を ticks 回渡し、起きたことを集める */
function run(
  world: World,
  ticks: number,
  inputs: readonly TestInput[] = [],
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
  it("何も押さなくても、向いているほうへ進み続ける", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    put(world, 0, 200, 200, Math.PI / 2);
    world.config.player.walkSpeed = 1;
    run(world, 3);
    expect(me.x).toBeCloseTo(200);
    expect(me.y).toBeCloseTo(203);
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
    expect(player(world, 1).mode).toBe("lit");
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

  it("転がって敵に当たると、敵を倒して遅くなり、自分は倒れない", () => {
    const world = stillWorld(1);
    put(world, 0, 200, 200);
    addEnemy(world, 240, 200);
    step(world, [FIRE]);
    const events = run(world, 14);
    expect(kindsOf(events)).toEqual(["rammed", "enemyDown"]);
    expect(world.enemies).toHaveLength(0);
    expect(player(world, 0).stats.enemiesDowned).toBe(1);
    expect(player(world, 0).mode).not.toBe("down");
    expect(player(world, 0).vx).toBeLessThan(2);
  });

  it("仲間の爆風で転がされた人も、当たった敵を倒す", () => {
    const world = stillWorld(2);
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    addEnemy(world, 250, 200);
    step(world, [FIRE]);
    run(world, 14);
    expect(world.enemies).toHaveLength(0);
    expect(player(world, 1).stats.enemiesDowned).toBe(1);
    expect(player(world, 1).charges).toBe(3);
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

describe("構える", () => {
  it("押している間は止まって回れ、離すと 1 度だけ爆発する", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    world.config.player.walkSpeed = 1;
    put(world, 0, 200, 200);
    const held = run(world, 10, [{ ...HOLD, turn: 1 }]);
    expect(kindsOf(held)).not.toContain("exploded");
    expect(me).toMatchObject({ x: 200, y: 200, charges: 3 });
    expect(me.angle).toBeGreaterThan(0);
    const released = run(world, 100);
    expect(kindsOf(released).filter((kind) => kind === "exploded")).toEqual([
      "exploded",
    ]);
  });

  it("押すとブレーキが効き、向きを変えても、進んでいたほうへ滑って止まる", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    Object.assign(world.config.player, { walkSpeed: 1, brakeKeep: 0.5 });
    put(world, 0, 200, 200);
    step(world, []);
    step(world, [{ ...HOLD, turn: 1 }]);
    expect(me.x).toBeCloseTo(201.5);
    run(world, 30, [{ ...HOLD, turn: 1 }]);
    expect(me.x).toBeCloseTo(202);
    expect(me.y).toBeCloseTo(200);
  });

  it("残りがなくて歩き出すときは、少しずつ速くなる", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    Object.assign(world.config.player, { walkSpeed: 1, walkStartTicks: 4 });
    Object.assign(me, { x: 200, charges: 0, recharge: 40 });
    step(world, [HOLD]);
    step(world, []);
    expect(me.x).toBeCloseTo(200.25);
    run(world, 3);
    expect(me.x).toBeCloseTo(202.5);
  });

  it("転がっている間に押すと早く止まるが、仲間に飛ばされている間は効かない", () => {
    const distanceOf = (isLit: boolean, inputs: PlayerInput[]): number => {
      const world = stillWorld(1);
      world.config.roll.brakeKeep = 0.8;
      const me = player(world, 0);
      put(world, 0, 100, 200);
      Object.assign(me, { mode: isLit ? "lit" : "rolling", vx: 4 });
      const { mode } = me;
      while (me.mode === mode) step(world, inputs);
      return me.x - 100;
    };
    expect(distanceOf(false, [HOLD])).toBeLessThan(distanceOf(false, []) / 2);
    expect(distanceOf(true, [HOLD])).toBeCloseTo(distanceOf(true, []));
  });

  it("止まっていても、敵に触れると火が消え、離しても爆発しない", () => {
    const world = stillWorld(2);
    const me = player(world, 0);
    step(world, [HOLD]);
    addEnemy(world, me.x + 8, me.y);
    step(world, [HOLD]);
    expect(me.mode).toBe("down");
    expect(kindsOf(run(world, 5))).not.toContain("exploded");
  });

  it("仲間に飛ばされたら構えが解け、離しても誘爆しか起きない", () => {
    const world = stillWorld(2);
    put(world, 0, 100, 200, Math.PI);
    put(world, 1, 120, 200, 0);
    step(world, [HOLD, HOLD]);
    step(world, [FIRE, HOLD]);
    const friend = player(world, 1);
    expect(friend.mode).toBe("lit");
    const events = [
      ...run(world, 100, [{ ...HOLD, isFireHeld: false }, HOLD]),
      ...run(world, 20),
    ];
    expect(
      events.filter(
        (event) => event.kind === "exploded" && event.playerId === 1,
      ),
    ).toHaveLength(1);
    expect(friend.charges).toBe(3);
  });

  it("転がっている間に押すと、止まった所で構える", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    world.config.player.walkSpeed = 1;
    put(world, 0, 100, 200);
    step(world, [FIRE]);
    while (me.mode === "rolling") step(world, [HOLD]);
    const { x } = me;
    run(world, 10, [HOLD]);
    expect(me.x).toBe(x);
  });

  it("残りがなくても止まれる", () => {
    const world = stillWorld(1);
    const me = player(world, 0);
    world.config.player.walkSpeed = 1;
    Object.assign(me, { charges: 0, recharge: 40 });
    const { x } = me;
    run(world, 10, [HOLD]);
    expect(me.x).toBe(x);
    expect(kindsOf(run(world, 1))).toEqual(["fizzled"]);
  });
});

describe("爆発の前兆", () => {
  function windupWorld(playerCount: number): World {
    const world = stillWorld(playerCount);
    world.config.explosion.windupTicks = 3;
    put(world, 0, 200, 200);
    return world;
  }

  it("離すと回数を使って前兆が始まり、終わると 1 度だけ爆発する", () => {
    const world = windupWorld(1);
    expect(kindsOf(run(world, 1, [FIRE]))).not.toContain("exploded");
    expect(player(world, 0).charges).toBe(2);
    expect(kindsOf(run(world, 2))).not.toContain("exploded");
    expect(kindsOf(run(world, 1))).toContain("exploded");
    expect(kindsOf(run(world, 20))).not.toContain("exploded");
    expect(player(world, 0).charges).toBe(2);
  });

  it("前兆の間に回ると、爆発した瞬間の向きへ転がる", () => {
    const world = windupWorld(1);
    step(world, [FIRE]);
    run(world, 3, [TURN_RIGHT]);
    expect(player(world, 0).mode).toBe("rolling");
    expect(player(world, 0).vy).toBeGreaterThan(0);
  });

  it("前兆の間に敵に触れられても倒れず、爆発で倒す", () => {
    const world = windupWorld(1);
    step(world, [FIRE]);
    addEnemy(world, 205, 200);
    run(world, 3);
    expect(player(world, 0).mode).toBe("rolling");
    expect(world.enemies).toHaveLength(0);
  });

  it("前兆の間に仲間に飛ばされると、飛ばされた先で爆発する", () => {
    const world = windupWorld(2);
    put(world, 1, 180, 200, Math.PI);
    step(world, [{ ...FIRE, isReleased: false }, FIRE]);
    run(world, 1);
    step(world, [FIRE]);
    const events = run(world, 3);
    const mine = events.find(
      (event) => event.kind === "exploded" && event.playerId === 0,
    );
    expect(mine?.x).toBeGreaterThan(200);
  });
});

describe("誘爆", () => {
  const explosionsOf = (events: World["events"], id: number): World["events"] =>
    events.filter(
      (event) => event.kind === "exploded" && event.playerId === id,
    );

  it("飛ばされ終わった瞬間に、回数を使わずに 1 度だけ誘爆する", () => {
    const world = stillWorld(2);
    put(world, 0, 100, 200, Math.PI);
    put(world, 1, 120, 200, Math.PI / 2);
    step(world, [FIRE]);
    const friend = player(world, 1);
    while (friend.mode === "lit") {
      expect(explosionsOf(world.events, 1)).toHaveLength(0);
      step(world, []);
    }
    expect(explosionsOf(world.events, 1)).toHaveLength(1);
    expect(friend.x).toBeGreaterThan(160);
    expect(friend.charges).toBe(3);
    // 前に向いていたほう(下)ではなく、飛んできた方向へそのまま転がる
    expect(friend.vx).toBeGreaterThan(0);
    expect(friend.vy).toBeCloseTo(0);
    expect(explosionsOf(run(world, 100), 1)).toHaveLength(0);
  });

  it("飛ばされた瞬間に体が飛ぶ方向を向き、回るキーで曲げた方向へ誘爆する", () => {
    const world = stillWorld(2);
    put(world, 0, 100, 200, Math.PI);
    put(world, 1, 120, 200, Math.PI / 2);
    step(world, [FIRE]);
    const friend = player(world, 1);
    expect(friend.angle).toBeCloseTo(0);
    while (friend.mode === "lit") step(world, [TURN_RIGHT, TURN_RIGHT]);
    expect(friend.angle).toBeGreaterThan(0.2);
    expect(Math.atan2(friend.vy, friend.vx)).toBeCloseTo(friend.angle);
  });

  it("壁で跳ね返ったら、跳ね返った後の方向へ誘爆する", () => {
    const world = stillWorld(2);
    put(world, 0, 350, 200, Math.PI);
    put(world, 1, 370, 200, 0);
    step(world, [FIRE]);
    const friend = player(world, 1);
    while (friend.mode === "lit") step(world, []);
    expect(friend.vx).toBeLessThan(0);
  });

  it("誘爆の爆風は、自分の爆発より遠くまで届く", () => {
    const world = stillWorld(2);
    world.config.explosion.chainRadius = 60;
    put(world, 0, 100, 200, Math.PI);
    put(world, 1, 120, 200, 0);
    // 自分の爆発では届かない距離
    addEnemy(world, 100, 250);
    step(world, [FIRE]);
    expect(world.enemies).toHaveLength(1);
    const friend = player(world, 1);
    while (friend.mode === "lit") {
      const [enemy] = world.enemies;
      if (enemy !== undefined) Object.assign(enemy, { x: friend.x, y: 250 });
      step(world, []);
    }
    expect(world.enemies).toHaveLength(0);
  });

  it("誘爆に巻き込まれた仲間も誘爆し、連鎖する", () => {
    const world = stillWorld(3);
    put(world, 0, 100, 200, Math.PI);
    put(world, 1, 120, 200, Math.PI / 2);
    // 1 が止まるあたりの、体が当たらない所
    put(world, 2, 180, 180, 0);
    step(world, [FIRE]);
    const events = run(world, 100);
    expect(explosionsOf(events, 1)).toHaveLength(1);
    expect(explosionsOf(events, 2)).toHaveLength(1);
  });

  it("同じ連鎖で 2 回目に巻き込まれても、転がるだけで連鎖は終わる", () => {
    const world = stillWorld(4);
    world.config.explosion.radius = 1000;
    for (const { id } of world.players) put(world, id, 150 + id * 30, 200, id);
    const events = [...run(world, 1, [FIRE]), ...run(world, 300)];
    for (const { id } of world.players) {
      expect(explosionsOf(events, id)).toHaveLength(1);
    }
  });

  it("飛ばされている間に敵に当たると、倒して遅くなり、早く誘爆する", () => {
    const flightTicks = (withEnemy: boolean): number => {
      const world = stillWorld(2);
      put(world, 0, 100, 200, Math.PI);
      put(world, 1, 120, 200, 0);
      if (withEnemy) addEnemy(world, 145, 200);
      step(world, [FIRE]);
      let ticks = 0;
      while (player(world, 1).mode === "lit") {
        step(world, []);
        ticks += 1;
      }
      expect(world.enemies).toHaveLength(0);
      return ticks;
    };
    expect(flightTicks(true)).toBeLessThan(flightTicks(false));
  });
});

describe("ヒットストップ", () => {
  it("巻き込まれた人だけが固まり、終わると飛んでいく。ほかは止まらない", () => {
    const world = stillWorld(2);
    world.config.hitstop.blastTicks = 5;
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    step(world, [FIRE]);
    run(world, 3);
    expect(player(world, 1).x).toBe(220);
    expect(player(world, 0).x).toBeLessThan(190);
    run(world, 5);
    expect(player(world, 1).x).toBeGreaterThan(225);
  });

  it("固まっている間は、ほかの爆風も敵も受けない", () => {
    const world = stillWorld(3);
    world.config.hitstop.blastTicks = 10;
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    put(world, 2, 245, 200, 0);
    const friend = player(world, 1);
    step(world, [FIRE]);
    const { vx, chain } = friend;
    expect(vx).toBeGreaterThan(0);
    addEnemy(world, 220, 205);
    // 反対側からの爆風。受けたら左へ飛ぶ
    const events = run(world, 1, [TURN_LEFT, TURN_LEFT, FIRE]);
    expect(kindsOf(events)).toContain("exploded");
    expect(friend).toMatchObject({ mode: "lit", vx, chain, x: 220 });
  });

  it("倒された直後は起こせず、終わってからなら起こせる", () => {
    const world = stillWorld(2);
    world.config.hitstop.downTicks = 10;
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    const enemy = addEnemy(world, 226, 200);
    step(world, []);
    const friend = player(world, 1);
    expect(friend.mode).toBe("down");
    world.enemies = world.enemies.filter((each) => each !== enemy);
    step(world, [FIRE]);
    expect(friend.mode).toBe("down");
    run(world, 10);
    put(world, 0, 200, 200, Math.PI);
    run(world, 1, [FIRE]);
    expect(friend.mode).toBe("lit");
  });

  it("最後の 1 人が倒されても、ヒットストップが終わるまでは負けにならない", () => {
    const world = stillWorld(1);
    world.config.hitstop.downTicks = 3;
    addEnemy(world, player(world, 0).x + 6, player(world, 0).y);
    step(world, []);
    expect(player(world, 0).mode).toBe("down");
    expect(world.outcome).toBe("playing");
    run(world, 3);
    expect(world.outcome).toBe("lost");
  });
});

describe("爆発の溜まり方", () => {
  const countExplosions = (events: World["events"]): number =>
    kindsOf(events).filter((kind) => kind === "exploded").length;

  it("3 回まで続けて爆発でき、時間で 1 回ずつ戻る", () => {
    const world = stillWorld(1);
    expect(countExplosions(run(world, 45, [FIRE]))).toBe(3);
    expect(player(world, 0).charges).toBe(0);
    run(world, 10);
    expect(player(world, 0).charges).toBe(1);
    run(world, 150);
    expect(player(world, 0).charges).toBe(3);
  });

  it("敵を倒しても倒さなくても、同じだけ減る", () => {
    const world = stillWorld(2);
    addEnemy(world, player(world, 1).x, 355);
    step(world, [FIRE, FIRE]);
    expect(world.enemies).toHaveLength(0);
    expect(player(world, 0).charges).toBe(2);
    expect(player(world, 1).charges).toBe(2);
  });

  it("溜まる少し前に離した分は、溜まった瞬間に出る", () => {
    const world = stillWorld(1);
    Object.assign(player(world, 0), { charges: 0, recharge: 4 });
    step(world, [FIRE]);
    expect(kindsOf(run(world, 3))).toContain("exploded");
  });

  it("残りがなく、早すぎれば出ない", () => {
    const world = stillWorld(1);
    Object.assign(player(world, 0), { charges: 0, recharge: 20 });
    expect(kindsOf(run(world, 1, [FIRE]))).toEqual(["fizzled"]);
    expect(kindsOf(run(world, 25))).not.toContain("exploded");
  });
});

describe("火が消える、つき直す", () => {
  it("歩いているときに敵に触れると、火が消えて動けない", () => {
    const world = stillWorld(2);
    world.config.player.walkSpeed = 1;
    const me = player(world, 0);
    addEnemy(world, me.x + 8, me.y);
    step(world, []);
    expect(me.mode).toBe("down");
    const { x } = me;
    run(world, 5, [FIRE]);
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

  it("起こされた人が転がった先の敵も倒れる", () => {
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

  it("起こされた人が別の仲間に当たって止まると、誘爆がその人にも移る", () => {
    const world = stillWorld(3);
    put(world, 0, 200, 200, Math.PI);
    put(world, 1, 220, 200);
    put(world, 2, 260, 200);
    player(world, 1).mode = "down";
    step(world, [FIRE]);
    run(world, 14);
    expect(player(world, 2).mode).toBe("lit");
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
    while (player(world, 1).mode !== "walking") step(world, []);
    run(world, 3);
    addEnemy(world, player(world, 1).x, 200);
    const events = run(world, 2);
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "playerDown", playerId: 1, byId: 0 }),
    );
    expect(player(world, 0).stats.friendsDowned).toBe(1);
  });
});

describe("タワー", () => {
  function towerWorld(): World {
    const world = stillWorld(1);
    Object.assign(world.config.tower, { x: 200, y: 200 });
    Object.assign(world.config.enemies.walker, { speedStart: 1, speedEnd: 1 });
    return world;
  }

  it("敵はタワーへ向かい、近くに人がいれば、その人に釣られる", () => {
    const world = towerWorld();
    const enemy = addEnemy(world, 300, 200);
    put(world, 0, 300, 260);
    run(world, 5);
    expect(enemy.x).toBeCloseTo(295);
    expect(enemy.y).toBeCloseTo(200);
    put(world, 0, 295, 240);
    run(world, 5);
    expect(enemy.x).toBeCloseTo(295);
    expect(enemy.y).toBeCloseTo(205);
  });

  it("火が消えた人には釣られない", () => {
    const world = towerWorld();
    const enemy = addEnemy(world, 300, 200);
    put(world, 0, 300, 230);
    Object.assign(player(world, 0), { mode: "down", hitstop: 100 });
    run(world, 5);
    expect(enemy.x).toBeCloseTo(295);
  });

  it("届いた敵の数だけ削られ、敵を倒すと止まる", () => {
    const world = towerWorld();
    addEnemy(world, 215, 200);
    addEnemy(world, 185, 200);
    run(world, 2);
    expect(world.tower).toEqual({ hp: 6, isAttacked: true });
    world.enemies = [];
    run(world, 2);
    expect(world.tower).toEqual({ hp: 6, isAttacked: false });
  });

  it("壊されたら、火がついた人がいても負け", () => {
    const world = towerWorld();
    addEnemy(world, 215, 200);
    expect(kindsOf(run(world, 10))).toContain("towerDown");
    expect(world.outcome).toBe("lost");
    expect(player(world, 0).mode).toBe("walking");
  });

  it("爆風では削られず、転がって当たると跳ね返る", () => {
    const world = towerWorld();
    put(world, 0, 175, 200);
    expect(kindsOf(run(world, 5, [FIRE]))).toContain("bounced");
    expect(player(world, 0).vx).toBeLessThan(0);
    expect(world.tower.hp).toBe(10);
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
