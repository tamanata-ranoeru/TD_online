import { perSecond, seconds } from "./game-config";

/** 時限爆弾 */
export const BOMB = {
  radius: 4,
  /** 着地してから爆発するまで */
  fuseTicks: seconds(2.5),
  /** 爆発の範囲と、敵へのダメージ */
  explosionRadius: 36,
  explosionDamage: 4,
};

/** 火薬樽。誘爆する。投げると着地で爆発する(導火線はない) */
export const BARREL = {
  radius: 6,
  explosionRadius: 52,
  explosionDamage: 6,
};

/** 爆風で吹っ飛ぶ(rules.md の「爆風で吹っ飛ぶ」) */
export const KNOCKBACK = {
  /** 爆心での、吹き飛ぶ最初の速さ(1 tick あたり)。範囲の縁に向かって 0 まで弱まる */
  speed: perSecond(260),
  /** 1 tick ごとに速さにかける倍率。小さいほど早く止まる */
  friction: 0.8,
  /** これより遅くなったら止まる(1 tick あたり) */
  stopSpeed: perSecond(12),
};

/** 連鎖(rules.md の「連鎖」) */
export const CHAIN = {
  /** 爆発してからこの時間の間に次の爆発が起きたら、連鎖が続く */
  windowTicks: seconds(0.5),
  /** 連鎖の数ごとの、倒した敵のお金の倍率。count 以上の連鎖で multiplier 倍 */
  moneyMultipliers: [
    { count: 3, multiplier: 2 },
    { count: 6, multiplier: 3 },
    { count: 10, multiplier: 5 },
  ],
};

/** 拠点の爆弾棚。拠点の四辺に 2 枠ずつ */
export const BOMB_RACK = {
  /** 枠の数 */
  slots: 8,
  /** 取った枠が補充されるまで */
  refillTicks: seconds(2),
  /** 拠点の中心から見た、各枠の位置 */
  slotOffsets: [
    { x: -8, y: -46 },
    { x: 8, y: -46 },
    { x: -8, y: 46 },
    { x: 8, y: 46 },
    { x: -48, y: -8 },
    { x: -48, y: 8 },
    { x: 48, y: -8 },
    { x: 48, y: 8 },
  ],
};
