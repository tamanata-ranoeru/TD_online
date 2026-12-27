import { seconds } from "./game-config";

export const MATCH = {
  /** 耐え抜く時間 */
  durationTicks: seconds(120),
};

/** 群れの現れ方。始まりから終わりへ、だんだん変わる */
export const WAVE = {
  firstTick: seconds(2.5),
  intervalStartTicks: seconds(4.5),
  intervalEndTicks: seconds(2.4),
  /** 群れの数(2 人のとき) */
  sizeStart: 12,
  sizeEnd: 25,
  /** 2 人より 1 人増えるごとに、群れの数に足す割合。1 人なら減る */
  sizePerPlayer: 0.25,
  /** 現れる場所を、これだけ前に知らせる */
  warningTicks: seconds(1.8),
  /** 同時に出る敵の上限 */
  maxEnemies: 180,
  /** 群れの中で、敵 1 匹が取る広さ(半径) */
  spacing: 6,
};
