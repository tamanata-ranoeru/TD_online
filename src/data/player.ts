import { perSecond, seconds } from "./game-config";

/** プレイヤー(マーモット)の数値 */
export const PLAYER = {
  radius: 5,
  /** 移動の速さ(1 tick あたり) */
  speed: perSecond(95),
  /** 死んでから、司令席で復活するまで */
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
};

/** 三人称のカメラ */
export const CAMERA = {
  /** マーモットの後ろへの距離と、地面からの高さ */
  distance: 62,
  height: 27,
  /** マウスを 1 ピクセル動かしたときに回る角度(ラジアン) */
  mouseSensitivity: 0.0032,
  /** 矢印キーで回る速さ(1 秒あたりのラジアン) */
  keyTurnSpeed: 2.8,
};
