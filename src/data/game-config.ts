/** シミュレーションの 1 秒あたりの刻み数 */
export const TICK_RATE = 20;

/** 基準の解像度。この大きさで描いて、整数倍で拡大する(docs/specs/rules.md) */
export const SCREEN_WIDTH = 480;
export const SCREEN_HEIGHT = 270;

/** 秒を tick 数に直す。data の中で時間を秒で書くため */
export const seconds = (value: number): number => Math.round(value * TICK_RATE);

/** 1 秒あたりの速さを、1 tick あたりに直す */
export const perSecond = (value: number): number => value / TICK_RATE;
