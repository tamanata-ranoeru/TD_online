import {
  applyBroadcast,
  createWorld,
  handleRequest,
  isLocal,
  setRemotePosition,
  type SimConfig,
  type World,
} from "../sim";
import type { Link } from "./link";
import {
  parseMessage,
  type Member,
  type PositionMessage,
  type ReliableMessage,
} from "./messages";

/** 部屋の人数の上限(rules.md) */
export const MAX_PLAYERS = 4;
/** ホストの機体の番号 */
export const HOST_ID = 0;
/** 往復の時間を測る間隔 */
const PING_INTERVAL_MS = 1000;

export type SessionHandlers = {
  /** 部屋の顔ぶれが変わった */
  onLobby?(members: Member[]): void;
  /** 試合が始まった。myId はこの画面で操作する機体の番号 */
  onStart?(world: World, myId: number): void;
  /** ホストが一時停止・再開した(参加者だけ) */
  onPause?(isPaused: boolean): void;
  /** 相手とのつながりが切れた */
  onClose?(): void;
};

/** 確実な道で送るものを、1 フレーム分ためて 1 回で送る(docs/NETWORK.md の「送るタイミング」) */
function createOutbox(link: Link) {
  let items: ReliableMessage[] = [];
  return {
    push(item: ReliableMessage): void {
      items.push(item);
    },
    flush(): void {
      if (items.length === 0) return;
      link.send({ t: "batch", items }, "reliable");
      items = [];
    },
  };
}

/** 自分の機体の位置を速い道で送る。つかまれている・飛んでいる・復活待ちの間は送らない */
function positionsOf(
  world: World,
  ids: readonly number[],
  nextSeq: () => number,
): PositionMessage[] {
  const list: PositionMessage[] = [];
  for (const player of world.players) {
    if (!ids.includes(player.id)) continue;
    if (player.carry.kind !== "free" || player.life.kind === "dead") continue;
    list.push({
      t: "pos",
      id: player.id,
      seq: nextSeq(),
      x: player.x,
      y: player.y,
      fx: player.facingX,
      fy: player.facingY,
    });
  }
  return list;
}

/** 位置の通し番号を見て、前に受け取ったものより古ければ捨てる */
function createFreshness() {
  const lastSeq = new Map<number, number>();
  return (message: PositionMessage): boolean => {
    const last = lastSeq.get(message.id) ?? -1;
    if (message.seq <= last) return false;
    lastSeq.set(message.id, message.seq);
    return true;
  };
}

type Guest = {
  id: number;
  name: string;
  link: Link;
  outbox: ReturnType<typeof createOutbox>;
  isConnected: boolean;
};

/**
 * ホスト。参加者をまとめ、ホストが決めるものを決めて配る。
 * 参加者から届いたものは、そのフレームの終わりにまとめて全員へ送る
 */
