import type { Graphics } from "pixi.js";
import {
  canExplode,
  waitTicks,
  type Player,
  type Point,
  type World,
} from "../sim";
import { uprightBox } from "./shapes";
import { FLAME, FLAME_CORE, HURT, colorOf } from "./colors";

/** 速く転がっているほど、進む向きに伸びて見える。その最大 */
const MAX_STRETCH = 0.35;
/** この速さ(1 tick あたり)で、いちばん伸びる */
const STRETCH_SPEED = 4;
const FLAME_SIZE = 7;
/** 爆発の直前に、体が膨らむ割合 */
const WINDUP_SWELL = 0.45;
/** ヒットストップの振動。始まりと終わりの振れ幅と、片側に留まる tick 数 */
const SHAKE_START = 6;
const SHAKE_END = 1.5;
const SHAKE_TICKS = 2;
/** ヒットストップのうち、光ととげを見せる割合。残りは振動だけを見せる */
const FLASH_PART = 0.4;
/** とげの数と長さ */
const IMPACT_SPIKES = 8;
const IMPACT_LENGTH = 16;

function drawDown(g: Graphics, player: Player, at: Point, time: number): void {
  const color = colorOf(player.id);
  const { x, y } = at;
  const r = player.radius;
  g.circle(x, y, r).fill(0x39404f).stroke({ color, width: 1.5 });
  // 助けてほしい人が、群れの中でも見つかるように
  const pulse = (time * 1.2) % 1;
  g.circle(x, y, 8 + pulse * 12).stroke({
    color,
    width: 1.5,
    alpha: 1 - pulse,
  });
}

/** 導火線の火。準備ができるほど大きくなり、できると白く光る */
function drawFlame(
  g: Graphics,
  player: Player,
  tip: Point,
  time: number,
  { gapTicks, rechargeTicks }: World["config"]["explosion"],
): void {
  const isReady = canExplode(player);
  const total = player.charges > 0 ? gapTicks : rechargeTicks;
  const charge = 1 - waitTicks(player) / total;
  const flicker = 1 + Math.sin(time * 40 + player.id) * 0.12;
  const size = FLAME_SIZE * (isReady ? 1 : charge * 0.6) * flicker;
  if (size < 0.5) return;
  g.circle(tip.x, tip.y, size * 0.6).fill(isReady ? FLAME : 0xb5502a);
  if (isReady) g.circle(tip.x, tip.y, size * 0.32).fill(FLAME_CORE);
}

function drawAim(g: Graphics, player: Player, at: Point, angle: number): void {
  const isReady = canExplode(player);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const near = player.radius + 5;
  const far = near + (isReady ? 7 : 3);
  const half = isReady ? 4 : 2.5;
  g.poly([
    at.x + dx * far,
    at.y + dy * far,
    at.x + dx * near - dy * half,
    at.y + dy * near + dx * half,
    at.x + dx * near + dy * half,
    at.y + dy * near - dx * half,
  ]).fill({ color: 0xffffff, alpha: isReady ? 1 : 0.45 });
}

/** 何回分ためているか。体の下に並べ、溜まりかけの 1 つは伸びていく */
function drawStock(
  g: Graphics,
  player: Player,
  at: Point,
  { maxCharges: max, rechargeTicks }: World["config"]["explosion"],
  tilt: number,
): void {
  const width = 5;
  const left = -(max * (width + 1) - 1) / 2;
  const top = player.radius + 6;
  const charge = 1 - player.recharge / rechargeTicks;
  const bar = (x: number, length: number): Graphics =>
    uprightBox(g, at, x, top, length, 2.5, tilt);
  for (let i = 0; i < max; i++) {
    const x = left + i * (width + 1);
    bar(x, width).fill({ color: 0x000000, alpha: 0.6 });
    if (i < player.charges) bar(x, width).fill(FLAME_CORE);
    else if (i === player.charges) bar(x, width * charge).fill(0xb5502a);
  }
}

/** 構えている。滑っている間は足元の輪が広く、止まるにつれて体へ締まる。輪と、離したら爆風が届く範囲を見せる */
function drawHold(
  g: Graphics,
  player: Player,
  at: Point,
  radius: number,
): void {
  const color = colorOf(player.id);
  const slide = Math.min(1, Math.hypot(player.walkVx, player.walkVy) * 2);
  g.circle(at.x, at.y, player.radius + 3 + 6 * slide).stroke({
    color,
    width: 2,
    alpha: 1 - 0.6 * slide,
  });
  if (!canExplode(player)) return;
  g.circle(at.x, at.y, radius).stroke({ color, width: 1, alpha: 0.5 });
}

/** 前兆。爆風が届く範囲を見せ、火が体へ集まっていく。progress は 0〜1 */
function drawWindup(
  g: Graphics,
  player: Player,
  at: Point,
  progress: number,
  radius: number,
): void {
  g.circle(at.x, at.y, radius)
    .fill({ color: FLAME, alpha: 0.08 + 0.17 * progress })
    .stroke({ color: FLAME, width: 1, alpha: 0.7 });
  const ring = radius + (player.radius - radius) * progress;
  g.circle(at.x, at.y, ring).stroke({ color: FLAME_CORE, width: 2 });
}

