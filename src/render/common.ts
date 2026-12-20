import { TICK_RATE } from "../data";
import {
  distance,
  type Body,
  type Player,
  type Point,
  type World,
} from "../sim";
import type { Effect } from "./effects";

/** プレイヤーごとの色(STYLE_GUIDE.md のスカーフの色: 赤・青・黄・緑) */
const PLAYER_COLORS = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c];
export const playerColor = (id: number): number =>
  PLAYER_COLORS[id % PLAYER_COLORS.length] ?? 0xffffff;

export const COLORS = {
  night: 0x05070d,
  ground: 0x0b0f18,
  speckle: 0x5a6c8c,
  wall: 0x55617a,
  door: 0x9c5234,
  doorSeam: 0x6e3622,
  nest: 0x8a5a2b,
  light: 0xffc37a,
  money: 0xffe14d,
  moneyCore: 0xb8860b,
  bag: 0xc9a24a,
  collector: 0x4a2850,
  collectorEye: 0xff3b3b,
  /** 着弾の影。ほかの用途に赤い円を使わない(STYLE_GUIDE.md) */
  shell: 0xff2020,
  explosion: 0xffb347,
  mark: 0x7dffb0,
};

/** 描くときに要るもの。どの画面でも同じ */
export type Frame = {
  world: World;
  viewer: Player;
  /** 操作している人のカメラの向き(ラジアン) */
  yaw: number;
  /** 前の tick から今の tick までのどこを描くか(0〜1) */
  alpha: number;
  effects: readonly Effect[];
  /** 前のフレームからの秒数。止まっている間は 0 */
  elapsedSeconds: number;
};

export const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;

export const bodyAt = (body: Body, alpha: number): Point => ({
  x: lerp(body.prevX, body.x, alpha),
  y: lerp(body.prevY, body.y, alpha),
});

/** 2 つの色を混ぜる。t が 1 なら to */
export function mix(from: number, to: number, t: number): number {
  const channel = (shift: number): number =>
    Math.round(lerp((from >> shift) & 0xff, (to >> shift) & 0xff, t)) << shift;
  return channel(16) | channel(8) | channel(0);
}

/** 暗闇に溶けた色。透かすと後ろの物が見えてしまうので、色のほうを暗くする */
export const dim = (color: number, brightness: number): number =>
  mix(COLORS.night, color, Math.min(1, Math.max(0, brightness)));

/** 落ちているお金の大きさ。額が高いほど大きい */
export const moneyRadius = (value: number): number =>
  Math.min(6, 1.5 + Math.sqrt(value) / 4);

/** 背中の袋の大きさ。持っている額が多いほどふくらむ */
export const bagRadius = (carried: number): number =>
  carried === 0 ? 0 : Math.min(11, 2 + Math.sqrt(carried) / 3);

/** ニセ金袋の、近くでだけ見えるかすかな動き(前触れ)。2 秒に 1 回ほど震える */
export function fakeMoneyTwitch(frame: Frame, at: Point): number {
  const { world, viewer } = frame;
  if (distance(viewer, at) > world.config.fakeMoney.omenRange) return 0;
  const phase = world.tick % (TICK_RATE * 2);
  return phase < 4 ? (phase % 2 === 0 ? 0.6 : -0.6) : 0;
}
