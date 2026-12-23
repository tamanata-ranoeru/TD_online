// DOM の画面(タイトル・試合中の表示・結果など)と入力。docs/ARCHITECTURE.md の render と ui を参照
export {
  createHud,
  type Hud,
  type HudActions,
  type HudState,
  type Screen,
} from "./hud";
export {
  createInput,
  type Input,
  type KeyAction,
  type KeyboardSample,
} from "./input";
