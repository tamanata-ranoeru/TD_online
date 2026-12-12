import { describe, expect, it } from "vitest";
import { defaultConfig } from "./config";
import { explode } from "./explosions";
import { worldHash } from "./hash";
import {
  placeEnemy,
  player0,
  press,
  quietWave,
  run,
  testConfig,
  testWorld,
} from "./test-helpers";
import type { Bomb, World } from "./types";
import { throwPreview } from "./throwing";
import { buildSchedule, buyUpgrade, rerollUpgrades, setReady } from "./waves";
import { createWorld, step } from "./world";

function groundBomb(world: World, x: number, y: number, fuseLeft = 99): Bomb {
  const bomb: Bomb = {
    id: world.nextId++,
    x,
    y,
    z: 0,
    prevX: x,
    prevY: y,
    prevZ: 0,
    carry: { kind: "free" },
    fuseLeft,
    ownerId: null,
  };
  world.bombs.push(bomb);
  return bomb;
}

function explosionCount(world: World): number {
  return world.events.filter((e) => e.kind === "explosion").length;
}

describe("敵", () => {
  it("拠点へ向かって進み、着くと拠点の体力を減らして消える", () => {
    const world = testWorld();
    // プレイヤーは拠点の上にいるので、ぶつからないよう下から歩かせる
    const enemy = placeEnemy(world, "small", world.base.x, world.base.y + 30);
    run(world, 1);
    expect(enemy.y).toBeCloseTo(world.base.y + 29);
    run(world, 20);
    expect(world.enemies).toHaveLength(0);
    expect(world.base.hp).toBe(9);
  });

  it("拠点の体力が 0 になったら負け", () => {
    const world = testWorld();
    world.base.hp = 1;
    placeEnemy(world, "small", world.base.x, world.base.y - 15);
    run(world, 1);
    expect(world.phase.kind).toBe("lost");
  });

  it("負けた後は、前の位置が今の位置にそろう(描画が止まって見える)", () => {
    const world = testWorld();
    const player = player0(world);
    world.base.hp = 1;
    placeEnemy(world, "small", world.base.x, world.base.y + 15);
    run(world, 1, { moveX: 1, moveY: 0, isButtonDown: false });
    expect(world.phase.kind).toBe("lost");
    expect(player.prevX).not.toBe(player.x);
    run(world, 1);
    expect(player.prevX).toBe(player.x);
  });

  it("ぶつかったプレイヤーは自爆の予兆に入る", () => {
    const world = testWorld();
    const player = player0(world);
    placeEnemy(world, "small", player.x, player.y);
    run(world, 1);
    expect(player.life.kind).toBe("telegraph");
  });
});

describe("爆発", () => {
  it("範囲の敵にダメージを与え、倒れた敵はお金を落とす。拠点は減らない", () => {
    const world = testWorld();
    const near = placeEnemy(world, "small", 50, 50);
    const big = placeEnemy(world, "big", 60, 50);
    explode(world, { x: world.base.x, y: world.base.y, radius: 30, damage: 4 });
    explode(world, { x: 50, y: 50, radius: 30, damage: 4 });
    expect(world.enemies).toEqual([big]);
    expect(big.hp).toBe(6);
    expect(world.coins).toHaveLength(1);
    expect(world.coins[0]).toMatchObject({ x: near.x, y: near.y, value: 1 });
    expect(world.base.hp).toBe(10);
  });

  it("巻き込んだ爆弾は誘爆する", () => {
    const world = testWorld();
    groundBomb(world, 50, 50);
    groundBomb(world, 75, 50);
    explode(world, { x: 30, y: 50, radius: 30, damage: 4 });
    expect(explosionCount(world)).toBe(3);
    expect(world.bombs).toHaveLength(0);
  });

  it("巻き込まれたプレイヤーは予兆のあと自爆し、しばらくして拠点で無敵で復活する", () => {
    const world = testWorld();
    const player = player0(world);
    const home = { x: player.x, y: player.y };
    player.x = 50;
    player.y = 50;
    explode(world, { x: 50, y: 50, radius: 30, damage: 4 });
    expect(player.life.kind).toBe("telegraph");

    run(world, 9);
    expect(player.life.kind).toBe("telegraph");
    run(world, 1);
    expect(player.life.kind).toBe("dead");
    expect(explosionCount(world)).toBe(1);

    run(world, 60);
    expect(player.life.kind).toBe("alive");
    expect(player).toMatchObject(home);
    expect(player.invincibleLeft).toBeGreaterThan(0);
  });

  it("予兆が出ている間は動けない", () => {
    const world = testWorld();
    const player = player0(world);
    player.life = { kind: "telegraph", ticksLeft: 10 };
    const x = player.x;
    run(world, 3, { moveX: 1, moveY: 0, isButtonDown: false });
    expect(player.x).toBe(x);
  });
});

