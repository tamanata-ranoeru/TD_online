import { directionTo, distance, isTouching, moveBody } from "./geometry";
import { dropMoney } from "./money";
import type { DeathCause, Player, PlayerInput, Point, World } from "./types";

/** この画面で操作しているプレイヤーか */
export function isLocal(world: World, playerId: number): boolean {
  return world.localIds.includes(playerId);
}

export const findPlayer = (world: World, id: number): Player | undefined =>
  world.players.find((player) => player.id === id);

export const isInNest = (world: World, at: Point): boolean =>
  isTouching(at, 0, world.map.nest, world.map.nest.radius);

/** 敵や砲撃に当たる状態か。巣穴の中・司令席・復活待ちの間は当たらない */
export const isExposed = (world: World, player: Player): boolean =>
  player.status.kind === "outside" && !isInNest(world, player);

export function movePlayer(
  world: World,
  player: Player,
  input: PlayerInput,
): void {
  if (player.status.kind !== "outside") return;
  const length = Math.hypot(input.moveX, input.moveY);
  if (input.facing !== undefined) {
    player.facingX = input.facing.x;
    player.facingY = input.facing.y;
  } else if (length > 0) {
    player.facingX = input.moveX / length;
    player.facingY = input.moveY / length;
  }
  if (input.heading !== undefined) {
    player.headingX = input.heading.x;
    player.headingY = input.heading.y;
  } else if (length > 0) {
    player.headingX = input.moveX / length;
    player.headingY = input.moveY / length;
  }
  if (length === 0) return;
  // 斜めに動いても速くならないようにする
  const speed = (world.config.player.speed * Math.min(1, length)) / length;
  moveBody(
    player,
    { x: input.moveX * speed, y: input.moveY * speed },
    world.config.player.radius,
    world.map,
  );
}

/** お金に触れたら拾う。1 つのお金を拾えるのは 1 人だけ */
export function pickMoney(world: World): void {
  const reach = world.config.player.radius + world.config.money.pickupRadius;
  for (const player of world.players) {
    if (player.status.kind !== "outside") continue;
    world.money = world.money.filter((money) => {
      if (!isTouching(player, reach, money, 0)) return true;
      player.carried += money.value;
      world.events.push({
        kind: "picked",
        playerId: player.id,
        value: money.value,
      });
      return false;
    });
  }
}

/** 巣穴に入ったら、持っている額がすべて自分のものになる */
export function bankMoney(world: World): void {
  for (const player of world.players) {
    if (player.carried === 0 || player.status.kind !== "outside") continue;
    if (!isInNest(world, player)) continue;
    const value = player.carried;
    player.banked += value;
    player.carried = 0;
    world.events.push({ kind: "banked", playerId: player.id, value });
  }
}

export const totalBanked = (world: World): number =>
  world.players.reduce((sum, player) => sum + player.banked, 0);

/** お金をその場に落とし、復活待ちにする。司令席は動かさない */
export function killPlayer(
  world: World,
  player: Player,
  cause: DeathCause,
): void {
  const dropped = player.carried;
  dropMoney(world, player, dropped);
  player.carried = 0;
  player.status = {
    kind: "dead",
    ticksLeft: world.config.player.respawnTicks,
    order: world.nextDeathOrder++,
  };
  const { x, y } = player;
  world.events.push({
    kind: "died",
    playerId: player.id,
    cause,
    dropped,
    x,
    y,
  });
}

/** 待ち時間が終わった人を、死んだ順に司令席で復活させる。座っていた人は放り出す */
export function respawnPlayers(world: World): void {
  const ready: { player: Player; order: number }[] = [];
  for (const player of world.players) {
    if (player.status.kind !== "dead") continue;
    player.status.ticksLeft -= 1;
    if (player.status.ticksLeft <= 0) {
      ready.push({ player, order: player.status.order });
    }
  }
  ready.sort((a, b) => a.order - b.order);
  for (const { player } of ready) {
    const seated = world.players.find((p) => p.status.kind === "seated");
    if (seated !== undefined) ejectFromSeat(world, seated);
    player.status = { kind: "seated" };
    teleport(player, world.map.nest);
    world.events.push({
      kind: "respawned",
      playerId: player.id,
      ejectedId: seated?.id ?? null,
    });
  }
}

/** 巣穴の外へ放り出す方向の数 */
const EJECT_DIRECTIONS = 8;

/** 巣穴の外の、敵からいちばん遠い側へ出す。出た瞬間に死ぬと理不尽なため */
function ejectFromSeat(world: World, player: Player): void {
  const { nest } = world.map;
  const reach = nest.radius + world.config.player.radius * 2;
  const first = world.rng.nextInt(0, EJECT_DIRECTIONS);
  let best: Point = { x: nest.x + reach, y: nest.y };
  let bestSafety = -1;
  for (let i = 0; i < EJECT_DIRECTIONS; i++) {
    const angle = ((first + i) / EJECT_DIRECTIONS) * Math.PI * 2;
    const spot = {
      x: nest.x + Math.cos(angle) * reach,
      y: nest.y + Math.sin(angle) * reach,
    };
    const safety = Math.min(
      ...world.enemies.map((enemy) => distance(enemy, spot)),
      Infinity,
    );
    if (safety > bestSafety) {
      best = spot;
      bestSafety = safety;
    }
  }
  player.status = { kind: "outside" };
  teleport(player, best);
  const out = directionTo(nest, best);
  player.facingX = player.headingX = out.x;
  player.facingY = player.headingY = out.y;
}

/** 瞬間移動。途中を補間して描かないよう、前の位置もそろえる */
function teleport(player: Player, to: Point): void {
  player.x = player.prevX = to.x;
  player.y = player.prevY = to.y;
}
