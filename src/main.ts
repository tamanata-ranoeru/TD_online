import { TICK_RATE } from "./data";
import {
  createClientSession,
  createHostSession,
  hostRoom,
  joinRoom,
  normalizeRoomCode,
  randomRoomCode,
  withFaults,
  type ClientSession,
  type Faults,
  type HostSession,
  type Link,
  type Member,
} from "./net";
import { createRenderer, createScene, createTextures } from "./render";
import {
  NO_INPUT,
  createWorld,
  defaultConfig,
  step,
  submit,
  type PlayerInput,
  type Request,
  type World,
} from "./sim";
import {
  createBot,
  createHud,
  createKeyboardInput,
  type LobbyInfo,
  type Screen,
} from "./ui";

const container = document.getElementById("game");
const uiRoot = document.getElementById("ui");
if (container === null || uiRoot === null) {
  throw new Error("#game または #ui が index.html にない");
}

const app = await createRenderer(container);
const scene = createScene(app, createTextures());
const keyboard = createKeyboardInput(window);

const TICK_MS = 1000 / TICK_RATE;
/** 処理が詰まったときに、まとめて進める tick の上限 */
const MAX_TICKS_PER_FRAME = 5;

// 確認用の仕掛け(docs/TESTING.md)。
// ?bot=1 自動で動く、?lag=150&loss=5 わざと遅らせる・捨てる、?debug=1 画面の隅に様子を出す
const params = new URLSearchParams(location.search);
const useBot = params.get("bot") === "1";
const showDebug = params.get("debug") === "1";
const lagMs = Number(params.get("lag") ?? "0") || 0;
const lossPercent = Number(params.get("loss") ?? "0") || 0;
const faults: Faults | null =
  lagMs > 0 || lossPercent > 0
    ? { latencyMs: lagMs, jitterMs: lagMs * 0.2, fastLoss: lossPercent / 100 }
    : null;
const prepare = (link: Link): Link =>
  faults === null ? link : withFaults(link, faults);

type Mode =
  | { kind: "solo" }
  | { kind: "host"; session: HostSession; closeRoom: () => void }
  | { kind: "client"; session: ClientSession };

let mode: Mode = { kind: "solo" };
let world: World | null = null;
let screen: Screen = "title";
let myId = 0;
let lobby: LobbyInfo | null = null;
let names = new Map<number, string>();
let bot: ReturnType<typeof createBot> | null = null;
let pending = 0;

const session = (): HostSession | ClientSession | null =>
  mode.kind === "solo" ? null : mode.session;

const beginMatch = (started: World, id: number): void => {
  world = started;
  myId = id;
  screen = "playing";
  pending = 0;
  bot = useBot ? createBot(id) : null;
};

const updateMembers = (members: Member[]): void => {
  names = new Map(members.map((m) => [m.id, m.name]));
  if (lobby !== null) lobby = { ...lobby, members };
};

const startSolo = (): void => {
  mode = { kind: "solo" };
  lobby = null;
  // 乱数のシードは試合ごとに変える(sim の中では Date.now を使わない)
  beginMatch(createWorld(defaultConfig(), Date.now() >>> 0, 1), 0);
};

const startHost = (name: string): void => {
  const code = randomRoomCode();
  lobby = {
    isHost: true,
    code: null,
    members: [],
    status: "部屋を作っています…",
  };
  screen = "lobby";
  const hostSession = createHostSession(defaultConfig(), name || "ホスト", {
    onLobby: updateMembers,
    onStart: beginMatch,
  });
  mode = { kind: "host", session: hostSession, closeRoom: () => undefined };
  hostRoom(code, (link) => {
    hostSession.addGuest(prepare(link));
  })
    .then((room) => {
      if (mode.kind === "host") {
        mode.closeRoom = () => {
          room.close();
        };
      }
      if (lobby !== null) {
        lobby = { ...lobby, code: room.code, status: "参加者を待っています" };
      }
    })
    .catch(() => {
      if (lobby !== null) {
        lobby = {
          ...lobby,
          status: "部屋を作れませんでした。もう一度試してください",
        };
      }
    });
};

