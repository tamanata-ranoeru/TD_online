import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../data";
import type { Point } from "../sim";

/** 画面のどこに自分を置くか。前がよく見えるよう、真ん中より下 */
const ANCHOR = { x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT * 0.62 };
/** 転がりが止まった後、位置が追いつく速さ。大きいほど速い */
const CATCH_UP_PER_SECOND = 8;
/** 画面の向きが、自分の向きを追いかける速さ。小さいほど、ゆっくり付いてくる */
const TURN_PER_SECOND = 3;
/** 仲間に飛ばされたとき、飛ぶ向きへ画面が回る、いちばん速い速さ(ラジアン)。真後ろへ飛ばされても、目が回らないように */
const MAX_BLOWN_TURN_PER_SECOND = (270 * Math.PI) / 180;
/** 転がっている間に、位置が追いかける速さ。遅らせて、自分が画面の中を飛んで見えるようにする */
const FOLLOW_PER_SECOND = 5;
/** 続けて爆発して遠くへ行っても、画面の端からこれより外へは出さない */
const EDGE_MARGIN = 36;

/** 画面の anchor に、世界の x, y が来る。rotation は世界を回す角度 */
export type View = Point & { rotation: number; anchor: Point };

export type CameraTarget = Point & {
  angle: number;
  /** 転がっている。画面の向きを止め、位置は遅れて付いていく */
  isRolling: boolean;
  /** 仲間に飛ばされた瞬間だけ、飛ぶ向き。止まるまで、画面をそちらへ回す */
  blownAngle: number | null;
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

/** from から to へ、近いほうに回る角度 */
const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** elapsed 秒の間に、残りの差のどれだけを縮めるか */
const approach = (perSecond: number, elapsed: number): number =>
  1 - Math.exp(-perSecond * elapsed);

/** 自分が画面の上を向くように、世界のほうをゆっくり回す */
export function createCamera(): Camera {
  let last: (Point & { angle: number }) | null = null;
  /** 転がっている間に開いた、自分の位置とのずれ。歩いている間に 0 へ戻る */
  let lag: Point = { x: 0, y: 0 };
  /** 飛ばされた向き。壁で跳ね返っても変えない。画面が何度も振り回されるため */
  let blown: number | null = null;

  return {
    reset() {
      last = null;
      lag = { x: 0, y: 0 };
      blown = null;
    },
    update(target, elapsed) {
      if (target === null) return FIXED;
      let { x, y, angle } = last ?? target;
      if (!target.isRolling) blown = null;
      else if (target.blownAngle !== null) blown = target.blownAngle;
      if (target.isRolling) {
        if (blown !== null) {
          const limit = MAX_BLOWN_TURN_PER_SECOND * elapsed;
          const turn =
            turnTo(angle, blown) * approach(TURN_PER_SECOND, elapsed);
          angle += clamp(turn, -limit, limit);
        }
        const follow = approach(FOLLOW_PER_SECOND, elapsed);
        const moved = {
          x: x + (target.x - x) * follow,
          y: y + (target.y - y) * follow,
        };
        ({ x, y } = keepInside(moved, target, -angle - Math.PI / 2));
        lag = { x: x - target.x, y: y - target.y };
      } else {
        const keep = 1 - approach(CATCH_UP_PER_SECOND, elapsed);
        lag = { x: lag.x * keep, y: lag.y * keep };
        x = target.x + lag.x;
        y = target.y + lag.y;
        angle +=
          turnTo(angle, target.angle) * approach(TURN_PER_SECOND, elapsed);
      }
      last = { x, y, angle };
      return { x, y, rotation: -angle - Math.PI / 2, anchor: ANCHOR };
    },
  };
}
