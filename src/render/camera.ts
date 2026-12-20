import { CAMERA, SCREEN_HEIGHT, SCREEN_WIDTH, VISION } from "../data";
import { castRay, isWallAt, tileAt, type Point, type World } from "../sim";

export const WALL_HEIGHT = 46;
/** これより近いものは描かない(大きさが無限になるため) */
const NEAR = 10;
const MAX_WALL_DEPTH = 700;

export type CameraOptions = {
  eye: Point;
  yaw: number;
  /** 目の高さ */
  height: number;
  /** 描く広さと、地平線の高さ */
  screen: { width: number; height: number; horizon: number };
  /** 壁を描き始める奥行き。これより手前の壁は切り取る */
  cutDepth: number;
  /** 切り取った先がまだ壁の中でも、ここまでに壁を抜けるなら、その先を見せる */
  clearDepth: number;
};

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
  /** 閉まった扉か */
  isDoor: boolean;
};

/** マーモットの後ろの、少し高い所から見るカメラ */
export const chaseCamera = (target: Point, yaw: number): Camera =>
  createCamera({
    eye: {
      x: target.x - Math.cos(yaw) * CAMERA.distance,
      y: target.y - Math.sin(yaw) * CAMERA.distance,
    },
    yaw,
    height: CAMERA.height,
    // 少し見下ろす
    screen: {
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
      horizon: SCREEN_HEIGHT * 0.36,
    },
    // マーモットのすぐ手前まで切り取る。そうしないと、狭い通路でカメラが壁に埋まる
    cutDepth: CAMERA.distance - 10,
    // 壁を背にしたとき、後ろの壁が自分を隠さないように
    clearDepth: CAMERA.distance,
  });

export function createCamera(options: CameraOptions) {
  const { eye, yaw, height, screen, cutDepth, clearDepth } = options;
  const focal = screen.width / 2 / Math.tan(VISION.halfAngle);
  const ahead = { x: Math.cos(yaw), y: Math.sin(yaw) };
  const right = { x: -ahead.y, y: ahead.x };
  return {
    ahead,
    screen,
    /** 目印を出す画面の横の位置。画面の外なら、近いほうの端と向き(-1 が左、1 が右) */
    bearing(at: Point): { x: number; side: -1 | 0 | 1 } {
      const dx = at.x - eye.x;
      const dy = at.y - eye.y;
      const depth = dx * ahead.x + dy * ahead.y;
      const lateral = dx * right.x + dy * right.y;
      const x = screen.width / 2 + (lateral * focal) / Math.max(depth, 1);
      if (depth > 0 && x >= 0 && x <= screen.width) return { x, side: 0 };
      return lateral < 0 ? { x: 0, side: -1 } : { x: screen.width, side: 1 };
    },
    project(at: Point): Projected | null {
      const dx = at.x - eye.x;
      const dy = at.y - eye.y;
      const depth = dx * ahead.x + dy * ahead.y;
      if (depth < NEAR) return null;
      const side = dx * right.x + dy * right.y;
      const scale = focal / depth;
      return {
        x: screen.width / 2 + side * scale,
        groundY: screen.horizon + height * scale,
        scale,
        depth,
      };
    },
    /** 画面の横の位置 x に見える壁 */
    wallAt(world: World, x: number): WallColumn {
      const lateral = (x - screen.width / 2) / focal;
      const ray = {
        x: ahead.x + right.x * lateral,
        y: ahead.y + right.y * lateral,
      };
      const length = Math.hypot(ray.x, ray.y);
      const isDoorAt = (at: Point): boolean =>
        world.map.closedTiles.has(tileAt(world.map, at));
      const pointAt = (depth: number): Point => ({
        x: eye.x + ray.x * depth,
        y: eye.y + ray.y * depth,
      });
      let startDepth = cutDepth;
      while (
        startDepth < clearDepth &&
        isWallAt(world.map, pointAt(startDepth).x, pointAt(startDepth).y)
      ) {
        startDepth += 1;
      }
      const start = pointAt(startDepth);
      if (isWallAt(world.map, start.x, start.y)) {
        return {
          depth: cutDepth,
          at: pointAt(cutDepth),
          isSideFace: false,
          isDoor: isDoorAt(pointAt(cutDepth)),
        };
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
        isDoor: isDoorAt({ x: at.x + unit.x * 0.5, y: at.y + unit.y * 0.5 }),
      };
    },
    /** 壁の上と下の、画面での高さ */
    wallSpan(depth: number): { top: number; bottom: number } {
      const scale = focal / depth;
      return {
        top: screen.horizon + (height - WALL_HEIGHT) * scale,
        bottom: screen.horizon + height * scale,
      };
    },
    /** 地面の円が、どれだけ平たく見えるか(横の半径に対する縦の割合) */
    flatness: (depth: number): number => height / depth,
  };
}

export type Camera = ReturnType<typeof createCamera>;
