import { BOT } from "../data";
import {
  NO_INPUT,
  canSee,
  canSeeFromSeat,
  createRng,
  directionTo,
  distance,
  isDoorwayClear,
  isInNest,
  openNeighbors,
  pathDirection,
  tileAt,
  tileCenter,
  tilesAhead,
  type Door,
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

/** 帰り道の長さの見積もり。壁をよけるので、まっすぐの距離より長い */
const DETOUR = 1.6;

/**
 * 自動で動くマーモット。お金を集めて、欲張り加減に応じて持ち帰る。賢くはしない。
 * 人と同じ視界の中のお金だけを拾う。ニセ金袋は見分けられない。閉まった扉は、目の前に来るまで気づかない
 */
export function createBot(myId: number, seed: number): Bot {
  const rng = createRng(seed);
  const newGreed = (): number => rng.nextInt(BOT.minGreed, BOT.maxGreed + 1);
  let greed = newGreed();
  /** 行き先。id があればお金、なければ探しに行く場所 */
  let goal: (Point & { id: number | null; untilTick: number }) | null = null;

  /** 目の前で見た、閉まった扉。開くまでは回り道する */
  let knownDoors = new Set<number>();
  const noticeDoors = (world: World, me: Player): void => {
    const closed = world.doors.filter((d) => d.state.kind === "closed");
    const isKnown = (d: Door): boolean =>
      knownDoors.has(d.tile) || distance(d, me) < world.map.tileSize;
    knownDoors = new Set(closed.filter(isKnown).map((d) => d.tile));
  };
  const pathTo = (world: World, me: Player, to: Point): Point =>
    pathDirection(world.map, me, to, knownDoors);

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
    const tiles = world.map.walls.flatMap((isWall, t) => (isWall ? [] : [t]));
    const anywhere = tiles[rng.nextInt(0, tiles.length)] ?? 0;
    goal =
      nearest === undefined
        ? {
            id: null,
            ...tileCenter(world.map, anywhere),
            untilTick,
          }
        : { id: nearest.id, x: nearest.x, y: nearest.y, untilTick };
    return goal;
  };

  /** 見えている危ないものから逃げる向き。なければ null */
  const fleeDirection = (world: World, me: Player): Point | null => {
    const shell = world.shells.find(
      (s) =>
        distance(s, me) < world.config.shell.radius && canSee(world, me, s),
    );
    if (shell !== undefined) return directionTo(shell, me);
    const collector = world.enemies.find(
      (e) => e.kind === "collector" && canSee(world, me, e),
    );
    if (collector === undefined) return null;
    const home = pathTo(world, me, world.map.nest);
    const toward = directionTo(me, collector);
    if (home.x * toward.x + home.y * toward.y < 0.3) return home;
    // 帰り道がふさがれている。取り立て屋からいちばん遠い隣の通路へ
    const exits = openNeighbors(world.map, tileAt(world.map, me))
      .map((tile) => tileCenter(world.map, tile))
      .sort((a, b) => distance(b, collector) - distance(a, collector));
    return exits[0] === undefined ? null : directionTo(me, exits[0]);
  };

  return {
    sample(world) {
      const me = world.players.find((p) => p.id === myId);
      if (me?.status.kind !== "outside") return NO_INPUT;
      noticeDoors(world, me);
      const { nest } = world.map;
      if (isInNest(world, me) && me.carried === 0) greed = newGreed();

      const ticksHome =
        (distance(me, nest) * DETOUR) / world.config.player.speed;
      const ticksLeft =
        world.phase.kind === "night" ? world.phase.ticksLeft : 0;
      const wanted = chooseGoal(world, me);
      const shouldReturn =
        me.carried >= greed || ticksLeft < ticksHome + BOT.returnMarginTicks;
      const target = shouldReturn ? nest : wanted;
      if (target === nest && isInNest(world, me)) return NO_INPUT;

      const to = fleeDirection(world, me) ?? pathTo(world, me, target);
      return { moveX: to.x, moveY: to.y };
    },

    /** 司令のとき。取り立て屋と、追われている仲間の間の扉を閉める */
    command(world) {
      const me = world.players.find((p) => p.id === myId);
      if (me?.status.kind !== "seated") return null;
      // 気づくのが少し遅れる。いつも助かると、怖くない
      if (rng.next() > BOT.doorReactionRate) return null;
      for (const enemy of world.enemies) {
        if (enemy.kind !== "collector") continue;
        const prey = world.players.find((p) => p.id === enemy.targetId);
        if (prey === undefined || !canSeeFromSeat(world, enemy)) continue;
        const between = tilesAhead(world.map, enemy, prey, BOT.doorLookAhead);
        const door = world.doors.find(
          (d) =>
            d.state.kind === "open" &&
            between.includes(d.tile) &&
            isDoorwayClear(world, d),
        );
        if (door !== undefined) return { kind: "door", tile: door.tile };
      }
      return null;
    },
  };
}
