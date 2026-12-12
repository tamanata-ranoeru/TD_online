import { describe, expect, it } from "vitest";
import {
  NO_INPUT,
  defaultConfig,
  step,
  type Bomb,
  type PlayerInput,
  type SimConfig,
  type World,
} from "../sim";
import { createMemoryNetwork, NO_FAULTS, type Faults } from "./memory";
import { createClientSession, createHostSession } from "./session";

/** 1 フレーム = 1 tick(50ms)として進める */
const FRAME_MS = 50;

/** 敵が自動では出てこない、壁のない小さなマップ */
function quietConfig(): SimConfig {
  const base = defaultConfig();
  const quietWave = {
    durationTicks: 100_000,
    sides: ["top" as const],
    groupIntervalTicks: 100_000,
    smallPerGroup: 0,
    bomberPerGroup: 0,
    groupSpread: 0,
    quietTicksAtEnd: 0,
  };
  return {
    ...base,
    stage: {
      tileSize: 20,
      layout: Array.from({ length: 15 }, () => ".".repeat(20)),
    },
    waves: [quietWave, quietWave],
    base: { hp: 10, radius: 10 },
    rack: {
      slots: 2,
      refillTicks: 1000,
      slotOffsets: [
        { x: -10, y: 30 },
        { x: 10, y: 30 },
      ],
    },
  };
}

/** ホスト 1 人と参加者 2 人。全員の世界を、同じ回線の時計で進める */
function setup(faults: Faults = NO_FAULTS) {
  const net = createMemoryNetwork(faults, 7);
  const config = quietConfig();
  const worlds: (World | null)[] = [null, null, null];
  const host = createHostSession(config, "ホスト", {
    onStart: (world) => (worlds[0] = world),
  });
  const clients = [1, 2].map((slot) => {
    const [hostEnd, clientEnd] = net.pair();
    host.addGuest(hostEnd);
    return createClientSession(config, clientEnd, `参加者${String(slot)}`, {
      onStart: (world) => (worlds[slot] = world),
    });
  });
  const sessions = [host, ...clients];

  const frame = (inputs: PlayerInput[] = []): void => {
    sessions.forEach((session, slot) => {
      const world = worlds[slot] ?? null;
      if (world !== null) {
        const all = world.players.map((p) =>
          world.localIds.includes(p.id) ? (inputs[slot] ?? NO_INPUT) : NO_INPUT,
        );
        step(world, all);
        session.afterStep(world);
      }
      session.flush(world);
    });
    net.advance(FRAME_MS);
  };
  const run = (frames: number, inputs: PlayerInput[] = []): void => {
    for (let i = 0; i < frames; i++) frame(inputs);
  };

  // 部屋に入る → 開始
  run(4);
  host.start(1234);
  run(Math.ceil((faults.latencyMs + faults.jitterMs) / FRAME_MS) + 3);

  const world = (slot: number): World => {
    const w = worlds[slot];
    if (w === null || w === undefined) throw new Error("まだ始まっていない");
    return w;
  };
  return { net, host, frame, run, world, worlds: () => [0, 1, 2].map(world) };
}

const press: PlayerInput = { moveX: 0, moveY: 0, isButtonDown: true };

/** 全員の世界で、ある機体を同じ場所に置く */
function placePlayer(worlds: World[], id: number, x: number, y: number) {
  for (const world of worlds) {
    const player = world.players[id];
    if (player !== undefined) {
      Object.assign(player, {
        x,
        y,
        prevX: x,
        prevY: y,
        facingX: 0,
        facingY: 1,
      });
    }
  }
}

/** 誰が何をつかんでいるか(全員で比べるため) */
function holdings(world: World): string {
  return JSON.stringify(world.players.map((p) => p.held));
}

const conditions: [string, Faults][] = [
  ["遅れなし", NO_FAULTS],
  ["遅れ 100ms", { latencyMs: 100, jitterMs: 0, fastLoss: 0 }],
  [
    "遅れ 300ms・ばらつき・取りこぼし",
    { latencyMs: 300, jitterMs: 80, fastLoss: 0.2 },
  ],
];

