import { CAMERA } from "../data";
import type { PlayerInput, Point } from "../sim";

/** 押したときに 1 回だけ起きる操作 */
export type KeyAction = "switchPlayer" | "toggleSound";

/** 前へ進む・後ずさりする */
const AHEAD_KEYS: Record<string, number> = {
  KeyW: 1,
  ArrowUp: 1,
  KeyS: -1,
  ArrowDown: -1,
};

/** 左右に向きを変える。Shift を押している間は横歩き */
const TURN_KEYS: Record<string, number> = {
  KeyA: -1,
  ArrowLeft: -1,
  KeyD: 1,
  ArrowRight: 1,
};

const STRAFE_KEYS = ["ShiftLeft", "ShiftRight"];

/** 押している間だけ後ろを見る。進む向きは変わらないので、逃げながら見られる */
const LOOK_BACK_KEY = "KeyQ";

const ACTION_KEYS: Record<string, KeyAction> = {
  Tab: "switchPlayer",
  KeyM: "toggleSound",
};

export type InputActions = {
  onKey(action: KeyAction): void;
  /** 画面を押した。isSecondary は右クリックか Shift を押しながら */
  onPoint(clientX: number, clientY: number, isSecondary: boolean): void;
};

export type Input = {
  /** カメラの向き(ラジアン) */
  yaw(): number;
  /** 体とカメラをこの向きに合わせる(操作する 1 匹が替わったときなど) */
  lookAt(facing: Point): void;
  /** 毎フレーム呼ぶ。向きを変える */
  update(elapsedSeconds: number): void;
  /** tick ごとに 1 回呼ぶ。移動は体の向きに合わせる */
  sample(): PlayerInput;
};

/** キーボードとマウス(試作は PC だけ。docs/specs/mvp.md) */
export function createInput(target: Window, actions: InputActions): Input {
  const down = new Set<string>();
  /** 体の向き */
  let yaw = -Math.PI / 2;
  /** 今の回る速さ(1 秒あたりのラジアン。右回りが正) */
  let turnSpeed = 0;

  const isOnUi = (event: Event): boolean =>
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLButtonElement;
  const total = (keys: Record<string, number>): number => {
    let sum = 0;
    for (const code of down) sum += keys[code] ?? 0;
    return Math.sign(sum);
  };
  const isStrafing = (): boolean => STRAFE_KEYS.some((code) => down.has(code));
  const viewYaw = (): number => yaw + (down.has(LOOK_BACK_KEY) ? Math.PI : 0);

  target.addEventListener("keydown", (event) => {
    // 名前や部屋のコードを打っている間は、ゲームの操作にしない
    if (isOnUi(event)) return;
    const action = ACTION_KEYS[event.code];
    const isHeld =
      event.code in AHEAD_KEYS ||
      event.code in TURN_KEYS ||
      event.code === LOOK_BACK_KEY ||
      STRAFE_KEYS.includes(event.code);
    if (action === undefined && !isHeld) return;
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
    yaw: viewYaw,
    lookAt(facing) {
      yaw = Math.atan2(facing.y, facing.x);
      turnSpeed = 0;
    },
    update(elapsedSeconds) {
      // 回り始めだけ遅くして、軽く押せば少しだけ向きを直せるようにする
      const turn = isStrafing() ? 0 : total(TURN_KEYS);
      const gain = (CAMERA.turnSpeed * elapsedSeconds) / CAMERA.turnEaseSeconds;
      turnSpeed =
        turn === 0
          ? 0
          : turn *
            Math.min(CAMERA.turnSpeed, Math.max(0, turnSpeed * turn) + gain);
      yaw += turnSpeed * elapsedSeconds;
    },
    sample() {
      const ahead = total(AHEAD_KEYS);
      const right = isStrafing() ? total(TURN_KEYS) : 0;
      const view = viewYaw();
      const heading = { x: Math.cos(yaw), y: Math.sin(yaw) };
      return {
        moveX: heading.x * ahead - heading.y * right,
        moveY: heading.y * ahead + heading.x * right,
        heading,
        facing: { x: Math.cos(view), y: Math.sin(view) },
      };
    },
  };
}
