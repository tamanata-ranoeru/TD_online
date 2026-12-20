import { Graphics, type Application } from "pixi.js";
import { PLAYER } from "../data";
import type { World } from "../sim";

/** プレイヤーごとの色(STYLE_GUIDE.md のスカーフの色: 赤・青・黄・緑) */
const PLAYER_COLORS = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c];
const playerColor = (id: number): number =>
  PLAYER_COLORS[id % PLAYER_COLORS.length] ?? 0xffffff;

const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;

export type Scene = {
  /** alpha は、前の tick から今の tick までのどこを描くか(0〜1) */
  draw(world: World, alpha: number): void;
};

/** sim の世界を読んで描く。世界は書き換えない。試作の絵は四角と丸だけ(docs/specs/mvp.md) */
export function createScene(app: Application): Scene {
  const graphics = new Graphics();
  app.stage.addChild(graphics);
  return {
    draw(world, alpha) {
      graphics.clear();
      for (const player of world.players) {
        const x = lerp(player.prevX, player.x, alpha);
        const y = lerp(player.prevY, player.y, alpha);
        graphics
          .circle(x, y, PLAYER.radius)
          .fill(playerColor(player.id))
          .circle(
            x + player.facingX * PLAYER.radius,
            y + player.facingY * PLAYER.radius,
            1,
          )
          .fill(0xffffff);
      }
    },
  };
}
