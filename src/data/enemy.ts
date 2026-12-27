import { perSecond } from "./game-config";

/** 敵の種類ごとの数値 */
export const ENEMIES = {
  walker: {
    radius: 5,
    /** 始まりの速さと、終わりの速さ。時間とともに速くなる */
    speedStart: perSecond(48),
    speedEnd: perSecond(64),
  },
};

export type EnemyType = keyof typeof ENEMIES;
