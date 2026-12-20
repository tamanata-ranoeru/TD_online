import { Container, Graphics } from "pixi.js";
import { canSee, isInNest } from "../sim";
import { chaseCamera } from "./camera";
import { COLORS, bodyAt, type Frame } from "./common";
import { drawPerspective } from "./perspective";

/** 巣穴の方向の目印の濃さ。迷わない程度に、うっすら */
const HOME_ALPHA = 0.1;

/** 外の人の画面。マーモットの後ろから見る三人称 */
export function createThirdPersonView() {
  const layer = new Container();
  const g = new Graphics();
  layer.addChild(g);

  return {
    layer,
    draw(frame: Frame): void {
      const { world, viewer } = frame;
      const me = bodyAt(viewer, frame.alpha);
      const camera = chaseCamera(me, frame.yaw);
      drawPerspective(g, frame, {
        camera,
        from: me,
        range: world.config.vision.range,
        canSee: (at) => canSee(world, viewer, at),
      });

      // 巣穴の方向だけを、壁越しにうっすら見せる。道と遠さは教えない
      if (!isInNest(world, viewer)) {
        const { x, side } = camera.bearing(world.map.nest);
        if (side === 0) {
          for (const width of [22, 12, 4]) {
            g.rect(x - width / 2, 0, width, camera.screen.horizon);
            g.fill({ color: COLORS.light, alpha: HOME_ALPHA });
          }
        } else {
          const tip = x - side * 5;
          const back = tip - side * 8;
          g.poly([
            tip,
            camera.screen.horizon,
            back,
            camera.screen.horizon - 8,
            back,
            camera.screen.horizon + 8,
          ]);
          g.fill({ color: COLORS.light, alpha: HOME_ALPHA * 4 });
        }
      }

      // 司令の印は、壁越しでも見える光の柱
      for (const mark of world.marks) {
        const p = camera.project(mark);
        if (p === null) continue;
        g.rect(p.x - 1, 0, 2, p.groundY);
        g.fill({ color: COLORS.mark, alpha: 0.5 });
      }
    },
  };
}
