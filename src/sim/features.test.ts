import { describe, expect, it } from "vitest";
import { explode } from "./explosions";
import {
  openLayout,
  placeEnemy,
  player0,
  press,
  run,
  testConfig,
  testWorld,
} from "./test-helpers";
import { circleHitsWall } from "./terrain";
import { throwPreview } from "./throwing";
import type { Bomb, World } from "./types";

function explosionCount(world: World): number {
  return world.events.filter((e) => e.kind === "explosion").length;
}

function placeBarrel(world: World, x: number, y: number): Bomb {
  const barrel: Bomb = {
    id: world.nextId++,
    kind: "barrel",
    x,
    y,
    z: 0,
    prevX: x,
    prevY: y,
    prevZ: 0,
    carry: { kind: "free" },
    fuseLeft: null,
    ownerId: null,
  };
  world.bombs.push(barrel);
  return barrel;
}

/** プレイヤーを拠点から離れた所に立たせ、右を向かせる */
function standAt(world: World, x: number, y: number): void {
  const player = player0(world);
  Object.assign(player, { x, y, prevX: x, prevY: y, facingX: 1, facingY: 0 });
}

describe("爆弾ネズミ", () => {
  it("倒されるとその場で爆発し、周りの敵を巻き込む", () => {
    const world = testWorld();
    placeEnemy(world, "bomber", 50, 50);
    placeEnemy(world, "small", 75, 50);
    explode(world, { x: 30, y: 50, radius: 25, damage: 4 });
    expect(world.enemies).toHaveLength(0);
    expect(explosionCount(world)).toBe(2);
    expect(world.coins).toHaveLength(2);
  });

  it("つかむと導火線に火がつき、時間が来ると手の中で爆発して、持っている人も巻き込む", () => {
    const world = testWorld();
    standAt(world, 60, 60);
    const player = player0(world);
    const bomber = placeEnemy(world, "bomber", 72, 60);
    run(world, 1, press);
    expect(player.held?.kind).toBe("enemy");
    expect(bomber.fuseLeft).not.toBeNull();
    run(world, 19, press);
    expect(world.enemies).toHaveLength(0);
    expect(player.life.kind).toBe("telegraph");
  });

  it("投げると着地で爆発する", () => {
    const world = testWorld();
    standAt(world, 60, 60);
    const player = player0(world);
    placeEnemy(world, "bomber", 72, 60);
    run(world, 1, press);
    // 着地点(100 右)の近くにいる敵
    placeEnemy(world, "small", 170, 60);
    run(world, 14);
    expect(world.enemies).toHaveLength(0);
    expect(player.life.kind).toBe("alive");
  });
});

describe("火薬樽", () => {
  it("爆発に巻き込まれると誘爆する", () => {
    const world = testWorld();
    placeBarrel(world, 60, 50);
    explode(world, { x: 40, y: 50, radius: 20, damage: 1 });
    expect(explosionCount(world)).toBe(2);
    expect(world.bombs).toHaveLength(0);
  });

  it("つかんで投げると、着地で爆発する。持っている間は爆発しない", () => {
    const world = testWorld();
    standAt(world, 60, 60);
    placeBarrel(world, 72, 60);
    run(world, 1, press);
    expect(player0(world).held?.kind).toBe("bomb");
    run(world, 30, press);
    expect(world.bombs).toHaveLength(1);
    placeEnemy(world, "small", 170, 60);
    run(world, 14);
    expect(world.bombs).toHaveLength(0);
    expect(world.enemies).toHaveLength(0);
  });

  it("ウェーブの始めに、ステージで決まった場所に置かれる", () => {
    const layout = openLayout(20, 15);
    layout[2] = "..b.................";
    const world = testWorld({
      ...testConfig(),
      stage: { tileSize: 20, layout },
    });
    expect(world.bombs).toMatchObject([{ kind: "barrel", x: 50, y: 50 }]);
  });
});

describe("爆風で吹っ飛ぶ", () => {
  function knockWorld(layout = openLayout(20, 15)): World {
    return testWorld({
      ...testConfig(),
      stage: { tileSize: 20, layout },
      knockback: { speed: 10, friction: 0.8, stopSpeed: 0.5 },
    });
  }

  it("範囲の中の敵は、爆心から外向きに飛ばされ、止まったらまた歩く", () => {
    const world = knockWorld();
    const enemy = placeEnemy(world, "small", 60, 50);
    enemy.hp = 10;
    explode(world, { x: 50, y: 50, radius: 30, damage: 1 });
    expect(enemy.vx).toBeGreaterThan(0);
    run(world, 3);
    expect(enemy.x).toBeGreaterThan(70);
    run(world, 30);
    expect(enemy.vx).toBe(0);
  });

  it("味方は自爆の予兆に入りながら飛ばされる", () => {
    const world = knockWorld();
    standAt(world, 60, 50);
    const player = player0(world);
    explode(world, { x: 50, y: 50, radius: 30, damage: 1 });
    expect(player.life.kind).toBe("telegraph");
    run(world, 3);
    expect(player.x).toBeGreaterThan(70);
  });

  it("壁で止まる", () => {
    const layout = openLayout(20, 15);
    for (let r = 0; r < 15; r++) {
      layout[r] = "....#" + ".".repeat(15);
    }
    const world = knockWorld(layout);
    const enemy = placeEnemy(world, "small", 70, 50);
    enemy.hp = 10;
    explode(world, { x: 65, y: 50, radius: 30, damage: 1 });
    run(world, 10);
    expect(enemy.x).toBeLessThanOrEqual(80 - 5);
  });
});

