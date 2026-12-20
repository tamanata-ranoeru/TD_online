import { seconds } from "./game-config";

/** 1 夜。目標額は、マーモット 3 匹で遊ぶときの額 */
export const NIGHT = {
  durationTicks: seconds(180),
  target: 2500,
};

/** 落ちているお金。巣穴からの距離ごとに、額と数を決める(奥ほど高い) */
export const MONEY = {
  /** プレイヤーの半径に足す、拾える距離 */
  pickupRadius: 5,
  /** 岩やほかのお金から空ける距離 */
  spacing: 24,
  rings: [
    { minDistance: 90, maxDistance: 220, value: 10, count: 14 },
    { minDistance: 220, maxDistance: 420, value: 30, count: 24 },
    { minDistance: 420, maxDistance: 900, value: 100, count: 24 },
  ],
};