export function createHostSession(
  config: SimConfig,
  hostName: string,
  handlers: SessionHandlers = {},
) {
  const guests: Guest[] = [];
  let world: World | null = null;
  let seq = 0;
  const isFresh = createFreshness();

  const members = (): Member[] => [
    { id: HOST_ID, name: hostName },
    ...guests
      .filter((g) => g.isConnected)
      .map((g) => ({ id: g.id, name: g.name })),
  ];

  const toAll = (item: ReliableMessage): void => {
    for (const guest of guests) if (guest.isConnected) guest.outbox.push(item);
  };

  const announceLobby = (): void => {
    const list = members();
    toAll({ t: "lobby", members: list });
    handlers.onLobby?.(list);
  };

  const freeId = (): number | null => {
    for (let id = 1; id < MAX_PLAYERS; id++) {
      if (!guests.some((g) => g.isConnected && g.id === id)) return id;
    }
    return null;
  };

  const receive = (guest: Guest, data: unknown): void => {
    const message = parseMessage(data);
    if (message === null) return;
    if (message.t === "pos") {
      // 他人の機体の位置は受け取らない(なりすましを防ぐためではなく、取り違えを防ぐため)
      if (message.id !== guest.id || !isFresh(message)) return;
      if (world !== null)
        setRemotePosition(world, message.id, toState(message));
      for (const other of guests) {
        if (other !== guest && other.isConnected) {
          other.link.send(message, "fast");
        }
      }
      return;
    }
    for (const item of message.items) {
      switch (item.t) {
        case "hello":
          guest.name = item.name || `プレイヤー${String(guest.id + 1)}`;
          announceLobby();
          break;
        case "ping":
          guest.outbox.push({ t: "pong", at: item.at });
          break;
        case "req":
          // 自分の機体のことしか頼めない
          if (world !== null && item.r.playerId === guest.id) {
            handleRequest(world, item.r);
          }
          break;
        default:
          break;
      }
    }
  };

  return {
    /** 参加者がつながった。部屋が満員なら断る */
    addGuest(link: Link): void {
      const id = world === null ? freeId() : null;
      if (id === null) {
        link.close();
        return;
      }
      const guest: Guest = {
        id,
        name: `プレイヤー${String(id + 1)}`,
        link,
        outbox: createOutbox(link),
        isConnected: true,
      };
      guests.push(guest);
      link.onMessage((data) => {
        receive(guest, data);
      });
      link.onClose(() => {
        guest.isConnected = false;
        // 試合中に抜けた人の機体は、その場に残る(CPU に替えるのは MVP の後)
        if (world === null) announceLobby();
      });
      guest.outbox.push({ t: "welcome", id });
      announceLobby();
    },

    members,

    /** 試合を始める。番号を 0 から詰め直してから配る */
    start(seed: number): World {
      const connected = guests.filter((g) => g.isConnected);
      connected.forEach((guest, index) => {
        guest.id = index + 1;
        guest.outbox.push({ t: "welcome", id: guest.id });
      });
      const playerCount = connected.length + 1;
      toAll({ t: "lobby", members: members() });
      toAll({ t: "start", seed, playerCount });
      world = createWorld(config, seed, playerCount, {
        role: "host",
        localIds: [HOST_ID],
      });
      handlers.onStart?.(world, HOST_ID);
      return world;
    },

    /** 一時停止・再開を全員に配る(ホストのブラウザが裏に回ったとき) */
    setPaused(isPaused: boolean): void {
      toAll({ t: "pause", isPaused });
    },

    /** 1 tick ごと。自分の機体の位置を速い道で配る */
    afterStep(current: World): void {
      for (const message of positionsOf(
        current,
        current.localIds,
        () => seq++,
      )) {
        for (const guest of guests) {
          if (guest.isConnected) guest.link.send(message, "fast");
        }
      }
    },

    /** フレームの終わり。sim が出したものと、たまったものをまとめて送る */
    flush(current: World | null): void {
      if (current !== null) {
        for (const out of current.outbox) {
          if (out.to === "all") toAll({ t: "msg", m: out.message });
          if (out.to === "one") {
            const guest = guests.find((g) => g.id === out.playerId);
            guest?.outbox.push({ t: "msg", m: out.message });
          }
        }
        current.outbox = [];
      }
      for (const guest of guests) if (guest.isConnected) guest.outbox.flush();
    },

    close(): void {
      for (const guest of guests) guest.link.close();
    },
  };
}

export type HostSession = ReturnType<typeof createHostSession>;

function toState(message: PositionMessage) {
  return {
    x: message.x,
    y: message.y,
    facingX: message.fx,
    facingY: message.fy,
  };
}

/** 参加者。自分の機体のことをホストに送り、ホストから届いたものを自分の世界に反映する */
export function createClientSession(
  config: SimConfig,
  link: Link,
  name: string,
  handlers: SessionHandlers = {},
) {
  const outbox = createOutbox(link);
  const isFresh = createFreshness();
  let world: World | null = null;
  let myId: number | null = null;
  let seq = 0;
  let roundTripMs: number | null = null;
  let lastPingAt = -Infinity;

  outbox.push({ t: "hello", name });
  outbox.flush();

  link.onClose(() => handlers.onClose?.());
  link.onMessage((data) => {
    const message = parseMessage(data);
    if (message === null) return;
    if (message.t === "pos") {
      if (world !== null && isFresh(message) && !isLocal(world, message.id)) {
        setRemotePosition(world, message.id, toState(message));
      }
      return;
    }
    for (const item of message.items) {
      switch (item.t) {
        case "welcome":
          myId = item.id;
          break;
        case "lobby":
          handlers.onLobby?.(item.members);
          break;
        case "start":
          if (myId === null) break;
          world = createWorld(config, item.seed, item.playerCount, {
            role: "client",
            localIds: [myId],
          });
          handlers.onStart?.(world, myId);
          break;
        case "msg":
          if (world !== null) applyBroadcast(world, item.m);
          break;
        case "pause":
          handlers.onPause?.(item.isPaused);
          break;
        case "pong":
          roundTripMs = performance.now() - item.at;
          break;
        default:
          break;
      }
    }
  });

  return {
    /** 1 tick ごと。自分の機体の位置を速い道で送る */
    afterStep(current: World): void {
      for (const message of positionsOf(
        current,
        current.localIds,
        () => seq++,
      )) {
        link.send(message, "fast");
      }
    },

    /** フレームの終わり。自分の機体のことをまとめてホストへ送る */
    flush(current: World | null): void {
      if (current !== null) {
        for (const out of current.outbox) {
          if (out.to === "host") outbox.push({ t: "req", r: out.request });
        }
        current.outbox = [];
      }
      const now = performance.now();
      if (now - lastPingAt >= PING_INTERVAL_MS) {
        lastPingAt = now;
        outbox.push({ t: "ping", at: now });
      }
      outbox.flush();
    },

    /** ホストとの往復の時間(まだ測れていなければ null) */
    roundTripMs: (): number | null => roundTripMs,

    close(): void {
      link.close();
    },
  };
}

export type ClientSession = ReturnType<typeof createClientSession>;
