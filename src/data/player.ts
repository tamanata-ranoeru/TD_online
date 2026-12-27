import { perSecond, seconds } from "./game-config";

export const MAX_PLAYERS = 4;

export const PLAYER = {
  radius: 6,
  /** 前進のキーで歩けるか。なしで試している。false なら、爆発でしか動けない */
  canWalk: false as boolean,
  /** 歩く速さ。敵(enemy.ts)より遅くする */
  walkSpeed: perSecond(42),
  /** 押している間に回る速さ(ラジアン)。押し始めは遅くして、軽く押せば細かく狙えるようにする */
  turnSpeed: perSecond((120 * Math.PI) / 180),
  turnStartRatio: 0.35,
  /** 押し始めてから、いちばん速く回るまでの時間 */
  turnRampTicks: seconds(0.12),
  /** 敵に触れられた判定を、見た目よりこれだけ小さくする */
  hurtInset: 2,
  /** 転がりが止まった直後に倒れない時間 */
  graceTicks: seconds(0.15),
  /** 始まるときに並ぶ、中心からの距離 */
  startDistance: 30,
  /** 押された相手のせいで倒れた、と数える時間。転がり終わってから数える */
  blameTicks: seconds(1),
};

/** 入力の細かいずれを、遊ぶ人に有利に吸収する */
export const ASSIST = {
  /** 爆発の準備ができる、これだけ前に押した分は、覚えておいて出す */
  bufferTicks: seconds(0.15),
};

export const REKINDLE = {
  /** 火がついて転がり始めた直後は、すぐ隣の仲間に当たっても爆発しない */
  fuseTicks: seconds(0.12),
};
