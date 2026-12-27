import { isStanding } from "./body";
import { distance, nearest } from "./geometry";
import type { Player, PlayerInput, Point, World } from "./types";
import { NO_INPUT } from "./world";

/** 人数合わせの自動操作。上手くはなく、人と同じ 2 ボタンだけで動く */
const BOT = {
  /** 向きのずれがこれより小さければ、進む */
  aimTolerance: 0.15,
  fireDistance: 95,
  /** これより近い敵からは、離れようとする */
  dangerDistance: 38,
  /** 逃げるときは、向きがこれだけずれていても進む。回りきるのを待つと間に合わない */
  fleeTolerance: 1,
  /** 用がなければ、中心からこの距離まで戻って止まる。全員が中心に重ならないように */
  restDistance: 55,
  /** この距離の仲間が前にいたら、爆弾を転がさない。遠い仲間には気づかない */
  friendDistance: 50,
  friendTolerance: 0.4,
};

const FULL_TURN = Math.PI * 2;

/** 右へ回って target を向くまでの角度。0 以上 2π 未満 */
const turnNeeded = (player: Player, target: Point): number => {
  const wanted = Math.atan2(target.y - player.y, target.x - player.x);
  return (((wanted - player.angle) % FULL_TURN) + FULL_TURN) % FULL_TURN;
};

const isAimed = (turn: number, tolerance = BOT.aimTolerance): boolean =>
  turn < tolerance || turn > FULL_TURN - tolerance;

type Goal = { point: Point; tolerance: number };

/** 行きたい所。なければ null で、その場で回る */
function chooseGoal(world: World, player: Player): Goal | null {
  const tolerance = BOT.aimTolerance;
  const enemy = nearest(player, world.enemies.filter(isStanding));
  const far = enemy === null ? Infinity : distance(player, enemy);
  if (enemy !== null && far < BOT.dangerDistance) {
    const away = { x: player.x * 2 - enemy.x, y: player.y * 2 - enemy.y };
    return { point: away, tolerance: BOT.fleeTolerance };
  }
  const friend = nearest(
    player,
    world.players.filter((other) => other.isDown),
  );
  if (friend !== null) return { point: friend, tolerance };
  const { width, height } = world.config.arena;
  const center = { x: width / 2, y: height / 2 };
  return distance(player, center) > BOT.restDistance
    ? { point: center, tolerance }
    : null;
}

const isFriendInFront = (world: World, player: Player): boolean =>
  world.players.some(
    (other) =>
      other !== player &&
      isStanding(other) &&
      distance(player, other) < BOT.friendDistance &&
      isAimed(turnNeeded(player, other), BOT.friendTolerance),
  );

export function botInput(world: World, player: Player): PlayerInput {
  if (!isStanding(player)) return NO_INPUT;
  const goal = chooseGoal(world, player);
  const isMoving =
    goal !== null && isAimed(turnNeeded(player, goal.point), goal.tolerance);
  const isFirePressed =
    player.cooldown === 0 &&
    !isFriendInFront(world, player) &&
    world.enemies.some(
      (enemy) =>
        isStanding(enemy) &&
        distance(player, enemy) < BOT.fireDistance &&
        isAimed(turnNeeded(player, enemy)),
    );
  return { isMoving, isFirePressed };
}
