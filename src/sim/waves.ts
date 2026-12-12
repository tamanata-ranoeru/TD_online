import {
  UPGRADE_KINDS,
  type Side,
  type UpgradeKind,
  type WaveDef,
} from "../data";
import { respawn } from "./players";
import { upgradeCost } from "./stats";
import type { Player, Spawn, World } from "./types";

/** ウェーブの敵の出る予定を、シード付きの乱数で作る */
export function buildSchedule(world: World, wave: WaveDef): Spawn[] {
  const spawns: Spawn[] = [];
  const lastTick = wave.durationTicks - wave.quietTicksAtEnd;
  const interval = Math.max(
    1,
    Math.round(wave.groupIntervalTicks * world.groupIntervalMultiplier),
  );
  for (let tick = 0; tick < lastTick; tick += interval) {
    const side = wave.sides[world.rng.nextInt(0, wave.sides.length)] ?? "top";
    const center = edgePoint(world, side, world.rng.next());
    const kinds = [
      ...Array.from({ length: wave.bomberPerGroup }, () => "bomber" as const),
      ...Array.from({ length: wave.smallPerGroup }, () => "small" as const),
    ];
    for (const kind of kinds) {
      spawns.push({
        tick,
        kind,
        x: center.x + (world.rng.next() * 2 - 1) * wave.groupSpread,
        y: center.y + (world.rng.next() * 2 - 1) * wave.groupSpread,
      });
    }
  }
  return spawns;
}

/** 群れが出る位置。その辺の入口(端の床のマス)から 1 つ選び、そのすぐ外 */
function edgePoint(
  world: World,
  side: Side,
  along: number,
): { x: number; y: number } {
  const { width, height, entries } = world.terrain;
  const list = entries[side];
  const entry =
    list[Math.min(list.length - 1, Math.floor(along * list.length))];
  const margin = world.config.spawnMargin;
  if (entry === undefined) return { x: width / 2, y: -margin };
  switch (side) {
    case "top":
      return { x: entry.x, y: -margin };
    case "bottom":
      return { x: entry.x, y: height + margin };
    case "left":
      return { x: -margin, y: entry.y };
    case "right":
      return { x: width + margin, y: entry.y };
  }
}

/** 火薬樽を、ステージで決まった場所に置き直す(ウェーブの始めに) */
function placeBarrels(world: World): void {
  world.bombs = world.bombs.filter((bomb) => bomb.kind !== "barrel");
  for (const at of world.terrain.barrels) {
    world.bombs.push({
      id: world.nextId++,
      kind: "barrel",
      x: at.x,
      y: at.y,
      z: 0,
      prevX: at.x,
      prevY: at.y,
      prevZ: 0,
      carry: { kind: "free" },
      fuseLeft: null,
      ownerId: null,
    });
  }
}

export function startWave(world: World, index: number): void {
  const wave = world.config.waves[index];
  if (wave === undefined) {
    world.phase = { kind: "won" };
    return;
  }
  world.phase = { kind: "wave", index, ticksLeft: wave.durationTicks };
  world.waveTick = 0;
  world.spawns = buildSchedule(world, wave);
  world.chain = { count: 0, ticksLeft: 0 };
  placeBarrels(world);
  for (const slot of world.rack) {
    slot.isFilled = true;
    slot.refillLeft = 0;
  }
}

/** ウェーブの終わり。残っている敵・お金・爆弾は消える(rules.md) */
export function endWave(world: World, index: number): void {
  world.enemies = [];
  world.coins = [];
  world.bombs = [];
  world.spawns = [];
  for (const player of world.players) {
    player.held = null;
    player.windupLeft = 0;
    if (player.life.kind !== "alive") respawn(world, player);
  }
  const nextWave = index + 1;
  if (nextWave >= world.config.waves.length) {
    world.phase = { kind: "won" };
    return;
  }
  world.phase = {
    kind: "shop",
    nextWave,
    ticksLeft: world.config.shop.durationTicks,
  };
  for (const player of world.players) {
    player.isReady = false;
    player.candidates = drawCandidates(world);
  }
}

/** 強化の候補を、重ならないように選ぶ */
function drawCandidates(world: World): UpgradeKind[] {
  const pool = [...UPGRADE_KINDS];
  const picked: UpgradeKind[] = [];
  while (picked.length < world.config.shop.candidates && pool.length > 0) {
    const [kind] = pool.splice(world.rng.nextInt(0, pool.length), 1);
    if (kind !== undefined) picked.push(kind);
  }
  return picked;
}

function findPlayer(world: World, playerId: number): Player | undefined {
  return world.players.find((p) => p.id === playerId);
}

/** 強化を買う。買えたら true */
export function buyUpgrade(
  world: World,
  playerId: number,
  candidateIndex: number,
): boolean {
  const player = findPlayer(world, playerId);
  if (world.phase.kind !== "shop" || player === undefined) return false;
  const kind = player.candidates[candidateIndex];
  if (kind === undefined || kind === null) return false;
  const cost = upgradeCost(world, player, kind);
  if (player.money < cost) return false;
  player.money -= cost;
  player.levels[kind] += 1;
  player.candidates[candidateIndex] = null;
  if (kind === "baseRepair") {
    world.base.hp = Math.min(
      world.config.base.hp,
      world.base.hp + world.config.upgrades.baseRepair.amount,
    );
  }
  return true;
}

/** お金を払って候補を引き直す。引き直せたら true */
export function rerollUpgrades(world: World, playerId: number): boolean {
  const player = findPlayer(world, playerId);
  if (world.phase.kind !== "shop" || player === undefined) return false;
  const cost = world.config.shop.rerollCost;
  if (player.money < cost) return false;
  player.money -= cost;
  player.candidates = drawCandidates(world);
  return true;
}

/** 強化の時間を終えてよい。全員がそうなったら次のウェーブへ */
export function setReady(world: World, playerId: number): void {
  const player = findPlayer(world, playerId);
  if (player !== undefined) player.isReady = true;
}

export function updateShop(world: World): void {
  if (world.phase.kind !== "shop") return;
  world.phase.ticksLeft -= 1;
  const isEveryoneReady = world.players.every((p) => p.isReady);
  if (world.phase.ticksLeft <= 0 || isEveryoneReady) {
    startWave(world, world.phase.nextWave);
  }
}
