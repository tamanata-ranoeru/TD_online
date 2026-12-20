import { BOT } from "../data";
import {
  NO_INPUT,
  canSee,
  createRng,
  directionTo,
  distance,
  isInNest,
  steerAround,
  type Player,
  type PlayerCommand,
  type PlayerInput,
  type Point,
  type World,
} from "../sim";

export type Bot = {
  /** tick ごとに 1 回呼ぶ */
  sample(world: World): PlayerInput;
  command(world: World): PlayerCommand | null;
};

/**
 * 自動で動くマーモット。お金を集めて、欲張り加減に応じて持ち帰る。賢くはしない。
 * 人と同じ視界の中のお金だけを拾う。ニセ金袋は見分けられない。司令席で復活しても、すぐ席を離れて集めに行く
 */
export function createBot(myId: number, seed: number): Bot {
  const rng = createRng(seed);
  const newGreed = (): number => rng.nextInt(BOT.minGreed, BOT.maxGreed + 1);
  let greed = newGreed();
  /** 行き先。id があればお金、なければ探しに行く場所 */
  let goal: (Point & { id: number | null; untilTick: number }) | null = null;

  /** 見えているお金へ向かう。なければ、マップのどこかへ探しに行く */
  const chooseGoal = (world: World, me: Player): Point => {
    const seen = [
      ...world.money,
      ...world.enemies.filter((e) => e.kind === "fakeMoney"),
    ].filter((treasure) => canSee(world, me, treasure));
    const isFresh = goal !== null && world.tick < goal.untilTick;
    if (goal !== null && isFresh) {
      const isStillThere = seen.some((t) => t.id === goal?.id);
      const isSearching = goal.id === null && seen.length === 0;
      const hasArrived = distance(me, goal) < world.config.vision.nearRadius;
      if (isStillThere || (isSearching && !hasArrived)) return goal;
    }
    const untilTick = world.tick + BOT.giveUpTicks;
    const nearest = seen.sort((a, b) => distance(a, me) - distance(b, me))[0];
    const { width, height } = world.config.map;
    goal =
      nearest === undefined
        ? {
            id: null,
            x: rng.next() * width,
            y: rng.next() * height,
            untilTick,
          }
        : { id: nearest.id, x: nearest.x, y: nearest.y, untilTick };
    return goal;
  };

  /** 見えている危ないものから離れる向き。なければ null */
  const dangerAway = (world: World, me: Player): Point | null => {
    const shell = world.shells.find(
      (s) =>
        canSee(world, me, s) && distance(s, me) < world.config.shell.radius,
    );
    if (shell !== undefined) return directionTo(shell, me);
    const collector = world.enemies.find(
      (e) => e.kind === "collector" && canSee(world, me, e),
    );
    return collector === undefined ? null : directionTo(collector, me);
  };

  return {
    sample(world) {
      const me = world.players.find((p) => p.id === myId);
      if (me?.status.kind !== "outside") return NO_INPUT;
      const { nest, rocks } = world.config.map;
      if (isInNest(world, me) && me.carried === 0) greed = newGreed();

      const ticksHome = distance(me, nest) / world.config.player.speed;
      const ticksLeft =
        world.phase.kind === "night" ? world.phase.ticksLeft : 0;
      const wanted = chooseGoal(world, me);
      const shouldReturn =
        me.carried >= greed || ticksLeft < ticksHome + BOT.returnMarginTicks;
      const target = shouldReturn ? nest : wanted;
      if (target === nest && isInNest(world, me)) return NO_INPUT;

      const away = dangerAway(world, me);
      const toTarget = directionTo(me, target);
      // 危ないときは、行き先へ向かいながら離れる
      const wish =
        away === null
          ? toTarget
          : directionTo(
              { x: 0, y: 0 },
              { x: toTarget.x + away.x * 1.5, y: toTarget.y + away.y * 1.5 },
            );
      const to = steerAround(me, wish, world.config.player.radius, rocks);
      return { moveX: to.x, moveY: to.y };
    },

    command(world) {
      const me = world.players.find((p) => p.id === myId);
      return me?.status.kind === "seated" ? { kind: "leave" } : null;
    },
  };
}
