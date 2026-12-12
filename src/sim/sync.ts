import type { UpgradeKind } from "../data";
import type { HeldRef } from "./types";

/**
 * 複数人で遊ぶときに、sim が出し入れする出来事(docs/NETWORK.md)。
 * 送り方(速い道・確実な道)や形の確かめは net が受け持つ。sim は中身だけを決める
 */

/** つかみたい物。棚の爆弾はまだ番号がないので、枠の番号で頼む */
export type GrabTarget = HeldRef | { kind: "rack"; index: number };

/** 投げた。飛び方は、受け取った人が自分の画面で計算する */
export type ThrowInfo = {
  playerId: number;
  item: HeldRef;
  fromX: number;
  fromY: number;
  dirX: number;
  dirY: number;
  distance: number;
};

/** 当たった。stop は、当たって止まった物(爆弾・投げられた味方) */
export type HitInfo = {
  playerId: number;
  x: number;
  y: number;
  stop: HeldRef | null;
};

/** 参加者(とホスト自身)が、自分の機体のことでホストに伝えるもの */
export type Request =
  | { kind: "grab"; playerId: number; target: GrabTarget }
  | ({ kind: "throw" } & ThrowInfo)
  | ({ kind: "hit" } & HitInfo)
  | { kind: "coin"; playerId: number; coinId: number; value: number }
  | { kind: "escape"; playerId: number }
  | { kind: "buy"; playerId: number; index: number }
  | { kind: "reroll"; playerId: number }
  | { kind: "ready"; playerId: number };

export type PlayerEconomy = {
  id: number;
  money: number;
  levels: Record<UpgradeKind, number>;
  candidates: (UpgradeKind | null)[];
  isReady: boolean;
};

/** ホストが決めて配るもの */
export type Broadcast =
  | {
      kind: "grabbed";
      holderId: number;
      item: HeldRef;
      rackIndex: number | null;
    }
  | { kind: "grabDenied"; playerId: number }
  | ({ kind: "thrown" } & ThrowInfo)
  | ({ kind: "hit" } & HitInfo)
  | { kind: "escaped"; playerId: number }
  | { kind: "killed"; ids: number[] }
  | { kind: "coinTaken"; coinId: number }
  | { kind: "baseHp"; hp: number }
  | { kind: "economy"; players: PlayerEconomy[] }
  | { kind: "waveStart"; index: number }
  | { kind: "shopStart"; nextWave: number }
  | { kind: "result"; isWon: boolean };

/** sim が出したもの。net がこれを見て送る */
export type Outgoing =
  | { to: "host"; request: Request }
  | { to: "all"; message: Broadcast }
  | { to: "one"; playerId: number; message: Broadcast };
