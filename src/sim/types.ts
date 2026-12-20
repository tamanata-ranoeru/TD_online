import type { Rng } from "./rng";

export type Player = {
  id: number;
  x: number;
  y: number;
  /** 描画の補間のため、前の tick の位置も持つ */
  prevX: number;
  prevY: number;
  /** 最後に進んだ向き(長さ 1) */
  facingX: number;
  facingY: number;
};

export type PlayerPosition = Pick<Player, "x" | "y" | "facingX" | "facingY">;

/**
 * solo: 1 台だけで遊ぶ。全部をこの画面で決める。
 * host: ホスト。ホストが決めるものを決めて配る。
 * client: 参加者。自分の動きだけ決め、残りはホストから受け取る
 */
export type Role = "solo" | "host" | "client";

export type World = {
  role: Role;
  /** この画面で操作するプレイヤーの番号 */
  localIds: number[];
  rng: Rng;
  tick: number;
  players: Player[];
  /** ほかの画面から届いた位置。次の tick で反映する */
  remotePositions: Map<number, PlayerPosition>;
};

/** 1 人分の、その tick の操作 */
export type PlayerInput = {
  /** -1〜1 */
  moveX: number;
  moveY: number;
};