/** ヒットストップ。当たった人から、とげが四方へ飛び出す。progress は 0〜1 */
function drawImpact(
  g: Graphics,
  player: Player,
  at: Point,
  progress: number,
): void {
  const color = player.mode === "down" ? HURT : 0xffffff;
  const out = 1 - (1 - progress) ** 3;
  const near = player.radius + 4 + 4 * out;
  const far = near + IMPACT_LENGTH * (1 - progress * 0.6);
  for (let i = 0; i < IMPACT_SPIKES; i++) {
    const angle = ((i + 0.5) / IMPACT_SPIKES) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    g.poly([
      at.x + cos * far,
      at.y + sin * far,
      at.x + cos * near - sin * 2,
      at.y + sin * near + cos * 2,
      at.x + cos * near + sin * 2,
      at.y + sin * near - cos * 2,
    ]).fill(color);
  }
}

/**
 * ヒットストップの振動。飛ばされる向き(倒されたときは画面の横)に、一定の間隔で
 * 往復し、だんだん収まる。見た目だけで、当たり判定の位置は動かない
 */
function shaken(
  player: Player,
  { x, y }: Point,
  progress: number,
  tilt: number,
): Point {
  const isFlying = player.mode !== "down";
  const angle = isFlying ? Math.atan2(player.vy, player.vx) : -tilt;
  const side = Math.floor(player.hitstop / SHAKE_TICKS) % 2 === 0 ? 1 : -1;
  const reach = side * (SHAKE_START + (SHAKE_END - SHAKE_START) * progress);
  return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach };
}

type PlayerLook = {
  /** 描く瞬間の向き */
  angle: number;
  time: number;
  /** 自分の爆発か誘爆の、前兆の進み具合(0〜1)。前兆の間でなければ null */
  windup: number | null;
  /** ヒットストップの進み具合(0〜1)。固まっていなければ null */
  hitstop: number | null;
  explosion: World["config"]["explosion"];
  /** 世界を回している角度 */
  tilt: number;
};

export function drawPlayer(
  g: Graphics,
  player: Player,
  place: Point,
  { angle, time, windup, hitstop, explosion, tilt }: PlayerLook,
): void {
  const at = hitstop === null ? place : shaken(player, place, hitstop, tilt);
  if (hitstop !== null) {
    if (hitstop < FLASH_PART) {
      drawImpact(g, player, place, hitstop / FLASH_PART);
    }
  } else if (player.mode === "down") {
    drawDown(g, player, at, time);
    return;
  }
  const color = colorOf(player.id);
  const { x, y } = at;
  if (windup !== null) {
    // 飛ばされる前に離していた分が残っていれば、誘爆ではなく自分の爆発になる
    const isChain = player.mode === "lit" && player.windup === 0;
    const reach = isChain ? explosion.chainRadius : explosion.radius;
    drawWindup(g, player, at, windup, reach);
  }
  if (
    player.isHolding &&
    player.mode === "walking" &&
    windup === null &&
    hitstop === null
  ) {
    drawHold(g, player, at, explosion.radius);
  }
  // 前兆の間は、膨らみながら白くなる
  const r = player.radius * (1 + WINDUP_SWELL * (windup ?? 0));
  const speed = Math.hypot(player.vx, player.vy);
  const stretch = Math.min(1, speed / STRETCH_SPEED) * MAX_STRETCH;
  const heading = speed > 0 ? Math.atan2(player.vy, player.vx) : 0;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const outline = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    const along = Math.cos(angle) * r * (1 + stretch);
    const across = Math.sin(angle) * r * (1 - stretch * 0.6);
    return [x + along * cos - across * sin, y + along * sin + across * cos];
  }).flat();
  g.poly(outline).fill(color).stroke({ color: 0xffffff, width: 1 });
  if (windup !== null) {
    g.poly(outline).fill({ color: 0xffffff, alpha: windup });
  }

  if (hitstop !== null) {
    const hit = player.mode === "down" ? HURT : 0xffffff;
    // 光はすぐ消して、誰が振動しているかを体の色で見せる
    const flash = Math.max(0, 1 - hitstop / FLASH_PART);
    g.poly(outline).fill({ color: hit, alpha: flash });
    return;
  }

  // 転がっている間は、導火線が体のまわりを回る
  const spin = speed > 0 ? time * 22 : -Math.PI / 3 - tilt;
  const tip = {
    x: x + Math.cos(spin) * (r + 3),
    y: y + Math.sin(spin) * (r + 3),
  };
  g.moveTo(x + Math.cos(spin) * (r - 1), y + Math.sin(spin) * (r - 1))
    .lineTo(tip.x, tip.y)
    .stroke({ color: 0xffffff, width: 1.5 });
  drawFlame(g, player, tip, time, explosion);
  drawAim(g, player, at, angle);
  drawStock(g, player, at, explosion, tilt);
}
