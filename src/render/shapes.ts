import type { Graphics } from "pixi.js";
import type { Point } from "../sim";

/**
 * 画面に対してまっすぐな四角。世界を回して映しているときも、傾いて見えない。
 * dx, dy は中心 at からの、画面で見たずれ。tilt は世界を回している角度
 */
export function uprightBox(
  g: Graphics,
  at: Point,
  dx: number,
  dy: number,
  width: number,
  height: number,
  tilt: number,
): Graphics {
  const cos = Math.cos(-tilt);
  const sin = Math.sin(-tilt);
  const corner = (x: number, y: number): number[] => [
    at.x + x * cos - y * sin,
    at.y + x * sin + y * cos,
  ];
  return g.poly([
    ...corner(dx, dy),
    ...corner(dx + width, dy),
    ...corner(dx + width, dy + height),
    ...corner(dx, dy + height),
  ]);
}
