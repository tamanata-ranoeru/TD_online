import { SCREEN_WIDTH, seconds } from "./game-config";

/** 爆発する仲間を置いて試す画面 */
export const DEBUG_STAGE = {
  /** 置いてから爆発するまでと、その後の爆発の間隔 */
  intervalTicks: seconds(5),
  /** 始まりに 1 人置いてある所。自分が歩き出す先 */
  firstBomber: { x: SCREEN_WIDTH / 2, y: 55 },
};
