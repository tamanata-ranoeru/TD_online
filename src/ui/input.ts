import type { PlayerInput } from "../sim";

type Keys = {
  left: string;
  right: string;
  forward: string;
  /** どれを押しても同じ。キーボードの配列によって、押しやすいキーが違うため */
  fire: readonly string[];
  turnLabel: string;
  forwardLabel: string;
  fireLabel: string;
};

/** 1 台のキーボードを囲む人のキー。1 人 4 キー使うので、2 人まで */
export const KEYS: readonly Keys[] = [
  {
    left: "KeyA",
    right: "KeyD",
    forward: "KeyW",
    fire: ["KeyJ"],
    turnLabel: "A D",
    forwardLabel: "W",
    fireLabel: "J",
  },
  {
    left: "ArrowLeft",
    right: "ArrowRight",
    forward: "ArrowUp",
    fire: ["Slash", "Period"],
    turnLabel: "← →",
    forwardLabel: "↑",
    fireLabel: "/ か .",
  },
];

export const codesOf = (
  keys: Keys,
): { turn: string[]; forward: string[]; fire: string[] } => ({
  turn: [keys.left, keys.right],
  forward: [keys.forward],
  fire: [...keys.fire],
});

const GAME_KEYS = new Set(
  KEYS.flatMap((keys) => Object.values(codesOf(keys)).flat()),
);

export type Input = {
  /** tick ごとに 1 人 1 回呼ぶ。1 人で遊ぶときは、どちらの組のキーでも動かせる */
  sample(playerId: number, isAlone: boolean): PlayerInput;
  isDown: (code: string) => boolean;
  /** 試合の始まりなどに、前に押したボタンの分を捨てる */
  clearPresses(): void;
};

export function createInput(
  target: Window,
  onConfirm: () => void,
  onCancel: () => void,
): Input {
  /** 押している間のキー。後から押したものほど、後ろに並ぶ */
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
    if (event.code === "Escape") {
      onCancel();
      return;
    }
    if (!GAME_KEYS.has(event.code) || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (event.repeat) return;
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
  const axis = (negative: string[], positive: string[]): number => {
    const order = [...down];
    const latest = (codes: string[]): number =>
      Math.max(...codes.map((code) => order.indexOf(code)));
    return Math.sign(latest(positive) - latest(negative));
  };

  return {
    sample(playerId, isAlone) {
      const keys = isAlone ? KEYS : KEYS.slice(playerId, playerId + 1);
      const fired = keys
        .flatMap(({ fire }) => fire)
        .filter((code) => pressed.delete(code));
      return {
        turn: axis(
          keys.map(({ left }) => left),
          keys.map(({ right }) => right),
        ),
        isForward: keys.some(({ forward }) => down.has(forward)),
        isFirePressed: fired.length > 0,
      };
    },
    isDown: (code) => down.has(code),
    clearPresses() {
      pressed.clear();
    },
  };
}
