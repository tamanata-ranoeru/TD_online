import { seconds } from "./game-config";

export type Side = "top" | "bottom" | "left" | "right";

/**
 * 1 回のウェーブ。敵は群れで、決まった間隔で出てくる。
 * 群れの出る辺と位置は、シード付きの乱数で決める
 */
export type WaveDef = {
  durationTicks: number;
  /** 敵が出てくる辺 */
  sides: readonly Side[];
  /** 群れが出る間隔 */
  groupIntervalTicks: number;
  /** 1 つの群れの数 */
  smallPerGroup: number;
  bigPerGroup: number;
  /** 群れの広がり(半径)。1 回の爆発で何体も巻き込める密度にする(rules.md) */
  groupSpread: number;
  /** ウェーブの最後のこの時間は、新しい群れを出さない */
  quietTicksAtEnd: number;
};

export const WAVES: readonly WaveDef[] = [
  {
    durationTicks: seconds(40),
    sides: ["top"],
    groupIntervalTicks: seconds(3),
    smallPerGroup: 8,
    bigPerGroup: 0,
    groupSpread: 16,
    quietTicksAtEnd: seconds(6),
  },
  {
    durationTicks: seconds(50),
    sides: ["left", "right"],
    groupIntervalTicks: seconds(2.5),
    smallPerGroup: 12,
    bigPerGroup: 1,
    groupSpread: 18,
    quietTicksAtEnd: seconds(6),
  },
  {
    durationTicks: seconds(60),
    sides: ["top", "bottom", "left", "right"],
    groupIntervalTicks: seconds(1.5),
    smallPerGroup: 16,
    bigPerGroup: 2,
    groupSpread: 20,
    quietTicksAtEnd: seconds(6),
  },
];

/** 拠点。画面の真ん中にある */
export const BASE = {
  hp: 50,
  radius: 14,
};

/** 敵が出てくる位置の、画面の端からのはみ出し */
export const SPAWN_MARGIN = 12;
