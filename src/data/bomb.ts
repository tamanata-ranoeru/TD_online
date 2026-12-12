import { seconds } from "./game-config";

/** 時限爆弾 */
export const BOMB = {
  radius: 4,
  /** 着地してから爆発するまで */
  fuseTicks: seconds(2.5),
  /** 爆発の範囲と、敵へのダメージ */
  explosionRadius: 36,
  explosionDamage: 4,
};

/** 拠点の爆弾棚 */
export const BOMB_RACK = {
  /** 枠の数 */
  slots: 3,
  /** 取った枠が補充されるまで */
  refillTicks: seconds(2),
  /** 拠点の中心から見た、各枠の位置 */
  slotOffsets: [
    { x: -12, y: 18 },
    { x: 0, y: 20 },
    { x: 12, y: 18 },
  ],
};
