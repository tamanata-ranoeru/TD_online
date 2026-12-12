import {
  rackSlotPosition,
  throwPreview,
  type PlayerInput,
  type World,
} from "../sim";

/**
 * 確認用の自動で動くプレイヤー(?bot=1)。1 台の PC で複数のウィンドウを開いて通信を試すとき、
 * 手で動かさなくても、つかむ・投げる・当たる・お金を拾うが起きるようにする。強さは気にしない
 */
export function createBot(myId: number) {
  let holdTicks = 0;

  const toward = (
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): { moveX: number; moveY: number } => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    return length < 2
      ? { moveX: 0, moveY: 0 }
      : { moveX: dx / length, moveY: dy / length };
  };

  return {
    /** tick ごとに 1 回呼ぶ */
    sample(world: World): PlayerInput {
      const me = world.players.find((p) => p.id === myId);
      if (me?.carry.kind !== "free") {
        // つかまれていたら連打する
        holdTicks = (holdTicks + 1) % 2;
        return { moveX: 0, moveY: 0, isButtonDown: holdTicks === 0 };
      }
      if (me.held === null) {
        // 近いお金 → 棚の順に向かい、着いたらつかむ
        const coin = world.coins[0];
        const slotIndex = world.rack.findIndex((slot) => slot.isFilled);
        const target =
          coin ??
          (slotIndex === -1 ? world.base : rackSlotPosition(world, slotIndex));
        const move = toward(me, target);
        const isNear = Math.hypot(target.x - me.x, target.y - me.y) < 12;
        return { ...move, isButtonDown: isNear && coin === undefined };
      }
      // 持ったら、いちばん近い敵の方へ歩き、届くところで離す
      let nearest = world.enemies[0];
      for (const enemy of world.enemies) {
        if (
          nearest === undefined ||
          Math.hypot(enemy.x - me.x, enemy.y - me.y) <
            Math.hypot(nearest.x - me.x, nearest.y - me.y)
        ) {
          nearest = enemy;
        }
      }
      const preview = throwPreview(world, me);
      if (nearest === undefined || preview === null) {
        return { moveX: 0, moveY: 0, isButtonDown: false };
      }
      const distance = Math.hypot(nearest.x - me.x, nearest.y - me.y);
      const reach = Math.hypot(
        preview.flight.toX - me.x,
        preview.flight.toY - me.y,
      );
      const move = toward(me, nearest);
      return { ...move, isButtonDown: distance > reach };
    },
  };
}
