import { MAP, PLAYER } from "../data";
import { createRng } from "./rng";
import type { Player, PlayerInput, PlayerPosition, Role, World } from "./types";

export type WorldOptions = {
  role: Role;
  /** この画面で操作するプレイヤーの番号 */
  localIds: number[];
};

export const NO_INPUT: PlayerInput = { moveX: 0, moveY: 0 };

/** 始まるときの、プレイヤーどうしの間隔(半径の何倍か) */
const START_SPACING = 4;

export function createWorld(
  seed: number,
  playerCount: number,
  options: WorldOptions,
): World {
  return {
    role: options.role,
    localIds: options.localIds,
    rng: createRng(seed),
    tick: 0,
    players: Array.from({ length: playerCount }, (_, id) =>
      createPlayer(id, playerCount),
    ),
    remotePositions: new Map(),
  };
}

/** マップの真ん中に、横に並べて置く */
function createPlayer(id: number, playerCount: number): Player {
  const offset = (id - (playerCount - 1) / 2) * PLAYER.radius * START_SPACING;
  const x = MAP.width / 2 + offset;
  const y = MAP.height / 2;
  return { id, x, y, prevX: x, prevY: y, facingX: 0, facingY: -1 };
}

/** この画面で操作しているプレイヤーか */
export function isLocal(world: World, playerId: number): boolean {
  return world.localIds.includes(playerId);
}

/** ほかの画面のプレイヤーの位置。本人が決めたものなので、確かめずに受け入れる */
export function setRemotePosition(
  world: World,
  playerId: number,
  position: PlayerPosition,
): void {
  if (isLocal(world, playerId)) return;
  world.remotePositions.set(playerId, position);
}

/** 世界を 1 tick 進める。inputs はプレイヤーの番号順 */
export function step(world: World, inputs: readonly PlayerInput[]): void {
  world.tick += 1;
  for (const player of world.players) {
    player.prevX = player.x;
    player.prevY = player.y;
    if (isLocal(world, player.id)) {
      move(player, inputs[player.id] ?? NO_INPUT);
    } else {
      // 前の位置を覚えてから動かす。届いた瞬間に動かすと、描画の補間が効かない
      Object.assign(player, world.remotePositions.get(player.id));
    }
  }
  world.remotePositions.clear();
}

function move(player: Player, input: PlayerInput): void {
  const length = Math.hypot(input.moveX, input.moveY);
  if (length === 0) return;
  player.facingX = input.moveX / length;
  player.facingY = input.moveY / length;
  // 斜めに動いても速くならないようにする
  const distance = PLAYER.speed * Math.min(1, length);
  player.x = clampToMap(player.x + player.facingX * distance, MAP.width);
  player.y = clampToMap(player.y + player.facingY * distance, MAP.height);
}

const clampToMap = (value: number, size: number): number =>
  Math.min(Math.max(value, PLAYER.radius), size - PLAYER.radius);
