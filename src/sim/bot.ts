import { distance, directionTo } from "./geometry";
import { createRng } from "./rng";
import { canAct, opponentsOf } from "./combat";
import type { Player, PlayerInput, Point, World } from "./types";

/** 1 台で試すときの、自動で動く相手(docs/specs/mvp.md) */
export type Bot = {
  sample(world: World): PlayerInput;
  /** 武器の追加の候補から選ぶ。自分が選ぶ番でなければ null */
  choose(world: World): number | null;
};

const still = (player: Player): PlayerInput => ({
  moveX: 0,
  moveY: 0,
  isAttackHeld: false,
  attackCount: player.lastAttackCount,
});

/** 位置取りではランダムな場所へ歩き、戦闘では近い相手を攻撃する */
export function createBot(id: number, seed: number): Bot {
  // 世界の乱数とは別にする。人が操作を替えても、試合の乱数の列が変わらないように
  const rng = createRng(seed);
  let targetRound = -1;
  let target: Point = { x: 0, y: 0 };

  const pickTarget = (world: World): void => {
    const { center } = world.config.arena;
    const radius = rng.next() * world.config.bot.maxTargetRadius;
    const angle = rng.next() * Math.PI * 2;
    target = {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    };
    targetRound = world.round;
  };

  const toward = (player: Player, point: Point): Point => {
    const far = distance(player, point);
    return far < 2 ? { x: 0, y: 0 } : directionTo(player, point);
  };

  return {
    sample(world) {
      const player = world.players[id];
      if (player === undefined || !canAct(world, player)) {
        return player === undefined
          ? { moveX: 0, moveY: 0, isAttackHeld: false, attackCount: 0 }
          : still(player);
      }
      const nearest = opponentsOf(world, player).reduce<Player | null>(
        (best, other) =>
          best === null || distance(player, other) < distance(player, best)
            ? other
            : best,
        null,
      );
      const { radius } = world.config.player;

      if (world.phase.kind === "positioning") {
        if (targetRound !== world.round) pickTarget(world);
        const move = toward(player, target);
        const isNear =
          nearest !== null &&
          distance(player, nearest) <
            world.config.push.reach + radius * 2 + world.config.aim.extraRange;
        const wantsPush = isNear && rng.next() < world.config.bot.pushChance;
        return {
          moveX: move.x,
          moveY: move.y,
          isAttackHeld: wantsPush,
          attackCount: player.lastAttackCount + (wantsPush ? 1 : 0),
        };
      }

      const phase = world.phase;
      if (phase.kind !== "combat" || nearest === null) return still(player);
      const { center } = world.config.arena;
      const isTooFar =
        distance(player, center) >
        phase.radius * world.config.bot.stayInsideRatio;
      const move = toward(player, isTooFar ? center : nearest);
      const spec = world.config.weapons[player.weapon];
      const isInReach =
        distance(player, nearest) <=
        spec.reach + radius * 2 + world.config.aim.extraRange;
      return {
        moveX: move.x,
        moveY: move.y,
        isAttackHeld: isInReach,
        attackCount:
          player.lastAttackCount +
          (isInReach && player.attack === null ? 1 : 0),
      };
    },
    choose(world) {
      const phase = world.phase;
      if (phase.kind !== "choice" || phase.winnerId !== id) return null;
      return rng.nextInt(0, phase.candidates.length);
    },
  };
}
