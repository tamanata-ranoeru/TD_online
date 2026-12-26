import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./game-config";

/** 舞台。全員が収まる、固定の 1 画面(docs/specs/concept.md の「場所と敵」) */
export const ARENA = {
  width: SCREEN_WIDTH,
  height: SCREEN_HEIGHT,
  /** 壁の厚さ。これより内側だけを動ける */
  wall: 8,
};
