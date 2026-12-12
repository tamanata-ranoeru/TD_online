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
