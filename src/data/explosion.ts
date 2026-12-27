import { perSecond, seconds } from "./game-config";

export const EXPLOSION = {
  radius: 40,
  /** 次の爆発までの時間。敵を 1 匹でも倒したとき */
  hitRechargeTicks: seconds(0.5),
  /** 敵を倒せなかったとき */
  missRechargeTicks: seconds(1.5),
};

/** 転がり。爆発した本人も、巻き込まれた味方も同じ */
export const ROLL = {
  startSpeed: perSecond(250),
  /** これより遅くなったら止まる */
  stopSpeed: perSecond(50),
  /** 1 tick ごとに残る速さの割合。何にも当たらなければ 0.8 秒ほどで止まる */
  keepPerTick: Math.exp(perSecond(-2)),
  /** 方向を押している間に曲がる速さ(ラジアン) */
  steerSpeed: perSecond((110 * Math.PI) / 180),
  /** 壁や柱で跳ね返ったときに残る速さの割合 */
  wallKeep: 0.92,
  /** 敵を 1 匹弾くごとに残る速さの割合。群れが濃いほど早く止まる */
  enemyKeep: 0.82,
  /** 味方にぶつかったとき、ぶつかった向きの速さを相手に渡す割合と、自分に残す割合 */
  friendGive: 0.95,
  friendKeep: 0.3,
  /** 味方をかすめただけでも、相手が動いたと分かる速さ */
  friendMinSpeed: perSecond(130),
};
