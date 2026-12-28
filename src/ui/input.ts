import type { PlayerInput } from "../sim";

export const KEYS = {
  left: "KeyA",
  right: "KeyD",
  fire: "KeyJ",
  /** 試す画面で、仲間を置く */
  place: "KeyK",
} as const;

const GAME_KEYS = new Set<string>(Object.values(KEYS));

export type Input = {
  /** tick ごとに 1 回呼ぶ */
  sample(): PlayerInput;
  isDown: (code: string) => boolean;
  /** 試合の始まりなどに、前に押したボタンの分を捨てる */
  clearPresses(): void;
};

export function createInput(
  target: Window,
  onConfirm: () => void,
  onCancel: () => void,
  onPlace: () => void,
): Input {
  /** 押している間のキー。後から押したものほど、後ろに並ぶ */
  const down = new Set<string>();
  /** 前の sample の後に押されたキー。すぐ離されても、1 回は押したことにする */
  const pressed = new Set<string>();

  target.addEventListener("keydown", (event) => {
    if (event.code === "Enter") {
      // ボタンに焦点があるときの Enter は、そのボタンに任せる
      if (!event.repeat && !(event.target instanceof HTMLButtonElement)) {
        onConfirm();
      }
      return;
    }
    if (event.code === "Escape") {
      onCancel();
      return;
    }
    if (!GAME_KEYS.has(event.code) || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === KEYS.place) {
      onPlace();
      return;
    }
    pressed.add(event.code);
    down.add(event.code);
  });
  target.addEventListener("keyup", (event) => {
    down.delete(event.code);
  });
  target.addEventListener("blur", () => {
    down.clear();
    pressed.clear();
  });

  /** 反対のキーを同時に押していたら、後から押したほう。切り返しで止まらないように */
  const turnDirection = (): number => {
    const order = [...down];
    return Math.sign(order.indexOf(KEYS.right) - order.indexOf(KEYS.left));
  };

  return {
    sample() {
      const isTapped = pressed.delete(KEYS.fire);
      return {
        turn: turnDirection(),
        isFireHeld: isTapped || down.has(KEYS.fire),
      };
    },
    isDown: (code) => down.has(code),
    clearPresses() {
      pressed.clear();
    },
  };
}
