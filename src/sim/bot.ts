import { isStanding } from "./body";
import { distance, nearest } from "./geometry";
import type { Player, PlayerInput, Point, World } from "./types";
import { NO_INPUT } from "./world";

/** 人数合わせの自動操作。上手くはなく、人と同じ 2 ボタンだけで動く */
const BOT = {
  /** 向きのずれがこれより小さければ、回らない */
  aimTolerance: 0.15,
  fireDistance: 95,
  /** これより近い敵からは、離れようとする */
  dangerDistance: 38,
};

const FULL_TURN = Math.PI * 2;

/** 右へ回って target を向くまでの角度。0 以上 2π 未満 */
const turnNeeded = (player: Player, target: Point): number => {
  const wanted = Math.atan2(target.y - player.y, target.x - player.x);
  return (((wanted - player.angle) % FULL_TURN) + FULL_TURN) % FULL_TURN;
};

const isAimed = (turn: number): boolean =>
  turn < BOT.aimTolerance || turn > FULL_TURN - BOT.aimTolerance;

function chooseGoal(world: World, player: Player): Point {
  const enemy = nearest(player, world.enemies.filter(isStanding));
  const far = enemy === null ? Infinity : distance(player, enemy);
  if (enemy !== null && far < BOT.fireDistance && player.cooldown === 0) {
    return enemy;
  }
  if (enemy !== null && far < BOT.dangerDistance) {
    return { x: player.x * 2 - enemy.x, y: player.y * 2 - enemy.y };
  }
  const friend = nearest(
    player,
    world.players.filter((other) => other.isDown),
  );
  const { width, height } = world.config.arena;
  return friend ?? { x: width / 2, y: height / 2 };
}

export function botInput(world: World, player: Player): PlayerInput {
  if (!isStanding(player)) return NO_INPUT;
  const isTurning = !isAimed(turnNeeded(player, chooseGoal(world, player)));
  const isFirePressed =
    player.cooldown === 0 &&
    world.enemies.some(
      (enemy) =>
        isStanding(enemy) &&
        distance(player, enemy) < BOT.fireDistance &&
        isAimed(turnNeeded(player, enemy)),
    );
  return { isTurning, isFirePressed };
}
