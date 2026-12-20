import { perSecond, seconds } from "./game-config";

/** プレイヤー(マーモット)の数値 */
export const PLAYER = {
  radius: 5,
  /** 移動の速さ(1 tick あたり) */
  speed: perSecond(95),
  /** 死んでから、巣穴で復活するまで */
  respawnTicks: seconds(3),
};

/** 外の人の視界。壁の向こうは見えない */
export const VISION = {
  /** 暗い所で、カメラの方向に見える距離と、扇形の半分の角度(ラジアン) */
  range: 170,
  halfAngle: (42 * Math.PI) / 180,
  /** 明かりに照らされたものが見える距離 */
  litRange: 450,
  /** 向きに関係なく見える、すぐ周りの距離 */
  nearRadius: 26,
  /** 司令席の地図で、仲間の周りが見える距離。壁越しでも、仲間の背中側でも見える */
  seatRadius: 120,
};

/** 三人称のカメラ */
export const CAMERA = {
  /** マーモットの後ろへの距離と、地面からの高さ */
  distance: 62,
  height: 27,
  /** A・D で向きを変える速さ(1 秒あたりのラジアン) */
  turnSpeed: 2.8,
  /** 押し始めてから、その速さになるまでの秒数 */
  turnEaseSeconds: 0.15,
};
