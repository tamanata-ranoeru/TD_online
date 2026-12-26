import type { PlayerInput } from "../sim";

type KeyPair = {
  turn: string;
  fire: string;
  turnLabel: string;
  fireLabel: string;
};

/** 1 台のキーボードを囲む 4 人分のキー。手がぶつからないよう、左右に離してある */
export const KEYS: readonly KeyPair[] = [
  { turn: "KeyQ", fire: "KeyW", turnLabel: "Q", fireLabel: "W" },
  { turn: "KeyC", fire: "KeyV", turnLabel: "C", fireLabel: "V" },
  { turn: "KeyI", fire: "KeyO", turnLabel: "I", fireLabel: "O" },
  { turn: "ArrowLeft", fire: "ArrowRight", turnLabel: "←", fireLabel: "→" },
];

const GAME_KEYS = new Set(KEYS.flatMap(({ turn, fire }) => [turn, fire]));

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
      if (keys === undefined) return { isTurning: false, isFirePressed: false };
      return {
        isTurning: down.has(keys.turn),
        isFirePressed: pressed.delete(keys.fire),
      };
    },
    isDown: (code) => down.has(code),
    clearPresses() {
      pressed.clear();
    },
  };
}
