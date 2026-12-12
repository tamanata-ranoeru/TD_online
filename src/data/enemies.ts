import { perSecond } from "./game-config";

export type EnemyKind = "small" | "big";

export type EnemyStats = {
  hp: number;
  /** 1 tick あたり */
  speed: number;
  radius: number;
  /** 倒したときに落とすお金 */
  money: number;
  /** 拠点に着いたときのダメージ */
  baseDamage: number;
  canBeGrabbed: boolean;
};

export const ENEMIES: Record<EnemyKind, EnemyStats> = {
  small: {
    hp: 2,
    speed: perSecond(18),
    radius: 5,
    money: 1,
    baseDamage: 1,
    canBeGrabbed: true,
  },
  big: {
    hp: 10,
    speed: perSecond(10),
    radius: 9,
    money: 5,
    baseDamage: 5,
    canBeGrabbed: false,
  },
};

/** 同時に存在できる敵の数の上限(配列の大きさ) */
export const MAX_ENEMIES = 512;

/** 人数ごとの、敵の体力の倍率。添字が人数(CPU を含む) */
export const ENEMY_HP_MULTIPLIER_BY_PLAYERS: readonly number[] = [
  1, 1, 1.5, 2, 2.5,
];

/**
 * 人数ごとの、群れが出る間隔の倍率。添字が人数(CPU を含む)。
 * 人数が少ないほど間隔を空けて、来る群れの数を減らす。群れ 1 つの数は変えない(1 回の爆発で巻き込める密度を保つ)
 */
export const ENEMY_GROUP_INTERVAL_MULTIPLIER_BY_PLAYERS: readonly number[] = [
  1, 1.8, 1.3, 1.1, 1,
];
