import { MAX_PLAYERS, TICK_RATE } from "./data";
import { createRenderer, createScene } from "./render";
import {
  botInput,
  createWorld,
  defaultConfig,
  step,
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
/** 前と同じ人数でもう 1 回、のために覚えておく */
let options: StartOptions = {
  humans: 1,
  fillsWithBots: true,
  rechargeMode: "single",
  rotatesView: true,
  practice: null,
};
let pending = 0;

const configFor = ({ rechargeMode, practice }: StartOptions): SimConfig => {
  const config = defaultConfig();
  config.explosion.rechargeMode = rechargeMode;
  if (practice === null) return config;
  config.wave.firstTick = Infinity;
  config.match.durationTicks = Infinity;
  if (practice.isQuickRecharge) {
    config.explosion.missRechargeTicks = config.explosion.hitRechargeTicks;
  }
  return config;
};

/** 乱数のシードは試合ごとに変える(sim の中では Date.now を使わない) */
const start = (next: StartOptions): void => {
  options = next;
  const count = next.fillsWithBots ? MAX_PLAYERS : next.humans;
  world = createWorld(Date.now() >>> 0, count, configFor(next));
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
    if (options.practice === null) return;
    world = null;
    screen = "title";
    scene.reset();
  },
);

// 確認用の仕掛け。?bot=1 なら、全員が自動で動く試合をすぐ始める
if (new URLSearchParams(location.search).get("bot") === "1") {
  start({ ...options, humans: 0 });
}

// 裏に回ったら一時停止する
document.addEventListener("visibilitychange", () => {
  if (screen === "title") return;
  screen = document.hidden ? "paused" : "playing";
  pending = 0;
  input.clearPresses();
});

const advance = (current: World): void => {
  step(
    current,
    current.players.map((player) =>
      player.id < options.humans
        ? input.sample(player.id, options.humans === 1)
        : botInput(current, player),
    ),
  );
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
  // 2 人で 1 つの画面を見るときは、どちらの向きにも合わせられない
  const followId = options.rotatesView && options.humans === 1 ? 0 : null;
  scene.draw(world, pending / TICK_MS, elapsed, followId);
  hud.update({
    screen,
    world,
    isPractice: options.practice !== null,
    isKeyDown: input.isDown,
  });
});
