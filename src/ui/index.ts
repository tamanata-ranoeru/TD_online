// DOM の画面(タイトル・試合中の表示・結果など)と入力、自動で動くマーモット。docs/ARCHITECTURE.md の render と ui を参照
export { createBot, type Bot } from "./bot";
export {
  createHud,
  type Hud,
  type HudActions,
  type HudState,
  type LobbyInfo,
  type Screen,
} from "./hud";
export { createHeartbeat } from "./heartbeat";
export { createInput, type Input, type KeyAction } from "./input";
