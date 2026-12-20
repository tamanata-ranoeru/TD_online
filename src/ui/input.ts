import { CAMERA } from "../data";
import type { PlayerInput, Point } from "../sim";

/** 押したときに 1 回だけ起きる操作 */
export type KeyAction = "seat" | "switchPlayer" | "toggleSound";

const MOVE_KEYS: Record<string, { ahead: number; right: number }> = {
  KeyW: { ahead: 1, right: 0 },
  ArrowUp: { ahead: 1, right: 0 },
  KeyS: { ahead: -1, right: 0 },
  ArrowDown: { ahead: -1, right: 0 },
  KeyA: { ahead: 0, right: -1 },
  KeyD: { ahead: 0, right: 1 },
};

/** マウスを使わずに見回すキー */
const TURN_KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

const ACTION_KEYS: Record<string, KeyAction> = {
  KeyE: "seat",
  Space: "seat",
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
  /** カメラをこの向きに合わせる(操作する 1 匹が替わったときなど) */
  lookAt(facing: Point): void;
  /** 毎フレーム呼ぶ。矢印キーで見回す */
  update(elapsedSeconds: number): void;
  /** マウスで見回せる場面か。外にいる間だけマウスを捕まえる */
  setLooking(isLooking: boolean): void;
  /** tick ごとに 1 回呼ぶ。移動はカメラから見た向き */
  sample(): PlayerInput;
};

/** キーボードとマウス(試作は PC だけ。docs/specs/mvp.md) */
export function createInput(target: Window, actions: InputActions): Input {
  const down = new Set<string>();
  const { body } = target.document;
  let yaw = -Math.PI / 2;
  let isLooking = false;

  const isOnUi = (event: Event): boolean =>
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLButtonElement;
  const isLocked = (): boolean => target.document.pointerLockElement === body;
  /** 利用者の操作の直後でないと断られるが、次のクリックで捕まえ直せるので無視する */
  const lock = async (): Promise<void> => {
    try {
      await body.requestPointerLock();
    } catch {
      // 断られた。矢印キーでも見回せる
    }
  };

  target.addEventListener("keydown", (event) => {
    // 名前や部屋のコードを打っている間は、ゲームの操作にしない
    if (isOnUi(event)) return;
    const action = ACTION_KEYS[event.code];
    const isHeld = event.code in MOVE_KEYS || event.code in TURN_KEYS;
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
  target.addEventListener("pointermove", (event) => {
    if (isLooking && isLocked()) {
      yaw += event.movementX * CAMERA.mouseSensitivity;
    }
  });
  target.addEventListener("pointerdown", (event) => {
    if (isOnUi(event) || event.button === 1) return;
    if (isLooking) {
      if (!isLocked()) void lock();
      return;
    }
    const isSecondary = event.button === 2 || event.shiftKey;
    actions.onPoint(event.clientX, event.clientY, isSecondary);
  });
  target.addEventListener("contextmenu", (event) => {
    if (!isOnUi(event)) event.preventDefault();
  });

  return {
    yaw: () => yaw,
    lookAt(facing) {
      yaw = Math.atan2(facing.y, facing.x);
    },
    update(elapsedSeconds) {
      for (const code of down) {
        yaw += (TURN_KEYS[code] ?? 0) * CAMERA.keyTurnSpeed * elapsedSeconds;
      }
    },
    setLooking(next) {
      if (next === isLooking) return;
      isLooking = next;
      if (next) void lock();
      else if (isLocked()) target.document.exitPointerLock();
    },
    sample() {
      let ahead = 0;
      let right = 0;
      for (const code of down) {
        ahead += MOVE_KEYS[code]?.ahead ?? 0;
        right += MOVE_KEYS[code]?.right ?? 0;
      }
      ahead = Math.sign(ahead);
      right = Math.sign(right);
      const facing = { x: Math.cos(yaw), y: Math.sin(yaw) };
      return {
        moveX: facing.x * ahead - facing.y * right,
        moveY: facing.y * ahead + facing.x * right,
        facing,
      };
    },
  };
}
