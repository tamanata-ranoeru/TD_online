import { seconds } from "./game-config";

/** 1 夜。目標額は、マーモット 3 匹で遊ぶときの額 */
export const NIGHT = {
  durationTicks: seconds(180),
  target: 1000,
};

/**
 * 落ちているお金。奥ほど数も額も多い。
 * 深さは、巣穴からの道のり(0 が巣穴、1 がいちばん奥)
 */
export const MONEY = {
  /** プレイヤーの半径に足す、拾える距離 */
  pickupRadius: 5,
  /** ほかのお金から空ける距離 */
  spacing: 20,
  rings: [
    { minDepth: 0.15, maxDepth: 0.4, value: 10, count: 8 },
    { minDepth: 0.4, maxDepth: 0.7, value: 30, count: 22 },
    { minDepth: 0.7, maxDepth: 1, value: 100, count: 34 },
  ],
};
