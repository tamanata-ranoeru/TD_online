import type { EnemyKind, UpgradeKind } from "../data";
import type { SimConfig } from "./config";
import type { Rng } from "./rng";
import type { Terrain } from "./terrain";

/** 投げられて飛んでいる途中の様子。位置は投げた tick からの経過で決まる */
export type Flight = {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  startTick: number;
  durationTicks: number;
  throwerId: number;
};

/** つかめる物の状態(docs/ARCHITECTURE.md の「つかめる物の状態」) */
export type Carry =
  | { kind: "free" }
  | { kind: "held"; holderId: number }
  | { kind: "flying"; flight: Flight };

/** 描画の補間のため、前の tick の位置も持つ */
export type Body = {
  x: number;
  y: number;
  /** 地面からの高さ */
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
};

/** 爆風で吹き飛んでいる速さ(1 tick あたり)。止まっていれば 0 */
export type Knock = { vx: number; vy: number };

export type Enemy = Body &
  Knock & {
    id: number;
    kind: EnemyKind;
    hp: number;
    carry: Carry;
    /** 導火線の残り。火がついていなければ null(爆弾ネズミはつかまれると火がつく) */
    fuseLeft: number | null;
  };

/** bomb: 棚の時限爆弾、barrel: 火薬樽(導火線はなく、着地か誘爆で爆発する) */
export type BombKind = "bomb" | "barrel";

export type Bomb = Body & {
  id: number;
  kind: BombKind;
  carry: Carry;
  /** 爆発までの残り。着地するまでは null(rules.md: 着地してからカウント) */
  fuseLeft: number | null;
  /** 最後に投げた人。爆弾の強化はこの人のものを使う */
  ownerId: number | null;
};

export type Coin = {
  id: number;
  x: number;
  y: number;
  value: number;
};

/** 何を持っているか */
export type HeldRef =
  { kind: "bomb"; id: number } | { kind: "enemy"; id: number };

export type Life =
  | { kind: "alive" }
  | { kind: "telegraph"; ticksLeft: number }
  | { kind: "dead"; ticksLeft: number };

export type Player = Body &
  Knock & {
    id: number;
    /** 投げる向き。最後に進んだ向き(長さ 1) */
    facingX: number;
    facingY: number;
    wasButtonDown: boolean;
    /** 味方に投げられているか(MVP の 1 人用では、いつも自由) */
    carry: Carry;
    life: Life;
    /** 振りかぶりの残り。0 なら振りかぶっていない */
    windupLeft: number;
    invincibleLeft: number;
    held: HeldRef | null;
    money: number;
    levels: Record<UpgradeKind, number>;
    /** 強化の候補。買ったものは null */
    candidates: (UpgradeKind | null)[];
    isReady: boolean;
  };

export type RackSlot = { isFilled: boolean; refillLeft: number };

export type Phase =
  | { kind: "wave"; index: number; ticksLeft: number }
  | { kind: "shop"; nextWave: number; ticksLeft: number }
  | { kind: "won" }
  | { kind: "lost" };

/** 敵が出てくる予定 */
export type Spawn = { tick: number; kind: EnemyKind; x: number; y: number };

/** その tick に起きたこと。描画の演出に使う */
export type GameEvent =
  | { kind: "explosion"; x: number; y: number; radius: number }
  /** 連鎖の数が増えた(2 以上) */
  | { kind: "chain"; count: number }
  | { kind: "landing"; x: number; y: number; radius: number }
  | { kind: "enemyKilled"; x: number; y: number }
  | { kind: "coinPicked"; playerId: number; value: number }
  | { kind: "baseHit"; damage: number }
  | { kind: "telegraphStarted"; playerId: number };

export type World = {
  config: SimConfig;
  rng: Rng;
  tick: number;
  phase: Phase;
  /** ウェーブが始まってからの tick 数 */
  waveTick: number;
  spawns: Spawn[];
  terrain: Terrain;
  /** 今続いている連鎖。ticksLeft が 0 になったら途切れて count が 0 に戻る */
  chain: { count: number; ticksLeft: number };
  enemyHpMultiplier: number;
  /** 人数に合わせた、群れが出る間隔の倍率 */
  groupIntervalMultiplier: number;
  base: { x: number; y: number; hp: number };
  rack: RackSlot[];
  players: Player[];
  enemies: Enemy[];
  bombs: Bomb[];
  coins: Coin[];
  nextId: number;
  events: GameEvent[];
};

/** 1 人分の、その tick の操作 */
export type PlayerInput = {
  /** -1〜1 */
  moveX: number;
  moveY: number;
  isButtonDown: boolean;
};
