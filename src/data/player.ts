import { perSecond, seconds } from "./game-config";

export const MAX_PLAYERS = 4;

export const PLAYER = {
  radius: 6,
  /** いつも前へ歩く速さ。敵(enemy.ts)の半分ほど。0 なら、爆発でしか動けない */
  walkSpeed: perSecond(28),
  /** 止まった所から、いつもの速さで歩くまでの時間 */
  walkStartTicks: seconds(0.2),
  /** 構えている間、1 tick ごとに残る歩きの速さの割合(ブレーキ)。0 なら、すぐ止まる */
  brakeKeep: Math.exp(perSecond(-5)),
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
  /** 爆発の準備ができる、これだけ前に離した分は、覚えておいて出す */
  bufferTicks: seconds(0.15),
};

/** ヒットストップ。当たった本人だけが固まり、その間は何も受けない。0 なら固まらない */
export const HITSTOP = {
  /** 仲間の爆風に巻き込まれたとき */
  blastTicks: seconds(0.4),
  /** 敵に倒されたとき */
  downTicks: seconds(0.4),
};