const startJoin = (rawCode: string, name: string): void => {
  const code = normalizeRoomCode(rawCode);
  if (code === "") return;
  lobby = { isHost: false, code, members: [], status: "つないでいます…" };
  screen = "lobby";
  joinRoom(code)
    .then((link) => {
      const clientSession = createClientSession(
        defaultConfig(),
        prepare(link),
        name || "参加者",
        {
          onLobby: updateMembers,
          onStart: beginMatch,
          onPause: (isPaused) => {
            if (screen === "playing" || screen === "paused") {
              screen = isPaused ? "paused" : "playing";
              pending = 0;
            }
          },
          onClose: () => {
            screen = "closed";
          },
        },
      );
      mode = { kind: "client", session: clientSession };
      if (lobby !== null) lobby = { ...lobby, status: "つながりました" };
    })
    .catch(() => {
      if (lobby !== null) {
        lobby = {
          ...lobby,
          status: "つながりませんでした。部屋のコードを確かめてください",
        };
      }
    });
};

/** 自分の機体の強化を頼む(1 人用とホストはその場で決まる) */
const request = (make: (playerId: number) => Request): void => {
  if (world !== null) submit(world, make(myId));
};

const hud = createHud(uiRoot, {
  onSolo: startSolo,
  onHost: startHost,
  onJoin: startJoin,
  onStartMatch: () => {
    if (mode.kind === "host" && world === null) {
      mode.session.start(Date.now() >>> 0);
    }
  },
  onAgain: () => {
    if (mode.kind === "solo") {
      startSolo();
      return;
    }
    // 複数人のときはタイトルからやり直す
    location.href = location.pathname;
  },
  onBuy: (index) => {
    request((playerId) => ({ kind: "buy", playerId, index }));
  },
  onReroll: () => {
    request((playerId) => ({ kind: "reroll", playerId }));
  },
  onReady: () => {
    request((playerId) => ({ kind: "ready", playerId }));
  },
});

// 1 人用とホストは、裏に回ったら試合全体を一時停止する。
// 参加者は止めない(位置が届かなくなるので、ホストが気づく。docs/ARCHITECTURE.md)
document.addEventListener("visibilitychange", () => {
  if (mode.kind === "client" || world === null) return;
  if (screen !== "playing" && screen !== "paused") return;
  screen = document.hidden ? "paused" : "playing";
  pending = 0;
  if (mode.kind === "host") {
    mode.session.setPaused(document.hidden);
    // 裏に回ると描画のループが止まるので、ここで送り切る
    mode.session.flush(world);
  }
});

const sampleInput = (current: World): PlayerInput =>
  bot === null ? keyboard.sample() : bot.sample(current);

const debugText = (): string | null => {
  if (!showDebug) return null;
  const lines = [
    `役割 ${mode.kind} / 番号 ${String(myId)} / fps ${String(Math.round(app.ticker.FPS))}`,
  ];
  if (world !== null) {
    lines.push(
      `tick ${String(world.tick)} / 敵 ${String(world.enemies.length)} / 人数 ${String(world.players.length)}`,
    );
  }
  if (mode.kind === "client") {
    const rtt = mode.session.roundTripMs();
    lines.push(`往復 ${rtt === null ? "-" : `${String(Math.round(rtt))}ms`}`);
  }
  if (faults !== null) {
    lines.push(
      `わざと遅らせる ${String(lagMs)}ms / 捨てる ${String(lossPercent)}%`,
    );
  }
  return lines.join("\n");
};

app.ticker.add((ticker) => {
  const current = world;
  if (current !== null && screen === "playing") {
    pending = Math.min(pending + ticker.deltaMS, TICK_MS * MAX_TICKS_PER_FRAME);
    while (pending >= TICK_MS) {
      const input = sampleInput(current);
      step(
        current,
        current.players.map((p) =>
          current.localIds.includes(p.id) ? input : NO_INPUT,
        ),
      );
      session()?.afterStep(current);
      scene.addEvents(current.events);
      pending -= TICK_MS;
    }
  }
  // 確実な道で送るものは、フレームの終わりにまとめて送る
  session()?.flush(current);
  if (current !== null) scene.draw(current, pending / TICK_MS, myId);
  hud.update({
    screen,
    world: current,
    myId,
    isSolo: mode.kind === "solo",
    lobby,
    names,
    debug: debugText(),
  });
});
