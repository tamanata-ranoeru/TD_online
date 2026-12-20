import { tileAt } from "./map";
import type { Door, Point, World } from "./types";

/** 同じ場所を指しているとみなす、扉からの距離(マスの大きさに対する割合) */
const REACH = 0.9;

/** 地図で押した場所にある扉。なければ undefined */
export function doorNear(world: World, at: Point): Door | undefined {
  const far = (door: Door): number => Math.hypot(door.x - at.x, door.y - at.y);
  const [nearest] = [...world.doors].sort((a, b) => far(a) - far(b));
  const isNear =
    nearest !== undefined && far(nearest) < world.map.tileSize * REACH;
  return isNear ? nearest : undefined;
}

/** 体が扉のマスにかかっているか。挟まないように、その間は閉められない */
export function isDoorwayClear(world: World, door: Door): boolean {
  const half = world.map.tileSize / 2;
  const isOver = (body: Point, radius: number): boolean =>
    Math.abs(body.x - door.x) < half + radius &&
    Math.abs(body.y - door.y) < half + radius;
  return !(
    world.players.some(
      (p) =>
        p.status.kind === "outside" && isOver(p, world.config.player.radius),
    ) ||
    world.enemies.some(
      (e) => e.kind === "collector" && isOver(e, world.config.collector.radius),
    )
  );
}

function openDoor(world: World, door: Door): void {
  door.state = { kind: "open" };
  world.map.closedTiles.delete(door.tile);
}

/** 扉を開け閉めする。閉められる数を超えたら、先に閉めたものを開ける */
export function toggleDoor(world: World, tile: number): boolean {
  const door = world.doors.find((d) => d.tile === tile);
  if (door === undefined || door.state.kind === "broken") return false;
  if (door.state.kind === "closed") {
    openDoor(world, door);
    return true;
  }
  if (!isDoorwayClear(world, door)) return false;
  const { maxClosed, closedTicks, strengthTicks } = world.config.door;
  // Set は入れた順に並ぶので、先頭がいちばん前に閉めたもの
  const [oldest] = world.map.closedTiles;
  if (world.map.closedTiles.size >= maxClosed && oldest !== undefined) {
    const first = world.doors.find((d) => d.tile === oldest);
    if (first !== undefined) openDoor(world, first);
  }
  door.state = {
    kind: "closed",
    ticksLeft: closedTicks,
    strength: strengthTicks,
    isHit: false,
  };
  world.map.closedTiles.add(tile);
  return true;
}

/** at に閉まった扉があれば叩く。叩いたら true */
export function hitDoorAt(world: World, at: Point): boolean {
  const tile = tileAt(world.map, at);
  const door = world.doors.find((d) => d.tile === tile);
  if (door?.state.kind !== "closed") return false;
  door.state.strength -= 1;
  door.state.isHit = true;
  if (door.state.strength <= 0) {
    openDoor(world, door);
    door.state = { kind: "broken", ticksLeft: world.config.door.repairTicks };
    world.events.push({ kind: "doorBroken", x: door.x, y: door.y });
  }
  return true;
}

export function updateDoors(world: World): void {
  for (const door of world.doors) {
    const { state } = door;
    if (state.kind === "open") continue;
    if (state.kind === "closed") state.isHit = false;
    state.ticksLeft -= 1;
    if (state.ticksLeft <= 0) openDoor(world, door);
  }
}