describe.each(conditions)("通信(%s)", (_, faults) => {
  it("全員が試合を始め、番号が 0・1・2 になる", () => {
    const game = setup(faults);
    const worlds = game.worlds();
    expect(worlds.map((w) => w.players.length)).toEqual([3, 3, 3]);
    expect(worlds.map((w) => w.localIds)).toEqual([[0], [1], [2]]);
    expect(worlds.map((w) => w.role)).toEqual(["host", "client", "client"]);
  });

  it("2 人が同じ棚の爆弾を同時につかもうとしたら、先に届いたほうだけがつかみ、全員で一致する", () => {
    const game = setup(faults);
    const worlds = game.worlds();
    const host = game.world(0);
    const slot = { x: host.base.x - 10, y: host.base.y + 30 };
    placePlayer(worlds, 1, slot.x - 4, slot.y);
    placePlayer(worlds, 2, slot.x + 4, slot.y);
    game.frame([NO_INPUT, press, press]);
    game.run(20, [NO_INPUT, press, press]);

    const holders = worlds.map(holdings);
    expect(new Set(holders).size).toBe(1);
    const held = host.players.filter((p) => p.held !== null);
    expect(held).toHaveLength(1);
    expect(worlds.map((w) => w.rack[0]?.isFilled)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("投げた爆弾は、全員の画面で飛んで着地する", () => {
    const game = setup(faults);
    const worlds = game.worlds();
    const host = game.world(0);
    placePlayer(worlds, 1, host.base.x - 10, host.base.y + 26);
    game.frame([NO_INPUT, press]);
    game.run(10, [NO_INPUT, press]);
    game.run(40);
    for (const world of worlds) {
      expect(world.bombs).toHaveLength(1);
      expect(world.bombs[0]?.carry.kind).toBe("free");
      expect(world.bombs[0]?.y ?? 0).toBeGreaterThan(host.base.y + 60);
    }
  });

  it("拠点の体力はホストだけが減らし、全員で一致する", () => {
    const game = setup(faults);
    const worlds = game.worlds();
    for (const world of worlds) {
      world.enemies.push({
        id: 777,
        kind: "small",
        x: world.base.x,
        y: world.base.y + 40,
        z: 0,
        prevX: world.base.x,
        prevY: world.base.y + 40,
        prevZ: 0,
        hp: 2,
        carry: { kind: "free" },
        fuseLeft: null,
        vx: 0,
        vy: 0,
      });
    }
    game.run(60);
    expect(worlds.map((w) => w.base.hp)).toEqual([9, 9, 9]);
  });

  it("ホストの画面でだけ倒れた敵は、参加者の画面でも倒れてお金を落とす", () => {
    const game = setup(faults);
    const worlds = game.worlds();
    for (const world of worlds) {
      world.enemies.push({
        id: 555,
        kind: "small",
        x: 40,
        y: 40,
        z: 0,
        prevX: 40,
        prevY: 40,
        prevZ: 0,
        hp: 99,
        carry: { kind: "free" },
        fuseLeft: null,
        vx: 0,
        vy: 0,
      });
    }
    // ホストの画面にだけ、すぐ爆発する爆弾がある
    const bomb: Bomb = {
      id: 999,
      kind: "bomb",
      x: 40,
      y: 40,
      z: 0,
      prevX: 40,
      prevY: 40,
      prevZ: 0,
      carry: { kind: "free" },
      fuseLeft: 1,
      ownerId: null,
    };
    game.world(0).bombs.push(bomb);
    const enemy = game.world(0).enemies.find((e) => e.id === 555);
    if (enemy !== undefined) enemy.hp = 1;
    game.run(20);
    for (const world of worlds) {
      expect(world.enemies.some((e) => e.id === 555)).toBe(false);
    }
    expect(game.world(1).coins.map((c) => c.id)).toEqual([555]);
  });

  it("参加者がお金を拾うと、ホストが所持金を足し、全員の画面でお金が消えて所持金がそろう", () => {
    const game = setup(faults);
    const worlds = game.worlds();
    placePlayer(worlds, 1, 100, 100);
    for (const world of worlds) {
      world.coins.push({ id: 4242, x: 100, y: 100, value: 7 });
    }
    game.run(30);
    for (const world of worlds) {
      expect(world.coins).toHaveLength(0);
      expect(world.players[1]?.money).toBe(7);
    }
  });

  it("参加者の位置が、ホストともう 1 人の参加者に届く", () => {
    const game = setup(faults);
    const client = game.world(1);
    const player = client.players[1];
    if (player === undefined) throw new Error("いない");
    Object.assign(player, { x: 50, y: 70 });
    game.run(20);
    expect(game.world(0).players[1]?.x).toBeCloseTo(50);
    expect(game.world(2).players[1]?.y).toBeCloseTo(70);
  });
});
