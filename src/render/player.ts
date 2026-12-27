import type { Graphics } from "pixi.js";
import {
  canExplode,
  waitTicks,
  type Player,
  type Point,
  type World,
} from "../sim";
import { uprightBox } from "./shapes";
import { FLAME, FLAME_CORE, colorOf } from "./colors";

/** 速く転がっているほど、進む向きに伸びて見える。その最大 */
const MAX_STRETCH = 0.35;
/** この速さ(1 tick あたり)で、いちばん伸びる */
const STRETCH_SPEED = 4;
const FLAME_SIZE = 7;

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

type PlayerLook = {
  /** 描く瞬間の向き */
  angle: number;
  time: number;
  explosion: World["config"]["explosion"];
  /** 世界を回している角度 */
  tilt: number;
};

export function drawPlayer(
  g: Graphics,
  player: Player,
  at: Point,
  { angle, time, explosion, tilt }: PlayerLook,
): void {
  if (player.mode === "down") {
    drawDown(g, player, at, time);
    return;
  }
  const color = colorOf(player.id);
  const { x, y } = at;
  const r = player.radius;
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
  const isLit = player.mode === "lit";
  const isFlashing = isLit && Math.floor(time * 20) % 2 === 0;
  g.poly(outline)
    .fill(isFlashing ? FLAME_CORE : color)
    .stroke({ color: 0xffffff, width: 1 });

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
  if (!isLit) drawAim(g, player, at, angle);
  drawStock(g, player, at, explosion, tilt);
}
