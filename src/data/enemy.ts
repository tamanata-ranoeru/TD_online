import { perSecond, seconds } from "./game-config";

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

/** 転がる味方に弾かれたとき。どの種類も同じ */
export const KNOCK = {
  /** 弾かれる速さ。転がる速さに対する割合と、最低の速さ */
  speedRatio: 1.1,
  minSpeed: perSecond(120),
  keepPerTick: 0.9,
  /** 弾かれてから、また歩き出すまで。この間は触れても倒されない */
  ticks: seconds(0.35),
};
