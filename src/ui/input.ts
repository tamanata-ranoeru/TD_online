import type { PlayerInput } from "../sim";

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

/** つかむ/投げるボタン */
const BUTTON_KEYS = new Set(["Space", "KeyJ", "KeyZ"]);

export type KeyboardInput = {
  /** tick ごとに 1 回呼ぶ。その tick の操作を返す */
  sample(): PlayerInput;
};

/** キーボード(MVP は PC のキーボードだけ。docs/specs/mvp.md) */
export function createKeyboardInput(target: Window): KeyboardInput {
  const down = new Set<string>();
  // tick の間に押して離したときも、押したことを 1 tick は伝える
  let wasPressedSinceSample = false;

  target.addEventListener("keydown", (event) => {
    // 名前や部屋のコードを打っている間は、ゲームの操作にしない
    if (event.target instanceof HTMLInputElement) return;
    const isGameKey = event.code in MOVE_KEYS || BUTTON_KEYS.has(event.code);
    if (!isGameKey) return;
    event.preventDefault();
    if (BUTTON_KEYS.has(event.code) && !event.repeat) {
      wasPressedSinceSample = true;
    }
    down.add(event.code);
  });
  target.addEventListener("keyup", (event) => {
    down.delete(event.code);
  });
  target.addEventListener("blur", () => {
    down.clear();
  });

  return {
    sample() {
      let moveX = 0;
      let moveY = 0;
      for (const code of down) {
        const dir = MOVE_KEYS[code];
        if (dir === undefined) continue;
        moveX += dir.x;
        moveY += dir.y;
      }
      const isButtonHeld = [...BUTTON_KEYS].some((code) => down.has(code));
      const input = {
        moveX: Math.sign(moveX),
        moveY: Math.sign(moveY),
        isButtonDown: isButtonHeld || wasPressedSinceSample,
      };
      wasPressedSinceSample = false;
      return input;
    },
  };
}
