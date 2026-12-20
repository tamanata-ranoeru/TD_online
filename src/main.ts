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
import { createRenderer, createScene } from "./render";
import {
  createWorld,
  doorNear,
  findPlayer,
  heartbeatLevel,
  runCommand,
  step,
  type PlayerCommand,
  type PlayerInput,
  type World,
} from "./sim";
import {
  createBot,
  createHeartbeat,
  createHud,
  createInput,
  type Bot,
  type KeyAction,
  type LobbyInfo,
  type Screen,
} from "./ui";

const container = document.getElementById("game");
const uiRoot = document.getElementById("ui");
if (container === null || uiRoot === null) {
  throw new Error("#game または #ui が index.html にない");
}

const app = await createRenderer(container);
const scene = createScene(app);

const TICK_MS = 1000 / TICK_RATE;
/** 処理が詰まったときに、まとめて進める tick の上限 */
const MAX_TICKS_PER_FRAME = 5;
/** 1 台で試すときのマーモットの数(docs/specs/mvp.md) */
const SOLO_PLAYERS = 3;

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
/** 今操作しているマーモット。1 台で試すときは切り替えられる */
let myId = 0;
/** 前のフレームで外にいた、操作中の 1 匹の番号。替わったらカメラを合わせ直す */
let lookingId: number | null = null;
let lobby: LobbyInfo | null = null;
let bots = new Map<number, Bot>();
let pending = 0;
/** 前に 1 人で試したときの役。もう一度遊ぶときに使う */
let soloAsCommander = false;

const session = (): HostSession | ClientSession | null =>
  mode.kind === "solo" ? null : mode.session;

const beginMatch = (started: World, id: number): void => {
  world = started;
  myId = id;
  screen = "playing";
  pending = 0;
  bots = new Map(
    started.localIds.map((localId) => [
      localId,
      createBot(localId, (Date.now() + localId) >>> 0),
    ]),
  );
  scene.reset();
  heartbeat.enableSound();
};

const updateMembers = (members: Member[]): void => {
  if (lobby !== null) lobby = { ...lobby, members };
};

/** 1 人で試す。司令にならないときは、自動の 1 匹が司令をする */
const startSolo = (isCommander: boolean): void => {
  soloAsCommander = isCommander;
  mode = { kind: "solo" };
  lobby = null;
  // 乱数のシードは試合ごとに変える(sim の中では Date.now を使わない)
  const localIds = Array.from({ length: SOLO_PLAYERS }, (_, id) => id);
  beginMatch(
    createWorld(Date.now() >>> 0, SOLO_PLAYERS, {
      role: "solo",
      localIds,
      commanderId: isCommander ? 0 : SOLO_PLAYERS - 1,
    }),
    0,
  );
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
  const hostSession = createHostSession(name || "ホスト", {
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

const hud = createHud(uiRoot, {
  onSolo: startSolo,
  onReplay: () => {
    startSolo(soloAsCommander);
  },
  onHost: startHost,
  onJoin: startJoin,
  onStartMatch: () => {
    if (mode.kind === "host" && world === null) {
      mode.session.start(Date.now() >>> 0);
    }
  },
  onBackToTitle: () => {
    location.href = location.pathname;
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
    mode.session.flush();
  }
});

const command = (playerId: number, order: PlayerCommand): void => {
  if (world !== null && screen === "playing") {
    runCommand(world, playerId, order);
  }
};

const onKey = (action: KeyAction): void => {
  if (action === "toggleSound") heartbeat.toggleSound();
  if (world === null || screen !== "playing") return;
  switch (action) {
    case "switchPlayer": {
      const { localIds } = world;
      const next = (localIds.indexOf(myId) + 1) % localIds.length;
      myId = localIds[next] ?? myId;
      break;
    }
  }
};

const heartbeat = createHeartbeat(uiRoot);
const input = createInput(window, {
  onKey,
  onPoint: (clientX, clientY, isSecondary) => {
    if (world === null) return;
    if (findPlayer(world, myId)?.status.kind !== "seated") return;
    const at = scene.mapPointAt(world, clientX, clientY);
    if (at === null) return;
    const door = doorNear(world, at);
    if (door === undefined) {
      command(myId, { kind: isSecondary ? "mark" : "fire", ...at });
      return;
    }
    scene.watchDoor(door.tile);
    if (!isSecondary) command(myId, { kind: "door", tile: door.tile });
  },
});

/** 操作している 1 匹は入力で、残りは自動で動かす(?bot=1 なら全部自動) */
const sampleInputs = (current: World): PlayerInput[] =>
  current.players.map((player) => {
    const bot = bots.get(player.id);
    if (player.id === myId && !useBot) {
      return input.sample();
    }
    if (bot === undefined) return { moveX: 0, moveY: 0 };
    const order = bot.command(current);
    if (order !== null) command(player.id, order);
    return bot.sample(current);
  });

const debugText = (): string | null => {
  if (!showDebug) return null;
  const lines = [
    `役割 ${mode.kind} / 番号 ${String(myId)} / fps ${String(Math.round(app.ticker.FPS))}`,
  ];
  if (world !== null) {
    lines.push(
      `tick ${String(world.tick)} / 人数 ${String(world.players.length)}`,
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

/** 外にいる間だけ向きを変えられる。操作する 1 匹が替わったら、その向きに合わせる */
const updateCamera = (current: World | null, elapsedSeconds: number): void => {
  const me = current === null ? undefined : findPlayer(current, myId);
  const isOutside = screen === "playing" && me?.status.kind === "outside";
  const isOver = current !== null && current.phase.kind !== "night";
  const isLooking = isOutside && !isOver;
  if (isLooking && lookingId !== myId) {
    input.lookAt({ x: me.headingX, y: me.headingY });
  }
  lookingId = isLooking ? myId : null;
  if (isLooking) input.update(elapsedSeconds);
  const isCalm = current === null || me === undefined || !isLooking;
  heartbeat.update(isCalm ? 0 : heartbeatLevel(current, me), elapsedSeconds);
};

app.ticker.add((ticker) => {
  const current = world;
  updateCamera(current, ticker.deltaMS / 1000);
  if (current !== null && screen === "playing") {
    pending = Math.min(pending + ticker.deltaMS, TICK_MS * MAX_TICKS_PER_FRAME);
    while (pending >= TICK_MS) {
      step(current, sampleInputs(current));
      scene.addEvents(current.events);
      hud.addEvents(current.events);
      session()?.afterStep(current);
      pending -= TICK_MS;
    }
  }
  // 確実な道で送るものは、フレームの終わりにまとめて送る
  session()?.flush();
  if (current !== null) {
    const me = findPlayer(current, myId);
    const yaw =
      useBot && me !== undefined
        ? Math.atan2(me.facingY, me.facingX)
        : input.yaw();
    const elapsed = screen === "playing" ? ticker.deltaMS / 1000 : 0;
    scene.draw(current, myId, yaw, pending / TICK_MS, elapsed);
  }
  hud.update({
    screen,
    lobby,
    world: current,
    myId,
    debug: debugText(),
  });
});
