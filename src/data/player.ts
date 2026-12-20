import { perSecond, seconds } from "./game-config";

/** プレイヤー(マーモット)の数値 */
export const PLAYER = {
  radius: 5,
  /** 移動の速さ(1 tick あたり) */
  speed: perSecond(95),
  /** 死んでから、司令席で復活するまで */
  respawnTicks: seconds(3),
};

/** 外の人の視界 */
export const VISION = {
  /** 向いている方向に見える距離と、扇形の半分の角度(ラジアン) */
  range: 150,
  halfAngle: (40 * Math.PI) / 180,
  /** 向きに関係なく見える、すぐ周りの距離 */
  nearRadius: 28,
};

/** 一人称の操作 */
export const FIRST_PERSON = {
  /** 向きを変える速さ(1 tick あたりのラジアン) */
  turnSpeed: perSecond(3.2),
};
