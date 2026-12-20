import { CAMERA, SCREEN_HEIGHT, SCREEN_WIDTH, VISION } from "../data";
import { castRay, isWallAt, type Point, type World } from "../sim";

/** 地平線の高さ。少し見下ろす */
export const HORIZON = SCREEN_HEIGHT * 0.36;
export const WALL_HEIGHT = 46;
const FOCAL = SCREEN_WIDTH / 2 / Math.tan(VISION.halfAngle);
/** これより近いものは描かない(大きさが無限になるため) */
const NEAR = 10;
/**
 * 壁を描き始める奥行き。カメラからマーモットのすぐ手前までの壁は切り取る。
 * 切り取らないと、狭い通路ではカメラが壁に埋まって何も見えない
 */
const CUT_DEPTH = CAMERA.distance - 10;
const MAX_WALL_DEPTH = 700;

/** 画面のどこに、何倍で見えるか */
export type Projected = {
  x: number;
  groundY: number;
  scale: number;
  depth: number;
};

export type WallColumn = {
  depth: number;
  /** 当たった場所 */
  at: Point;
  /** 東西を向く面か。面ごとに明るさを変えて、角がわかるようにする */
  isSideFace: boolean;
};

/** マーモットの後ろの、少し高い所から見るカメラ */
export function createCamera(target: Point, yaw: number) {
  const ahead = { x: Math.cos(yaw), y: Math.sin(yaw) };
  const right = { x: -ahead.y, y: ahead.x };
  const eye = {
    x: target.x - ahead.x * CAMERA.distance,
    y: target.y - ahead.y * CAMERA.distance,
  };
  return {
    ahead,
    /** 目印を出す画面の横の位置。画面の外なら、近いほうの端と向き(-1 が左、1 が右) */
    bearing(at: Point): { x: number; side: -1 | 0 | 1 } {
      const dx = at.x - eye.x;
      const dy = at.y - eye.y;
      const depth = dx * ahead.x + dy * ahead.y;
      const lateral = dx * right.x + dy * right.y;
      const x = SCREEN_WIDTH / 2 + (lateral * FOCAL) / Math.max(depth, 1);
      if (depth > 0 && x >= 0 && x <= SCREEN_WIDTH) return { x, side: 0 };
      return lateral < 0 ? { x: 0, side: -1 } : { x: SCREEN_WIDTH, side: 1 };
    },
    project(at: Point): Projected | null {
      const dx = at.x - eye.x;
      const dy = at.y - eye.y;
      const depth = dx * ahead.x + dy * ahead.y;
      if (depth < NEAR) return null;
      const side = dx * right.x + dy * right.y;
      const scale = FOCAL / depth;
      return {
        x: SCREEN_WIDTH / 2 + side * scale,
        groundY: HORIZON + CAMERA.height * scale,
        scale,
        depth,
      };
    },
    /** 画面の横の位置 x に見える壁 */
    wallAt(world: World, x: number): WallColumn {
      const lateral = (x - SCREEN_WIDTH / 2) / FOCAL;
      const ray = {
        x: ahead.x + right.x * lateral,
        y: ahead.y + right.y * lateral,
      };
      const length = Math.hypot(ray.x, ray.y);
      const pointAt = (depth: number): Point => ({
        x: eye.x + ray.x * depth,
        y: eye.y + ray.y * depth,
      });
      // 壁を背にすると、切り取った先もまだ壁の中になる。マーモットに届くまでに壁を抜けるなら、
      // そこから先を見せる。そうしないと、後ろの壁が自分を隠してしまう
      let startDepth = CUT_DEPTH;
      while (
        startDepth < CAMERA.distance &&
        isWallAt(world.map, pointAt(startDepth).x, pointAt(startDepth).y)
      ) {
        startDepth += 1;
      }
      const start = pointAt(startDepth);
      if (isWallAt(world.map, start.x, start.y)) {
        return { depth: CUT_DEPTH, at: pointAt(CUT_DEPTH), isSideFace: false };
      }
      const unit = { x: ray.x / length, y: ray.y / length };
      const far = castRay(world.map, start, unit, MAX_WALL_DEPTH);
      const at = { x: start.x + unit.x * far, y: start.y + unit.y * far };
      const { tileSize } = world.map;
      const toLine = (value: number): number =>
        Math.abs(value / tileSize - Math.round(value / tileSize));
      return {
        depth: startDepth + far / length,
        at,
        isSideFace: toLine(at.x) < toLine(at.y),
      };
    },
  };
}

export type Camera = ReturnType<typeof createCamera>;

/** 壁の上と下の、画面での高さ */
export function wallSpan(depth: number): { top: number; bottom: number } {
  const scale = FOCAL / depth;
  return {
    top: HORIZON + (CAMERA.height - WALL_HEIGHT) * scale,
    bottom: HORIZON + CAMERA.height * scale,
  };
}

/** 地面の円が、どれだけ平たく見えるか(横の半径に対する縦の割合) */
export const flatness = (depth: number): number => CAMERA.height / depth;