describe("連鎖", () => {
  it("続けて起きた爆発を数え、途切れたら 0 に戻る", () => {
    const world = testWorld();
    placeEnemy(world, "bomber", 50, 50);
    placeBarrel(world, 75, 50);
    explode(world, { x: 30, y: 50, radius: 25, damage: 4 });
    expect(world.chain.count).toBe(3);
    expect(world.events.filter((e) => e.kind === "chain")).toHaveLength(2);
    run(world, 10);
    expect(world.chain.count).toBe(0);
  });

  it("連鎖が大きいほど、倒した敵のお金が増える", () => {
    const world = testWorld({
      ...testConfig(),
      chain: {
        windowTicks: 10,
        moneyMultipliers: [{ count: 2, multiplier: 3 }],
      },
    });
    placeEnemy(world, "bomber", 50, 50);
    placeEnemy(world, "small", 75, 50);
    explode(world, { x: 30, y: 50, radius: 25, damage: 4 });
    // 爆弾ネズミは 1 発目(倍率なし)、子分は 2 連鎖目(3 倍)で倒れた
    expect(world.coins.map((c) => c.value)).toEqual([3, 3]);
  });
});

describe("壁と拠点", () => {
  /** 拠点の上(マップの上半分)を横切る壁。真ん中の 1 マスだけ空いている */
  function walledWorld(): World {
    const layout = openLayout(20, 15);
    layout[4] = "##########.#########";
    return testWorld({ ...testConfig(), stage: { tileSize: 20, layout } });
  }

  it("敵は壁をよけ、空いている所を通って拠点に着く", () => {
    const world = walledWorld();
    const enemy = placeEnemy(world, "small", 30, 30);
    let touchedWall = false;
    for (let i = 0; i < 400 && world.enemies.length > 0; i++) {
      run(world, 1);
      if (circleHitsWall(world.terrain, enemy.x, enemy.y, 1))
        touchedWall = true;
    }
    expect(world.enemies).toHaveLength(0);
    expect(world.base.hp).toBe(9);
    expect(touchedWall).toBe(false);
  });

  it("プレイヤーは壁を通れない", () => {
    const world = walledWorld();
    standAt(world, 30, 110);
    const player = player0(world);
    run(world, 20, { moveX: 0, moveY: -1, isButtonDown: false });
    expect(player.y).toBeGreaterThanOrEqual(100 + 5);
  });

  it("プレイヤーは拠点の上を歩けない", () => {
    const world = testWorld();
    standAt(world, world.base.x, world.base.y - 40);
    const player = player0(world);
    run(world, 20, { moveX: 0, moveY: 1, isButtonDown: false });
    const distance = Math.hypot(
      player.x - world.base.x,
      player.y - world.base.y,
    );
    expect(distance).toBeGreaterThanOrEqual(15 - 0.01);
  });

  it("投げた物は壁を越える。壁の上に落ちそうなら手前の床に落ちる", () => {
    const world = walledWorld();
    standAt(world, 30, 150);
    const player = player0(world);
    player.held = { kind: "bomb", id: placeBarrel(world, 30, 150).id };
    player.facingX = 0;
    player.facingY = -1;
    // 100 上(y = 50)は壁の向こうの床
    expect(throwPreview(world, player)?.flight.toY).toBeCloseTo(50);
    // 60 上(y = 90)は壁の上なので、手前の床に落ちる
    world.config.player.throwDistance = 60;
    expect(throwPreview(world, player)?.flight.toY).toBeGreaterThanOrEqual(100);
  });

  it("復活するのは、拠点の縁のうち敵から遠い所", () => {
    const world = testWorld();
    const player = player0(world);
    // 左上に敵がいる
    placeEnemy(world, "small", world.base.x - 60, world.base.y - 60).hp = 99;
    player.life = { kind: "dead", ticksLeft: 1 };
    run(world, 1);
    expect(player.x).toBeGreaterThan(world.base.x);
    expect(player.y).toBeGreaterThan(world.base.y);
  });
});
