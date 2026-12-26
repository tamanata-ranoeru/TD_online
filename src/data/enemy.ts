import { perSecond } from "./game-config";

export const ENEMY = {
  radius: 5,
  /** 始まりの速さと、終わりの速さ。時間とともに速くなる */
  speedStart: perSecond(24),
  speedEnd: perSecond(40),
  /** この距離の中に、仲間が loneNeighbors 匹より少なければ、怖がって逃げる */
  neighborDistance: 60,
  loneNeighbors: 2,
  fleeSpeed: perSecond(50),
  /** 逃げる敵が、画面の外へこれだけ出たら消えて、次の群れに加わる */
  exitDistance: 12,
};
