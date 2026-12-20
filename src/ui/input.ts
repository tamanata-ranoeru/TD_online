import { FIRST_PERSON } from "../data";
import type { PlayerInput, Point } from "../sim";

/** 外の人の見え方。topDown: 見下ろし、firstPerson: 一人称 */
export type ViewMode = "topDown" | "firstPerson";

/** 押したときに 1 回だけ起きる操作 */
export type KeyAction = "seat" | "toggleView" | "switchPlayer";

const MOVE_KEYS: Record<string, { x: number; y: number }> = {
  KeyW: { x: 0, y: -1 },
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

const ACTION_KEYS: Record<string, KeyAction> = {
  KeyE: "seat",
  Space: "seat",
  KeyV: "toggleView",
  Tab: "switchPlayer",
  KeyQ: "switchPlayer",
};

export type InputActions = {
  onKey(action: KeyAction): void;
  /** 画面を押した。isSecondary は右クリックか Shift を押しながら */
  onPoint(clientX: number, clientY: number, isSecondary: boolean): void;
};

export type Input = {
  /** tick ごとに 1 回呼ぶ。その tick の操作を返す。facing は今の向き */
  sample(view: ViewMode, facing: Point): PlayerInput;
};

/** キーボードとマウス(試作は PC だけ。docs/specs/mvp.md) */
export function createInput(target: Window, actions: InputActions): Input {
  const down = new Set<string>();
  const isOnUi = (event: Event): boolean =>
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLButtonElement;

  target.addEventListener("keydown", (event) => {
    // 名前や部屋のコードを打っている間は、ゲームの操作にしない
    if (isOnUi(event)) return;
    const action = ACTION_KEYS[event.code];
    if (action === undefined && !(event.code in MOVE_KEYS)) return;
    event.preventDefault();
    if (action === undefined) down.add(event.code);
    else if (!event.repeat) actions.onKey(action);
  });
  target.addEventListener("keyup", (event) => {
    down.delete(event.code);
  });
  target.addEventListener("blur", () => {
    down.clear();
  });
  target.addEventListener("pointerdown", (event) => {
    if (isOnUi(event) || event.button === 1) return;
    const isSecondary = event.button === 2 || event.shiftKey;
    actions.onPoint(event.clientX, event.clientY, isSecondary);
  });
  target.addEventListener("contextmenu", (event) => {
    if (!isOnUi(event)) event.preventDefault();
  });

  return {
    sample(view, facing) {
      let x = 0;
      let y = 0;
      for (const code of down) {
        const dir = MOVE_KEYS[code];
        if (dir === undefined) continue;
        x += dir.x;
        y += dir.y;
      }
      x = Math.sign(x);
      y = Math.sign(y);
      if (view === "topDown") return { moveX: x, moveY: y };
      // 一人称: 左右で向きを変え、上下で前後に動く
      const angle = Math.atan2(facing.y, facing.x) + x * FIRST_PERSON.turnSpeed;
      const next = { x: Math.cos(angle), y: Math.sin(angle) };
      return { moveX: next.x * -y, moveY: next.y * -y, facing: next };
    },
  };
}
