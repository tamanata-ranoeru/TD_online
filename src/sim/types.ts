import type { WeaponKind } from "../data";
import type { SimConfig } from "./config";
import type { Rng } from "./rng";

export type Point = { x: number; y: number };
export type Circle = Point & { radius: number };

export type CircleSize = "small" | "medium" | "large";

/**
 * 1 tick 分の入力。通信でもこの形で送る(docs/NETWORK.md の「自分の様子」)。
 * attackCount は攻撃を始めるたびに 1 増える通し番号。前の tick と違えば攻撃が始まる
 */
export type PlayerInput = {
  moveX: number;
  moveY: number;
  isAttackHeld: boolean;
  attackCount: number;
};

/** 出ている最中の攻撃(武器か体当たり) */
export type Attack = {
  kind: "weapon" | "push";
  /** 判定が残る残りの tick。ボタンを押している間だけの武器では使わない */
  ticksLeft: number;
  dirX: number;
  dirY: number;
  /** 当たった相手ごとの、当たった回数と最後に当たった tick */
  hits: Map<number, { count: number; lastTick: number }>;
};

/** fighter: 円の中にいて戦う、bystander: 円の外にいた(逃げた) */
export type Role = "undecided" | "fighter" | "bystander";

export type Player = {
  id: number;
  x: number;
  y: number;
  /** 前の tick の位置。描くときに間を補間する */
  prevX: number;
  prevY: number;
  /** 押されたときの勢い */
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  weapon: WeaponKind;
  hp: number;
  role: Role;
  /** このラウンドで負けたか。理由も持つ */
  out: "attack" | "outOfCircle" | null;
  score: number;
  /** 最後に受け取った攻撃の通し番号 */
  lastAttackCount: number;
  attack: Attack | null;
  /** 次の攻撃ができるまでの tick */
  cooldown: number;
};

export type Phase =
  | { kind: "positioning"; ticksLeft: number }
  | { kind: "reveal"; ticksLeft: number; size: CircleSize }
  | { kind: "combat"; elapsed: number; size: CircleSize; radius: number }
  | {
      kind: "result";
      ticksLeft: number;
      winnerId: number | null;
      /** プレイヤーごとの得点の増減(添字は番号) */
      deltas: number[];
    }
  | {
      kind: "choice";
      ticksLeft: number;
      winnerId: number;
      candidates: WeaponKind[];
    }
  | { kind: "matchOver"; championIds: number[] };

export type GameEvent =
  | { kind: "hit"; attackerId: number; targetId: number; x: number; y: number }
  | {
      kind: "eliminated";
      playerId: number;
      reason: "attack" | "outOfCircle";
    }
  | { kind: "circleChosen"; size: CircleSize; fighterIds: number[] }
  | { kind: "weaponAdded" }
  | { kind: "roundStarted"; round: number };

export type World = {
  config: SimConfig;
  rng: Rng;
  tick: number;
  /** 何ラウンド目か(1 から) */
  round: number;
  /** 山札。ラウンドごとに混ぜて配り、配った札は戻す */
  deck: WeaponKind[];
  players: Player[];
  phase: Phase;
  /** この tick に起きたこと。描画と演出に使う */
  events: GameEvent[];
};
