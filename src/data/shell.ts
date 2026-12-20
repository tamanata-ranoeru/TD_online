import { seconds } from "./game-config";

/** 司令席の砲撃 */
export const SHELL = {
  /** 当たる範囲の半径 */
  radius: 34,
  /** 撃ってから着弾するまで。この間、影が見える */
  flightTicks: seconds(1.1),
  /** 撃ってから、次に撃てるまで */
  cooldownTicks: seconds(5),
};

/** 司令が出す印 */
export const MARK = {
  durationTicks: seconds(6),
};
