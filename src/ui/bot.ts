import { NO_INPUT, type PlayerInput, type World } from "../sim";

/** 1 周にかける tick 数 */
const TURN_TICKS = 60;

/**
 * 確認用の自動で動くプレイヤー(?bot=1)。1 台の PC で複数のウィンドウを開いて通信を試すとき、
 * 手で動かさなくても動き続けるようにする。今は輪を描いて歩くだけ
 */
export function createBot(myId: number) {
  return {
    /** tick ごとに 1 回呼ぶ */
    sample(world: World): PlayerInput {
      if (!world.players.some((p) => p.id === myId)) return NO_INPUT;
      const angle = (world.tick / TURN_TICKS) * Math.PI * 2;
      return { moveX: Math.cos(angle), moveY: Math.sin(angle) };
    },
  };
}
