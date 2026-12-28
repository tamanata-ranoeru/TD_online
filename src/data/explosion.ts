import { perSecond, seconds } from "./game-config";

export const EXPLOSION = {
  /** 自分で押した爆発の、爆風の半径 */
  radius: 40,
  /** 誘爆の、爆風の半径。仲間を爆弾にするほうが派手になるよう、大きくする */
  chainRadius: 60,
  /** ボタンを押してから爆発するまでの、前兆の長さ。0 なら、押した瞬間に爆発する */
  windupTicks: seconds(0.15),
  /** ためておける回数 */
  maxCharges: 3,
  /** 1 回分が戻るまでの時間 */
  rechargeTicks: seconds(1.5),
  /** 続けて爆発するときの、最低の間隔。押した瞬間から数えるので、前兆より長くする */
  gapTicks: seconds(0.25),
};

/** 転がり。爆発した本人も、巻き込まれた味方も同じ */
export const ROLL = {
  startSpeed: perSecond(400),
  /** これより遅くなったら止まる */
  stopSpeed: perSecond(50),
  /** 1 tick ごとに残る速さの割合。何にも当たらなければ 0.65 秒ほど、110 ドットほどで止まる */
  keepPerTick: Math.exp(perSecond(-3.2)),
  /** 回るキーを押している間に、転がる道筋が曲がる速さ(ラジアン) */
  steerSpeed: perSecond((110 * Math.PI) / 180),
  /** 壁や柱で跳ね返ったときに残る速さの割合 */
  wallKeep: 0.92,
  /** 敵を 1 匹、体当たりで倒すごとに残る速さの割合。群れが濃いほど早く止まる */
  enemyKeep: 0.82,
  /** 味方にぶつかったとき、ぶつかった向きの速さを相手に渡す割合と、自分に残す割合 */
  friendGive: 0.95,
  friendKeep: 0.3,
  /** 味方をかすめただけでも、相手が動いたと分かる速さ */
  friendMinSpeed: perSecond(130),
};
