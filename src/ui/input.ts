/** 押したときに 1 回だけ起きる操作 */
export type KeyAction =
  "switchPlayer" | "confirm" | "choose0" | "choose1" | "choose2";

/** 1 tick 分の、キーボードの様子 */
export type KeyboardSample = {
  moveX: number;
  moveY: number;
  isAttackHeld: boolean;
  /** 前に sample してから、攻撃のキーを押したか */
  isAttackPressed: boolean;
};

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

const ATTACK_KEYS = ["Space", "KeyJ"];

const ACTION_KEYS: Record<string, KeyAction> = {
  Tab: "switchPlayer",
  Enter: "confirm",
  Digit1: "choose0",
  Digit2: "choose1",
  Digit3: "choose2",
};

export type Input = {
  /** tick ごとに 1 回呼ぶ */
  sample(): KeyboardSample;
};

/** キーボード。移動とボタン 1 つ(試作の段階 1 は PC だけ。docs/specs/mvp.md) */
export function createInput(
  target: Window,
  onKey: (action: KeyAction) => void,
): Input {
  const down = new Set<string>();
  let isAttackPressed = false;

  target.addEventListener("keydown", (event) => {
    if (event.target instanceof HTMLButtonElement && event.code === "Enter") {
      return;
    }
    const action = ACTION_KEYS[event.code];
    const isHeld = event.code in MOVE_KEYS || ATTACK_KEYS.includes(event.code);
    if (action === undefined && !isHeld) return;
    event.preventDefault();
    if (action !== undefined) {
      if (!event.repeat) onKey(action);
      return;
    }
    if (ATTACK_KEYS.includes(event.code) && !event.repeat)
      isAttackPressed = true;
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
        const [x, y] = MOVE_KEYS[code] ?? [0, 0];
        moveX += x;
        moveY += y;
      }
      const sample = {
        moveX: Math.sign(moveX),
        moveY: Math.sign(moveY),
        isAttackHeld: ATTACK_KEYS.some((code) => down.has(code)),
        isAttackPressed,
      };
      isAttackPressed = false;
      return sample;
    },
  };
}