describe("つかむ・投げる", () => {
  /** 棚の左の枠の近くに立たせる */
  function standAtRack(world: World): void {
    const player = player0(world);
    player.x = world.base.x - 10;
    player.y = world.base.y + 15;
  }

  it("棚の近くで押すと爆弾を持ち、枠はしばらくして補充される", () => {
    const world = testWorld();
    standAtRack(world);
    run(world, 1, press);
    expect(player0(world).held?.kind).toBe("bomb");
    expect(world.rack[0]?.isFilled).toBe(false);
    run(world, 20, press);
    expect(world.rack[0]?.isFilled).toBe(true);
  });

  it("離すと振りかぶりのあとに投げ、着地してからカウントが始まる", () => {
    const world = testWorld();
    standAtRack(world);
    const player = player0(world);
    run(world, 1, press);
    const bomb = world.bombs[0];
    run(world, 1);
    expect(player.windupLeft).toBe(3);
    run(world, 2);
    expect(bomb?.carry.kind).toBe("held");
    run(world, 1);
    expect(bomb?.carry.kind).toBe("flying");
    expect(bomb?.fuseLeft).toBeNull();

    run(world, 10);
    expect(bomb?.carry.kind).toBe("free");
    expect(bomb?.x).toBeCloseTo(player.x);
    expect(bomb?.y).toBeCloseTo(player.y - 100);
    expect(bomb?.fuseLeft).not.toBeNull();
    run(world, 20);
    expect(world.bombs).toHaveLength(0);
  });

  it("投げる先の予測は、実際に着地する場所と同じ", () => {
    const world = testWorld();
    standAtRack(world);
    const player = player0(world);
    expect(throwPreview(world, player)).toBeNull();
    run(world, 1, press);
    const preview = throwPreview(world, player);
    expect(preview?.isBomb).toBe(true);
    expect(preview?.impactRadius).toBe(30);

    run(world, 15);
    const bomb = world.bombs[0];
    expect(bomb?.carry.kind).toBe("free");
    expect(bomb?.x).toBeCloseTo(preview?.flight.toX ?? NaN);
    expect(bomb?.y).toBeCloseTo(preview?.flight.toY ?? NaN);
  });

  it("持っている敵にはぶつかっても自爆しない", () => {
    const world = testWorld();
    const player = player0(world);
    placeEnemy(world, "small", player.x + 12, player.y);
    run(world, 1, press);
    expect(player.held?.kind).toBe("enemy");
    run(world, 5, press);
    expect(player.life.kind).toBe("alive");
  });

  it("大きい敵はつかめない", () => {
    const world = testWorld();
    const player = player0(world);
    placeEnemy(world, "big", player.x + 15, player.y);
    run(world, 1, press);
    expect(player.held).toBeNull();
  });

  it("投げた敵は着地で自分と周りの敵にダメージを与える", () => {
    const world = testWorld();
    const player = player0(world);
    placeEnemy(world, "small", player.x + 12, player.y);
    run(world, 1, press);
    // 着地点(100 上)の近くへ歩いてくる敵
    placeEnemy(world, "small", player.x, player.y - 116);
    run(world, 1);
    run(world, 13);
    expect(world.enemies).toHaveLength(0);
    expect(world.coins).toHaveLength(2);
  });

  it("予兆が出ている間も、持っている物を投げられる", () => {
    const world = testWorld();
    standAtRack(world);
    const player = player0(world);
    run(world, 1, press);
    player.life = { kind: "telegraph", ticksLeft: 10 };
    run(world, 4);
    expect(world.bombs[0]?.carry.kind).toBe("flying");
  });
});

