import Peer, { type DataConnection } from "peerjs";
import type { Link } from "./link";

/**
 * PeerJS でつなぐ(docs/NETWORK.md の「つながり方」)。
 * 1 人の相手につき 2 本の DataConnection を開く(確実な道と速い道)。
 * 部屋のコードは PeerJS の ID の後ろの部分。ホストが ID を決め、参加者はそこへつなぐ
 */

/** ICE に使うサーバー。MVP は Cloudflare の STUN だけ(TURN は後の版) */
const ICE_SERVERS = [{ urls: "stun:stun.cloudflare.com:3478" }];
/** PeerJS の公開サーバーで、他のアプリの ID とぶつからないように付ける */
const ID_PREFIX = "td-online-room-";
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

const RELIABLE = "reliable";
const FAST = "fast";

function newPeer(id?: string): Peer {
  const options = { config: { iceServers: ICE_SERVERS } };
  // PeerJS の型は設定をクラスとして宣言しているが、実際はただのオブジェクトを受け取る
  /* eslint-disable @typescript-eslint/no-unsafe-class-instance-assignment */
  return id === undefined ? new Peer(options) : new Peer(id, options);
  /* eslint-enable @typescript-eslint/no-unsafe-class-instance-assignment */
}

/** 部屋のコード。読み間違えやすい文字(0 と O、1 と I など)は使わない */
export function randomRoomCode(): string {
  return Array.from({ length: CODE_LENGTH }, () =>
    CODE_LETTERS.charAt(Math.floor(Math.random() * CODE_LETTERS.length)),
  ).join("");
}

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

/** 2 本の DataConnection を 1 つの Link にまとめる */
function linkOf(reliable: DataConnection, fast: DataConnection): Link {
  const closeHandlers: (() => void)[] = [];
  let isClosed = false;
  const closeAll = (): void => {
    if (isClosed) return;
    isClosed = true;
    reliable.close();
    fast.close();
    for (const handler of closeHandlers) handler();
  };
  reliable.on("close", closeAll);
  fast.on("close", closeAll);
  reliable.on("error", closeAll);
  return {
    send(message, channel) {
      if (isClosed) return;
      const connection = channel === "fast" ? fast : reliable;
      if (connection.open) void connection.send(message);
    },
    onMessage(handler) {
      reliable.on("data", handler);
      fast.on("data", handler);
    },
    onClose(handler) {
      closeHandlers.push(handler);
    },
    close: closeAll,
  };
}

const opened = (connection: DataConnection): Promise<void> =>
  new Promise((resolve, reject) => {
    if (connection.open) {
      resolve();
      return;
    }
    connection.on("open", () => {
      resolve();
    });
    connection.on("error", reject);
  });

/** 部屋を作る。参加者がつながるたびに onGuest が呼ばれる */
export function hostRoom(
  code: string,
  onGuest: (link: Link) => void,
): Promise<{ code: string; close(): void }> {
  const peer = newPeer(ID_PREFIX + code);
  // 相手ごとに、2 本そろうまで待つ
  const pending = new Map<string, Partial<Record<string, DataConnection>>>();
  peer.on("connection", (connection) => {
    const pair = pending.get(connection.peer) ?? {};
    pair[connection.label] = connection;
    pending.set(connection.peer, pair);
    const reliable = pair[RELIABLE];
    const fast = pair[FAST];
    if (reliable === undefined || fast === undefined) return;
    pending.delete(connection.peer);
    void Promise.all([opened(reliable), opened(fast)]).then(() => {
      onGuest(linkOf(reliable, fast));
    });
  });
  return new Promise((resolve, reject) => {
    peer.on("open", () => {
      resolve({
        code,
        close: () => {
          peer.destroy();
        },
      });
    });
    peer.on("error", reject);
  });
}

/** 部屋に入る */
export function joinRoom(code: string): Promise<Link> {
  const peer = newPeer();
  return new Promise((resolve, reject) => {
    peer.on("error", reject);
    peer.on("open", () => {
      const hostId = ID_PREFIX + normalizeRoomCode(code);
      const reliable = peer.connect(hostId, {
        label: RELIABLE,
        reliable: true,
        serialization: "json",
      });
      // 速い道: 順番をそろえない(PeerJS では取りこぼしの回数は指定できない)
      const fast = peer.connect(hostId, {
        label: FAST,
        reliable: false,
        serialization: "json",
      });
      Promise.all([opened(reliable), opened(fast)])
        .then(() => {
          const link = linkOf(reliable, fast);
          link.onClose(() => {
            peer.destroy();
          });
          resolve(link);
        })
        .catch(reject);
    });
  });
}
