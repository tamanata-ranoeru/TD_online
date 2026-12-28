import { SCREEN_HEIGHT, SCREEN_WIDTH, perSecond } from "./game-config";

/** 守るタワー。壊されたら負け。転がると、柱と同じように跳ね返る */
export const TOWER = {
  x: SCREEN_WIDTH / 2,
  y: SCREEN_HEIGHT / 2,
  radius: 14,
  maxHp: 150,
  /** タワーに届いた敵 1 匹が、1 tick に削る量 */
  damagePerEnemy: perSecond(1),
  /** 体がこれだけ離れていても、届いたことにする */
  reach: 2,
  /** 敵は、これより近くに火のついた人がいると、タワーよりその人を追う */
  lureDistance: 60,
};
