import { clamp, directionTo, distance, lerp, nearest } from "./geometry";
import type { Body, Enemy, Player, Point, World } from "./types";

/** 地面にいて、倒れていない。ぶつかる・触れるの相手になる */
export const isStanding = (body: Body): boolean =>
  !body.isDown && body.flight === null;

/** 壁の内側に収める */
export function clampToArena(world: World, point: Point, radius: number): void {
  const { width, height, wall } = world.config.arena;
  point.x = clamp(point.x, wall + radius, width - wall - radius);
  point.y = clamp(point.y, wall + radius, height - wall - radius);
}

/** 爆発の中心から真反対へ飛ばす。飛んでいる最中なら、今いる所から飛び直す */
export function launch(
  world: World,
  body: Body,
  center: Point,
  fallback: Point,
  launchedBy: number,
): void {
  const { launchDistance, flightTicks } = world.config.blast;
  const out = directionTo(center, body, fallback);
  const to = {
    x: body.x + out.x * launchDistance,
    y: body.y + out.y * launchDistance,
  };
  clampToArena(world, to, body.radius);
  body.flight = {
    from: { x: body.x, y: body.y },
    to,
    elapsed: 0,
    duration: flightTicks,
    launchedBy,
  };
}

/** 飛んでいるものを進める。着地したものと、飛ばした人を返す */
export function advanceFlights(
  bodies: readonly (Player | Enemy)[],
): { body: Player | Enemy; launchedBy: number }[] {
  const landed: { body: Player | Enemy; launchedBy: number }[] = [];
  for (const body of bodies) {
    const { flight } = body;
    if (flight === null) continue;
    flight.elapsed += 1;
    const t = flight.elapsed / flight.duration;
    body.x = lerp(flight.from.x, flight.to.x, t);
    body.y = lerp(flight.from.y, flight.to.y, t);
    if (flight.elapsed < flight.duration) continue;
    body.x = flight.to.x;
    body.y = flight.to.y;
    body.flight = null;
    landed.push({ body, launchedBy: flight.launchedBy });
  }
  return landed;
}

function crash(
  world: World,
  body: Player | Enemy,
  other: Player | Enemy,
  byId: number,
): void {
  if (body.kind === "player") {
    downPlayer(world, body, {
      kind: "crash",
      byId,
      withPlayerId: other.kind === "player" ? other.id : null,
    });
    return;
  }
  body.isDown = true;
  world.events.push({ kind: "enemyDown", x: body.x, y: body.y, byId });
  const launcher = world.players[byId];
  if (launcher !== undefined) launcher.stats.enemiesDowned += 1;
}

export function downPlayer(
  world: World,
  player: Player,
  cause: Extract<World["events"][number], { kind: "playerDown" }>["cause"],
): void {
  if (player.isDown || player.grace > 0) return;
  player.isDown = true;
  player.stats.downs += 1;
  if (cause.kind === "crash" && cause.byId !== player.id) {
    const launcher = world.players[cause.byId];
    if (launcher !== undefined) launcher.stats.friendsDowned += 1;
  }
  world.events.push({
    kind: "playerDown",
    x: player.x,
    y: player.y,
    playerId: player.id,
    cause,
  });
}

/** 着地した場所に誰かがいたら、飛んできたものも、巻き込まれたものも倒れる。敵か味方かは問わない */
export function resolveLandings(
  world: World,
  landed: ReturnType<typeof advanceFlights>,
): void {
  const { landingReach } = world.config.blast;
  for (const { body, launchedBy } of landed) {
    if (!isStanding(body)) continue;
    const touched = [...world.players, ...world.enemies].filter(
      (other) =>
        other !== body &&
        isStanding(other) &&
        distance(body, other) <= body.radius + other.radius + landingReach,
    );
    const closest = nearest(body, touched);
    if (closest === null) continue;
    crash(world, body, closest, launchedBy);
    for (const other of touched) crash(world, other, body, launchedBy);
  }
}
