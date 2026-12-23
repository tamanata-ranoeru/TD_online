import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./game-config";

/** 円の広さ(docs/specs/rules.md の「位置取り」) */
export const CIRCLE_SIZES = ["small", "medium", "large"] as const;

/** 舞台。円は全部同じ中心 */
export const ARENA = {
  center: { x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT / 2 },
  /** 円の半径 */
  radius: { small: 30, medium: 65, large: 100 },
  /** ラウンドの始まりに並ぶ位置(中心からの距離)。大の円の外 */
  startRadius: 120,
  /** 画面の端から、これより内側だけを歩ける */
  margin: 8,
  width: SCREEN_WIDTH,
  height: SCREEN_HEIGHT,
};
