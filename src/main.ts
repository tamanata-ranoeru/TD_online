import { SOLO_PLAYERS, TICK_RATE } from "./data";
import { createRenderer, createScene } from "./render";
import {
  chooseWeapon,
  createBot,
  createWorld,
  step,
  type Bot,
  type Player,
  type PlayerInput,
  type World,
} from "./sim";
import { createHud, createInput, type KeyAction, type Screen } from "./ui";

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

// 確認用の仕掛け(docs/TESTING.md)。?bot=1 なら全員が自動で動く
const params = new URLSearchParams(location.search);
const useBot = params.get("bot") === "1";

let world: World | null = null;
let screen: Screen = "title";
/** 今操作しているキャラクター。1 台で試すときは Tab で替えられる */
let myId = 0;
let bots: Bot[] = [];
let pending = 0;

/** 1 台で試す(docs/specs/mvp.md)。乱数のシードは試合ごとに変える(sim の中では Date.now を使わない) */
const start = (): void => {
  const seed = Date.now() >>> 0;
  world = createWorld(seed, SOLO_PLAYERS);
  bots = world.players.map((player) =>
    createBot(player.id, (seed + (player.id + 1) * 7919) >>> 0),
  );
  myId = 0;
  screen = "playing";
  pending = 0;
  scene.reset();
};

const choose = (index: number): void => {
  if (world !== null && screen === "playing") chooseWeapon(world, myId, index);
};

const hud = createHud(uiRoot, { onStart: start, onChoose: choose });

const onKey = (action: KeyAction): void => {
  switch (action) {
    case "confirm":
      if (screen === "title" || world?.phase.kind === "matchOver") start();
      return;
    case "switchPlayer": {
      if (world === null) return;
      myId = (myId + 1) % world.players.length;
      return;
    }
    case "choose0":
      choose(0);
      return;
    case "choose1":
      choose(1);
      return;
    case "choose2":
      choose(2);
      return;
  }
};

const input = createInput(window, onKey);

// 裏に回ったら試合全体を一時停止する(docs/specs/rules.md の「一時停止」)
document.addEventListener("visibilitychange", () => {
  if (world === null || screen === "title") return;
  screen = document.hidden ? "paused" : "playing";
  pending = 0;
});

/**
 * 操作している 1 体はキーボードで、残りは自動で動かす。
 * 攻撃の通し番号は、そのキャラクターが最後に受け取った番号に足して作る。操作を替えても、攻撃が勝手に出ないように
 */
const inputFor = (current: World, player: Player): PlayerInput => {
  if (player.id === myId && !useBot) {
    const keys = input.sample();
    return {
      moveX: keys.moveX,
      moveY: keys.moveY,
      isAttackHeld: keys.isAttackHeld,
      attackCount: player.lastAttackCount + (keys.isAttackPressed ? 1 : 0),
    };
  }
  const bot = bots[player.id];
  if (bot === undefined) {
    return {
      moveX: 0,
      moveY: 0,
      isAttackHeld: false,
      attackCount: player.lastAttackCount,
    };
  }
  return bot.sample(current);
};

const letBotsChoose = (current: World): void => {
  for (const [id, bot] of bots.entries()) {
    if (id === myId && !useBot) continue;
    const index = bot.choose(current);
    if (index !== null) chooseWeapon(current, id, index);
  }
};

app.ticker.add((ticker) => {
  const current = world;
  if (current !== null && screen === "playing") {
    pending = Math.min(pending + ticker.deltaMS, TICK_MS * MAX_TICKS_PER_FRAME);
    while (pending >= TICK_MS) {
      step(
        current,
        current.players.map((player) => inputFor(current, player)),
      );
      scene.addEvents(current.events);
      letBotsChoose(current);
      pending -= TICK_MS;
    }
  }
  if (current !== null) {
    const elapsed = screen === "playing" ? ticker.deltaMS / 1000 : 0;
    scene.draw(current, myId, pending / TICK_MS, elapsed);
  }
  hud.update({ screen, world: current, myId });
});
