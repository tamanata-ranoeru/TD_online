import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./game-config";

/** 舞台。全員が収まる、固定の 1 画面(docs/specs/concept.md の「場所と敵」) */
export const ARENA = {
  width: SCREEN_WIDTH,
  height: SCREEN_HEIGHT,
  /** 壁の厚さ。これより内側だけを動ける */
  wall: 8,
  /** 転がると跳ね返る柱 */
  pillars: [
    { x: 120, y: 82, radius: 13 },
    { x: 360, y: 82, radius: 13 },
    { x: 120, y: 188, radius: 13 },
    { x: 360, y: 188, radius: 13 },
  ],
};
