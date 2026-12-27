import type { PlayerInput } from "../sim";

type KeyPair = {
  move: string;
  fire: string;
  moveLabel: string;
  fireLabel: string;
};

/** 1 台のキーボードを囲む 4 人分のキー。手がぶつからないよう、左右に離してある */
export const KEYS: readonly KeyPair[] = [
  { move: "KeyQ", fire: "KeyW", moveLabel: "Q", fireLabel: "W" },
  { move: "KeyC", fire: "KeyV", moveLabel: "C", fireLabel: "V" },
  { move: "KeyI", fire: "KeyO", moveLabel: "I", fireLabel: "O" },
  { move: "ArrowLeft", fire: "ArrowRight", moveLabel: "←", fireLabel: "→" },
];

const GAME_KEYS = new Set(KEYS.flatMap(({ move, fire }) => [move, fire]));

export type Input = {
  /** tick ごとに 1 人 1 回呼ぶ */
  sample(playerId: number): PlayerInput;
  isDown: (code: string) => boolean;
  /** 試合の始まりに、前に押したボタンの分を捨てる */
  clearPresses(): void;
};

export function createInput(target: Window, onConfirm: () => void): Input {
  const down = new Set<string>();
  const pressed = new Set<string>();

  target.addEventListener("keydown", (event) => {
    if (event.code === "Enter") {
      // ボタンに焦点があるときの Enter は、そのボタンに任せる
      if (!event.repeat && !(event.target instanceof HTMLButtonElement)) {
        onConfirm();
      }
      return;
    }
    if (!GAME_KEYS.has(event.code) || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    down.add(event.code);
  });
  target.addEventListener("keyup", (event) => {
    down.delete(event.code);
  });
  target.addEventListener("blur", () => {
    down.clear();
  });

  return {
    sample(playerId) {
      const keys = KEYS[playerId];
      if (keys === undefined) return { isMoving: false, isFirePressed: false };
      return {
        isMoving: down.has(keys.move),
        isFirePressed: pressed.delete(keys.fire),
      };
    },
    isDown: (code) => down.has(code),
    clearPresses() {
      pressed.clear();
    },
  };
}
