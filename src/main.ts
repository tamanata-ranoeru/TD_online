import { TICK_RATE } from "./data";
import { createRenderer, createScene, createTextures } from "./render";
import {
  buyUpgrade,
  createWorld,
  defaultConfig,
  rerollUpgrades,
  setReady,
  step,
  type World,
} from "./sim";
import { createHud, createKeyboardInput, type Screen } from "./ui";

const container = document.getElementById("game");
const uiRoot = document.getElementById("ui");
if (container === null || uiRoot === null) {
  throw new Error("#game または #ui が index.html にない");
}

const app = await createRenderer(container);
const scene = createScene(app, createTextures());
const input = createKeyboardInput(window);

/** MVP の 1 人用。通信を入れたら、自分の番号はホストから受け取る */
const MY_PLAYER_ID = 0;
const TICK_MS = 1000 / TICK_RATE;
/** 処理が詰まったときに、まとめて進める tick の上限 */
const MAX_TICKS_PER_FRAME = 5;

let world: World | null = null;
let screen: Screen = "title";
let pending = 0;

const startGame = (): void => {
  // 乱数のシードは試合ごとに変える(sim の中では Date.now を使わない)
  world = createWorld(defaultConfig(), Date.now() >>> 0, 1);
  screen = "playing";
  pending = 0;
};

const hud = createHud(uiRoot, {
  onStart: startGame,
  onBuy: (index) => {
    if (world !== null) buyUpgrade(world, MY_PLAYER_ID, index);
  },
  onReroll: () => {
    if (world !== null) rerollUpgrades(world, MY_PLAYER_ID);
  },
  onReady: () => {
    if (world !== null) setReady(world, MY_PLAYER_ID);
  },
});

// 裏に回ったら一時停止する(1 人用なので、ホストと同じ扱い)
document.addEventListener("visibilitychange", () => {
  if (screen === "title") return;
  screen = document.hidden ? "paused" : "playing";
  pending = 0;
});

app.ticker.add((ticker) => {
  if (world !== null && screen === "playing") {
    pending = Math.min(pending + ticker.deltaMS, TICK_MS * MAX_TICKS_PER_FRAME);
    while (pending >= TICK_MS) {
      step(world, [input.sample()]);
      scene.addEvents(world.events);
      pending -= TICK_MS;
    }
  }
  if (world !== null) scene.draw(world, pending / TICK_MS, MY_PLAYER_ID);
  hud.update(screen, world);
});
