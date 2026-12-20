import { describe, expect, it } from "vitest";
import { step, type PlayerInput, type World } from "../sim";
import { createMemoryNetwork, NO_FAULTS, type Faults } from "./memory";
import type { Member } from "./messages";
import { MAX_PLAYERS, createClientSession, createHostSession } from "./session";

/** 1 フレーム = 1 tick(50ms)として進める */
const FRAME_MS = 50;

/** ホスト 1 人と参加者 guestCount 人の部屋。全員の世界を、同じ回線の時計で進める */
function setup(faults: Faults = NO_FAULTS, guestCount = 2) {
  const net = createMemoryNetwork(faults, 7);
  const worlds = new Map<number, World>();
  const lobbies = new Map<number, Member[]>();
  const pauses: boolean[][] = [];
  const closed: number[] = [];
  const host = createHostSession("ホスト", {
    onStart: (world) => worlds.set(0, world),
    onLobby: (members) => lobbies.set(0, members),
  });
  const join = (slot: number) => {
    const [hostEnd, clientEnd] = net.pair();
    const heard: boolean[] = [];
    pauses.push(heard);
    const client = createClientSession(clientEnd, `参加者${String(slot)}`, {
      onStart: (world) => worlds.set(slot, world),
      onLobby: (members) => lobbies.set(slot, members),
      onPause: (isPaused) => heard.push(isPaused),
      onClose: () => closed.push(slot),
    });
    host.addGuest(hostEnd);
    return client;
  };
  const sessions = [
    host,
    ...Array.from({ length: guestCount }, (_, i) => join(i + 1)),
  ];

  const run = (frames: number, inputs: PlayerInput[] = []): void => {
    for (let i = 0; i < frames; i++) {
      sessions.forEach((session, slot) => {
        const world = worlds.get(slot);
        if (world !== undefined) {
          step(world, inputs);
          session.afterStep(world);
        }
        session.flush();
      });
      net.advance(FRAME_MS);
    }
  };
  const world = (slot: number): World => {
    const found = worlds.get(slot);
    if (found === undefined) throw new Error("まだ始まっていない");
    return found;
  };
  /** 送ったものが全員に届くまで進める */
  const settle = (): void => {
    run(20);
  };
  settle();
  return { host, sessions, join, run, settle, world, lobbies, pauses, closed };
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
  it("部屋の顔ぶれが全員でそろう", () => {
    const game = setup(faults);
    const expected = [
      { id: 0, name: "ホスト" },
      { id: 1, name: "参加者1" },
      { id: 2, name: "参加者2" },
    ];
    for (const slot of [0, 1, 2]) {
      expect(game.lobbies.get(slot)).toEqual(expected);
    }
  });

  it("全員が試合を始め、番号が 0・1・2 になる", () => {
    const game = setup(faults);
    game.host.start(1234);
    game.settle();
    const worlds = [0, 1, 2].map(game.world);
    expect(worlds.map((w) => w.players.length)).toEqual([3, 3, 3]);
    expect(worlds.map((w) => w.localIds)).toEqual([[0], [1], [2]]);
    expect(worlds.map((w) => w.role)).toEqual(["host", "client", "client"]);
  });

  it("開始の前に抜けた人がいたら、番号を詰めて始める", () => {
    const game = setup(faults);
    game.sessions[1]?.close();
    game.host.start(1234);
    game.settle();
    expect(game.world(0).players).toHaveLength(2);
    expect(game.world(2).localIds).toEqual([1]);
  });

  it("全員の位置が、全員の画面で一致する", () => {
    const game = setup(faults);
    game.host.start(1234);
    game.settle();
    game.run(20, [
      { moveX: 1, moveY: 0 },
      { moveX: 0, moveY: 1 },
      { moveX: -1, moveY: -1 },
    ]);
    game.settle();
    const positions = [0, 1, 2].map((slot) =>
      game.world(slot).players.map((p) => [p.x, p.y]),
    );
    expect(positions[1]).toEqual(positions[0]);
    expect(positions[2]).toEqual(positions[0]);
    // 動いていないのに一致しただけ、ではないこと
    const xs = positions[0]?.map(([x]) => x);
    expect(xs?.[0]).toBeGreaterThan(xs?.[2] ?? Infinity);
  });

  it("ホストの一時停止と再開が、順番どおりに全員へ届く", () => {
    const game = setup(faults);
    game.host.start(1234);
    game.host.setPaused(true);
    game.host.setPaused(false);
    game.settle();
    expect(game.pauses).toEqual([
      [true, false],
      [true, false],
    ]);
  });
});

describe("部屋に入れないとき", () => {
  it("満員なら断る", () => {
    const game = setup(NO_FAULTS, MAX_PLAYERS - 1);
    game.join(MAX_PLAYERS);
    expect(game.closed).toEqual([MAX_PLAYERS]);
    expect(game.host.members()).toHaveLength(MAX_PLAYERS);
  });

  it("試合が始まっていたら断る", () => {
    const game = setup();
    game.host.start(1);
    game.join(3);
    expect(game.closed).toEqual([3]);
  });
});
