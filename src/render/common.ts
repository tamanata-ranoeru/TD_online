import type { Graphics } from "pixi.js";
import { TICK_RATE } from "../data";
import { canSee, distance, type Player, type Point, type World } from "../sim";
import type { Effect } from "./effects";

/** プレイヤーごとの色(STYLE_GUIDE.md のスカーフの色: 赤・青・黄・緑) */
const PLAYER_COLORS = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c];
export const playerColor = (id: number): number =>
  PLAYER_COLORS[id % PLAYER_COLORS.length] ?? 0xffffff;

export const COLORS = {
  night: 0x070a12,
  ground: 0x0e1420,
  speckle: 0x1b2433,
  seen: 0x3d4c66,
  rock: 0x2c374b,
  rockEdge: 0x62759a,
  nest: 0x8a5a2b,
  nestLight: 0xffc37a,
  money: 0xffe14d,
  collector: 0x3a1f3d,
  collectorEye: 0xff3b3b,
  /** 着弾の影。ほかの用途に赤い円を使わない(STYLE_GUIDE.md) */
  shell: 0xff2020,
  mark: 0x7dffb0,
};

/** 描くときに要るもの。どの見え方でも同じ */
export type Frame = {
  world: World;
  viewer: Player;
  /** 前の tick から今の tick までのどこを描くか(0〜1) */
  alpha: number;
  effects: readonly Effect[];
};

export const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;

export const bodyAt = (
  body: Point & { prevX: number; prevY: number },
  alpha: number,
): Point => ({
  x: lerp(body.prevX, body.x, alpha),
  y: lerp(body.prevY, body.y, alpha),
});

/** 暗闇に溶けた色。透かすと後ろの物が見えてしまうので、色のほうを暗くする */
export function dim(color: number, brightness: number): number {
  const channel = (shift: number): number => {
    const dark = (COLORS.night >> shift) & 0xff;
    const bright = (color >> shift) & 0xff;
    return Math.round(lerp(dark, bright, brightness)) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

/** 補間した向き(角度)。一人称でなめらかに回るように */
export function facingAngle(player: Player, alpha: number): number {
  return Math.atan2(
    lerp(player.prevFacingY, player.facingY, alpha),
    lerp(player.prevFacingX, player.facingX, alpha),
  );
}

/** 落ちているお金の大きさ。額が高いほど大きい */
export const moneyRadius = (value: number): number =>
  Math.min(6, 1.5 + Math.sqrt(value) / 4);

/** 背中の袋の大きさ。持っている額が多いほどふくらむ */
export const bagRadius = (carried: number): number =>
  carried === 0 ? 0 : Math.min(10, 2 + Math.sqrt(carried) / 3);

/** ニセ金袋の、近くでだけ見えるかすかな動き(前触れ)。2 秒に 1 回ほど震える */
export function fakeMoneyTwitch(frame: Frame, at: Point): number {
  const { world, viewer } = frame;
  if (distance(viewer, at) > world.config.fakeMoney.omenRange) return 0;
  const phase = world.tick % (TICK_RATE * 2);
  return phase < 4 ? (phase % 2 === 0 ? 1 : -1) : 0;
}

/** 見えていない取り立て屋の足音(前触れ)。向きと、強さ(0〜1) */
export function footsteps(frame: Frame): { angle: number; strength: number }[] {
  const { world, viewer } = frame;
  const { omenRange } = world.config.collector;
  return world.enemies.flatMap((enemy) => {
    const far = distance(viewer, enemy);
    if (enemy.kind !== "collector" || far > omenRange) return [];
    if (canSee(world, viewer, enemy)) return [];
    // 1 歩ごとに強まって消える
    const beat = 1 - (world.tick % (TICK_RATE * 0.8)) / (TICK_RATE * 0.8);
    return [
      {
        angle: Math.atan2(enemy.y - viewer.y, enemy.x - viewer.x),
        strength: (1 - far / omenRange) * beat,
      },
    ];
  });
}

/** 円の一部を塗る扇形 */
export function fan(
  graphics: Graphics,
  at: Point,
  radius: number,
  angle: number,
  halfAngle: number,
): Graphics {
  const pieces = 16;
  const points = [at.x, at.y];
  for (let i = 0; i <= pieces; i++) {
    const a = angle - halfAngle + (halfAngle * 2 * i) / pieces;
    points.push(at.x + Math.cos(a) * radius, at.y + Math.sin(a) * radius);
  }
  return graphics.poly(points);
}
