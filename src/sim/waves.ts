import {
  UPGRADE_KINDS,
  type Side,
  type UpgradeKind,
  type WaveDef,
} from "../data";
import { broadcast, economy, isAuthority } from "./authority";
import { respawn } from "./players";
import { createRng } from "./rng";
import { upgradeCost } from "./stats";
import type { Player, Spawn, World } from "./types";

/**
 * 敵と樽の番号の決め方。全員の画面で同じ番号になるよう、ウェーブと順番から決める
 * (撃破の確定やつかむ関係を、番号で伝えるため)
 */
const ENEMY_IDS_PER_WAVE = 100_000;
const BARREL_ID_START = 5_000_000;
const BARREL_IDS_PER_WAVE = 1_000;

/**
 * ウェーブの敵の出る予定を作る。乱数のシードは試合のシードとウェーブの番号から決めるので、
 * 全員の画面で同じ予定になる(ホストが強化の候補に乱数を使っても、ずれない)
 */
export function buildSchedule(
  world: World,
  wave: WaveDef,
  waveIndex = 0,
): Spawn[] {
  const rng = createRng(
    (world.seed ^ Math.imul(waveIndex + 1, 0x9e3779b1)) >>> 0,
  );
  const spawns: Spawn[] = [];
  let order = 0;
  const lastTick = wave.durationTicks - wave.quietTicksAtEnd;
  const interval = Math.max(
    1,
    Math.round(wave.groupIntervalTicks * world.groupIntervalMultiplier),
  );
  for (let tick = 0; tick < lastTick; tick += interval) {
    const side = wave.sides[rng.nextInt(0, wave.sides.length)] ?? "top";
    const center = edgePoint(world, side, rng.next());
    const kinds = [
      ...Array.from({ length: wave.bomberPerGroup }, () => "bomber" as const),
      ...Array.from({ length: wave.smallPerGroup }, () => "small" as const),
    ];
    for (const kind of kinds) {
      spawns.push({
        id: (waveIndex + 1) * ENEMY_IDS_PER_WAVE + order++,
        tick,
        kind,
        x: center.x + (rng.next() * 2 - 1) * wave.groupSpread,
        y: center.y + (rng.next() * 2 - 1) * wave.groupSpread,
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
function placeBarrels(world: World, waveIndex: number): void {
  world.bombs = world.bombs.filter((bomb) => bomb.kind !== "barrel");
  world.terrain.barrels.forEach((at, i) => {
    world.bombs.push({
      id: BARREL_ID_START + waveIndex * BARREL_IDS_PER_WAVE + i,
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
  });
}

/** ウェーブを始める。ホストは全員に配る(参加者は届いた時点から数え始める) */
export function startWave(world: World, index: number): void {
  const wave = world.config.waves[index];
  if (wave === undefined) {
    world.phase = { kind: "won" };
    return;
  }
  clearField(world);
  world.phase = { kind: "wave", index, ticksLeft: wave.durationTicks };
  world.waveTick = 0;
  world.spawns = buildSchedule(world, wave, index);
  world.chain = { count: 0, ticksLeft: 0 };
  placeBarrels(world, index);
  broadcast(world, { kind: "waveStart", index });
  for (const slot of world.rack) {
    slot.isFilled = true;
    slot.refillLeft = 0;
  }
}

/** 残っている敵・お金・爆弾を消し、つかむ関係をほどく。倒れている人は復活させる */
function clearField(world: World): void {
  world.enemies = [];
  world.coins = [];
  world.bombs = [];
  world.spawns = [];
  for (const player of world.players) {
    player.held = null;
    player.windupLeft = 0;
    player.isGrabPending = false;
    player.throwWhenGrabbed = false;
    if (player.carry.kind !== "free") {
      player.carry = { kind: "free" };
      player.z = 0;
    }
    if (player.life.kind !== "alive") respawn(world, player);
  }
}

/** 強化の時間に入る。参加者は、ホストから「強化の時間」が届いたときにここへ来る */
export function enterShop(world: World, nextWave: number): void {
  clearField(world);
  world.phase = {
    kind: "shop",
    nextWave,
    ticksLeft: world.config.shop.durationTicks,
  };
}

/** ウェーブの終わり。残っている敵・お金・爆弾は消える(rules.md)。決めるのはホスト */
export function endWave(world: World, index: number): void {
  if (!isAuthority(world)) return;
  const nextWave = index + 1;
  if (nextWave >= world.config.waves.length) {
    clearField(world);
    world.phase = { kind: "won" };
    broadcast(world, { kind: "result", isWon: true });
    return;
  }
  enterShop(world, nextWave);
  for (const player of world.players) {
    player.isReady = false;
    player.candidates = drawCandidates(world);
  }
  broadcast(world, { kind: "shopStart", nextWave });
  broadcast(world, { kind: "economy", players: economy(world) });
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
  // 次のウェーブへ進めるのはホストだけ。参加者は残り時間を数えるだけ
  if (!isAuthority(world)) return;
  const isEveryoneReady = world.players.every((p) => p.isReady);
  if (world.phase.ticksLeft <= 0 || isEveryoneReady) {
    startWave(world, world.phase.nextWave);
  }
}