describe("お金", () => {
  it("触れたら拾って所持金が増える", () => {
    const world = testWorld();
    const player = player0(world);
    world.coins.push({ id: 99, x: player.x + 3, y: player.y, value: 5 });
    run(world, 1);
    expect(player.money).toBe(5);
    expect(world.coins).toHaveLength(0);
  });
});

describe("ウェーブと強化", () => {
  function shortWaves(): World {
    return testWorld({
      ...testConfig(),
      waves: [quietWave(5), quietWave(5)],
    });
  }

  it("時間で終わると敵・お金・爆弾が消え、強化の時間になる", () => {
    const world = shortWaves();
    placeEnemy(world, "small", 10, 10);
    world.coins.push({ id: 99, x: 10, y: 10, value: 1 });
    groundBomb(world, 10, 10);
    run(world, 5);
    expect(world.phase.kind).toBe("shop");
    expect(world.enemies).toHaveLength(0);
    expect(world.coins).toHaveLength(0);
    expect(world.bombs).toHaveLength(0);
    expect(player0(world).candidates).toHaveLength(3);
  });

  it("全員の準備ができたら次のウェーブ、最後のウェーブを守り切ったら勝ち", () => {
    const world = shortWaves();
    run(world, 5);
    setReady(world, 0);
    run(world, 1);
    expect(world.phase).toMatchObject({ kind: "wave", index: 1 });
    run(world, 5);
    expect(world.phase.kind).toBe("won");
  });

  it("所持金が足りれば強化を買え、値段のぶん減る。引き直しにもお金がかかる", () => {
    const world = shortWaves();
    run(world, 5);
    const player = player0(world);
    expect(buyUpgrade(world, 0, 0)).toBe(false);

    player.money = 100;
    const kind = player.candidates[0];
    if (kind === undefined || kind === null) throw new Error("候補がない");
    expect(buyUpgrade(world, 0, 0)).toBe(true);
    expect(player.money).toBe(100 - world.config.upgrades[kind].cost);
    expect(player.levels[kind]).toBe(1);
    expect(player.candidates[0]).toBeNull();

    const before = player.money;
    expect(rerollUpgrades(world, 0)).toBe(true);
    expect(player.money).toBe(before - 2);
    expect(player.candidates.every((c) => c !== null)).toBe(true);
  });

  it("敵は決められた辺の外から、群れで出てくる", () => {
    const world = testWorld();
    const spawns = buildSchedule(world, {
      ...quietWave(100),
      sides: ["left"],
      groupIntervalTicks: 10,
      smallPerGroup: 5,
      groupSpread: 8,
    });
    expect(spawns).toHaveLength(50);
    expect(spawns.every((s) => s.x < 0)).toBe(true);
  });

  it("人数が少ないと群れの間隔が空き、群れ 1 つの数は変わらない", () => {
    const config = {
      ...testConfig(),
      groupIntervalMultiplierByPlayers: [1, 2],
    };
    const world = createWorld(config, 1, 1);
    const spawns = buildSchedule(world, {
      ...quietWave(100),
      groupIntervalTicks: 10,
      smallPerGroup: 5,
    });
    expect(spawns).toHaveLength(25);
    expect(spawns.filter((s) => s.tick === 20)).toHaveLength(5);
  });
});

describe("再現", () => {
  /** 決まった操作の列: 動き回りながら、ときどきボタンを押す */
  function scripted(tick: number) {
    return {
      moveX: Math.sign(((tick * 7) % 13) - 6),
      moveY: Math.sign(((tick * 5) % 11) - 5),
      isButtonDown: tick % 30 < 15,
    };
  }

  function play(seed: number): number {
    const world = createWorld(defaultConfig(), seed, 1);
    for (let tick = 0; tick < 600; tick++) step(world, [scripted(tick)]);
    return worldHash(world);
  }

  it("同じシード・同じ操作なら同じ結果になる", () => {
    expect(play(123)).toBe(play(123));
  });

  it("シードが違えば敵の出方が変わる", () => {
    expect(play(1)).not.toBe(play(2));
  });
});
