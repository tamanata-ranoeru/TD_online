import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import type { Point } from "../sim";

/** 画面のどこに自分を置くか。前がよく見えるよう、真ん中より下 */
const ANCHOR = { x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT * 0.62 };
/** 転がりが止まった後、画面が追いつく速さ。大きいほど速い */
const CATCH_UP_PER_SECOND = 8;
/** 続けて爆発して遠くへ行っても、画面の端からこれより外へは出さない */
const EDGE_MARGIN = 36;

/** 画面の anchor に、世界の x, y が来る。rotation は世界を回す角度 */
export type View = Point & { rotation: number; anchor: Point };

export type CameraTarget = Point & {
  angle: number;
  /** 転がっている。画面を止める */
  isRolling: boolean;
};

export type Camera = {
  reset(): void;
  /** target が null なら、舞台の全体を映して動かない */
  update(target: CameraTarget | null, elapsed: number): View;
};

const CENTER = { x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT / 2 };
const FIXED: View = { ...CENTER, rotation: 0, anchor: CENTER };

const rotate = ({ x, y }: Point, angle: number): Point => ({
  x: x * Math.cos(angle) - y * Math.sin(angle),
  y: x * Math.sin(angle) + y * Math.cos(angle),
});

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/** target が画面の端から出ないように、画面の中心をずらす */
function keepInside(center: Point, target: Point, rotation: number): Point {
  const offset = rotate(
    { x: target.x - center.x, y: target.y - center.y },
    rotation,
  );
  const inside = {
    x: clamp(
      offset.x,
      EDGE_MARGIN - ANCHOR.x,
      SCREEN_WIDTH - EDGE_MARGIN - ANCHOR.x,
    ),
    y: clamp(
      offset.y,
      EDGE_MARGIN - ANCHOR.y,
      SCREEN_HEIGHT - EDGE_MARGIN - ANCHOR.y,
    ),
  };
  const back = rotate(inside, -rotation);
  return { x: target.x - back.x, y: target.y - back.y };
}

/** 自分がいつも画面の上を向くように、世界のほうを回す */
export function createCamera(): Camera {
  /**
   * 自分の位置と向きからの、画面のずれ。転がっている間に開き、止まると 0 に戻る。
   * 0 の間は画面が自分にぴったり付いていくので、回る操作が遅れて見えない
   */
  let lag = { x: 0, y: 0, angle: 0 };
  let last: (Point & { angle: number }) | null = null;

  return {
    reset() {
      last = null;
      lag = { x: 0, y: 0, angle: 0 };
    },
    update(target, elapsed) {
      if (target === null) return FIXED;
      if (target.isRolling && last !== null) {
        const center = keepInside(last, target, -last.angle - Math.PI / 2);
        const turn = last.angle - target.angle;
        lag = {
          x: center.x - target.x,
          y: center.y - target.y,
          // 何周も回っていても、近いほうから追いつく
          angle: Math.atan2(Math.sin(turn), Math.cos(turn)),
        };
      } else {
        const keep = Math.exp(-CATCH_UP_PER_SECOND * elapsed);
        lag = { x: lag.x * keep, y: lag.y * keep, angle: lag.angle * keep };
      }
      last = {
        x: target.x + lag.x,
        y: target.y + lag.y,
        angle: target.angle + lag.angle,
      };
      return {
        x: last.x,
        y: last.y,
        rotation: -last.angle - Math.PI / 2,
        anchor: ANCHOR,
      };
    },
  };
}
