import { perSecond, seconds } from "./game-config";

export const MAX_PLAYERS = 4;

export const PLAYER = {
  radius: 6,
  /** ボタンを押している間に進む速さ */
  speed: perSecond(62),
  /** 止まっている間に回り続ける速さ(ラジアン)。2 秒で 1 周 */
  turnSpeed: perSecond((180 * Math.PI) / 180),
  /** 倒れた仲間に、この距離まで近づくとタッチになる */
  reviveDistance: 15,
  /** 復活した直後に倒れない時間。群れの中で起きてもすぐ倒れないように */
  graceTicks: seconds(1.2),
  /** 始まるときに並ぶ、中心からの距離 */
  startDistance: 30,
};
