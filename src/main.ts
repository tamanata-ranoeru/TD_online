import { DEBUG_STAGE, MAX_PLAYERS, TICK_RATE } from "./data";
import { createRenderer, createScene } from "./render";
import {
  bomberInput,
  bomberWait,
  botInput,
  createWorld,
  defaultConfig,
  keepBombers,
  placeBomber,
  step,
  type Bomber,
  type PlayerInput,
  type Player,
  type SimConfig,
  type World,
} from "./sim";
import { createHud, createInput, type Screen, type StartOptions } from "./ui";

const container = document.getElementById("game");
const uiRoot = document.getElementById("ui");
if (container === null || uiRoot === null) {
  throw new Error("#game または #ui が index.html にない");
}

const app = await createRenderer(container);
const scene = createScene(app);

const TICK_MS = 1000 / TICK_RATE;
/** 処理が詰まったときに、まとめて進める tick の上限 */
const MAX_TICKS_PER_FRAME = 8;

let world: World | null = null;
let screen: Screen = "title";
/** 前と同じ設定でもう 1 回、のために覚えておく */
let options: StartOptions = {
  fillsWithBots: true,
  rotatesView: true,
  isPractice: false,
  hasBombers: false,
};
/** 試す画面に置いた仲間 */
let bombers: Bomber[] = [];
let pending = 0;
/** 自分が動かす人 */
const MY_ID = 0;
/** 確認用の仕掛け。?bot=1 なら、自分も自動で動く試合をすぐ始める */
const isWatching = new URLSearchParams(location.search).get("bot") === "1";

const configFor = ({ isPractice }: StartOptions): SimConfig => {
  const config = defaultConfig();
  if (!isPractice) return config;
  config.wave.firstTick = Infinity;
  config.match.durationTicks = Infinity;
  return config;
};

/** 乱数のシードは試合ごとに変える(sim の中では Date.now を使わない) */
const start = (next: StartOptions): void => {
  options = next;
  const count = next.fillsWithBots ? MAX_PLAYERS : 1;
  world = createWorld(Date.now() >>> 0, count, configFor(next));
  bombers = [];
  if (next.hasBombers) placeBomber(world, bombers, DEBUG_STAGE.firstBomber);
  screen = "playing";
  pending = 0;
  scene.reset();
  hud.reset();
  input.clearPresses();
};

const hud = createHud(uiRoot, start);
const input = createInput(
  window,
  () => {
    if (world !== null && world.outcome !== "playing") start(options);
  },
  () => {
    if (!options.isPractice) return;
    world = null;
    screen = "title";
    scene.reset();
  },
  () => {
    const me = world?.players[MY_ID];
    if (world === null || me === undefined || !options.hasBombers) return;
    placeBomber(world, bombers, me);
  },
);

if (isWatching) start(options);

// 裏に回ったら一時停止する
document.addEventListener("visibilitychange", () => {
  if (screen === "title") return;
  screen = document.hidden ? "paused" : "playing";
  pending = 0;
  input.clearPresses();
});

const inputOf = (current: World, player: Player): PlayerInput => {
  if (player.id === MY_ID && !isWatching) return input.sample();
  const bomber = bombers.find(({ playerId }) => playerId === player.id);
  return bomber === undefined
    ? botInput(current, player)
    : bomberInput(current, bomber);
};

const advance = (current: World): void => {
  step(
    current,
    current.players.map((player) => inputOf(current, player)),
  );
  keepBombers(current, bombers);
  scene.addEvents(current.events, current);
  hud.addEvents(current.events);
};

app.ticker.add((ticker) => {
  if (world !== null && world.outcome === "playing" && screen === "playing") {
    pending = Math.min(pending + ticker.deltaMS, TICK_MS * MAX_TICKS_PER_FRAME);
    while (pending >= TICK_MS) {
      advance(world);
      pending -= TICK_MS;
    }
  }
  const elapsed = screen === "paused" ? 0 : ticker.deltaMS / 1000;
  const followId = options.rotatesView && !isWatching ? MY_ID : null;
  scene.draw(world, pending / TICK_MS, elapsed, followId);
  const current = world;
  hud.update({
    screen,
    world,
    isPractice: options.isPractice,
    bomberWait:
      current === null || bombers.length === 0
        ? null
        : Math.min(...bombers.map((each) => bomberWait(current, each))),
    isKeyDown: input.isDown,
  });
});
